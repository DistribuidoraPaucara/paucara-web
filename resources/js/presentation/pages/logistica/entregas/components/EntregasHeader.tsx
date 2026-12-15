import { Link } from '@inertiajs/react';
import { Plus, Truck } from 'lucide-react';

interface Props {
    view: 'simple' | 'dashboard';
    onChangeView: (view: 'simple' | 'dashboard') => void;
}

/**
 * Encabezado compacto de la página de entregas (una sola línea)
 */
export function EntregasHeader({ view }: Props) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/30 dark:from-blue-500 dark:to-indigo-500">
                    <Truck className="h-4 w-4" />
                </span>
                <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-50">{view === 'simple' ? 'Entregas' : 'Resumen de entregas'}</h1>
                <span className="hidden truncate text-[13px] text-slate-500 md:inline dark:text-slate-400">
                    · {view === 'simple' ? 'Cargas con sus ventas, vehículo, chofer y estado' : 'Estadísticas y rendimiento'}
                </span>
            </div>
            <Link
                href="/logistica/entregas/create"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-[13px] font-medium text-white shadow-sm shadow-blue-600/25 transition-colors hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400"
            >
                <Plus className="h-4 w-4" />
                Nueva entrega
            </Link>
        </div>
    );
}
