<?php

namespace App\Http\Controllers\Presentacion;

use App\Http\Controllers\Controller;
use App\Models\Prestable;
use Illuminate\Http\Request;
use Inertia\Inertia;

class PrestablesController extends Controller
{
    public function index()
    {
        return Inertia::render('prestamos/prestables/index');
    }

    public function create()
    {
        return Inertia::render('prestamos/prestables/create');
    }

    public function edit(Prestable $prestable)
    {
        $prestable->load([
            'producto:id,nombre,sku',
            'precios',
            'condiciones',
            'prestablePadre:id,nombre,codigo',
            'productos:id,nombre,sku',
        ]);

        return Inertia::render('prestamos/prestables/edit', [
            'prestable' => $prestable,
        ]);
    }

    public function show(Prestable $prestable)
    {
        $prestable->load([
            'producto:id,nombre,sku',
            'precios',
            'condiciones',
            'prestablePadre:id,nombre,codigo',
            'productos:id,nombre,sku',
        ]);

        // ✨ Stock del prestable (prestable_stock), sumado en todos los almacenes
        $stock = Prestable::resumenStockPorPrestable([$prestable->id])[$prestable->id] ?? null;

        // ✨ Stock de cada producto relacionado (stock_productos) para mostrarlo junto a la relación
        $productosIds = $prestable->productos->pluck('id')->all();
        $stockProductos = empty($productosIds)
            ? collect()
            : \App\Models\StockProducto::query()
                ->whereIn('producto_id', $productosIds)
                ->selectRaw('producto_id, SUM(cantidad) as stock_total, SUM(cantidad_disponible) as stock_disponible, SUM(cantidad_reservada) as stock_reservado')
                ->groupBy('producto_id')
                ->get()
                ->keyBy('producto_id');

        $prestable->setRelation('productos', $prestable->productos->map(function ($producto) use ($stockProductos) {
            $fila = $stockProductos->get($producto->id);
            $producto->setAttribute('stock', [
                'total'      => (float) ($fila->stock_total ?? 0),
                'disponible' => (float) ($fila->stock_disponible ?? 0),
                'reservado'  => (float) ($fila->stock_reservado ?? 0),
            ]);
            return $producto;
        }));

        return Inertia::render('prestamos/prestables/show', [
            'prestable' => $prestable,
            'stock'     => $stock,
        ]);
    }
}
