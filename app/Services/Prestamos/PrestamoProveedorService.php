<?php

namespace App\Services\Prestamos;

use App\Models\AlmacenPrestable;
use App\Models\PrestamoProveedor;
use App\Models\PrestamoProveedorDetalle;
use App\Models\PrestamoProveedorAlmacen;
use App\Models\DevolucionProveedor;
use App\Models\DevolucionProveedorDetalle;
use App\Models\DevolucionProveedorDetalleAlmacen;
use App\Models\MovimientoPrestable;
use App\Models\PrestableStock;
use App\Services\MovimientoPrestableService;
use App\Services\Prestamos\Concerns\RepartoDevolucionAlmacenes;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;

/**
 * PrestamoProveedorService
 *
 * Gestiona préstamos y compras de canastillas/embases de proveedores
 */
class PrestamoProveedorService
{
    use ManejaGarantia;
    use RepartoDevolucionAlmacenes;

    /** Motivo del último fallo de registrarDevolucion (para mostrarlo al usuario). */
    public ?string $ultimoError = null;

    private PrestableStockService $stockService;
    private MovimientoPrestableService $movimientoService;

    public function __construct(PrestableStockService $stockService, MovimientoPrestableService $movimientoService)
    {
        $this->stockService = $stockService;
        $this->movimientoService = $movimientoService;
    }

    /** Lo recibido y lo pendiente de devolver de cada almacén de un detalle (sin devoluciones anuladas). */
    private function pendientesProveedor(int $detalleId): array
    {
        return $this->pendientesPorAlmacen(
            $detalleId,
            'prestamo_proveedor_almacenes',
            'devolucion_proveedor_detalle_almacenes',
            'devolucion_proveedor_detalle',
            'devolucion_proveedor',
            'prestamo_proveedor_detalle_id',
            'devolucion_proveedor_detalle_id',
            'devolucion_proveedor_id',
        );
    }

    /**
     * Aplica (o revierte, con $anular) en un almacén el efecto de devolver al proveedor:
     * buenas → salen de sin_liquido (le entrego los vacíos), todo → baja la deuda con el proveedor,
     * dañadas → proveedor_dañada. Disponible (llenos) no cambia.
     */
    private function moverStockDevolucion(
        int $prestableId,
        int $almacenId,
        int $buenas,
        int $danadas,
        PrestamoProveedor $prestamo,
        int $devolucionId,
        bool $anular,
        string $observaciones,
    ): void {
        if ($buenas + $danadas <= 0) {
            return;
        }

        $stock = PrestableStock::firstOrCreate([
            'prestable_id' => $prestableId,
            'almacenes_prestables_id' => $almacenId,
        ]);
        if ($stock->wasRecentlyCreated) {
            $stock->refresh();
        }

        $antes = [
            'disponible' => (int) ($stock->cantidad_disponible ?? 0),
            'sin_liquido' => (int) ($stock->cantidad_sin_liquido ?? 0),
            'cliente' => (int) ($stock->cantidad_cliente_deudor ?? 0),
            'proveedor' => (int) ($stock->cantidad_proveedor_acreedor ?? 0),
            'evento' => (int) ($stock->cantidad_evento_deudor ?? 0),
            'cliente_dañada' => (int) ($stock->cantidad_cliente_dañada ?? 0),
            'proveedor_dañada' => (int) ($stock->cantidad_proveedor_dañada ?? 0),
            'evento_dañada' => (int) ($stock->cantidad_evento_dañada ?? 0),
        ];

        // Para devolver hay que tener los vacíos (sin_liquido); al anular se reponen sin validar
        if (!$anular && $antes['sin_liquido'] < $buenas) {
            $nombre = \App\Models\Prestable::whereKey($prestableId)->value('nombre') ?? "#{$prestableId}";
            throw new \Exception("Sin líquido insuficiente de {$nombre}: hay {$antes['sin_liquido']} vacíos y se quieren devolver {$buenas}.");
        }

        $signo = $anular ? -1 : 1;
        $stock->update([
            'cantidad_sin_liquido' => $antes['sin_liquido'] - $signo * $buenas,
            'cantidad_proveedor_acreedor' => max(0, $antes['proveedor'] - $signo * ($buenas + $danadas)),
            'cantidad_proveedor_dañada' => max(0, $antes['proveedor_dañada'] + $signo * $danadas),
        ]);
        $stock->refresh();

        $this->movimientoService->registrarMovimiento([
            'prestable_stock_id' => $stock->id,
            'almacenes_prestables_id' => $almacenId,
            'usuario_id' => Auth::id(),
            'tipo' => $anular ? 'ENTRADA' : 'SALIDA',
            'cantidad' => $anular ? ($buenas + $danadas) : -($buenas + $danadas),
            'cantidad_dañada_registrada' => $signo * $danadas,
            'cantidad_dañada_total' => $signo * $danadas,
            'disponible_anterior' => $antes['disponible'],
            'disponible_posterior' => $antes['disponible'],
            'cantidad_sin_liquido_anterior' => $antes['sin_liquido'],
            'cantidad_sin_liquido_posterior' => $stock->cantidad_sin_liquido,
            'prestamo_cliente_anterior' => $antes['cliente'],
            'prestamo_cliente_posterior' => $stock->cantidad_cliente_deudor,
            'prestamo_evento_anterior' => $antes['evento'],
            'prestamo_evento_posterior' => $stock->cantidad_evento_deudor,
            'prestamo_proveedor_anterior' => $antes['proveedor'],
            'prestamo_proveedor_posterior' => $stock->cantidad_proveedor_acreedor,
            'cantidad_cliente_dañada_anterior' => $antes['cliente_dañada'],
            'cantidad_cliente_dañada_posterior' => $stock->cantidad_cliente_dañada,
            'cantidad_evento_dañada_anterior' => $antes['evento_dañada'],
            'cantidad_evento_dañada_posterior' => $stock->cantidad_evento_dañada,
            'cantidad_proveedor_dañada_anterior' => $antes['proveedor_dañada'],
            'cantidad_proveedor_dañada_posterior' => $stock->cantidad_proveedor_dañada ?? 0,
            'categoria_afectada' => $anular ? 'prestamo_proveedor_anulacion' : 'prestamo_proveedor',
            'motivo' => $anular ? 'Anulación de devolución a proveedor' : 'Devolución a proveedor',
            'numero_referencia' => $prestamo->id,
            'referencia_tipo' => $anular ? 'ANULACION_DEVOLUCION_PROVEEDOR' : 'DEVOLUCION_PROVEEDOR',
            'referencia_id' => $devolucionId,
            'observaciones' => $observaciones,
        ]);
    }

