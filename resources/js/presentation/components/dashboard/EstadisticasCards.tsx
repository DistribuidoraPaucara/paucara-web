/**
 * Componente: Tarjetas de Estadísticas del Dashboard
 *
 * Bento de 4 KPIs del inventario (productos, stock bajo, próximos a vencer y vencidos)
 */

import type { Estadisticas } from '@/domain/entities/dashboard-inventario';
import { Link } from '@inertiajs/react';
import { AlertTriangle, ArrowRight, CalendarClock, Package, XCircle, type LucideIcon } from 'lucide-react';

interface EstadisticasCardsProps {
    estadisticas: Estadisticas;
    canViewStockBajo: boolean;
    canViewProximosVencer: boolean;
    canViewVencidos: boolean;
}

interface Kpi {
    etiqueta: string;
    valor: number;
    ayuda: string;
    Icono: LucideIcon;
    tono: string; // color del icono y del valor cuando hay casos
    href?: string;
}

export default function EstadisticasCards({ estadisticas, canViewStockBajo, canViewProximosVencer, canViewVencidos }: EstadisticasCardsProps) {
    const kpis: Kpi[] = [
        {
            etiqueta: 'Productos',
            valor: estadisticas.total_productos,
            ayuda: 'Activos en el catálogo',
            Icono: Package,
            tono: 'text-slate-900 dark:text-slate-100',
        },
        {
            etiqueta: 'Stock bajo',
            valor: estadisticas.productos_stock_bajo,
            ayuda: 'Por debajo del mínimo',
            Icono: AlertTriangle,
            tono: 'text-amber-600 dark:text-amber-400',
            href: canViewStockBajo ? '/inventario/stock-bajo' : undefined,
        },
        {
            etiqueta: 'Próximos a vencer',
            valor: estadisticas.productos_proximos_vencer,
            ayuda: 'Lotes que vencen pronto',
            Icono: CalendarClock,
            tono: 'text-orange-600 dark:text-orange-400',
            href: canViewProximosVencer ? '/inventario/proximos-vencer' : undefined,
        },
        {
            etiqueta: 'Vencidos',
            valor: estadisticas.productos_vencidos,
            ayuda: 'Lotes con fecha pasada',
            Icono: XCircle,
            tono: 'text-rose-600 dark:text-rose-400',
            href: canViewVencidos ? '/inventario/vencidos' : undefined,
        },
    ];

    return (
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
            {kpis.map(({ etiqueta, valor, ayuda, Icono, tono, href }, i) => {
                const hayCasos = i === 0 || Number(valor) > 0;
                const contenido = (
                    <>
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">{etiqueta}</span>
                            <Icono className={`h-4 w-4 ${hayCasos ? tono : 'text-slate-300 dark:text-slate-600'}`} />
                        </div>
                        <div
                            className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${hayCasos ? (i === 0 ? 'text-slate-900 dark:text-slate-100' : tono) : 'text-slate-400 dark:text-slate-500'}`}
                        >
                            {Number(valor || 0).toLocaleString('es-BO')}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                            <span>{ayuda}</span>
                            {href && (
                                <span className="inline-flex items-center gap-0.5 font-medium text-slate-600 group-hover:text-slate-900 dark:text-slate-300 dark:group-hover:text-slate-100">
                                    Ver <ArrowRight className="h-3 w-3" />
                                </span>
                            )}
                        </div>
                    </>
                );
                return href ? (
                    <Link key={etiqueta} href={href} className="group bg-white p-4 transition hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/60">
                        {contenido}
                    </Link>
                ) : (
                    <div key={etiqueta} className="bg-white p-4 dark:bg-slate-900">
                        {contenido}
                    </div>
                );
            })}
        </div>
    );
}
