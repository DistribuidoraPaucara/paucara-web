<?php

namespace App\Services;

use App\Models\User;
use App\Models\Venta;
use App\Services\Reportes\ExpansorCombos;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class ProductosVendidosService
{
    /**
     * Quién puede ver el reporte desde la app. Un cliente no puede.
     */
    public static function puedeVer(User $user): bool
    {
        return $user->canAny(['ventas.index', 'ventas.index.app']);
    }

    /**
     * Un preventista ve lo suyo; si además administra, puede ver lo de todos.
     */
    public static function puedeVerTodos(User $user): bool
    {
        return !$user->hasRole('Preventista') || $user->hasRole(['Super Admin', 'admin', 'manager']);
    }

    /**
     * De qué preventista es el reporte que se pide; null = de todos.
     * El pedido puede traer usuario_creador_id, o todos=1.
     */
    public static function preventistaPedido(Request $request, User $user): ?int
    {
        if ($request->filled('usuario_creador_id')) {
            return $request->integer('usuario_creador_id');
        }
        if (!$user->hasRole('Preventista') || ($request->boolean('todos') && self::puedeVerTodos($user))) {
            return null;
        }

        return $user->id;
    }

    /**
     * Preventistas para elegir: con ese rol o asignados en alguna venta
     * (ventas.preventista_id → users.id; hay usuarios asignados sin el rol)
     */
    public static function preventistas(): Collection
    {
        return User::where(function ($q) {
            $q->whereHas('roles', fn ($r) => $r->where('name', 'preventista'))
                ->orWhereIn('id', Venta::query()->whereNotNull('preventista_id')->select('preventista_id'));
        })->select('id', 'name', 'email')->orderBy('name')->get();
    }

    /**
     * Obtener reporte de productos vendidos por preventista
     *
     * ✅ FLUJO: Solo considera ventas APROBADAS que tengan preventista_id asignado
     * - Las proformas son solo "propuestas" (pueden anularse y generar nuevas ventas)
     * - Las ventas aprobadas con preventista_id son la realidad física
     * - El preventista se asigna MANUALMENTE cuando se crea/recrea la venta
     *
     * @param array $filtros {
     *     'fecha_desde': Carbon|string (default: hace 30 días),
     *     'fecha_hasta': Carbon|string (default: hoy),
     *     'preventista_id': int (opcional),
     *     'cliente_id': int (opcional)
     * }
     * @return array Con estructura: ['productos' => [...], 'ventas' => [...], 'totales' => [...]]
     */
    public static function obtenerProductosVendidos(array $filtros): array
    {
        try {
            $fechaDesde = $filtros['fecha_desde'] ?? now()->subMonth();
            $fechaHasta = $filtros['fecha_hasta'] ?? now();
            $preventistaId = $filtros['preventista_id'] ?? null;
            $clienteId = $filtros['cliente_id'] ?? null;

            // Obtener el ID del estado APROBADO
            $estadoAprobadoId = DB::table('estados_documento')
                ->where('codigo', 'APROBADO')
                ->value('id');

            if (!$estadoAprobadoId) {
                return [
                    'success' => false,
                    'error' => 'Estado APROBADO no encontrado',
                    'productos' => [],
                    'ventas' => [],
                    'totales' => [],
                ];
            }

            // ✅ (2026-12-08) Unidades físicas: los combos se expanden en sus componentes
            // (misma selección que se guarda en la venta) y su monto se reparte entre ellos.
            $lineasQuery = DB::table('ventas')
                ->join('detalle_ventas', 'ventas.id', '=', 'detalle_ventas.venta_id')
                ->join('productos', 'detalle_ventas.producto_id', '=', 'productos.id')
                ->select(
                    'detalle_ventas.producto_id',
                    'detalle_ventas.cantidad',
                    'detalle_ventas.subtotal',
                    'detalle_ventas.combo_items_seleccionados',
                    'productos.nombre',
                    'productos.sku'
                )
                ->where('ventas.estado_documento_id', $estadoAprobadoId)
                ->whereNotNull('ventas.preventista_id')
                ->whereDate('ventas.created_at', '>=', $fechaDesde)
                ->whereDate('ventas.created_at', '<=', $fechaHasta);

            if ($preventistaId) {
                $lineasQuery->where('ventas.preventista_id', $preventistaId);
            }

            if ($clienteId) {
                $lineasQuery->where('ventas.cliente_id', $clienteId);
            }

            $lineas = $lineasQuery->get();
            $expansor = new ExpansorCombos($lineas->pluck('producto_id'));

            $acumulado = [];
            $nombres = [];
            foreach ($lineas as $linea) {
                $nombres[$linea->producto_id] = ['nombre' => $linea->nombre, 'sku' => $linea->sku];

                foreach ($expansor->expandir((int) $linea->producto_id, (float) $linea->cantidad, (float) $linea->subtotal, $linea->combo_items_seleccionados) as $parte) {
                    $id = $parte['producto_id'];
                    $acumulado[$id] ??= ['cantidad_total' => 0.0, 'cantidad_directa' => 0.0, 'cantidad_en_combos' => 0.0, 'total_venta' => 0.0];
                    $acumulado[$id]['cantidad_total'] += $parte['cantidad'];
                    $acumulado[$id]['total_venta'] += $parte['subtotal'];
                    $acumulado[$id][$parte['combo_id'] ? 'cantidad_en_combos' : 'cantidad_directa'] += $parte['cantidad'];
                }
            }

            $expansor->cargarNombres(array_keys(array_diff_key($acumulado, $nombres)));

            $productos = collect($acumulado)->map(function ($a, $id) use ($nombres, $expansor, $preventistaId) {
                $info = $nombres[$id] ?? $expansor->producto($id) ?? ['nombre' => "Producto #{$id}", 'sku' => null];

                return [
                    'id' => $id,
                    'nombre' => $info['nombre'],
                    'codigo' => $info['sku'],
                    'cantidad_total' => round($a['cantidad_total'], 2),
                    'cantidad_directa' => round($a['cantidad_directa'], 2),
                    'cantidad_en_combos' => round($a['cantidad_en_combos'], 2),
                    'precio_promedio' => $a['cantidad_total'] > 0 ? round($a['total_venta'] / $a['cantidad_total'], 2) : 0,
                    'total_venta' => round($a['total_venta'], 2),
                    'preventista_id' => $preventistaId, // consolidado por producto; null = todos
                ];
            })->sortBy('nombre')->values();

            // Calcular totales consolidados
            $cantidadTotal = (float) $productos->sum('cantidad_total');
            $totales = [
                'cantidad_productos' => $productos->count(),
                'cantidad_total_vendida' => $cantidadTotal,
                'cantidad_en_combos' => (float) $productos->sum('cantidad_en_combos'),
                'total_venta_general' => round((float) $productos->sum('total_venta'), 2),
                'precio_promedio_general' => $cantidadTotal > 0
                    ? (float) ($productos->sum('total_venta') / $cantidadTotal)
                    : 0,
            ];

            // ✅ QUERY DE VENTAS: Detalles de cada venta aprobada con preventista_id
            $ventasQuery = DB::table('ventas')
                ->select(
                    'ventas.id as venta_id',
                    'ventas.numero as numero_venta',
                    'proformas.numero as numero_proforma',
                    'clientes.nombre as cliente_nombre',
                    'users.name as usuario_nombre',
                    'ventas.total',
                    'ventas.created_at as fecha_venta',
                    'estados_documento.codigo as estado_codigo',
                    DB::raw("COALESCE(estados_logistica.codigo, 'SIN_ENTREGA') as estado_entrega"),
                    'estados_logistica.nombre as estado_entrega_nombre',
                    'estados_logistica.color as estado_entrega_color',
                    'ventas.preventista_id',
                    'preventistas.name as preventista_nombre'
                )
                ->join('clientes', 'ventas.cliente_id', '=', 'clientes.id')
                ->join('users', 'ventas.usuario_id', '=', 'users.id')
                ->leftJoin('users as preventistas', 'ventas.preventista_id', '=', 'preventistas.id')
                ->join('estados_documento', 'ventas.estado_documento_id', '=', 'estados_documento.id')
                ->leftJoin('proformas', 'ventas.proforma_id', '=', 'proformas.id')
                ->leftJoin('entregas', 'ventas.entrega_id', '=', 'entregas.id')
                ->leftJoin('estados_logistica', 'entregas.estado_entrega_id', '=', 'estados_logistica.id')
                ->where('ventas.estado_documento_id', $estadoAprobadoId)
                ->whereNotNull('ventas.preventista_id')
                ->whereDate('ventas.created_at', '>=', $fechaDesde)
                ->whereDate('ventas.created_at', '<=', $fechaHasta);

            // Filtro por preventista_id
            if ($preventistaId) {
                $ventasQuery->where('ventas.preventista_id', $preventistaId);
            }

            // Filtro por cliente
            if ($clienteId) {
                $ventasQuery->where('ventas.cliente_id', $clienteId);
            }

            $ventas = $ventasQuery
                ->orderByDesc('ventas.id')
                ->get()
                ->map(function ($item) {
                    return [
                        'id' => $item->venta_id,
                        'numero' => $item->numero_venta,
                        'proforma_numero' => $item->numero_proforma ?? 'SIN PROFORMA',
                        'cliente' => $item->cliente_nombre,
                        'usuario' => $item->usuario_nombre,
                        'total' => (float) $item->total,
                        'fecha' => $item->fecha_venta,
                        'estado' => $item->estado_codigo,
                        'estado_entrega' => $item->estado_entrega,
                        'estado_entrega_nombre' => $item->estado_entrega_nombre ?? 'Sin entrega asignada',
                        'estado_entrega_color' => $item->estado_entrega_color,
                        'preventista_id' => $item->preventista_id,
                        'preventista' => $item->preventista_nombre,
                    ];
                });

            return [
                'success' => true,
                'productos' => $productos->toArray(),
                'ventas' => $ventas->toArray(),
                'totales' => $totales,
                'fecha_desde' => $fechaDesde->format('Y-m-d'),
                'fecha_hasta' => $fechaHasta->format('Y-m-d'),
                'filtros' => [
                    'preventista_id' => $preventistaId,
                    'cliente_id' => $clienteId,
                ],
                'rechazos' => self::obtenerRechazos($fechaDesde, $fechaHasta, $preventistaId, $clienteId),
            ];

        } catch (\Exception $e) {
            \Log::error('Error en ProductosVendidosService::obtenerProductosVendidos', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
                'filtros' => $filtros,
            ]);

            return [
                'success' => false,
                'error' => 'Error al generar reporte: ' . $e->getMessage(),
                'productos' => [],
                'ventas' => [],
                'totales' => [],
            ];
        }
    }

    private const TIPOS_SIN_ENTREGA = [
        'RECHAZADO' => 'Rechazo total',
        'CLIENTE_CERRADO' => 'Cliente cerrado',
        'NO_CONTACTADO' => 'No contactado',
    ];

    /**
     * Ventas del preventista que el chofer no pudo entregar (rechazo total, cliente cerrado, no contactado).
     *
     * Mismo criterio que el reporte de entregas por chofer: cuenta la última confirmación del chofer por venta,
     * sin las confirmaciones RECHAZADO que el sistema crea al anular una venta ("ANULACIÓN DE VENTA…").
     * Las ventas rechazadas suelen quedar anuladas, así que no suman en lo vendido.
     * Las cantidades son unidades físicas (combos expandidos en sus componentes).
     */
    private static function obtenerRechazos($fechaDesde, $fechaHasta, ?int $preventistaId, ?int $clienteId): array
    {
        $ventas = Venta::query()
            ->whereNotNull('preventista_id')
            ->whereDate('created_at', '>=', $fechaDesde)
            ->whereDate('created_at', '<=', $fechaHasta)
            ->when($preventistaId, fn ($q) => $q->where('preventista_id', $preventistaId))
            ->when($clienteId, fn ($q) => $q->where('cliente_id', $clienteId))
            ->whereHas('confirmaciones', fn ($q) => $q->whereIn('tipo_confirmacion', array_keys(self::TIPOS_SIN_ENTREGA)))
            ->with([
                'cliente:id,nombre,nit',
                'preventista:id,name',
                'estadoDocumento:id,codigo',
                'detalles:id,venta_id,producto_id,cantidad,subtotal,combo_items_seleccionados',
                'detalles.producto:id,nombre,sku',
                'confirmaciones' => fn ($q) => $q
                    ->where(fn ($w) => $w->whereNull('observaciones_logistica')
                        ->orWhere('observaciones_logistica', 'not like', 'ANULACIÓN DE VENTA%'))
                    ->with('confirmadoPor:id,name')
                    ->orderByDesc('id'),
            ])
            ->orderByDesc('id')
            ->get()
            ->filter(fn ($v) => isset(self::TIPOS_SIN_ENTREGA[$v->confirmaciones->first()?->tipo_confirmacion]));

        $expansor = new ExpansorCombos($ventas->flatMap(fn ($v) => $v->detalles->pluck('producto_id')));
        $porProducto = [];
        $nombres = [];

        $filas = $ventas->map(function ($v) use ($expansor, &$porProducto, &$nombres) {
            $conf = $v->confirmaciones->first();
            $productos = [];
            foreach ($v->detalles as $d) {
                $nombres[$d->producto_id] = ['nombre' => $d->producto?->nombre, 'sku' => $d->producto?->sku];
                foreach ($expansor->expandir((int) $d->producto_id, (float) $d->cantidad, (float) $d->subtotal, $d->combo_items_seleccionados) as $parte) {
                    $id = $parte['producto_id'];
                    $productos[$id] ??= ['producto_id' => $id, 'cantidad' => 0.0, 'cantidad_en_combos' => 0.0, 'subtotal' => 0.0];
                    $productos[$id]['cantidad'] += $parte['cantidad'];
                    $productos[$id]['subtotal'] += $parte['subtotal'];
                    if ($parte['combo_id']) {
                        $productos[$id]['cantidad_en_combos'] += $parte['cantidad'];
                    }
                    $porProducto[$id] ??= ['cantidad' => 0.0, 'cantidad_en_combos' => 0.0, 'subtotal' => 0.0];
                    $porProducto[$id]['cantidad'] += $parte['cantidad'];
                    $porProducto[$id]['subtotal'] += $parte['subtotal'];
                    if ($parte['combo_id']) {
                        $porProducto[$id]['cantidad_en_combos'] += $parte['cantidad'];
                    }
                }
            }

            return [
                'venta_id' => $v->id,
                'numero' => $v->numero,
                'cliente' => $v->cliente?->nombre,
                'cliente_nit' => $v->cliente?->nit,
                'preventista' => $v->preventista?->name,
                'chofer' => $conf->confirmadoPor?->name,
                'fecha_venta' => $v->created_at,
                'confirmado_en' => $conf->confirmado_en,
                'tipo' => $conf->tipo_confirmacion,
                'tipo_label' => self::TIPOS_SIN_ENTREGA[$conf->tipo_confirmacion],
                'motivo' => $conf->motivo_rechazo,
                'estado' => $v->estadoDocumento?->codigo,
                'total' => (float) $v->total,
                'unidades' => round(array_sum(array_column($productos, 'cantidad')), 2),
                'productos' => array_values($productos),
            ];
        })->values();

        $expansor->cargarNombres(array_keys(array_diff_key($porProducto, $nombres)));
        $nombre = fn ($id) => $nombres[$id] ?? $expansor->producto($id) ?? ['nombre' => "Producto #{$id}", 'sku' => null];

        // Nombres en el detalle de cada venta
        $filas = $filas->map(function ($f) use ($nombre) {
            $f['productos'] = collect($f['productos'])->map(fn ($p) => [
                ...$p,
                'nombre' => $nombre($p['producto_id'])['nombre'],
                'codigo' => $nombre($p['producto_id'])['sku'],
                'cantidad' => round($p['cantidad'], 2),
                'cantidad_en_combos' => round($p['cantidad_en_combos'], 2),
                'subtotal' => round($p['subtotal'], 2),
            ])->sortByDesc('cantidad')->values()->all();

            return $f;
        });

        $productos = collect($porProducto)->map(fn ($a, $id) => [
            'id' => $id,
            'nombre' => $nombre($id)['nombre'],
            'codigo' => $nombre($id)['sku'],
            'cantidad' => round($a['cantidad'], 2),
            'cantidad_en_combos' => round($a['cantidad_en_combos'], 2),
            'total' => round($a['subtotal'], 2),
        ])->sortByDesc('cantidad')->values();

        return [
            'cantidad' => $filas->count(),
            'unidades' => round((float) $productos->sum('cantidad'), 2),
            'monto' => round((float) $filas->sum('total'), 2),
            'por_tipo' => $filas->groupBy('tipo')
                ->map(fn ($g, $tipo) => ['tipo' => $tipo, 'label' => self::TIPOS_SIN_ENTREGA[$tipo], 'cantidad' => $g->count()])
                ->values()->all(),
            'ventas' => $filas->all(),
            'productos' => $productos->all(),
        ];
    }
}
