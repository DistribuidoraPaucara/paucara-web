<?php

namespace App\Events;

use App\Models\DevolucionProveedor;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class DevolucionProveedorRegistrada
{
    use Dispatchable, SerializesModels;

    public DevolucionProveedor $devolucion;

    public function __construct(DevolucionProveedor $devolucion)
    {
        $this->devolucion = $devolucion;
        // Una notificación nunca debe impedir registrar/anular la devolución
        try {
            $this->devolucion->load([
                'prestamoProveedor',
                'prestamoProveedor.creador',
                'registradoPor',
                'detalles.prestable'
            ]);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('No se pudieron cargar datos de la notificación de devolución', ['error' => $e->getMessage()]);
        }
    }
}
