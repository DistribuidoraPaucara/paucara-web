<?php

namespace App\Services\WebSocket;

/**
 * Notificaciones WebSocket de compras: aviso de "nuevo stock disponible".
 * El contenido (sin cantidades ni nº de compra) lo arma CompraNotificationService::aviso().
 */
class CompraWebSocketService extends BaseWebSocketService
{
    /**
     * @param array $data    titulo, mensaje, productos
     * @param int[] $userIds destinatarios (internos + clientes)
     */
    public function notifyCompleted(array $data, array $userIds): bool
    {
        $userIds = array_values(array_unique($userIds));

        return empty($userIds)
            || $this->notifyMultiChannel('stock.disponible', $data, $userIds);
    }
}
