<?php

namespace App\Observers;

use App\Events\ProformaRechazada;
use App\Models\Entrega;
use App\Models\EntregaVentaConfirmacion;
use App\Models\EstadoLogistica;
use App\Models\Proforma;
use App\Models\Venta;
use App\Services\WhatsApp\WhatsAppService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Log;

/**
 * Avisa al cliente cuando se recibe y se acepta su pedido, cuando sale a entrega y cuando se registra el resultado de la visita.
 *
 * Observa los modelos y no los eventos, porque hay varias rutas que cambian el estado
 * o crean la confirmación y no todas disparan el mismo evento.
 */
class AvisoWhatsappObserver
{
    public function __construct(private WhatsAppService $whatsapp) {}

    public function updated(Model $entrega): void
    {
        if ($entrega instanceof Proforma) {
            if ($entrega->wasChanged('estado_proforma_id')) {
                $this->sinInterrumpir(fn () => $this->whatsapp->avisarPedidoRecibido($entrega));
            }

            return;
        }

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

    public function created(Model $modelo): void
    {
        $this->sinInterrumpir(fn () => match (true) {
            $modelo instanceof Proforma => $this->whatsapp->avisarPedidoRecibido($modelo),
            $modelo instanceof Venta => $this->whatsapp->avisarPedidoAceptado($modelo),
            $modelo instanceof EntregaVentaConfirmacion => $this->whatsapp->avisarConfirmacion($modelo),
            default => null,
        });
    }

    /** Por evento: el rechazo se guarda con updateQuietly() y el observador no lo ve. */
    public function proformaRechazada(ProformaRechazada $evento): void
    {
        $this->sinInterrumpir(fn () => $this->whatsapp->avisarPedidoNoAceptado($evento->proforma));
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
