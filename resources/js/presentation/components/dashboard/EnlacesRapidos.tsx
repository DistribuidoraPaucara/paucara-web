/**
 * Componente: Enlaces Rápidos del Dashboard
 *
 * Botones compactos de acceso a las secciones del inventario (van en el encabezado de la página)
 */

import { Link } from '@inertiajs/react';
import { AlertTriangle, ArrowLeftRight, FileText, SlidersHorizontal } from 'lucide-react';

interface EnlacesRapidosProps {
    canViewStockBajo: boolean;
    canViewMovimientos: boolean;
    canAdjust: boolean;
    canViewReportes: boolean;
}

const BTN =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-blue-300';

export default function EnlacesRapidos({ canViewStockBajo, canViewMovimientos, canAdjust, canViewReportes }: EnlacesRapidosProps) {
    return (
        <div className="flex flex-wrap items-center gap-2">
            {canViewStockBajo && (
                <Link href="/inventario/stock-bajo" className={BTN}>
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                    Stock bajo
                </Link>
            )}
            {canViewMovimientos && (
                <Link href="/inventario/movimientos" className={BTN}>
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Movimientos
                </Link>
            )}
            {canViewReportes && (
                <Link href="/inventario/reportes" className={BTN}>
                    <FileText className="h-3.5 w-3.5" />
                    Reportes
                </Link>
            )}
            {canAdjust && (
                <Link
                    href="/inventario/ajuste"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 px-3 text-xs font-medium text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-700 hover:to-indigo-700 dark:from-blue-500 dark:to-indigo-500 dark:hover:from-blue-400 dark:hover:to-indigo-400"
                >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Ajustar stock
                </Link>
            )}
        </div>
    );
}
