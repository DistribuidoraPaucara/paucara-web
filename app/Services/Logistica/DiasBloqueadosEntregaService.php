<?php

namespace App\Services\Logistica;

use App\Models\DiaBloqueadoEntrega;
use Carbon\Carbon;
use Carbon\CarbonInterface;

/**
 * Única regla de "¿se puede pedir entrega ese día?" para proformas y ventas.
 * Solo aplica a envíos: el retiro en tienda no se bloquea.
 */
class DiasBloqueadosEntregaService
{
    /** Hasta dónde se listan los días bloqueados para los formularios */
    public const DIAS_ADELANTE = 365;

    /**
     * Mensaje para el usuario si ese día está bloqueado; null si se puede entregar.
     * Las fechas pasadas no se validan aquí (cada formulario ya decide si las acepta).
     */
    public function mensajeSiBloqueado(CarbonInterface|string|null $fecha, ?string $tipoEntrega = 'DELIVERY'): ?string
    {
        if (! $fecha || $tipoEntrega === 'PICKUP') {
            return null;
        }

        try {
            $dia = Carbon::parse($fecha)->toDateString();
        } catch (\Exception) {
            return null; // El formato lo rechaza la validación de cada formulario
        }

        if ($dia < today()->toDateString()) {
            return null;
        }

        $dia     = Carbon::parse($dia);
        $bloqueo = DiaBloqueadoEntrega::query()
            ->where(fn ($q) => $q
                ->where(fn ($r) => $r->whereDate('fecha_inicio', '<=', $dia)->whereDate('fecha_fin', '>=', $dia))
                ->orWhere('dia_semana', $dia->dayOfWeek))
            ->orderByRaw('dia_semana IS NULL DESC') // el motivo de la fecha puntual es más útil
            ->first();

        if (! $bloqueo) {
            return null;
        }

        return 'No hay entregas el ' . $dia->locale('es')->isoFormat('dddd D [de] MMMM')
            . ($bloqueo->motivo ? " ({$bloqueo->motivo})" : '')
            . '. Elige otra fecha de entrega.';
    }

    /**
     * Igual que mensajeSiBloqueado, pero respeta la fecha que el documento ya tenía:
     * bloquear un día no impide editar los productos de una proforma anterior.
     */
    public function mensajeSiCambiaADiaBloqueado(
        CarbonInterface|string|null $nueva,
        ?string $tipoNuevo,
        ?CarbonInterface $actual,
        ?string $tipoActual,
    ): ?string {
        $mensaje = $this->mensajeSiBloqueado($nueva, $tipoNuevo);

        $mismaFecha = $mensaje && $actual && Carbon::parse($nueva)->toDateString() === $actual->toDateString();

        return $mismaFecha && $tipoActual !== 'PICKUP' ? null : $mensaje;
    }

    /**
     * Días bloqueados desde hoy, uno por fecha.
     *
     * @return array<int, array{fecha: string, motivo: ?string}>
     */
    public function proximos(): array
    {
        $hoy      = today();
        $bloqueos = DiaBloqueadoEntrega::query()
            ->where(fn ($q) => $q->whereNotNull('dia_semana')->orWhereDate('fecha_fin', '>=', $hoy))
            ->get();
        $semana = $bloqueos->whereNotNull('dia_semana')->keyBy('dia_semana');
        $rangos = $bloqueos->whereNull('dia_semana');

        $dias = [];
        for ($i = 0; $i <= self::DIAS_ADELANTE; $i++) {
            $dia     = $hoy->copy()->addDays($i);
            $bloqueo = $rangos->first(fn ($b) => $dia->betweenIncluded($b->fecha_inicio, $b->fecha_fin))
                ?? $semana->get($dia->dayOfWeek);
            if ($bloqueo) {
                $dias[] = ['fecha' => $dia->toDateString(), 'motivo' => $bloqueo->motivo];
            }
        }

        return $dias;
    }
}
