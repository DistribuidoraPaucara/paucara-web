<?php

namespace App\Services\Reportes;

use App\Models\Producto;
use Illuminate\Support\Collection;

/**
 * Convierte líneas de venta en unidades físicas para reportes.
 *
 * Un combo no es un producto físico: se reemplaza por sus componentes.
 *  - Componentes: la selección guardada en combo_items_seleccionados (excluye incluido === false).
 *    Cantidad por combo = la de la selección; si no viene o es 0, la de la composición del combo.
 *  - Sin selección: los ítems obligatorios del combo (si no tiene obligatorios, todos).
 *  - Monto: el subtotal de la línea se reparte entre los componentes según
 *    cantidad × precio_unitario de la composición (o solo cantidad si no hay precios),
 *    de modo que la suma en Bs no cambia.
 *  - Un combo sin composición conocida se deja como está.
 */
class ExpansorCombos
{
    /** @var Collection<int, Producto> combos por id */
    private Collection $combos;

    /** @var array<int, array{nombre: ?string, sku: ?string}> */
    private array $productos = [];

    /**
     * @param iterable<int> $productoIds ids de producto de las líneas a expandir
     */
    public function __construct(iterable $productoIds)
    {
        $ids = collect($productoIds)->filter()->unique()->values();

        $this->combos = Producto::query()
            ->whereIn('id', $ids)
            ->where('es_combo', true)
            ->with('comboItems.producto:id,nombre,sku')
            ->get(['id', 'nombre', 'sku', 'es_combo'])
            ->keyBy('id');

        foreach ($this->combos as $combo) {
            foreach ($combo->comboItems as $item) {
                if ($item->producto) {
                    $this->productos[$item->producto_id] = ['nombre' => $item->producto->nombre, 'sku' => $item->producto->sku];
                }
            }
        }
    }

    public function esCombo(?int $productoId): bool
    {
        return $productoId !== null && $this->combos->has($productoId);
    }

    /** Nombre y SKU de un componente (o null si no se conoce). */
    public function producto(int $productoId): ?array
    {
        return $this->productos[$productoId] ?? null;
    }

    /**
     * @param int   $productoId
     * @param float $cantidad    cantidad de la línea (combos o unidades)
     * @param float $subtotal    monto de la línea
     * @param mixed $seleccion   combo_items_seleccionados (array, JSON o null)
     * @return list<array{producto_id: int, cantidad: float, subtotal: float, combo_id: ?int}>
     */
    public function expandir(int $productoId, float $cantidad, float $subtotal, mixed $seleccion = null): array
    {
        $combo = $this->combos->get($productoId);
        if (! $combo) {
            return [['producto_id' => $productoId, 'cantidad' => $cantidad, 'subtotal' => $subtotal, 'combo_id' => null]];
        }

        $composicion = $combo->comboItems->keyBy('producto_id');

        if (is_string($seleccion)) {
            $seleccion = json_decode($seleccion, true);
        }

        // producto_id => cantidad por combo
        $porCombo = [];
        foreach (is_array($seleccion) ? $seleccion : [] as $sel) {
            $id = isset($sel['producto_id']) ? (int) $sel['producto_id'] : null;
            if (! $id || (($sel['incluido'] ?? true) === false)) {
                continue;
            }
            // Una cantidad ausente o 0 en la selección (hay ventas así) toma la de la composición
            $c = (float) ($sel['cantidad'] ?? 0);
            if ($c <= 0) {
                $c = (float) ($composicion->get($id)?->cantidad ?? 0) ?: 1;
            }
            $porCombo[$id] = ($porCombo[$id] ?? 0) + $c;
        }

        if (! $porCombo) {
            $base = $combo->comboItems->where('es_obligatorio', true);
            if ($base->isEmpty()) {
                $base = $combo->comboItems;
            }
            foreach ($base as $item) {
                $porCombo[$item->producto_id] = ($porCombo[$item->producto_id] ?? 0) + (float) $item->cantidad;
            }
        }

        if (! $porCombo) {
            return [['producto_id' => $productoId, 'cantidad' => $cantidad, 'subtotal' => $subtotal, 'combo_id' => null]];
        }

        $pesos = [];
        foreach ($porCombo as $id => $c) {
            $pesos[$id] = $c * (float) ($composicion->get($id)?->precio_unitario ?? 0);
        }
        if (array_sum($pesos) <= 0) {
            $pesos = $porCombo;
        }
        if (array_sum($pesos) <= 0) {
            $pesos = array_fill_keys(array_keys($porCombo), 1);
        }
        $sumaPesos = array_sum($pesos);

        $resultado = [];
        foreach ($porCombo as $id => $c) {
            $resultado[] = [
                'producto_id' => (int) $id,
                'cantidad' => $c * $cantidad,
                'subtotal' => $subtotal * $pesos[$id] / $sumaPesos,
                'combo_id' => $productoId,
            ];
        }

        return $resultado;
    }

    /**
     * Completa nombre/SKU de componentes que no estaban en la composición actual del combo
     * (p. ej. el combo se editó después de la venta).
     *
     * @param iterable<int> $ids
     */
    public function cargarNombres(iterable $ids): void
    {
        $faltan = collect($ids)->reject(fn ($id) => isset($this->productos[$id]))->unique()->values();
        if ($faltan->isEmpty()) {
            return;
        }
        Producto::whereIn('id', $faltan)->get(['id', 'nombre', 'sku'])->each(function ($p) {
            $this->productos[$p->id] = ['nombre' => $p->nombre, 'sku' => $p->sku];
        });
    }
}
