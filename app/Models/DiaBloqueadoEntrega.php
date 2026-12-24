<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Bloqueo de entregas: un rango de fechas o un día fijo de la semana.
 */
class DiaBloqueadoEntrega extends Model
{
    protected $table = 'dias_bloqueados_entrega';

    protected $fillable = ['dia_semana', 'fecha_inicio', 'fecha_fin', 'motivo', 'user_id'];

    protected function casts(): array
    {
        return [
            'dia_semana'   => 'integer',
            'fecha_inicio' => 'date',
            'fecha_fin'    => 'date',
        ];
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
