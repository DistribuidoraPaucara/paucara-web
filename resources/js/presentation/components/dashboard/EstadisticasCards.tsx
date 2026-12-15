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
    paleta: Paleta;
    href?: string;
}

type Paleta = 'blue' | 'amber' | 'orange' | 'rose';

const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

const KPI_PALETAS = {
    blue: {
        card: 'border-blue-200/70 bg-gradient-to-br from-blue-50/90 to-white dark:border-blue-900/60 dark:from-blue-950/40 dark:to-[#10151c]',
        icono: 'bg-blue-600/10 text-blue-700 ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25',
        valor: 'text-blue-900 dark:text-blue-100',
        enlace: 'text-blue-700 dark:text-blue-300',
    },
    amber: {
        card: 'border-amber-200/70 bg-gradient-to-br from-amber-50/90 to-white dark:border-amber-900/60 dark:from-amber-950/40 dark:to-[#10151c]',
        icono: 'bg-amber-600/10 text-amber-700 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/25',
        valor: 'text-amber-900 dark:text-amber-100',
        enlace: 'text-amber-700 dark:text-amber-300',
    },
    orange: {
        card: 'border-orange-200/70 bg-gradient-to-br from-orange-50/90 to-white dark:border-orange-900/60 dark:from-orange-950/40 dark:to-[#10151c]',
        icono: 'bg-orange-600/10 text-orange-700 ring-orange-600/20 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-400/25',
        valor: 'text-orange-900 dark:text-orange-100',
        enlace: 'text-orange-700 dark:text-orange-300',
    },
    rose: {
        card: 'border-rose-200/70 bg-gradient-to-br from-rose-50/90 to-white dark:border-rose-900/60 dark:from-rose-950/40 dark:to-[#10151c]',
        icono: 'bg-rose-600/10 text-rose-700 ring-rose-600/20 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/25',
        valor: 'text-rose-900 dark:text-rose-100',
        enlace: 'text-rose-700 dark:text-rose-300',
    },
} as const;

export default function EstadisticasCards({ estadisticas, canViewStockBajo, canViewProximosVencer, canViewVencidos }: EstadisticasCardsProps) {
    const kpis: Kpi[] = [
        {
            etiqueta: 'Productos',
            valor: estadisticas.total_productos,
            ayuda: 'Activos en el catálogo',
            Icono: Package,
            paleta: 'blue',
        },
        {
            etiqueta: 'Stock bajo',
            valor: estadisticas.productos_stock_bajo,
            ayuda: 'Por debajo del mínimo',
            Icono: AlertTriangle,
            paleta: 'amber',
            href: canViewStockBajo ? '/inventario/stock-bajo' : undefined,
        },
        {
            etiqueta: 'Próximos a vencer',
            valor: estadisticas.productos_proximos_vencer,
            ayuda: 'Lotes que vencen pronto',
            Icono: CalendarClock,
            paleta: 'orange',
            href: canViewProximosVencer ? '/inventario/proximos-vencer' : undefined,
        },
        {
            etiqueta: 'Vencidos',
            valor: estadisticas.productos_vencidos,
            ayuda: 'Lotes con fecha pasada',
            Icono: XCircle,
            paleta: 'rose',
            href: canViewVencidos ? '/inventario/vencidos' : undefined,
        },
    ];

    return (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kpis.map(({ etiqueta, valor, ayuda, Icono, paleta, href }, i) => {
                const p = KPI_PALETAS[paleta];
                const activo = i === 0 || Number(valor) > 0;
                const contenido = (
                    <>
                        <div className="flex items-start justify-between gap-2">
                            <span className={EYEBROW}>{etiqueta}</span>
                            <span
                                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${
                                    activo
                                        ? p.icono
                                        : 'bg-slate-100 text-slate-400 ring-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:ring-slate-700'
                                }`}
                            >
                                <Icono className="h-4 w-4" />
                            </span>
                        </div>
                        <div
                            className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${
                                activo ? p.valor : 'text-slate-400 dark:text-slate-500'
                            }`}
                        >
                            {Number(valor || 0).toLocaleString('es-BO')}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                            <span>{ayuda}</span>
                            {href && (
                                <span
                                    className={`inline-flex items-center gap-0.5 font-medium ${activo ? p.enlace : 'text-slate-400 dark:text-slate-500'}`}
                                >
                                    Ver <ArrowRight className="h-3 w-3" />
                                </span>
                            )}
                        </div>
                    </>
                );
                const base = `min-w-0 rounded-xl border p-4 shadow-sm transition ${
                    activo ? p.card : 'border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]'
                }`;
                return href ? (
                    <Link key={etiqueta} href={href} className={`group ${base} hover:shadow-md`}>
                        {contenido}
                    </Link>
                ) : (
                    <div key={etiqueta} className={base}>
                        {contenido}
                    </div>
                );
            })}
        </div>
    );
}
