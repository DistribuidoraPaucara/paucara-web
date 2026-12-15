<?php

namespace App\Events;

use App\Models\DevolucionCliente;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class DevolucionClienteRegistrada
{
    use Dispatchable, SerializesModels;

    public DevolucionCliente $devolucion;

    public function __construct(DevolucionCliente $devolucion)
    {
        $this->devolucion = $devolucion;
        // Una notificación nunca debe impedir registrar/anular la devolución
        try {
            $this->devolucion->load([
                'prestamoCliente',
                'prestamoCliente.cliente',
                'prestamoCliente.creador',
                'registradoPor',
                'detalles.prestable'
            ]);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('No se pudieron cargar datos de la notificación de devolución', ['error' => $e->getMessage()]);
        }
    }
}
