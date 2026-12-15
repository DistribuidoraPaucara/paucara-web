<?php

namespace App\Services;

use App\Models\EntregaVentaConfirmacion;
use App\Models\Venta;
use App\Services\Reportes\ExpansorCombos;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class EntregaReporteService
{
    /**
     * Obtener reporte de confirmaciones de entrega por chofer
     * Filtra por rango de fecha (día 1 a hoy) y usuario registrador
     * Agrupa productos entregados en cada venta con estados válidos
     *
     * @param int $chofer User ID del chofer (confirmado_por)
     * @param string|null $fechaDesde Fecha inicio (default: primer día del mes)
     * @param string|null $fechaHasta Fecha fin (default: hoy)
     * @return array Reporte con resumen y productos agrupados
     */
    public function generarReporteConfirmaciones(int $chofer, ?string $fechaDesde = null, ?string $fechaHasta = null): array
    {
        // Definir rango de fechas (día 1 del mes a hoy)
        $fechaDesde = $fechaDesde ?? Carbon::now()->startOfMonth()->format('Y-m-d');
        $fechaHasta = $fechaHasta ?? Carbon::now()->format('Y-m-d');

        // Estados válidos para contar en el reporte
        $estadosValidos = ['COMPLETA', 'DEVOLUCION_PARCIAL'];

        // Obtener confirmaciones del chofer en el rango de fechas
        $confirmaciones = $this->obtenerConfirmacionesFiltradas(
            $chofer,
            $fechaDesde,
            $fechaHasta,
            $estadosValidos
        );

        // Calcular resumen general
        $resumen = $this->calcularResumen($confirmaciones, $estadosValidos);

        // Agrupar productos por venta entregada
        $productosAgrupados = $this->agruparProductosPorVenta($confirmaciones, $estadosValidos);

        // Resumen de productos con sumatoria
        $productosResumen = $this->sumarizarProductos($productosAgrupados);

        // Visitas sin entrega registradas por el propio chofer (rechazo total, cliente cerrado, no contactado)
        $rechazos = $this->obtenerRechazos($chofer, $fechaDesde, $fechaHasta);

        return [
            'filtros' => [
                'chofer_id' => $chofer,
                'fecha_desde' => $fechaDesde,
                'fecha_hasta' => $fechaHasta,
            ],
            'resumen' => $resumen,
            'productos_resumen' => $productosResumen,
            'productos_por_venta' => $productosAgrupados,
            'rechazos' => $rechazos,
        ];
    }

    private const TIPOS_SIN_ENTREGA = [
        'RECHAZADO' => 'Rechazo total',
        'CLIENTE_CERRADO' => 'Cliente cerrado',
        'NO_CONTACTADO' => 'No contactado',
    ];

    /**
     * Rechazos del chofer: ventas cuya última confirmación del chofer en el rango es una visita sin entrega.
     *
     * Se excluyen las confirmaciones RECHAZADO que el sistema crea al anular una venta
     * (VentaController: observaciones "ANULACIÓN DE VENTA…", registradas por quien anula):
     * no son visitas del chofer. Si el chofer volvió y entregó la misma venta, no cuenta como rechazo.
     */
    private function obtenerRechazos(int $chofer, string $fechaDesde, string $fechaHasta): array
    {
        $ultimas = EntregaVentaConfirmacion::where('confirmado_por', $chofer)
            ->whereBetween('confirmado_en', [$fechaDesde . ' 00:00:00', $fechaHasta . ' 23:59:59'])
            ->where(fn ($q) => $q->whereNull('observaciones_logistica')
                ->orWhere('observaciones_logistica', 'not like', 'ANULACIÓN DE VENTA%'))
            ->with('venta.cliente:id,nombre,nit')
            ->orderByDesc('id')
            ->get()
            ->uniqueStrict('venta_id');

        $ventas = $ultimas
            ->filter(fn ($c) => $c->venta && isset(self::TIPOS_SIN_ENTREGA[$c->tipo_confirmacion]))
            ->map(fn ($c) => [
                'venta_id' => $c->venta->id,
                'numero_venta' => $c->venta->numero,
                'cliente' => [
                    'id' => $c->venta->cliente?->id,
                    'nombre' => $c->venta->cliente?->nombre,
                    'nit' => $c->venta->cliente?->nit,
                ],
                'total_venta' => (float) $c->venta->total,
                'tipo' => $c->tipo_confirmacion,
                'tipo_label' => self::TIPOS_SIN_ENTREGA[$c->tipo_confirmacion],
                'motivo' => $c->motivo_rechazo,
                'confirmado_en' => $c->confirmado_en,
            ])
            ->sortByDesc('confirmado_en')
            ->values();

        return [
            'cantidad' => $ventas->count(),
            'monto' => (float) $ventas->sum('total_venta'),
            'por_tipo' => $ventas->groupBy('tipo')
                ->map(fn ($g, $tipo) => ['tipo' => $tipo, 'label' => self::TIPOS_SIN_ENTREGA[$tipo], 'cantidad' => $g->count(), 'monto' => (float) $g->sum('total_venta')])
                ->values()->all(),
            'ventas' => $ventas->all(),
        ];
    }

    /**
     * Obtener confirmaciones filtradas
     * IMPORTANTE: Solo la última confirmación por venta_id (id DESC)
     */
    private function obtenerConfirmacionesFiltradas(
        int $chofer,
        string $fechaDesde,
        string $fechaHasta,
        array $estadosValidos
    ): Collection {
        $confirmaciones = EntregaVentaConfirmacion::where('confirmado_por', $chofer)
            ->whereBetween('confirmado_en', [
                $fechaDesde . ' 00:00:00',
                $fechaHasta . ' 23:59:59',
            ])
            ->whereIn('tipo_confirmacion', $estadosValidos)
            ->with([
                'venta.cliente',
                'venta.estadoDocumento:id,codigo',
                'venta.detalles.producto',
                'entrega',
                'confirmadoPor',
            ])
            ->orderByDesc('id')  // Ordenar por id DESC para tomar la más reciente
            ->get();

        // Tomar solo la última confirmación por venta_id
        return $this->resolverVentasAnuladas($confirmaciones->uniqueStrict('venta_id'));
    }

    /**
     * Ventas anuladas o canceladas después de la entrega.
     *
     * Flujo real: el chofer registra una DEVOLUCION_PARCIAL, luego un administrador anula la venta
     * y crea una venta de reemplazo (mismo cliente y misma entrega) por lo efectivamente entregado.
     * El reemplazo casi nunca recibe su propia confirmación, así que:
     *  - si hay reemplazo: la confirmación del chofer pasa a usar la venta de reemplazo
     *    (sus productos ya son netos: no se vuelve a restar lo devuelto);
     *  - si no hay reemplazo: la venta no se entregó en firme y se excluye.
     * Si el reemplazo también tiene su propia confirmación del chofer, se cuenta una sola vez.
     */
    private function resolverVentasAnuladas(Collection $confirmaciones): Collection
    {
        $anulados = ['ANULADO', 'CANCELADO'];

        return $confirmaciones
            ->map(function (EntregaVentaConfirmacion $conf) use ($anulados) {
                $venta = $conf->venta;
                if (!$venta || !in_array($venta->estadoDocumento?->codigo, $anulados, true)) {
                    return $conf;
                }

                $reemplazo = $venta->entrega_id
                    ? Venta::where('cliente_id', $venta->cliente_id)
                        ->where('entrega_id', $venta->entrega_id)
                        ->where('id', '>', $venta->id)
                        ->whereDoesntHave('estadoDocumento', fn ($e) => $e->whereIn('codigo', $anulados))
                        ->with(['cliente', 'detalles.producto'])
                        ->orderBy('id')
                        ->first()
                    : null;

                if (!$reemplazo) {
                    return null;
                }

                // Solo en memoria (la confirmación no se guarda)
                $conf->setRelation('ventaReemplazada', $venta);
                $conf->setRelation('venta', $reemplazo);
                $conf->productos_devueltos = [];
                $conf->monto_devuelto = 0;

                return $conf;
            })
            ->filter()
            ->uniqueStrict(fn ($conf) => $conf->venta->id)
            ->values();
    }

    /**
     * Calcular resumen general de confirmaciones
     * IMPORTANTE: Contar solo productos entregados (resta devueltos)
     */
    private function calcularResumen(Collection $confirmaciones, array $estadosValidos): array
    {
        $resumen = [
            'total_confirmaciones' => $confirmaciones->count(),
            'confirmaciones_completas' => 0,
            'devoluciones_parciales' => 0,
            'total_ventas' => 0,
            'total_productos' => 0,
            'total_monetario' => 0.00,
            'total_devuelto' => 0.00,
        ];

        foreach ($confirmaciones as $confirmacion) {
            // Contar por tipo
            if ($confirmacion->tipo_confirmacion === 'COMPLETA') {
                $resumen['confirmaciones_completas']++;
            } elseif ($confirmacion->tipo_confirmacion === 'DEVOLUCION_PARCIAL') {
                $resumen['devoluciones_parciales']++;
            }

            // Contar venta única (si no está repetida)
            $resumen['total_ventas']++;

            // Acumular total de venta
            if ($confirmacion->venta) {
                $resumen['total_monetario'] += (float) $confirmacion->venta->total;

                // Obtener productos devueltos (si hay DEVOLUCION_PARCIAL)
                $productosDevueltos = [];
                if ($confirmacion->tipo_confirmacion === 'DEVOLUCION_PARCIAL' && is_array($confirmacion->productos_devueltos)) {
                    foreach ($confirmacion->productos_devueltos as $productoDevuelto) {
                        $productosDevueltos[$productoDevuelto['producto_id'] ?? null] = (float) ($productoDevuelto['cantidad'] ?? 0);
                    }
                }

                // Contar solo productos efectivamente entregados (no devueltos)
                foreach ($confirmacion->venta->detalles as $detalle) {
                    $cantidadEntregada = (float) $detalle->cantidad;
                    $cantidadDevuelta = $productosDevueltos[$detalle->producto_id] ?? 0;
                    $cantidadNeta = $cantidadEntregada - $cantidadDevuelta;

                    // Solo contar si hay cantidad neta positiva
                    if ($cantidadNeta > 0) {
                        $resumen['total_productos']++;
                    }
                }

                // Acumular devoluciones
                if ($confirmacion->tipo_confirmacion === 'DEVOLUCION_PARCIAL') {
                    $resumen['total_devuelto'] += (float) $confirmacion->monto_devuelto ?? 0;
                }
            }
        }

        return $resumen;
    }

    /**
     * Agrupar productos por venta entregada
     * IMPORTANTE: Resta los productos devueltos en DEVOLUCION_PARCIAL
     */
    private function agruparProductosPorVenta(Collection $confirmaciones, array $estadosValidos): array
    {
        $productosAgrupados = [];

        // ✅ (2026-12-08) Unidades físicas: los combos se reemplazan por sus componentes
        $expansor = new ExpansorCombos(
            $confirmaciones->flatMap(fn ($c) => $c->venta?->detalles?->pluck('producto_id') ?? [])
        );

        foreach ($confirmaciones as $confirmacion) {
            if (!$confirmacion->venta) {
                continue;
            }

            $ventaId = $confirmacion->venta->id;

            if (!isset($productosAgrupados[$ventaId])) {
                $productosAgrupados[$ventaId] = [
                    'venta_id' => $ventaId,
                    'numero_venta' => $confirmacion->venta->numero,
                    'cliente' => [
                        'id' => $confirmacion->venta->cliente?->id,
                        'nombre' => $confirmacion->venta->cliente?->nombre,
                        'nit' => $confirmacion->venta->cliente?->nit,
                    ],
                    'total_venta' => (float) $confirmacion->venta->total,
                    'tipo_confirmacion' => $confirmacion->tipo_confirmacion,
                    'confirmado_en' => $confirmacion->confirmado_en,
                    'monto_devuelto' => (float) ($confirmacion->monto_devuelto ?? 0),
                    // Venta anulada que esta venta reemplaza (devolución ya descontada en el reemplazo)
                    'reemplaza' => $confirmacion->relationLoaded('ventaReemplazada') ? [
                        'venta_id' => $confirmacion->ventaReemplazada->id,
                        'numero_venta' => $confirmacion->ventaReemplazada->numero,
                        'total_venta' => (float) $confirmacion->ventaReemplazada->total,
                        'monto_devuelto' => (float) ($confirmacion->getOriginal('monto_devuelto') ?? 0),
                    ] : null,
                    'productos' => [],
                ];
            }

            // Obtener productos devueltos (si hay DEVOLUCION_PARCIAL)
            $productosDevueltos = [];
            if ($confirmacion->tipo_confirmacion === 'DEVOLUCION_PARCIAL' && is_array($confirmacion->productos_devueltos)) {
                foreach ($confirmacion->productos_devueltos as $productoDevuelto) {
                    $productosDevueltos[$productoDevuelto['producto_id'] ?? null] = (float) ($productoDevuelto['cantidad'] ?? 0);
                }
            }

            // Agregar productos de esta venta (restando los devueltos)
            foreach ($confirmacion->venta->detalles as $detalle) {
                $productoId = $detalle->producto_id;
                $cantidadEntregada = (float) $detalle->cantidad;
                $cantidadDevuelta = $productosDevueltos[$productoId] ?? 0;

                // Si la cantidad devuelta es >= cantidad total, no incluir el producto
                if ($cantidadEntregada - $cantidadDevuelta <= 0) {
                    continue;
                }

                // Calcular cantidad y subtotal NETO (entregado - devuelto)
                $cantidadNeta = $cantidadEntregada - $cantidadDevuelta;
                $subtotalNeto = $cantidadNeta * (float) $detalle->precio_unitario;

                foreach ($expansor->expandir($productoId, $cantidadNeta, $subtotalNeto, $detalle->combo_items_seleccionados) as $parte) {
                    $id = $parte['producto_id'];
                    $esComponente = $parte['combo_id'] !== null;
                    $info = $esComponente ? ($expansor->producto($id) ?? []) : [];

                    if (!isset($productosAgrupados[$ventaId]['productos'][$id])) {
                        $productosAgrupados[$ventaId]['productos'][$id] = [
                            'producto_id' => $id,
                            'nombre' => $esComponente ? ($info['nombre'] ?? "Producto #{$id}") : $detalle->producto?->nombre,
                            'sku' => $esComponente ? ($info['sku'] ?? null) : $detalle->producto?->sku,
                            'unidad_medida' => $esComponente ? 'Unidad' : ($detalle->producto?->unidad?->nombre ?? 'Unidad'),
                            'cantidad' => 0.00,
                            'cantidad_en_combos' => 0.00,
                            'precio_unitario' => 0.00,
                            'subtotal' => 0.00,
                        ];
                    }

                    $fila = &$productosAgrupados[$ventaId]['productos'][$id];
                    $fila['cantidad'] += $parte['cantidad'];
                    $fila['subtotal'] += $parte['subtotal'];
                    if ($esComponente) {
                        $fila['cantidad_en_combos'] += $parte['cantidad'];
                    }
                    $fila['precio_unitario'] = $fila['cantidad'] > 0 ? round($fila['subtotal'] / $fila['cantidad'], 2) : 0;
                    unset($fila);
                }
            }

            // Convertir array de productos a valores indexados
            $productosAgrupados[$ventaId]['productos'] = array_values($productosAgrupados[$ventaId]['productos']);
        }

        // Convertir array de ventas a valores indexados
        return array_values($productosAgrupados);
    }

    /**
     * Sumarizar productos agrupados globalmente con totales
     */
    private function sumarizarProductos(array $productosAgrupados): array
    {
        $productosResumen = [];

        foreach ($productosAgrupados as $ventaAgrupada) {
            foreach ($ventaAgrupada['productos'] as $producto) {
                $productoId = $producto['producto_id'];

                if (!isset($productosResumen[$productoId])) {
                    $productosResumen[$productoId] = [
                        'producto_id' => $productoId,
                        'nombre' => $producto['nombre'],
                        'sku' => $producto['sku'],
                        'unidad_medida' => $producto['unidad_medida'],
                        'cantidad_total' => 0.00,
                        'cantidad_en_combos' => 0.00,
                        'valor_total' => 0.00,
                    ];
                }

                $productosResumen[$productoId]['cantidad_total'] += $producto['cantidad'];
                $productosResumen[$productoId]['cantidad_en_combos'] += $producto['cantidad_en_combos'] ?? 0;
                $productosResumen[$productoId]['valor_total'] += $producto['subtotal'];
            }
        }

        // Convertir a array indexado y ordenar por cantidad descendente
        return collect($productosResumen)
            ->sortByDesc('cantidad_total')
            ->values()
            ->toArray();
    }
}
