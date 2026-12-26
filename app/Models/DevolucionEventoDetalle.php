<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOneThrough;
use Illuminate\Database\Eloquent\Relations\HasMany;

class DevolucionEventoDetalle extends Model
{
    protected $table = 'devolucion_evento_detalle';

    protected $fillable = [
        'devolucion_evento_id',
        'prestamo_evento_detalle_id',
        'cantidad_devuelta',
        'cantidad_dañada_parcial',
        'cantidad_dañada_total',
        'monto_cobrado_daño',
        'monto_garantia_devuelta',
    ];

    protected $casts = [
        'monto_cobrado_daño' => 'decimal:2',
        'monto_garantia_devuelta' => 'decimal:2',
    ];

    public function devolucionEvento(): BelongsTo
    {
        return $this->belongsTo(DevolucionEvento::class, 'devolucion_evento_id');
    }

    /** Alias usado por la impresión (igual que en devoluciones de clientes). */
    public function devolucion(): BelongsTo
    {
        return $this->devolucionEvento();
    }

    public function prestamoEventoDetalle(): BelongsTo
    {
        return $this->belongsTo(PrestamoEventoDetalle::class, 'prestamo_evento_detalle_id');
    }

    public function devolucionesAlmacenes(): HasMany
    {
        return $this->hasMany(DevolucionEventoDetalleAlmacen::class, 'devolucion_evento_detalle_id');
    }

    /** Prestable de la línea prestada (usado por las notificaciones). */
    public function prestable(): HasOneThrough
    {
        return $this->hasOneThrough(Prestable::class, PrestamoEventoDetalle::class, 'id', 'id', 'prestamo_evento_detalle_id', 'prestable_id');
    }
}
