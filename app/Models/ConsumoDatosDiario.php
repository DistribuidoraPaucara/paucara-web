<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Consumo de internet de la app móvil en un teléfono durante un día (bytes).
 */
class ConsumoDatosDiario extends Model
{
    protected $table = 'consumo_datos_diario';

    protected $fillable = [
        'dispositivo_id',
        'user_id',
        'fecha',
        'movil_bytes',
        'wifi_bytes',
        'bajada_bytes',
        'subida_bytes',
        'movil_confiable',
        'modelo',
        'app_version',
        'reportado_at',
    ];

    protected function casts(): array
    {
        return [
            'fecha'           => 'date',
            'movil_bytes'     => 'integer',
            'wifi_bytes'      => 'integer',
            'bajada_bytes'    => 'integer',
            'subida_bytes'    => 'integer',
            'movil_confiable' => 'boolean',
            'reportado_at'    => 'datetime',
        ];
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
