<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Cliente;
use App\Models\MensajeWhatsapp;
use App\Models\RespuestaWhatsapp;
use App\Services\WhatsApp\WhatsAppService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/** Meta avisa aquí si cada mensaje llegó, se leyó o falló, y lo que responden los clientes. */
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

    private const ARCHIVOS = [
        'image' => '[Imagen]', 'video' => '[Video]', 'audio' => '[Audio]', 'document' => '[Documento]', 'sticker' => '[Sticker]',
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

        foreach ((array) $request->input('entry.*.changes.*.value') as $valor) {
            foreach ($valor['messages'] ?? [] as $entrante) {
                $this->guardarRespuesta($entrante, $valor['contacts'] ?? []);
            }
        }

        return response('', 200);
    }

    private function guardarRespuesta(array $entrante, array $contactos): void
    {
        $telefono = $entrante['from'] ?? null; // Falta si la persona usa nombre de usuario
        $remitente = $entrante['from_user_id'] ?? $telefono;
        // Una reacción (👍) no necesita que nadie la atienda
        if (empty($entrante['id']) || ! $remitente || ($entrante['type'] ?? null) === 'reaction') {
            return;
        }

        $contacto = collect($contactos)->first(fn ($c) => in_array($remitente, [$c['user_id'] ?? null, $c['wa_id'] ?? null], true));
        $citado = $entrante['context']['id'] ?? null;
        $aviso = ($citado ? MensajeWhatsapp::where('wamid', $citado)->first() : null)
            ?? ($telefono ? MensajeWhatsapp::where('telefono', $telefono)->whereNotNull('wamid')->latest('id')->first() : null);

        RespuestaWhatsapp::createOrFirst(['wamid' => $entrante['id']], [
            'remitente' => $remitente,
            'telefono' => $telefono,
            'nombre' => Str::limit($contacto['profile']['name'] ?? '', 200, '') ?: null,
            'cliente_id' => $aviso?->cliente_id ?? $this->buscarCliente($telefono),
            'mensaje_whatsapp_id' => $aviso?->id,
            'texto' => $this->leerTexto($entrante),
            'recibido_en' => Carbon::createFromTimestamp((int) ($entrante['timestamp'] ?? time()), config('app.timezone')),
        ]);
    }

    private function buscarCliente(?string $telefono): ?int
    {
        if (! $telefono) {
            return null;
        }

        // Las fichas guardan el teléfono con o sin código de país
        return Cliente::whereRaw("regexp_replace(telefono, '\\D', '', 'g') like ?", ['%'.substr($telefono, -8)])
            ->get(['id', 'telefono'])
            ->first(fn (Cliente $c) => WhatsAppService::normalizarTelefono($c->telefono) === $telefono)?->id;
    }

    private function leerTexto(array $m): string
    {
        $tipo = $m['type'] ?? '';
        $contenido = $m[$tipo] ?? [];

        // shortcut: los archivos no se descargan, solo se anota que llegaron; agregarlo si hace falta verlos
        return match ($tipo) {
            'text' => $contenido['body'] ?? '',
            'button' => $contenido['text'] ?? '',
            'interactive' => $contenido['button_reply']['title'] ?? $contenido['list_reply']['title'] ?? '[Respuesta]',
            'location' => 'Ubicación: https://www.google.com/maps?q='.($contenido['latitude'] ?? '').','.($contenido['longitude'] ?? ''),
            'image', 'video', 'audio', 'document', 'sticker' => trim(self::ARCHIVOS[$tipo].' '.($contenido['caption'] ?? '')),
            default => '[Mensaje de un tipo no compatible]',
        };
    }
}
