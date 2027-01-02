<?php

namespace App\Services\WhatsApp;

use App\Jobs\EnviarMensajesWhatsapp;
use App\Models\Cliente;
use App\Models\Empresa;
use App\Models\Entrega;
use App\Models\EntregaVentaConfirmacion;
use App\Models\MensajeWhatsapp;
use App\Models\Proforma;
use App\Models\Venta;
use App\Services\ImpresionService;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Avisos al cliente por la API oficial de WhatsApp (Meta Cloud API).
 *
 * Un fallo aquí nunca debe impedir que se registre la entrega.
 */
class WhatsAppService
{
    /** Una entrega registrada con más atraso que esto ya no se avisa: confundiría al cliente. */
    private const DIAS_MAXIMOS_ATRASO = 7;

    private const AVISO_POR_CONFIRMACION = [
        'COMPLETA' => 'entregado',
        'RECHAZADO' => 'rechazado',
        'CLIENTE_CERRADO' => 'no_encontrado',
        'NO_CONTACTADO' => 'no_encontrado',
    ];

    public static function activo(): bool
    {
        return (bool) config('services.whatsapp.enabled') && self::configurado();
    }

    public static function configurado(): bool
    {
        return filled(config('services.whatsapp.phone_number_id')) && filled(config('services.whatsapp.token'));
    }

    /** Pasa un teléfono al formato internacional sin «+», o null si no es un celular válido. */
    public static function normalizarTelefono(?string $telefono): ?string
    {
        $numero = preg_replace('/^00/', '', preg_replace('/\D/', '', (string) $telefono));

        return match (true) {
            (bool) preg_match('/^[67]\d{7}$/', $numero) => '591'.$numero,
            (bool) preg_match('/^591[67]\d{7}$/', $numero) => $numero,
            (bool) preg_match('/^55\d{2}9\d{8}$/', $numero) => $numero, // Brasil (Corumbá)
            default => null,
        };
    }

    public function avisarPedidoRecibido(Proforma $proforma): void
    {
        $this->despuesDeGuardar(function () use ($proforma) {
            $pedido = Proforma::with('cliente')->find($proforma->id);
            // Un borrador todavía no es un pedido: se avisa cuando pasa a pendiente
            if ($pedido?->estado !== Proforma::PENDIENTE) {
                return [];
            }

            return [$this->registrar('recibido', "recibido:{$pedido->id}", $pedido->cliente, [
                "#{$pedido->id}", self::monto($pedido->total),
            ])];
        });
    }

    /** El pedido (proforma) se convirtió en venta. Se dicen los dos números porque cambia. */
    public function avisarPedidoAceptado(Venta $venta): void
    {
        $this->despuesDeGuardar(function () use ($venta) {
            $venta = Venta::vigentes()->with('cliente')->find($venta->id);
            if (! $venta?->proforma_id) {
                return [];
            }

            return [$this->registrar('aceptado', "aceptado:{$venta->proforma_id}", $venta->cliente, [
                "#{$venta->proforma_id}", "#{$venta->id}", self::monto($venta->total),
            ], $venta->id)];
        });
    }

    public function avisarPedidoNoAceptado(Proforma $proforma): void
    {
        $this->despuesDeGuardar(function () use ($proforma) {
            $pedido = Proforma::with('cliente')->find($proforma->id);
            // Si ya era venta, el cliente recibió «aceptado»: anularla es otro caso. Y si lo anuló él, ya lo sabe
            if ($pedido?->estado !== Proforma::RECHAZADA || $pedido->venta()->exists() || $pedido->anuladaPorCliente()) {
                return [];
            }

            return [$this->registrar('no_aceptado', "no_aceptado:{$pedido->id}", $pedido->cliente, ["#{$pedido->id}"])];
        });
    }

    private static function monto($valor): string
    {
        return number_format((float) $valor, 2, ',', '.');
    }

    public function avisarEnCamino(Entrega $entrega): void
    {
        $this->despuesDeGuardar(function () use ($entrega) {
            $ventas = $entrega->ventas()->vigentes()->with('cliente')->get();

            return $ventas->map(fn (Venta $venta) => $this->registrar(
                'en_camino', "en_camino:{$entrega->id}:{$venta->id}", $venta->cliente, ["#{$venta->id}"], $venta->id, $entrega->id
            ))->all();
        });
    }

