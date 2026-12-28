<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MensajeWhatsapp;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** Meta avisa aquí si cada mensaje llegó, se leyó o falló. */
class WhatsAppWebhookController extends Controller
{
    private const ESTADOS = ['sent' => 'enviado', 'delivered' => 'entregado', 'read' => 'leido', 'failed' => 'fallido'];

    /** Meta puede mandar los avisos desordenados: un estado solo reemplaza a los anteriores. */
    private const ANTERIORES = [
        'enviado' => ['pendiente'],
        'entregado' => ['pendiente', 'enviado'],
        'leido' => ['pendiente', 'enviado', 'entregado'],
        'fallido' => ['pendiente', 'enviado'],
    ];

    public function verificar(Request $request): Response
    {
        $token = (string) config('services.whatsapp.verify_token');

        // PHP cambia los puntos de hub.mode por guiones bajos
        abort_unless(
            $token !== '' && $request->query('hub_mode') === 'subscribe'
                && hash_equals($token, (string) $request->query('hub_verify_token')),
            403
        );

        return response((string) $request->query('hub_challenge'), 200)->header('Content-Type', 'text/plain');
    }

    public function recibir(Request $request): Response
    {
        $secreto = (string) config('services.whatsapp.app_secret');
        $firma = 'sha256='.hash_hmac('sha256', $request->getContent(), $secreto);
        abort_unless($secreto !== '' && hash_equals($firma, (string) $request->header('X-Hub-Signature-256')), 403);

        foreach ((array) $request->input('entry.*.changes.*.value.statuses.*') as $aviso) {
            $estado = self::ESTADOS[$aviso['status'] ?? ''] ?? null;
            if (! $estado || empty($aviso['id'])) {
                continue;
            }

            $error = $aviso['errors'][0] ?? null;
            MensajeWhatsapp::where('wamid', $aviso['id'])
                ->whereIn('estado', self::ANTERIORES[$estado])
                ->update([
                    'estado' => $estado,
                    'error' => $error
                        ? trim(($error['code'] ?? '').' '.($error['error_data']['details'] ?? $error['title'] ?? ''))
                        : null,
                ]);
        }

        return response('', 200);
    }
}
