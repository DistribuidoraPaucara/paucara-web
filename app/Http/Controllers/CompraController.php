<?php
namespace App\Http\Controllers;

use App\Helpers\SearchHelper;
use App\Http\Requests\StoreCompraRequest;
use App\Http\Requests\UpdateCompraRequest;
use App\Models\Almacen;
use App\Models\Compra;
use App\Models\DetalleCompra;
use App\Models\CuentaPorPagar;
use App\Models\EstadoDocumento;
use App\Models\Moneda;
use App\Models\MovimientoInventario;
use App\Models\Producto;
use App\Models\Proveedor;
use App\Models\StockProducto;
use App\Models\TipoPago;
use App\Services\Compra\CompraDistribucionService;
use App\Services\DetectarCambiosPrecioService;
use App\Services\ExcelExportService;
use App\Services\ImpresionService;
use App\Events\CompraCompletada;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;

class CompraController extends Controller
{
    private ExcelExportService $excelExportService;
    private ImpresionService $impresionService;
    private CompraDistribucionService $compraDistribucionService;

    public function __construct(
        ExcelExportService $excelExportService,
        ImpresionService $impresionService,
        CompraDistribucionService $compraDistribucionService,
        \App\Services\Compra\CompraPrestablesReverseService $compraPrestablesReverseService,
        private \App\Services\Compra\CompraAnulacionStockService $compraAnulacionStockService
    )
    {
        $this->excelExportService = $excelExportService;
        $this->impresionService   = $impresionService;
        $this->compraDistribucionService = $compraDistribucionService;
        $this->compraPrestablesReverseService = $compraPrestablesReverseService;

        $this->middleware('permission:compras.index')->only('index');
        $this->middleware('permission:compras.show')->only('show');
        $this->middleware('permission:compras.store')->only('store');
        $this->middleware('permission:compras.update')->only('update');
        $this->middleware('permission:compras.destroy')->only('destroy');

        // ✅ REMOVIDO: Las compras no requieren caja abierta
        // $this->middleware('caja.abierta')->only(['store']);
    }

    public function index(Request $request)
    {
        // Validar filtros
        $filtros = $request->validate([
            'q'                   => ['nullable', 'string', 'max:255'],
            'id'                  => ['nullable', 'integer'],
            'proveedor_id'        => ['nullable', 'exists:proveedores,id'],
            'estado_documento_id' => ['nullable', 'exists:estados_documento,id'],
            'moneda_id'           => ['nullable', 'exists:monedas,id'],
            'tipo_pago_id'        => ['nullable', 'exists:tipos_pago,id'],
            'usuario_id'          => ['nullable', 'integer', 'exists:users,id'],
            'monto_min'           => ['nullable', 'numeric', 'min:0'],
            'monto_max'           => ['nullable', 'numeric', 'min:0', 'gte:monto_min'],
            'con_factura'         => ['nullable', 'in:si,no'],
            'fecha_desde'         => ['nullable', 'date'],
            'fecha_hasta'         => ['nullable', 'date', 'after_or_equal:fecha_desde'],
            'per_page'            => ['nullable', 'integer', 'min:10', 'max:100'],
            'sort_by'             => ['nullable', 'string', 'in:id,numero,fecha,estado,proveedor,total,created_at'],
            'sort_dir'            => ['nullable', 'string', 'in:asc,desc'],
        ]);

        $query = Compra::with(['proveedor', 'usuario', 'estadoDocumento', 'moneda', 'tipoPago']);

        // Filtros (mismos que usan las estadísticas)
        $this->aplicarFiltrosCompras($query, $filtros);

        // Ordenamiento
        $sortBy  = $filtros['sort_by'] ?? 'created_at';
        $sortDir = $filtros['sort_dir'] ?? 'desc';

        // Relaciones: ordenar por subconsulta (sin JOIN, así los filtros por id/numero no quedan ambiguos)
        match ($sortBy) {
            'proveedor' => $query->orderBy(
                Proveedor::select('nombre')->whereColumn('proveedores.id', 'compras.proveedor_id'),
                $sortDir
            ),
            'estado' => $query->orderBy(
                EstadoDocumento::select('nombre')->whereColumn('estados_documento.id', 'compras.estado_documento_id'),
                $sortDir
            ),
            default => $query->orderBy("compras.{$sortBy}", $sortDir),
        };

        // Desempate estable: con valores iguales (mismo proveedor, estado o total) el orden no salta entre páginas
        if ($sortBy !== 'id') {
            $query->orderBy('compras.id', $sortDir);
        }

        // Paginación
        $perPage = $filtros['per_page'] ?? 15;
        $compras = $query->paginate($perPage)->withQueryString();

        // Estadísticas para el dashboard
        $estadisticas = $this->calcularEstadisticas($filtros);

        // Datos para filtros - Mostrar todos los elementos activos disponibles
        $datosParaFiltros = [
            'proveedores' => Proveedor::where('activo', true)
                ->orderBy('nombre')
                ->get(['id', 'nombre']),
            'estados'     => EstadoDocumento::where('activo', true)
                ->orderBy('nombre')
                ->get(['id', 'codigo', 'nombre']),
            'monedas'     => Moneda::where('activo', true)
                ->orderBy('codigo')
                ->get(['id', 'codigo', 'simbolo']),
            'tipos_pago'  => TipoPago::orderBy('nombre')
                ->get(['id', 'codigo', 'nombre']),
            // Solo usuarios que han registrado compras
            'usuarios'    => \App\Models\User::whereIn('id', Compra::query()->select('usuario_id'))
                ->orderBy('name')
                ->get(['id', 'name']),
        ];

        return Inertia::render('compras/index', [
            'compras'          => $compras,
            'filtros'          => $filtros,
            'estadisticas'     => $estadisticas,
            'datosParaFiltros' => $datosParaFiltros,
        ]);
    }

    public function create()
    {
        return Inertia::render('compras/create', $this->datosFormularioCreateCompra());
    }

    /**
     * Datos base del formulario de nueva compra (compartidos por create() y duplicar())
     */
    private function datosFormularioCreateCompra(): array
    {
        // Debug inicial
        Log::info('CompraController::create - MÉTODO EJECUTADO');

        $tipos_pago = TipoPago::orderBy('nombre')->get(['id', 'codigo', 'nombre']);
        Log::info('CompraController::create - tipos_pago obtenidos', [
            'count' => $tipos_pago->count(),
            'data'  => $tipos_pago->toArray(),
        ]);

        $data = [
            'tipos_pago'  => $tipos_pago,
            'selectores'  => [
                'tipospagos' => TipoPago::all(),
            ],
            'proveedores' => Proveedor::where('activo', true)->orderBy('nombre')->get(['id', 'nombre', 'email']),
            'productos'   => Producto::with([
                'precios'      => function ($query) {
                    $query->where('activo', true)
                        ->with(['tipoPrecio:id,codigo,nombre']);
                },
                'categoria:id,nombre',
                'marca:id,nombre',
                'unidad:id,codigo,nombre',
                'codigosBarra' => function ($query) {
                    $query->where('activo', true)
                        ->select('id', 'producto_id', 'codigo', 'es_principal');
                },
            ])
                ->where('activo', true)
                ->orderBy('nombre')
                ->limit(10)  // ✨ NUEVO: Limitar inicial a 10 productos (búsqueda dinámica después)
                ->get()
                ->map(function ($producto) {
                    // Mapear precios por tipo
                    $preciosMapeados = [];
                    foreach ($producto->precios as $precio) {
                        $codigo = $precio->tipoPrecio?->codigo;
                        if ($codigo) {
                            $preciosMapeados[$codigo] = $precio->precio;
                        }
                    }

                    // Obtener todos los códigos de barra activos
                    $codigosBarra = $producto->codigosBarra->pluck('codigo')->toArray();

                    // Obtener código principal o usar el de la tabla productos
                    $codigoPrincipal = $producto->codigosBarra->where('es_principal', true)->first()?->codigo
                        ?: ($producto->codigo_qr ?: $producto->codigo_barras);

                    return [
                        'id'             => $producto->id,
                        'nombre'         => $producto->nombre,
                        'codigo'         => $codigoPrincipal,
                        'codigo_barras'  => $codigoPrincipal,
                        'codigos_barras' => $codigosBarra, // Array con todos los códigos de barra
                        'precio_compra'  => $preciosMapeados['COSTO'] ?? 0,
                        'precio_venta'   => $preciosMapeados['VENTA_PUBLICO'] ?? 0,
                        'categoria'      => $producto->categoria?->nombre,
                        // ✅ ARREGLADO 2026-03-06: Retornar objetos completos, no solo nombres (para método create)
                        'marca'          => $producto->marca ? [
                            'id'   => $producto->marca->id,
                            'nombre' => $producto->marca->nombre
                        ] : null,
                        'unidad'         => $producto->unidad ? [
                            'id'    => $producto->unidad->id,
                            'codigo' => $producto->unidad->codigo,
                            'nombre' => $producto->unidad->nombre
                        ] : null,
                        'stock'          => $producto->stockTotal(),
                        'stock_minimo'   => $producto->stock_minimo,
                        'stock_maximo'   => $producto->stock_maximo,
                    ];
                }),

            'monedas'     => Moneda::where('activo', true)->orderBy('codigo')->get(['id', 'codigo', 'nombre', 'simbolo']),
            'estados'     => EstadoDocumento::orderBy('nombre')->get(['id', 'nombre']),
            'almacenes'   => \App\Models\Almacen::where('activo', true)->orderBy('nombre')->get(['id', 'nombre', 'activo']),
        ];

        Log::info('CompraController::create - datos finales', [
            'proveedores_count' => $data['proveedores']->count(),
            'productos_count'   => $data['productos']->count(),
            'monedas_count'     => $data['monedas']->count(),
            'estados_count'     => $data['estados']->count(),
            'tipos_pago_count'  => $data['tipos_pago']->count(),
            'almacenes_count'   => $data['almacenes']->count(),
        ]);

        return $data;
    }

    /**
     * Duplicar una compra: abre el formulario de nueva compra prellenado con los datos de la compra origen.
     *
     * NO crea nada en BD: la compra nueva se crea al confirmar el formulario.
     * Se limpian el número de factura y los lotes (son propios de cada compra); se conservan proveedor,
     * productos, cantidades, precios, descuentos y fechas de vencimiento.
     *
     * GET /compras/{compra}/duplicar
     */
    public function duplicar(int $id)
    {
        if (! auth()->user()?->can('compras.create')) {
            abort(403, 'No tienes permiso para crear compras');
        }

        $origen = Compra::with([
            'detalles.producto.marca:id,nombre',
            'detalles.producto.unidad:id,codigo,nombre',
            'detalles.producto.stock:id,producto_id,almacen_id,cantidad,cantidad_disponible',
        ])->findOrFail($id);

        $copia = [
            'id'                  => null,
            'numero'              => null,  // Se genera al guardar
            'fecha'               => now()->toDateString(),
            'numero_factura'      => '',    // La factura es de la compra original; se ingresa la nueva
            'estado_documento_id' => null,  // Usa el estado por defecto del formulario
            'proveedor_id'        => $origen->proveedor_id,
            'moneda_id'           => $origen->moneda_id,
            'tipo_pago_id'        => $origen->tipo_pago_id,
            'almacen_id'          => $origen->almacen_id,
            'observaciones'       => \App\Support\ObservacionesAnulacion::limpiar($origen->observaciones),
        'origen_numero'       => $origen->numero,
            'subtotal'            => $origen->subtotal,
            'descuento'           => $origen->descuento,
            'impuesto'            => $origen->impuesto,
            'total'               => $origen->total,
            'detalles'            => $origen->detalles->map(function ($detalle) {
                $producto = $detalle->producto;

                return [
                    'id'                => null,  // Detalle nuevo
                    'producto_id'       => $detalle->producto_id,
                    'cantidad'          => $detalle->cantidad,
                    'precio_unitario'   => $detalle->precio_unitario,
                    'descuento'         => $detalle->descuento ?? 0,
                    'subtotal'          => $detalle->subtotal,
                    'lote'              => '',  // Cada compra tiene sus propios lotes
                    'fecha_vencimiento' => $detalle->fecha_vencimiento
                        ? \Carbon\Carbon::parse($detalle->fecha_vencimiento)->format('Y-m-d')
                        : null,
                    // Stock actual del producto (se consulta al momento de duplicar)
                    'producto'          => $producto ? [
                        'id'               => $producto->id,
                        'nombre'           => $producto->nombre,
                        'sku'              => $producto->sku,
                        'codigo'           => $producto->codigo_barras,
                        'codigo_barras'    => $producto->codigo_barras,
                        'precio_venta'     => $producto->precio_venta,
                        'precio_compra'    => $producto->precio_compra,
                        'marca'            => $producto->marca ? ['id' => $producto->marca->id, 'nombre' => $producto->marca->nombre] : null,
                        'unidad'           => $producto->unidad ? [
                            'id'     => $producto->unidad->id,
                            'codigo' => $producto->unidad->codigo,
                            'nombre' => $producto->unidad->nombre,
                        ] : null,
                        'stock_total'      => (float) $producto->stock->sum('cantidad'),
                        'stock_disponible' => (float) $producto->stock->sum('cantidad_disponible'),
                    ] : null,
                ];
            })->values()->toArray(),
        ];

        Log::info('📋 CompraController::duplicar', [
            'compra_origen_id' => $origen->id,
            'compra_origen_numero' => $origen->numero,
            'detalles' => count($copia['detalles']),
        ]);

        return Inertia::render('compras/create', array_merge(
            $this->datosFormularioCreateCompra(),
            ['compra_duplicar' => $copia],
        ));
    }

    public function show($id)
    {
        $compra = Compra::with([
            'proveedor',
            'usuario',
            'estadoDocumento',
            'moneda',
            'tipoPago',
            'detalles.producto.codigosBarra',
            'detalles.producto.prestables',
            'detalles.producto.imagenes',
            'almacen'
        ])->findOrFail($id);

        // ✅ NUEVO 2026-03-24: Cargar movimientos de inventario para cada detalle
        $detalles = $compra->detalles->map(function ($detalle) use ($compra) {
            $movimiento = \App\Models\MovimientoInventario::where('numero_documento', $compra->numero)
                ->where('tipo', 'ENTRADA_COMPRA')
                ->whereHas('stockProducto', function ($q) use ($detalle) {
                    $q->where('producto_id', $detalle->producto_id);
                })
                ->first();

            // ✅ MEJORADO 2026-07-17: Cargar prestables relacionados del producto
            $prestables = [];
            if ($detalle->producto && $detalle->producto->prestables) {
                $prestables = $detalle->producto->prestables->map(function ($prestable) {
                    return [
                        'id' => $prestable->id,
                        'prestable_id' => $prestable->id,
                        'nombre' => $prestable->nombre,
                        'codigo' => $prestable->codigo,
                        'tipo' => $prestable->tipo,
                        'capacidad' => $prestable->capacidad,
                        'precio_compra_referencial' => $prestable->precio_compra_referencial,
                        'descripcion' => $prestable->pivot?->descripcion,
                        'es_principal' => $prestable->pivot?->es_principal ?? false,
                    ];
                })->toArray();
            }

            return [
                'id' => $detalle->id,
                'compra_id' => $detalle->compra_id,
                'producto_id' => $detalle->producto_id,
                'producto' => $detalle->producto,
                'prestables' => $prestables,
                'cantidad' => $detalle->cantidad,
                'precio_unitario' => $detalle->precio_unitario,
                'subtotal' => $detalle->subtotal,
                'lote' => $detalle->lote,
                'fecha_vencimiento' => $detalle->fecha_vencimiento,
                // Imagen principal del producto (o la primera si no hay principal)
                'imagen_url' => $detalle->producto?->imagenes?->firstWhere('es_principal', true)?->url
                    ?? $detalle->producto?->imagenes?->first()?->url,
                'cantidad_anterior' => $movimiento?->cantidad_anterior ?? null,
                'cantidad_posterior' => $movimiento?->cantidad_posterior ?? null,
            ];
        });

        // ✅ NUEVO: Detectar si es solicitud API o web
        if (request()->wantsJson()) {
            return response()->json([
                'data' => [
                    'id' => $compra->id,
                    'numero' => $compra->numero,
                    'proveedor_id' => $compra->proveedor_id,
                    'proveedor' => $compra->proveedor,
                    'fecha' => $compra->fecha,
                    'total' => $compra->total,
                    'usuario' => $compra->usuario,
                    'estadoDocumento' => $compra->estadoDocumento,
                    'moneda' => $compra->moneda,
                    'tipoPago' => $compra->tipoPago,
                    'detalles' => $detalles,
                ]
            ]);
        }

        return Inertia::render('compras/show', [
            'compra' => array_merge($compra->toArray(), [
                'detalles' => $detalles,
            ]),
            'cuenta_por_pagar' => $this->resumenCuentaPorPagar($compra),
            'anulacion'        => $this->resumenAnulacion($compra),
        ]);
    }

