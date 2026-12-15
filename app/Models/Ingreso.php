<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Ingreso manual de caja (contraparte de Egreso).
 */
class Ingreso extends Model
{
    protected $fillable = [
        'numero',
        'tipo_operacion_caja_id',
        'estado_documento_id',
        'usuario_id',
        'fecha',
        'descripcion',
        'total',
        'total_efectivo',
        'total_transferencia',
        'observaciones',
    ];

    protected $casts = [
        'fecha'               => 'date',
        'total'               => 'decimal:2',
        'total_efectivo'      => 'decimal:2',
        'total_transferencia' => 'decimal:2',
    ];

    public function tipoOperacion(): BelongsTo
    {
        return $this->belongsTo(TipoOperacionCaja::class, 'tipo_operacion_caja_id');
    }

    public function estadoDocumento(): BelongsTo
    {
        return $this->belongsTo(EstadoDocumento::class, 'estado_documento_id');
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'usuario_id');
    }

    public function detalles(): HasMany
    {
        return $this->hasMany(DetalleIngreso::class, 'ingreso_id');
    }

    public function movimientosCaja(): HasMany
    {
        return $this->hasMany(MovimientoCaja::class, 'ingreso_id');
    }
}
