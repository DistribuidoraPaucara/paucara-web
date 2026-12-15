'use client';

import { useCajaStatus } from '@/application/hooks/use-caja-status';
import { Link } from '@inertiajs/react';
import { QrCode, Wallet } from 'lucide-react';

const bs = (n: number) => `Bs ${Number(n).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Componente: CajaStatusIndicator
 *
 * Botón del header que muestra el estado de la caja (abierta / sin caja),
 * el efectivo en caja (verde) y lo cobrado por QR/transferencia (azul).
 * Lleva directamente a /cajas al hacer clic.
 */
export function CajaStatusIndicator() {
    const { tieneCapaAbierta, cajaActual } = useCajaStatus();

    const efectivo = tieneCapaAbierta && cajaActual?.monto !== null && cajaActual?.monto !== undefined ? Number(cajaActual.monto) : null;
    const qr = tieneCapaAbierta && cajaActual?.montoQr !== null && cajaActual?.montoQr !== undefined ? Number(cajaActual.montoQr) : null;

    const titulo = tieneCapaAbierta
        ? `Caja abierta${cajaActual?.numero ? ` · ${cajaActual.numero}` : ''}${efectivo !== null ? ` · Efectivo ${bs(efectivo)}` : ''}${qr !== null ? ` · QR/Transf. ${bs(qr)}` : ''} — ir a Cajas`
        : 'Sin caja abierta — ir a Cajas para abrir una';

    return (
        <Link
            href="/cajas"
            title={titulo}
            aria-label={titulo}
            className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium whitespace-nowrap text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
            <span className="relative flex h-2 w-2">
                {tieneCapaAbierta && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />}
                <span className={`relative inline-flex h-2 w-2 rounded-full ${tieneCapaAbierta ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            </span>
            {!tieneCapaAbierta && <span>Sin caja</span>}
            {tieneCapaAbierta && efectivo === null && <span>Caja abierta</span>}
            {efectivo !== null && (
                <span
                    className="inline-flex items-center gap-1 font-mono text-emerald-700 tabular-nums dark:text-emerald-300"
                    title="Efectivo en caja"
                >
                    <Wallet className="h-3.5 w-3.5" />
                    {bs(efectivo)}
                </span>
            )}
            {qr !== null && (
                <span
                    className="hidden items-center gap-1 border-l border-slate-200 pl-2 font-mono text-blue-700 tabular-nums xl:inline-flex dark:border-slate-700 dark:text-blue-300"
                    title="Cobrado por QR / transferencia"
                >
                    <QrCode className="h-3.5 w-3.5" />
                    {bs(qr)}
                </span>
            )}
        </Link>
    );
}