    /** Recalcula el estado de los detalles y del préstamo según lo devuelto (sin anuladas). */
    private function actualizarEstadoPrestamo(PrestamoProveedor $prestamo): void
    {
        foreach ($prestamo->detalles()->get() as $detalle) {
            $devuelto = (int) $detalle->devolucionDetalles()
                ->whereHas('devolucion', fn($q) => $q->where(fn($w) => $w->whereNull('estado')->orWhere('estado', '!=', 'ANULADA')))
                ->sum(DB::raw('cantidad_devuelta + cantidad_dañada_total'));
            $estado = $devuelto >= $detalle->cantidad_prestada ? 'COMPLETAMENTE_DEVUELTO' : ($devuelto > 0 ? 'PARCIALMENTE_DEVUELTO' : 'ACTIVO');
            if ($detalle->estado !== $estado) {
                $detalle->update(['estado' => $estado]);
            }
        }

        $estados = $prestamo->detalles()->pluck('estado');
        $nuevo = $estados->every(fn($e) => $e === 'COMPLETAMENTE_DEVUELTO')
            ? 'COMPLETAMENTE_DEVUELTO'
            : ($estados->contains(fn($e) => $e !== 'ACTIVO') ? 'PARCIALMENTE_DEVUELTO' : 'ACTIVO');
        if ($prestamo->estado !== $nuevo) {
            $prestamo->update(['estado' => $nuevo]);
        }
    }

    /**
     * Obtener un almacén de proveedor activo para operar con stock de prestables.
     */
    private function obtenerAlmacenProveedorId(): int
    {
        $almacenId = AlmacenPrestable::proveedores()
            ->where('activo', true)
            ->orderBy('id')
            ->value('id');

        if (!$almacenId) {
            throw new \RuntimeException('No existe un almacén de proveedores activo para registrar el movimiento.');
        }

        return (int) $almacenId;
    }

    /**
     * Recibir stock de proveedor en múltiples almacenes seleccionados
     * Distribuye la cantidad entre los almacenes especificados y registra movimientos
     */
    private function recibirStockEnAlmacenesSeleccionados(
        int $prestableId,
        int $cantidad,
        array $almacenesIds,
        bool $esCompra,
        int $prestamoId
    ): array {
        try {
            return DB::transaction(function () use ($prestableId, $cantidad, $almacenesIds, $esCompra, $prestamoId) {
                $cantidadRestante = $cantidad;
                $detallesPorAlmacen = [];

                foreach ($almacenesIds as $almacenId) {
                    if ($cantidadRestante <= 0) break;

                    $stock = PrestableStock::where('prestable_id', $prestableId)
                        ->where('almacenes_prestables_id', $almacenId)
                        ->first();

                    // Registrar cantidad en este almacén (los detalles simplemente registran la entrada)
                    $cantidadARegistrar = min($cantidadRestante, $cantidad);

                    // Obtener valores ANTES de actualizar
                    $disponibleAntes = $stock->cantidad_disponible ?? 0;
                    $prestamoClienteAntes = $stock->cantidad_cliente_deudor ?? 0;
                    $prestamoProveedorAntes = $stock->cantidad_proveedor_acreedor ?? 0;
                    $vendidaAntes = 0;

                    // Actualizar stock según tipo de operación
                    if ($stock && ($esCompra || !$esCompra)) {
                        $updateData = [
                            'cantidad_disponible' => $stock->cantidad_disponible + $cantidadARegistrar,
                        ];
                        if ($esCompra) {
                            // Compra: solo incrementa disponible
                        } else {
                            // Préstamo de proveedor
                            $updateData['cantidad_proveedor_acreedor'] = $stock->cantidad_proveedor_acreedor + $cantidadARegistrar;
                        }
                        $stock->update($updateData);
                    }

                    // Registrar movimiento
                    $this->movimientoService->registrarMovimiento([
                        'prestable_stock_id' => $stock->id,
                        'almacenes_prestables_id' => $almacenId,
                        'usuario_id' => Auth::id(),
                        'tipo' => 'ENTRADA',
                        'cantidad' => $cantidadARegistrar,
                        'disponible_anterior' => $disponibleAntes,
                        'prestamo_cliente_anterior' => $prestamoClienteAntes,
                        'prestamo_proveedor_anterior' => $prestamoProveedorAntes,
                        'vendida_anterior' => $vendidaAntes,
                        'disponible_posterior' => $stock->cantidad_disponible,
                        'prestamo_cliente_posterior' => $stock->cantidad_cliente_deudor,
                        'prestamo_proveedor_posterior' => $stock->cantidad_proveedor_acreedor,
                        'vendida_posterior' => 0,
                        'categoria_afectada' => 'prestamo_proveedor',
                        'motivo' => $esCompra ? 'Compra de prestable' : 'Préstamo de proveedor',
                        'numero_referencia' => $prestamoId,
                        'referencia_tipo' => 'PRESTAMO_PROVEEDOR',
                        'referencia_id' => $prestamoId,
                    ]);

                    $detallesPorAlmacen[] = [
                        'almacen_id' => $almacenId,
                        'cantidad' => $cantidadARegistrar,
                    ];

                    $cantidadRestante -= $cantidadARegistrar;
                }

                return [
                    'exito' => true,
                    'cantidad_recibida' => $cantidad,
                    'detalles_por_almacen' => $detallesPorAlmacen,
                ];
            });
        } catch (\Exception $e) {
            Log::error('Error recibiendo stock en almacenes para préstamo proveedor', [
                'prestable_id' => $prestableId,
                'cantidad' => $cantidad,
                'almacenes_ids' => $almacenesIds,
                'error' => $e->getMessage(),
            ]);
            return ['exito' => false, 'error' => $e->getMessage()];
        }
    }

