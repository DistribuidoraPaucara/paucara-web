<?php

namespace App\Services\Prestamos\Concerns;

use Illuminate\Support\Facades\DB;

/**
 * Reparto por almacén de una devolución (clientes y eventos).
 *
 * Lo pendiente de cada almacén es lo prestado ahí menos lo ya devuelto (buen estado + dañadas)
 * en devoluciones NO anuladas. Si el formulario envía un reparto válido se respeta; si no,
 * se reparte FIFO (primero el almacén registrado primero).
 */
trait RepartoDevolucionAlmacenes
{
    /**
     * @param string $tablaAlmacenes     prestamo_cliente_almacenes | prestamo_evento_almacenes
     * @param string $tablaDevAlmacenes  devolucion_cliente_detalle_almacenes | devolucion_evento_detalle_almacenes
     * @param string $tablaDevDetalle    devolucion_cliente_detalle | devolucion_evento_detalle
     * @param string $tablaDevolucion    devolucion_cliente | devolucion_evento
     * @param string $fkDetallePrestamo  prestamo_cliente_detalle_id | prestamo_evento_detalle_id
     * @param string $fkDevDetalle       devolucion_cliente_detalle_id | devolucion_evento_detalle_id
     * @param string $fkDevolucion       devolucion_cliente_id | devolucion_evento_id
     * @return array<int, array{almacenes_prestables_id:int, prestado:int, pendiente:int, es_proveedor:bool}>
     */
    protected function pendientesPorAlmacen(
        int $detalleId,
        string $tablaAlmacenes,
        string $tablaDevAlmacenes,
        string $tablaDevDetalle,
        string $tablaDevolucion,
        string $fkDetallePrestamo,
        string $fkDevDetalle,
        string $fkDevolucion,
    ): array {
        $prestados = DB::table($tablaAlmacenes)
            ->where($fkDetallePrestamo, $detalleId)
            ->orderBy('id')
            ->get();

        $devueltos = DB::table("{$tablaDevAlmacenes} as da")
            ->join("{$tablaDevDetalle} as dd", "da.{$fkDevDetalle}", '=', 'dd.id')
            ->join("{$tablaDevolucion} as d", "dd.{$fkDevolucion}", '=', 'd.id')
            ->where("dd.{$fkDetallePrestamo}", $detalleId)
            ->where(fn($w) => $w->whereNull('d.estado')->orWhere('d.estado', '!=', 'ANULADA'))
            ->groupBy('da.almacenes_prestables_id')
            ->selectRaw('da.almacenes_prestables_id, SUM(da.cantidad_devuelta + da."cantidad_dañada_total") as total')
            ->pluck('total', 'almacenes_prestables_id');

        $out = [];
        foreach ($prestados as $a) {
            $id = (int) $a->almacenes_prestables_id;
            $prestado = (int) $a->cantidad;
            if (isset($out[$id])) {
                // Un mismo almacén registrado dos veces: se acumula
                $out[$id]['prestado'] += $prestado;
                $out[$id]['pendiente'] += $prestado;
                continue;
            }
            $out[$id] = [
                'almacenes_prestables_id' => $id,
                'prestado' => $prestado,
                'pendiente' => $prestado - (int) ($devueltos[$id] ?? 0),
                'es_proveedor' => (bool) ($a->es_proveedor ?? false),
            ];
        }
        foreach ($out as &$a) {
            $a['pendiente'] = max(0, $a['pendiente']);
        }

        return $out;
    }

    /**
     * Devuelve las filas por almacén [almacenes_prestables_id, cantidad_devuelta, cantidad_dañada_total, es_proveedor].
     *
     * @param array $pendientes  resultado de pendientesPorAlmacen()
     * @param array|null $manual devolucion_almacenes enviado por el formulario
     * @throws \Exception si lo pedido no cabe en lo pendiente de los almacenes
     */
    protected function repartirDevolucion(array $pendientes, int $bueno, int $danadas, ?array $manual = null): array
    {
        if ($bueno + $danadas <= 0) {
            return [];
        }

        // 1) Reparto del formulario, si cuadra con los totales y con lo pendiente de cada almacén
        if (!empty($manual)) {
            $filas = [];
            $sumaBueno = 0;
            $sumaDanadas = 0;
            $valido = true;
            foreach ($manual as $m) {
                $id = (int) ($m['almacenes_prestables_id'] ?? 0);
                $b = (int) ($m['cantidad_devuelta'] ?? 0);
                $d = (int) ($m['cantidad_dañada_total'] ?? 0);
                if ($b < 0 || $d < 0 || !isset($pendientes[$id]) || isset($filas[$id]) || $b + $d > $pendientes[$id]['pendiente']) {
                    $valido = false;
                    break;
                }
                if ($b + $d === 0) {
                    continue;
                }
                $filas[$id] = [
                    'almacenes_prestables_id' => $id,
                    'cantidad_devuelta' => $b,
                    'cantidad_dañada_total' => $d,
                    'es_proveedor' => $pendientes[$id]['es_proveedor'],
                ];
                $sumaBueno += $b;
                $sumaDanadas += $d;
            }
            if ($valido && $sumaBueno === $bueno && $sumaDanadas === $danadas) {
                return array_values($filas);
            }
        }

        // 2) FIFO: primero las buenas, luego las dañadas, sin pasar lo pendiente de cada almacén
        $filas = [];
        $restoBueno = $bueno;
        $restoDanadas = $danadas;
        foreach ($pendientes as $id => $a) {
            $libre = $a['pendiente'];
            $b = min($restoBueno, $libre);
            $libre -= $b;
            $d = min($restoDanadas, $libre);
            if ($b + $d > 0) {
                $filas[] = [
                    'almacenes_prestables_id' => $id,
                    'cantidad_devuelta' => $b,
                    'cantidad_dañada_total' => $d,
                    'es_proveedor' => $a['es_proveedor'],
                ];
            }
            $restoBueno -= $b;
            $restoDanadas -= $d;
            if ($restoBueno + $restoDanadas === 0) {
                break;
            }
        }

        if ($restoBueno + $restoDanadas > 0) {
            $pendienteTotal = array_sum(array_column($pendientes, 'pendiente'));
            throw new \Exception(
                'Se intenta devolver ' . ($bueno + $danadas) . " unidades pero solo quedan {$pendienteTotal} pendientes en los almacenes del préstamo."
            );
        }

        return $filas;
    }
}
