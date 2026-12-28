<?php

namespace App\Jobs;

use App\Models\MensajeWhatsapp;
use App\Services\WhatsApp\WhatsAppService;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Support\Facades\Log;

class EnviarMensajesWhatsapp
{
    use Dispatchable;

    /** @param int[] $ids */
    public function __construct(public array $ids) {}

    public function handle(WhatsAppService $whatsapp): void
    {
        set_time_limit(300);

        try {
            $sinConexion = 0;
            foreach (MensajeWhatsapp::whereIn('id', $this->ids)->where('estado', 'pendiente')->orderBy('id')->get() as $mensaje) {
                $sinConexion = $whatsapp->enviar($mensaje) ? 0 : $sinConexion + 1;

                if ($sinConexion === 2) {
                    // WhatsApp no responde: no tener ocupado el servidor con los demás
                    MensajeWhatsapp::whereIn('id', $this->ids)->where('estado', 'pendiente')
                        ->update(['estado' => 'fallido', 'error' => 'No se intentó: sin conexión con WhatsApp']);
                    break;
                }
            }
        } catch (\Throwable $e) {
            Log::error('WhatsApp: error al enviar los avisos', ['error' => $e->getMessage()]);
        }
    }
}
