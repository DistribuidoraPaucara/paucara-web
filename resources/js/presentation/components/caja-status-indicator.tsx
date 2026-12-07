'use client';

import { Link } from '@inertiajs/react';
import { Wallet } from 'lucide-react';
import { useCajaStatus } from '@/application/hooks/use-caja-status';

/**
 * Componente: CajaStatusIndicator
 *
 * Botón del header que muestra el estado de la caja (abierta / sin caja)
 * y lleva directamente a /cajas al hacer clic.
 */
export function CajaStatusIndicator() {
    const { tieneCapaAbierta, cajaActual } = useCajaStatus();

    const monto =
        tieneCapaAbierta && cajaActual?.monto !== null && cajaActual?.monto !== undefined
            ? `Bs ${Number(cajaActual.monto).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
            : null;

    const titulo = tieneCapaAbierta
        ? `Caja abierta${cajaActual?.numero ? ` · ${cajaActual.numero}` : ''}${monto ? ` · ${monto}` : ''} — ir a Cajas`
        : 'Sin caja abierta — ir a Cajas para abrir una';

    return (
        <Link
            href="/cajas"
            title={titulo}
            aria-label={titulo}
            className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
            <span className="relative flex h-2 w-2">
                {tieneCapaAbierta && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />}
                <span className={`relative inline-flex h-2 w-2 rounded-full ${tieneCapaAbierta ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            </span>
            <Wallet className="h-3.5 w-3.5 text-slate-400 sm:hidden" />
            <span className="hidden sm:inline">{tieneCapaAbierta ? 'Caja abierta' : 'Sin caja'}</span>
            {monto && <span className="hidden tabular-nums text-slate-500 lg:inline dark:text-slate-400">{monto}</span>}
        </Link>
    );
}
