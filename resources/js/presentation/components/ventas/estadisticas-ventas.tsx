import type { EstadisticasVentas } from '@/domain/entities/ventas';
import { formatCurrency } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';
import { BarChart3, Calendar, DollarSign, Package, ShoppingCart, TrendingDown, TrendingUp, Users } from 'lucide-react';

interface EstadisticasVentasProps {
    estadisticas: EstadisticasVentas;
}

const KPI_PALETAS = {
    blue: {
        card: 'border-blue-200/70 bg-gradient-to-br from-blue-50/90 to-white dark:border-blue-900/60 dark:from-blue-950/40 dark:to-[#10151c]',
        icono: 'bg-blue-600/10 text-blue-700 ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25',
        valor: 'text-blue-900 dark:text-blue-100',
    },
    sky: {
        card: 'border-sky-200/70 bg-gradient-to-br from-sky-50/90 to-white dark:border-sky-900/60 dark:from-sky-950/40 dark:to-[#10151c]',
        icono: 'bg-sky-600/10 text-sky-700 ring-sky-600/20 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-400/25',
        valor: 'text-sky-900 dark:text-sky-100',
    },
    violet: {
        card: 'border-violet-200/70 bg-gradient-to-br from-violet-50/90 to-white dark:border-violet-900/60 dark:from-violet-950/40 dark:to-[#10151c]',
        icono: 'bg-violet-600/10 text-violet-700 ring-violet-600/20 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25',
        valor: 'text-violet-900 dark:text-violet-100',
    },
    emerald: {
        card: 'border-emerald-200/70 bg-gradient-to-br from-emerald-50/90 to-white dark:border-emerald-900/60 dark:from-emerald-950/40 dark:to-[#10151c]',
        icono: 'bg-emerald-600/10 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25',
        valor: 'text-emerald-900 dark:text-emerald-100',
    },
    amber: {
        card: 'border-amber-200/70 bg-gradient-to-br from-amber-50/90 to-white dark:border-amber-900/60 dark:from-amber-950/40 dark:to-[#10151c]',
        icono: 'bg-amber-600/10 text-amber-700 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/25',
        valor: 'text-amber-900 dark:text-amber-100',
    },
    pink: {
        card: 'border-pink-200/70 bg-gradient-to-br from-pink-50/90 to-white dark:border-pink-900/60 dark:from-pink-950/40 dark:to-[#10151c]',
        icono: 'bg-pink-600/10 text-pink-700 ring-pink-600/20 dark:bg-pink-500/15 dark:text-pink-300 dark:ring-pink-400/25',
        valor: 'text-pink-900 dark:text-pink-100',
    },
} as const;

const PANEL = 'rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]';
const PANEL_TITULO = 'mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50';
const PANEL_ICONO = 'flex h-7 w-7 items-center justify-center rounded-lg ring-1 ring-inset';

