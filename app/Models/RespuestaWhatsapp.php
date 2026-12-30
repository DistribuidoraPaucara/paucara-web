<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RespuestaWhatsapp extends Model
{
    protected $table = 'respuestas_whatsapp';

    protected $fillable = [
        'wamid', 'remitente', 'telefono', 'nombre', 'cliente_id', 'mensaje_whatsapp_id',
        'texto', 'recibido_en', 'atendido_en', 'atendido_por',
    ];

    protected function casts(): array
    {
        return ['recibido_en' => 'datetime', 'atendido_en' => 'datetime'];
    }

    public function cliente()
    {
        return $this->belongsTo(Cliente::class);
    }

    public function mensaje()
    {
        return $this->belongsTo(MensajeWhatsapp::class, 'mensaje_whatsapp_id');
    }

    public function atendidoPor()
    {
        return $this->belongsTo(User::class, 'atendido_por');
    }
}