    /**
     * Registrar préstamo/compra de proveedor
     *
     * @param array $datos
     * {
     *   'prestable_id': int,
     *   'proveedor_id': int,
     *   'cantidad': int,
     *   'es_compra': bool,
     *   'precio_unitario': ?float,
     *   'numero_documento': ?string,
     *   'fecha_prestamo': date,
     *   'fecha_esperada_devolucion': ?date,
     * }
     */
    public function crearPrestamo(array $datos): PrestamoProveedor|false
    {
        try {
            Log::info('📝 Iniciando creación de préstamo de proveedor', [
                'datos_recibidos' => $datos,
            ]);

            return DB::transaction(function () use ($datos) {
                // ✅ NUEVO: Crear registro encabezado de préstamo (sin prestable_id ni cantidad)
                $prestamo = PrestamoProveedor::create([
                    'proveedor_id' => $datos['proveedor_id'],
                    'almacenes_prestables_id' => $datos['almacenes_prestables_id'],
                    'chofer_id' => $datos['chofer_id'] ?? null,
                    'vehiculo_asignado' => $datos['vehiculo_asignado'] ?? null,
                    'compra_id' => $datos['compra_id'] ?? null,
                    'es_compra' => $datos['es_compra'],
                    'monto_garantia' => $datos['monto_garantia'] ?? 0,
                    'fecha_prestamo' => $datos['fecha_prestamo'],
                    'fecha_esperada_devolucion' => $datos['fecha_esperada_devolucion'] ?? null,
                    'referencia' => $datos['referencia'] ?? null,
                    'solo_deuda' => $datos['solo_deuda'] ?? false,
                    'observaciones' => $datos['observaciones'] ?? null,
                    'estado' => 'ACTIVO',
                    'created_by' => auth()->id(),
                ]);

                Log::info('✅ Cabecera de préstamo creada', [
                    'prestamo_id' => $prestamo->id,
                    'almacenes_prestables_id' => $prestamo->almacenes_prestables_id,
                    'chofer_id' => $prestamo->chofer_id,
                    'vehiculo_asignado' => $prestamo->vehiculo_asignado,
                ]);

                // ✅ Procesar detalles (múltiples prestables, múltiples almacenes por detalle)
                $almacenIdCabecera = $datos['almacenes_prestables_id'];
                $detalles = $datos['detalles'] ?? [];

                foreach ($detalles as $detalle) {
                    // Crear detalle del préstamo
                    $detalleCreado = PrestamoProveedorDetalle::create([
                        'prestamo_proveedor_id' => $prestamo->id,
                        'prestable_id' => $detalle['prestable_id'],
                        'cantidad_prestada' => $detalle['cantidad'],
                        'estado' => 'ACTIVO',
                    ]);

                    // Determinar almacenes a procesar
                    $almacenesAProcesar = [];
                    if (!empty($detalle['almacenes']) && is_array($detalle['almacenes'])) {
                        // Múltiples almacenes: procesar cada uno específico
                        $almacenesAProcesar = $detalle['almacenes'];
                    } elseif ($almacenIdCabecera) {
                        // Solo cabecera: procesar cabecera
                        $almacenesAProcesar = [
                            ['almacenes_prestables_id' => $almacenIdCabecera, 'cantidad' => (int) $detalle['cantidad']]
                        ];
                    }

                    // Procesar stock de cada almacén
                    foreach ($almacenesAProcesar as $almacenData) {
                        $almacenId = (int) $almacenData['almacenes_prestables_id'];
                        $cantidad = (int) $almacenData['cantidad'];

                        // Obtener stock ANTES de actualizar. Si el almacén aún no tiene fila para este
                        // prestable (p. ej. el primer ingreso a un almacén nuevo) se crea en cero; antes
                        // el registro fallaba al leer $stock->id de null.
                        $stock = PrestableStock::firstOrCreate([
                            'prestable_id' => (int) $detalle['prestable_id'],
                            'almacenes_prestables_id' => $almacenId,
                        ]);
                        if ($stock->wasRecentlyCreated) {
                            $stock->refresh(); // traer los ceros por defecto de la base
                        }
                        $disponibleAntes = $stock->cantidad_disponible ?? 0;
                        $sinLiquidoAntes = $stock->cantidad_sin_liquido ?? 0;
                        $prestamoClienteAntes = $stock->cantidad_cliente_deudor ?? 0;
                        $prestamoProveedorAntes = $stock->cantidad_proveedor_acreedor ?? 0;
                        $prestamoEventoAntes = $stock->cantidad_evento_deudor ?? 0;
                        $clienteDañadaAntes = $stock->cantidad_cliente_dañada ?? 0;
                        $proveedorDañadaAntes = $stock->cantidad_proveedor_dañada ?? 0;
                        $eventoDañadaAntes = $stock->cantidad_evento_dañada ?? 0;
                        $vendidaAntes = 0;

                        // Préstamo de proveedor: la compra asumió que entregué todos los vacíos (sin_liquido −N).
                        // Los k que no llevé siguen conmigo (sin_liquido +k) y quedan como deuda (proveedor +k).
                        // Con solo_deuda esos vacíos ya estaban contados: únicamente sube la deuda.
                        if ($stock && !$datos['es_compra']) {
                            $stock->update([
                                'cantidad_sin_liquido' => $stock->cantidad_sin_liquido + ($prestamo->solo_deuda ? 0 : $cantidad),
                                'cantidad_proveedor_acreedor' => $stock->cantidad_proveedor_acreedor + $cantidad,
                            ]);
                            // Recargar para obtener valores posteriores actualizados
                            $stock->refresh();
                        }

                        // Crear registro en PrestamoProveedorAlmacen
                        PrestamoProveedorAlmacen::create([
                            'prestamo_proveedor_detalle_id' => $detalleCreado->id,
                            'almacenes_prestables_id' => $almacenId,
                            'cantidad' => $cantidad,
                            'es_proveedor' => true,
                        ]);

                        // Registrar movimiento de entrada
                        $movimiento = $this->movimientoService->registrarMovimiento([
                            'prestable_stock_id' => $stock->id,
                            'almacenes_prestables_id' => $almacenId,
                            'usuario_id' => Auth::id(),
                            'tipo' => 'ENTRADA',
                            'cantidad' => $cantidad,
                            'disponible_anterior' => $disponibleAntes,
                            'disponible_posterior' => $disponibleAntes,
                            'cantidad_sin_liquido_anterior' => $sinLiquidoAntes,
                            'cantidad_sin_liquido_posterior' => $stock->cantidad_sin_liquido,
                            'prestamo_cliente_anterior' => $prestamoClienteAntes,
                            'prestamo_cliente_posterior' => $stock->cantidad_cliente_deudor,
                            'prestamo_evento_anterior' => $prestamoEventoAntes,
                            'prestamo_evento_posterior' => $stock->cantidad_evento_deudor,
                            'prestamo_proveedor_anterior' => $prestamoProveedorAntes,
                            'prestamo_proveedor_posterior' => $stock->cantidad_proveedor_acreedor,
                            'cantidad_cliente_dañada_anterior' => $clienteDañadaAntes,
                            'cantidad_cliente_dañada_posterior' => $stock->cantidad_cliente_dañada,
                            'cantidad_evento_dañada_anterior' => $eventoDañadaAntes,
                            'cantidad_evento_dañada_posterior' => $stock->cantidad_evento_dañada,
                            'cantidad_proveedor_dañada_anterior' => $proveedorDañadaAntes,
                            'cantidad_proveedor_dañada_posterior' => $stock->cantidad_proveedor_dañada,
                            'categoria_afectada' => 'prestamo_proveedor',
                            'motivo' => $datos['es_compra'] ? 'Compra de prestable' : 'Préstamo de proveedor',
                            'numero_referencia' => $prestamo->id,
                            'referencia_tipo' => 'PRESTAMO_PROVEEDOR',
                            'referencia_id' => $prestamo->id,
                        ]);

                        Log::info('✅ Movimiento de prestable PROVEEDOR registrado', [
                            'movimiento_id' => $movimiento->id,
                            'prestamo_id' => $prestamo->id,
                            'prestable_id' => $detalle['prestable_id'],
                            'almacen_id' => $almacenId,
                            'cantidad_prestable' => $cantidad,
                            'disponible_anterior' => $disponibleAntes,
                            'disponible_posterior' => $disponibleAntes,
                            'sin_liquido_anterior' => $sinLiquidoAntes,
                            'sin_liquido_posterior' => $stock->cantidad_sin_liquido,
                            'proveedor_acreedor_anterior' => $prestamoProveedorAntes,
                            'proveedor_acreedor_posterior' => $stock->cantidad_proveedor_acreedor,
                        ]);
                    }

                    Log::info('✅ Detalle de préstamo de proveedor registrado', [
                        'prestamo_id' => $prestamo->id,
                        'prestable_id' => $detalle['prestable_id'],
                        'cantidad_total' => $detalle['cantidad'],
                        'cantidad_almacenes' => count($almacenesAProcesar),
                    ]);
                }

                Log::info('✅ Préstamo de proveedor registrado', [
                    'prestamo_id' => $prestamo->id,
                    'proveedor_id' => $datos['proveedor_id'],
                    'cantidad_detalles' => count($detalles),
                    'es_compra' => $datos['es_compra'],
                ]);

                return $prestamo;
            });
        } catch (\Exception $e) {
            Log::error('❌ Error registrando préstamo de proveedor', [
                'error' => $e->getMessage(),
                'datos' => $datos,
            ]);
            return false;
        }
    }

