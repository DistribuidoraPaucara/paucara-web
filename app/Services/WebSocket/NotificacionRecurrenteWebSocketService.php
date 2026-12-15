<?php
namespace App\Services\WebSocket;

use Illuminate\Support\Facades\Log;

class NotificacionRecurrenteWebSocketService extends BaseWebSocketService
{
    /**
     * Avisa en tiempo real que se emitió una notificación recurrente.
     *
     * Usa el endpoint dedicado del servidor socket, que ya filtra por roles
     * (o envía a todos si no hay roles) en una sola petición. Antes, sin roles
     * se llamaba a "notify/broadcast", que el servidor no tiene (404).
     */
    public function notifyEmitida($notificacion): bool
    {
        if (!$notificacion->relationLoaded('roles')) {
            $notificacion->load('roles');
        }

        $roleNames = $notificacion->roles->pluck('name')->values()->all();

        Log::info('📢 Notificación recurrente al WebSocket', [
            'notificacion_id' => $notificacion->id,
            'roles' => $roleNames ?: 'todos',
        ]);

        return $this->send('notify/notificacion-recurrente-emitida', [
            'event' => 'notificacion-recurrente-emitida',
            'data' => [
                'id' => $notificacion->id,
                'titulo' => $notificacion->titulo,
                'descripcion' => $notificacion->descripcion,
                'tipo' => $notificacion->tipo,
                'imagen_url' => $notificacion->imagen_url,
                'total_enviadas' => $notificacion->total_enviadas,
                'vistas' => $notificacion->vistas,
                'roles' => $roleNames,
                'enviada_en' => now()->toIso8601String(),
            ],
            'timestamp' => now()->toIso8601String(),
        ]);
    }
}