    public function edit($id)
    {
        // ✅ NUEVO 2026-03-06: Cargar detalles con producto y sus relaciones (marca, unidad, codigosBarra, stock)
        $compra = Compra::with([
            'detalles.producto.marca:id,nombre',
            'detalles.producto.unidad:id,codigo,nombre',
            'detalles.producto.codigosBarra:id,producto_id,codigo,es_principal',
            'detalles.producto.stock:id,producto_id,almacen_id,cantidad,cantidad_disponible',
            'estadoDocumento',
            'tipoPago',
            'moneda',
            'proveedor',
            'usuario',
            'almacen'
        ])->findOrFail($id);

        Log::info('CompraController::edit() - Compra cargada', [
            'compra_id'              => $compra->id,
            'estado_documento_id'    => $compra->estado_documento_id,
            'estadoDocumento loaded' => $compra->estadoDocumento !== null,
            'estadoDocumento nombre' => $compra->estadoDocumento?->nombre ?? 'NULL',
        ]);

        // ✅ NUEVO 2026-03-06: Mapear detalles con información completa del producto
        $detallesMapeados = $compra->detalles->map(function ($detalle) {
            $producto = $detalle->producto;

            // Obtener código principal: código de barras principal, o null
            $codigosBarra = $producto->codigosBarra ?? collect();
            $codigoPrincipal = $codigosBarra->where('es_principal', true)->where('activo', true)->first()?->codigo ?? null;
            $sku = $producto->sku ?? null;

            // ✅ NUEVO 2026-03-06: Obtener stock disponible (totalizado de todos los almacenes)
            $stockProductos = $producto->stock ?? collect();
            $cantidadTotal = $stockProductos->sum('cantidad');
            $cantidadDisponible = $stockProductos->sum('cantidad_disponible');

            return [
                'id'                  => $detalle->id,
                'producto_id'         => $detalle->producto_id,
                'cantidad'            => $detalle->cantidad,
                'precio_unitario'     => $detalle->precio_unitario,
                'descuento'           => $detalle->descuento,
                'subtotal'            => $detalle->subtotal,
                'lote'                => $detalle->lote,
                'fecha_vencimiento'   => $detalle->fecha_vencimiento,
                // ✅ NUEVO 2026-03-06: Incluir producto con todos los campos
                'producto'            => [
                    'id'                  => $producto->id,
                    'nombre'              => $producto->nombre,
                    'sku'                 => $sku,
                    'codigo'              => $codigoPrincipal,
                    'codigo_barras'       => $codigoPrincipal,
                    'precio_venta'        => $producto->precio_venta,
                    'precio_compra'       => $producto->precio_compra,
                    // ✅ NUEVO 2026-03-06: Incluir marca y unidad como objetos completos
                    'marca'               => $producto->marca ? [
                        'id'   => $producto->marca->id,
                        'nombre' => $producto->marca->nombre
                    ] : null,
                    'unidad'              => $producto->unidad ? [
                        'id'    => $producto->unidad->id,
                        'codigo' => $producto->unidad->codigo,
                        'nombre' => $producto->unidad->nombre
                    ] : null,
                    // ✅ NUEVO: Stock disponible totalizado
                    'stock_total'         => $cantidadTotal,
                    'stock_disponible'    => $cantidadDisponible,
                ],
            ];
        })->toArray();

        // ✅ NUEVO 2026-03-06: Log para verificar estructura de detalles.producto
        if (count($detallesMapeados) > 0) {
            Log::info('CompraController::edit() - Estructura del primer detalle mapeado:', [
                'detalle_id'              => $detallesMapeados[0]['id'],
                'producto_id'             => $detallesMapeados[0]['producto_id'],
                'producto_nombre'         => $detallesMapeados[0]['producto']['nombre'],
                'producto_sku'            => $detallesMapeados[0]['producto']['sku'],
                'producto_codigo'         => $detallesMapeados[0]['producto']['codigo'],
                'producto_codigo_barras'  => $detallesMapeados[0]['producto']['codigo_barras'],
                'stock_total'             => $detallesMapeados[0]['producto']['stock_total'],
                'stock_disponible'        => $detallesMapeados[0]['producto']['stock_disponible'],
                'producto_marca'          => $detallesMapeados[0]['producto']['marca'],
                'producto_unidad'         => $detallesMapeados[0]['producto']['unidad'],
            ]);
        } else {
            Log::warning('CompraController::edit() - No hay detalles mapeados para la compra', [
                'compra_id' => $compra->id,
            ]);
        }

        return Inertia::render('compras/create', [
            'compra'      => [
                 ...$compra->toArray(),
                'estadoDocumento' => $compra->estadoDocumento?->toArray(),
                'detalles'        => $detallesMapeados, // ✅ NUEVO 2026-03-06: Usar detalles mapeados
            ],
            'tipos_pago'  => TipoPago::orderBy('nombre')->get(['id', 'codigo', 'nombre']),
            'proveedores' => Proveedor::where('activo', true)->orderBy('nombre')->get(['id', 'nombre', 'email']),
            'productos'   => Producto::with([
                'precios'      => function ($query) {
                    $query->where('activo', true)
                        ->with(['tipoPrecio:id,codigo,nombre']);
                },
                'categoria:id,nombre',
                'marca:id,nombre',
                'unidad:id,codigo,nombre',
                'codigosBarra' => function ($query) {
                    $query->where('activo', true)
                        ->select('id', 'producto_id', 'codigo', 'es_principal');
                },
            ])
                ->where('activo', true)
                ->orderBy('nombre')
                ->limit(10)  // ✨ NUEVO: Limitar inicial a 10 productos (búsqueda dinámica después)
                ->get()
                ->map(function ($producto) {
                    // Mapear precios por tipo
                    $preciosMapeados = [];
                    foreach ($producto->precios as $precio) {
                        $codigo = $precio->tipoPrecio?->codigo;
                        if ($codigo) {
                            $preciosMapeados[$codigo] = $precio->precio;
                        }
                    }

                    // Obtener todos los códigos de barra activos
                    $codigosBarra = $producto->codigosBarra->pluck('codigo')->toArray();

                    // Obtener código principal o usar el de la tabla productos
                    $codigoPrincipal = $producto->codigosBarra->where('es_principal', true)->first()?->codigo
                        ?: ($producto->codigo_qr ?: $producto->codigo_barras);

                    return [
                        'id'             => $producto->id,
                        'nombre'         => $producto->nombre,
                        'codigo'         => $codigoPrincipal,
                        'codigo_barras'  => $codigoPrincipal,
                        'codigos_barras' => $codigosBarra, // Array con todos los códigos de barra
                        'precio_compra'  => $preciosMapeados['COSTO'] ?? 0,
                        'precio_venta'   => $preciosMapeados['VENTA_PUBLICO'] ?? 0,
                        'categoria'      => $producto->categoria?->nombre,
                        // ✅ ARREGLADO 2026-03-06: Retornar objetos completos, no solo nombres (para método edit)
                        'marca'          => $producto->marca ? [
                            'id'   => $producto->marca->id,
                            'nombre' => $producto->marca->nombre
                        ] : null,
                        'unidad'         => $producto->unidad ? [
                            'id'    => $producto->unidad->id,
                            'codigo' => $producto->unidad->codigo,
                            'nombre' => $producto->unidad->nombre
                        ] : null,
                        'stock'          => $producto->stockTotal(),
                        'stock_minimo'   => $producto->stock_minimo,
                        'stock_maximo'   => $producto->stock_maximo,
                    ];
                }),
            'monedas'     => Moneda::where('activo', true)->orderBy('codigo')->get(['id', 'codigo', 'nombre', 'simbolo']),
            'estados'     => EstadoDocumento::orderBy('nombre')->get(['id', 'nombre']),
            'almacenes'   => \App\Models\Almacen::where('activo', true)->orderBy('nombre')->get(['id', 'nombre', 'activo']),
        ]);
    }

    public function store(StoreCompraRequest $request)
    {
        Log::info('CompraController::store() - INICIO - Solicitud recibida', [
            'proveedor_id'   => $request->input('proveedor_id'),
            'fecha'          => $request->input('fecha'),
            'total'          => $request->input('total'),
            'detalles_count' => count($request->input('detalles', [])),
        ]);

        $data = $request->validated();

        Log::info('CompraController::store() - Validación exitosa, datos listos', [
            'numero_detalles' => count($data['detalles'] ?? []),
        ]);

        try {
            DB::beginTransaction();

            // ✅ NUEVO 2026-03-19: El número de compra será COMP{fecha}-{id}
            // Primero crear la compra con un número temporal
            $data['numero'] = 'TMP-' . time(); // Temporal placeholder
            $compra = Compra::create($data);

            // Generar número usando el ID: COMP20260319-28
            $fecha = $compra->created_at->format('Ymd');
            $numeroFinal = "COMP{$fecha}-{$compra->id}";

            // Actualizar con el número final
            $compra->update(['numero' => $numeroFinal]);

            Log::info('CompraController::store() - Compra creada con número = COMP{fecha}-{id}', [
                'compra_id' => $compra->id,
                'compra_numero' => $compra->numero,
            ]);

            // Obtener estados para validación
            $estadoAprobado = \App\Models\EstadoDocumento::where('codigo', 'APROBADO')->first();
            $estadoRecibido = \App\Models\EstadoDocumento::where('codigo', 'FACTURADO')->first();

            foreach ($data['detalles'] as $detalle) {
                // ✅ DEBUG: Log cantidad ANTES de crear detalle
                Log::info('🔍 CompraController::store() - DETALLE ANTES DE CREAR', [
                    'cantidad_raw' => $detalle['cantidad'],
                    'cantidad_tipo' => gettype($detalle['cantidad']),
                    'producto_id' => $detalle['producto_id'],
                    'precio_unitario' => $detalle['precio_unitario'],
                    'subtotal' => $detalle['subtotal'],
                ]);

                $detalleCompra = $compra->detalles()->create($detalle);

                // ✅ CRITICAL FIX 2026-03-24: REFRESH el detalle para obtener el valor correcto del DB
                // El cast float() en memoria devuelve 1, pero el DB tiene el valor correcto (100)
                $detalleCompra->refresh();

                // ✅ DEBUG: Log cantidad DESPUÉS de crear detalle
                Log::info('🔍 CompraController::store() - DETALLE DESPUÉS DE CREAR', [
                    'detalle_id' => $detalleCompra->id,
                    'cantidad_guardada' => $detalleCompra->cantidad,
                    'cantidad_tipo' => gettype($detalleCompra->cantidad),
                ]);
            }

            // ✅ REFACTORIZADO (2026-03-27): Registrar inventario AGRUPADO después de crear todos los detalles
            if ($compra->estado_documento_id == $estadoAprobado?->id || $compra->estado_documento_id == $estadoRecibido?->id) {
                $detallesParaInventario = $compra->detalles->map(function ($detalle) {
                    return [
                        'producto_id' => $detalle->producto_id,
                        'cantidad' => (float) $detalle->cantidad,
                        'lote' => $detalle->lote,
                        'fecha_vencimiento' => $detalle->fecha_vencimiento,
                    ];
                })->toArray();

                Log::info("Registrando inventario en store() - Usando CompraDistribucionService", [
                    'compra_numero'     => $compra->numero,
                    'cantidad_detalles' => count($detallesParaInventario),
                    'almacen_id'        => $data['almacen_id'] ?? null,
                ]);

                try {
                    $movimientosStock = $this->compraDistribucionService->registrarEntradaCompra(
                        detalles: $detallesParaInventario,
                        numeroCompra: $compra->numero,
                        almacenId: (int)($data['almacen_id'] ?? 1),
                        usuarioId: Auth::id() ?? 1
                    );

                    // ✅ Log con resumen agrupado (como ajustes, proformas, ventas)
                    $resumenPorProducto = [];
                    foreach ($movimientosStock as $movimiento) {
                        $detallesObservacion = json_decode($movimiento->observacion, true);
                        $resumenPorProducto[] = [
                            'producto_id' => $movimiento->numero_documento === $compra->numero ?
                                ($detallesObservacion['producto_id'] ?? 'N/A') : 'N/A',
                            'producto_nombre' => $detallesObservacion['producto_nombre'] ?? 'N/A',
                            'cantidad' => $detallesObservacion['cantidad_total'] ?? 0,
                            'cantidad_lotes' => $detallesObservacion['cantidad_lotes'] ?? 1,
                            'detalles_lotes' => $detallesObservacion['detalles_lotes'] ?? [],
                        ];
                    }

                    Log::info("✅ Inventario registrado (AGRUPADO por producto)", [
                        'compra_numero'        => $compra->numero,
                        'movimientos_creados'  => count($movimientosStock),
                        'productos_afectados'  => count($resumenPorProducto),
                        'resumen' => $resumenPorProducto,
                        'nota'                 => 'Movimientos AGRUPADOS por producto | Detalles por lote en observaciones',
                    ]);
                } catch (\Exception $e) {
                    Log::error('❌ Error al registrar inventario en store()', [
                        'compra_numero' => $compra->numero,
                        'error'         => $e->getMessage(),
                    ]);
                    throw $e;
                }
            }

            // ✅ NUEVO: Manejo de compras a CRÉDITO vs CONTADO
            // Cargar la relación tipoPago para verificar si es crédito
            $compra->load('tipoPago');
            $esCredito = $compra->tipoPago?->es_credito ?? false;

            Log::info('CompraController::store() - Tipo de pago evaluado', [
                'compra_numero'   => $compra->numero,
                'tipo_pago'       => $compra->tipoPago?->nombre,
                'es_credito'      => $esCredito,
                'estado_documento' => $compra->estadoDocumento?->nombre,
            ]);

            // ✅ Si es APROBADO o FACTURADO, procesar el pago
            if ($compra->estado_documento_id == $estadoAprobado?->id || $compra->estado_documento_id == $estadoRecibido?->id) {
                if ($esCredito) {
                    // 1️⃣ COMPRA A CRÉDITO: Crear CuentaPorPagar
                    $this->crearCuentaPorPagar($compra, $data['total']);

                    Log::info('CompraController::store() - Compra creada a CRÉDITO - CuentaPorPagar registrada', [
                        'compra_numero'   => $compra->numero,
                        'total'           => $data['total'],
                        'almacen_id'      => $data['almacen_id'] ?? null,
                    ]);
                }
            }

            DB::commit();

            // Notificar nuevo stock solo si la compra se creó ya aprobada/recibida (el stock entra en este momento).
            // Un borrador o pendiente notificará al aprobarse en update().
            if ($compra->estado_documento_id == $estadoAprobado?->id || $compra->estado_documento_id == $estadoRecibido?->id) {
                event(new CompraCompletada($compra, Auth::id()));
            }

            // ✅ NUEVO: Procesar prestables cuando se crea compra (entrada de stock al almacén)
            // Devuelve los vacíos que faltaron para el intercambio (se avisa para registrar el préstamo de proveedor)
            $faltantesVacios = [];
            try {
                $faltantesVacios = $this->procesarPrestablesEnCompra($compra);
            } catch (\Exception $e) {
                Log::error('Error procesando prestables en compra', [
                    'compra_id' => $compra->id,
                    'error' => $e->getMessage(),
                ]);
                // No fallar la compra si hay error en prestables
            }

            $numeroGenerado = $compra->numero;
            $mensaje        = "Compra {$numeroGenerado} creada exitosamente";

            // ✅ MODIFICADO: Retornar la compra completa con Inertia en lugar de redirigir
            // Esto permite que el frontend maneje la apertura del modal y la pantalla de préstamo
            return Inertia::render('compras/create', [
                'compra' => $compra->load([
                    'proveedor',
                    'usuario',
                    'estadoDocumento',
                    'moneda',
                    'tipoPago',
                    'detalles.producto.prestables',
                    'almacen'
                ]),
                'success' => $mensaje,
                'faltantes_vacios' => $faltantesVacios,
                // Mantener los props originales para el formulario
                'proveedores' => Proveedor::all(),
                'monedas' => Moneda::all(),
                'estados' => EstadoDocumento::all(),
                'productos' => [],
                'tipos_pago' => TipoPago::all(),
                'almacenes' => Almacen::all(),
            ])->with('success', $mensaje);

        } catch (\Exception $e) {
            DB::rollback();
            Log::error('Error al crear compra', [
                'error' => $e->getMessage(),
                'data'  => $data,
            ]);

            return back()->withInput()
                ->withErrors(['error' => 'Error al crear la compra: ' . $e->getMessage()]);
        }
    }

