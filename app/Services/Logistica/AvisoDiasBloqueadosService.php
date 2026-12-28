<?php

namespace App\Services\Logistica;

use App\Models\User;
use App\Services\Firebase\FirebaseNotificationService;
use App\Services\Notifications\DatabaseNotificationService;
use App\Services\WebSocket\NotificacionRecurrenteWebSocketService;
use Illuminate\Support\Facades\Log;

/**
 * Avisa que un día se bloqueó o se liberó para entregas.
 *
 * Usa el mismo evento y tipo que las notificaciones recurrentes, que la web y la
 * app ya muestran: tiempo real (socket), campana/historial y push al celular.
 */
class AvisoDiasBloqueadosService
{
    /** Roles a los que se puede avisar */
    public const ROLES = ['cliente', 'preventista', 'chofer', 'cajero', 'manager'];

    public function __construct(
        private NotificacionRecurrenteWebSocketService $socket,
        private DatabaseNotificationService $bandeja,
        private FirebaseNotificationService $firebase,
    ) {}

    /**
     * Usuarios activos con alguno de esos roles, sin repetir.
     *
     * @param  string[]  $roles
     * @return int[]
     */
    public function destinatarios(array $roles): array
    {
        return User::where('activo', true)
            ->whereHas('roles', fn ($q) => $q->whereIn('name', [...$roles, ...array_map('ucfirst', $roles)]))
            ->pluck('id')
            ->all();
    }

    /** @param int[] $userIds */
    public function enviar(array $userIds, string $titulo, string $descripcion): void
    {
        if (empty($userIds)) {
            return;
        }

        // Cada canal por separado: que falle uno no impide los otros
        $canales = [
            'socket' => fn () => $this->socket->notifyMultiChannel('notificacion-recurrente-emitida', [
                'id'          => time(), // la app exige un id entero para mostrarla
                'titulo'      => $titulo,
                'descripcion' => $descripcion,
                'tipo'        => 'informativo',
                'imagen_url'  => null,
                'enviada_en'  => now()->toIso8601String(),
            ], $userIds),
            'bandeja' => fn () => $this->bandeja->createBulk($userIds, 'recurrente.informativo', [
                'titulo'      => $titulo,
                'descripcion' => $descripcion,
            ]),
            // realtime: con la app abierta ya se mostró por el socket y no se repite
            'push' => fn () => $this->firebase->enviarAUsuarios($userIds, $titulo, $descripcion, [
                'tipo'     => 'dia_bloqueado',
                'realtime' => 'true',
            ], 'notificaciones_recurrentes'),
        ];

        foreach ($canales as $canal => $enviar) {
            try {
                $enviar();
            } catch (\Throwable $e) {
                Log::error('No se pudo enviar el aviso de días bloqueados', ['canal' => $canal, 'error' => $e->getMessage()]);
            }
        }
    }
}
