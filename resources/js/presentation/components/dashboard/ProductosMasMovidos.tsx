/**
 * Componente: Productos más movidos del mes
 *
 * Ranking con barra proporcional al número de movimientos
 */

import type { ProductoMasMovido } from '@/domain/entities/dashboard-inventario';

export default function ProductosMasMovidos({ productos }: { productos: ProductoMasMovido[] }) {
    const maximo = Math.max(1, ...productos.map((p) => Number(p.total_movimientos || 0)));

    return (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Productos más movidos</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Este mes, por cantidad de movimientos</p>
            </div>
            {productos.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">No hay movimientos registrados este mes.</p>
            ) : (
                <ol className="space-y-3 px-4 py-3">
                    {productos.map((p, i) => {
                        const total = Number(p.total_movimientos || 0);
                        return (
                            <li key={p.producto_id ?? i}>
                                <div className="flex items-baseline justify-between gap-3 text-sm">
                                    <span className="flex min-w-0 items-baseline gap-2">
                                        <span className="w-4 shrink-0 text-right text-xs text-slate-400 tabular-nums">{i + 1}</span>
                                        <span className="truncate text-slate-900 dark:text-slate-100">{p.nombre_producto}</span>
                                    </span>
                                    <span className="shrink-0 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                        {total.toLocaleString('es-BO')}
                                    </span>
                                </div>
                                <div className="mt-1 ml-6 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                    <div className="h-full rounded-full bg-slate-900 dark:bg-slate-300" style={{ width: `${(total / maximo) * 100}%` }} />
                                </div>
                            </li>
                        );
                    })}
                </ol>
            )}
        </div>
    );
}
