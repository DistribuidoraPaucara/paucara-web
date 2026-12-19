<?php

namespace App\Services\Compra;

use App\Exceptions\CompraNoAnulableException;
use App\Models\Compra;
use App\Models\MovimientoPrestable;
use App\Models\PrestableStock;
use App\Models\PrestamoProveedor;
use App\Services\Prestamos\PrestamoProveedorService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Reversión de prestables al anular una compra.
 *
 * - La compra sumó N a cantidad_disponible (llenos) y restó N a sin_liquido (vacíos entregados)
 *   (movimientos ENTRADA_COMPRA_PRODUCTO): se hace lo inverso.
 * - Si hay préstamos a proveedor ligados a la compra, se cancelan: baja la deuda y salen
 *   de sin_liquido los vacíos que el préstamo había sumado.
 */
class CompraPrestablesReverseService
{
    public function __construct(
        private PrestamoProveedorService $prestamoProveedorService,
    ) {}

    /**
     * Motivos por los que no se pueden revertir los prestables de la compra
     * (el disponible actual es menor que lo que ingresó la compra).
     *
     * @return string[]
     */
    public function motivosBloqueo(Compra $compra): array
    {
        $motivos = [];

        foreach ($this->entradasPorStock($compra) as $stockId => $cantidad) {
            $stock = PrestableStock::with('prestable:id,nombre')->find($stockId);
            if (!$stock) {
                continue;
            }
            $disponible = (int) $stock->cantidad_disponible;
            if ($disponible < $cantidad) {
                $motivos[] = "Prestable {$stock->prestable?->nombre}: la compra ingresó {$cantidad} "
                    . "y solo quedan {$disponible} disponibles.";
            }
        }

        return $motivos;
    }

    /**
     * Revertir prestables al anular la compra. Debe llamarse dentro de la transacción de anulación:
     * si algo falla lanza excepción y no se anula nada.
     */
    public function revertirPrestables(Compra $compra, string $motivo): void
    {
        Log::info('🔄 [CompraPrestablesReverseService] Revirtiendo prestables', [
            'compra_id' => $compra->id,
            'compra_numero' => $compra->numero,
            'motivo' => $motivo,
        ]);

        $this->revertirDisponible($compra, $motivo);
        $this->revertirPrestamosProveedor($compra, $motivo);
    }

    /**
     * Cuánto sumó la compra a cantidad_disponible, por prestable_stock_id.
     *
     * @return Collection<int,int>
     */
    private function entradasPorStock(Compra $compra): Collection
    {
        return MovimientoPrestable::where('compra_id', $compra->id)
            ->where('tipo', 'ENTRADA_COMPRA_PRODUCTO')
            ->get(['prestable_stock_id', 'disponible_anterior', 'disponible_posterior'])
            ->groupBy('prestable_stock_id')
            ->map(fn($movs) => (int) $movs->sum(fn($m) => $m->disponible_posterior - $m->disponible_anterior))
            ->filter(fn($cantidad) => $cantidad > 0);
    }

    /** Resta de cantidad_disponible lo que la compra sumó. Sin líquido y los demás campos no cambian. */
    private function revertirDisponible(Compra $compra, string $motivo): void
    {
        $request = request();

        foreach ($this->entradasPorStock($compra) as $stockId => $cantidad) {
            $stock = PrestableStock::with('prestable:id,nombre')->lockForUpdate()->find($stockId);
            if (!$stock) {
                continue;
            }

            $disponibleAntes = (int) $stock->cantidad_disponible;
            $sinLiquido = (int) $stock->cantidad_sin_liquido;

            if ($disponibleAntes < $cantidad) {
                throw new CompraNoAnulableException($compra->numero, [
                    "Prestable {$stock->prestable?->nombre}: la compra ingresó {$cantidad} "
                        . "y solo quedan {$disponibleAntes} disponibles.",
                ]);
            }

            // Inverso de la compra: salen los N llenos y vuelven los N vacíos
            $stock->update([
                'cantidad_disponible' => $disponibleAntes - $cantidad,
                'cantidad_sin_liquido' => $sinLiquido + $cantidad,
            ]);

            MovimientoPrestable::create([
                'prestable_stock_id' => $stock->id,
                'almacenes_prestables_id' => $stock->almacenes_prestables_id,
                'usuario_id' => Auth::id() ?? 1,
                'tipo' => 'SALIDA',
                'cantidad' => $cantidad,
                'disponible_anterior' => $disponibleAntes,
                'disponible_posterior' => $stock->cantidad_disponible,
                'cantidad_sin_liquido_anterior' => $sinLiquido,
                'cantidad_sin_liquido_posterior' => $stock->cantidad_sin_liquido,
                'prestamo_cliente_anterior' => $stock->cantidad_cliente_deudor ?? 0,
                'prestamo_cliente_posterior' => $stock->cantidad_cliente_deudor ?? 0,
                'prestamo_evento_anterior' => $stock->cantidad_evento_deudor ?? 0,
                'prestamo_evento_posterior' => $stock->cantidad_evento_deudor ?? 0,
                'prestamo_proveedor_anterior' => $stock->cantidad_proveedor_acreedor ?? 0,
                'prestamo_proveedor_posterior' => $stock->cantidad_proveedor_acreedor ?? 0,
                'categoria_afectada' => 'reversión_compra_disponible',
                'motivo' => "Anulación de compra #{$compra->numero}: salen {$cantidad} llenos y vuelven {$cantidad} vacíos",
                'observaciones' => $motivo,
                'numero_referencia' => $compra->numero,
                'referencia_tipo' => 'compra_anulada',
                'referencia_id' => $compra->id,
                'compra_id' => $compra->id,
                'ip_usuario' => $request?->ip(),
                'user_agent' => $request?->userAgent(),
            ]);

            Log::info('✅ Disponible de prestable revertido por anulación de compra', [
                'compra_id' => $compra->id,
                'prestable_stock_id' => $stock->id,
                'prestable' => $stock->prestable?->nombre,
                'cantidad' => $cantidad,
                'disponible_antes' => $disponibleAntes,
                'disponible_despues' => $stock->cantidad_disponible,
            ]);
        }
    }

    /** Cancela los préstamos a proveedor de la compra (solo resta cantidad_proveedor_acreedor). */
    private function revertirPrestamosProveedor(Compra $compra, string $motivo): void
    {
        $prestamos = PrestamoProveedor::where('compra_id', $compra->id)
            ->where('estado', '!=', 'CANCELADO')
            ->get();

        // Misma lógica que anular el préstamo a mano: solo revierte lo pendiente (descuenta devoluciones vigentes)
        foreach ($prestamos as $prestamo) {
            $ok = $this->prestamoProveedorService->anularPrestamo(
                $prestamo->id,
                "Compra #{$compra->numero} anulada. {$motivo}"
            );
            if ($ok === false) {
                throw new \RuntimeException("No se pudo anular el préstamo a proveedor #{$prestamo->id} de la compra {$compra->numero}.");
            }
            // Avisar solo si la anulación de la compra se confirma
            $razon = "Compra #{$compra->numero} anulada. {$motivo}";
            DB::afterCommit(fn() => event(new \App\Events\PrestamoProveedorAnulado($ok, $razon)));
        }
    }
}
