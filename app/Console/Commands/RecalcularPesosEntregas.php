<?php

namespace App\Console\Commands;

use App\Models\Entrega;
use App\Models\EstadoDocumento;
use Illuminate\Console\Command;

class RecalcularPesosEntregas extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'app:recalcular-pesos-entregas
        {--entrega_id= : Recalcular solo una entrega específica}
        {--solo-con-anuladas : Recalcular solo las entregas que tienen ventas anuladas o canceladas}
        {--dry-run : Mostrar los cambios sin guardarlos}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Recalcular peso total de entregas sumando sus ventas vigentes. No toca entregas canceladas ni las que quedarían en 0';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $simular = (bool) $this->option('dry-run');

        $this->info($simular ? 'Simulando recálculo (no se guarda nada)...' : 'Iniciando recálculo de pesos para entregas...');

        $query = Entrega::query();

        if ($this->option('entrega_id')) {
            $query->whereKey($this->option('entrega_id'));
        }

        if ($this->option('solo-con-anuladas')) {
            $query->whereHas('ventas.estadoDocumento', fn ($q) => $q->whereIn('codigo', EstadoDocumento::CODIGOS_SIN_EFECTO));
        }

        $cambiadas = 0;
        $omitidas = 0;
        $canceladas = 0;
        $enCero = 0;
        $totalDiferencia = 0.0;

        $query->chunkById(200, function ($entregas) use ($simular, &$cambiadas, &$omitidas, &$canceladas, &$enCero, &$totalDiferencia) {
            foreach ($entregas as $entrega) {
                // Al cancelar se desvinculan las ventas: su peso guardado es el único registro que queda
                if ($entrega->estado === Entrega::ESTADO_CANCELADA) {
                    $canceladas++;

                    continue;
                }

                $pesoNuevo = $entrega->calcularPesoVigente();

                if ($pesoNuevo === null) {
                    $this->warn("{$entrega->numero_entrega}: omitida, tiene ventas vigentes sin peso");
                    $omitidas++;

                    continue;
                }

                $pesoAnterior = (float) $entrega->peso_kg;
                $diferencia = round($pesoNuevo - $pesoAnterior, 2);

                if ($diferencia == 0.0) {
                    continue;
                }

                // Sin ventas vigentes no hay de dónde sacar el peso: se conserva el guardado
                if ($pesoNuevo <= 0) {
                    $this->warn("{$entrega->numero_entrega}: omitida, quedaría en 0 kg (tiene {$pesoAnterior} kg)");
                    $enCero++;

                    continue;
                }

                $this->line("{$entrega->numero_entrega}: {$pesoAnterior} kg -> {$pesoNuevo} kg ({$diferencia} kg)");

                if (! $simular) {
                    $entrega->recalcularPeso();
                }

                $cambiadas++;
                $totalDiferencia += $diferencia;
            }
        });

        $this->info("Sin tocar: {$canceladas} canceladas, {$enCero} que quedarían en 0, {$omitidas} con ventas sin peso");
        $this->info("Resumen: {$cambiadas} con cambios, diferencia total " . number_format($totalDiferencia, 2) . ' kg');

        return self::SUCCESS;
    }
}
