<?php

namespace App\Events;

use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Las métricas se envían al servidor Node (socket.io) mediante el listener
 * BroadcastDashboardMetrics → DashboardWebSocketService ('dashboard.metrics-updated').
 * No implementa ShouldBroadcast: el driver Pusher apuntaba al servidor Node, que no
 * expone /api/apps/{app}/events, y al fallar (cola sync) impedía ejecutar el listener.
 */
class DashboardMetricsUpdated
{
    use Dispatchable, SerializesModels;

    public array $metricas;
    public string $periodo;

    public function __construct(array $metricas, string $periodo = 'mes_actual')
    {
        $this->metricas = $metricas;
        $this->periodo = $periodo;
    }

}
