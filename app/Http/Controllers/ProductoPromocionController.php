<?php

namespace App\Http\Controllers;

use App\Models\Producto;
use App\Models\TipoPrecio;
use App\Services\ComboStockService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Buscador de productos y combos para vincularlos a una notificación o banner.
 * Devuelve los tipos de precio que se pueden mostrar (nunca el de costo).
 *
 * La búsqueda solo ofrece lo que se puede vender hoy: productos con stock
 * disponible (o que se venden sin stock) y combos que se pueden armar.
 * Por id no se filtra: al editar se carga el vinculado aunque se haya agotado,
 * y la pantalla avisa con stock_disponible.
 */
class ProductoPromocionController extends Controller
{
    public function buscar(Request $request): JsonResponse
    {
        $request->validate([
            'q' => 'nullable|string|max:100',
            'id' => 'nullable|integer',
        ]);

        $query = Producto::query()
            ->where('activo', true)
            ->with([
                'precios' => fn ($q) => $q->where('activo', true)
                    ->whereHas('tipoPrecio', fn ($t) => $t->where('codigo', '!=', TipoPrecio::CODIGO_COSTO))
                    ->with('tipoPrecio:id,codigo,nombre'),
                'imagenes' => fn ($q) => $q->orderByDesc('es_principal')->orderBy('orden'),
            ]);

        if ($request->filled('id')) {
            $query->whereKey($request->integer('id'));
        } elseif ($request->filled('q')) {
            $termino = '%' . mb_strtolower(trim($request->input('q'))) . '%';
            $query->where(function ($q) use ($termino) {
                $q->whereRaw('LOWER(nombre) LIKE ?', [$termino])
                    ->orWhereRaw('LOWER(sku) LIKE ?', [$termino])
                    ->orWhereRaw('LOWER(codigo_barras) LIKE ?', [$termino]);
            })
                // Combos: se filtran abajo por capacidad (se calcula en PHP)
                ->where(fn (Builder $q) => $q->where('es_combo', true)
                    ->orWhere('permite_venta_sin_stock', true)
                    ->orWhere('es_producto_comida', true)
                    ->orWhereHas('stock', fn ($s) => $s->where('cantidad_disponible', '>', 0)));
        } else {
            return response()->json(['success' => true, 'data' => []]);
        }

        $porId = $request->filled('id');

        $productos = $query->withSum('stock as stock_disponible', 'cantidad_disponible')
            ->orderByDesc('es_combo')->orderBy('nombre')->limit($porId ? 1 : 40)->get()
            ->each(function (Producto $p) {
                $p->stock_disponible = $p->es_combo
                    ? ComboStockService::calcularCapacidadCombos($p->id)
                    : (float) $p->stock_disponible;
                $p->sin_control_stock = ! $p->es_combo && ($p->permite_venta_sin_stock || $p->es_producto_comida);
            })
            ->when(! $porId, fn ($c) => $c->filter(fn (Producto $p) => $p->sin_control_stock || $p->stock_disponible > 0))
            ->take(15)
            ->values()
            ->map(fn (Producto $p) => [
                'id' => $p->id,
                'nombre' => $p->nombre,
                'sku' => $p->sku,
                'es_combo' => (bool) $p->es_combo,
                'visible_app' => (bool) $p->visible_app,
                'stock_disponible' => $p->sin_control_stock ? null : (float) $p->stock_disponible,
                'imagen_url' => $p->imagenes->first()?->url,
                'precios' => $p->precios
                    ->filter(fn ($pr) => $pr->tipoPrecio)
                    ->sortBy('tipo_precio_id')
                    ->map(fn ($pr) => [
                        'tipo_precio_id' => $pr->tipo_precio_id,
                        'nombre' => $pr->tipoPrecio->nombre,
                        'codigo' => $pr->tipoPrecio->codigo,
                        'precio' => round((float) $pr->precio, 2),
                    ])
                    ->values(),
            ]);

        return response()->json(['success' => true, 'data' => $productos]);
    }
}
