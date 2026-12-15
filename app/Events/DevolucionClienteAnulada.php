<?php

namespace App\Events;

use App\Models\DevolucionCliente;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class DevolucionClienteAnulada
{
    use Dispatchable, SerializesModels;

    public DevolucionCliente $devolucion;
    public ?string $razon;

    public function __construct(DevolucionCliente $devolucion, ?string $razon = null)
    {
        $this->devolucion = $devolucion;
        $this->razon = $razon;
        // Una notificación nunca debe impedir registrar/anular la devolución
        try {
            $this->devolucion->load([
                'prestamoCliente',
                'prestamoCliente.cliente',
                'prestamoCliente.creador',
                'anuladoPor',
                'detalles.prestable'
            ]);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('No se pudieron cargar datos de la notificación de devolución', ['error' => $e->getMessage()]);
        }
    }
}
