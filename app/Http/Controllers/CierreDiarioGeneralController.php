<?php

namespace App\Http\Controllers;

use App\Models\CierreDiarioGeneral;
use App\Models\Empresa;
use Illuminate\Http\Request;
use Inertia\Inertia;

class CierreDiarioGeneralController extends Controller
{
    public function __construct()
    {
        $this->middleware('permission:cajas.index');
    }

    /**
     * Mostrar historial de cierres diarios generales
     * GET /cajas/admin/reportes-diarios
     *
     * ✅ ACTUALIZADO: Obtiene datos directamente de cierres_caja
     * Consolida por fecha y usuario
     */
    public function index(Request $request)
    {
        $query = \App\Models\CierreCaja::query();

        // Búsqueda: número de cierre o de apertura (exacto, con o sin #) o nombre de usuario (sin distinguir mayúsculas)
        if ($request->filled('busqueda')) {
            $busqueda = trim($request->busqueda);
            $numero = ltrim($busqueda, '#');
            $query->where(function ($q) use ($busqueda, $numero) {
                if (ctype_digit($numero)) {
                    $q->where('id', (int) $numero)->orWhere('apertura_caja_id', (int) $numero);
                }
                $q->orWhereHas('usuario', fn ($u) => $u->where('name', 'ilike', "%{$busqueda}%"));
            });
        }

        if ($request->filled('desde')) {
            $query->where('fecha', '>=', $request->desde . ' 00:00:00');
        }
        if ($request->filled('hasta')) {
            $query->where('fecha', '<=', $request->hasta . ' 23:59:59');
        }
        if ($request->filled('usuario_id')) {
            $query->where('user_id', $request->usuario_id);
        }
        if ($request->boolean('solo_discrepancias')) {
            $query->where('diferencia', '!=', 0);
        }
        if ($request->filled('estado')) {
            $query->whereHas('estadoCierre', fn ($q) => $q->where('codigo', $request->estado));
        }

        // Estadísticas del resultado filtrado (no de toda la tabla)
        $totales = (clone $query)->toBase()->selectRaw('
            COUNT(*) AS total,
            COALESCE(SUM(monto_esperado), 0) AS esperado,
            COALESCE(SUM(monto_real), 0) AS contado,
            COUNT(*) FILTER (WHERE diferencia < 0) AS con_faltante,
            COALESCE(SUM(diferencia) FILTER (WHERE diferencia < 0), 0) AS faltante,
            COUNT(*) FILTER (WHERE diferencia > 0) AS con_sobrante,
            COALESCE(SUM(diferencia) FILTER (WHERE diferencia > 0), 0) AS sobrante
        ')->first();
        $pendientes = (clone $query)->whereHas('estadoCierre', fn ($q) => $q->where('codigo', 'PENDIENTE'))->count();

        $cierres = $query->with(['usuario:id,name', 'caja:id,nombre', 'apertura:id,fecha,monto_apertura', 'estadoCierre:id,codigo,nombre', 'verificador:id,name'])
            ->orderBy('fecha', 'desc')
            ->orderBy('id', 'desc')
            ->paginate(20)
            ->withQueryString();

        $cierres->setCollection($cierres->getCollection()->map(fn ($cierre) => [
            'id' => $cierre->id,
            'apertura_caja_id' => $cierre->apertura_caja_id,
            'usuario_id' => $cierre->user_id,
            // created_at = momento real del cierre (fecha puede ser endOfDay si se cerró con fecha pasada)
            'fecha_ejecucion' => ($cierre->created_at ?? $cierre->fecha)?->toIso8601String(),
            'fecha_apertura' => $cierre->apertura?->fecha?->toIso8601String(),
            'apertura_monto' => (float) ($cierre->apertura?->monto_apertura ?? 0),
            'total_monto_esperado' => (float) $cierre->monto_esperado,
            'total_monto_real' => (float) $cierre->monto_real,
            'total_diferencias' => (float) $cierre->diferencia,
            'observaciones' => $cierre->observaciones,
            'usuario' => ['id' => $cierre->usuario?->id, 'name' => $cierre->usuario?->name ?? 'N/A'],
            'caja' => ['id' => $cierre->caja_id, 'nombre' => $cierre->caja?->nombre ?? 'Caja ' . $cierre->caja_id],
            'estado_cierre' => $cierre->estadoCierre ? ['codigo' => $cierre->estadoCierre->codigo, 'nombre' => $cierre->estadoCierre->nombre] : null,
            'verificador' => $cierre->verificador?->name,
            'fecha_verificacion' => $cierre->fecha_verificacion?->toIso8601String(),
            'observaciones_verificacion' => $cierre->observaciones_verificacion,
            'observaciones_rechazo' => $cierre->observaciones_rechazo,
        ]));

        $usuarios = \App\Models\User::whereIn('id', \App\Models\CierreCaja::distinct()->pluck('user_id'))
            ->orderBy('name')
            ->get(['id', 'name']);

        return Inertia::render('Cajas/ReportesDiarios', [
            'cierres' => $cierres,
            'estadisticas' => [
                'total_cierres' => (int) $totales->total,
                'total_esperado' => (float) $totales->esperado,
                'total_contado' => (float) $totales->contado,
                'con_faltante' => (int) $totales->con_faltante,
                'total_faltante' => (float) $totales->faltante,
                'con_sobrante' => (int) $totales->con_sobrante,
                'total_sobrante' => (float) $totales->sobrante,
                'pendientes' => $pendientes,
            ],
            'usuarios' => $usuarios,
            'filtros' => [
                'busqueda' => $request->busqueda,
                'desde' => $request->desde,
                'hasta' => $request->hasta,
                'usuario_id' => $request->usuario_id,
                'solo_discrepancias' => $request->boolean('solo_discrepancias'),
                'estado' => $request->estado,
            ],
        ]);
    }

    /**
     * DEBUG: Ver datos en JSON para verificar qué se está obteniendo
     * GET /cajas/admin/reportes-diarios/{id}/debug
     */
    public function debug($id)
    {
        abort_unless(config('app.debug'), 404);

        try {
            $cierre = \App\Models\CierreCaja::with(['usuario', 'caja', 'apertura'])->findOrFail($id);

            // ✅ ACTUALIZADO (2026-05-04): Usar apertura_id para filtrado preciso
            $movimientos = \App\Models\MovimientoCaja::where('apertura_caja_id', $cierre->apertura->id)
                ->with(['tipoOperacion', 'tipoPago', 'usuario', 'venta', 'pago', 'comprobantes'])
                ->orderBy('id', 'desc')
                ->get();

            return response()->json([
                'cierre' => [
                    'id' => $cierre->id,
                    'caja_id' => $cierre->caja_id,
                    'user_id' => $cierre->user_id,
                    'fecha_apertura' => $cierre->apertura->fecha,
                    'fecha_cierre' => $cierre->fecha,
                    'monto_esperado' => $cierre->monto_esperado,
                    'monto_real' => $cierre->monto_real,
                    'diferencia' => $cierre->diferencia,
                ],
                'movimientos_count' => $movimientos->count(),
                'movimientos_tipos' => $movimientos->groupBy('tipoOperacion.codigo')->map(function($g) {
                    return ['tipo' => $g->first()->tipoOperacion?->codigo ?? 'SIN_TIPO', 'cantidad' => $g->count(), 'total' => $g->sum('monto')];
                })->values(),
                'movimientos_sample' => $movimientos->take(5)->map(function($m) {
                    return [
                        'id' => $m->id,
                        'fecha' => $m->fecha,
                        'tipo' => $m->tipoOperacion?->codigo,
                        'monto' => $m->monto,
                        'documento' => $m->numero_documento,
                    ];
                }),
            ]);
        } catch (\Throwable $e) {
            return response()->json(['error' => $e->getMessage(), 'trace' => $e->getTraceAsString()], 500);
        }
    }

    /**
     * Ver detalles completos de un cierre diario
     * GET /cajas/admin/reportes-diarios/{id}
     *
     * ✅ Muestra los movimientos de caja entre apertura y cierre
     * Considera que la caja pudo estar abierta desde días anteriores
     */
    public function show($id)
    {
        try {
            // ✅ Obtener cierre directamente de cierres_caja
            $cierre = \App\Models\CierreCaja::with(['usuario', 'caja', 'apertura', 'estadoCierre', 'verificador'])->findOrFail($id);

            // ✅ ACTUALIZADO (2026-05-04): Usar apertura_id directamente para garantizar que solo se muestren movimientos de ESTA apertura
            // Antes: Filtraba por rango de fechas, lo que podía incluir movimientos de aperturas anteriores
            // Ahora: Filtra por apertura_id específica - mucho más preciso
            $movimientos = \App\Models\MovimientoCaja::where('apertura_caja_id', $cierre->apertura->id)
                ->with(['tipoOperacion', 'tipoPago', 'usuario', 'venta', 'venta.estadoDocumento', 'venta.cliente', 'venta.tipoPago', 'venta.detallesPagoVenta.tipoPago', 'pago', 'comprobantes'])  // ✅ NUEVO: Cargar tipoPago de venta también
                ->orderBy('id', 'asc')
                ->get();

            // ✅ Calcular totales por tipo de operación (filtrando los que tienen tipoOperacion)
            $totalesPorTipo = $movimientos
                ->filter(fn($mov) => $mov->tipoOperacion !== null)
                ->groupBy(fn($mov) => self::tipoEfectivo($mov)['codigo'])
                ->map(fn($group) => [
                    'codigo' => self::tipoEfectivo($group->first())['codigo'],
                    'nombre' => self::tipoEfectivo($group->first())['nombre'],
                    'cantidad' => $group->count(),
                    'total' => (float) $group->sum('monto'),
                ])
                ->values();

            // ✅ Transformar movimientos para el frontend
            $movimientosFormateados = $movimientos->map(fn($mov) => [
                'id' => $mov->id,
                'fecha' => $mov->fecha->toIso8601String(),
                'usuario' => $mov->usuario ? [
                    'id' => $mov->usuario->id,
                    'name' => $mov->usuario->name,
                ] : ['id' => null, 'name' => 'N/A'],
                'tipo_operacion' => self::tipoEfectivo($mov),
                'pago_estado' => $mov->pago?->estado,
                'numero_documento' => $mov->numero_documento ?? 'N/A',
                'monto' => (float) $mov->monto,
                'observaciones' => $mov->observaciones,
                'venta_id' => $mov->venta_id,
                'pago_id' => $mov->pago_id,
                // ✅ ACTUALIZADO (2026-05-04): Incluir tipo de pago (fallback a venta.tipo_pago_id)
                'tipo_pago_id' => $mov->tipo_pago_id ?? ($mov->venta?->tipo_pago_id ?? null),
                'tipo_pago' => $mov->tipoPago ? [
                    'id' => $mov->tipoPago->id,
                    'nombre' => $mov->tipoPago->nombre,
                ] : ($mov->venta?->tipoPago ? [
                    'id' => $mov->venta->tipoPago->id,
                    'nombre' => $mov->venta->tipoPago->nombre,
                ] : null),
                // ✅ NUEVO (2026-05-04): Incluir relación VENTA completa
                'venta' => $mov->venta ? [
                    'id' => $mov->venta->id,
                    'numero_documento' => $mov->venta->numero ?? 'N/A',
                    'total' => (float) ($mov->venta->total ?? 0),
                    'monto_pagado' => (float) ($mov->venta->monto_pagado ?? 0),
                    'monto_pendiente' => (float) ($mov->venta->monto_pendiente ?? 0),
                    'tipo_pago_id' => (int) ($mov->venta->tipo_pago_id ?? 0),  // ✅ NUEVO (2026-05-04): Tipo de pago de la venta
                    'estado_documento' => $mov->venta->estadoDocumento ? [
                        'id' => $mov->venta->estadoDocumento->id,
                        'codigo' => $mov->venta->estadoDocumento->codigo,
                        'nombre' => $mov->venta->estadoDocumento->nombre,
                    ] : null,
                    'cliente' => $mov->venta->cliente ? [
                        'id' => $mov->venta->cliente->id,
                        'nombre' => $mov->venta->cliente->nombre,
                    ] : null,
                    'detallesPagoVenta' => $mov->venta->detallesPagoVenta ? $mov->venta->detallesPagoVenta->map(fn($detalle) => [
                        'id' => $detalle->id,
                        'monto' => (float) $detalle->monto,
                        'tipo_pago_id' => $detalle->tipo_pago_id,
                        'tipoPago' => $detalle->tipoPago ? [
                            'id' => $detalle->tipoPago->id,
                            'nombre' => $detalle->tipoPago->nombre,
                        ] : null,
                    ])->toArray() : [],
                ] : null,
            ])->toArray();

            // ✅ ACTUALIZADO (2026-06-27): Obtener tipos de operación con dirección incluida
            $tiposOperacionDisponibles = \App\Models\TipoOperacionCaja::obtenerTiposClasificados();
            $tiposOperacionFlat = [];
            foreach ($tiposOperacionDisponibles as $direccion => $tipos) {
                foreach ($tipos as $tipo) {
                    $tiposOperacionFlat[] = array_merge($tipo, ['direccion' => $direccion]);
                }
            }

            // ✅ NUEVO: Obtener tipos de pago disponibles
            $tiposPago = \App\Models\TipoPago::activos()
                ->orderBy('nombre')
                ->get(['id', 'nombre'])
                ->toArray();

            // ✅ NUEVO (2026-05-04): Obtener datos completos de CierreCajaService
            $cierreCajaService = new \App\Services\CierreCajaService();
            $datosCalculados = $cierreCajaService->calcularDatos($cierre->apertura);

            return Inertia::render('Cajas/ReportesDiariosDetalle', [
                'cierre' => [
                    'id' => $cierre->id,
                    'apertura_caja_id' => $cierre->apertura_caja_id,
                    'usuario_id' => $cierre->user_id,
                    'usuario' => [
                        'id' => $cierre->usuario->id,
                        'name' => $cierre->usuario->name,
                    ],
                    'caja' => [
                        'id' => $cierre->caja->id,
                        'nombre' => $cierre->caja->nombre,
                    ],
                    'fecha_apertura' => $cierre->apertura->fecha->toIso8601String(),
                    // created_at = momento real del cierre (fecha puede ser endOfDay si se cerró con fecha pasada)
                    'fecha_cierre' => ($cierre->created_at ?? $cierre->fecha)->toIso8601String(),
                    'monto_apertura' => (float) $cierre->apertura->monto_apertura,
                    'monto_esperado' => (float) $cierre->monto_esperado,
                    'monto_real' => (float) $cierre->monto_real,
                    'monto_transferencias' => $cierre->monto_transferencias !== null ? (float) $cierre->monto_transferencias : null,
                    'monto_total_esperado' => $cierre->monto_total_esperado !== null ? (float) $cierre->monto_total_esperado : null,
                    'diferencia' => (float) $cierre->diferencia,
                    'observaciones' => $cierre->observaciones,
                    'observaciones_apertura' => $cierre->apertura->observaciones,
                    'estado_cierre' => $cierre->estadoCierre ? ['codigo' => $cierre->estadoCierre->codigo, 'nombre' => $cierre->estadoCierre->nombre] : null,
                    'verificador' => $cierre->verificador?->name,
                    'fecha_verificacion' => $cierre->fecha_verificacion?->toIso8601String(),
                    'observaciones_verificacion' => $cierre->observaciones_verificacion,
                    'observaciones_rechazo' => $cierre->observaciones_rechazo,
                ],
                // Cómo se llega al esperado: solo efectivo (desde 2026-12-09) y aparte lo que va al banco
                'cuadre' => [
                    'efectivo' => $datosCalculados['efectivoEsperado']['efectivo'] ?? null,
                    'no_efectivo' => $datosCalculados['efectivoEsperado']['no_efectivo'] ?? null,
                    'total_efectivo' => (float) ($datosCalculados['efectivoEsperado']['total'] ?? 0),
                    'total_general' => (float) ($datosCalculados['efectivoEsperado']['total_general'] ?? 0),
                ],
                'movimientos' => $movimientosFormateados,
                'totales_por_tipo' => $totalesPorTipo->toArray(),
                'tipos_operacion' => $tiposOperacionFlat,
                'tipos_pago' => $tiposPago,  // ✅ NUEVO: Enviar tipos de pago al frontend
                // ✅ NUEVO (2026-05-04): Datos completos del resumen de caja
                'datosResumen' => [
                    'totalVentas' => (float) ($datosCalculados['totalVentas'] ?? 0),
                    'ventasAnuladas' => (float) ($datosCalculados['sumatorialAnulaciones'] ?? 0),
                    'pagosCredito' => (float) ($datosCalculados['detalleEfectivo']['pagos_credito'] ?? 0),
                    'totalIngresos' => (float) ($datosCalculados['totalIngresos'] ?? 0),
                    'totalEgresos' => (float) ($datosCalculados['totalEgresos'] ?? 0),
                    'sumatorialGastos' => (float) ($datosCalculados['sumatorialGastos'] ?? 0),
                    'sumatorialPagosSueldo' => (float) ($datosCalculados['sumatorialPagosSueldo'] ?? 0),
                    'sumatorialAnticipos' => (float) ($datosCalculados['sumatorialAnticipos'] ?? 0),
                    'sumatorialCompras' => (float) ($datosCalculados['sumatorialCompras'] ?? 0),
                    'sumatorialServicio' => (float) ($datosCalculados['sumatorialServicio'] ?? 0),
                    'sumatorialDevoluciones' => (float) ($datosCalculados['sumatorialDevoluciones'] ?? 0),
                    'detallesPagosVentaPorTipo' => $datosCalculados['detallesPagosVentaPorTipo'] ?? [],
                ],
            ]);
        } catch (\Throwable $e) {
            \Log::error('Error en show() de CierreDiarioGeneralController', [
                'id' => $id,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);
            throw $e;
        }
    }

    /**
     * Descargar PDF del resumen diario
     * GET /cajas/admin/reportes-diarios/{id}/descargar?formato=A4|TICKET_58|TICKET_80
     */
    public function descargar($id, Request $request)
    {
        $formato = $request->query('formato', 'A4');
        $accion = $request->query('accion', 'download');
        $fuente = $request->query('fuente', 'consolas');

        // ✅ Obtener cierre directamente de cierres_caja
        $cierre = \App\Models\CierreCaja::with(['usuario', 'caja', 'apertura'])->findOrFail($id);

        // ✅ Preparar datos para el servicio - pasar el objeto completo
        $datos = [
            'cierre' => $cierre,
        ];

        // Usar ImpresionService para generar el PDF
        $impresionService = app(\App\Services\ImpresionService::class);
        $pdf = $impresionService->generarPDF('cierre_diario_general', $datos, $formato, ['fuente' => $fuente]);

        $nombreArchivo = 'cierre-diario-' . $cierre->fecha->format('Y-m-d-His') . '.pdf';

        if ($accion === 'stream') {
            return $pdf->stream($nombreArchivo);
        }

        return $pdf->download($nombreArchivo);
    }

    /**
     * Descargar PDF con filtros aplicados
     * GET /cajas/admin/reportes-diarios/{id}/descargar-filtrado
     *
     * Parámetros de query:
     * - tipos: Array de códigos de tipo de operación (ej: VENTA,PAGO)
     * - busqueda: Texto para buscar en numero_documento
     * - monto_min: Monto mínimo
     * - monto_max: Monto máximo
     * - formato: A4|TICKET_58|TICKET_80
     */
    public function descargarFiltrado($id, Request $request)
    {
        try {
            $formato = $request->query('formato', 'A4');
            $accion = $request->query('accion', 'download');
            $fuente = $request->query('fuente', 'consolas');

            // Obtener cierre
            $cierre = \App\Models\CierreCaja::with(['usuario', 'caja', 'apertura'])->findOrFail($id);

            // Obtener movimientos (igual que en show())
            // ✅ Ordenamiento: por ID ascendente (menor a mayor)
            // Solo los movimientos de ESTA apertura (igual que show()); el rango de fechas mezclaba otras cajas
            $movimientos = \App\Models\MovimientoCaja::where('apertura_caja_id', $cierre->apertura_caja_id)
                ->with(['tipoOperacion', 'tipoPago', 'usuario', 'venta.cliente', 'venta.estadoDocumento', 'venta.detallesPagoVenta', 'pago'])
                ->orderBy('id', 'asc')
                ->get();

            // ✅ Aplicar filtros
            $tipos = $request->query('tipos');
            $tiposPago = $request->query('tipos_pago');  // ✅ NUEVO: Filtro de tipos de pago
            $busqueda = $request->query('busqueda');
            $montoMin = $request->query('monto_min');
            $montoMax = $request->query('monto_max');

            // Filtro por tipos de operación
            if ($tipos) {
                $tiposArray = is_array($tipos) ? $tipos : explode(',', $tipos);
                $movimientos = $movimientos->filter(function ($mov) use ($tiposArray) {
                    return in_array(self::tipoEfectivo($mov)['codigo'], $tiposArray);
                });
            }

            // ✅ NUEVO: Filtro por tipos de pago
            if ($tiposPago) {
                $tiposPagoArray = is_array($tiposPago) ? $tiposPago : explode(',', $tiposPago);
                $tiposPagoIds = array_map('intval', $tiposPagoArray);
                $creditoId = \App\Models\TipoPago::whereRaw("upper(nombre) like '%CR_DIT%'")->value('id');
                $movimientos = $movimientos->filter(function ($mov) use ($tiposPagoIds, $creditoId) {
                    // Igual que la pantalla: medio del movimiento, de la venta, de sus pagos, o crédito implícito
                    return in_array($mov->tipo_pago_id, $tiposPagoIds)
                        || in_array($mov->venta?->tipo_pago_id, $tiposPagoIds)
                        || ($mov->venta?->detallesPagoVenta ?? collect())->contains(fn ($d) => in_array($d->tipo_pago_id, $tiposPagoIds))
                        || ($mov->tipoOperacion?->codigo === 'CREDITO' && $creditoId && in_array($creditoId, $tiposPagoIds));
                });
            }

            // Estado de la venta (aprobadas / anuladas)
            $estadoVenta = $request->query('estado_venta');
            if (in_array($estadoVenta, ['aprobadas', 'anuladas'], true)) {
                $codigos = $estadoVenta === 'aprobadas' ? ['APROBADO', 'APROBADA'] : ['ANULADO', 'ANULADA'];
                $movimientos = $movimientos->filter(fn ($mov) => in_array(strtoupper($mov->venta?->estadoDocumento?->codigo ?? ''), $codigos));
            }

            // Filtro por búsqueda de documento
            if ($busqueda) {
                $searchLower = mb_strtolower($busqueda);
                $movimientos = $movimientos->filter(function ($mov) use ($searchLower) {
                    // Documento o cliente, como en la pantalla
                    return str_contains(mb_strtolower($mov->numero_documento ?? ''), $searchLower)
                        || str_contains(mb_strtolower($mov->venta?->cliente?->nombre ?? ''), $searchLower);
                });
            }

            // Filtro por rango de montos
            if ($montoMin !== null) {
                $movimientos = $movimientos->filter(function ($mov) use ($montoMin) {
                    return abs($mov->monto) >= floatval($montoMin);
                });
            }
            if ($montoMax !== null) {
                $movimientos = $movimientos->filter(function ($mov) use ($montoMax) {
                    return abs($mov->monto) <= floatval($montoMax);
                });
            }

            // ✅ Calcular totales filtrados
            $totalIngresos = $movimientos->filter(fn($m) => $m->monto > 0)->sum('monto');
            $totalEgresos = $movimientos->filter(fn($m) => $m->monto < 0)->sum('monto');
            $totalNeto = $totalIngresos + $totalEgresos;

            // Preparar datos para el PDF
            $movimientosFormateados = $movimientos->map(fn($mov) => [
                'id' => $mov->id,
                'fecha' => $mov->fecha->format('d/m/Y H:i:s'),
                'usuario' => $mov->usuario?->name ?? 'N/A',
                'tipo_operacion' => $mov->tipoOperacion?->nombre ?? 'Otro',
                'numero_documento' => $mov->numero_documento ?? 'N/A',
                'monto' => (float) $mov->monto,
            ])->toArray();

            $datos = [
                'cierre' => $cierre,
                'movimientos' => $movimientosFormateados,
                'movimientos_count' => count($movimientosFormateados),
                'total_ingresos' => (float) $totalIngresos,
                'total_egresos' => (float) $totalEgresos,
                'total_neto' => (float) $totalNeto,
                'filtros_aplicados' => [
                    'tipos' => $tipos ? (is_array($tipos) ? $tipos : explode(',', $tipos)) : [],
                    'tipos_pago' => $tiposPago ? (is_array($tiposPago) ? $tiposPago : explode(',', $tiposPago)) : [],  // ✅ NUEVO
                    'busqueda' => $busqueda,
                    'estado_venta' => $estadoVenta,
                    'monto_min' => $montoMin,
                    'monto_max' => $montoMax,
                ],
            ];

            // Usar ImpresionService para generar el PDF
            $impresionService = app(\App\Services\ImpresionService::class);
            $pdf = $impresionService->generarPDF('cierre_diario_filtrado', $datos, $formato, ['fuente' => $fuente]);

            $nombreArchivo = 'cierre-diario-filtrado-' . $cierre->fecha->format('Y-m-d-His') . '.pdf';

            if ($accion === 'stream') {
                return $pdf->stream($nombreArchivo);
            }

            return $pdf->download($nombreArchivo);
        } catch (\Throwable $e) {
            \Log::error('Error en descargarFiltrado() de CierreDiarioGeneralController', [
                'id' => $id,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);
            throw $e;
        }
    }


    /**
     * Tipo de operación a mostrar en el reporte. Un cobro de CxC cuyo pago fue anulado se
     * muestra como "Pago Anulado" (igual que "Venta Anulada"), para que no se sume a los
     * cobros vigentes; su reversión aparece como "Anulación". Los totales del cierre ya
     * excluyen pagos anulados (CierreCajaService).
     */
    private static function tipoEfectivo($mov): array
    {
        if ($mov->tipoOperacion?->codigo === 'PAGO' && $mov->pago?->estado === 'ANULADO') {
            return ['codigo' => 'PAGO-ANULADO', 'nombre' => 'Pago Anulado'];
        }

        return $mov->tipoOperacion
            ? ['codigo' => $mov->tipoOperacion->codigo, 'nombre' => $mov->tipoOperacion->nombre]
            : ['codigo' => 'OTRO', 'nombre' => 'Otro'];
    }
}
