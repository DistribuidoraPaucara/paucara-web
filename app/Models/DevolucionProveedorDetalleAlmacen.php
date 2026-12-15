<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Parte de una devolución a proveedor que sale de un almacén concreto. */
class DevolucionProveedorDetalleAlmacen extends Model
{
    protected $table = 'devolucion_proveedor_detalle_almacenes';

    protected $fillable = [
        'devolucion_proveedor_detalle_id',
        'almacenes_prestables_id',
        'cantidad_devuelta',
        'cantidad_dañada_total',
    ];

    protected $casts = [
        'cantidad_devuelta' => 'integer',
        'cantidad_dañada_total' => 'integer',
    ];

    public function detalle(): BelongsTo
    {
        return $this->belongsTo(DevolucionProveedorDetalle::class, 'devolucion_proveedor_detalle_id');
    }

    public function almacen(): BelongsTo
    {
        return $this->belongsTo(AlmacenPrestable::class, 'almacenes_prestables_id');
    }
}
