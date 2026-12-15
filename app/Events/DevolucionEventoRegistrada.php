<?php

namespace App\Events;

use App\Models\DevolucionEvento;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class DevolucionEventoRegistrada
{
    use Dispatchable, SerializesModels;

    public DevolucionEvento $devolucion;

    public function __construct(DevolucionEvento $devolucion)
    {
        $this->devolucion = $devolucion;
        // Una notificación nunca debe impedir registrar/anular la devolución
        try {
            $this->devolucion->load([
                'prestamoEvento',
                'prestamoEvento.creador',
                'registradoPor',
                'detalles.prestable'
            ]);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('No se pudieron cargar datos de la notificación de devolución', ['error' => $e->getMessage()]);
        }
    }
}
