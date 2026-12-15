<?php

namespace App\Services\Venta;

use App\Models\BannerPublicitario;
use App\Models\NotificacionRecurrente;
use App\Models\PrecioProducto;
use App\Models\TipoPrecio;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;

/**
 * Precio promocional de un producto o combo.
 *
 * Una promoción es una notificación recurrente o un banner que vincula un
 * producto con uno de sus tipos de precio. Mientras esté activa y dentro de
 * sus fechas, los pedidos desde la app cobran ese precio, pero solo si es
 * MENOR que el que le tocaba al cliente (la promoción nunca sube un precio).
 *
 * El cálculo es siempre en el servidor: la app no puede pedir un precio.
 */
class PrecioPromocionService
{
    /** @var array<int, array|null> memo por request: producto_id => promoción */
    private array $cache = [];

    /**
     * La promoción vigente más barata del producto, o null.
     *
     * @return array{precio: float, tipo_precio_id: int, tipo_precio_nombre: string, origen: string, origen_id: int, titulo: string}|null
     */
    public function promocionVigente(int $productoId): ?array
    {
        if (array_key_exists($productoId, $this->cache)) {
            return $this->cache[$productoId];
        }

        $hoy = Carbon::today();
        $candidatas = [];

        $notificaciones = NotificacionRecurrente::query()
            ->where('producto_id', $productoId)
            ->whereNotNull('tipo_precio_id')
            ->where('activo', true)
            ->where(fn (Builder $q) => $q->whereNull('fecha_inicio')->orWhereDate('fecha_inicio', '<=', $hoy))
            ->where(fn (Builder $q) => $q->whereNull('fecha_fin')->orWhereDate('fecha_fin', '>=', $hoy))
            ->get(['id', 'titulo', 'tipo_precio_id']);
        foreach ($notificaciones as $n) {
            $candidatas[] = ['origen' => 'notificacion', 'origen_id' => $n->id, 'titulo' => $n->titulo, 'tipo_precio_id' => $n->tipo_precio_id];
        }

        $banners = BannerPublicitario::vigentes()
            ->where('producto_id', $productoId)
            ->whereNotNull('tipo_precio_id')
            ->get(['id', 'titulo', 'tipo_precio_id']);
        foreach ($banners as $b) {
            $candidatas[] = ['origen' => 'banner', 'origen_id' => $b->id, 'titulo' => $b->titulo, 'tipo_precio_id' => $b->tipo_precio_id];
        }

        if (empty($candidatas)) {
            return $this->cache[$productoId] = null;
        }

        // Precios activos de esos tipos, sin el de costo
        $precios = PrecioProducto::query()
            ->where('producto_id', $productoId)
            ->where('activo', true)
            ->whereIn('tipo_precio_id', array_unique(array_column($candidatas, 'tipo_precio_id')))
            ->whereHas('tipoPrecio', fn ($q) => $q->where('codigo', '!=', TipoPrecio::CODIGO_COSTO))
            ->with('tipoPrecio:id,nombre')
            ->get()
            ->keyBy('tipo_precio_id');

        $mejor = null;
        foreach ($candidatas as $c) {
            $precio = $precios->get($c['tipo_precio_id']);
            if (! $precio || (float) $precio->precio <= 0) {
                continue;
            }
            $valor = round((float) $precio->precio, 2);
            if ($mejor === null || $valor < $mejor['precio']) {
                $mejor = $c + ['precio' => $valor, 'tipo_precio_nombre' => $precio->tipoPrecio?->nombre ?? 'Promoción'];
            }
        }

        return $this->cache[$productoId] = $mejor;
    }

    /**
     * Todas las promociones con precio vigentes hoy, una por producto (la más barata).
     * Pocas filas: es para que la app marque los productos en promoción.
     *
     * @return array<int, array> producto_id => promoción
     */
    public function vigentes(): array
    {
        $hoy = Carbon::today();

        $ids = NotificacionRecurrente::query()
            ->whereNotNull('producto_id')
            ->whereNotNull('tipo_precio_id')
            ->where('activo', true)
            ->where(fn (Builder $q) => $q->whereNull('fecha_inicio')->orWhereDate('fecha_inicio', '<=', $hoy))
            ->where(fn (Builder $q) => $q->whereNull('fecha_fin')->orWhereDate('fecha_fin', '>=', $hoy))
            ->pluck('producto_id')
            ->merge(BannerPublicitario::vigentes()->whereNotNull('producto_id')->whereNotNull('tipo_precio_id')->pluck('producto_id'))
            ->unique();

        $resultado = [];
        foreach ($ids as $id) {
            if ($promo = $this->promocionVigente((int) $id)) {
                $resultado[(int) $id] = $promo;
            }
        }

        return $resultado;
    }

    /**
     * Precio a cobrar: el promocional si existe y es menor que el normal.
     *
     * @return array{precio: float, promocion: array|null} promocion es null si no se aplicó
     */
    public function aplicar(int $productoId, float $precioNormal): array
    {
        $promo = $this->promocionVigente($productoId);

        if ($promo && ($precioNormal <= 0 || $promo['precio'] < $precioNormal)) {
            return ['precio' => $promo['precio'], 'promocion' => $promo + ['precio_normal' => round($precioNormal, 2)]];
        }

        return ['precio' => $precioNormal, 'promocion' => null];
    }
}
