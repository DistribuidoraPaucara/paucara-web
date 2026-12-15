<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DetalleIngreso extends Model
{
    protected $fillable = [
        'ingreso_id',
        'tipo_operacion_caja_id',
        'concepto',
        'monto_efectivo',
        'monto_transferencia',
        'subtotal',
    ];

    protected $casts = [
        'monto_efectivo'      => 'decimal:2',
        'monto_transferencia' => 'decimal:2',
        'subtotal'            => 'decimal:2',
    ];

    public function ingreso(): BelongsTo
    {
        return $this->belongsTo(Ingreso::class, 'ingreso_id');
    }

    public function tipoOperacion(): BelongsTo
    {
        return $this->belongsTo(TipoOperacionCaja::class, 'tipo_operacion_caja_id');
    }
}
