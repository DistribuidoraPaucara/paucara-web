/**
 * Componente: Productos más movidos del mes
 *
 * Ranking con barra proporcional al número de movimientos
 */

import type { ProductoMasMovido } from '@/domain/entities/dashboard-inventario';
import { TrendingUp } from 'lucide-react';

export default function ProductosMasMovidos({ productos }: { productos: ProductoMasMovido[] }) {
    const maximo = Math.max(1, ...productos.map((p) => Number(p.total_movimientos || 0)));

    return (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]">
            <div className="flex items-center gap-2 border-b border-slate-200 bg-gradient-to-r from-blue-50/60 to-transparent px-4 py-3 dark:border-white/[0.07] dark:from-blue-500/[0.04] dark:to-transparent">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-600/10 text-violet-700 ring-1 ring-violet-600/20 ring-inset dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25">
                    <TrendingUp className="h-4 w-4" />
                </span>
                <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Productos más movidos</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Este mes, por cantidad de movimientos</p>
                </div>
            </div>
            {productos.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">No hay movimientos registrados este mes.</p>
            ) : (
                <ol className="space-y-3 px-4 py-3">
                    {productos.map((p, i) => {
                        const total = Number(p.total_movimientos || 0);
                        return (
                            <li
                                key={p.producto_id ?? i}
                                className="rounded-md px-1 py-0.5 transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03]"
                            >
                                <div className="flex items-baseline justify-between gap-3 text-sm">
                                    <span className="flex min-w-0 items-baseline gap-2">
                                        <span className="w-4 shrink-0 text-right text-xs text-blue-500/80 tabular-nums dark:text-blue-400/80">
                                            {i + 1}
                                        </span>
                                        <span className="truncate text-slate-900 dark:text-slate-100">{p.nombre_producto}</span>
                                    </span>
                                    <span className="shrink-0 font-semibold text-blue-700 tabular-nums dark:text-blue-300">
                                        {total.toLocaleString('es-BO')}
                                    </span>
                                </div>
                                <div className="mt-1 ml-6 h-1.5 overflow-hidden rounded-full bg-blue-100 dark:bg-slate-800">
                                    <div
                                        className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 dark:from-blue-400 dark:to-indigo-400"
                                        style={{ width: `${(total / maximo) * 100}%` }}
                                    />
                                </div>
                            </li>
                        );
                    })}
                </ol>
            )}
        </div>
    );
}
