<?php

namespace App\Services\WebSocket;

/**
 * WebSocket de préstamos y devoluciones de prestables.
 *
 * Los textos, datos y destinatarios los arma App\Services\Notifications\PrestamoAvisos;
 * PrestamoNotificationService los emite con notifyMultiChannel() de la clase base.
 */
class PrestamoWebSocketService extends BaseWebSocketService
{
}
