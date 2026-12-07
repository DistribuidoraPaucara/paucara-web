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

    return (
        <div className={`${CONTENEDOR} ${className}`}>
            {/* Encabezado */}
            <div className="flex items-center justify-between gap-3 px-4 py-3">
                <button
                    type="button"
                    onClick={() => setMostrarDetalles(!mostrarDetalles)}
                    aria-expanded={abierto}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">
                        <Package className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                        <p className={EYEBROW}>Alertas de stock</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            {totalAlertas === 0 ? (
                                <span className="text-xs text-slate-500 dark:text-slate-400">Todo el stock está en niveles adecuados</span>
                            ) : (
                                <>
                                    {alertas.stock_critico > 0 && (
                                        <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                                            <AlertTriangle className="h-3 w-3" />
                                            {alertas.stock_critico} crítico
                                        </span>
                                    )}
                                    {alertas.stock_bajo > 0 && (
                                        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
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
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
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
                                <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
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
                                            <tr key={`${p.producto}-${p.almacen}`} className="align-top hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                <td className="px-4 py-2">
                                                    <p className="font-medium text-slate-900 dark:text-slate-100">{p.producto}</p>
                                                    {(p.sku || p.id) && (
                                                        <p className="text-[10px] text-slate-400 dark:text-slate-500">
                                                            {p.sku && <span className="font-mono">{p.sku}</span>}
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
                                                                    <span className="font-medium">{formatearCantidad(d.cantidad)}</span>
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2 text-right font-semibold text-slate-900 dark:text-slate-100">
                                                    {formatearCantidad(p.cantidad_actual)}
                                                </td>
                                                <td className="px-4 py-2 text-right text-slate-500 dark:text-slate-400">
                                                    {p.stock_minimo > 0 ? formatearCantidad(p.stock_minimo) : '—'}
                                                </td>
                                                <td className="px-4 py-2">
                                                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                        <div
                                                            className={`h-full rounded-full ${esCritico ? 'bg-rose-500' : 'bg-amber-500'}`}
                                                            style={{ width: `${cobertura}%` }}
                                                        />
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2 text-right">
                                                    <span
                                                        className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                                            esCritico
                                                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                                                                : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                                        }`}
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
                            <Package className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">No hay alertas de stock</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">Todos los productos tienen stock adecuado</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