    /**
     * Registrar devolución al proveedor (parcial o total)
     *
     * @param array $datos
     * {
     *   'prestamo_proveedor_detalle_id': int,
     *   'cantidad_devuelta': int,
     *   'observaciones': ?string,
     *   'fecha_devolucion': date,
     * }
     */
    /**
     * Registrar devolución de proveedor con múltiples detalles
     * Estructura: devolucion_proveedor (cabecera) → devolucion_proveedor_detalle (detalles)
     */
    public function registrarDevolucion(array $datos): DevolucionProveedor|false
    {
        $this->ultimoError = null;
        try {
            return DB::transaction(function () use ($datos) {
                // Validar que prestamo existe
                // (bloqueado: la garantía no se puede devolver dos veces)
                $prestamo = PrestamoProveedor::whereKey($datos['prestamo_proveedor_id'])->lockForUpdate()->first();
                if (!$prestamo) {
                    throw new \Exception('Préstamo de proveedor no encontrado');
                }
                $garantiaDevuelta = $this->garantiaADevolver($prestamo, $datos) ?? 0;

                // Almacén de respaldo para préstamos sin registro por almacén
                $almacenCabeceraId = $prestamo->almacenes_prestables_id ?? $this->obtenerAlmacenProveedorId();

                // Crear encabezado de devolución
                $devolucion = DevolucionProveedor::create([
                    'prestamo_proveedor_id' => $datos['prestamo_proveedor_id'],
                    'fecha_devolucion' => $datos['fecha_devolucion'],
                    'monto_cobrado_daño_total' => (float) ($datos['monto_cobrado_daño_total'] ?? 0),
                    'monto_garantia_devuelta_total' => $garantiaDevuelta, // efectivo que nos devuelve el proveedor
                    'observaciones' => $datos['observaciones'] ?? null,
                    'created_by' => $datos['created_by'] ?? null, // ✅ Usuario que creó la devolución
                ]);

                $detalles = $datos['detalles'] ?? [];

                // Procesar cada detalle de devolución
                foreach ($detalles as &$detalleData) {
                    $detalle = PrestamoProveedorDetalle::find($detalleData['prestamo_proveedor_detalle_id']);

                    if (!$detalle) {
                        throw new \Exception('Detalle de préstamo no encontrado: ' . $detalleData['prestamo_proveedor_detalle_id']);
                    }

                    $cantidadDevuelta = (int) ($detalleData['cantidad_devuelta'] ?? 0);
                    $cantidadDañadaTotal = (int) ($detalleData['cantidad_dañada_total'] ?? 0);

                    // Artículo que no vuelve en esta devolución: no se registra nada
                    if ($cantidadDevuelta + $cantidadDañadaTotal <= 0) {
                        continue;
                    }

                    // Misma regla que préstamos de cliente/evento y que anularDevolucion():
                    // cantidad_devuelta = unidades en BUEN ESTADO; cantidad_dañada_total va aparte.
                    // Total que sale hacia el proveedor = buen estado + dañadas.
                    $totalDevolucion = $cantidadDevuelta + $cantidadDañadaTotal;

                    // Lo ya devuelto antes (sin contar devoluciones anuladas)
                    $cantidadYaDevuelta = (int) $detalle->devolucionDetalles()
                        ->whereHas('devolucion', fn($q) => $q->where(fn($w) => $w->whereNull('estado')->orWhere('estado', '!=', 'ANULADA')))
                        ->sum(DB::raw('cantidad_devuelta + cantidad_dañada_total'));

                    $cantidadRestante = $detalle->cantidad_prestada - $cantidadYaDevuelta;

                    // Validar que no devuelve más de lo que queda
                    if ($totalDevolucion > $cantidadRestante) {
                        throw new \Exception("Cantidad a devolver ({$totalDevolucion}) excede cantidad restante ({$cantidadRestante})");
                    }

                    // Crear detalle de devolución
                    $detalleDevolucion = DevolucionProveedorDetalle::create([
                        'devolucion_proveedor_id' => $devolucion->id,
                        'prestamo_proveedor_detalle_id' => $detalle->id,
                        'fecha_devolucion' => $datos['fecha_devolucion'],
                        'cantidad_devuelta' => $cantidadDevuelta,
                        'cantidad_dañada_parcial' => 0,
                        'cantidad_dañada_total' => $cantidadDañadaTotal,
                        'monto_cobrado_daño' => 0,
                        'monto_garantia_devuelta' => 0,
                    ]);

                    // Sale de los almacenes donde se recibió el préstamo (reparto del formulario o FIFO)
                    $pendientes = $this->pendientesProveedor($detalle->id);
                    $filas = empty($pendientes)
                        ? [['almacenes_prestables_id' => (int) $almacenCabeceraId, 'cantidad_devuelta' => $cantidadDevuelta, 'cantidad_dañada_total' => $cantidadDañadaTotal]]
                        : $this->repartirDevolucion(
                            $pendientes,
                            $cantidadDevuelta,
                            $cantidadDañadaTotal,
                            is_array($detalleData['devolucion_almacenes'] ?? null) ? $detalleData['devolucion_almacenes'] : null,
                        );

                    $obs = trim(
                        'Devueltas: ' . $totalDevolucion .
                        ($cantidadDañadaTotal > 0 ? ' | Buenas: ' . $cantidadDevuelta . ' | Dañadas: ' . $cantidadDañadaTotal : '') .
                        (!empty($datos['observaciones']) ? ' | ' . $datos['observaciones'] : '')
                    );

                    foreach ($filas as $fila) {
                        $almId = (int) $fila['almacenes_prestables_id'];
                        $b = (int) $fila['cantidad_devuelta'];
                        $d = (int) $fila['cantidad_dañada_total'];
                        if (!empty($pendientes)) {
                            DevolucionProveedorDetalleAlmacen::create([
                                'devolucion_proveedor_detalle_id' => $detalleDevolucion->id,
                                'almacenes_prestables_id' => $almId,
                                'cantidad_devuelta' => $b,
                                'cantidad_dañada_total' => $d,
                            ]);
                        }
                        $this->moverStockDevolucion($detalle->prestable_id, $almId, $b, $d, $prestamo, $devolucion->id, false, $obs);
                    }
                }

                if ($devolucion->detalles()->count() === 0) {
                    throw new \Exception('No hay unidades para devolver.');
                }

                $this->actualizarEstadoPrestamo($prestamo);

                Log::info('✅ Devolución a proveedor registrada', [
                    'devolucion_id' => $devolucion->id,
                    'prestamo_proveedor_id' => $datos['prestamo_proveedor_id'],
                    'cantidad_detalles' => count($detalles),
                ]);

                // La notificación la dispara el controlador una vez confirmada la transacción

                return $devolucion->load('detalles');
            });
        } catch (\Exception $e) {
            Log::error('❌ Error registrando devolución a proveedor', [
                'error' => $e->getMessage(),
                'datos' => $datos,
            ]);
            $this->ultimoError = trim(preg_replace('/^\\W+/u', '', $e->getMessage()));
            return false;
        }
    }

