<?php

namespace App\Observers;

use App\Models\Entrega;
use App\Models\EstadoDocumento;
use App\Models\Venta;
use Illuminate\Support\Facades\Log;

/**
 * Mantiene el peso de la entrega cuando una venta deja de contar, vuelve a contar o cambia de entrega.
 *
 * Los cambios masivos (Venta::whereIn(...)->update(...)) no disparan este observador:
 * quien los haga debe llamar a Entrega::recalcularPeso().
 */
class VentaPesoEntregaObserver
{
    public function updated(Venta $venta): void
    {
        if ($venta->wasChanged('entrega_id')) {
            $this->recalcular($venta, $venta->getOriginal('entrega_id'));
            $this->recalcular($venta, $venta->entrega_id);

            return;
        }

        if (! $venta->entrega_id || ! $venta->wasChanged('estado_documento_id')) {
            return;
        }

        try {
            $idsSinEfecto = EstadoDocumento::whereIn('codigo', EstadoDocumento::CODIGOS_SIN_EFECTO)
                ->pluck('id')
                ->all();

            $anteriorSinEfecto = in_array($venta->getOriginal('estado_documento_id'), $idsSinEfecto);
            $nuevoSinEfecto = in_array($venta->estado_documento_id, $idsSinEfecto);

            if ($anteriorSinEfecto === $nuevoSinEfecto) {
                return;
            }

        } catch (\Exception $e) {
            Log::error('Error revisando el estado de la venta para el peso de la entrega', [
                'entrega_id' => $venta->entrega_id,
                'venta_id'   => $venta->id,
                'error'      => $e->getMessage(),
            ]);

            return;
        }

        $this->recalcular($venta, $venta->entrega_id);
    }

    private function recalcular(Venta $venta, ?int $entregaId): void
    {
        if (! $entregaId) {
            return;
        }

        try {
            $entrega = Entrega::find($entregaId);

            if ($entrega && ! $entrega->recalcularPeso()) {
                Log::warning('Peso de entrega sin recalcular: hay ventas vigentes sin peso', [
                    'entrega_id' => $entregaId,
                    'venta_id'   => $venta->id,
                ]);
            }
        } catch (\Exception $e) {
            // Un fallo aquí no debe impedir el cambio de la venta.
            Log::error('Error recalculando el peso de la entrega', [
                'entrega_id' => $entregaId,
                'venta_id'   => $venta->id,
                'error'      => $e->getMessage(),
            ]);
        }
    }
}
