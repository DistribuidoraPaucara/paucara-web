<?php

namespace App\Services\Notifications;

use App\Models\DevolucionCliente;
use App\Models\DevolucionEvento;
use App\Models\DevolucionProveedor;
use App\Models\PrestamoCliente;
use App\Models\PrestamoEvento;
use App\Models\PrestamoProveedor;
use App\Services\WebSocket\PrestamoWebSocketService;
use Illuminate\Support\Facades\Log;

/**
 * Notificaciones de préstamos de prestables y sus devoluciones.
 *
 * Los textos y destinatarios los arma PrestamoAvisos; aquí solo se guardan
 * en la bandeja (BD) y se emiten por WebSocket con el mismo contenido.
 */
class PrestamoNotificationService
{
    public function __construct(
        protected DatabaseNotificationService $dbNotificationService,
        protected PrestamoWebSocketService $wsService
    ) {
    }

    // Préstamos ────────────────────────────────────────────────

    public function notifyPrestamoClienteCreated(PrestamoCliente $prestamo): bool
    {
        return $this->enviar(PrestamoAvisos::prestamoCreado('cliente', $prestamo));
    }

    public function notifyPrestamoEventoCreated(PrestamoEvento $prestamo): bool
    {
        return $this->enviar(PrestamoAvisos::prestamoCreado('evento', $prestamo));
    }

    public function notifyPrestamoProveedorCreated(PrestamoProveedor $prestamo): bool
    {
        return $this->enviar(PrestamoAvisos::prestamoCreado('proveedor', $prestamo));
    }

    public function notifyPrestamoClienteAnulado(PrestamoCliente $prestamo, ?string $razonAnulacion = null): bool
    {
        return $this->enviar(PrestamoAvisos::prestamoAnulado('cliente', $prestamo, $razonAnulacion));
    }

    public function notifyPrestamoEventoAnulado(PrestamoEvento $prestamo, ?string $razonAnulacion = null): bool
    {
        return $this->enviar(PrestamoAvisos::prestamoAnulado('evento', $prestamo, $razonAnulacion));
    }

    public function notifyPrestamoProveedorAnulado(PrestamoProveedor $prestamo, ?string $razonAnulacion = null): bool
    {
        return $this->enviar(PrestamoAvisos::prestamoAnulado('proveedor', $prestamo, $razonAnulacion));
    }

    // Devoluciones ─────────────────────────────────────────────

    public function notifyDevolucionClienteRegistrada(DevolucionCliente $devolucion): bool
    {
        return $this->enviar(PrestamoAvisos::devolucionRegistrada('cliente', $devolucion));
    }

    public function notifyDevolucionEventoRegistrada(DevolucionEvento $devolucion): bool
    {
        return $this->enviar(PrestamoAvisos::devolucionRegistrada('evento', $devolucion));
    }

    public function notifyDevolucionProveedorRegistrada(DevolucionProveedor $devolucion): bool
    {
        return $this->enviar(PrestamoAvisos::devolucionRegistrada('proveedor', $devolucion));
    }

    public function notifyDevolucionClienteAnulada(DevolucionCliente $devolucion, ?string $razonAnulacion = null): bool
    {
        return $this->enviar(PrestamoAvisos::devolucionAnulada('cliente', $devolucion, $razonAnulacion));
    }

    public function notifyDevolucionEventoAnulada(DevolucionEvento $devolucion, ?string $razonAnulacion = null): bool
    {
        return $this->enviar(PrestamoAvisos::devolucionAnulada('evento', $devolucion, $razonAnulacion));
    }

    public function notifyDevolucionProveedorAnulada(DevolucionProveedor $devolucion, ?string $razonAnulacion = null): bool
    {
        return $this->enviar(PrestamoAvisos::devolucionAnulada('proveedor', $devolucion, $razonAnulacion));
    }

    /**
     * Guarda el aviso en la bandeja y lo emite en tiempo real.
     * El WebSocket va a los usuarios puntuales y a las salas de staff.
     *
     * @param array{event:string, data:array, user_ids:array} $aviso
     */
    private function enviar(array $aviso): bool
    {
        $userIds = PrestamoAvisos::usuariosActivos($aviso['user_ids']);

        $this->dbNotificationService->create($userIds, $aviso['event'], $aviso['data']);

        Log::info('📢 Aviso de préstamo', [
            'event'    => $aviso['event'],
            'titulo'   => $aviso['data']['titulo'] ?? null,
            'mensaje'  => $aviso['data']['mensaje'] ?? null,
            'user_ids' => $userIds,
        ]);

        // El socket emite una sola vez por conexión aunque el usuario esté en varias salas
        return $this->wsService->notifyMultiChannel(
            $aviso['event'],
            $aviso['data'],
            $userIds,
            PrestamoAvisos::ROLES_STAFF
        );
    }
}