    /**
     * Obtener préstamos activos de un proveedor
     */
    public function obtenerPrestamosActivos(int $proveedorId): array
    {
        return PrestamoProveedor::where('proveedor_id', $proveedorId)
            ->where('estado', 'ACTIVO')
            ->with(['detalles.prestable', 'detalles.devolucionDetalles'])
            ->get()
            ->toArray();
    }

    /**
     * Obtener deuda total a un proveedor
     */
    public function obtenerDeudaTotal(int $proveedorId): float
    {
        $prestamosActivos = PrestamoProveedor::where('proveedor_id', $proveedorId)
            ->whereIn('estado', ['ACTIVO', 'PARCIALMENTE_DEVUELTO'])
            ->with(['detalles.devolucionDetalles'])
            ->get();

        $deudaTotal = 0;

        foreach ($prestamosActivos as $prestamo) {
            // ✅ NUEVO: Iterar detalles para calcular deuda
            foreach ($prestamo->detalles as $detalle) {
                // Cantidad aún pendiente de devolver en este detalle
                $totalDevueltoDetalle = $detalle->devolucionDetalles->sum('cantidad_devuelta');
                $pendiente = $detalle->cantidad_prestada - $totalDevueltoDetalle;

                // Si es compra, se cobra por cada canastilla
                if ($prestamo->es_compra && $detalle->precio_unitario) {
                    $deudaTotal += $pendiente * $detalle->precio_unitario;
                }
            }
        }

        return $deudaTotal;
    }

