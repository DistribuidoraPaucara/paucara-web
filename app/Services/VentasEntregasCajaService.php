<?php

namespace App\Services;

use App\Models\AperturaCaja;
use App\Models\MovimientoCaja;
use App\Models\TipoPago;
use Carbon\Carbon;

/**
 * Resumen referencial de las ventas de una apertura de caja que salieron en entregas:
 * lo que el chofer confirmó cobrar (efectivo / transf.-QR), crédito, pendiente,
 * y la conciliación contra lo registrado en caja. No modifica la caja.
 *
 * Lo usan la tarjeta "Ventas de esta caja en entregas" (CajaController::ventasEnEntregas)
 * y la impresión del cierre de caja.
 */
class VentasEntregasCajaService
{
    public function resumen(AperturaCaja $apertura): array
    {
        // Ventas registradas en esta apertura (movimiento de VENTA o CRÉDITO), aprobadas y con entrega
        $ventaIds = MovimientoCaja::query()
            ->where('apertura_caja_id', $apertura->id)
            ->whereNotNull('venta_id')
            ->whereHas('tipoOperacion', fn ($q) => $q->whereIn('codigo', ['VENTA', 'CREDITO']))
            ->distinct()
            ->pluck('venta_id');

        $ventas = \App\Models\Venta::query()
            ->whereIn('id', $ventaIds->all() ?: [0])
            ->whereNotNull('entrega_id')
            ->whereHas('estadoDocumento', fn ($q) => $q->where('codigo', 'APROBADO'))
            ->select('id', 'numero', 'total', 'tipo_pago_id', 'cliente_id', 'entrega_id', 'created_at')
            ->with(['tipoPago:id,codigo,nombre', 'cliente:id,nombre'])
            ->orderBy('id')
            ->get();

        // Lo que la caja registró por venta (movimientos de VENTA/CRÉDITO de esta apertura), por medio de pago
        $registradoCaja = MovimientoCaja::query()
            ->where('apertura_caja_id', $apertura->id)
            ->whereIn('venta_id', $ventas->pluck('id')->all() ?: [0])
            ->whereHas('tipoOperacion', fn ($q) => $q->whereIn('codigo', ['VENTA', 'CREDITO']))
            ->with('tipoPago:id,codigo,nombre')
            ->get(['id', 'venta_id', 'monto', 'tipo_pago_id'])
            ->groupBy('venta_id');

        $entregas = \App\Models\Entrega::query()
            ->whereIn('id', $ventas->pluck('entrega_id')->unique()->all() ?: [0])
            ->with(['chofer:id,name', 'estadoEntrega:id,codigo,nombre,color'])
            ->get()
            ->keyBy('id');

        // Última confirmación de entrega por venta (la más reciente manda)
        $confirmaciones = \App\Models\EntregaVentaConfirmacion::query()
            ->whereIn('venta_id', $ventas->pluck('id')->all() ?: [0])
            ->select('id', 'venta_id', 'tipo_pago_id', 'monto_recibido', 'total_dinero_recibido', 'desglose_pagos',
                'tipo_confirmacion', 'tipo_entrega', 'confirmado_en', 'created_at')
            ->orderByDesc('id')
            ->get()
            ->unique('venta_id')
            ->keyBy('venta_id');

        $nombresTipo = TipoPago::pluck('nombre', 'id');
        $clasificar = function ($tipoId, ?string $nombre) use ($nombresTipo): string {
            $n = mb_strtoupper($nombre ?: ($tipoId ? ($nombresTipo[$tipoId] ?? '') : ''));
            if (str_contains($n, 'EFECTIVO')) {
                return 'efectivo';
            }
            if (str_contains($n, 'TRANSF') || str_contains($n, 'QR')) {
                return 'transferencia';
            }

            return 'otros';
        };

        $vacio = fn () => [
            'ventas' => 0, 'total' => 0.0, 'contado' => 0.0, 'credito' => 0.0,
            'efectivo' => 0.0, 'transferencia' => 0.0, 'otros' => 0.0,
            'por_cobrar' => 0.0, 'confirmadas' => 0, 'rechazadas' => 0, 'sin_confirmar' => 0,
            // Registrado en caja al vender (para la conciliación)
            'reg_efectivo' => 0.0, 'reg_transferencia' => 0.0, 'reg_credito' => 0.0, 'reg_otros' => 0.0,
        ];
        $diferencias = []; // ventas donde lo registrado en caja no coincide con lo confirmado
        $redondear = fn (array $a) => array_map(fn ($v) => is_float($v) ? round($v, 2) : $v, $a);

        $totales = $vacio() + ['entregas' => $entregas->count()];
        $filas = [];

        foreach ($ventas->groupBy('entrega_id') as $entregaId => $grupo) {
            $entrega = $entregas->get($entregaId);
            $t = $vacio();
            $detalle = [];

            foreach ($grupo as $venta) {
                $monto = (float) $venta->total;
                $esCredito = ($venta->tipoPago?->codigo ?? '') === 'CREDITO';
                $t['ventas']++;
                $t['total'] += $monto;
                $t[$esCredito ? 'credito' : 'contado'] += $monto;

                $conf = $confirmaciones->get($venta->id);
                $registro = null;

                if (! $conf) {
                    $t['sin_confirmar']++;
                    if (! $esCredito) {
                        $t['por_cobrar'] += $monto;
                    }
                } else {
                    $rechazada = $conf->tipo_confirmacion === 'RECHAZADO';
                    $rechazada ? $t['rechazadas']++ : $t['confirmadas']++;

                    $pagos = $conf->montosPorTipoPago();
                    if (! $pagos) {
                        $recibido = (float) ($conf->total_dinero_recibido ?? $conf->monto_recibido ?? 0);
                        $pagos = $recibido > 0 ? [['tipo_pago_id' => $conf->tipo_pago_id, 'tipo_pago' => null, 'monto' => $recibido]] : [];
                    }

                    $registro = ['efectivo' => 0.0, 'transferencia' => 0.0, 'otros' => 0.0];
                    foreach ($pagos as $pago) {
                        $registro[$clasificar($pago['tipo_pago_id'], $pago['tipo_pago'])] += (float) $pago['monto'];
                    }
                    $cobrado = array_sum($registro);
                    foreach ($registro as $k => $v) {
                        $t[$k] += $v;
                    }
                    if (! $esCredito && ! $rechazada) {
                        $t['por_cobrar'] += max(0, $monto - $cobrado);
                    }

                    $registro = $redondear($registro) + [
                        'recibido'          => round($cobrado, 2),
                        'tipo_confirmacion' => $conf->tipo_confirmacion,
                        'tipo_entrega'      => $conf->tipo_entrega,
                        'confirmado_en'     => optional($conf->confirmado_en ?? $conf->created_at)->format('d/m H:i'),
                    ];
                }

                // Registrado en caja para esta venta, por medio
                $reg = ['efectivo' => 0.0, 'transferencia' => 0.0, 'credito' => 0.0, 'otros' => 0.0];
                foreach ($registradoCaja->get($venta->id, collect()) as $mov) {
                    $codigo = mb_strtoupper($mov->tipoPago?->codigo ?? '');
                    $clave = str_contains($codigo, 'CREDITO') ? 'credito' : $clasificar($mov->tipo_pago_id, $mov->tipoPago?->nombre);
                    $reg[$clave] += (float) $mov->monto;
                }
                foreach ($reg as $k => $v) {
                    $t["reg_{$k}"] += $v;
                }

                // ¿Coincide lo registrado en caja con lo que confirmó el chofer?
                if (! $esCredito) {
                    $confEf = (float) ($registro['efectivo'] ?? 0);
                    $confTr = (float) ($registro['transferencia'] ?? 0);
                    $confOt = (float) ($registro['otros'] ?? 0);
                    $rechazadaV = ($registro['tipo_confirmacion'] ?? null) === 'RECHAZADO';
                    $pendienteV = $rechazadaV ? 0.0 : max(0, $monto - ($confEf + $confTr + $confOt));
                    $motivos = [];
                    if (! $registro) {
                        $motivos[] = 'sin_confirmar';
                    } elseif ($rechazadaV) {
                        $motivos[] = 'rechazada';
                    } else {
                        if ($confTr + $confOt > 0.009 && $reg['efectivo'] > $confEf + 0.009) {
                            $motivos[] = 'cobrado_qr';
                        }
                        if ($pendienteV > 0.009) {
                            $motivos[] = 'cobrado_de_menos';
                        }
                        if ($confEf + $confTr + $confOt > $monto + 0.009) {
                            $motivos[] = 'cobrado_de_mas';
                        }
                    }
                    if (abs($reg['efectivo'] - $confEf) > 0.009 || $motivos) {
                        $diferencias[] = [
                            'venta_id'              => $venta->id,
                            'numero'                => $venta->numero,
                            'cliente'               => $venta->cliente?->nombre,
                            'entrega'               => $entregas->get($entregaId)?->numero_entrega,
                            'total'                 => round($monto, 2),
                            'registrado_efectivo'   => round($reg['efectivo'], 2),
                            'confirmado_efectivo'   => round($confEf, 2),
                            'confirmado_transf'     => round($confTr + $confOt, 2),
                            'pendiente'             => round($pendienteV, 2),
                            'motivos'               => $motivos,
                        ];
                    }
                }

                $detalle[] = [
                    'id'           => $venta->id,
                    'numero'       => $venta->numero,
                    'cliente'      => $venta->cliente?->nombre,
                    'total'        => round($monto, 2),
                    'tipo_pago'    => $venta->tipoPago?->nombre,
                    'es_credito'   => $esCredito,
                    'confirmacion' => $registro,
                    'registrado'   => $redondear($reg),
                ];
            }

            foreach ($t as $k => $v) {
                $totales[$k] += $v;
            }

            $filas[] = [
                'id'            => (int) $entregaId,
                'numero'        => $entrega?->numero_entrega ?: "#{$entregaId}",
                'fecha_entrega' => $entrega?->fecha_entrega ? Carbon::parse($entrega->fecha_entrega)->format('d/m H:i') : null,
                'chofer'        => $entrega?->chofer?->name,
                'estado'        => $entrega?->estadoEntrega ? [
                    'codigo' => $entrega->estadoEntrega->codigo,
                    'nombre' => $entrega->estadoEntrega->nombre,
                    'color'  => $entrega->estadoEntrega->color,
                ] : null,
                'detalle'       => $detalle,
            ] + $redondear($t);
        }

        return [
            'apertura' => [
                'id'    => $apertura->id,
                'caja'  => $apertura->caja?->nombre,
                'desde' => Carbon::parse($apertura->fecha)->format('d/m H:i'),
            ],
            'totales'  => $redondear($totales),
            'entregas' => $filas,
            // Conciliación: lo registrado en caja (contado) debe explicarse con lo confirmado + lo pendiente
            'conciliacion' => (function () use ($totales, $diferencias) {
                $registrado = $totales['reg_efectivo'] + $totales['reg_transferencia'] + $totales['reg_otros'];
                $explicado = $totales['efectivo'] + $totales['transferencia'] + $totales['otros'] + $totales['por_cobrar'];

                return [
                    'registrado_efectivo'     => round($totales['reg_efectivo'], 2),
                    'registrado_transferencia' => round($totales['reg_transferencia'] + $totales['reg_otros'], 2),
                    'registrado_contado'      => round($registrado, 2),
                    'confirmado_efectivo'     => round($totales['efectivo'], 2),
                    'confirmado_transferencia' => round($totales['transferencia'] + $totales['otros'], 2),
                    'por_cobrar'              => round($totales['por_cobrar'], 2),
                    'diferencia'              => round($registrado - $explicado, 2),
                    // Efectivo que la caja cuenta pero que no llegó en efectivo (QR, pendiente, rechazos)
                    'efectivo_no_recibido'    => round($totales['reg_efectivo'] - $totales['efectivo'], 2),
                    'ventas_con_diferencia'   => $diferencias,
                ];
            })(),
        ];
    }
}
