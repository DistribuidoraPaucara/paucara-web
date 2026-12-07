/**
 * Componente: Movimientos Recientes
 *
 * Lista compacta de los últimos movimientos de inventario (últimos 7 días).
 * Cuando el movimiento se hizo en otra unidad (producto fraccionado) muestra la conversión.
 */

import type { MovimientoReciente } from '@/domain/entities/dashboard-inventario';
import { Link } from '@inertiajs/react';
import { ArrowRight } from 'lucide-react';

interface MovimientosRecientesProps {
    movimientos: MovimientoReciente[];
    canViewAll: boolean;
}

const fmt = (valor: number | string | undefined | null): string => {
    const num = typeof valor === 'string' ? parseFloat(valor) : (valor ?? 0);
    return isNaN(num) ? '0' : num.toLocaleString('es-BO', { maximumFractionDigits: 2 });
};

const toneTipo = (tipo: string): string => {
    if (tipo.startsWith('ENTRADA')) return 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30';
    if (tipo.startsWith('SALIDA')) return 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30';
    return 'bg-slate-50 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600';
};

// "ENTRADA_COMPRA" → "Entrada compra"
const etiquetaTipo = (tipo: string): string => {
    const t = tipo.replace(/_/g, ' ').toLowerCase();
    return t.charAt(0).toUpperCase() + t.slice(1);
};

export default function MovimientosRecientes({ movimientos, canViewAll }: MovimientosRecientesProps) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Movimientos recientes</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Últimos 7 días</p>
                </div>
                {canViewAll && (
                    <Link
                        href="/inventario/movimientos"
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100"
                    >
                        Ver todos <ArrowRight className="h-3 w-3" />
                    </Link>
                )}
            </div>

            {movimientos.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">No hay movimientos en los últimos 7 días.</p>
            ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {movimientos.map((mov) => {
                        const cantidad = Number(mov.cantidad || 0);
                        const factor = Number(mov.factor_conversion || 0);
                        return (
                            <li key={mov.id} className="px-4 py-2.5">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                                            {mov.stockProducto?.producto?.nombre || 'Producto desconocido'}
                                        </p>
                                        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                                            {mov.stockProducto?.almacen?.nombre || 'Almacén desconocido'}
                                            {mov.numero_documento ? <span className="font-mono"> · {mov.numero_documento}</span> : null}
                                            {mov.fecha ? ` · ${mov.fecha}` : ''}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 flex-col items-end gap-1">
                                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${toneTipo(mov.tipo)}`}>
                                            {etiquetaTipo(mov.tipo)}
                                        </span>
                                        <span
                                            className={`text-sm font-semibold tabular-nums ${cantidad < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}
                                        >
                                            {cantidad > 0 ? '+' : ''}
                                            {fmt(cantidad)}
                                        </span>
                                    </div>
                                </div>

                                {/* Conversión de unidades (productos fraccionados): antes → cambio → después */}
                                {mov.es_conversion_aplicada && (
                                    <div className="mt-2 grid grid-cols-[auto_1fr_1fr_1fr] gap-x-3 gap-y-0.5 rounded-md bg-slate-50 px-3 py-2 text-[11px] tabular-nums dark:bg-slate-800/50">
                                        <span />
                                        <span className="text-right text-slate-400">Antes</span>
                                        <span className="text-right text-slate-400">Cambio</span>
                                        <span className="text-right text-slate-400">Después</span>

                                        <span className="font-medium text-slate-600 dark:text-slate-300">{mov.unidad_venta_nombre || 'Venta'}</span>
                                        <span className="text-right text-slate-700 dark:text-slate-300">
                                            {mov.cantidad_anterior != null && factor ? fmt(Number(mov.cantidad_anterior) * factor) : '—'}
                                        </span>
                                        <span className="text-right font-medium text-slate-900 dark:text-slate-100">{fmt(mov.cantidad_solicitada)}</span>
                                        <span className="text-right text-slate-700 dark:text-slate-300">
                                            {mov.cantidad_posterior != null && factor ? fmt(Number(mov.cantidad_posterior) * factor) : '—'}
                                        </span>

                                        <span className="font-medium text-slate-600 dark:text-slate-300">{mov.unidad_base_nombre || 'Base'}</span>
                                        <span className="text-right text-slate-700 dark:text-slate-300">
                                            {mov.cantidad_anterior != null ? fmt(mov.cantidad_anterior) : '—'}
                                        </span>
                                        <span className="text-right font-medium text-slate-900 dark:text-slate-100">{fmt(cantidad)}</span>
                                        <span className="text-right text-slate-700 dark:text-slate-300">
                                            {mov.cantidad_posterior != null ? fmt(mov.cantidad_posterior) : '—'}
                                        </span>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