    /**
     * Obtener resumen de préstamo
     */
    public function obtenerResumen(int $prestamoId): array|false
    {
        $prestamo = PrestamoProveedor::with(['detalles.devolucionDetalles', 'detalles.prestable'])->find($prestamoId);

        if (!$prestamo) {
            return false;
        }

        // ✅ NUEVO: Calcular totales de todos los detalles
        $cantidadTotal = 0;
        $totalDevuelto = 0;
        $montoDeuda = 0;

        foreach ($prestamo->detalles as $detalle) {
            $cantidadTotal += $detalle->cantidad_prestada;
            $totalDevueltoDetalle = $detalle->devolucionDetalles->sum('cantidad_devuelta');
            $totalDevuelto += $totalDevueltoDetalle;
            $pendiente = $detalle->cantidad_prestada - $totalDevueltoDetalle;

            if ($prestamo->es_compra && $detalle->precio_unitario) {
                $montoDeuda += $pendiente * $detalle->precio_unitario;
            }
        }

        $pendiente = $cantidadTotal - $totalDevuelto;

        return [
            'prestamo' => $prestamo,
            'cantidad_original' => $cantidadTotal,
            'cantidad_devuelta' => $totalDevuelto,
            'cantidad_pendiente' => $pendiente,
            'devoluciones' => $prestamo->detalles->flatMap(fn($d) => $d->devoluciones),
            'estado' => $prestamo->estado,
            'monto_deuda' => $montoDeuda,
        ];
    }

