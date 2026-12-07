<?php

namespace App\Http\Controllers;

use App\Models\PrestamoCliente;
use App\Models\PrestamoEvento;
use App\Models\PrestamoProveedor;
use App\Models\CuentaPorCobrar;
use App\Models\Entrega;
use App\Models\Proforma;
use App\Models\StockProducto;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;
use Inertia\Response as InertiaResponse;

/**
 * CalendarioVencimientosController
 *
 * Calendario unificado de vencimientos:
 * - Préstamos (cliente, evento, proveedor)
 * - Cuentas por cobrar
 * - Lotes de productos (StockProducto.fecha_vencimiento)
 * - Proformas (Proforma.fecha_vencimiento)
 * - Entregas (Entrega.fecha_programada)
 */
class CalendarioVencimientosController extends Controller
{
    /**
     * GET /admin/calendario-vencimientos
     */
    public function dashboard(): InertiaResponse
    {
        return Inertia::render('admin/calendario-vencimientos', [
            'mesActual' => now()->format('Y-m'),
        ]);
    }

    /**
     * Obtener calendario unificado de vencimientos
     *
     * GET /api/calendario-vencimientos?mes=2026-08&tipo=prestamos,cuentas,lotes,proformas,entregas&estado=activo
     */
    public function obtenerVencimientos(Request $request): JsonResponse
    {
        try {
            $mes = $request->input('mes', now()->format('Y-m'));
            $tipo = $request->input('tipo', 'prestamos,cuentas,lotes,proformas,entregas');
            $estado = $request->input('estado', '');
            $busqueda = $request->input('busqueda', '');

            $tipos = array_filter(explode(',', $tipo));
            $estados = array_filter(explode(',', $estado));

            $fechaInicio = Carbon::createFromFormat('Y-m', $mes)->startOfMonth();
            $fechaFin = $fechaInicio->copy()->endOfMonth();

            $vencimientos = [];

            // Préstamos Cliente
            if (in_array('prestamos', $tipos)) {
                $prestamosCliente = PrestamoCliente::query()
                    ->with('cliente')
                    ->whereBetween('fecha_esperada_devolucion', [$fechaInicio, $fechaFin])
                    ->when($busqueda, fn($q) =>
                        $q->whereHas('cliente', fn($sq) =>
                            $sq->whereRaw('LOWER(nombre) like LOWER(?)', ["%{$busqueda}%"])
                        )
                    )
                    ->when($estados, fn($q) => $q->whereRaw('LOWER(estado) IN (' . implode(',', array_fill(0, count($estados), 'LOWER(?)')) . ')', $estados), fn($q) => $q->whereRaw('LOWER(estado) != ?', ['cancelado']))
                    ->get()
                    ->map(fn($p) => [
                        'id' => $p->id,
                        'tipo' => 'prestamo_cliente',
                        'categoria' => 'Préstamo cliente',
                        'fecha' => $p->fecha_esperada_devolucion->format('Y-m-d'),
                        'nombre' => $p->cliente?->nombre ?? 'N/A',
                        'estado' => $p->estado,
                        'monto' => $p->monto_garantia,
                        'cantidad_items' => $p->detalles()->count(),
                        'referencia' => "Préstamo #{$p->id}",
                        'observaciones' => $p->observaciones,
                        'link' => route('prestamos.clientes.show', $p->id),
                    ]);
                $vencimientos = array_merge($vencimientos, $prestamosCliente->toArray());
            }

            // Préstamos Evento
            if (in_array('prestamos', $tipos)) {
                $prestamosEvento = PrestamoEvento::query()
                    ->with('cliente')
                    ->whereBetween(DB::raw("COALESCE(fecha_entrega, fecha_esperada_devolucion)"), [$fechaInicio, $fechaFin])
                    ->when($busqueda, fn($q) => $q->where(fn($sq) =>
                        $sq->whereRaw('LOWER(nombre_evento) like LOWER(?)', ["%{$busqueda}%"])
                            ->orWhereRaw('LOWER(encargado_evento) like LOWER(?)', ["%{$busqueda}%"])
                    ))
                    ->when($estados, fn($q) => $q->whereRaw('LOWER(estado) IN (' . implode(',', array_fill(0, count($estados), 'LOWER(?)')) . ')', $estados), fn($q) => $q->whereRaw('LOWER(estado) != ?', ['cancelado']))
                    ->get()
                    ->map(fn($p) => [
                        'id' => $p->id,
                        'tipo' => 'prestamo_evento',
                        'categoria' => 'Préstamo evento',
                        'fecha' => ($p->fecha_entrega ?? $p->fecha_esperada_devolucion)->format('Y-m-d'),
                        'nombre' => $p->nombre_evento ?? 'Evento sin nombre',
                        'estado' => $p->estado,
                        'monto' => $p->monto_garantia,
                        'cantidad_items' => $p->cantidad,
                        'referencia' => "Evento #{$p->id}",
                        'observaciones' => $p->observaciones,
                        'link' => route('prestamos.eventos.show', $p->id),
                    ]);
                $vencimientos = array_merge($vencimientos, $prestamosEvento->toArray());
            }

            // Préstamos Proveedor
            if (in_array('prestamos', $tipos)) {
                $prestamosProveedor = PrestamoProveedor::query()
                    ->with('proveedor')
                    ->whereBetween('fecha_esperada_devolucion', [$fechaInicio, $fechaFin])
                    ->when($busqueda, fn($q) =>
                        $q->whereHas('proveedor', fn($sq) =>
                            $sq->whereRaw('LOWER(nombre) like LOWER(?)', ["%{$busqueda}%"])
                        )
                    )
                    ->when($estados, fn($q) => $q->whereRaw('LOWER(estado) IN (' . implode(',', array_fill(0, count($estados), 'LOWER(?)')) . ')', $estados), fn($q) => $q->whereRaw('LOWER(estado) != ?', ['cancelado']))
                    ->get()
                    ->map(fn($p) => [
                        'id' => $p->id,
                        'tipo' => 'prestamo_proveedor',
                        'categoria' => 'Préstamo proveedor',
                        'fecha' => $p->fecha_esperada_devolucion->format('Y-m-d'),
                        'nombre' => $p->proveedor?->nombre ?? 'N/A',
                        'estado' => $p->estado,
                        'monto' => $p->monto_garantia,
                        'cantidad_items' => $p->detalles()->count(),
                        'referencia' => "Préstamo #{$p->id}",
                        'observaciones' => $p->observaciones,
                        'link' => route('prestamos.proveedores.show', $p->id),
                    ]);
                $vencimientos = array_merge($vencimientos, $prestamosProveedor->toArray());
            }

            // Cuentas por Cobrar
            if (in_array('cuentas', $tipos)) {
                $cuentasPorCobrar = CuentaPorCobrar::query()
                    ->with('cliente', 'venta')
                    ->whereBetween('fecha_vencimiento', [$fechaInicio, $fechaFin])
                    ->when($busqueda, fn($q) =>
                        $q->whereHas('cliente', fn($sq) =>
                            $sq->whereRaw('LOWER(nombre) like LOWER(?)', ["%{$busqueda}%"])
                        )
                    )
                    ->when($estados, fn($q) => $q->whereRaw('LOWER(estado) IN (' . implode(',', array_fill(0, count($estados), 'LOWER(?)')) . ')', $estados), fn($q) => $q->whereRaw('LOWER(estado) != ?', ['anulado']))
                    ->get()
                    ->map(fn($c) => [
                        'id' => $c->id,
                        'tipo' => 'cuenta_por_cobrar',
                        'categoria' => 'Cuenta por cobrar',
                        'fecha' => $c->fecha_vencimiento->format('Y-m-d'),
                        'nombre' => $c->cliente?->nombre ?? 'N/A',
                        'estado' => $c->estado,
                        'monto' => $c->saldo,
                        'cantidad_items' => $c->venta?->detalles()->count() ?? 0,
                        'referencia' => $c->referencia_documento ?? "CxC #{$c->id}",
                        'observaciones' => $c->descripcion,
                        'link' => route('ventas.show', $c->venta_id),
                    ]);
                $vencimientos = array_merge($vencimientos, $cuentasPorCobrar->toArray());
            }

            // Lotes de productos por vencer (solo con stock)
            if (in_array('lotes', $tipos)) {
                $vencimientos = array_merge($vencimientos, $this->seguro('lotes', fn() => $this->lotesDelMes($fechaInicio, $fechaFin, $busqueda, $estados)));
            }

            // Proformas por vencer
            if (in_array('proformas', $tipos)) {
                $vencimientos = array_merge($vencimientos, $this->seguro('proformas', fn() => $this->proformasDelMes($fechaInicio, $fechaFin, $busqueda, $estados)));
            }

            // Entregas programadas
            if (in_array('entregas', $tipos)) {
                $vencimientos = array_merge($vencimientos, $this->seguro('entregas', fn() => $this->entregasDelMes($fechaInicio, $fechaFin, $busqueda, $estados)));
            }

            // Ordenar por fecha
            usort($vencimientos, fn($a, $b) => strcmp($a['fecha'], $b['fecha']));

            return response()->json([
                'success' => true,
                'data' => $vencimientos,
                'mes' => $mes,
                'total' => count($vencimientos),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Ejecuta una fuente del calendario sin tumbar el resto si falla.
     */
    private function seguro(string $fuente, callable $fn): array
    {
        try {
            return $fn();
        } catch (\Throwable $e) {
            Log::warning("Calendario vencimientos: fuente '{$fuente}' falló", ['error' => $e->getMessage()]);

            return [];
        }
    }

    /**
     * Lotes (StockProducto) cuya fecha de vencimiento cae en el mes y aún tienen stock.
     * Estado: VENCIDO si la fecha ya pasó, ACTIVO si no.
     */
    private function lotesDelMes(Carbon $inicio, Carbon $fin, string $busqueda, array $estados): array
    {
        $hoy = now()->startOfDay();

        return StockProducto::query()
            ->with(['producto:id,nombre', 'almacen:id,nombre'])
            ->whereNotNull('fecha_vencimiento')
            ->whereBetween('fecha_vencimiento', [$inicio, $fin])
            ->where('cantidad', '>', 0)
            ->when($busqueda, fn($q) => $q->where(fn($sq) =>
                $sq->whereRaw('LOWER(lote) like LOWER(?)', ["%{$busqueda}%"])
                    ->orWhereHas('producto', fn($pq) => $pq->whereRaw('LOWER(nombre) like LOWER(?)', ["%{$busqueda}%"]))
            ))
            ->get()
            ->map(function ($s) use ($hoy) {
                $estado = $s->fecha_vencimiento->lt($hoy) ? 'VENCIDO' : 'ACTIVO';
                $partes = array_filter([
                    $s->lote ? "Lote {$s->lote}" : null,
                    $s->almacen?->nombre,
                    "{$s->cantidad} u.",
                ]);

                return [
                    'id' => $s->id,
                    'tipo' => 'lote_producto',
                    'categoria' => 'Lote de producto',
                    'fecha' => $s->fecha_vencimiento->format('Y-m-d'),
                    'nombre' => $s->producto?->nombre ?? 'Producto N/A',
                    'estado' => $estado,
                    'monto' => round((float) $s->cantidad * (float) ($s->precio_costo ?? 0), 2),
                    'cantidad_items' => (int) $s->cantidad,
                    'referencia' => implode(' · ', $partes),
                    'observaciones' => null,
                    'link' => route('productos.edit', $s->producto_id),
                ];
            })
            ->when($estados, fn($c) => $c->filter(fn($v) => in_array(strtolower($v['estado']), array_map('strtolower', $estados))))
            ->values()
            ->toArray();
    }

    /**
     * Proformas cuya validez vence en el mes.
     * Por defecto excluye estados cerrados (convertida, rechazada, borrador).
     */
    private function proformasDelMes(Carbon $inicio, Carbon $fin, string $busqueda, array $estados): array
    {
        return Proforma::query()
            ->with(['cliente:id,nombre', 'estadoLogistica:id,codigo,nombre'])
            ->withCount('detalles')
            ->whereBetween('fecha_vencimiento', [$inicio, $fin])
            ->when($busqueda, fn($q) => $q->where(fn($sq) =>
                $sq->whereRaw('LOWER(numero) like LOWER(?)', ["%{$busqueda}%"])
                    ->orWhereHas('cliente', fn($cq) => $cq->whereRaw('LOWER(nombre) like LOWER(?)', ["%{$busqueda}%"]))
            ))
            ->when(
                $estados,
                fn($q) => $q->whereHas('estadoLogistica', fn($eq) => $eq->whereIn(DB::raw('LOWER(codigo)'), array_map('strtolower', $estados))),
                fn($q) => $q->whereHas('estadoLogistica', fn($eq) => $eq->whereNotIn('codigo', [Proforma::CONVERTIDA, Proforma::RECHAZADA, 'BORRADOR']))
            )
            ->get()
            ->map(fn($p) => [
                'id' => $p->id,
                'tipo' => 'proforma',
                'categoria' => 'Proforma',
                'fecha' => $p->fecha_vencimiento->format('Y-m-d'),
                'nombre' => $p->cliente?->nombre ?? 'Cliente N/A',
                'estado' => $p->estadoLogistica?->codigo ?? 'PENDIENTE',
                'monto' => (float) $p->total,
                'cantidad_items' => (int) $p->detalles_count,
                'referencia' => $p->numero ?? "Proforma #{$p->id}",
                'observaciones' => $p->observaciones,
                'link' => route('proformas.show', $p->id),
            ])
            ->toArray();
    }

    /**
     * Entregas programadas en el mes. Por defecto excluye las canceladas.
     */
    private function entregasDelMes(Carbon $inicio, Carbon $fin, string $busqueda, array $estados): array
    {
        return Entrega::query()
            ->with(['chofer:id,name', 'localidad:id,nombre', 'estadoEntrega:id,codigo,nombre'])
            ->withCount('ventas')
            ->withSum('ventas', 'total')
            ->whereBetween('fecha_programada', [$inicio, $fin->copy()->endOfDay()])
            ->when($busqueda, fn($q) => $q->where(fn($sq) =>
                $sq->whereRaw('LOWER(numero_entrega) like LOWER(?)', ["%{$busqueda}%"])
                    ->orWhereHas('chofer', fn($cq) => $cq->whereRaw('LOWER(name) like LOWER(?)', ["%{$busqueda}%"]))
                    ->orWhereHas('localidad', fn($lq) => $lq->whereRaw('LOWER(nombre) like LOWER(?)', ["%{$busqueda}%"]))
            ))
            ->when(
                $estados,
                fn($q) => $q->whereHas('estadoEntrega', fn($eq) => $eq->whereIn(DB::raw('LOWER(codigo)'), array_map('strtolower', $estados))),
                fn($q) => $q->where(fn($sq) =>
                    $sq->whereDoesntHave('estadoEntrega')
                        ->orWhereHas('estadoEntrega', fn($eq) => $eq->where('codigo', '!=', Entrega::ESTADO_CANCELADA))
                )
            )
            ->get()
            ->map(function ($e) {
                $destino = $e->localidad?->nombre;
                $chofer = $e->chofer?->name;

                return [
                    'id' => $e->id,
                    'tipo' => 'entrega',
                    'categoria' => 'Entrega',
                    'fecha' => $e->fecha_programada->format('Y-m-d'),
                    'nombre' => $destino ?? $chofer ?? 'Entrega sin destino',
                    'estado' => $e->estadoEntrega?->codigo ?? ($e->getRawOriginal('estado') ?: 'PROGRAMADO'),
                    'monto' => round((float) ($e->ventas_sum_total ?? 0), 2),
                    'cantidad_items' => (int) $e->ventas_count,
                    'referencia' => implode(' · ', array_filter([
                        $e->numero_entrega ?? "Entrega #{$e->id}",
                        $destino && $chofer ? $chofer : null,
                        "{$e->ventas_count} venta(s)",
                    ])),
                    'observaciones' => $e->observaciones,
                    'link' => route('logistica.entregas.show', $e->id),
                ];
            })
            ->toArray();
    }
}
