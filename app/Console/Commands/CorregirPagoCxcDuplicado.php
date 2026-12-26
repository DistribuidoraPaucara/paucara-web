<?php

namespace App\Console\Commands;

use App\Models\AperturaCaja;
use App\Models\CierreCaja;
use App\Models\CuentaPorCobrar;
use App\Models\MovimientoCaja;
use App\Models\Pago;
use App\Models\TipoOperacionCaja;
use App\Models\User;
use App\Services\CierreCajaService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Corrige un cobro de cuenta por cobrar registrado de más (p. ej. un pago duplicado sobre una
 * cuenta ya saldada) cuando la caja de ese día YA fue cerrada.
 *
 * - Anula el pago y devuelve su monto a la cuenta por cobrar.
 * - Registra la reversión en la misma apertura, con fecha dentro del periodo del cierre
 *   (si no, el cierre no la vería: CierreCajaService filtra por fecha entre apertura y cierre).
 * - Recalcula el efectivo esperado del cierre y graba el monto real contado.
 * - Deja una nota de corrección del administrador en el cierre, el pago y la cuenta.
 *
 * Uso: php artisan caja:corregir-pago-cxc 307 --monto-real=17388 --admin=2 --dry-run
 */
class CorregirPagoCxcDuplicado extends Command
{
    protected $signature = 'caja:corregir-pago-cxc
        {pago : ID del pago de cuenta por cobrar a anular}
        {--monto-real= : Efectivo realmente contado/entregado en ese cierre}
        {--admin= : ID del usuario administrador que hace la corrección}
        {--nota= : Texto adicional para la nota (opcional)}
        {--dry-run : Simular y mostrar el resultado sin guardar cambios}';

    protected $description = 'Anula un cobro de CxC registrado de más y corrige el cierre de caja ya cerrado, con nota del administrador';

    private function bs(float $v, int $dec = 2): string
    {
        return number_format($v, $dec, ',', '.');
    }

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');

        $admin = User::find($this->option('admin'));
        if (! $admin) {
            $this->error('Indica el administrador con --admin=ID (usuario existente).');
            return self::FAILURE;
        }

        $montoRealOpt = $this->option('monto-real');
        if ($montoRealOpt === null || ! is_numeric($montoRealOpt) || (float) $montoRealOpt < 0) {
            $this->error('Indica el efectivo realmente contado con --monto-real=MONTO (ej. --monto-real=17388).');
            return self::FAILURE;
        }
        $montoReal = round((float) $montoRealOpt, 2);

        $this->line($dryRun ? '<comment>🔍 SIMULACIÓN: no se guardará nada</comment>' : '<info>✏️  Aplicando corrección</info>');

