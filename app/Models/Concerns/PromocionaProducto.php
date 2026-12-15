<?php

namespace App\Models\Concerns;

use App\Models\PrecioProducto;
use App\Models\Producto;
use App\Models\TipoPrecio;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Para modelos que pueden promocionar un producto o combo con uno de sus
 * tipos de precio (notificaciones recurrentes y banners).
 *
 * El precio se lee en vivo: si cambia el precio del producto, la promoción
 * muestra el nuevo. Nunca se publica el precio de costo.
 */
trait PromocionaProducto
{
    public function producto(): BelongsTo
    {
        return $this->belongsTo(Producto::class, 'producto_id');
    }

    public function tipoPrecio(): BelongsTo
    {
        return $this->belongsTo(TipoPrecio::class, 'tipo_precio_id');
    }

    /**
     * Datos de la promoción para la app y la web, o null si no promociona nada.
     *
     * @return array{producto_id:int, nombre:string, es_combo:bool, imagen_url:?string, precio:?float, tipo_precio:?string}|null
     */
    public function datosPromocion(): ?array
    {
        if (! $this->producto_id) {
            return null;
        }

        $producto = $this->relationLoaded('producto') ? $this->producto : $this->producto()->first();
        if (! $producto || ! $producto->activo) {
            return null;
        }

        $precio = null;
        $tipoNombre = null;
        if ($this->tipo_precio_id) {
            $tipo = $this->relationLoaded('tipoPrecio') ? $this->tipoPrecio : $this->tipoPrecio()->first();
            if ($tipo && $tipo->codigo !== TipoPrecio::CODIGO_COSTO) {
                $valor = PrecioProducto::where('producto_id', $producto->id)
                    ->where('tipo_precio_id', $tipo->id)
                    ->where('activo', true)
                    ->value('precio');
                if ($valor !== null) {
                    $precio = round((float) $valor, 2);
                    $tipoNombre = $tipo->nombre;
                }
            }
        }

        $imagen = $producto->imagenes()->orderByDesc('es_principal')->orderBy('orden')->value('url');

        return [
            'producto_id' => $producto->id,
            'nombre' => $producto->nombre,
            'es_combo' => (bool) $producto->es_combo,
            'imagen_url' => $imagen,
            'precio' => $precio,
            'tipo_precio' => $tipoNombre,
        ];
    }
}
