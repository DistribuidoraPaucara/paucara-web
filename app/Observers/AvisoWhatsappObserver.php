<?php

namespace App\Observers;

use App\Models\Entrega;
use App\Models\EntregaVentaConfirmacion;
use App\Models\EstadoLogistica;
use App\Services\WhatsApp\WhatsAppService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Log;

/**
 * Avisa al cliente cuando su pedido sale a entrega y cuando se entrega.
 *
 * Observa los modelos y no los eventos, porque hay varias rutas que cambian el estado
 * o crean la confirmación y no todas disparan el mismo evento.
 */
class AvisoWhatsappObserver
{
    public function __construct(private WhatsAppService $whatsapp) {}

    public function updated(Model $entrega): void
    {
        if (! $entrega instanceof Entrega || ! WhatsAppService::activo()
            || ! $entrega->wasChanged(['estado', 'estado_entrega_id'])) {
            return;
        }

        $this->sinInterrumpir(function () use ($entrega) {
            $estado = $entrega->wasChanged('estado')
                ? $entrega->estado
                : EstadoLogistica::find($entrega->estado_entrega_id)?->codigo;

            if (in_array($estado, [Entrega::ESTADO_EN_TRANSITO, Entrega::ESTADO_EN_CAMINO], true)) {
                $this->whatsapp->avisarEnCamino($entrega);
            }
        });
    }

    public function created(Model $confirmacion): void
    {
        if ($confirmacion instanceof EntregaVentaConfirmacion) {
            $this->sinInterrumpir(fn () => $this->whatsapp->avisarEntregado($confirmacion));
        }
    }

    private function sinInterrumpir(callable $accion): void
    {
        try {
            $accion();
        } catch (\Throwable $e) {
            Log::error('WhatsApp: no se pudo avisar al cliente', ['error' => $e->getMessage()]);
        }
    }
}
