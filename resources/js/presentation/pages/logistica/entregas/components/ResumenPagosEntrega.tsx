import { AlertCircle, CheckCircle2, ChevronRight, Loader2, Wallet } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';

interface PagoVenta {
    venta_id: number;
    venta_numero: string;
    monto_recibido: number;
    referencia: string | null;
    tipo_entrega: string;
    tipo_novedad: string | null;
}

interface PagoTipo {
    tipo_pago_id: number;
    tipo_pago: string;
    tipo_pago_codigo: string;
    total: number;
    cantidad_ventas: number;
    ventas: PagoVenta[];
}

interface VentaSinRegistrar {
    venta_id: number;
    venta_numero: string;
    monto: number;
    tipo_pago_id: number;
    tipo_pago: string;
    tipo_pago_codigo: string;
}

interface ResumenPagosData {
    entrega_id: number;
    numero_entrega: string;
    total_esperado: number;
    pagos: PagoTipo[];
    sin_registrar: VentaSinRegistrar[];
    total_recibido: number;
    diferencia: number;
    porcentaje_recibido: number;
}

interface ResumenPagosEntregaProps {
    entregaId: number | string;
}

const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const TH = 'px-4 py-2.5 text-left text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

const NUM = 'font-mono tracking-tight tabular-nums';
const bs = (n: number) => `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PILL_BASE = 'inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset';
const PILL_PAGO = {
    efectivo: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    transferencia: 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/30',
    cheque: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-400/30',
    credito: 'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/30',
    otro: 'bg-slate-50 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300 dark:ring-slate-400/30',
};
const BG_PAGO: Record<keyof typeof PILL_PAGO, string> = {
    efectivo: 'bg-emerald-500',
    transferencia: 'bg-blue-500',
    cheque: 'bg-indigo-500',
    credito: 'bg-violet-500',
    otro: 'bg-slate-400',
};
const familiaPago = (nombre?: string | null): keyof typeof PILL_PAGO => {
    const c = (nombre ?? '').toUpperCase();
    if (c.includes('EFECTIVO')) return 'efectivo';
    if (/TRANSFER|QR|DEPOSITO|TARJETA/.test(c)) return 'transferencia';
    if (c.includes('CHEQUE')) return 'cheque';
    if (c.includes('CREDITO') || c.includes('CRÉDITO')) return 'credito';
    return 'otro';
};
const tonoPago = (nombre?: string | null) => PILL_PAGO[familiaPago(nombre)];
const bgPago = (nombre?: string | null) => BG_PAGO[familiaPago(nombre)];

export default function ResumenPagosEntrega({ entregaId }: ResumenPagosEntregaProps) {
    const [resumen, setResumen] = useState<ResumenPagosData | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [abierto, setAbierto] = useState<number | null>(null);

    useEffect(() => {
        let cancelado = false;
        const fetchResumen = async () => {
            try {
                setIsLoading(true);
                setError(null);
                const response = await fetch(`/api/chofer/entregas/${entregaId}/resumen-pagos`, {
                    headers: { Accept: 'application/json' },
                });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const json = await response.json();
                if (cancelado) return;
                if (json.success && json.data) setResumen(json.data);
                else setError('No se pudo obtener el resumen de pagos');
            } catch (err) {
                if (!cancelado) setError(`Error al cargar el resumen: ${err instanceof Error ? err.message : 'Error desconocido'}`);
            } finally {
                if (!cancelado) setIsLoading(false);
            }
        };
        fetchResumen();
        return () => {
            cancelado = true;
        };
    }, [entregaId]);

    if (isLoading) {
        return (
            <div className={`${CARD} flex items-center justify-center gap-2 px-4 py-10 text-sm text-slate-500 dark:text-slate-400`}>
                <Loader2 className="h-4 w-4 animate-spin" /> Cargando resumen de pagos…
            </div>
        );
    }

    if (error || !resumen) {
        return (
            <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm dark:border-rose-900/60 dark:bg-rose-950/30">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <div>
                    <p className="font-medium text-rose-800 dark:text-rose-200">{error || 'Sin datos'}</p>
                    <p className="mt-0.5 text-rose-700/80 dark:text-rose-300/80">No se pudo cargar el resumen de pagos de esta entrega.</p>
                </div>
            </div>
        );
    }

    const completo = resumen.total_recibido >= resumen.total_esperado;
    const parcial = resumen.total_recibido > 0 && !completo;
    const estado = completo
        ? {
              texto: 'Cobro completo',
              pill: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
              barra: 'bg-emerald-500',
              borde: 'border-t-emerald-500 dark:border-t-emerald-500',
          }
        : parcial
          ? {
                texto: 'Cobro parcial',
                pill: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
                barra: 'bg-amber-500',
                borde: 'border-t-amber-400 dark:border-t-amber-500',
            }
          : {
                texto: 'Sin cobrar',
                pill: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
                barra: 'bg-rose-500',
                borde: 'border-t-rose-500 dark:border-t-rose-500',
            };
    const porcentaje = Math.max(0, Math.min(Number(resumen.porcentaje_recibido) || 0, 100));
    const totalSinRegistrar = resumen.sin_registrar.reduce((s, v) => s + (Number(v.monto) || 0), 0);

    return (
        <div className="space-y-4">
            {/* Totales + progreso (borde con el color del estado del cobro) */}
            <div className={`${CARD} overflow-hidden border-t-4 ${estado.borde}`}>
                <div className="grid grid-cols-1 gap-px bg-slate-200 sm:grid-cols-3 dark:bg-slate-800">
                    <div className="bg-gradient-to-b from-white to-blue-50/50 px-4 py-3 dark:from-slate-900 dark:to-slate-900">
                        <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600 ring-1 ring-blue-600/15 ring-inset dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25">
                                <Wallet className="h-3.5 w-3.5" />
                            </span>
                            <p className={EYEBROW}>Total esperado</p>
                        </div>
                        <p className={`mt-1.5 text-[22px] font-semibold text-slate-900 dark:text-slate-100 ${NUM}`}>
                            {bs(resumen.total_esperado)}
                        </p>
                    </div>
                    <div className="bg-gradient-to-b from-white to-emerald-50/60 px-4 py-3 dark:from-slate-900 dark:to-slate-900">
                        <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-600 ring-1 ring-emerald-600/15 ring-inset dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                            </span>
                            <p className={EYEBROW}>Total recibido</p>
                        </div>
                        <p className={`mt-1.5 text-[22px] font-semibold text-emerald-600 dark:text-emerald-400 ${NUM}`}>
                            {bs(resumen.total_recibido)}
                        </p>
                    </div>
                    <div
                        className={`bg-gradient-to-b from-white px-4 py-3 dark:from-slate-900 dark:to-slate-900 ${resumen.diferencia > 0 ? 'to-rose-50/60' : 'to-emerald-50/60'}`}
                    >
                        <div className="flex items-center gap-2">
                            <span
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${
                                    resumen.diferencia > 0
                                        ? 'bg-rose-50 text-rose-600 ring-rose-600/15 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/25'
                                        : 'bg-emerald-50 text-emerald-600 ring-emerald-600/15 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25'
                                }`}
                            >
                                {resumen.diferencia > 0 ? <AlertCircle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                            </span>
                            <p className={EYEBROW}>Falta por recibir</p>
                        </div>
                        <p
                            className={`mt-1.5 text-[22px] font-semibold ${NUM} ${resumen.diferencia > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}
                        >
                            {bs(Math.max(resumen.diferencia, 0))}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
                    <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap ring-1 ring-inset ${estado.pill}`}
                    >
                        {estado.texto}
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className={`h-full ${estado.barra} transition-all duration-300`} style={{ width: `${porcentaje}%` }} />
                    </div>
                    <span className={`w-12 text-right text-sm font-medium text-slate-700 dark:text-slate-300 ${NUM}`}>{porcentaje}%</span>
                </div>
                {resumen.pagos.length > 0 && (
                    <div className="border-t border-slate-200 px-4 py-3 dark:border-slate-800">
                        <div className="mb-1.5 flex items-center justify-between">
                            <p className={EYEBROW}>Composición del cobro</p>
                            <span className="text-[12px] text-slate-500 tabular-nums dark:text-slate-400">
                                {resumen.pagos.length} tipo{resumen.pagos.length === 1 ? '' : 's'} de pago
                            </span>
                        </div>
                        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            {resumen.pagos.map((p) => {
                                const pct = resumen.total_recibido > 0 ? (Number(p.total) / resumen.total_recibido) * 100 : 0;
                                return (
                                    <div
                                        key={p.tipo_pago_id}
                                        className={`${bgPago(p.tipo_pago)} transition-all`}
                                        style={{ width: `${pct}%` }}
                                        title={`${p.tipo_pago}: ${bs(p.total)}`}
                                    />
                                );
                            })}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                            {resumen.pagos.map((p) => (
                                <span key={p.tipo_pago_id} className="inline-flex items-center gap-1 text-[12px] text-slate-500 dark:text-slate-400">
                                    <span className={`h-2 w-2 rounded-full ${bgPago(p.tipo_pago)}`} />
                                    {p.tipo_pago}
                                    <span className={`font-medium text-slate-700 dark:text-slate-300 ${NUM}`}>{bs(p.total)}</span>
                                </span>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                {/* Desglose por tipo de pago */}
                <div className={`${CARD} overflow-hidden border-t-2 border-t-emerald-500 dark:border-t-emerald-500`}>
                    <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recibido por tipo de pago</p>
                    </div>
                    {resumen.pagos.length === 0 ? (
                        <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">Todavía no hay pagos registrados.</p>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="border-b border-blue-100 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                                <tr>
                                    <th className={TH}>Tipo</th>
                                    <th className={`${TH} text-right`}>Ventas</th>
                                    <th className={`${TH} text-right`}>Total</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {resumen.pagos.map((pago) => {
                                    const open = abierto === pago.tipo_pago_id;
                                    const tieneVentas = pago.ventas?.length > 0;
                                    return (
                                        <Fragment key={`t-${pago.tipo_pago_id}`}>
                                            <tr
                                                className={
                                                    tieneVentas
                                                        ? 'cursor-pointer transition-colors hover:bg-blue-50/50 dark:hover:bg-slate-800/40'
                                                        : ''
                                                }
                                                onClick={() => tieneVentas && setAbierto(open ? null : pago.tipo_pago_id)}
                                            >
                                                <td className="px-4 py-2.5">
                                                    <span className="inline-flex items-center gap-1.5">
                                                        {tieneVentas && (
                                                            <ChevronRight
                                                                className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? 'rotate-90' : ''}`}
                                                            />
                                                        )}
                                                        <span className={`${PILL_BASE} ${tonoPago(pago.tipo_pago)}`}>{pago.tipo_pago}</span>
                                                    </span>
                                                </td>
                                                <td className="px-4 py-2.5 text-right text-slate-600 tabular-nums dark:text-slate-400">
                                                    {pago.cantidad_ventas}
                                                </td>
                                                <td className={`px-4 py-2.5 text-right font-medium text-slate-900 dark:text-slate-100 ${NUM}`}>
                                                    {bs(pago.total)}
                                                </td>
                                            </tr>
                                            {open &&
                                                pago.ventas.map((v, i) => (
                                                    <tr
                                                        key={`v-${pago.tipo_pago_id}-${v.venta_id}-${i}`}
                                                        className="bg-blue-50/30 text-[13px] dark:bg-slate-800/30"
                                                    >
                                                        <td className="py-1.5 pr-4 pl-10 text-slate-600 dark:text-slate-300">
                                                            <span className="font-mono">{v.venta_numero}</span>
                                                            {v.referencia && <span className="ml-1.5 text-slate-400">· ref. {v.referencia}</span>}
                                                        </td>
                                                        <td className="px-4 py-1.5 text-right text-[12px] text-slate-500 dark:text-slate-400">
                                                            {(v.tipo_novedad || v.tipo_entrega || '').replace(/_/g, ' ').toLowerCase()}
                                                        </td>
                                                        <td className={`px-4 py-1.5 text-right text-slate-700 dark:text-slate-300 ${NUM}`}>
                                                            {bs(v.monto_recibido)}
                                                        </td>
                                                    </tr>
                                                ))}
                                        </Fragment>
                                    );
                                })}
                            </tbody>
                            <tfoot className="bg-emerald-50/40 dark:bg-emerald-500/[0.04]">
                                <tr className="border-t border-slate-200 dark:border-slate-800">
                                    <td className="px-4 py-2.5 font-medium text-slate-600 dark:text-slate-300" colSpan={2}>
                                        Total recibido
                                    </td>
                                    <td className={`px-4 py-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-300 ${NUM}`}>
                                        {bs(resumen.total_recibido)}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    )}
                </div>

                {/* Ventas sin pago registrado */}
                <div className={`${CARD} overflow-hidden border-t-2 border-t-amber-400 dark:border-t-amber-500`}>
                    <div className="flex items-center justify-between border-b border-amber-100 bg-amber-50/40 px-4 py-3 dark:border-slate-800 dark:bg-amber-950/15">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Ventas sin pago registrado
                            {resumen.sin_registrar.length > 0 && (
                                <span className="ml-1.5 rounded-full bg-amber-50 px-1.5 text-[12px] text-amber-700 tabular-nums ring-1 ring-amber-600/20 ring-inset dark:bg-amber-500/10 dark:text-amber-300">
                                    {resumen.sin_registrar.length}
                                </span>
                            )}
                        </p>
                    </div>
                    {resumen.sin_registrar.length === 0 ? (
                        <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                            Todas las ventas tienen su pago registrado.
                        </p>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="border-b border-blue-100 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                                <tr>
                                    <th className={TH}>Venta</th>
                                    <th className={TH}>Tipo de pago</th>
                                    <th className={`${TH} text-right`}>Monto</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {resumen.sin_registrar.map((venta) => (
                                    <tr key={venta.venta_id} className="transition-colors hover:bg-blue-50/40 dark:hover:bg-slate-800/40">
                                        <td className="px-4 py-2.5">
                                            <a
                                                href={`/ventas/${venta.venta_id}`}
                                                className="font-mono text-[13px] text-blue-700 hover:underline dark:text-blue-300"
                                            >
                                                {venta.venta_numero}
                                            </a>
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <span className={`${PILL_BASE} ${tonoPago(venta.tipo_pago)}`}>{venta.tipo_pago || '—'}</span>
                                        </td>
                                        <td className={`px-4 py-2.5 text-right font-medium text-slate-900 dark:text-slate-100 ${NUM}`}>
                                            {bs(venta.monto)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="bg-amber-50/40 dark:bg-amber-500/[0.04]">
                                <tr className="border-t border-slate-200 dark:border-slate-800">
                                    <td className="px-4 py-2.5 font-medium text-slate-600 dark:text-slate-300" colSpan={2}>
                                        Total pendiente de registrar
                                    </td>
                                    <td className={`px-4 py-2.5 text-right font-semibold text-amber-700 dark:text-amber-400 ${NUM}`}>
                                        {bs(totalSinRegistrar)}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    )}
                </div>
            </div>

            <p className="text-[12px] text-slate-500 dark:text-slate-400">
                Calculado con los pagos registrados en las confirmaciones de entrega ({resumen.numero_entrega}).
            </p>
        </div>
    );
}
