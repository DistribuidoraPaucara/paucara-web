<?php

namespace App\Services\Venta;

use App\Models\MovimientoPrestable;
use App\Models\PrestableStock;
use App\Models\PrestamoCliente;
use App\Models\PrestamoEvento;
use App\Models\Venta;
use App\Services\Prestamos\PrestamoClienteService;
use App\Services\Prestamos\PrestamoEventoService;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Reversión de prestables al anular una venta (modelo de intercambio de envases).
 *
 * 1. La venta (movimientos VENTA_PRODUCTO) sacó N llenos (disponible −N) y recibió N vacíos
 *    (sin_liquido +N): se hace exactamente lo inverso. Solo una vez por venta.
 * 2. Los préstamos a cliente / evento ligados a la venta se anulan con la misma lógica que la
 *    anulación manual: lo pendiente vuelve a sin_liquido y baja la deuda.
 *
 * Resultado: el stock queda como antes de la venta. Si algo falla lanza excepción
 * (la anulación de la venta se revierte entera).
 */
class VentaPrestablesReverseService
{
    /** cliente_id del cliente genérico EVENTOS */
    private const CLIENTE_EVENTOS_ID = 51;

    public const CATEGORIA_REVERSION = 'reversión_sin_liquido_venta';

    public function __construct(
        private PrestamoClienteService $prestamoClienteService,
        private PrestamoEventoService $prestamoEventoService,
    ) {}

    public function revertirPrestables(Venta $venta, string $motivo): void
    {
        Log::info('🔄 [VentaPrestablesReverseService] Revirtiendo prestables', [
            'venta_id' => $venta->id,
            'venta_numero' => $venta->numero,
            'cliente_id' => $venta->cliente_id,
        ]);

        self::revertirMovimientosVenta($venta, $motivo);

        if ($venta->cliente_id === self::CLIENTE_EVENTOS_ID) {
            $this->anularPrestamosEvento($venta, $motivo);
        } else {
            $this->anularPrestamosCliente($venta, $motivo);
        }
    }

    /**
     * Inverso exacto de VentaService::procesarPrestablesEnVenta(): disponible +N, sin_liquido −N.
     * Idempotente: si la venta ya fue revertida no hace nada. Ventas sin movimientos VENTA_PRODUCTO
     * (p. ej. antiguas) no movieron prestables y no se tocan.
     */
    public static function revertirMovimientosVenta(Venta $venta, string $motivo): void
    {
        $yaRevertida = MovimientoPrestable::where('venta_id', $venta->id)
            ->where('categoria_afectada', self::CATEGORIA_REVERSION)
            ->exists();
        if ($yaRevertida) {
            return;
        }

        $movimientos = MovimientoPrestable::where('venta_id', $venta->id)
            ->where('tipo', 'VENTA_PRODUCTO')
            ->get();

        $request = request();

        foreach ($movimientos->groupBy('prestable_stock_id') as $stockId => $movs) {
            $llenos = (int) $movs->sum(fn($m) => $m->disponible_anterior - $m->disponible_posterior);
            $vacios = (int) $movs->sum(fn($m) => $m->cantidad_sin_liquido_posterior - $m->cantidad_sin_liquido_anterior);
            if ($llenos === 0 && $vacios === 0) {
                continue;
            }

            $stock = PrestableStock::lockForUpdate()->find($stockId);
            if (!$stock) {
                continue;
            }

            $disponibleAntes = (int) $stock->cantidad_disponible;
            $sinLiquidoAntes = (int) $stock->cantidad_sin_liquido;

            $stock->update([
                'cantidad_disponible' => $disponibleAntes + $llenos,
                'cantidad_sin_liquido' => $sinLiquidoAntes - $vacios,
            ]);

            MovimientoPrestable::create([
                'prestable_stock_id' => $stock->id,
                'almacenes_prestables_id' => $stock->almacenes_prestables_id,
                'usuario_id' => Auth::id() ?? 1,
                'tipo' => 'ENTRADA',
                'cantidad' => $llenos,
                'disponible_anterior' => $disponibleAntes,
                'disponible_posterior' => $stock->cantidad_disponible,
                'cantidad_sin_liquido_anterior' => $sinLiquidoAntes,
                'cantidad_sin_liquido_posterior' => $stock->cantidad_sin_liquido,
                'prestamo_cliente_anterior' => $stock->cantidad_cliente_deudor ?? 0,
                'prestamo_cliente_posterior' => $stock->cantidad_cliente_deudor ?? 0,
                'prestamo_evento_anterior' => $stock->cantidad_evento_deudor ?? 0,
                'prestamo_evento_posterior' => $stock->cantidad_evento_deudor ?? 0,
                'prestamo_proveedor_anterior' => $stock->cantidad_proveedor_acreedor ?? 0,
                'prestamo_proveedor_posterior' => $stock->cantidad_proveedor_acreedor ?? 0,
                'categoria_afectada' => self::CATEGORIA_REVERSION,
                'motivo' => "Anulación de venta #{$venta->numero}: vuelven {$llenos} llenos y salen {$vacios} vacíos",
                'observaciones' => $motivo,
                'numero_referencia' => $venta->numero,
                'referencia_tipo' => 'venta_anulada',
                'referencia_id' => $venta->id,
                'venta_id' => $venta->id,
                'ip_usuario' => $request?->ip(),
                'user_agent' => $request?->userAgent(),
            ]);

            Log::info('✅ Prestable revertido por anulación de venta', [
                'venta_id' => $venta->id,
                'prestable_stock_id' => $stock->id,
                'llenos' => $llenos,
                'vacios' => $vacios,
            ]);
        }
    }

    private function anularPrestamosCliente(Venta $venta, string $motivo): void
    {
        $prestamos = PrestamoCliente::where('venta_id', $venta->id)
            ->where('estado', '!=', 'CANCELADO')
            ->get();

        foreach ($prestamos as $prestamo) {
            $ok = $this->prestamoClienteService->anularPrestamo($prestamo->id, "Venta #{$venta->numero} anulada. {$motivo}");
            if ($ok === false) {
                throw new \RuntimeException("No se pudo anular el préstamo a cliente #{$prestamo->id} de la venta {$venta->numero}.");
            }
            // Avisar solo si la anulación de la venta se confirma
            $razon = "Venta #{$venta->numero} anulada. {$motivo}";
            DB::afterCommit(fn() => event(new \App\Events\PrestamoClienteAnulado($ok, $razon)));
        }
    }

    private function anularPrestamosEvento(Venta $venta, string $motivo): void
    {
        $prestamos = PrestamoEvento::whereHas('ventas', fn($q) => $q->where('venta_id', $venta->id))
            ->where('estado', '!=', 'CANCELADO')
            ->get();

        foreach ($prestamos as $prestamo) {
            $ok = $this->prestamoEventoService->anularPrestamo($prestamo->id, "Venta #{$venta->numero} anulada. {$motivo}");
            if ($ok === false) {
                throw new \RuntimeException("No se pudo anular el préstamo a evento #{$prestamo->id} de la venta {$venta->numero}.");
            }
            // Avisar solo si la anulación de la venta se confirma
            $razon = "Venta #{$venta->numero} anulada. {$motivo}";
            DB::afterCommit(fn() => event(new \App\Events\PrestamoEventoAnulado($ok, $razon)));
        }
    }
}
