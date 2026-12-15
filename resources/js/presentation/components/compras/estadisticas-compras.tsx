import { formatCurrencyWith2Decimals } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';
import { ArrowDownRight, ArrowUpRight, Banknote, Calculator, CalendarDays, ShoppingCart } from 'lucide-react';

import type { EstadisticasCompras } from '@/domain/entities/compras';

interface Props {
    estadisticas: EstadisticasCompras;
    className?: string;
}

const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

const KPI_PALETAS = {
    blue: {
        card: 'border-blue-200/70 bg-gradient-to-br from-blue-50/90 to-white dark:border-blue-900/60 dark:from-blue-950/40 dark:to-[#10151c]',
        icono: 'bg-blue-600/10 text-blue-700 ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25',
        valor: 'text-blue-900 dark:text-blue-100',
    },
    violet: {
        card: 'border-violet-200/70 bg-gradient-to-br from-violet-50/90 to-white dark:border-violet-900/60 dark:from-violet-950/40 dark:to-[#10151c]',
        icono: 'bg-violet-600/10 text-violet-700 ring-violet-600/20 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25',
        valor: 'text-violet-900 dark:text-violet-100',
    },
    amber: {
        card: 'border-amber-200/70 bg-gradient-to-br from-amber-50/90 to-white dark:border-amber-900/60 dark:from-amber-950/40 dark:to-[#10151c]',
        icono: 'bg-amber-600/10 text-amber-700 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/25',
        valor: 'text-amber-900 dark:text-amber-100',
    },
    emerald: {
        card: 'border-emerald-200/70 bg-gradient-to-br from-emerald-50/90 to-white dark:border-emerald-900/60 dark:from-emerald-950/40 dark:to-[#10151c]',
        icono: 'bg-emerald-600/10 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25',
        valor: 'text-emerald-900 dark:text-emerald-100',
    },
} as const;

// Color de cada estado en la barra de distribución
const colorEstado = (codigo?: string | null) => {
    switch ((codigo || '').toUpperCase()) {
        case 'APROBADO':
            return 'bg-emerald-500';
        case 'PENDIENTE':
            return 'bg-amber-500';
        case 'ANULADO':
        case 'CANCELADO':
            return 'bg-rose-500';
        case 'FACTURADO':
        case 'PAGADO':
            return 'bg-sky-500';
        default:
            return 'bg-slate-400';
    }
};

// Variación frente al mes anterior: verde si sube, rojo si baja
function Variacion({ valor }: { valor: number }) {
    if (!valor) return <span className="text-slate-400 dark:text-slate-500">sin variación</span>;
    const sube = valor > 0;
    const Icono = sube ? ArrowUpRight : ArrowDownRight;
    return (
        <span
            className={`inline-flex items-center gap-0.5 font-medium ${sube ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}
        >
            <Icono className="h-3.5 w-3.5" />
            {Math.abs(valor).toLocaleString('es-BO', { maximumFractionDigits: 1 })}%
        </span>
    );
}

function Kpi({
    titulo,
    valor,
    pie,
    icono: Icono,
    paleta,
}: {
    titulo: string;
    valor: React.ReactNode;
    pie?: React.ReactNode;
    icono: LucideIcon;
    paleta: keyof typeof KPI_PALETAS;
}) {
    const p = KPI_PALETAS[paleta];
    return (
        <div className={`min-w-0 rounded-xl border p-4 shadow-sm ${p.card}`}>
            <div className="flex items-start justify-between gap-2">
                <p className={EYEBROW}>{titulo}</p>
                <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${p.icono}`}>
                    <Icono className="h-4 w-4" />
                </span>
            </div>
            <p className={`mt-1.5 truncate text-xl font-semibold tracking-tight tabular-nums ${p.valor}`}>{valor}</p>
            {pie && <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{pie}</p>}
        </div>
    );
}

export default function EstadisticasCompras({ estadisticas, className = '' }: Props) {
    const estados = estadisticas.compras_por_estado ?? [];
    const totalEstados = estados.reduce((acc, e) => acc + Number(e.cantidad), 0);
    const anuladas = Number(estadisticas.anuladas ?? 0);
    const mes = estadisticas.mes_actual;

    return (
        <div className={`space-y-3 ${className}`}>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Kpi
                    titulo="Compras"
                    valor={Number(estadisticas.total_compras).toLocaleString('es-BO')}
                    pie={anuladas > 0 ? `${anuladas.toLocaleString('es-BO')} anulada${anuladas === 1 ? '' : 's'} incluidas` : 'en el filtro actual'}
                    icono={ShoppingCart}
                    paleta="blue"
                />
                <Kpi
                    titulo="Monto total"
                    valor={formatCurrencyWith2Decimals(Number(estadisticas.monto_total))}
                    pie={anuladas > 0 ? `sin anuladas (${formatCurrencyWith2Decimals(Number(estadisticas.monto_anuladas ?? 0))})` : 'sin anuladas'}
                    icono={Banknote}
                    paleta="violet"
                />
                <Kpi
                    titulo="Promedio por compra"
                    valor={formatCurrencyWith2Decimals(Number(estadisticas.promedio_compra))}
                    pie="sin anuladas"
                    icono={Calculator}
                    paleta="amber"
                />
                <Kpi
                    titulo="Este mes"
                    valor={formatCurrencyWith2Decimals(Number(mes.monto ?? 0))}
                    pie={
                        <>
                            {Number(mes.compras).toLocaleString('es-BO')} compras · <Variacion valor={Number(mes.variacion_monto)} /> vs mes anterior
                        </>
                    }
                    icono={CalendarDays}
                    paleta="emerald"
                />
            </div>

            {/* Distribución por estado */}
            {totalEstados > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]">
                    <span className={EYEBROW}>Por estado</span>
                    <div className="flex h-1.5 min-w-[120px] flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        {estados.map((e, i) => (
                            <div
                                key={`${e.nombre}-${i}`}
                                className={colorEstado(e.codigo)}
                                style={{ width: `${(Number(e.cantidad) / totalEstados) * 100}%` }}
                                title={`${e.nombre}: ${e.cantidad}`}
                            />
                        ))}
                    </div>
                    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        {estados.map((e, i) => (
                            <li key={`${e.nombre}-${i}`} className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                <span className={`h-2 w-2 rounded-full ${colorEstado(e.codigo)}`} />
                                {e.nombre}
                                <span className="font-semibold text-slate-900 tabular-nums dark:text-white">
                                    {Number(e.cantidad).toLocaleString('es-BO')}
                                </span>
                                <span className="text-slate-400 tabular-nums dark:text-slate-500">
                                    {formatCurrencyWith2Decimals(Number(e.monto_total))}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}