    public function avisarConfirmacion(EntregaVentaConfirmacion $confirmacion): void
    {
        $tipo = self::AVISO_POR_CONFIRMACION[$confirmacion->tipo_confirmacion] ?? null;
        if (! $tipo) {
            return;
        }

        $this->despuesDeGuardar(function () use ($confirmacion, $tipo) {
            // Una venta no entregada se anula y se vuelve a crear: igual corresponde avisar
            $venta = Venta::with('cliente')
                ->when($tipo === 'entregado', fn ($q) => $q->vigentes())
                ->find($confirmacion->venta_id);
            if (! $venta || ! $venta->requiere_envio) {
                return [];
            }

            $fecha = $venta->fecha_entrega_comprometida ?? $venta->created_at;
            if ($fecha && now()->subDays(self::DIAS_MAXIMOS_ATRASO)->startOfDay()->gt($fecha)) {
                return [];
            }

            if ($tipo !== 'entregado') {
                // Uno por día: puede haber otra visita otro día
                $clave = "{$tipo}:{$venta->id}:".now()->toDateString();

                return [$this->registrar($tipo, $clave, $venta->cliente, ["#{$venta->id}"], $venta->id, $confirmacion->entrega_id)];
            }

            $monto = self::monto($confirmacion->monto_aceptado ?? $venta->total);

            return [$this->registrar('entregado', "entregado:{$venta->id}", $venta->cliente, ["#{$venta->id}", $monto], $venta->id, $confirmacion->entrega_id)];
        });
    }

    /**
     * Espera al commit: así no se avisa algo que se revierte, y un error de base de datos
     * no arruina la transacción de la entrega.
     */
    private function despuesDeGuardar(callable $registrar): void
    {
        if (! self::activo()) {
            return;
        }

        DB::afterCommit(function () use ($registrar) {
            try {
                $ids = array_values(array_filter($registrar()));
                if ($ids) {
                    // Después de responder: el chofer no espera a WhatsApp y no hace falta una cola
                    EnviarMensajesWhatsapp::dispatchAfterResponse($ids);
                }
            } catch (\Throwable $e) {
                Log::error('WhatsApp: no se pudo preparar el aviso', ['error' => $e->getMessage()]);
            }
        });
    }

    /** Devuelve el id del mensaje por enviar, o null si no corresponde enviarlo. */
    private function registrar(string $tipo, string $clave, ?Cliente $cliente, array $datos, ?int $ventaId = null, ?int $entregaId = null): ?int
    {
        $numeroPrueba = config('services.whatsapp.numero_prueba');

        if (! $cliente || (blank($numeroPrueba) && ! $cliente->acepta_whatsapp)) {
            return null;
        }

        $telefono = self::normalizarTelefono(filled($numeroPrueba) ? $numeroPrueba : $cliente->telefono);
        $nombre = Str::title(Str::squish((string) $cliente->nombre)) ?: 'cliente';

        $mensaje = MensajeWhatsapp::createOrFirst(['clave' => $clave], [
            'tipo' => $tipo,
            'venta_id' => $ventaId,
            'entrega_id' => $entregaId,
            'cliente_id' => $cliente->id,
            'telefono' => $telefono,
            'plantilla' => config("services.whatsapp.plantillas.$tipo"),
            'parametros' => [$nombre, ...$datos],
            'estado' => $telefono ? 'pendiente' : 'fallido',
            'error' => $telefono ? null : 'El teléfono del cliente no es un celular válido',
        ]);

        return $mensaje->wasRecentlyCreated && $telefono ? $mensaje->id : null;
    }

    /** Envía y guarda el resultado. Devuelve false solo si no hubo conexión con WhatsApp. */
    public function enviar(MensajeWhatsapp $mensaje): bool
    {
        try {
            $r = $this->enviarConComprobante($mensaje)
                ?? $this->enviarPlantilla($mensaje->telefono, $mensaje->plantilla, $mensaje->parametros);
            $mensaje->update($r['wamid']
                ? ['estado' => 'enviado', 'wamid' => $r['wamid'], 'error' => null]
                : ['estado' => 'fallido', 'error' => $r['error']]);

            return true;
        } catch (ConnectionException $e) {
            // No se reintenta: si solo se perdió la respuesta, el cliente recibiría dos avisos
            $mensaje->update(['estado' => 'fallido', 'error' => 'Sin respuesta de WhatsApp']);

            return false;
        }
    }

