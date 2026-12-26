<?php

namespace App\Services\Prestamos;

use App\Models\PrestamoCliente;
use App\Models\PrestamoEvento;
use App\Models\PrestamoProveedor;

/**
 * Garantía en efectivo de los préstamos.
 * Clientes y eventos: la dejan ellos y se les devuelve. Proveedores: la entregamos nosotros y nos la devuelven.
 */
trait ManejaGarantia
{
    /**
     * Garantía que falta devolver: la original menos lo ya devuelto
     * y lo ya descontado por daños (sin contar devoluciones anuladas).
     */
    public function garantiaDisponible(PrestamoCliente|PrestamoEvento|PrestamoProveedor $prestamo): float
    {
        $usada = $prestamo->devoluciones()
            ->where(fn($q) => $q->whereNull('estado')->orWhere('estado', '!=', 'ANULADA'))
            ->get()
            ->sum(fn($d) => (float) $d->monto_garantia_devuelta_total + (float) $d->monto_cobrado_daño_total);

        return max(0, round((float) $prestamo->monto_garantia - $usada, 2));
    }

    /**
     * Monto de garantía que se devuelve en esta devolución, o null si no se envió.
     * El préstamo debe venir bloqueado (lockForUpdate) para no devolver la garantía dos veces.
     *
     * @throws \Exception Si supera la garantía disponible
     */
    private function garantiaADevolver(PrestamoCliente|PrestamoEvento|PrestamoProveedor $prestamo, array $datos): ?float
    {
        if (!isset($datos['monto_garantia_devuelta_total'])) {
            return null;
        }

        $monto = round((float) $datos['monto_garantia_devuelta_total'], 2);
        $disponible = $this->garantiaDisponible($prestamo);

        if ($monto > $disponible) {
            throw new \Exception(sprintf(
                'La garantía a devolver (Bs %.2f) supera la garantía disponible del préstamo (Bs %.2f)',
                $monto,
                $disponible
            ));
        }

        return $monto;
    }
}