    /**
     * Anular préstamo a proveedor
     * Devuelve automáticamente el stock al almacén
     */
    /**
     * Anular préstamo a proveedor - cancela y devuelve stock al almacén
     * ✅ CORREGIDO: Itera por PrestamoProveedorAlmacen (como al crear)
     * Genera 1 movimiento por almacén del detalle, NO movimientos extras
     *
     * @param int $prestamoId ID del préstamo
     * @param ?string $razonAnulacion Razón de la anulación
     */
    public function anularPrestamo(int $prestamoId, ?string $razonAnulacion = null): PrestamoProveedor|false
    {
        try {
            return DB::transaction(function () use ($prestamoId, $razonAnulacion) {
                $prestamo = PrestamoProveedor::with(['detalles.almacenes'])->find($prestamoId);

                if (!$prestamo) {
                    throw new \Exception('Préstamo a proveedor no encontrado');
                }

                if ($prestamo->estado === 'CANCELADO') {
                    throw new \Exception('El préstamo ya está anulado');
                }

                // ✅ ITERAR POR CADA DETALLE
                foreach ($prestamo->detalles as $detalle) {
                    // Si el detalle ya está completamente devuelto, solo cambiar estado
                    if ($detalle->estado === 'COMPLETAMENTE_DEVUELTO') {
                        $detalle->update(['estado' => 'CANCELADO']);
                        continue;
                    }

                    // ✅ ITERAR POR CADA ALMACÉN DEL DETALLE (como se creó)
                    $almacenesDetalle = PrestamoProveedorAlmacen::where(
                        'prestamo_proveedor_detalle_id',
                        $detalle->id
                    )->get();

                    foreach ($almacenesDetalle as $almacenDetalle) {
                        // Calcular cantidad ya devuelta de ESTE almacén específico
                        $cantidadDevueltaDelAlmacen = (int) DB::table('devolucion_proveedor_detalle_almacenes as dpda')
                            ->join('devolucion_proveedor_detalle as dpd', 'dpda.devolucion_proveedor_detalle_id', '=', 'dpd.id')
                            ->join('devolucion_proveedor as dev', 'dpd.devolucion_proveedor_id', '=', 'dev.id')
                            ->where(fn($w) => $w->whereNull('dev.estado')->orWhere('dev.estado', '!=', 'ANULADA')) // lo anulado sigue pendiente
                            ->where('dpd.prestamo_proveedor_detalle_id', $detalle->id)
                            ->where('dpda.almacenes_prestables_id', $almacenDetalle->almacenes_prestables_id)
                            ->sum(DB::raw('dpda.cantidad_devuelta + dpda.cantidad_dañada_total'));

                        $cantidadPendienteDelAlmacen = $almacenDetalle->cantidad - $cantidadDevueltaDelAlmacen;

                        if ($cantidadPendienteDelAlmacen > 0) {
                            // Obtener stock ANTES de devolver
                            $stock = PrestableStock::where('prestable_id', $detalle->prestable_id)
                                ->where('almacenes_prestables_id', $almacenDetalle->almacenes_prestables_id)
                                ->firstOrFail();

                            $proveedorAcreedorAntes = $stock->cantidad_proveedor_acreedor;

                            $sinLiquidoAntes = (int) $stock->cantidad_sin_liquido;

                            // Inverso de crear: los vacíos que no llevé y siguen pendientes dejan de contarse
                            // en sin_liquido (salvo solo_deuda, que nunca los sumó) y baja la deuda con el proveedor.
                            $stock->update([
                                'cantidad_sin_liquido' => $sinLiquidoAntes - ($prestamo->solo_deuda ? 0 : $cantidadPendienteDelAlmacen),
                                'cantidad_proveedor_acreedor' => max(0, $stock->cantidad_proveedor_acreedor - $cantidadPendienteDelAlmacen),
                            ]);

                            // ✅ 1 MOVIMIENTO POR ALMACÉN (espejo del proceso de creación)
                            $movimiento = $this->movimientoService->registrarMovimiento([
                                'prestable_stock_id' => $stock->id,
                                'almacenes_prestables_id' => $almacenDetalle->almacenes_prestables_id,
                                'usuario_id' => Auth::id(),
                                'tipo' => 'ENTRADA',
                                'cantidad' => $cantidadPendienteDelAlmacen,
                                'disponible_anterior' => $stock->cantidad_disponible,
                                'disponible_posterior' => $stock->cantidad_disponible,
                                'cantidad_sin_liquido_anterior' => $sinLiquidoAntes,
                                'cantidad_sin_liquido_posterior' => $stock->cantidad_sin_liquido,
                                'prestamo_proveedor_anterior' => $proveedorAcreedorAntes,
                                'prestamo_proveedor_posterior' => $stock->cantidad_proveedor_acreedor,
                                'categoria_afectada' => 'prestamo_proveedor',
                                'motivo' => 'Devolución por anulación de préstamo a proveedor',
                                'numero_referencia' => $prestamo->id,
                                'referencia_tipo' => 'PRESTAMO_PROVEEDOR_ANULADO',
                                'referencia_id' => $prestamo->id,
                                'observaciones' => $razonAnulacion,
                            ]);

                            Log::info('✅ Movimiento de ANULACIÓN PRÉSTAMO PROVEEDOR registrado', [
                                'movimiento_id' => $movimiento->id,
                                'prestamo_id' => $prestamo->id,
                                'detalle_id' => $detalle->id,
                                'almacen_id' => $almacenDetalle->almacenes_prestables_id,
                                'cantidad_anulada' => $cantidadPendienteDelAlmacen,
                                'proveedor_acreedor_anterior' => $proveedorAcreedorAntes,
                                'proveedor_acreedor_posterior' => $stock->cantidad_proveedor_acreedor,
                            ]);
                        }
                    }

                    // Cambiar estado del detalle a CANCELADO
                    $detalle->update(['estado' => 'CANCELADO']);
                }

                // Actualizar estado del préstamo
                $prestamo->update([
                    'estado' => 'CANCELADO',
                    'anulada_por' => auth()->id(),
                    'fecha_anulacion' => now(),
                    'razon_anulacion' => $razonAnulacion,
                ]);

                Log::info('✅ Préstamo a proveedor anulado correctamente', [
                    'prestamo_id' => $prestamo->id,
                    'cantidad_detalles' => count($prestamo->detalles),
                    'razon_anulacion' => $razonAnulacion,
                ]);

                return $prestamo;
            });
        } catch (\Exception $e) {
            Log::error('❌ Error anulando préstamo a proveedor', [
                'error' => $e->getMessage(),
                'prestamo_id' => $prestamoId,
            ]);
            return false;
        }
    }