export default function EstadisticasVentasComponent({ estadisticas }: EstadisticasVentasProps) {
    const stats: Array<{ name: string; value: string; icon: LucideIcon; paleta: keyof typeof KPI_PALETAS }> = [
        {
            name: 'Total Ventas',
            value: estadisticas.total_ventas.toLocaleString(),
            icon: ShoppingCart,
            paleta: 'blue',
        },
        {
            name: 'Ventas Hoy',
            value: estadisticas.ventas_hoy.toLocaleString(),
            icon: Calendar,
            paleta: 'sky',
        },
        {
            name: 'Monto Total',
            value: formatCurrency(estadisticas.monto_total),
            icon: DollarSign,
            paleta: 'violet',
        },
        {
            name: 'Monto Hoy',
            value: formatCurrency(estadisticas.monto_hoy),
            icon: TrendingUp,
            paleta: 'emerald',
        },
        {
            name: 'Promedio por Venta',
            value: formatCurrency(estadisticas.promedio_venta),
            icon: TrendingDown,
            paleta: 'amber',
        },
        {
            name: 'Clientes Activos',
            value: estadisticas.clientes_activos.toLocaleString(),
            icon: Users,
            paleta: 'pink',
        },
    ];

    return (
        <div className="space-y-6">
            {/* Estadísticas principales */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                {stats.map((stat) => {
                    const IconComponent = stat.icon;
                    const paleta = KPI_PALETAS[stat.paleta];
                    return (
                        <div key={stat.name} className={`rounded-xl border p-4 shadow-sm ${paleta.card}`}>
                            <div className="flex items-start justify-between gap-2">
                                <p className="text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">{stat.name}</p>
                                <span
                                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${paleta.icono}`}
                                >
                                    <IconComponent className="h-4 w-4" />
                                </span>
                            </div>
                            <p className={`mt-1.5 truncate text-xl font-semibold tabular-nums ${paleta.valor}`}>{stat.value}</p>
                        </div>
                    );
                })}
            </div>

            {/* Gráficos y estadísticas adicionales */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Ventas por estado */}
                <div className={PANEL}>
                    <h3 className={PANEL_TITULO}>
                        <span
                            className={`${PANEL_ICONO} bg-blue-600/10 text-blue-700 ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25`}
                        >
                            <BarChart3 className="h-3.5 w-3.5" />
                        </span>
                        Ventas por Estado
                    </h3>
                    <div className="space-y-3">
                        {estadisticas.ventas_por_estado.map((item) => (
                            <div key={`estado-${item.estado}`} className="flex items-center justify-between">
                                <div className="flex items-center">
                                    <div
                                        className="mr-3 h-3 w-3 rounded-full"
                                        style={{
                                            backgroundColor: getEstadoColor(item.estado),
                                        }}
                                    />
                                    <span className="text-sm text-slate-700 dark:text-slate-300">{item.estado}</span>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <span className="text-sm font-medium text-slate-900 dark:text-slate-50">{item.cantidad}</span>
                                    <span className="text-xs text-slate-500 dark:text-slate-400">({item.porcentaje.toFixed(1)}%)</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Top productos */}
                <div className={PANEL}>
                    <h3 className={PANEL_TITULO}>
                        <span
                            className={`${PANEL_ICONO} bg-emerald-600/10 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25`}
                        >
                            <Package className="h-3.5 w-3.5" />
                        </span>
                        Productos Más Vendidos
                    </h3>
                    <div className="space-y-3">
                        {estadisticas.top_productos.slice(0, 5).map((item) => (
                            <div key={`producto-${item.producto}`} className="flex items-center justify-between">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-50">{item.producto}</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">{item.cantidad_vendida} unidades</p>
                                </div>
                                <div className="ml-4 text-right">
                                    <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{formatCurrency(item.monto_total)}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Top clientes */}
                <div className={PANEL}>
                    <h3 className={PANEL_TITULO}>
                        <span
                            className={`${PANEL_ICONO} bg-pink-600/10 text-pink-700 ring-pink-600/20 dark:bg-pink-500/15 dark:text-pink-300 dark:ring-pink-400/25`}
                        >
                            <Users className="h-3.5 w-3.5" />
                        </span>
                        Mejores Clientes
                    </h3>
                    <div className="space-y-3">
                        {estadisticas.top_clientes.slice(0, 5).map((item) => (
                            <div key={`cliente-${item.cliente}`} className="flex items-center justify-between">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-50">{item.cliente}</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">{item.total_compras} compras</p>
                                </div>
                                <div className="ml-4 text-right">
                                    <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{formatCurrency(item.monto_total)}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Ventas por mes */}
                <div className={PANEL}>
                    <h3 className={PANEL_TITULO}>
                        <span
                            className={`${PANEL_ICONO} bg-violet-600/10 text-violet-700 ring-violet-600/20 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25`}
                        >
                            <Calendar className="h-3.5 w-3.5" />
                        </span>
                        Ventas por Mes
                    </h3>
                    <div className="space-y-3">
                        {estadisticas.ventas_por_mes.slice(0, 6).map((item) => (
                            <div key={`mes-${item.mes}`} className="flex items-center justify-between">
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{item.mes}</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">{item.cantidad} ventas</p>
                                </div>
                                <div className="ml-4 text-right">
                                    <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{formatCurrency(item.monto)}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Métricas adicionales */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-blue-200/70 bg-gradient-to-br from-blue-50/90 to-white p-4 text-center shadow-sm dark:border-blue-900/60 dark:from-blue-950/40 dark:to-[#10151c]">
                    <p className="text-2xl font-semibold text-blue-900 tabular-nums dark:text-blue-100">
                        {estadisticas.productos_vendidos.toLocaleString()}
                    </p>
                    <p className="mt-1 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">Productos Vendidos</p>
                </div>

                <div className="rounded-xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/90 to-white p-4 text-center shadow-sm dark:border-emerald-900/60 dark:from-emerald-950/40 dark:to-[#10151c]">
                    <p className="text-2xl font-semibold text-emerald-900 tabular-nums dark:text-emerald-100">
                        {formatCurrency(estadisticas.monto_mes)}
                    </p>
                    <p className="mt-1 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">Monto este Mes</p>
                </div>

                <div className="rounded-xl border border-violet-200/70 bg-gradient-to-br from-violet-50/90 to-white p-4 text-center shadow-sm dark:border-violet-900/60 dark:from-violet-950/40 dark:to-[#10151c]">
                    <p className="text-2xl font-semibold text-violet-900 tabular-nums dark:text-violet-100">
                        {estadisticas.ventas_mes.toLocaleString()}
                    </p>
                    <p className="mt-1 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">Ventas este Mes</p>
                </div>
            </div>
        </div>
    );
}

// Función helper para obtener colores de estado
function getEstadoColor(estado: string): string {
    switch (estado.toLowerCase()) {
        case 'pendiente':
            return '#f59e0b'; // yellow
        case 'completada':
        case 'pagada':
            return '#10b981'; // green
        case 'cancelada':
            return '#ef4444'; // red
        case 'facturada':
            return '#3b82f6'; // blue
        default:
            return '#6b7280'; // gray
    }
}