    public function update(UpdateCompraRequest $request, $id)
    {
        $compra = Compra::findOrFail($id);
        $data   = $request->validated();

        // ✅ DEBUG 2026-03-19: Log completo de lo que recibimos
        Log::info('🔴 CompraController::update() - INICIANDO UPDATE', [
            'compra_id'              => $compra->id,
            'compra_numero'          => $compra->numero,
            'estado_documento_id'    => $compra->estado_documento_id,
            'detalles_count_actual'  => $compra->detalles()->count(),
            'detalles_enviados'      => isset($data['detalles']) ? count($data['detalles']) : 'NINGUNO',
            'data_keys'              => array_keys($data),
            'detalles_estructura'    => json_encode($data['detalles'] ?? [], JSON_PRETTY_PRINT),
        ]);

        Log::info('CompraController::update() - Datos validados recibidos', [
            'compra_id'        => $compra->id,
            'estado_anterior'  => $compra->estado_documento_id,
            'detalles_count'   => isset($data['detalles']) ? count($data['detalles']) : 0,
            'detalles_payload' => json_encode($data['detalles'] ?? null, JSON_PRETTY_PRINT),
        ]);

        try {
            DB::beginTransaction();

            // Guardar estado anterior para detectar cambios
            $estadoAnterior  = $compra->estado_documento_id;
            $estadoActual    = $compra->estadoDocumento?->nombre;
            $estadoAprobado  = \App\Models\EstadoDocumento::where('codigo', 'APROBADO')->first();
            $estadoRecibido  = \App\Models\EstadoDocumento::where('codigo', 'FACTURADO')->first();
            $estadoCancelado = \App\Models\EstadoDocumento::where('codigo', 'CANCELADO')->first();

            // ✅ Validación: BORRADOR y APROBADO pueden editar detalles (incluyendo lote y fecha_vencimiento)
            // FACTURADO+: solo lectura
            $estadoBorrador = \App\Models\EstadoDocumento::where('codigo', 'BORRADOR')->first();
            $estadoFacturado = \App\Models\EstadoDocumento::where('codigo', 'FACTURADO')->first();

            if (in_array($estadoAnterior, [$estadoFacturado?->id, $estadoCancelado?->id]) && isset($data['detalles'])) {
                throw new \Exception(
                    "No se pueden modificar los detalles de una compra en estado {$estadoActual}. " .
                    "Solo se pueden editar compras en estado BORRADOR o APROBADO."
                );
            }

            // ✅ NUEVO 2026-03-19: Validación de transiciones de estado permitidas
            // Obtener estado Anulado y Pendiente
            $estadoAnulado = \App\Models\EstadoDocumento::where('codigo', 'ANULADO')->first();
            $estadoPendiente = \App\Models\EstadoDocumento::where('codigo', 'PENDIENTE')->first();

            $estadoNuevo = $data['estado_documento_id'] ?? $estadoAnterior;

            // ✅ FIX 2026-03-19: Permitir mantener el estado actual (usuario solo edita datos)
            // Si el estado NO cambia, permitir la edición sin validar transiciones
            if ($estadoNuevo != $estadoAnterior) {
                // Mapeo de transiciones de estado permitidas (solo aplica si hay cambio de estado)
                $transicionesPermitidas = [
                    // BORRADOR: puede cambiar a Aprobado, Pendiente, o Anulado
                    $estadoBorrador?->id      => [$estadoAprobado?->id, $estadoPendiente?->id, $estadoAnulado?->id],
                    // PENDIENTE: puede cambiar a Aprobado o Anulado
                    $estadoPendiente?->id     => [$estadoAprobado?->id, $estadoAnulado?->id],
                    // APROBADO: puede cambiar a Facturado o Anulado (NO permitir cambiar a Aprobado nuevamente)
                    $estadoAprobado?->id      => [$estadoRecibido?->id, $estadoAnulado?->id],
                    // FACTURADO: puede cambiar a Cancelado o Anulado
                    $estadoRecibido?->id      => [$estadoCancelado?->id, $estadoAnulado?->id],
                    // CANCELADO: solo lectura
                    $estadoCancelado?->id     => [],
                    // ANULADO: solo lectura
                    $estadoAnulado?->id       => [],
                ];

                $transicionesValidas = $transicionesPermitidas[$estadoAnterior] ?? [];

                if (!in_array($estadoNuevo, $transicionesValidas)) {
                    $estadoActualNombre = $compra->estadoDocumento?->nombre ?? 'Desconocido';
                    $estadoNuevoNombre = EstadoDocumento::find($estadoNuevo)?->nombre ?? 'Desconocido';
                    Log::warning('CompraController::update() - Transición de estado no permitida', [
                        'compra_id' => $compra->id,
                        'estado_actual' => $estadoActualNombre,
                        'estado_solicitado' => $estadoNuevoNombre,
                        'transiciones_validas' => $transicionesValidas,
                    ]);
                    throw new \Exception(
                        "Transición de estado no permitida: {$estadoActualNombre} → {$estadoNuevoNombre}. " .
                        "Una compra {$estadoActualNombre} solo puede cambiar a: " .
                        implode(', ', EstadoDocumento::whereIn('id', $transicionesValidas)->pluck('nombre')->toArray()) . "."
                    );
                }
            } else {
                Log::info('CompraController::update() - Sin cambio de estado, permitiendo edición', [
                    'compra_id' => $compra->id,
                    'estado' => $compra->estadoDocumento?->nombre,
                ]);
            }

            // ✅ Validación: APROBADO+ no puede cambiar almacén (stock ya registrado)
            if (in_array($estadoAnterior, [$estadoAprobado?->id, $estadoRecibido?->id, $estadoCancelado?->id]) &&
                isset($data['almacen_id']) && $data['almacen_id'] != $compra->almacen_id) {
                throw new \Exception(
                    "No se puede cambiar el almacén de una compra en estado {$estadoActual}. " .
                    "El almacén ya fue asignado cuando se aprobó la compra."
                );
            }

            // ✅ Validación: FACTURADO+ no puede editar nada
            if (in_array($estadoAnterior, [$estadoRecibido?->id, $estadoCancelado?->id])) {
                throw new \Exception(
                    "No se puede editar una compra en estado {$estadoActual}. " .
                    "Solo se pueden editar compras en estado BORRADOR o APROBADO."
                );
            }

            // ✅ NUEVO 2026-03-25: Si está en APROBADO o FACTURADO y se van a modificar detalles, revertir inventario
            // Esto permite cambiar lote/fecha_vencimiento generando nuevos movimientos (Opción A)
            if (isset($data['detalles']) && in_array($estadoAnterior, [$estadoAprobado?->id, $estadoRecibido?->id])) {
                Log::info('CompraController::update() - Revirtiendo inventario antes de actualizar detalles', [
                    'compra_id' => $compra->id,
                    'compra_numero' => $compra->numero,
                    'estado_actual' => $estadoActual,
                ]);
                $this->revertirInventarioDetalles($compra);
            }

            // ✅ PRIMERO: Actualizar propiedades principales
            $compra->update($data);
            $compra->refresh(); // Recargar propiedades principales

            // ✅ SEGUNDO: Detectar si los detalles realmente cambiaron (FIX 2026-03-19: Comparar por ID, no por índice)
            $detallesChanged = false;
            if (isset($data['detalles'])) {
                // Comparar cantidad de detalles primero
                if ($compra->detalles()->count() !== count($data['detalles'])) {
                    $detallesChanged = true;
                    Log::info('CompraController::update() - Cambio detectado: cantidad de detalles', [
                        'compra_id' => $compra->id,
                        'detalles_existentes' => $compra->detalles()->count(),
                        'detalles_nuevos' => count($data['detalles']),
                    ]);
                } else {
                    // ✅ MEJORADO: Comparar cada detalle por ID (no por índice)
                    $existingDetalles = $compra->detalles->keyBy('id')->toArray();
                    $detalleIds = array_filter(array_map(fn($d) => $d['id'] ?? null, $data['detalles']));

                    // Verificar si hay detalles nuevos (sin ID) o detalles eliminados
                    if (count($detalleIds) !== count($data['detalles']) ||
                        count(array_diff(array_keys($existingDetalles), $detalleIds)) > 0) {
                        $detallesChanged = true;
                        Log::info('CompraController::update() - Cambio detectado: detalles nuevos o eliminados', [
                            'compra_id' => $compra->id,
                            'detalles_con_id' => count($detalleIds),
                            'total_detalles_nuevos' => count($data['detalles']),
                        ]);
                    } else {
                        // Comparar cambios en detalles existentes por ID
                        foreach ($data['detalles'] as $newDetalle) {
                            $id = $newDetalle['id'] ?? null;
                            if (!$id) continue; // Saltar detalles sin ID (nuevos)

                            $existingDetalle = $existingDetalles[$id] ?? null;
                            if (! $existingDetalle) {
                                $detallesChanged = true;
                                Log::info('CompraController::update() - Cambio detectado: detalle no encontrado por ID', [
                                    'compra_id' => $compra->id,
                                    'detalle_id' => $id,
                                ]);
                                break;
                            }

                            // Comparar campos importantes (incluyendo lote y fecha_vencimiento)
                            if ((int) $existingDetalle['producto_id'] !== (int) $newDetalle['producto_id'] ||
                                (float) $existingDetalle['cantidad'] != (float) $newDetalle['cantidad'] ||
                                (float) $existingDetalle['precio_unitario'] != (float) $newDetalle['precio_unitario'] ||
                                (float) ($existingDetalle['descuento'] ?? 0) != (float) ($newDetalle['descuento'] ?? 0) ||
                                ($existingDetalle['lote'] ?? '') !== ($newDetalle['lote'] ?? '') ||
                                ($existingDetalle['fecha_vencimiento'] ?? '') !== ($newDetalle['fecha_vencimiento'] ?? '')) {
                                $detallesChanged = true;
                                Log::info('CompraController::update() - Cambio detectado en detalle', [
                                    'compra_id' => $compra->id,
                                    'detalle_id' => $id,
                                    'producto_anterior' => $existingDetalle['producto_id'],
                                    'producto_nuevo' => $newDetalle['producto_id'],
                                    'cantidad_anterior' => $existingDetalle['cantidad'],
                                    'cantidad_nueva' => $newDetalle['cantidad'],
                                    'lote_anterior' => $existingDetalle['lote'] ?? null,
                                    'lote_nuevo' => $newDetalle['lote'] ?? null,
                                    'fecha_vencimiento_anterior' => $existingDetalle['fecha_vencimiento'] ?? null,
                                    'fecha_vencimiento_nueva' => $newDetalle['fecha_vencimiento'] ?? null,
                                ]);
                                break;
                            }
                        }
                    }
                }
            }

            // ✅ TERCERO: Actualizar/recrear detalles SOLO SI CAMBIARON
            // Escenario 1: Usuario modifica detalles/header → Recrear detalles
            // Escenario 2: Usuario solo cambia estado BORRADOR→APROBADO → Mantener detalles sin cambios
            if ($detallesChanged) {
                Log::info('CompraController::update() - Detalles han cambiado, recreando', [
                    'compra_numero'  => $compra->numero,
                    'detalles_count' => count($data['detalles']),
                ]);

                // Eliminar detalles existentes
                $productosAntes = \App\Services\BitacoraService::productosDe($compra);
                $deletedCount = $compra->detalles()->delete();
                Log::info('CompraController::update() - Detalles eliminados', [
                    'compra_id' => $compra->id,
                    'deleted_count' => $deletedCount,
                ]);

                // ✅ FIX 2026-03-19: Crear nuevos detalles con validación y mejor error handling
                $createdCount = 0;
                foreach ($data['detalles'] as $detalleData) {
                    try {
                        // Asegurar que el ID se excluya si es para un nuevo detalle
                        $detalleParaCrear = $detalleData;
                        $id = $detalleParaCrear['id'] ?? null;
                        if ($id === null || $id === 'null') {
                            unset($detalleParaCrear['id']);
                        }

                        $detalle = $compra->detalles()->create($detalleParaCrear);

                        // ✅ CRITICAL FIX 2026-03-24: REFRESH el detalle para obtener el valor correcto del DB
                        $detalle->refresh();

                        $createdCount++;
                        Log::info('CompraController::update() - Detalle creado', [
                            'compra_id' => $compra->id,
                            'detalle_id' => $detalle->id,
                            'producto_id' => $detalleParaCrear['producto_id'],
                            'cantidad' => $detalleParaCrear['cantidad'],
                            'cantidad_guardada' => $detalle->cantidad,  // ← Ahora con el valor correcto
                            'lote_enviado' => $detalleParaCrear['lote'] ?? 'NO ENVIADO',
                            'lote_guardado' => $detalle->lote ?? 'NO GUARDADO',
                            'fecha_vencimiento_enviada' => $detalleParaCrear['fecha_vencimiento'] ?? 'NO ENVIADA',
                            'fecha_vencimiento_guardada' => $detalle->fecha_vencimiento ?? 'NO GUARDADA',
                        ]);
                    } catch (\Exception $e) {
                        Log::error('CompraController::update() - Error creando detalle', [
                            'compra_id' => $compra->id,
                            'detalle_data' => $detalleParaCrear,
                            'error' => $e->getMessage(),
                        ]);
                        throw $e;
                    }
                }

                \App\Services\BitacoraService::productosCambiados($compra, $productosAntes);

                Log::info('CompraController::update() - Detalles recreados exitosamente', [
                    'compra_id' => $compra->id,
                    'created_count' => $createdCount,
                ]);

                $compra->load('detalles');
            } else if (isset($data['detalles'])) {
                Log::info('CompraController::update() - Detalles sin cambios, manteniéndose', [
                    'compra_numero'  => $compra->numero,
                    'detalles_count' => $compra->detalles()->count(),
                ]);
                // Detalles no cambiaron, simplemente recargarlos
                $compra->load('detalles');
            }

            // ✅ CUARTO: Detectar cambios de estado importantes
            // BORRADOR o PENDIENTE → APROBADO: ninguno de los dos tiene stock registrado todavía
            $cambioAAprobado = in_array($estadoAnterior, array_filter([$estadoBorrador?->id, $estadoPendiente?->id])) &&
            $compra->estado_documento_id == $estadoAprobado?->id;
            $cambioARecibido = $estadoAnterior != $estadoRecibido?->id &&
            $compra->estado_documento_id == $estadoRecibido?->id;

            Log::info('CompraController::update() - Detectados cambios de estado', [
                'compra_numero'     => $compra->numero,
                'estadoAnterior_id' => $estadoAnterior,
                'estadoNuevo_id'    => $compra->estado_documento_id,
                'cambioAAprobado'   => $cambioAAprobado,
                'cambioARecibido'   => $cambioARecibido,
                'detalles_count'    => $compra->detalles->count(),
            ]);

            // ✅ QUINTO: Si BORRADOR/PENDIENTE → APROBADO, registrar inventario Y movimiento de caja (o CuentaPorPagar si es crédito)
            if ($cambioAAprobado && $compra->detalles()->exists()) {
                // Determine which scenario:
                // Escenario 1: Detalles fueron modificados (recreadas)
                // Escenario 2: Estado-only change, detalles sin modificaciones
                $escenario = $detallesChanged ? 'detalles-modificados' : 'estado-only-change';

                Log::info("Registrando inventario para cambio a APROBADO", [
                    'compra_numero'  => $compra->numero,
                    'detalles_count' => $compra->detalles->count(),
                    'escenario'      => $escenario,
                ]);

                // 1️⃣ ✅ REFACTORIZADO (2026-03-27): Registrar inventario con servicio centralizado AGRUPADO
                // En lugar de registrar UN movimiento por detalle,
                // ahora registra UN movimiento por producto con detalles de todos los lotes en JSON
                $detallesParaInventario = $compra->detalles->map(function ($detalle) {
                    return [
                        'producto_id' => $detalle->producto_id,
                        'cantidad' => (float) $detalle->cantidad,
                        'lote' => $detalle->lote,
                        'fecha_vencimiento' => $detalle->fecha_vencimiento,
                    ];
                })->toArray();

                Log::info("Registrando inventario - Usando CompraDistribucionService", [
                    'compra_numero'     => $compra->numero,
                    'cantidad_detalles' => count($detallesParaInventario),
                    'almacen_id'        => $data['almacen_id'] ?? $compra->almacen_id,
                ]);

                $movimientosStock = $this->compraDistribucionService->registrarEntradaCompra(
                    detalles: $detallesParaInventario,
                    numeroCompra: $compra->numero,
                    almacenId: (int)($data['almacen_id'] ?? $compra->almacen_id),
                    usuarioId: Auth::id() ?? 1
                );

                Log::info("Movimientos de inventario registrados", [
                    'compra_numero'        => $compra->numero,
                    'movimientos_creados'  => count($movimientosStock),
                    'nota'                 => 'Movimientos AGRUPADOS por producto (no por lote)',
                ]);

                // 2️⃣ ✨ NUEVO: Registrar CuentaPorPagar si es CRÉDITO
                $compra->load('tipoPago');
                $esCredito = $compra->tipoPago?->es_credito ?? false;

                if ($esCredito) {
                    // COMPRA A CRÉDITO: Crear CuentaPorPagar
                    $this->crearCuentaPorPagar($compra, $data['total']);

                    Log::info("Compra {$compra->numero} cambió a APROBADO - CuentaPorPagar registrada", [
                        'compra_id'      => $compra->id,
                        'tipo_pago'      => $compra->tipoPago?->nombre,
                        'total'          => $data['total'],
                        'escenario'      => $escenario,
                    ]);
                }

                // 3️⃣ ✨ NUEVO: Detectar cambios de precio de costo
                $servicioPrecios    = new DetectarCambiosPrecioService();
                $productosConCambio = $servicioPrecios->procesarCompraAprobada($compra);

                if (! empty($productosConCambio)) {
                    Log::info("Precios de costo actualizados, revisar precios de venta", [
                        'compra_numero'        => $compra->numero,
                        'productos_con_cambio' => count($productosConCambio),
                        'detalles'             => $productosConCambio,
                    ]);
                }

                Log::info("Compra {$compra->numero} cambió a APROBADO - Procesamiento completado", [
                    'compra_id'       => $compra->id,
                    'almacen_id'      => $data['almacen_id'] ?? $compra->almacen_id,
                    'es_credito'      => $esCredito,
                    'escenario'       => $escenario,
                    'cambios_precio'  => count($productosConCambio) ?? 0,
                ]);
            }

            // ✅ SEXTO: Si FACTURADO, registrar inventario con detalles nuevos (también AGRUPADO)
            if ($cambioARecibido && $compra->detalles()->exists()) {
                $detallesParaInventario = $compra->detalles->map(function ($detalle) {
                    return [
                        'producto_id' => $detalle->producto_id,
                        'cantidad' => (float) $detalle->cantidad,
                        'lote' => $detalle->lote,
                        'fecha_vencimiento' => $detalle->fecha_vencimiento,
                    ];
                })->toArray();

                Log::info("Registrando inventario al cambiar a FACTURADO", [
                    'compra_numero'     => $compra->numero,
                    'cantidad_detalles' => count($detallesParaInventario),
                ]);

                $movimientosStock = $this->compraDistribucionService->registrarEntradaCompra(
                    detalles: $detallesParaInventario,
                    numeroCompra: $compra->numero,
                    almacenId: (int)($data['almacen_id'] ?? $compra->almacen_id),
                    usuarioId: Auth::id() ?? 1
                );

                Log::info("Inventario registrado (FACTURADO)", [
                    'compra_numero'       => $compra->numero,
                    'movimientos_creados' => count($movimientosStock),
                ]);
            }

            // ✅ SÉPTIMO (NUEVO 2026-03-25): Si ya está APROBADO y cambió detalle (sin cambio de estado)
            // FIX 2026-03-25: En lugar de registrar entrada nuevamente (duplica stock),
            // actualizar el stock_productos existente con el nuevo lote/fecha_vencimiento
            $yaEstabaAprobado = $estadoAnterior == $estadoAprobado?->id &&
                                $compra->estado_documento_id == $estadoAprobado?->id &&
                                $detallesChanged;

            if ($yaEstabaAprobado && $compra->detalles()->exists()) {
                Log::info('CompraController::update() - APROBADO: Actualizando lote/fecha_vencimiento en stock existente', [
                    'compra_numero'  => $compra->numero,
                    'detalles_count' => $compra->detalles->count(),
                ]);

                foreach ($compra->detalles as $detalle) {
                    try {
                        // Buscar el stock_producto de esta compra
                        $stockProducto = \App\Models\StockProducto::where('producto_id', $detalle->producto_id)
                            ->where('almacen_id', $data['almacen_id'] ?? $compra->almacen_id)
                            ->orderByDesc('id')
                            ->first();

                        if ($stockProducto) {
                            // Actualizar solo lote y fecha_vencimiento, NO crear nuevo stock
                            $stockProducto->update([
                                'lote' => $detalle->lote,
                                'fecha_vencimiento' => $detalle->fecha_vencimiento,
                            ]);

                            Log::info('Stock actualizado con nuevo lote/fecha_vencimiento', [
                                'stock_id'           => $stockProducto->id,
                                'detalle_id'         => $detalle->id,
                                'producto_id'        => $detalle->producto_id,
                                'lote_nuevo'         => $detalle->lote,
                                'fecha_vencimiento'  => $detalle->fecha_vencimiento,
                            ]);
                        } else {
                            // Si no existe stock (caso extraño), registrar movimiento normal
                            Log::warning('Stock no encontrado, registrando movimiento de entrada', [
                                'producto_id' => $detalle->producto_id,
                                'almacen_id'  => $data['almacen_id'] ?? $compra->almacen_id,
                            ]);
                            $this->registrarEntradaInventario($detalle, $compra, $data['almacen_id'] ?? $compra->almacen_id);
                        }
                    } catch (\Exception $e) {
                        Log::error('Error al actualizar stock con lote/fecha_vencimiento', [
                            'detalle_id' => $detalle->id,
                            'error'      => $e->getMessage(),
                        ]);
                    }
                }

                Log::info('CompraController::update() - Stock actualizado para cambios en APROBADO', [
                    'compra_id'      => $compra->id,
                    'compra_numero'  => $compra->numero,
                ]);
            }

            // ✅ DEBUG 2026-03-19: Verificar estado final antes de commit
            Log::info('🟢 CompraController::update() - ANTES DE COMMIT', [
                'compra_id'            => $compra->id,
                'compra_numero'        => $compra->numero,
                'detalles_en_db'       => $compra->detalles()->count(),
                'detalles_listados'    => $compra->detalles->map(fn($d) => [
                    'id' => $d->id,
                    'producto_id' => $d->producto_id,
                    'cantidad' => $d->cantidad,
                ])->toArray(),
            ]);

            DB::commit();

            Log::info('✅ CompraController::update() - COMMIT EXITOSO', [
                'compra_id' => $compra->id,
                'mensaje' => 'Compra actualizada y guardada en BD',
            ]);

            // Al aprobar la compra (BORRADOR/PENDIENTE → APROBADO) entra el stock: notificar
            if ($cambioAAprobado) {
                event(new CompraCompletada($compra, Auth::id()));
            }

            return redirect()->route('compras.index')
                ->with('success', 'Compra actualizada exitosamente');

        } catch (\Exception $e) {
            DB::rollback();

            return back()->withInput()
                ->withErrors(['error' => 'Error al actualizar la compra: ' . $e->getMessage()]);
        }
    }

