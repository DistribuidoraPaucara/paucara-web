import { Fragment, useEffect, useState } from 'react';
import { AlertCircle, ChevronRight, Loader2 } from 'lucide-react';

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

const bs = (n: number) => `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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
        ? { texto: 'Cobro completo', pill: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30', barra: 'bg-emerald-500' }
        : parcial
          ? { texto: 'Cobro parcial', pill: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30', barra: 'bg-amber-500' }
          : { texto: 'Sin cobrar', pill: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30', barra: 'bg-rose-500' };
    const porcentaje = Math.max(0, Math.min(Number(resumen.porcentaje_recibido) || 0, 100));
    const totalSinRegistrar = resumen.sin_registrar.reduce((s, v) => s + (Number(v.monto) || 0), 0);

    return (
        <div className="space-y-4">
            {/* Totales + progreso */}
            <div className={`${CARD} overflow-hidden`}>
                <div className="grid grid-cols-1 gap-px bg-slate-200 sm:grid-cols-3 dark:bg-slate-800">
                    <div className="bg-white px-4 py-3 dark:bg-slate-900">
                        <p className={EYEBROW}>Total esperado</p>
                        <p className="mt-1 text-[22px] font-semibold text-slate-900 tabular-nums dark:text-slate-100">{bs(resumen.total_esperado)}</p>
                    </div>
                    <div className="bg-white px-4 py-3 dark:bg-slate-900">
                        <p className={EYEBROW}>Total recibido</p>
                        <p className="mt-1 text-[22px] font-semibold text-slate-900 tabular-nums dark:text-slate-100">{bs(resumen.total_recibido)}</p>
                    </div>
                    <div className="bg-white px-4 py-3 dark:bg-slate-900">
                        <p className={EYEBROW}>Falta por recibir</p>
                        <p
                            className={`mt-1 text-[22px] font-semibold tabular-nums ${resumen.diferencia > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-slate-100'}`}
                        >
                            {bs(Math.max(resumen.diferencia, 0))}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap ring-1 ring-inset ${estado.pill}`}>
                        {estado.texto}
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className={`h-full ${estado.barra} transition-all duration-300`} style={{ width: `${porcentaje}%` }} />
                    </div>
                    <span className="w-12 text-right text-sm font-medium text-slate-700 tabular-nums dark:text-slate-300">{porcentaje}%</span>
                </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                {/* Desglose por tipo de pago */}
                <div className={`${CARD} overflow-hidden`}>
                    <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recibido por tipo de pago</p>
                    </div>
                    {resumen.pagos.length === 0 ? (
                        <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">Todavía no hay pagos registrados.</p>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/40">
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
                                                className={tieneVentas ? 'cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40' : ''}
                                                onClick={() => tieneVentas && setAbierto(open ? null : pago.tipo_pago_id)}
                                            >
                                                <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">
                                                    <span className="inline-flex items-center gap-1.5">
                                                        {tieneVentas && (
                                                            <ChevronRight className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? 'rotate-90' : ''}`} />
                                                        )}
                                                        {pago.tipo_pago}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-2.5 text-right text-slate-600 tabular-nums dark:text-slate-400">{pago.cantidad_ventas}</td>
                                                <td className="px-4 py-2.5 text-right font-medium text-slate-900 tabular-nums dark:text-slate-100">{bs(pago.total)}</td>
                                            </tr>
                                            {open &&
                                                pago.ventas.map((v, i) => (
                                                    <tr key={`v-${pago.tipo_pago_id}-${v.venta_id}-${i}`} className="bg-slate-50/60 text-[13px] dark:bg-slate-800/30">
                                                        <td className="py-1.5 pr-4 pl-10 text-slate-600 dark:text-slate-300">
                                                            <span className="font-mono">{v.venta_numero}</span>
                                                            {v.referencia && <span className="ml-1.5 text-slate-400">· ref. {v.referencia}</span>}
                                                        </td>
                                                        <td className="px-4 py-1.5 text-right text-[12px] text-slate-500 dark:text-slate-400">
                                                            {(v.tipo_novedad || v.tipo_entrega || '').replace(/_/g, ' ').toLowerCase()}
                                                        </td>
                                                        <td className="px-4 py-1.5 text-right text-slate-700 tabular-nums dark:text-slate-300">{bs(v.monto_recibido)}</td>
                                                    </tr>
                                                ))}
                                        </Fragment>
                                    );
                                })}
                            </tbody>
                            <tfoot>
                                <tr className="border-t border-slate-200 dark:border-slate-800">
                                    <td className="px-4 py-2.5 font-medium text-slate-600 dark:text-slate-300" colSpan={2}>
                                        Total recibido
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                        {bs(resumen.total_recibido)}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    )}
                </div>

                {/* Ventas sin pago registrado */}
                <div className={`${CARD} overflow-hidden`}>
                    <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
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
                        <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">Todas las ventas tienen su pago registrado.</p>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/40">
                                <tr>
                                    <th className={TH}>Venta</th>
                                    <th className={TH}>Tipo de pago</th>
                                    <th className={`${TH} text-right`}>Monto</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {resumen.sin_registrar.map((venta) => (
                                    <tr key={venta.venta_id}>
                                        <td className="px-4 py-2.5">
                                            <a href={`/ventas/${venta.venta_id}`} className="font-mono text-[13px] text-slate-800 hover:underline dark:text-slate-200">
                                                {venta.venta_numero}
                                            </a>
                                        </td>
                                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">{venta.tipo_pago || '—'}</td>
                                        <td className="px-4 py-2.5 text-right font-medium text-slate-900 tabular-nums dark:text-slate-100">{bs(venta.monto)}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="border-t border-slate-200 dark:border-slate-800">
                                    <td className="px-4 py-2.5 font-medium text-slate-600 dark:text-slate-300" colSpan={2}>
                                        Total pendiente de registrar
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-semibold text-amber-700 tabular-nums dark:text-amber-400">{bs(totalSinRegistrar)}</td>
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
