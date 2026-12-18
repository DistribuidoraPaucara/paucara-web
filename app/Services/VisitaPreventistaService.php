<?php

namespace App\Services;

use App\Models\VisitaPreventistaCliente;
use App\Models\VentanaEntregaCliente;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Storage;

class VisitaPreventistaService
{
    /**
     * Registrar una nueva visita
     */
    public function registrarVisita(array $data): VisitaPreventistaCliente
    {
        // Calcular si está dentro de ventana horaria
        $dentroVentana = $this->estaEnVentanaHoraria(
            $data['cliente_id'],
            Carbon::parse($data['fecha_hora_visita'])
        );

        // Guardar foto si existe
        $fotoPath = null;
        if (isset($data['foto_local'])) {
            $fotoPath = $this->guardarFoto($data['foto_local'], $data['cliente_id']);
        }

        return VisitaPreventistaCliente::create([
            'preventista_id' => $data['preventista_id'],
            'cliente_id' => $data['cliente_id'],
            'fecha_hora_visita' => $data['fecha_hora_visita'],
            'tipo_visita' => $data['tipo_visita'],
            'estado_visita' => $data['estado_visita'],
            'motivo_no_atencion' => $data['motivo_no_atencion'] ?? null,
            'latitud' => $data['latitud'],
            'longitud' => $data['longitud'],
            'foto_local' => $fotoPath,
            'observaciones' => $data['observaciones'] ?? null,
            'dentro_ventana_horaria' => $dentroVentana['dentro_ventana'],
            'ventana_entrega_id' => $dentroVentana['ventana_id'],
        ]);
    }

    /**
     * Verificar si la visita está dentro de ventana horaria
     */
    public function estaEnVentanaHoraria(int $clienteId, Carbon $fechaHoraVisita): array
    {
        $diaSemana = $fechaHoraVisita->dayOfWeek; // 0=Domingo, 6=Sábado
        $horaVisita = $fechaHoraVisita->format('H:i');

        $ventana = VentanaEntregaCliente::where('cliente_id', $clienteId)
            ->where('dia_semana', $diaSemana)
            ->where('activo', true)
            ->where('hora_inicio', '<=', $horaVisita)
            ->where('hora_fin', '>=', $horaVisita)
            ->first();

        return [
            'dentro_ventana' => $ventana !== null,
            'ventana_id' => $ventana?->id,
            'advertencia' => $ventana === null ? 'Visita fuera de horario programado' : null,
        ];
    }

    /**
     * Guardar foto de la visita
     */
    private function guardarFoto($foto, int $clienteId): string
    {
        $timestamp = now()->format('YmdHis');
        $filename = "visita_cliente_{$clienteId}_{$timestamp}.jpg";

        return $foto->storeAs('visitas/fotos', $filename, 'public');
    }

    /**
     * Cuántas visitas hay en la consulta y cómo fueron
     */
    public function resumir(Builder $query): array
    {
        $total = $query->clone()->count();
        $exitosas = $query->clone()->exitosas()->count();
        $fueraHorario = $query->clone()->fueraDeHorario()->count();

        return [
            'total_visitas' => $total,
            'visitas_exitosas' => $exitosas,
            'visitas_no_atendidas' => $query->clone()->noAtendidas()->count(),
            'visitas_fuera_horario' => $fueraHorario,
            'porcentaje_exitosas' => $total > 0 ? round(($exitosas / $total) * 100, 2) : 0,
            'porcentaje_fuera_horario' => $total > 0 ? round(($fueraHorario / $total) * 100, 2) : 0,
        ];
    }

    /**
     * Cuántas visitas hay de cada tipo
     */
    public function contarPorTipo(Builder $query): array
    {
        return $query->clone()->toBase()
            ->selectRaw('tipo_visita, COUNT(*) as total')
            ->groupBy('tipo_visita')
            ->pluck('total', 'tipo_visita')
            ->all();
    }
}