    public function destroy($id)
    {
        $compra = Compra::findOrFail($id);

        try {
            DB::beginTransaction();

            // Problema #17: Validar integridad referencial antes de eliminar
            $this->validarIntegridadReferencialCompra($compra);

            $this->revertirMovimientosInventario($compra);
            $compra->delete();

            DB::commit();

            return redirect()->route('compras.index')
                ->with('success', 'Compra eliminada exitosamente');

        } catch (\Exception $e) {
            DB::rollback();

            return back()->withErrors(['error' => 'Error al eliminar la compra: ' . $e->getMessage()]);
        }
    }

    /**
     * Problema #17: Validar integridad referencial antes de eliminar compra
     *
     * Lanza una excepción si la compra tiene dependencias que impiden su eliminación
     */
    private function validarIntegridadReferencialCompra(\App\Models\Compra $compra): void
    {
        $errores = [];

        // 1. Verificar si tiene pagos asociados
        if ($compra->pagos()->exists()) {
            $cantidadPagos = $compra->pagos()->count();
            $errores[]     = "La compra tiene {$cantidadPagos} pago(s) asociado(s)";
        }

        // 2. Verificar si tiene cuenta por pagar con saldo pendiente
        if ($compra->cuentaPorPagar()->exists()) {
            $cuenta = $compra->cuentaPorPagar;
            if ($cuenta->saldo_pendiente > 0) {
                $errores[] = "La compra tiene una cuenta por pagar con saldo pendiente de " .
                number_format($cuenta->saldo_pendiente, 2);
            }
        }

        // 3. Verificar si tiene asiento contable cerrado
        if ($compra->asientoContable()->exists()) {
            $asiento = $compra->asientoContable;
            if ($asiento->cerrado) {
                $errores[] = "La compra tiene un asiento contable cerrado que no puede revertirse";
            }
        }

        // 4. Verificar si el stock ya fue utilizado (vendido)
        // ✅ MEJORADO (2026-04-16): Verificar stock total del producto en el almacén (todos los lotes)
        // no solo el lote específico de la compra
        $movimientos = \App\Models\MovimientoInventario::where('numero_documento', $compra->numero)
            ->where('tipo', \App\Models\MovimientoInventario::TIPO_ENTRADA_COMPRA)
            ->get();

        foreach ($movimientos as $movimiento) {
            $stockProducto = $movimiento->stockProducto;
            if ($stockProducto) {
                $cantidadEntrada = abs($movimiento->cantidad);
                $producto = $stockProducto->producto;
                $almacenId = $stockProducto->almacen_id;

                // ✅ CORREGIDO: Calcular stock total sumando TODOS los lotes del producto en el almacén
                $stockTotalAlmacen = \App\Models\StockProducto::where('producto_id', $producto->id)
                    ->where('almacen_id', $almacenId)
                    ->sum('cantidad');

                // Si el stock total es menor que la cantidad original de la compra,
                // significa que parte se vendió
                if ($stockTotalAlmacen < $cantidadEntrada) {
                    $cantidadVendida = $cantidadEntrada - $stockTotalAlmacen;
                    $errores[] = "Producto '{$producto->nombre}': se compraron {$cantidadEntrada} unidades pero {$cantidadVendida} ya fueron vendidas (stock disperso en {$almacenId})";
                }
            }
        }

        // Si hay errores, lanzar excepción
        if (! empty($errores)) {
            throw new \Exception(
                "No se puede eliminar la compra #{$compra->numero}:\n" .
                implode("\n", array_map(fn($e) => "- {$e}", $errores))
            );
        }
    }

    /**
     * ✅ REFACTORIZADO (2026-03-28): Registrar entrada de inventario usando servicio centralizado
     *
     * Ahora usa CompraDistribucionService::registrarEntradaCompra() para mantener
     * consistencia con las entradas de compra normales (movimientos AGRUPADOS por producto)
     */
    private function registrarEntradaInventario(DetalleCompra $detalle, Compra $compra, ?int $almacenId = null): void
    {
        // Usar almacén especificado o buscar el primero disponible
        $almacen = null;
        if ($almacenId) {
            $almacen = \App\Models\Almacen::find($almacenId);
        }

        if (! $almacen) {
            $almacen = \App\Models\Almacen::where('activo', true)->first();
        }

        if (! $almacen) {
            Log::warning('No hay almacén disponible para registrar entrada de inventario', [
                'compra_id'   => $compra->id,
                'producto_id' => $detalle->producto_id,
            ]);

            return;
        }

        try {
            Log::info('🔄 [registrarEntradaInventario] Registrando entrada usando CompraDistribucionService', [
                'compra_numero' => $compra->numero,
                'producto_id' => $detalle->producto_id,
                'cantidad' => $detalle->cantidad,
                'lote' => $detalle->lote,
                'almacen_id' => $almacen->id,
            ]);

            // ✅ REFACTORIZADO (2026-03-28): Usar servicio centralizado
            // Prepara los detalles en el formato esperado por registrarEntradaCompra()
            $detallesParaInventario = [
                [
                    'producto_id' => $detalle->producto_id,
                    'cantidad' => (float) $detalle->cantidad,
                    'lote' => $detalle->lote,
                    'fecha_vencimiento' => $detalle->fecha_vencimiento,
                ]
            ];

            $movimientosStock = $this->compraDistribucionService->registrarEntradaCompra(
                detalles: $detallesParaInventario,
                numeroCompra: $compra->numero,
                almacenId: $almacen->id,
                usuarioId: $compra->usuario_id ?? Auth::id() ?? 1
            );

            Log::info('✅ [registrarEntradaInventario] Entrada registrada exitosamente con CompraDistribucionService', [
                'compra_numero' => $compra->numero,
                'producto_id' => $detalle->producto_id,
                'movimientos_creados' => count($movimientosStock),
                'nota' => 'Movimiento AGRUPADO por producto (consistente con entradas normales)',
            ]);

        } catch (\Exception $e) {
            Log::error('❌ Error al registrar entrada de inventario', [
                'compra_id'   => $compra->id,
                'producto_id' => $detalle->producto_id,
                'error'       => $e->getMessage(),
            ]);

            // No detener la transacción, solo registrar el error
        }
    }

    /**
     * ✅ REFACTORIZADO (2026-03-27): Revertir inventario de detalles antes de modificarlos
     * Ahora usa CompraDistribucionService para generar movimientos AGRUPADOS
     */
    private function revertirInventarioDetalles(Compra $compra): void
    {
        try {
            Log::info('🔄 [CompraController] Revirtiendo inventario de compra', [
                'compra_numero' => $compra->numero,
                'detalles_count' => $compra->detalles->count(),
            ]);

            // ✅ NUEVO: Usar CompraDistribucionService para revertir movimientos AGRUPADOS
            $resultado = $this->compraDistribucionService->revertirEntradaCompra($compra->numero);

            if (!$resultado['success']) {
                Log::warning('⚠️ Error al revertir entrada de compra', [
                    'compra_numero' => $compra->numero,
                    'error' => $resultado['error'],
                ]);
            } else {
                Log::info('✅ Inventario revertido exitosamente', [
                    'compra_numero' => $compra->numero,
                    'cantidad_revertida' => $resultado['cantidad_revertida'],
                    'movimientos_creados' => $resultado['movimientos'],
                ]);
            }

        } catch (\Exception $e) {
            Log::error('❌ Error al revertir inventario en actualización', [
                'compra_numero' => $compra->numero,
                'error'         => $e->getMessage(),
                'trace'         => substr($e->getTraceAsString(), 0, 500),
            ]);
            // Continuar con la transacción (no fallar completamente)
        }
    }

    /**
     * Motivos por los que una compra aprobada no se puede anular (vacío si se puede).
     *
     * @return string[]
     */
    /**
     * Resumen de la cuenta por pagar de la compra y sus pagos (para la pantalla de detalle).
     * Los montos se envían tal como están en BD (decimal) para no perder decimales.
     */
    private function resumenCuentaPorPagar(Compra $compra): ?array
    {
        $cuenta = $compra->cuentaPorPagar;
        if (! $cuenta) {
            return null;
        }

        $cuenta->loadMissing('pagos');

        return [
            'id'                => $cuenta->id,
            'estado'            => $cuenta->estado,
            'monto_total'       => $cuenta->monto_total,
            'monto_pagado'      => $cuenta->monto_pagado,
            'saldo_pendiente'   => $cuenta->saldo_pendiente,
            'fecha_vencimiento' => $cuenta->fecha_vencimiento,
            'pagos'             => $cuenta->pagos->map(fn ($p) => [
                'id'          => $p->id,
                'numero_pago' => $p->numero_pago,
                'monto'       => $p->monto,
                'fecha'       => $p->fecha ?? $p->fecha_pago,
                'estado'      => $p->estado,
                'anulado'     => $p->estado === 'ANULADO',
            ])->values()->all(),
        ];
    }

    /**
     * Si la compra está aprobada, los motivos por los que hoy no se puede anular (vacío = se puede).
     */
    private function resumenAnulacion(Compra $compra): array
    {
        $aprobada = $compra->estadoDocumento?->codigo === 'APROBADO';

        return [
            'aprobada' => $aprobada,
            'motivos'  => $aprobada ? $this->motivosNoAnulable($compra) : [],
        ];
    }

    private function motivosNoAnulable(Compra $compra): array
    {
        $motivos = [];

        // Pagos activos (los pagos ANULADOS no cuentan)
        $pagosActivos = \App\Models\Pago::whereHas('cuentaPorPagar', fn($q) => $q->where('compra_id', $compra->id))
            ->where(fn($q) => $q->whereNull('estado')->orWhere('estado', '!=', 'ANULADO'))
            ->get(['id', 'monto']);
        if ($pagosActivos->isNotEmpty()) {
            $motivos[] = "La cuenta por pagar tiene {$pagosActivos->count()} pago(s) registrado(s) por "
                . number_format((float) $pagosActivos->sum('monto'), 2) . '. Anula primero esos pagos.';
        }

        if ($compra->asientoContable?->cerrado) {
            $motivos[] = 'La compra tiene un asiento contable cerrado que no puede revertirse.';
        }

        return array_merge(
            $motivos,
            $this->compraAnulacionStockService->motivosBloqueo($compra),
            $this->compraPrestablesReverseService->motivosBloqueo($compra),
        );
    }

    /**
     * Anular una compra aprobada
     *
     * Devuelve el stock desde los mismos lotes donde ingresó, anula la cuenta por pagar
     * (si no tiene pagos activos) y cambia el estado a ANULADO. Si no se puede, responde 422 con los motivos.
     */
    public function anular(Request $request, int $id): \Illuminate\Http\JsonResponse
    {
        try {
            Log::info('🟠 [ANULAR COMPRA] INICIO', ['compra_id' => $id]);

            // 1. Verificar permisos
            if (!auth()->user()->can('compras.anular')) {
                Log::warning('🟠 [ANULAR COMPRA] PERMISO DENEGADO', [
                    'compra_id' => $id,
                    'usuario_id' => auth()->id(),
                    'roles' => auth()->user()?->getRoleNames(),
                ]);
                return response()->json(['message' => 'No tienes permiso'], 403);
            }

            $motivo = $request->input('motivo', 'Sin motivo especificado');

            // 2. Cargar compra
            $compra = Compra::with(['detalles.producto', 'cuentaPorPagar.pagos'])->findOrFail($id);

            Log::info('🟠 [ANULAR COMPRA] COMPRA ENCONTRADA', [
                'compra_id' => $compra->id,
                'compra_numero' => $compra->numero,
                'estado_actual' => $compra->estadoDocumento?->nombre,
            ]);

            // 3. Validar estado
            if ($compra->estadoDocumento?->nombre === 'Anulado') {
                Log::warning('🟠 [ANULAR COMPRA] YA ESTA ANULADA', ['compra_id' => $compra->id]);
                return response()->json(['message' => 'Ya está anulada'], 422);
            }

            if ($compra->estadoDocumento?->codigo !== 'APROBADO') {
                Log::warning('🟠 [ANULAR COMPRA] ESTADO NO PERMITIDO', [
                    'compra_id' => $compra->id,
                    'estado' => $compra->estadoDocumento?->nombre,
                ]);
                return response()->json([
                    'message' => 'Solo se pueden anular compras APROBADAS'
                ], 422);
            }

            // 4. Validar que se pueda anular (pagos, contabilidad y stock), con todos los motivos juntos
            $motivos = $this->motivosNoAnulable($compra);
            if (!empty($motivos)) {
                Log::warning('🟠 [ANULAR COMPRA] NO ANULABLE', [
                    'compra_id' => $compra->id,
                    'motivos' => $motivos,
                ]);
                return response()->json([
                    'message' => "No se puede anular la compra {$compra->numero}",
                    'motivos' => $motivos,
                ], 422);
            }

            // 5. Ejecutar anulación: si algo falla, no se anula nada
            DB::transaction(function () use ($compra, $motivo) {
                $usuarioNombre = auth()->user()->name ?? 'Sistema';

                // Devolver el stock desde los mismos lotes donde ingresó (vuelve a verificar con las filas bloqueadas)
                $this->compraAnulacionStockService->revertir($compra, $motivo);

                // Anular la cuenta por pagar (ya se verificó que no tiene pagos activos)
                if ($compra->cuentaPorPagar) {
                    $cuenta = $compra->cuentaPorPagar;
                    $cuenta->update([
                        'estado'          => 'ANULADO',
                        'saldo_pendiente' => 0,
                        'observaciones'   => trim(($cuenta->observaciones ?? '') . "\n[ANULADO] Por anulación de la compra {$compra->numero}. Motivo: {$motivo} - {$usuarioNombre} - " . now()->toDateTimeString()),
                    ]);
                }

                // Revertir prestables: resta el disponible que sumó la compra y cancela préstamos a proveedor.
                // Si falla, se revierte toda la anulación.
                $this->compraPrestablesReverseService->revertirPrestables($compra, $motivo);

                // Actualizar observaciones
                $fechaActual = now()->toDateTimeString();
                $observacionesExistentes = $compra->observaciones ?? '';

                $observacionesFinal = $observacionesExistentes;
                if (!empty($observacionesExistentes)) {
                    $observacionesFinal .= "\n";
                }
                $observacionesFinal .= "[ANULADO] Motivo: {$motivo} - Anulado por: {$usuarioNombre} - {$fechaActual}";

                // Cambiar estado
                $estadoAnulado = EstadoDocumento::where('nombre', 'Anulado')->first();
                if (!$estadoAnulado) {
                    throw new \Exception('Estado "Anulado" no encontrado en la base de datos');
                }

                $compra->update([
                    'estado_documento_id' => $estadoAnulado->id,
                    'observaciones' => $observacionesFinal,
                ]);

                Log::info('🟢 [ANULAR COMPRA] COMPLETADO', [
                    'compra_id' => $compra->id,
                    'motivo' => $motivo,
                ]);
            });

            return response()->json([
                'success' => true,
                'message' => 'Compra anulada exitosamente',
            ], 200);

        } catch (\App\Exceptions\CompraNoAnulableException $e) {
            // El stock cambió entre la validación y la anulación (p. ej. una venta simultánea)
            return response()->json([
                'message' => "No se puede anular la compra {$e->compraNumero}",
                'motivos' => $e->motivos,
            ], 422);
        } catch (\Exception $e) {
            Log::error('🟠 [ANULAR COMPRA] ERROR', [
                'compra_id' => $id,
                'error' => $e->getMessage(),
            ]);
            return response()->json([
                'message' => 'Error: ' . $e->getMessage()
            ], 500);
        }
    }

