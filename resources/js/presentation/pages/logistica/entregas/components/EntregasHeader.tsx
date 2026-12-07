import { Link } from '@inertiajs/react';
import { Plus } from 'lucide-react';

interface Props {
    view: 'simple' | 'dashboard';
    onChangeView: (view: 'simple' | 'dashboard') => void;
}

/**
 * Encabezado de la página de entregas
 */
export function EntregasHeader({ view }: Props) {
    return (
        <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
                <p className="text-[13px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">Logística · Entregas</p>
                <h1 className="mt-0.5 text-[22px] font-semibold text-slate-900 dark:text-slate-50">
                    {view === 'simple' ? 'Entregas' : 'Resumen de entregas'}
                </h1>
                <p className="mt-0.5 text-[14px] text-slate-500 dark:text-slate-400">
                    {view === 'simple'
                        ? 'Cargas armadas con sus ventas, vehículo, chofer y estado de despacho.'
                        : 'Estadísticas de entregas y rendimiento.'}
                </p>
            </div>
            <Link
                href="/logistica/entregas/create"
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-[14px] font-medium text-white transition-colors hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300"
            >
                <Plus className="h-3.5 w-3.5" />
                Nueva entrega
            </Link>
        </div>
    );
}
