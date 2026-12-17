<?php

namespace App\Http\Controllers;

use App\Models\Producto;
use App\Models\PrecioRangoCantidadProducto;
use App\Models\TipoPrecio;
use App\Services\Venta\PrecioRangoProductoService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class PrecioRangoController extends Controller
{
    protected PrecioRangoProductoService $service;

    public function __construct(PrecioRangoProductoService $service)
    {
        $this->service = $service;
        $this->middleware('auth');
    }

    /**
     * Listado de productos con sus rangos de precio activos, y los productos que todavía no tienen.
     * GET /precio-rango  (?producto_id= abre ese producto en la lista)
     */
    public function index(Request $request): Response
    {
        $empresaId   = auth()->user()->empresa_id ?? 1;
        $hoy         = now()->toDateString();
        $rangoActivo = fn ($query) => $query->where('empresa_id', $empresaId)->where('activo', true);

        $conRangos = Producto::whereHas('rangosPrecios', $rangoActivo)
            ->select('id', 'nombre', 'sku', 'activo')
            ->with([
                'rangosPrecios' => fn ($query) => $rangoActivo($query)->orderBy('cantidad_minima')->orderBy('orden'),
                'rangosPrecios.tipoPrecio:id,nombre,codigo',
                'precios'       => fn ($query) => $query->where('activo', true)->select('id', 'producto_id', 'tipo_precio_id', 'precio'),
                'imagenes'      => fn ($query) => $query->orderByDesc('es_principal')->orderBy('orden'),
            ])
            ->orderBy('nombre')
            ->get()
            ->map(fn (Producto $producto) => [
                'id'     => $producto->id,
                'nombre' => $producto->nombre,
                'sku'    => $producto->sku,
                'activo' => (bool) $producto->activo,
                'imagen' => $producto->imagenes->first()?->url,
                'rangos' => $producto->rangosPrecios->map(function ($rango) use ($producto, $hoy) {
                    $precio = $producto->precios->firstWhere('tipo_precio_id', $rango->tipo_precio_id);
                    $inicio = $rango->fecha_vigencia_inicio?->toDateString();
                    $fin    = $rango->fecha_vigencia_fin?->toDateString();

                    return [
                        'id'              => $rango->id,
                        'cantidad_minima' => $rango->cantidad_minima,
                        'cantidad_maxima' => $rango->cantidad_maxima,
                        'tipo_precio'     => $rango->tipoPrecio?->only('id', 'nombre', 'codigo'),
                        'precio_unitario' => $precio ? (float) $precio->precio : null,
                        'vigencia_inicio' => $inicio,
                        'vigencia_fin'    => $fin,
                        'vigente'         => (! $inicio || $inicio <= $hoy) && (! $fin || $fin >= $hoy),
                    ];
                })->values(),
            ]);

        $sinRangos = Producto::where('activo', true)
            ->whereDoesntHave('rangosPrecios', $rangoActivo)
            ->select('id', 'nombre', 'sku')
            ->orderBy('nombre')
            ->get();

        return Inertia::render('precio-rango/index', [
            'conRangos'              => $conRangos,
            'sinRangos'              => $sinRangos,
            'productoSeleccionadoId' => $request->integer('producto_id') ?: null,
        ]);
    }

    /**
     * Mostrar formulario de creación
     * GET /precio-rango/create
     */
    public function create(Request $request): Response
    {
        $productoId = $request->query('producto_id');

        // Obtener productos activos
        $productos = Producto::where('activo', true)
            ->select('id', 'nombre', 'sku')
            ->orderBy('nombre')
            ->get();

        // Obtener tipos de precio activos
        $tiposPrecio = TipoPrecio::where('activo', true)
            ->select('id', 'nombre', 'codigo')
            ->orderBy('orden', 'asc')
            ->get();

        return Inertia::render('precio-rango/form', [
            'productos' => $productos,
            'tiposPrecio' => $tiposPrecio,
            'productoId' => $productoId ? (int) $productoId : null,
        ]);
    }

    /**
     * Mostrar formulario de edición
     * GET /precio-rango/{rango}/edit
     */
    public function edit(PrecioRangoCantidadProducto $rango, Request $request): Response
    {
        $empresaId = auth()->user()->empresa_id ?? 1;
        $productoId = $request->query('producto_id');

        // Validar que el rango pertenezca a la empresa del usuario
        if ($rango->empresa_id !== $empresaId) {
            abort(403, 'No estás autorizado para editar este rango. Pertenece a otra empresa.');
        }

        // Obtener productos activos
        $productos = Producto::where('activo', true)
            ->select('id', 'nombre', 'sku')
            ->orderBy('nombre')
            ->get();

        // Obtener tipos de precio activos
        $tiposPrecio = TipoPrecio::where('activo', true)
            ->select('id', 'nombre', 'codigo')
            ->orderBy('orden', 'asc')
            ->get();

        // Cargar relaciones
        $rango->load('producto:id,nombre,sku', 'tipoPrecio:id,nombre,codigo');

        return Inertia::render('precio-rango/form', [
            'rango' => $rango,
            'productos' => $productos,
            'tiposPrecio' => $tiposPrecio,
            'productoId' => $rango->producto_id,
        ]);
    }

    /**
     * Mostrar formulario de creación rápida para un producto específico
     * GET /productos/{producto}/precio-rango/create
     */
    public function createParaProducto(Producto $producto): Response
    {
        // Obtener tipos de precio activos
        $tiposPrecio = TipoPrecio::where('activo', true)
            ->select('id', 'nombre', 'codigo')
            ->orderBy('orden', 'asc')
            ->get();

        return Inertia::render('precio-rango/form', [
            'productos' => collect([$producto->only('id', 'nombre', 'sku')]),
            'tiposPrecio' => $tiposPrecio,
            'productoId' => $producto->id,
        ]);
    }

    /**
     * Mostrar formulario de importación CSV
     * GET /precio-rango/import-csv
     */
    public function importCsv(): Response
    {
        // Obtener productos activos
        $productos = Producto::where('activo', true)
            ->select('id', 'nombre', 'sku')
            ->orderBy('nombre')
            ->get();

        return Inertia::render('precio-rango/import-csv', [
            'productos' => $productos,
        ]);
    }
}
