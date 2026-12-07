import { formatCurrencyWith2Decimals } from '@/lib/utils';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

import type { EstadisticasCompras } from '@/domain/entities/compras';

interface Props {
    estadisticas: EstadisticasCompras;
    className?: string;
}

const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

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
        <span className={`inline-flex items-center gap-0.5 font-medium ${sube ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
            <Icono className="h-3.5 w-3.5" />
            {Math.abs(valor).toLocaleString('es-BO', { maximumFractionDigits: 1 })}%
        </span>
    );
}

function Kpi({ titulo, valor, pie }: { titulo: string; valor: React.ReactNode; pie?: React.ReactNode }) {
    return (
        <div className="min-w-0 bg-white px-4 py-3 dark:bg-slate-900">
            <p className={EYEBROW}>{titulo}</p>
            <p className="mt-1 truncate text-xl font-semibold tracking-tight text-slate-900 tabular-nums dark:text-white">{valor}</p>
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
        <div className={`overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 ${className}`}>
            <div className="grid grid-cols-2 gap-px lg:grid-cols-4">
                <Kpi
                    titulo="Compras"
                    valor={Number(estadisticas.total_compras).toLocaleString('es-BO')}
                    pie={anuladas > 0 ? `${anuladas.toLocaleString('es-BO')} anulada${anuladas === 1 ? '' : 's'} incluidas` : 'en el filtro actual'}
                />
                <Kpi
                    titulo="Monto total"
                    valor={formatCurrencyWith2Decimals(Number(estadisticas.monto_total))}
                    pie={
                        anuladas > 0
                            ? `sin anuladas (${formatCurrencyWith2Decimals(Number(estadisticas.monto_anuladas ?? 0))})`
                            : 'sin anuladas'
                    }
                />
                <Kpi titulo="Promedio por compra" valor={formatCurrencyWith2Decimals(Number(estadisticas.promedio_compra))} pie="sin anuladas" />
                <Kpi
                    titulo="Este mes"
                    valor={formatCurrencyWith2Decimals(Number(mes.monto ?? 0))}
                    pie={
                        <>
                            {Number(mes.compras).toLocaleString('es-BO')} compras · <Variacion valor={Number(mes.variacion_monto)} /> vs mes anterior
                        </>
                    }
                />
            </div>

            {/* Distribución por estado */}
            {totalEstados > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-white px-4 py-2.5 dark:bg-slate-900">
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
                                <span className="font-semibold text-slate-900 tabular-nums dark:text-white">{Number(e.cantidad).toLocaleString('es-BO')}</span>
                                <span className="text-slate-400 tabular-nums dark:text-slate-500">{formatCurrencyWith2Decimals(Number(e.monto_total))}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}