        DB::beginTransaction();
        try {
            $pago = Pago::whereKey($this->argument('pago'))->lockForUpdate()->first();
            if (! $pago || ! $pago->cuenta_por_cobrar_id) {
                throw new \RuntimeException('El pago no existe o no pertenece a una cuenta por cobrar.');
            }
            if ($pago->estado === 'ANULADO') {
                throw new \RuntimeException("El pago {$pago->numero_pago} ya está anulado.");
            }

            $mov = MovimientoCaja::where('pago_id', $pago->id)->first();
            if (! $mov) {
                throw new \RuntimeException('El pago no tiene movimiento de caja asociado.');
            }

            $cuenta  = CuentaPorCobrar::whereKey($pago->cuenta_por_cobrar_id)->lockForUpdate()->firstOrFail();
            $cierre  = CierreCaja::where('apertura_caja_id', $mov->apertura_caja_id)->lockForUpdate()->first();
            $monto   = round((float) $pago->monto, 2);
            $hoy     = now()->format('d/m/Y H:i');
            $numVenta = $cuenta->venta?->numero ?? "CxC #{$cuenta->id}";
            $extra   = $this->option('nota') ? ' ' . trim($this->option('nota')) : '';

            $nota = "[CORRECCIÓN ADMINISTRADOR {$hoy} - {$admin->name}] Se anuló el pago {$pago->numero_pago} "
                . "(Bs " . $this->bs($monto, 2) . ", {$numVenta}) registrado de más.{$extra}";

            $antes = [
                'cuenta_pagado' => (float) $cuenta->monto_pagado,
                'cuenta_saldo'  => (float) $cuenta->saldo_pendiente,
                'cuenta_estado' => $cuenta->estado,
                'esperado'      => $cierre ? (float) $cierre->monto_esperado : null,
                'real'          => $cierre ? (float) $cierre->monto_real : null,
                'diferencia'    => $cierre ? (float) $cierre->diferencia : null,
            ];

            // 1) Cuenta por cobrar: quitar lo cobrado de más y recalcular el saldo real
            $nuevoPagado = round(max(0, (float) $cuenta->monto_pagado - $monto), 2);
            $nuevoSaldo  = round(max(0, (float) $cuenta->monto_original - $nuevoPagado), 2);
            $cuenta->update([
                'monto_pagado'    => $nuevoPagado,
                'saldo_pendiente' => $nuevoSaldo,
                'estado'          => $nuevoSaldo <= 0 ? 'PAGADO' : ($nuevoPagado > 0 ? 'PARCIAL' : 'PENDIENTE'),
                'observaciones'   => trim(($cuenta->observaciones ? $cuenta->observaciones . ' | ' : '') . $nota),
            ]);

            // 2) Pago: anulado con nota
            $pago->update([
                'estado'        => 'ANULADO',
                'observaciones' => trim(($pago->observaciones ? $pago->observaciones . ' | ' : '') . $nota),
            ]);

            // 3) Caja: reversión en la misma apertura, 1 s después del original para quedar dentro del cierre
            $tipoAnulacion = TipoOperacionCaja::where('codigo', 'ANULACION')->firstOrFail();
            MovimientoCaja::create([
                'apertura_caja_id'  => $mov->apertura_caja_id,
                'caja_id'           => $mov->caja_id,
                'tipo_operacion_id' => $tipoAnulacion->id,
                'tipo_pago_id'      => $mov->tipo_pago_id,
                'numero_documento'  => $pago->numero_pago,
                'observaciones'     => "REVERSIÓN pago {$pago->numero_pago} | Venta: {$numVenta} | Corrección del administrador {$hoy} ({$admin->name})",
                'monto'             => -abs((float) $mov->monto),
                'fecha'             => $mov->fecha->copy()->addSecond(),
                'user_id'           => $admin->id,
            ]);
            $mov->update([
                'observaciones' => $mov->observaciones . " | ANULADO por el administrador {$hoy}",
            ]);

            // 4) Cierre: recalcular con el mismo servicio que el cierre web y grabar el efectivo real
            $despues = null;
            if ($cierre) {
                $apertura = AperturaCaja::with('cierre')->findOrFail($mov->apertura_caja_id);
                $calc     = (new CierreCajaService())->calcularDatos($apertura)['efectivoEsperado'] ?? [];
                $esperado = round((float) ($calc['total'] ?? 0), 2);
                $transf   = round((float) ($calc['no_efectivo']['neto'] ?? $cierre->monto_transferencias), 2);

                // Control: el esperado debe bajar exactamente lo anulado (si es efectivo)
                if ($mov->tipo_pago_id == 1 && abs(((float) $cierre->monto_esperado - $monto) - $esperado) > 0.01) {
                    throw new \RuntimeException("El recálculo no cuadra: esperado anterior {$cierre->monto_esperado} - {$monto} ≠ {$esperado}. No se aplicó nada.");
                }

                $diferencia = round($montoReal - $esperado, 2);
                $notaCierre = $nota . ' Efectivo esperado: ' . $this->bs((float) $cierre->monto_esperado, 2)
                    . ' → ' . $this->bs($esperado, 2) . '. Monto real: ' . $this->bs((float) $cierre->monto_real, 2)
                    . ' → ' . $this->bs($montoReal, 2) . '. Diferencia: ' . $this->bs($diferencia, 2) . '.';

                $cierre->update([
                    'monto_esperado'       => $esperado,
                    'monto_transferencias' => $transf,
                    'monto_total_esperado' => round($esperado + $transf, 2),
                    'monto_real'           => $montoReal,
                    'diferencia'           => $diferencia,
                    'observaciones'        => trim(($cierre->observaciones ? $cierre->observaciones . "\n" : '') . $notaCierre),
                ]);
                $despues = ['esperado' => $esperado, 'real' => $montoReal, 'diferencia' => $diferencia];
            }

            $this->table(['', 'Antes', 'Después'], [
                ['Cuenta: monto pagado', $antes['cuenta_pagado'], $nuevoPagado],
                ['Cuenta: saldo', $antes['cuenta_saldo'], $nuevoSaldo],
                ['Cuenta: estado', $antes['cuenta_estado'], $cuenta->estado],
                ['Pago ' . $pago->numero_pago, 'REGISTRADO', 'ANULADO'],
                ['Cierre #' . ($cierre->id ?? '-') . ': efectivo esperado', $antes['esperado'] ?? '-', $despues['esperado'] ?? '-'],
                ['Cierre: monto real', $antes['real'] ?? '-', $despues['real'] ?? '-'],
                ['Cierre: diferencia', $antes['diferencia'] ?? '-', $despues['diferencia'] ?? '-'],
            ]);
            $this->line('Nota: ' . $nota);

            if ($dryRun) {
                DB::rollBack();
                $this->comment('Simulación terminada: no se guardó ningún cambio.');
                return self::SUCCESS;
            }

            DB::commit();
            Log::info('✅ [CORRECCIÓN ADMIN] Pago CxC anulado y cierre corregido', [
                'pago_id' => $pago->id, 'cierre_id' => $cierre?->id, 'admin_id' => $admin->id, 'monto' => $monto,
            ]);
            $this->info('✅ Corrección guardada.');
            return self::SUCCESS;
        } catch (\Throwable $e) {
            DB::rollBack();
            $this->error('❌ ' . $e->getMessage());
            return self::FAILURE;
        }
    }
}
