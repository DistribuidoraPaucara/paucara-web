<?php

namespace App\Events;

use App\Models\DevolucionProveedor;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class DevolucionProveedorAnulada
{
    use Dispatchable, SerializesModels;

    public DevolucionProveedor $devolucion;
    public ?string $razon;

    public function __construct(DevolucionProveedor $devolucion, ?string $razon = null)
    {
        $this->devolucion = $devolucion;
        $this->razon = $razon;
        // Una notificación nunca debe impedir registrar/anular la devolución
        try {
            $this->devolucion->load([
                'prestamoProveedor',
                'prestamoProveedor.creador',
                'anuladoPor',
                'detalles.prestable'
            ]);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('No se pudieron cargar datos de la notificación de devolución', ['error' => $e->getMessage()]);
        }
    }
}
