import type { EstadoEntregaVenta, VentaEntrega } from '@/domain/entities/entregas';

const ESTADOS: Array<{ codigo: EstadoEntregaVenta; nombre: string; color: string }> = [
    { codigo: 'ENTREGADO', nombre: 'Entregadas', color: 'bg-emerald-500' },
    { codigo: 'PARCIAL', nombre: 'Con devolución', color: 'bg-amber-500' },
    { codigo: 'NO_ENTREGADO', nombre: 'No entregadas', color: 'bg-rose-500' },
    { codigo: 'POR_REVISAR', nombre: 'Por revisar', color: 'bg-violet-500' },
    { codigo: 'PENDIENTE', nombre: 'Sin confirmar', color: 'bg-slate-300 dark:bg-slate-600' },
];

const num = (n: number) => n.toLocaleString('es-BO', { maximumFractionDigits: 2 });
const bs = (n: number) => `Bs ${n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Cómo va la entrega: unidades entregadas, ventas por resultado y dinero cobrado. Recibe solo ventas vigentes. */
export default function AvanceEntrega({ ventas }: { ventas: VentaEntrega[] }) {
    if (ventas.length === 0) return null;

    const vendidas = ventas.reduce((s, v) => s + (Number(v.unidades?.vendidas) || 0), 0);
    const entregadas = ventas.reduce((s, v) => s + (Number(v.unidades?.entregadas) || 0), 0);
    const cobrado = ventas.reduce((s, v) => s + (v.cobro ?? []).reduce((t, p) => t + (Number(p.monto) || 0), 0), 0);
    const falta = ventas.reduce((s, v) => s + (Number(v.faltante_cobro) || 0), 0);
    const grupos = ESTADOS.map((e) => {
        const delEstado = ventas.filter((v) => (v.unidades?.estado ?? 'PENDIENTE') === e.codigo);
        return { ...e, n: delEstado.length, unidades: delEstado.reduce((s, v) => s + (Number(v.unidades?.vendidas) || 0), 0) };
    }).filter((g) => g.n > 0);
    const confirmadas = ventas.length - (grupos.find((g) => g.codigo === 'PENDIENTE')?.n ?? 0);

    return (
        <div className="border-t border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-[13px] text-slate-500 dark:text-slate-400">
                <p>
                    <span className="text-lg font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">{num(entregadas)}</span>
                    <span className="tabular-nums"> de {num(vendidas)} unidades entregadas</span>
                </p>
                <p className="tabular-nums">
                    {confirmadas} de {ventas.length} ventas confirmadas
                </p>
                <p>
                    Cobrado <span className="font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">{bs(cobrado)}</span>
                    {falta > 0 && <span className="font-semibold text-rose-600 tabular-nums dark:text-rose-400"> · Falta {bs(falta)}</span>}
                </p>
            </div>
            {/* Cada tramo ocupa según las unidades de sus ventas */}
            <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                {grupos.map((g) => (
                    <span key={g.codigo} className={g.color} style={{ flexGrow: g.unidades }} />
                ))}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-slate-600 dark:text-slate-300">
                {grupos.map((g) => (
                    <li key={g.codigo} className="inline-flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${g.color}`} />
                        {g.nombre} <span className="font-semibold tabular-nums">{g.n}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}