    /**
     * Anular una devolución de proveedor con auditoría
     * Genera movimiento inverso
     */
    public function anularDevolucion(int $prestamoProveedorId, int $devolucionId, string $razonAnulacion): DevolucionProveedor|false
    {
        try {
            return DB::transaction(function () use ($prestamoProveedorId, $devolucionId, $razonAnulacion) {
                $prestamo = PrestamoProveedor::findOrFail($prestamoProveedorId);
                $devolucion = DevolucionProveedor::findOrFail($devolucionId);

                // Validar que pertenece al préstamo y está ACTIVA
                if ($devolucion->prestamo_proveedor_id !== $prestamoProveedorId) {
                    throw new \Exception('La devolución no pertenece a este préstamo');
                }

                if ($devolucion->estado === 'ANULADA') {
                    throw new \Exception('Esta devolución ya está anulada');
                }

                Log::info('🔄 INICIANDO ANULACIÓN DE DEVOLUCIÓN PROVEEDOR', [
                    'prestamo_proveedor_id' => $prestamoProveedorId,
                    'devolucion_proveedor_id' => $devolucionId,
                    'razon' => $razonAnulacion,
                ]);

                $almacenCabeceraId = (int) ($prestamo->almacenes_prestables_id ?? $this->obtenerAlmacenProveedorId());
                $obs = "Proveedor: {$prestamo->proveedor?->nombre}, Razón: {$razonAnulacion}";

                foreach ($devolucion->detalles()->with('detallePrestamoProveedor')->get() as $detalleDevolucion) {
                    $prestableId = $detalleDevolucion->detallePrestamoProveedor->prestable_id;
                    $filas = DevolucionProveedorDetalleAlmacen::where('devolucion_proveedor_detalle_id', $detalleDevolucion->id)->get();

                    if ($filas->isEmpty()) {
                        // Devoluciones antiguas (sin reparto por almacén): se registraron en la cabecera
                        $this->moverStockDevolucion($prestableId, $almacenCabeceraId, (int) $detalleDevolucion->cantidad_devuelta, (int) $detalleDevolucion->cantidad_dañada_total, $prestamo, $devolucionId, true, $obs);
                        continue;
                    }
                    foreach ($filas as $fila) {
                        $this->moverStockDevolucion($prestableId, (int) $fila->almacenes_prestables_id, (int) $fila->cantidad_devuelta, (int) $fila->cantidad_dañada_total, $prestamo, $devolucionId, true, $obs);
                    }
                }

                // Actualizar devolución como anulada
                $devolucion->update([
                    'estado' => 'ANULADA',
                    'anulada_por' => auth()->id(),
                    'fecha_anulacion' => now(),
                    'razon_anulacion' => $razonAnulacion,
                ]);

                // Lo anulado vuelve a quedar pendiente
                $this->actualizarEstadoPrestamo($prestamo);

                Log::info('✅ DEVOLUCIÓN PROVEEDOR ANULADA CORRECTAMENTE', [
                    'prestamo_proveedor_id' => $prestamoProveedorId,
                    'devolucion_proveedor_id' => $devolucionId,
                ]);

                return $devolucion->refresh();
            });
        } catch (\Exception $e) {
            Log::error('❌ Error anulando devolución proveedor', [
                'error' => $e->getMessage(),
                'prestamo_proveedor_id' => $prestamoProveedorId,
                'devolucion_proveedor_id' => $devolucionId,
            ]);

            return false;
        }
    }
}
