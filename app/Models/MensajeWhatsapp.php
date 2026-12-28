<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MensajeWhatsapp extends Model
{
    protected $table = 'mensajes_whatsapp';

    protected $fillable = [
        'clave', 'tipo', 'venta_id', 'entrega_id', 'cliente_id', 'telefono',
        'plantilla', 'parametros', 'estado', 'wamid', 'error',
    ];

    protected function casts(): array
    {
        return ['parametros' => 'array'];
    }

    public function venta()
    {
        return $this->belongsTo(Venta::class);
    }
}