    /**
     * Envía el aviso de entregado con su comprobante. Devuelve null si hay que enviarlo solo
     * con texto: el cliente recibe el aviso aunque falle el PDF o su plantilla no esté aprobada.
     *
     * @throws ConnectionException
     */
    private function enviarConComprobante(MensajeWhatsapp $mensaje): ?array
    {
        if ($mensaje->tipo !== 'entregado' || ! config('services.whatsapp.comprobante_pdf') || ! $mensaje->venta) {
            return null;
        }

        try {
            $documento = $this->subirComprobante($mensaje->venta);
        } catch (\Throwable $e) {
            Log::warning('WhatsApp: el aviso saldrá sin comprobante', [
                'venta_id' => $mensaje->venta_id, 'error' => $e->getMessage(),
            ]);

            return null;
        }

        $plantilla = config('services.whatsapp.plantillas.entregado_pdf');
        $r = $this->enviarPlantilla($mensaje->telefono, $plantilla, $mensaje->parametros, documento: $documento);

        // 132xxx: problema con la plantilla. Meta la rechazó, así que no hay riesgo de avisar dos veces.
        if (! $r['wamid'] && preg_match('/^132\d{3}\b/', $r['error'])) {
            Log::warning('WhatsApp: el aviso saldrá sin comprobante', [
                'venta_id' => $mensaje->venta_id, 'error' => $r['error'],
            ]);

            return null;
        }

        $mensaje->plantilla = $plantilla;

        return $r;
    }

    /**
     * Genera el ticket de la venta y lo sube a WhatsApp. Se usa el ticket y no la hoja A4
     * porque se lee bien en el celular y no muestra caja, almacén ni estado de logística.
     *
     * @return array{id: string, filename: string}
     */
    public function subirComprobante(Venta $venta): array
    {
        $venta->load([
            'detallesPagoVenta.tipoPago', 'confirmaciones.confirmadoPor', 'confirmaciones.tipoPago',
            'prestamoCliente', 'prestamoEvento', 'direccionCliente.localidad',
        ]);

        $impresion = app(ImpresionService::class);
        $pdf = Empresa::principal()?->es_farmacia
            ? $impresion->imprimirVentaFarmacia($venta, 'TICKET_80')
            : $impresion->imprimirVenta($venta, 'TICKET_80');

        $nombre = "comprobante-{$venta->id}.pdf";
        $respuesta = Http::withToken(config('services.whatsapp.token'))
            ->connectTimeout(5)
            ->timeout(30)
            ->attach('file', $pdf->output(), $nombre, ['Content-Type' => 'application/pdf'])
            ->post($this->url('media'), ['messaging_product' => 'whatsapp', 'type' => 'application/pdf']);

        $id = $respuesta->successful() ? $respuesta->json('id') : null;
        if (! $id) {
            throw new \RuntimeException('No se pudo subir el PDF: '.($respuesta->json('error.message') ?? $respuesta->status()));
        }

        return ['id' => (string) $id, 'filename' => $nombre];
    }

    private function url(string $recurso): string
    {
        return sprintf(
            'https://graph.facebook.com/%s/%s/%s',
            config('services.whatsapp.version'),
            config('services.whatsapp.phone_number_id'),
            $recurso,
        );
    }

    /**
     * @param  array{id: string, filename: string}|null  $documento
     * @return array{wamid: ?string, error: ?string}
     *
     * @throws ConnectionException
     */
    public function enviarPlantilla(string $telefono, string $plantilla, array $parametros, ?string $idioma = null, ?array $documento = null): array
    {
        $template = [
            'name' => $plantilla,
            'language' => ['code' => $idioma ?? config('services.whatsapp.idioma')],
        ];
        if ($documento) {
            $template['components'][] = [
                'type' => 'header',
                'parameters' => [['type' => 'document', 'document' => $documento]],
            ];
        }
        if ($parametros) {
            $template['components'][] = [
                'type' => 'body',
                'parameters' => array_map(fn ($texto) => ['type' => 'text', 'text' => (string) $texto], $parametros),
            ];
        }

        $respuesta = Http::withToken(config('services.whatsapp.token'))
            ->connectTimeout(5)
            ->timeout(15)
            ->post($this->url('messages'), [
                'messaging_product' => 'whatsapp',
                'recipient_type' => 'individual',
                'to' => $telefono,
                'type' => 'template',
                'template' => $template,
            ]);

        $wamid = $respuesta->successful() ? $respuesta->json('messages.0.id') : null;

        return [
            'wamid' => $wamid,
            'error' => $wamid ? null : trim(sprintf(
                '%s %s',
                $respuesta->json('error.code') ?? 'HTTP '.$respuesta->status(),
                $respuesta->json('error.message') ?? 'Respuesta inesperada de WhatsApp',
            )),
        ];
    }
}
