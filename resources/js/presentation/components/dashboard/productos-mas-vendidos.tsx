import { Package, ChevronDown } from 'lucide-react';
import { useState } from 'react';

interface ProductosMasVendidosProps {
    productos: Array<{
        nombre: string;
        total_vendido: number;
        ingresos_total: number;
    }>;
    loading?: boolean;
    className?: string;
}

const CONTENEDOR =
    'rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900';

export function ProductosMasVendidos({ productos, loading = false, className = '' }: ProductosMasVendidosProps) {
    const [mostrarTodos, setMostrarTodos] = useState(false);

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('es-BO', {
            style: 'currency',
            currency: 'BOB',
            minimumFractionDigits: 0,
        }).format(amount);
    };

    const productosVisibles = mostrarTodos ? productos : productos.slice(0, 3);

    const encabezado = (
        <h3 className="mb-3 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Productos más vendidos
        </h3>
    );

    if (loading) {
        return (
            <div className={`${CONTENEDOR} border-t-2 border-t-indigo-500 dark:border-t-indigo-500 ${className}`}>
                {encabezado}
                <div className="animate-pulse space-y-3">
                    {[1, 2, 3, 4, 5].map((i) => (
                        <div key={`product-skeleton-${i}`} className="flex items-center gap-3">
                            <div className="h-6 w-6 rounded bg-slate-200 dark:bg-slate-800" />
                            <div className="flex-1 space-y-1">
                                <div className="h-3 w-32 rounded bg-slate-200 dark:bg-slate-800" />
                                <div className="h-2 w-full rounded bg-slate-100 dark:bg-slate-800" />
                            </div>
                            <div className="h-3 w-14 rounded bg-slate-200 dark:bg-slate-800" />
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (!productos || productos.length === 0) {
        return (
            <div className={`${CONTENEDOR} border-t-2 border-t-indigo-500 dark:border-t-indigo-500 ${className}`}>
                {encabezado}
                <div className="flex flex-col items-center gap-1 py-8 text-center">
                    <Package className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">No hay datos de ventas</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Los productos más vendidos aparecerán aquí</p>
                </div>
            </div>
        );
    }

    const maxVendido = Math.max(...productos.map((p) => p.total_vendido));

    return (
        <div className={`${CONTENEDOR} border-t-2 border-t-indigo-500 dark:border-t-indigo-500 ${className}`}>
            {encabezado}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {productosVisibles.map((producto, index) => {
                    const porcentaje = maxVendido > 0 ? (producto.total_vendido / maxVendido) * 100 : 0;

                    return (
                        <div key={`${producto.nombre}-${producto.total_vendido}`} className="py-2.5">
                            <div className="flex items-center justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-2.5">
                                    <span
                                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-[11px] font-semibold tabular-nums ${
                                            index === 0
                                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                                                : index < 3
                                                  ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
                                                  : 'text-slate-400'
                                        }`}
                                    >
                                        {index + 1}
                                    </span>
                                    <div className="min-w-0">
                                        <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">{producto.nombre}</p>
                                        <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                            <span className="font-medium text-violet-700 dark:text-violet-300">{producto.total_vendido}</span> u. vendidas
                                        </p>
                                    </div>
                                </div>
                                <p className="shrink-0 font-mono text-xs font-semibold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-300">
                                    {formatCurrency(producto.ingresos_total)}
                                </p>
                            </div>

                            {/* Barra de progreso relativa al más vendido */}
                            <div className="ml-7 mt-1.5 h-1 w-auto overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div
                                    className="h-full rounded-full bg-indigo-500 transition-all duration-500 ease-out dark:bg-indigo-400"
                                    style={{ width: `${porcentaje}%` }}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>

            {productos.length > 3 && (
                <button
                    type="button"
                    onClick={() => setMostrarTodos(!mostrarTodos)}
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                    {mostrarTodos ? (
                        <>
                            <span>Ver menos</span>
                            <ChevronDown className="h-3.5 w-3.5 rotate-180" />
                        </>
                    ) : (
                        <>
                            <span>Ver más ({productos.length - 3})</span>
                            <ChevronDown className="h-3.5 w-3.5" />
                        </>
                    )}
                </button>
            )}

            <p className="mt-3 text-[10px] text-slate-400 dark:text-slate-500">Datos de los últimos 30 días</p>
        </div>
    );
}
