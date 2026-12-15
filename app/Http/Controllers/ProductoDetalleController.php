<?php

namespace App\Http\Controllers;

use App\Models\BannerPublicitario;
use App\Models\NotificacionRecurrente;
use App\Models\Producto;
use App\Services\ComboStockService;
use App\Services\Venta\PrecioPromocionService;
use Carbon\Carbon;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Ficha de un producto o combo (solo lectura): datos, precios, stock y
 * promociones. Es para el personal, así que muestra todos los precios.
 */
class ProductoDetalleController extends Controller
{
    public function show(Producto $producto, PrecioPromocionService $precioPromocion): Response
    {
        $producto->load([
            'categoria:id,nombre',
            'marca:id,nombre',
            'proveedor:id,nombre',
            'unidad:id,nombre',
            'codigoPrincipal',
            'imagenes' => fn ($q) => $q->orderByDesc('es_principal')->orderBy('orden'),
            'precios' => fn ($q) => $q->with('tipoPrecio:id,codigo,nombre')->orderBy('tipo_precio_id'),
            'rangosPrecios' => fn ($q) => $q->where('activo', true)->with('tipoPrecio:id,nombre')->orderBy('cantidad_minima'),
            'stock' => fn ($q) => $q->with('almacen:id,nombre')->orderBy('fecha_vencimiento'),
        ]);

        $hoy = Carbon::today();

        // Stock agrupado por almacén
        $stockPorAlmacen = $producto->stock
            ->groupBy('almacen_id')
            ->map(fn ($filas) => [
                'almacen' => $filas->first()->almacen?->nombre ?? 'Sin almacén',
                'cantidad' => (float) $filas->sum('cantidad'),
                'disponible' => (float) $filas->sum('cantidad_disponible'),
                'reservada' => (float) $filas->sum('cantidad_reservada'),
            ])
            ->values();

        $lotes = $producto->stock
            ->filter(fn ($s) => (float) $s->cantidad > 0 && ($s->lote || $s->fecha_vencimiento))
            ->take(30)
            ->map(fn ($s) => [
                'almacen' => $s->almacen?->nombre,
                'lote' => $s->lote,
                'cantidad' => (float) $s->cantidad,
                'fecha_vencimiento' => $s->fecha_vencimiento?->toDateString(),
                'vencido' => $s->fecha_vencimiento ? $s->fecha_vencimiento->lt($hoy) : false,
            ])
            ->values();

        // Combo: componentes y cuántos se pueden armar
        $combo = null;
        if ($producto->es_combo) {
            $producto->load('comboItems.producto:id,nombre,sku');
            $capacidad = ComboStockService::calcularCapacidadConDetalles($producto->id);
            $combo = [
                'capacidad' => $capacidad['capacidad_total'] ?? 0,
                'items' => $producto->comboItems->map(fn ($i) => [
                    'producto_id' => $i->producto_id,
                    'nombre' => $i->producto?->nombre ?? '—',
                    'sku' => $i->producto?->sku,
                    'cantidad' => (float) $i->cantidad,
                    'es_obligatorio' => (bool) $i->es_obligatorio,
                    'grupo_opcional' => $i->grupo_opcional,
                ])->values(),
            ];
        }

        // Promociones que apuntan a este producto (notificaciones y banners)
        $promociones = collect();
        NotificacionRecurrente::query()
            ->where('producto_id', $producto->id)
            ->with('tipoPrecio:id,nombre')
            ->latest('id')
            ->get(['id', 'titulo', 'activo', 'fecha_inicio', 'fecha_fin', 'tipo_precio_id'])
            ->each(fn ($n) => $promociones->push([
                'origen' => 'notificacion',
                'id' => $n->id,
                'titulo' => $n->titulo,
                'tipo_precio' => $n->tipoPrecio?->nombre,
                'activo' => (bool) $n->activo,
                'fecha_inicio' => $n->fecha_inicio ? Carbon::parse($n->fecha_inicio)->toDateString() : null,
                'fecha_fin' => $n->fecha_fin ? Carbon::parse($n->fecha_fin)->toDateString() : null,
                'url' => "/notificaciones/{$n->id}/edit",
            ]));
        BannerPublicitario::query()
            ->where('producto_id', $producto->id)
            ->with('tipoPrecio:id,nombre')
            ->latest('id')
            ->get(['id', 'titulo', 'activo', 'fecha_inicio', 'fecha_fin', 'tipo_precio_id'])
            ->each(fn ($b) => $promociones->push([
                'origen' => 'banner',
                'id' => $b->id,
                'titulo' => $b->titulo,
                'tipo_precio' => $b->tipoPrecio?->nombre,
                'activo' => (bool) $b->activo,
                'fecha_inicio' => $b->fecha_inicio?->toDateString(),
                'fecha_fin' => $b->fecha_fin?->toDateString(),
                'url' => '/admin/banners-publicitarios',
            ]));

        $promociones = $promociones->map(function ($p) use ($hoy) {
            $p['vigente'] = $p['activo']
                && (! $p['fecha_inicio'] || $p['fecha_inicio'] <= $hoy->toDateString())
                && (! $p['fecha_fin'] || $p['fecha_fin'] >= $hoy->toDateString());

            return $p;
        })->sortByDesc('vigente')->values();

        return Inertia::render('productos/show', [
            'producto' => [
                'id' => $producto->id,
                'nombre' => $producto->nombre,
                'sku' => $producto->sku,
                'descripcion' => $producto->descripcion,
                'activo' => (bool) $producto->activo,
                'visible_app' => (bool) $producto->visible_app,
                'es_combo' => (bool) $producto->es_combo,
                'categoria' => $producto->categoria?->nombre,
                'marca' => $producto->marca?->nombre,
                'proveedor' => $producto->proveedor?->nombre,
                'unidad' => $producto->unidad?->nombre,
                'codigo_barra' => $producto->codigoPrincipal?->codigo,
                'stock_minimo' => $producto->stock_minimo,
                'stock_maximo' => $producto->stock_maximo,
                'limite_venta' => $producto->limite_venta,
                'imagenes' => $producto->imagenes->pluck('url')->filter()->values(),
            ],
            'precios' => $producto->precios->map(fn ($p) => [
                'id' => $p->id,
                'tipo' => $p->tipoPrecio?->nombre ?? $p->nombre,
                'codigo' => $p->tipoPrecio?->codigo,
                'precio' => (float) $p->precio,
                'activo' => (bool) $p->activo,
                'es_precio_base' => (bool) $p->es_precio_base,
                'porcentaje_ganancia' => $p->porcentaje_ganancia !== null ? (float) $p->porcentaje_ganancia : null,
            ])->values(),
            'rangos' => $producto->rangosPrecios->map(fn ($r) => [
                'cantidad_minima' => $r->cantidad_minima,
                'cantidad_maxima' => $r->cantidad_maxima,
                'tipo_precio' => $r->tipoPrecio?->nombre,
            ])->values(),
            'stock' => [
                'total' => (float) $producto->stock->sum('cantidad'),
                'disponible' => (float) $producto->stock->sum('cantidad_disponible'),
                'reservada' => (float) $producto->stock->sum('cantidad_reservada'),
                'por_almacen' => $stockPorAlmacen,
                'lotes' => $lotes,
            ],
            'combo' => $combo,
            'promociones' => $promociones,
            'promocion_vigente' => $precioPromocion->promocionVigente($producto->id),
        ]);
    }
}
