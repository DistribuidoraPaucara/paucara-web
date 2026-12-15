import { AlertTriangle, ChevronDown, Loader2, Package } from 'lucide-react';
import { useState } from 'react';

interface AlertasStockProps {
    alertas: {
        stock_bajo: number;
        stock_critico: number;
        productos_afectados: Array<{
            id?: number;
            sku?: string;
            producto: string;
            almacen: string;
            cantidad_actual: number;
            stock_minimo: number;
            cantidad_almacenes?: number;
            detalles_almacenes?: Array<{
                almacen: string;
                cantidad: number;
            }>;
        }>;
    };
    loading?: boolean;
    className?: string;
}

const CONTENEDOR = 'overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
const NUM = 'font-mono tracking-tight tabular-nums';

const formatearCantidad = (cantidad: number | string): string => {
    const num = typeof cantidad === 'string' ? parseFloat(cantidad) : cantidad;
    return Number.isInteger(num) ? num.toString() : num.toFixed(2).replace(/\.?0+$/, '');
};

export function AlertasStock({ alertas, loading = false, className = '' }: AlertasStockProps) {
    const [mostrarDetalles, setMostrarDetalles] = useState(false);
    const [mostrarTodos, setMostrarTodos] = useState(false);
    const [productosCompletos, setProductosCompletos] = useState<AlertasStockProps['alertas']['productos_afectados']>([]);
    const [cargandoCompleto, setCargandoCompleto] = useState(false);

    const totalAlertas = alertas.stock_bajo + alertas.stock_critico;

    const cargarProductosCompletos = async () => {
        if (productosCompletos.length > 0) {
            setMostrarTodos(!mostrarTodos);
            return;
        }

        setCargandoCompleto(true);
        try {
            const response = await fetch('/admin/alertas-stock-completo');
            const data = await response.json();
            setProductosCompletos(data.productos_afectados || []);
            setMostrarTodos(true);
        } catch (error) {
            console.error('Error cargando alertas completas:', error);
        } finally {
            setCargandoCompleto(false);
        }
    };

    if (loading) {
        return (
            <div className={`${CONTENEDOR} p-4 ${className}`}>
                <p className={EYEBROW}>Alertas de stock</p>
                <div className="mt-3 animate-pulse space-y-2">
                    {[1, 2, 3].map((i) => (
                        <div key={`alert-skeleton-${i}`} className="h-6 rounded bg-slate-100 dark:bg-slate-800" />
                    ))}
                </div>
            </div>
        );
    }

    const productos = mostrarTodos ? productosCompletos : alertas.productos_afectados;
    const abierto = mostrarDetalles || mostrarTodos;

    const acento =
        alertas.stock_critico > 0
            ? 'border-t-2 border-t-rose-500 dark:border-t-rose-500'
            : alertas.stock_bajo > 0
              ? 'border-t-2 border-t-amber-500 dark:border-t-amber-500'
              : 'border-t-2 border-t-emerald-500 dark:border-t-emerald-500';
    const iconoTono =
        alertas.stock_critico > 0
            ? 'bg-rose-50 text-rose-600 ring-rose-600/15 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/25'
            : alertas.stock_bajo > 0
              ? 'bg-amber-50 text-amber-600 ring-amber-600/15 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/25'
              : 'bg-emerald-50 text-emerald-600 ring-emerald-600/15 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25';

    return (
        <div className={`${CONTENEDOR} ${acento} ${className}`}>
            {/* Encabezado */}
            <div className="flex items-center justify-between gap-3 px-4 py-3">
                <button
                    type="button"
                    onClick={() => setMostrarDetalles(!mostrarDetalles)}
                    aria-expanded={abierto}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${iconoTono}`}>
                        <Package className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                        <p className={EYEBROW}>Alertas de stock</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            {totalAlertas === 0 ? (
                                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                    ✓ Todo el stock está en niveles adecuados
                                </span>
                            ) : (
                                <>
                                    {alertas.stock_critico > 0 && (
                                        <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 tabular-nums ring-1 ring-rose-600/20 ring-inset dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30">
                                            <AlertTriangle className="h-3 w-3" />
                                            {alertas.stock_critico} crítico
                                        </span>
                                    )}
                                    {alertas.stock_bajo > 0 && (
                                        <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 tabular-nums ring-1 ring-amber-600/20 ring-inset dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30">
                                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                            {alertas.stock_bajo} bajo
                                        </span>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                    <ChevronDown className={`ml-auto h-4 w-4 shrink-0 text-slate-400 transition-transform ${abierto ? 'rotate-180' : ''}`} />
                </button>

                {totalAlertas > 0 && (
                    <button
                        type="button"
                        onClick={cargarProductosCompletos}
                        disabled={cargandoCompleto}
                        title={mostrarTodos ? 'Mostrar solo top 5' : 'Ver todos los productos con stock bajo'}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-blue-200 bg-white px-2.5 text-xs font-medium text-blue-700 transition hover:bg-blue-50 disabled:opacity-50 dark:border-blue-500/30 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-blue-500/10"
                    >
                        {cargandoCompleto && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {cargandoCompleto ? 'Cargando…' : mostrarTodos ? 'Top 5' : `Ver todos (${totalAlertas})`}
                    </button>
                )}
            </div>

            {/* Detalle */}
            {abierto && (
                <div className="border-t border-slate-200 dark:border-slate-800">
                    {productos && productos.length > 0 ? (
                        <div className="max-h-[360px] overflow-auto">
                            <table className="w-full text-xs tabular-nums">
                                <thead className="sticky top-0 z-10 bg-blue-50 text-[10px] tracking-wider text-slate-500 uppercase dark:bg-[#0e1620] dark:text-slate-400">
                                    <tr>
                                        <th className="px-4 py-2 text-left font-medium">Producto</th>
                                        <th className="px-4 py-2 text-left font-medium">Almacén</th>
                                        <th className="px-4 py-2 text-right font-medium">Stock</th>
                                        <th className="px-4 py-2 text-right font-medium">Mínimo</th>
                                        <th className="w-32 px-4 py-2 text-left font-medium">Cobertura</th>
                                        <th className="px-4 py-2 text-right font-medium">Estado</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {productos.map((p) => {
                                        const esCritico = p.cantidad_actual <= p.stock_minimo * 0.5;
                                        const cobertura = p.stock_minimo > 0 ? Math.min(100, (p.cantidad_actual / p.stock_minimo) * 100) : 0;
                                        const variosAlmacenes = (p.cantidad_almacenes ?? 0) > 1;

                                        return (
                                            <tr
                                                key={`${p.producto}-${p.almacen}`}
                                                className={`align-top hover:bg-blue-50/40 dark:hover:bg-slate-800/50 ${
                                                    esCritico ? 'shadow-[inset_3px_0_0_0_#f43f5e]' : 'shadow-[inset_3px_0_0_0_#f59e0b]'
                                                }`}
                                            >
                                                <td className="px-4 py-2">
                                                    <p className="font-medium text-slate-900 dark:text-slate-100">{p.producto}</p>
                                                    {(p.sku || p.id) && (
                                                        <p className="text-[10px] text-slate-400 dark:text-slate-500">
                                                            {p.sku && <span className="font-mono text-indigo-600 dark:text-indigo-400">{p.sku}</span>}
                                                            {p.sku && p.id && ' · '}
                                                            {p.id && `ID ${p.id}`}
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2 text-slate-600 dark:text-slate-400">
                                                    {variosAlmacenes ? `${p.cantidad_almacenes} almacenes` : p.almacen}
                                                    {p.detalles_almacenes && p.detalles_almacenes.length > 1 && (
                                                        <ul className="mt-1 space-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                                                            {p.detalles_almacenes.map((d) => (
                                                                <li key={d.almacen} className="flex justify-between gap-3">
                                                                    <span className="truncate">{d.almacen}</span>
                                                                    <span className={`font-medium text-slate-700 dark:text-slate-300 ${NUM}`}>
                                                                        {formatearCantidad(d.cantidad)}
                                                                    </span>
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    )}
                                                </td>
                                                <td
                                                    className={`px-4 py-2 text-right font-semibold ${NUM} ${
                                                        esCritico ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'
                                                    }`}
                                                >
                                                    {formatearCantidad(p.cantidad_actual)}
                                                </td>
                                                <td className={`px-4 py-2 text-right text-slate-500 dark:text-slate-400 ${NUM}`}>
                                                    {p.stock_minimo > 0 ? formatearCantidad(p.stock_minimo) : '—'}
                                                </td>
                                                <td className="px-4 py-2">
                                                    <div className="flex items-center gap-2">
                                                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                            <div
                                                                className={`h-full rounded-full ${esCritico ? 'bg-rose-500' : 'bg-amber-500'}`}
                                                                style={{ width: `${cobertura}%` }}
                                                            />
                                                        </div>
                                                        <span
                                                            className={`w-9 shrink-0 text-right text-[10px] font-semibold ${NUM} ${
                                                                esCritico ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'
                                                            }`}
                                                        >
                                                            {Math.round(cobertura)}%
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2 text-right">
                                                    <span
                                                        className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                                            esCritico
                                                                ? 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30'
                                                                : 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30'
                                                        } ring-1 ring-inset`}
                                                    >
                                                        {esCritico ? 'Crítico' : 'Bajo'}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center gap-1 py-8 text-center">
                            <Package className="h-8 w-8 text-emerald-400 dark:text-emerald-500" />
                            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">No hay alertas de stock</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">Todos los productos tienen stock adecuado</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