    /**
     * ✅ REFACTORIZADO (2026-03-28): Revertir movimientos usando servicio centralizado
     *
     * Ahora usa CompraDistribucionService::revertirEntradaCompra() para mantener
     * consistencia con el registro de entrada (movimientos AGRUPADOS por producto)
     *
     * Diferencia antes vs después:
     * - ANTES: 1 movimiento por lote (no agrupado)
     * - DESPUÉS: 1 movimiento por producto con detalles de lotes en JSON
     */
    private function revertirMovimientosInventario(Compra $compra): void
    {
        try {
            Log::info('🔄 [revertirMovimientosInventario] Iniciando reversión de entrada', [
                'compra_numero' => $compra->numero,
                'detalles_count' => $compra->detalles->count(),
            ]);

            // ✅ REFACTORIZADO (2026-03-28): Usar servicio centralizado
            $resultado = $this->compraDistribucionService->revertirEntradaCompra($compra->numero);

            if ($resultado['success']) {
                Log::info('✅ [revertirMovimientosInventario] Reversión completada exitosamente', [
                    'compra_numero' => $compra->numero,
                    'cantidad_revertida' => $resultado['cantidad_revertida'],
                    'movimientos_creados' => $resultado['movimientos'],
                    'nota' => 'Movimientos AGRUPADOS por producto (consistente con entrada)',
                ]);
            } else {
                Log::warning('⚠️ [revertirMovimientosInventario] Reversión sin movimientos', [
                    'compra_numero' => $compra->numero,
                    'error' => $resultado['error'],
                ]);
            }

        } catch (\Exception $e) {
            Log::error('❌ Error al revertir movimientos de inventario', [
                'compra_numero' => $compra->numero,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Aplica los filtros del listado de compras a un query (listado y estadísticas).
     * No aplica orden ni paginación.
     */
    private function aplicarFiltrosCompras($query, array $filtros): void
    {
        // Filtro por ID de compra
        if (! empty($filtros['id'])) {
            $query->where('id', $filtros['id']);
        }

        // Filtro de búsqueda general
        if (! empty($filtros['q'])) {
            $searchTerm = $filtros['q'];
            $query->where(function ($q) use ($searchTerm) {
                $q->where('numero', 'ilike', "%{$searchTerm}%")
                    ->orWhere('numero_factura', 'ilike', "%{$searchTerm}%")
                    ->orWhereRaw(SearchHelper::contiene('observaciones'), ["%{$searchTerm}%"])
                    ->orWhereHas('proveedor', function ($qq) use ($searchTerm) {
                        $qq->whereRaw(SearchHelper::contiene('nombre'), ["%{$searchTerm}%"]);
                    });
            });
        }

        // Filtros específicos
        if (! empty($filtros['proveedor_id'])) {
            $query->where('proveedor_id', $filtros['proveedor_id']);
        }

        if (! empty($filtros['estado_documento_id'])) {
            $query->where('estado_documento_id', $filtros['estado_documento_id']);
        }

        if (! empty($filtros['moneda_id'])) {
            $query->where('moneda_id', $filtros['moneda_id']);
        }

        if (! empty($filtros['tipo_pago_id'])) {
            $query->where('tipo_pago_id', $filtros['tipo_pago_id']);
        }

        // Filtros de fecha
        if (! empty($filtros['fecha_desde'])) {
            $query->whereDate('fecha', '>=', $filtros['fecha_desde']);
        }

        if (! empty($filtros['fecha_hasta'])) {
            $query->whereDate('fecha', '<=', $filtros['fecha_hasta']);
        }

        // Creador de la compra
        if (! empty($filtros['usuario_id'])) {
            $query->where('usuario_id', $filtros['usuario_id']);
        }

        // Rango de monto (total)
        if (isset($filtros['monto_min']) && $filtros['monto_min'] !== '') {
            $query->where('total', '>=', $filtros['monto_min']);
        }

        if (isset($filtros['monto_max']) && $filtros['monto_max'] !== '') {
            $query->where('total', '<=', $filtros['monto_max']);
        }

        // Con / sin número de factura registrado
        if (($filtros['con_factura'] ?? '') === 'si') {
            $query->whereNotNull('numero_factura')->where('numero_factura', '!=', '');
        } elseif (($filtros['con_factura'] ?? '') === 'no') {
            $query->where(fn ($q) => $q->whereNull('numero_factura')->orWhere('numero_factura', ''));
        }
    }

    /**
     * Calcular estadísticas para el dashboard de compras
     */
    private function calcularEstadisticas(array $filtros): array
    {
        $baseQuery = Compra::query();

        // Mismos filtros que el listado, para que las estadísticas coincidan con lo que se ve
        $this->aplicarFiltrosCompras($baseQuery, $filtros);

        // Las anuladas se cuentan aparte: no suman al monto, al promedio ni a la comparación mensual
        $idsAnulados = EstadoDocumento::whereIn('codigo', ['ANULADO', 'CANCELADO'])->pluck('id');
        $sinAnuladas = fn($q) => $q->where(fn($w) => $w->whereNull('estado_documento_id')->orWhereNotIn('estado_documento_id', $idsAnulados));
        $soloAnuladas = fn($q) => $q->whereIn('estado_documento_id', $idsAnulados);

        // Estadísticas generales
        $totalCompras   = (clone $baseQuery)->count();
        $vigentes       = $sinAnuladas(clone $baseQuery);
        $cantidadVigentes = (clone $vigentes)->count();
        $montoTotal     = (float) (clone $vigentes)->sum('total');
        $promedioCompra = $cantidadVigentes > 0 ? $montoTotal / $cantidadVigentes : 0;
        $anuladas       = $soloAnuladas(clone $baseQuery);
        $cantidadAnuladas = (clone $anuladas)->count();
        $montoAnuladas  = (float) (clone $anuladas)->sum('total');

        // Compras por estado: agrupado en la base de datos, sin JOIN (los filtros usan columnas sin prefijo)
        $porEstado = (clone $baseQuery)
            ->selectRaw('estado_documento_id, count(*) as cantidad, coalesce(sum(total), 0) as monto_total')
            ->groupBy('estado_documento_id')
            ->get();
        $estados = EstadoDocumento::whereIn('id', $porEstado->pluck('estado_documento_id')->filter())->get(['id', 'codigo', 'nombre'])->keyBy('id');
        $comprasPorEstado = $porEstado
            ->map(fn($e) => [
                'nombre'      => $estados[$e->estado_documento_id]->nombre ?? 'Sin estado',
                'codigo'      => $estados[$e->estado_documento_id]->codigo ?? null,
                'cantidad'    => (int) $e->cantidad,
                'monto_total' => (float) $e->monto_total,
            ])
            ->sortByDesc('cantidad')
            ->values();

        // Mes actual frente al mes anterior (sin anuladas)
        $inicioMes = now()->startOfMonth();
        $finMes    = now()->endOfMonth();
        $inicioMesAnterior = now()->subMonth()->startOfMonth();
        $finMesAnterior    = now()->subMonth()->endOfMonth();

        $delMes = fn($desde, $hasta) => $sinAnuladas(Compra::query())->whereBetween('fecha', [$desde, $hasta]);

        $comprasMesActual   = $delMes($inicioMes, $finMes)->count();
        $montoMesActual     = (float) $delMes($inicioMes, $finMes)->sum('total');
        $comprasMesAnterior = $delMes($inicioMesAnterior, $finMesAnterior)->count();
        $montoMesAnterior   = (float) $delMes($inicioMesAnterior, $finMesAnterior)->sum('total');

        // Calcular variaciones porcentuales
        $variacionCompras = $comprasMesAnterior > 0
            ? (($comprasMesActual - $comprasMesAnterior) / $comprasMesAnterior) * 100
            : 0;

        $variacionMonto = $montoMesAnterior > 0
            ? (($montoMesActual - $montoMesAnterior) / $montoMesAnterior) * 100
            : 0;

        return [
            'total_compras'      => $totalCompras,
            'monto_total'        => $montoTotal,
            'promedio_compra'    => $promedioCompra,
            'compras_por_estado' => $comprasPorEstado,
            'anuladas'           => $cantidadAnuladas,
            'monto_anuladas'     => $montoAnuladas,
            'mes_actual'         => [
                'compras'           => $comprasMesActual,
                'monto'             => $montoMesActual,
                'variacion_compras' => round($variacionCompras, 2),
                'variacion_monto'   => round($variacionMonto, 2),
            ],
        ];
    }

    /**
     * Generar número de compra único con protección contra race conditions
     *
     * Formato: COMP20241018-001, COMP20241018-002, etc.
     *
     * Usa bloqueo pesimista (FOR UPDATE) para evitar duplicados cuando
     * múltiples usuarios crean compras simultáneamente.
     */
    private function generarNumeroCompra(): string
    {
        $fecha       = date('Ymd'); // Formato: 20240915
        $maxIntentos = 5;           // Máximo de intentos en caso de deadlock
        $intento     = 0;

        while ($intento < $maxIntentos) {
            try {
                // Usar bloqueo pesimista (FOR UPDATE) para evitar race conditions
                $ultimaCompra = Compra::where('numero', 'like', "COMP{$fecha}%")
                    ->orderBy('numero', 'desc')
                    ->lockForUpdate() // 🔒 BLOQUEO PESIMISTA
                    ->first();

                $secuencial = 1;
                if ($ultimaCompra) {
                    // Extraer el número secuencial del último número de compra
                    $ultimoNumero = $ultimaCompra->numero;
                    // Buscar el último número después del guion
                    if (preg_match('/(\d+)$/', $ultimoNumero, $matches)) {
                        $secuencial = intval($matches[1]) + 1;
                    }
                }

                // Formato inteligente:
                // - Si secuencial < 1000: COMP20240915-0001 (4 dígitos con padding)
                // - Si secuencial >= 1000: COMP20240915-1000 (sin padding)
                if ($secuencial < 1000) {
                    $secuencialFormato = str_pad($secuencial, 4, '0', STR_PAD_LEFT);
                } else {
                    $secuencialFormato = (string) $secuencial;
                }
                $numero = "COMP{$fecha}-{$secuencialFormato}";

                // Verificar que no exista (por si acaso)
                $existe = Compra::where('numero', $numero)->exists();
                if ($existe) {
                    // Si existe, incrementar y reintentar
                    $secuencial++;
                    continue;
                }

                return $numero;

            } catch (\Illuminate\Database\QueryException $e) {
                // Si hay deadlock, esperar un poco y reintentar
                if ($e->getCode() == '40001' || stripos($e->getMessage(), 'deadlock') !== false) {
                    $intento++;
                    usleep(100000 * $intento); // Esperar 100ms, 200ms, 300ms, etc.
                    continue;
                }

                // Si es otro error, lanzarlo
                throw $e;
            }
        }

        // Si después de todos los intentos no se generó, usar timestamp como fallback
        return sprintf('COMP%s-%s', $fecha, substr(microtime(true) * 10000, -6));
    }

    /**
     * Crear cuenta por pagar para compra a crédito
     *
     * Registra una CuentaPorPagar cuando la compra es a crédito,
     * calculando fecha de vencimiento (7 días desde la compra)
     *
     * @param Compra $compra
     * @param float $monto Monto total de la compra
     */
    private function crearCuentaPorPagar(Compra $compra, float $monto): void
    {
        try {
            $fechaVencimiento = $compra->fecha->addDays(7);

            $cuentaPorPagar = CuentaPorPagar::create([
                'compra_id'           => $compra->id,
                'monto_original'      => $monto,
                'saldo_pendiente'     => $monto,
                'fecha_vencimiento'   => $fechaVencimiento,
                'dias_vencido'        => 0,
                'estado'              => 'PENDIENTE',
                'observaciones'       => "Compra #{$compra->numero} - Proveedor: {$compra->proveedor?->nombre}",
            ]);

            Log::info('CuentaPorPagar creada para compra a crédito', [
                'compra_id'              => $compra->id,
                'compra_numero'          => $compra->numero,
                'cuenta_por_pagar_id'    => $cuentaPorPagar->id,
                'monto'                  => $monto,
                'fecha_vencimiento'      => $fechaVencimiento,
            ]);
        } catch (\Exception $e) {
            Log::error('Error al crear CuentaPorPagar para compra', [
                'compra_id'   => $compra->id,
                'compra_numero' => $compra->numero,
                'error'       => $e->getMessage(),
            ]);

            throw new \Exception('Error al registrar cuenta por pagar: ' . $e->getMessage());
        }
    }

    /**
     * Registrar movimiento de caja para compra
     *
     * ✅ MEJORADO: Registra movimiento de caja solo si la compra es CONTADO
     * Si es CRÉDITO, el movimiento se registrará al pagar
     *
     * @param Compra $compra
     * @param int $cajaId ID de caja del middleware
     * @param float $total Monto total del request (para usar valores NUEVOS, no los guardados en BD)
     */
    private function registrarMovimientoCaja(Compra $compra, ?int $cajaId = null, ?float $total = null): void
    {
        try {
            // Solo registrar movimiento para compras con pago inmediato (no CRÉDITO)
            $tipoPago = $compra->tipoPago;
            if (! $tipoPago || strtoupper($tipoPago->codigo) === 'CRÉDITO') {
                // Es a CRÉDITO - no crear movimiento ahora
                Log::info("Compra {$compra->numero} a crédito - movimiento de caja se registrará al pagar");
                return;
            }

            if (! $cajaId) {
                Log::warning("No se especificó cajaId para registrar movimiento de compra {$compra->numero}");
                return;
            }

            // Obtener tipo de operación para compra
            $tipoOperacion = \App\Models\TipoOperacionCaja::where('codigo', 'COMPRA')->first();

            if (! $tipoOperacion) {
                Log::warning('No existe tipo de operación COMPRA para movimiento de caja');
                return;
            }

            // ✅ Usar el total del request si viene, si no usar el de la compra
            $montoRegistro = $total ?? $compra->total;

            // Crear movimiento de caja (EGRESO para compra)
            \App\Models\MovimientoCaja::create([
                'caja_id'           => $cajaId,
                'tipo_operacion_id' => $tipoOperacion->id,
                'numero_documento'  => $compra->numero,
                'observaciones'     => "Compra #{$compra->numero} - Proveedor: {$compra->proveedor?->nombre}",
                'monto' => -$montoRegistro, // ✅ NUEVO: Usa el monto del request (valores NUEVOS)
                'fecha' => $compra->fecha,
                'user_id' => Auth::id(),
            ]);

            Log::info("Movimiento de caja generado para compra {$compra->numero}", [
                'monto'           => $montoRegistro,
                'total_request'   => $total,
                'total_compra_db' => $compra->total,
            ]);
        } catch (\Exception $e) {
            Log::error("Error registrando movimiento de caja para compra {$compra->numero}: " . $e->getMessage());
        }
    }

    /**
     * Imprimir compra en PDF
     * GET /compras/{compra}/imprimir?formato=A4&accion=stream
     */
    public function imprimirCompra(Compra $compra, Request $request)
    {
        // Validar permiso
        $this->authorize('view', $compra);

        $formato = $request->input('formato', 'A4');      // A4, TICKET_80, TICKET_58
        $accion  = $request->input('accion', 'download'); // download | stream

        Log::info("Generando PDF de compra", [
            'compra_id' => $compra->id,
            'formato'   => $formato,
            'accion'    => $accion,
        ]);

        try {
            $pdf = $this->impresionService->imprimirCompra($compra, $formato);

            $nombreArchivo = "compra_{$compra->numero}_{$formato}.pdf";

            return $accion === 'stream'
                ? $pdf->stream($nombreArchivo)
                : $pdf->download($nombreArchivo);
        } catch (\Exception $e) {
            Log::error("Error generando PDF de compra", [
                'compra_id' => $compra->id,
                'error'     => $e->getMessage(),
            ]);

            return back()->with('error', 'Error al generar PDF: ' . $e->getMessage());
        }
    }

    /**
     * Preview de compra en HTML
     * GET /compras/{compra}/preview?formato=A4
     */
    public function previewCompra(Compra $compra, Request $request)
    {
        // Validar permiso
        $this->authorize('view', $compra);

        $formato = $request->input('formato', 'A4');

        try {
            // Intentar obtener plantilla del sistema
            $plantilla = \App\Models\PlantillaImpresion::obtenerDefault('compra', $formato);

            $empresa = \App\Models\Empresa::principal();

            // Convertir logos a base64 para embebimiento en PDF
            $logoPrincipalBase64 = $this->logoToBase64($empresa->logo_principal);
            $logoFooterBase64    = $this->logoToBase64($empresa->logo_footer);

            // Cargar relaciones necesarias
            $compra->load([
                'proveedor',
                'detalles.producto',
                'usuario',
                'tipoPago',
                'moneda',
                'estadoDocumento',
                'almacen',
            ]);

            if ($plantilla) {
                // Usar plantilla del sistema si existe
                return view($plantilla->vista_blade, [
                    'documento'             => $compra,
                    'empresa'               => $empresa,
                    'plantilla'             => $plantilla,
                    'fecha_impresion'       => now(),
                    'usuario'               => auth()->user(),
                    'opciones'              => [],
                    'logo_principal_base64' => $logoPrincipalBase64,
                    'logo_footer_base64'    => $logoFooterBase64,
                ]);
            } else {
                // Fallback a vistas hardcodeadas si no existe plantilla
                $template = match ($formato) {
                    'A4'        => 'impresion.compras.hoja-completa',
                    'TICKET_80' => 'impresion.compras.ticket-80',
                    'TICKET_58' => 'impresion.compras.ticket-58',
                    default     => 'impresion.compras.hoja-completa',
                };

                return view($template, [
                    'compra'                => $compra,
                    'documento'             => $compra,
                    'empresa'               => $empresa,
                    'usuario'               => auth()->user()->name ?? 'Sistema',
                    'fecha_impresion'       => now(),
                    'logo_principal_base64' => $logoPrincipalBase64,
                    'logo_footer_base64'    => $logoFooterBase64,
                ]);
            }
        } catch (\Exception $e) {
            abort(500, 'Error al generar preview: ' . $e->getMessage());
        }

        Log::info("Preview de compra", [
            'compra_id' => $compra->id,
            'formato'   => $formato,
        ]);

        // Retornar vista directamente
        return view($template, $datos);
    }

    /**
     * Aplicar configuración de márgenes y tamaño de papel según formato
     */
    private function aplicarConfiguracionFormato($pdf, $formato): void
    {
        $configuracion = match ($formato) {
            'A4'        => [
                'paper'       => 'A4',
                'orientation' => 'portrait',
                'margins'     => ['left' => 10, 'right' => 10, 'top' => 10, 'bottom' => 10],
            ],
            'TICKET_80' => [
                'paper'       => [0, 0, 226.77, 841.89], // 80mm ancho
                'orientation' => 'portrait',
                'margins'     => ['left' => 5, 'right' => 5, 'top' => 5, 'bottom' => 5],
            ],
            'TICKET_58' => [
                'paper'       => [0, 0, 164.41, 841.89], // 58mm ancho
                'orientation' => 'portrait',
                'margins'     => ['left' => 3, 'right' => 3, 'top' => 3, 'bottom' => 3],
            ],
        };

        $pdf->setPaper($configuracion['paper'], $configuracion['orientation']);
        $pdf->setOption('margin_left', $configuracion['margins']['left']);
        $pdf->setOption('margin_right', $configuracion['margins']['right']);
        $pdf->setOption('margin_top', $configuracion['margins']['top']);
        $pdf->setOption('margin_bottom', $configuracion['margins']['bottom']);
    }

    /**
     * Exportar compra a Excel con formato profesional
     * GET /compras/{compra}/exportar-excel
     */
    public function exportarExcel(Compra $compra)
    {
        Log::info('📊 [CompraController::exportarExcel] Exportando compra a Excel', [
            'compra_id' => $compra->id,
            'user_id'   => auth()->id(),
        ]);

        $this->authorize('view', $compra);

        try {
            return $this->excelExportService->exportarCompra($compra);
        } catch (\Exception $e) {
            Log::error('❌ [CompraController::exportarExcel] Error', [
                'error'     => $e->getMessage(),
                'compra_id' => $compra->id,
            ]);
            return back()->with('error', 'Error al generar Excel: ' . $e->getMessage());
        }
    }

    /**
     * Exportar compra a PDF con formato seleccionado
     * GET /compras/{compra}/exportar-pdf?formato=A4
     */
    public function exportarPdf(Compra $compra, Request $request)
    {
        Log::info('📄 [CompraController::exportarPdf] Exportando compra a PDF', [
            'compra_id' => $compra->id,
            'user_id'   => auth()->id(),
        ]);

        $this->authorize('view', $compra);

        $formato = $request->input('formato', 'A4');

        try {
            return $this->imprimirCompra($compra, new Request([
                'formato' => $formato,
                'accion'  => 'download',
            ]));
        } catch (\Exception $e) {
            Log::error('❌ [CompraController::exportarPdf] Error', [
                'error'     => $e->getMessage(),
                'compra_id' => $compra->id,
            ]);
            return back()->with('error', 'Error al generar PDF: ' . $e->getMessage());
        }
    }

    /**
     * Convertir URL de logo a data URI base64
     *
     * @param string|null $logoUrl URL de la imagen
     * @return string|null Data URI para uso en HTML/CSS
     */
    private function logoToBase64(?string $logoUrl): ?string
    {
        if (! $logoUrl) {
            return null;
        }

        try {
            // Si ya es un data URI, devolverlo tal cual
            if (str_starts_with($logoUrl, 'data:')) {
                return $logoUrl;
            }

            // Resolver la ruta absoluta
            $logoPath = public_path($logoUrl);

            if (! file_exists($logoPath)) {
                \Log::warning('Logo no encontrado: ' . $logoPath);
                return null;
            }

            $imageData = file_get_contents($logoPath);
            $base64    = base64_encode($imageData);

            // Detectar el tipo MIME desde la extensión del archivo
            $extension = strtolower(pathinfo($logoPath, PATHINFO_EXTENSION));
            $mimeTypes = [
                'png'  => 'image/png',
                'jpg'  => 'image/jpeg',
                'jpeg' => 'image/jpeg',
                'gif'  => 'image/gif',
                'webp' => 'image/webp',
                'svg'  => 'image/svg+xml',
            ];
            $mimeType = $mimeTypes[$extension] ?? 'image/png';

            return "data:{$mimeType};base64,{$base64}";
        } catch (\Exception $e) {
            \Log::warning('Error al convertir logo a base64', [
                'error'    => $e->getMessage(),
                'logo_url' => $logoUrl,
            ]);
            return null;
        }
    }

    /**
     * Obtener todas las compras para impresión (sin paginación, respetando filtros)
     */
    public function comprasParaImpresion(Request $request)
    {
        $filtros = $request->validate([
            'q'                   => ['nullable', 'string', 'max:255'],
            'id'                  => ['nullable', 'integer'],
            'proveedor_id'        => ['nullable', 'exists:proveedores,id'],
            'estado_documento_id' => ['nullable', 'exists:estados_documento,id'],
            'moneda_id'           => ['nullable', 'exists:monedas,id'],
            'tipo_pago_id'        => ['nullable', 'exists:tipos_pago,id'],
            'fecha_desde'         => ['nullable', 'date'],
            'fecha_hasta'         => ['nullable', 'date'],
        ]);

        \Log::info('📦 [comprasParaImpresion] Parámetros recibidos:', $filtros);

        $query = Compra::with([
            'proveedor',
            'usuario',
            'estadoDocumento',
            'moneda',
            'tipoPago',
            'detalles.producto:id,nombre,sku',
            'detalles.producto.codigoPrincipal:id,codigo'
        ]);

        // Filtro por ID
        if (!empty($filtros['id'])) {
            $query->where('id', (int)$filtros['id']);
        }

        // Búsqueda general
        if (!empty($filtros['q'])) {
            $searchTerm = $filtros['q'];
            $query->where(function ($q) use ($searchTerm) {
                $q->where('numero', 'ilike', "%{$searchTerm}%")
                    ->orWhere('numero_factura', 'ilike', "%{$searchTerm}%")
                    ->orWhereHas('proveedor', function ($qq) use ($searchTerm) {
                        $qq->whereRaw(SearchHelper::contiene('nombre'), ["%{$searchTerm}%"]);
                    });
            });
        }

        // Filtros específicos
        if (!empty($filtros['proveedor_id'])) {
            $query->where('proveedor_id', (int)$filtros['proveedor_id']);
        }

        if (!empty($filtros['estado_documento_id'])) {
            $query->where('estado_documento_id', (int)$filtros['estado_documento_id']);
        }

        if (!empty($filtros['moneda_id'])) {
            $query->where('moneda_id', (int)$filtros['moneda_id']);
        }

        if (!empty($filtros['tipo_pago_id'])) {
            $query->where('tipo_pago_id', (int)$filtros['tipo_pago_id']);
        }

        // Filtros de fecha
        if (!empty($filtros['fecha_desde'])) {
            $query->whereDate('fecha', '>=', $filtros['fecha_desde']);
        }

        if (!empty($filtros['fecha_hasta'])) {
            $query->whereDate('fecha', '<=', $filtros['fecha_hasta']);
        }

        // Ordenar por fecha descendente
        $compras = $query->orderBy('fecha', 'desc')->get();

        \Log::info('📦 [comprasParaImpresion] Resultados obtenidos:', ['cantidad' => $compras->count()]);

        return response()->json([
            'data' => $compras,
        ]);
    }

    /**
     * Buscar compras para AsyncSearchSelect
     * Prioriza búsqueda por ID para mejor rendimiento
     */
    /**
     * GET /api/compras/index-json
     * API endpoint que retorna compras en JSON con búsqueda y paginación
     * Usado por prestamos/compras/crear para buscar compras generales
     */
    public function indexApi(Request $request): JsonResponse
    {
        try {
            $query = Compra::with(['proveedor:id,nombre,razon_social'])
                ->orderBy('created_at', 'desc');

            // Filtro de búsqueda general (q)
            if ($request->filled('q')) {
                $searchTerm = $request->string('q');
                $query->where(function ($q) use ($searchTerm) {
                    $q->where('numero', 'ilike', "%{$searchTerm}%")
                        ->orWhere('numero_factura', 'ilike', "%{$searchTerm}%")
                        ->orWhereHas('proveedor', function ($qq) use ($searchTerm) {
                            $qq->whereRaw(SearchHelper::contiene('nombre'), ["%{$searchTerm}%"]);
                        });
                });
            }

            // Filtro por ID de compra
            if ($request->filled('id')) {
                $query->where('id', $request->integer('id'));
            }

            // Paginación
            $perPage = $request->integer('per_page', 20);
            $compras = $query->paginate($perPage);

            return response()->json([
                'success' => true,
                'data' => $compras->items(),
                'pagination' => [
                    'current_page' => $compras->currentPage(),
                    'per_page' => $compras->perPage(),
                    'total' => $compras->total(),
                    'last_page' => $compras->lastPage(),
                ],
            ]);
        } catch (\Exception $e) {
            Log::error('❌ Error en indexApi', ['error' => $e->getMessage()]);
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 500);
        }
    }

    public function search(Request $request): JsonResponse
    {
        try {
            $query = $request->string('q', '');

            // Si no hay búsqueda, devolver compras recientes
            if (!$query) {
                $resultado = Compra::select('id', 'numero', 'proveedor_id', 'total')
                    ->with(['proveedor:id,nombre,razon_social'])
                    ->orderByDesc('id')
                    ->limit(20)
                    ->get()
                    ->map(fn($compra) => [
                        'id' => $compra->id,
                        'numero' => $compra->numero,
                        'proveedor_id' => $compra->proveedor_id,
                        'nombre' => "Folio #{$compra->id} - Compra #{$compra->numero}",
                        'descripcion' => $compra->proveedor?->nombre ?? 'Sin proveedor',
                    ]);

                return response()->json($resultado);
            }

            // Verificar si la búsqueda es un número (ID)
            if (is_numeric($query)) {
                // 🎯 PRIORIDAD 1: Búsqueda exacta por ID (más rápido)
                $porId = Compra::select('id', 'numero', 'proveedor_id', 'total')
                    ->with(['proveedor:id,nombre,razon_social'])
                    ->where('id', $query)
                    ->limit(1)
                    ->get();

                if ($porId->count() > 0) {
                    $resultado = $porId->map(fn($compra) => [
                        'id' => $compra->id,
                        'numero' => $compra->numero,
                        'proveedor_id' => $compra->proveedor_id,
                        'nombre' => "Folio #{$compra->id} - Compra #{$compra->numero}",
                        'descripcion' => $compra->proveedor?->nombre ?? 'Sin proveedor',
                    ]);

                    return response()->json($resultado);
                }
            }

            // 🎯 PRIORIDAD 2: Búsqueda por número con LIKE
            $compras = Compra::select('id', 'numero', 'proveedor_id', 'total')
                ->with(['proveedor:id,nombre,razon_social'])
                ->where(function ($q) use ($query) {
                    $q->where('numero', 'ilike', "%{$query}%");
                })
                ->orderByDesc('id')
                ->limit(20)
                ->get()
                ->map(fn($compra) => [
                    'id' => $compra->id,
                    'numero' => $compra->numero,
                    'proveedor_id' => $compra->proveedor_id,
                    'nombre' => "Folio #{$compra->id} - Compra #{$compra->numero}",
                    'descripcion' => $compra->proveedor?->nombre ?? 'Sin proveedor',
                ]);

            return response()->json($compras);
        } catch (\Exception $e) {
            Log::error('❌ Error buscando compras', ['error' => $e->getMessage()]);
            return response()->json([], 200);
        }
    }

    /**
     * GET /api/compras/con-prestables/search
     * Buscar compras que tengan al menos un producto con prestables
     *
     * Devuelve los modelos tal cual del ORM sin transformaciones
     *
     * Parámetros:
     * - q: término de búsqueda (número, ID, proveedor, NIT)
     */
    public function searchWithPrestables(Request $request): JsonResponse
    {
        try {
            $query = $request->string('q', '');

            // Si no hay búsqueda, devolver compras recientes con prestables
            if (!$query) {
                $compras = Compra::whereHas('detalles', function ($q) {
                    $q->whereHas('producto.prestables');
                })
                ->with([
                    'proveedor',
                    'usuario',
                    'estadoDocumento',
                    'moneda',
                    'tipoPago',
                    'detalles.producto.prestables.precios' // ✅ Cargar precios del prestable
                ])
                ->orderByDesc('id')
                ->limit(20)
                ->get();

                return response()->json(['data' => $compras]);
            }

            // Verificar si la búsqueda es un número (ID)
            if (is_numeric($query)) {
                // 🎯 Búsqueda exacta por ID - Devolver compra completa con todas las relaciones
                $compra = Compra::with([
                    'proveedor',
                    'usuario',
                    'estadoDocumento',
                    'moneda',
                    'tipoPago',
                    'almacen',
                    'detalles.producto.prestables.precios', // ✅ Cargar precios del prestable
                    'detalles.producto.codigosBarra'
                ])
                ->whereHas('detalles', function ($q) {
                    $q->whereHas('producto.prestables');
                })
                ->where('id', $query)
                ->first();

                if ($compra) {
                    // ✅ Devolver objeto directo (no array) cuando es búsqueda por ID
                    return response()->json(['data' => $compra]);
                }

                // Si no existe, devolver array vacío para consistencia
                return response()->json(['data' => []]);
            }

            // Búsqueda por número, nombre de proveedor o NIT
            $compras = Compra::whereHas('detalles', function ($q) {
                $q->whereHas('producto.prestables');
            })
            ->with([
                'proveedor',
                'usuario',
                'estadoDocumento',
                'moneda',
                'tipoPago',
                'detalles.producto.prestables.precios' // ✅ Cargar precios del prestable
            ])
            ->where(function ($q) use ($query) {
                $q->where('numero', 'ilike', "%{$query}%")
                  ->orWhereHas('proveedor', function ($qq) use ($query) {
                      $qq->whereRaw(SearchHelper::contiene('nombre'), ["%{$query}%"])
                         ->orWhereRaw(SearchHelper::contiene('razon_social'), ["%{$query}%"])
                         ->orWhereRaw(SearchHelper::contiene('nit'), ["%{$query}%"]);
                  });
            })
            ->orderByDesc('id')
            ->limit(20)
            ->get();

            return response()->json(['data' => $compras]);
        } catch (\Exception $e) {
            \Log::error('❌ Error buscando compras con prestables', ['error' => $e->getMessage()]);
            return response()->json(['data' => []], 200);
        }
    }

    /**
     * ✅ NUEVO 2026-05-18: Mostrar formulario para asignar lotes y fechas de vencimiento
     * GET /compras/{compra}/asignar-lotes
     */
    public function editarAsignarLotes(Compra $compra)
    {
        // Verificar permisos
        $this->authorize('update', $compra);

        // Verificar que la compra esté en estado APROBADO
        $estadoAprobado = \App\Models\EstadoDocumento::where('codigo', 'APROBADO')->first();
        if ($compra->estado_documento_id !== $estadoAprobado?->id) {
            return back()->withErrors([
                'error' => 'Solo se pueden asignar lotes a compras en estado APROBADO'
            ]);
        }

        // Cargar detalles con información de stock y producto
        $compra->load([
            'detalles' => function ($query) {
                $query->with(['producto']);
            },
            'estadoDocumento',
            'proveedor',
            'almacen',
            'moneda',
        ]);

        // Mapear detalles con información del stock existente
        $detallesConStock = $compra->detalles->map(function ($detalle) use ($compra) {
            // Lotes ACTIVOS del producto en el almacén: StockProducto usa SoftDeletes, así que los
            // dados de baja (deleted_at != null) quedan fuera de la lista, de los totales y de los movimientos
            $stockProductos = \App\Models\StockProducto::where('producto_id', $detalle->producto_id)
                ->where('almacen_id', $compra->almacen_id)
                ->orderByDesc('id')
                ->get();

            // ✅ NUEVO 2026-05-18: Calcular información de stock actual agregando desde stock_productos
            $stockTotal = $stockProductos->sum('cantidad');
            $stockDisponible = $stockProductos->sum('cantidad_disponible');
            $stockReservado = $stockProductos->sum('cantidad_reservada');

            // Proformas con reserva ACTIVA en cada lote: al cambiar lote/fecha de ese registro,
            // la reserva sigue apuntando a él y toma los nuevos valores
            $reservasPorStock = DB::table('reservas_proforma as r')
                ->join('proformas as p', 'p.id', '=', 'r.proforma_id')
                ->whereIn('r.stock_producto_id', $stockProductos->pluck('id'))
                ->where('r.estado', \App\Models\ReservaProforma::ACTIVA)
                ->whereNull('r.deleted_at')
                ->groupBy('r.stock_producto_id', 'p.id', 'p.numero')
                ->select('r.stock_producto_id', 'p.id', 'p.numero', DB::raw('SUM(r.cantidad_reservada) as cantidad'))
                ->get()
                ->groupBy('stock_producto_id');

            // ✅ NUEVO 2026-05-19: Cargar movimientos desde la fecha de la compra
            $movimientos = MovimientoInventario::with('stockProducto')
                ->whereHas('stockProducto', function ($q) use ($detalle, $compra) {
                    $q->where('producto_id', $detalle->producto_id)
                      ->where('almacen_id', $compra->almacen_id);
                })
                ->where('fecha', '>=', $compra->fecha)
                ->orderBy('fecha', 'asc')
                ->get()
                ->map(fn($mov) => [
                    'id' => $mov->id,
                    'fecha' => $mov->fecha,
                    'tipo' => $mov->tipo,
                    'cantidad' => (float)$mov->cantidad,
                    'cantidad_anterior' => (float)($mov->cantidad_anterior ?? 0),
                    'cantidad_posterior' => (float)($mov->cantidad_posterior ?? 0),
                    'lote' => $mov->stockProducto?->lote ?? 'N/A',
                    'descripcion' => $mov->observacion ?? 'N/A',
                    'referencia' => $mov->numero_documento ?? 'N/A',
                ])->toArray();

            return [
                'id' => $detalle->id,
                'producto_id' => $detalle->producto_id,
                'producto_nombre' => $detalle->producto?->nombre ?? 'Desconocido',
                'producto_sku' => $detalle->producto?->sku ?? 'N/A',
                'cantidad_original' => (float)$detalle->cantidad,
                'cantidad_actual' => (float)$detalle->cantidad,
                'lote_actual' => $detalle->lote,
                'fecha_vencimiento_actual' => $detalle->fecha_vencimiento,
                'precio_unitario' => (float)$detalle->precio_unitario,
                'subtotal' => (float)$detalle->subtotal,
                // ✅ NUEVO 2026-05-18: Información de stock actual del producto (agregado desde stock_productos)
                'stock_total' => (float)$stockTotal,
                'stock_disponible' => (float)$stockDisponible,
                'stock_reservado' => (float)$stockReservado,
                'stock_registrados' => $stockProductos->map(fn($sp) => [
                    'id' => $sp->id,
                    'cantidad' => (float)$sp->cantidad,
                    'cantidad_disponible' => (float)$sp->cantidad_disponible,
                    'cantidad_reservada' => (float)$sp->cantidad_reservada,
                    'lote' => $sp->lote,
                    'fecha_vencimiento' => $sp->fecha_vencimiento,
                    'proformas_reservadas' => ($reservasPorStock[$sp->id] ?? collect())->map(fn($r) => [
                        'id' => (int) $r->id,
                        'numero' => $r->numero,
                        'cantidad' => (float) $r->cantidad,
                    ])->values()->toArray(),
                ])->toArray(),
                // ✅ NUEVO 2026-05-19: Movimientos de inventario desde la fecha de compra
                'movimientos' => $movimientos,
            ];
        })->toArray();

        Log::info('CompraController::asignarLotesForm - Mostrando formulario', [
            'compra_id' => $compra->id,
            'compra_numero' => $compra->numero,
            'detalles_count' => count($detallesConStock),
        ]);

        return Inertia::render('compras/asignar-lotes', [
            'compra' => [
                'id' => $compra->id,
                'numero' => $compra->numero,
                'fecha' => $compra->fecha,
                'proveedor_nombre' => $compra->proveedor?->nombre,
                'almacen_nombre' => $compra->almacen?->nombre,
                'almacen_id' => $compra->almacen_id,
                'estado_nombre' => $compra->estadoDocumento?->nombre,
            ],
            'moneda' => [
                'id' => $compra->moneda?->id,
                'nombre' => $compra->moneda?->nombre,
                'simbolo' => $compra->moneda?->simbolo ?? 'Bs',
            ],
            'detalles' => $detallesConStock,
        ]);
    }

    /**
     * Validaciones de la asignación de lotes que dependen de los datos (solo lotes activos).
     * - Cada detalle pertenece a la compra
     * - Cada lote usado es del mismo producto y del almacén de la compra, y no está dado de baja
     * - Los lotes nuevos o renombrados no chocan con otro lote del producto: el índice único
     *   (producto, almacén, sector, lote) incluye los lotes dados de baja
     *
     * @return string[] Mensajes para el usuario (vacío si todo está bien)
     */
    /**
     * "Sin lote: solo hay 18 disponibles para transferir (3 están reservadas en proformas)."
     */
    private function mensajeSoloDisponible(DetalleCompra $detalle, StockProducto $stock): string
    {
        $fmt = fn($n) => rtrim(rtrim(number_format((float) $n, 4, ',', '.'), '0'), ',');
        $producto = $detalle->producto?->nombre ?? "Producto #{$detalle->producto_id}";
        $lote = $stock->lote ?: 'Sin lote';
        $reservada = (float) $stock->cantidad_reservada;
        $reservadas = match (true) {
            $reservada <= 0 => '',
            $reservada == 1 => ' (1 está reservada en proformas)',
            default         => " ({$fmt($reservada)} están reservadas en proformas)",
        };

        return "{$producto} – {$lote}: solo hay {$fmt($stock->cantidad_disponible)} disponibles para transferir{$reservadas}.";
    }

    private function erroresAsignacionLotes(Compra $compra, array $detalles): array
    {
        $errores = [];

        foreach ($detalles as $detalleData) {
            $detalle = DetalleCompra::with('producto:id,nombre')->find($detalleData['detalle_id']);
            if (!$detalle || (int) $detalle->compra_id !== (int) $compra->id) {
                $errores[] = "El detalle #{$detalleData['detalle_id']} no pertenece a la compra {$compra->numero}.";
                continue;
            }
            $producto = $detalle->producto?->nombre ?? "Producto #{$detalle->producto_id}";

            // Lotes activos del producto en el almacén de la compra (SoftDeletes excluye los dados de baja)
            $activos = StockProducto::where('producto_id', $detalle->producto_id)
                ->where('almacen_id', $compra->almacen_id)
                ->get(['id', 'lote'])
                ->keyBy('id');

            $idsUsados = array_merge(
                array_column($detalleData['stock_anterior_actualizar'] ?? [], 'stock_id'),
                array_column($detalleData['transferencias'] ?? [], 'origen_stock_id'),
                array_column($detalleData['transferencias'] ?? [], 'destino_stock_id'),
            );
            foreach (array_unique(array_filter($idsUsados)) as $stockId) {
                if (!$activos->has($stockId)) {
                    $errores[] = "{$producto}: el lote #{$stockId} no es un lote activo de este producto en el almacén de la compra.";
                }
            }

            // Lo que sale de cada lote (reducciones + transferencias) no puede superar lo DISPONIBLE:
            // lo reservado se queda en su lote porque las reservas de proformas apuntan a esa fila
            $salidas = [];
            foreach ($detalleData['stock_anterior_actualizar'] ?? [] as $s) {
                if (isset($s['cantidad'])) {
                    $actual = (float) (StockProducto::find($s['stock_id'])?->cantidad ?? 0);
                    $reduccion = $actual - (float) $s['cantidad'];
                    if ($reduccion > 0) {
                        $salidas[$s['stock_id']] = ($salidas[$s['stock_id']] ?? 0) + $reduccion;
                    }
                }
            }
            foreach ($detalleData['transferencias'] ?? [] as $t) {
                if ((float) $t['cantidad'] > 0) {
                    $salidas[$t['origen_stock_id']] = ($salidas[$t['origen_stock_id']] ?? 0) + (float) $t['cantidad'];
                }
            }
            foreach ($salidas as $stockId => $sale) {
                $stock = StockProducto::find($stockId);
                if ($stock && $sale > (float) $stock->cantidad_disponible + 0.0001) {
                    $errores[] = $this->mensajeSoloDisponible($detalle, $stock);
                }
            }

            // Nombres finales de lote: renombrados + nuevos
            $nombres = [];
            foreach ($detalleData['stock_anterior_actualizar'] ?? [] as $s) {
                if (!empty($s['nuevo_lote'])) {
                    $nombres[] = ['lote' => trim($s['nuevo_lote']), 'excluir' => (int) $s['stock_id']];
                }
            }
            foreach ($detalleData['stock_nuevo'] ?? [] as $s) {
                if (!empty($s['lote'])) {
                    $nombres[] = ['lote' => trim($s['lote']), 'excluir' => null];
                }
            }

            $vistos = [];
            foreach ($nombres as ['lote' => $lote, 'excluir' => $excluir]) {
                if (isset($vistos[mb_strtolower($lote)])) {
                    $errores[] = "{$producto}: el lote «{$lote}» está repetido en la asignación.";
                    continue;
                }
                $vistos[mb_strtolower($lote)] = true;

                $existente = StockProducto::withTrashed()
                    ->where('producto_id', $detalle->producto_id)
                    ->where('almacen_id', $compra->almacen_id)
                    ->where('lote', $lote)
                    ->when($excluir, fn($q) => $q->where('id', '!=', $excluir))
                    ->first(['id', 'deleted_at']);

                if ($existente?->trashed()) {
                    $errores[] = "{$producto}: el lote «{$lote}» está dado de baja. Restáuralo desde Lotes y vencimientos o usa otro nombre.";
                } elseif ($existente) {
                    $errores[] = "{$producto}: ya existe el lote «{$lote}». Para mover unidades a ese lote usa una transferencia.";
                }
            }
        }

        return array_values(array_unique($errores));
    }

    /**
     * ✅ NUEVO 2026-05-19: Guardar asignación de lotes y fechas de vencimiento
     * POST /compras/{compra}/asignar-lotes
     *
     * Ahora soporta:
     * - Actualizar stocks anteriores (asignar lote/fecha)
     * - Crear nuevos stocks con cantidad específica
     */
    public function asignarLotes(Request $request, Compra $compra)
    {
        // Verificar permisos
        $this->authorize('update', $compra);

        // Verificar que la compra esté en estado APROBADO
        $estadoAprobado = \App\Models\EstadoDocumento::where('codigo', 'APROBADO')->first();
        if ($compra->estado_documento_id !== $estadoAprobado?->id) {
            return back()->withErrors([
                'error' => 'Solo se pueden asignar lotes a compras en estado APROBADO'
            ]);
        }

        // Solo lotes activos: exists por defecto NO filtra los dados de baja (deleted_at)
        $loteActivo = \Illuminate\Validation\Rule::exists('stock_productos', 'id')->whereNull('deleted_at');
        $mensajeLoteDadoDeBaja = 'Uno de los lotes fue dado de baja o eliminado mientras editabas. Recarga la página para ver los lotes actuales.';

        $validated = $request->validate([
            'detalles' => 'required|array',
            'detalles.*.detalle_id' => 'required|integer|exists:detalle_compras,id',
            'detalles.*.stock_anterior_actualizar' => 'array',
            'detalles.*.stock_anterior_actualizar.*.stock_id' => ['required', 'integer', $loteActivo],
            'detalles.*.stock_anterior_actualizar.*.cantidad' => 'nullable|numeric|min:0',
            'detalles.*.stock_anterior_actualizar.*.nuevo_lote' => 'nullable|string|max:100',
            'detalles.*.stock_anterior_actualizar.*.nueva_fecha_vencimiento' => 'nullable|date',
            'detalles.*.stock_nuevo' => 'array',
            'detalles.*.stock_nuevo.*.cantidad' => 'required|numeric|min:0',
            'detalles.*.stock_nuevo.*.lote' => 'nullable|string|max:100',
            'detalles.*.stock_nuevo.*.fecha_vencimiento' => 'nullable|date',
            'detalles.*.transferencias' => 'array',
            'detalles.*.transferencias.*.origen_stock_id' => ['required', 'integer', $loteActivo],
            'detalles.*.transferencias.*.destino_stock_id' => ['required', 'integer', $loteActivo],
            'detalles.*.transferencias.*.cantidad' => 'required|numeric|min:0',
        ], [
            'detalles.*.stock_anterior_actualizar.*.stock_id.exists' => $mensajeLoteDadoDeBaja,
            'detalles.*.transferencias.*.origen_stock_id.exists'     => $mensajeLoteDadoDeBaja,
            'detalles.*.transferencias.*.destino_stock_id.exists'    => $mensajeLoteDadoDeBaja,
        ]);

        // Verificar pertenencia y nombres de lote antes de modificar nada
        $errores = $this->erroresAsignacionLotes($compra, $validated['detalles']);
        if (!empty($errores)) {
            return response()->json([
                'success' => false,
                'message' => 'No se pueden guardar los lotes',
                'errores' => $errores,
            ], 422);
        }

        try {
            DB::beginTransaction();

            // Procesar cada detalle
            foreach ($validated['detalles'] as $detalleData) {
                $detalle = DetalleCompra::findOrFail($detalleData['detalle_id']);
                $stocksAActualizar = $detalleData['stock_anterior_actualizar'];
                $stocksACrear = $detalleData['stock_nuevo'];
                $transferencias = $detalleData['transferencias'] ?? [];

                Log::info('CompraController::asignarLotes - Procesando detalle (nuevo flujo)', [
                    'detalle_id' => $detalle->id,
                    'producto_id' => $detalle->producto_id,
                    'stocks_a_actualizar' => count($stocksAActualizar),
                    'stocks_a_crear' => count($stocksACrear),
                    'transferencias' => count($transferencias),
                ]);

                // 1. ACTUALIZAR stocks anteriores
                // Regla: lo reservado se queda en su lote (reservas_proforma apunta a esta fila).
                // Solo se puede reducir hasta lo disponible; la reserva no cambia.
                foreach ($stocksAActualizar as $stockActual) {
                    if (empty($stockActual['stock_id'])) {
                        continue;
                    }

                    $stock = StockProducto::lockForUpdate()->findOrFail($stockActual['stock_id']);

                    // Capturar valores anteriores para auditoría
                    $cantidadAnterior = $stock->cantidad;
                    $cantidadDisponibleAnterior = $stock->cantidad_disponible;
                    $cantidadReservadaAnterior = $stock->cantidad_reservada;

                    // Calcular la diferencia de cantidad
                    $nuevaCantidad = (float)($stockActual['cantidad'] ?? $stock->cantidad);
                    $diferencia = $nuevaCantidad - $cantidadAnterior;

                    if ($diferencia < 0 && -$diferencia > $cantidadDisponibleAnterior + 0.0001) {
                        throw new \Exception($this->mensajeSoloDisponible($detalle, $stock));
                    }

                    $nuevaCantidadReservada = $cantidadReservadaAnterior;
                    $nuevaCantidadDisponible = $cantidadDisponibleAnterior + $diferencia;

                    // Convertir strings vacíos a null
                    $nuevoLote = !empty($stockActual['nuevo_lote']) ? $stockActual['nuevo_lote'] : null;
                    $nuevaFecha = !empty($stockActual['nueva_fecha_vencimiento']) ? $stockActual['nueva_fecha_vencimiento'] : null;

                    $stock->update([
                        'cantidad' => $nuevaCantidad,
                        'cantidad_disponible' => max(0, $nuevaCantidadDisponible),
                        'cantidad_reservada' => max(0, $nuevaCantidadReservada),
                        'lote' => $nuevoLote,
                        'fecha_vencimiento' => $nuevaFecha,
                    ]);

                    // Registrar movimiento si hay cambio de cantidad
                    if ($diferencia != 0) {
                        MovimientoInventario::create([
                            'stock_producto_id' => $stock->id,
                            'cantidad' => $diferencia,
                            'cantidad_anterior' => $cantidadAnterior,
                            'cantidad_posterior' => $nuevaCantidad,
                            'cantidad_total_anterior' => $cantidadAnterior,
                            'cantidad_total_posterior' => $nuevaCantidad,
                            'cantidad_disponible_anterior' => $cantidadDisponibleAnterior,
                            'cantidad_disponible_posterior' => max(0, $nuevaCantidadDisponible),
                            'cantidad_reservada_anterior' => $cantidadReservadaAnterior,
                            'cantidad_reservada_posterior' => max(0, $nuevaCantidadReservada),
                            'fecha' => now(),
                            'observacion' => 'Ajuste de cantidad en asignación de compra #' . $compra->numero,
                            'tipo' => 'AJUSTE_ASIGNACION_COMPRA',
                            'numero_documento' => $compra->numero,
                            'user_id' => Auth::id(),
                            'referencia_tipo' => 'compra',
                            'referencia_id' => $compra->id,
                        ]);
                    }

                    Log::info('Stock anterior actualizado', [
                        'stock_id' => $stock->id,
                        'cantidad_anterior' => $cantidadAnterior,
                        'cantidad_nueva' => $nuevaCantidad,
                        'cantidad_reservada_anterior' => $cantidadReservadaAnterior,
                        'cantidad_reservada_nueva' => $nuevaCantidadReservada,
                        'nuevo_lote' => $stockActual['nuevo_lote'],
                        'nueva_fecha' => $stockActual['nueva_fecha_vencimiento'],
                    ]);
                }

                // 2. CREAR nuevos stocks
                foreach ($stocksACrear as $nuevoStockData) {
                    // Convertir strings vacíos a null
                    $loteNuevo = !empty($nuevoStockData['lote']) ? $nuevoStockData['lote'] : null;
                    $fechaNueva = !empty($nuevoStockData['fecha_vencimiento']) ? $nuevoStockData['fecha_vencimiento'] : null;

                    // Permitir crear lotes nuevos incluso con cantidad=0, si tienen lote o fecha
                    $cantidad = (float)$nuevoStockData['cantidad'];
                    if ($cantidad <= 0 && !$loteNuevo && !$fechaNueva) {
                        continue;
                    }

                    // Un lote nuevo no hereda reservas: las reservas siguen en el lote donde se hicieron
                    $cantidadReservadaNueva = 0;
                    $cantidadDisponibleNueva = $cantidad;

                    $nuevoStock = StockProducto::create([
                        'producto_id' => $detalle->producto_id,
                        'almacen_id' => $compra->almacen_id,
                        'cantidad' => $cantidad,
                        'cantidad_disponible' => $cantidadDisponibleNueva,
                        'cantidad_reservada' => $cantidadReservadaNueva,
                        'lote' => $loteNuevo,
                        'fecha_vencimiento' => $fechaNueva,
                        'numero_compra' => $compra->numero,
                        'tipo_movimiento' => 'ENTRADA',
                    ]);

                    // Solo crear movimiento de inventario si hay cantidad > 0
                    if ($cantidad > 0) {
                        MovimientoInventario::create([
                            'stock_producto_id' => $nuevoStock->id,
                            'cantidad' => $cantidad,
                            'cantidad_anterior' => 0,
                            'cantidad_posterior' => $cantidad,
                            'cantidad_total_anterior' => 0,
                            'cantidad_total_posterior' => $cantidad,
                            'cantidad_disponible_anterior' => 0,
                            'cantidad_disponible_posterior' => $cantidadDisponibleNueva,
                            'cantidad_reservada_anterior' => 0,
                            'cantidad_reservada_posterior' => $cantidadReservadaNueva,
                            'fecha' => now(),
                            'observacion' => 'Nuevo lote creado en asignación de compra #' . $compra->numero,
                            'tipo' => 'ENTRADA_AJUSTE_COMPRA',
                            'numero_documento' => $compra->numero,
                            'user_id' => Auth::id(),
                            'referencia_tipo' => 'compra',
                            'referencia_id' => $compra->id,
                        ]);
                    }

                    Log::info('Nuevo stock creado', [
                        'stock_id' => $nuevoStock->id,
                        'cantidad' => $cantidad,
                        'cantidad_disponible' => $cantidadDisponibleNueva,
                        'cantidad_reservada' => $cantidadReservadaNueva,
                        'lote' => $loteNuevo,
                        'con_cantidad' => $cantidad > 0,
                    ]);
                }

                // 3. PROCESAR transferencias entre lotes
                foreach ($transferencias as $transferencia) {
                    if ($transferencia['cantidad'] <= 0) {
                        continue;
                    }

                    $stockOrigen = StockProducto::lockForUpdate()->findOrFail($transferencia['origen_stock_id']);
                    $stockDestino = StockProducto::lockForUpdate()->findOrFail($transferencia['destino_stock_id']);

                    $cantidadATransferir = (float)$transferencia['cantidad'];

                    // Solo se transfieren unidades DISPONIBLES: lo reservado se queda en el lote origen,
                    // porque las reservas de proformas (reservas_proforma.stock_producto_id) apuntan a esa fila
                    if ($cantidadATransferir > $stockOrigen->cantidad_disponible + 0.0001) {
                        throw new \Exception($this->mensajeSoloDisponible($detalle, $stockOrigen));
                    }

                    // ORIGEN: Obtener valores anteriores
                    $cantidadOrigenAnterior = $stockOrigen->cantidad;
                    $cantidadDisponibleOrigenAnterior = $stockOrigen->cantidad_disponible;
                    $cantidadReservadaOrigenAnterior = $stockOrigen->cantidad_reservada;

                    $disponibleATransferir = $cantidadATransferir;
                    $reservadaATransferir = 0;

                    // Nuevos valores ORIGEN: baja el total y el disponible; la reserva no cambia
                    $nuevaCantidadOrigen = $cantidadOrigenAnterior - $cantidadATransferir;
                    $nuevaCantidadDisponibleOrigen = $cantidadDisponibleOrigenAnterior - $cantidadATransferir;
                    $nuevaCantidadReservadaOrigen = $cantidadReservadaOrigenAnterior;

                    $stockOrigen->update([
                        'cantidad' => max(0, $nuevaCantidadOrigen),
                        'cantidad_disponible' => max(0, $nuevaCantidadDisponibleOrigen),
                        'cantidad_reservada' => max(0, $nuevaCantidadReservadaOrigen),
                    ]);

                    // Registrar movimiento en origen
                    MovimientoInventario::create([
                        'stock_producto_id' => $stockOrigen->id,
                        'cantidad' => -$cantidadATransferir,
                        'cantidad_anterior' => $cantidadOrigenAnterior,
                        'cantidad_posterior' => max(0, $nuevaCantidadOrigen),
                        'cantidad_total_anterior' => $cantidadOrigenAnterior,
                        'cantidad_total_posterior' => max(0, $nuevaCantidadOrigen),
                        'cantidad_disponible_anterior' => $cantidadDisponibleOrigenAnterior,
                        'cantidad_disponible_posterior' => max(0, $nuevaCantidadDisponibleOrigen),
                        'cantidad_reservada_anterior' => $cantidadReservadaOrigenAnterior,
                        'cantidad_reservada_posterior' => max(0, $nuevaCantidadReservadaOrigen),
                        'fecha' => now(),
                        'observacion' => 'Transferencia entre lotes en asignación de compra #' . $compra->numero,
                        'tipo' => 'SALIDA_TRANSFERENCIA_LOTES',
                        'numero_documento' => $compra->numero,
                        'user_id' => Auth::id(),
                        'referencia_tipo' => 'compra',
                        'referencia_id' => $compra->id,
                    ]);

                    // DESTINO: Sumar cantidad, disponible y reservada
                    $cantidadDestinoAnterior = $stockDestino->cantidad;
                    $cantidadDisponibleDestinoAnterior = $stockDestino->cantidad_disponible;
                    $cantidadReservadaDestinoAnterior = $stockDestino->cantidad_reservada;

                    // Nuevos valores DESTINO: llega todo como disponible
                    $nuevaCantidadDestino = $cantidadDestinoAnterior + $cantidadATransferir;
                    $nuevaCantidadDisponibleDestino = $cantidadDisponibleDestinoAnterior + $disponibleATransferir;
                    $nuevaCantidadReservadaDestino = $cantidadReservadaDestinoAnterior;

                    $stockDestino->update([
                        'cantidad' => $nuevaCantidadDestino,
                        'cantidad_disponible' => $nuevaCantidadDisponibleDestino,
                        'cantidad_reservada' => $nuevaCantidadReservadaDestino,
                    ]);

                    // Registrar movimiento en destino
                    MovimientoInventario::create([
                        'stock_producto_id' => $stockDestino->id,
                        'cantidad' => $cantidadATransferir,
                        'cantidad_anterior' => $cantidadDestinoAnterior,
                        'cantidad_posterior' => $nuevaCantidadDestino,
                        'cantidad_total_anterior' => $cantidadDestinoAnterior,
                        'cantidad_total_posterior' => $nuevaCantidadDestino,
                        'cantidad_disponible_anterior' => $cantidadDisponibleDestinoAnterior,
                        'cantidad_disponible_posterior' => $nuevaCantidadDisponibleDestino,
                        'cantidad_reservada_anterior' => $cantidadReservadaDestinoAnterior,
                        'cantidad_reservada_posterior' => $nuevaCantidadReservadaDestino,
                        'fecha' => now(),
                        'observacion' => 'Transferencia entre lotes en asignación de compra #' . $compra->numero,
                        'tipo' => 'ENTRADA_TRANSFERENCIA_LOTES',
                        'numero_documento' => $compra->numero,
                        'user_id' => Auth::id(),
                        'referencia_tipo' => 'compra',
                        'referencia_id' => $compra->id,
                    ]);

                    Log::info('Transferencia entre lotes realizada', [
                        'stock_origen_id' => $stockOrigen->id,
                        'stock_destino_id' => $stockDestino->id,
                        'cantidad_transferida' => $cantidadATransferir,
                        'disponible_transferido' => $disponibleATransferir,
                        'reservada_transferido' => $reservadaATransferir,
                        'origen_cantidad_anterior' => $cantidadOrigenAnterior,
                        'origen_cantidad_nueva' => max(0, $nuevaCantidadOrigen),
                        'origen_disponible_anterior' => $cantidadDisponibleOrigenAnterior,
                        'origen_disponible_nueva' => max(0, $nuevaCantidadDisponibleOrigen),
                        'origen_reservada_anterior' => $cantidadReservadaOrigenAnterior,
                        'origen_reservada_nueva' => max(0, $nuevaCantidadReservadaOrigen),
                        'destino_cantidad_anterior' => $cantidadDestinoAnterior,
                        'destino_cantidad_nueva' => $nuevaCantidadDestino,
                        'destino_disponible_anterior' => $cantidadDisponibleDestinoAnterior,
                        'destino_disponible_nueva' => $nuevaCantidadDisponibleDestino,
                        'destino_reservada_anterior' => $cantidadReservadaDestinoAnterior,
                        'destino_reservada_nueva' => $nuevaCantidadReservadaDestino,
                    ]);
                }

                // 4. Actualizar el detalle de compra con el lote apropiado
                $loteAAsignar = null;
                $fechaVencimientoAAsignar = null;

                // Prioridad 1: Si hay nuevo lote creado, usarlo
                if (count($stocksACrear) > 0) {
                    $primerNuevoStock = $stocksACrear[0];
                    $loteAAsignar = $primerNuevoStock['lote'] ?? null;
                    $fechaVencimientoAAsignar = $primerNuevoStock['fecha_vencimiento'] ?? null;
                }
                // Prioridad 2: Si hay transferencias, usar el destino de la primera
                elseif (count($transferencias) > 0) {
                    $primerTransferencia = $transferencias[0];
                    $stockDestino = StockProducto::findOrFail($primerTransferencia['destino_stock_id']);
                    $loteAAsignar = $stockDestino->lote;
                    $fechaVencimientoAAsignar = $stockDestino->fecha_vencimiento;
                }

                // Actualizar el detalle si hay lote a asignar
                if ($loteAAsignar !== null || $fechaVencimientoAAsignar !== null) {
                    $detalle->update([
                        'lote' => $loteAAsignar,
                        'fecha_vencimiento' => $fechaVencimientoAAsignar,
                    ]);

                    Log::info('Detalle de compra actualizado con lote', [
                        'detalle_id' => $detalle->id,
                        'lote_asignado' => $loteAAsignar,
                        'fecha_vencimiento_asignada' => $fechaVencimientoAAsignar,
                    ]);
                }
            }

            DB::commit();

            Log::info('CompraController::asignarLotes - Asignación completada exitosamente', [
                'compra_id' => $compra->id,
                'compra_numero' => $compra->numero,
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Lotes y fechas de vencimiento asignados exitosamente',
                'compra_id' => $compra->id,
            ]);

        } catch (\Exception $e) {
            DB::rollback();

            Log::error('CompraController::asignarLotes - Error', [
                'compra_id' => $compra->id,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al asignar lotes: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * ✅ NUEVO: Procesar prestables cuando se crea una compra
     * Compra = intercambio con el proveedor: recibo N llenos y entrego N vacíos.
     * - cantidad_disponible (= con líquido) +N
     * - cantidad_sin_liquido −N (puede quedar negativo: indica vacíos que faltan → registrar préstamo de proveedor)
     * Si no llevé todos los vacíos, el préstamo de proveedor devuelve esos k a sin_liquido.
     */
    private function procesarPrestablesEnCompra(Compra $compra): array
    {
        // sin_liquido de cada stock antes de la compra, para calcular cuántos vacíos faltaron
        $sinLiquidoInicial = [];
        $prestablesTocados = [];

        try {
            // ✅ CORREGIDO: Usar AlmacenPrestable con nombre='Distribuidora' (no el almacén general)
            $almacenPrestable = \App\Models\AlmacenPrestable::where('nombre', 'Distribuidora')->first();
            $almacenPrestableId = $almacenPrestable->id ?? 1;

            $movimientoPrestableService = app(\App\Services\MovimientoPrestableService::class);

            foreach ($compra->detalles as $detalle) {
                // Obtener prestables relacionados con este producto
                $prestables = \App\Models\Prestable::whereHas('productosRelacionados', function ($query) use ($detalle) {
                    $query->where('producto_id', $detalle->producto_id);
                })->get();

                // Procesar cada prestable relacionado
                foreach ($prestables as $prestable) {
                    // Obtener o crear registro de stock para este prestable en el almacén
                    $stockPrestable = \App\Models\PrestableStock::firstOrCreate(
                        [
                            'prestable_id' => $prestable->id,
                            'almacenes_prestables_id' => $almacenPrestableId,
                        ],
                        [
                            'cantidad_disponible' => 0,
                            'cantidad_sin_liquido' => 0,
                            'cantidad_cliente_deudor' => 0,
                            'cantidad_cliente_devuelto' => 0,
                            'cantidad_cliente_dañada' => 0,
                            'cantidad_evento_deudor' => 0,
                            'cantidad_evento_devuelto' => 0,
                            'cantidad_evento_dañada' => 0,
                            'cantidad_proveedor_acreedor' => 0,
                            'cantidad_proveedor_devuelto' => 0,
                            'cantidad_proveedor_dañada' => 0,
                        ]
                    );

                    // Obtener capacidad de la canastilla
                    $canastilla = null;
                    if ($prestable->capacidad) {
                        $canastilla = $prestable;
                    } else {
                        $canastilla = \App\Models\Prestable::where('embase_asociado_id', $prestable->id)->first();
                    }

                    $capacidadCanastilla = $canastilla?->capacidad ?? 1;

                    // ✅ CORREGIDO: Calcular cantidad según tipo de prestable
                    // Canastillas: usar cantidad directa (sin multiplicar)
                    // Embases: multiplicar por capacidad de la canastilla
                    if ($prestable->id === $canastilla->id) {
                        // Es canastilla
                        $cantidadPrestable = $detalle->cantidad;
                    } else {
                        // Es embase
                        $cantidadPrestable = $detalle->cantidad * $capacidadCanastilla;
                    }

                    // Guardar valores anteriores
                    $disponibleAnterior = $stockPrestable->cantidad_disponible;
                    $sinLiquidoAnterior = $stockPrestable->cantidad_sin_liquido ?? 0;
                    $sinLiquidoInicial[$stockPrestable->id] ??= (int) $sinLiquidoAnterior;
                    $prestablesTocados[$stockPrestable->id] = $prestable;

                    // Intercambio: entran N llenos, salen N vacíos
                    $stockPrestable->update([
                        'cantidad_disponible' => $stockPrestable->cantidad_disponible + $cantidadPrestable,
                        'cantidad_sin_liquido' => $sinLiquidoAnterior - $cantidadPrestable,
                    ]);
                    $stockPrestable->refresh();

                    // Determinar cantidad para movimiento según tipo de prestable
                    $cantidadMovimiento = ($prestable->id === $canastilla->id)
                        ? $detalle->cantidad
                        : $cantidadPrestable;

                    // Registrar movimiento
                    $movimientoPrestableService->registrarMovimiento([
                        'prestable_stock_id' => $stockPrestable->id,
                        'almacenes_prestables_id' => $almacenPrestableId,
                        'usuario_id' => Auth::id(),
                        'tipo' => 'ENTRADA_COMPRA_PRODUCTO',
                        'cantidad' => $cantidadMovimiento,
                        'disponible_anterior' => $disponibleAnterior,
                        'disponible_posterior' => $stockPrestable->cantidad_disponible,
                        'cantidad_sin_liquido_anterior' => $sinLiquidoAnterior,
                        'cantidad_sin_liquido_posterior' => $stockPrestable->cantidad_sin_liquido,
                        'motivo' => 'Compra de productos relacionados',
                        'numero_referencia' => $compra->numero,
                        'referencia_tipo' => 'COMPRA',
                        'referencia_id' => $compra->id,
                        'compra_id' => $compra->id,
                        'observaciones' => "Se compraron {$detalle->cantidad}x{$detalle->producto->nombre}. Entran {$cantidadPrestable} {$prestable->nombre} llenos (disponible+) y salen {$cantidadPrestable} vacíos al proveedor (sin_liquido-).",
                    ]);

                    Log::info('✅ Prestable procesado en compra', [
                        'compra_id' => $compra->id,
                        'prestable_id' => $prestable->id,
                        'prestable_nombre' => $prestable->nombre,
                        'producto_id' => $detalle->producto_id,
                        'producto_cantidad' => $detalle->cantidad,
                        'capacidad_canastilla' => $capacidadCanastilla,
                        'cantidad_prestable' => $cantidadPrestable,
                        'disponible_antes' => $disponibleAnterior,
                        'disponible_despues' => $stockPrestable->cantidad_disponible,
                        'sin_liquido_antes' => $sinLiquidoAnterior,
                        'sin_liquido_despues' => $stockPrestable->cantidad_sin_liquido,
                    ]);
                }
            }

            // Faltantes: lo que la compra dejó en negativo (sin contar lo que ya era negativo antes)
            $faltantes = [];
            foreach ($prestablesTocados as $stockId => $prestable) {
                $final = (int) \App\Models\PrestableStock::whereKey($stockId)->value('cantidad_sin_liquido');
                $falta = max(0, -$final) - max(0, -$sinLiquidoInicial[$stockId]);
                if ($falta > 0) {
                    $faltantes[] = [
                        'prestable_id' => $prestable->id,
                        'nombre' => $prestable->nombre,
                        'tipo' => $prestable->tipo,
                        'cantidad' => $falta,
                        'vacios_antes' => $sinLiquidoInicial[$stockId],
                    ];
                }
            }

            Log::info('✅ Prestables procesados en compra', [
                'compra_id' => $compra->id,
                'compra_numero' => $compra->numero,
                'faltantes_vacios' => $faltantes,
            ]);

            return $faltantes;
        } catch (\Exception $e) {
            Log::error('❌ Error procesando prestables en compra', [
                'compra_id' => $compra->id,
                'error' => $e->getMessage(),
            ]);
            throw $e;
        }
    }
}
