<?php

namespace App\Observers;

use App\Models\Venta;
use App\Services\WebSocket\VentaWebSocketService;
use Illuminate\Support\Facades\DB;

/**
 * Avisa a la app, sin mostrar notificación, que recargue una venta nueva o cuyo pago o entrega cambió.
 */
class AvisoVentaActualizadaObserver
{
    public function __construct(private VentaWebSocketService $webSocket) {}

    public function created(Venta $venta): void
    {
        $this->avisar($venta);
    }

    public function updated(Venta $venta): void
    {
        // Recién creada: created() ya avisa, y los montos se ajustan en la misma transacción
        if (! $venta->wasRecentlyCreated && $venta->wasChanged(['estado_pago', 'monto_pagado', 'estado_logistico_id'])) {
            $this->avisar($venta);
        }
    }

    /** Tras el commit: la app recarga la venta al recibir el aviso. */
    private function avisar(Venta $venta): void
    {
        DB::afterCommit(fn () => $this->webSocket->notifyActualizada($venta));
    }
}
