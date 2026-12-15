import { Link } from '@inertiajs/react';
import { AlertTriangle, Banknote, CheckCircle2, ChevronDown, ChevronRight, Clock, Info, Loader2, RefreshCw, Truck, XCircle } from 'lucide-react';
import { Fragment, useCallback, useEffect, useState } from 'react';

/**
 * Ventas aprobadas de esta caja (apertura) que salieron en una entrega, con lo que el chofer
 * registró en la confirmación de entrega. REFERENCIAL: no crea movimientos ni afecta el efectivo esperado.
 */

interface Montos {
    ventas: number;
    total: number;
    contado: number;
    credito: number;
    efectivo: number;
    transferencia: number;
    otros: number;
    por_cobrar: number;
    confirmadas: number;
    rechazadas: number;
    sin_confirmar: number;
}

interface Confirmacion {
    efectivo: number;
    transferencia: number;
    otros: number;
    recibido: number;
    tipo_confirmacion: string | null;
    tipo_entrega: string | null;
    confirmado_en: string | null;
}

interface VentaDetalle {
    id: number;
    numero: string;
    cliente: string | null;
    total: number;
    tipo_pago: string | null;
    es_credito: boolean;
    confirmacion: Confirmacion | null;
}

interface FilaEntrega extends Montos {
    id: number;
    numero: string;
    fecha_entrega: string | null;
    chofer: string | null;
    estado: { codigo: string; nombre: string; color: string | null } | null;
    detalle: VentaDetalle[];
}

interface VentaConDiferencia {
    venta_id: number;
    numero: string;
    cliente: string | null;
    entrega: string | null;
    total: number;
    registrado_efectivo: number;
    confirmado_efectivo: number;
    confirmado_transf: number;
    pendiente: number;
    motivos: Array<'sin_confirmar' | 'rechazada' | 'cobrado_qr' | 'cobrado_de_menos' | 'cobrado_de_mas'>;
}

interface Conciliacion {
    registrado_efectivo: number;
    registrado_transferencia: number;
    registrado_contado: number;
    confirmado_efectivo: number;
    confirmado_transferencia: number;
    por_cobrar: number;
    diferencia: number;
    efectivo_no_recibido: number;
    ventas_con_diferencia: VentaConDiferencia[];
}

interface Respuesta {
    apertura: { id: number; caja: string | null; desde: string };
    totales: Montos & { entregas: number };
    entregas: FilaEntrega[];
    conciliacion?: Conciliacion;
}

const MOTIVO: Record<VentaConDiferencia['motivos'][number], { texto: string; clase: string }> = {
    cobrado_qr: { texto: 'Cobrada por QR', clase: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300' },
    sin_confirmar: { texto: 'Sin confirmar', clase: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300' },
    cobrado_de_menos: { texto: 'Cobrada de menos', clase: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300' },
    cobrado_de_mas: { texto: 'Cobrada de más', clase: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300' },
    rechazada: { texto: 'Rechazada sin anular', clase: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300' },
};

const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const NUM = 'font-mono tabular-nums tracking-tight';
const TH = 'px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
const BTN_ICON =
    'inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-500 transition hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-white/[0.04]';
const C_EFECTIVO = 'text-emerald-700 dark:text-emerald-300';
const C_TRANSF = 'text-blue-700 dark:text-blue-300';
const C_CREDITO = 'text-violet-700 dark:text-violet-300';
const C_PENDIENTE = 'text-amber-700 dark:text-amber-300';

const bs = (n: number) => `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const plural = (n: number, s: string) => `${n} ${s}${n !== 1 ? 's' : ''}`;

interface Props {
    aperturaId: number;
    /** Efectivo esperado oficial de la caja (para estimar el efectivo físico) */
    efectivoEsperado?: number;
}

export function EntregasDelDiaCard({ aperturaId, efectivoEsperado }: Props) {
    const [datos, setDatos] = useState<Respuesta | null>(null);
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [abierto, setAbierto] = useState(() => localStorage.getItem('caja-entregas-dia-abierto') !== '0');
    const [expandidas, setExpandidas] = useState<Set<number>>(new Set());
    const [verTabla, setVerTabla] = useState(() => localStorage.getItem('caja-entregas-tabla-visible') !== '0');
    const alternarTabla = () =>
        setVerTabla((v) => {
            localStorage.setItem('caja-entregas-tabla-visible', v ? '0' : '1');
            return !v;
        });

    const cargar = useCallback(async () => {
        setCargando(true);
        setError(null);
        try {
            const r = await fetch(`/cajas/ventas-en-entregas?apertura_id=${aperturaId}`, { headers: { Accept: 'application/json' } });
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            setDatos((await r.json()) as Respuesta);
        } catch {
            setError('No se pudo cargar el resumen de entregas.');
        } finally {
            setCargando(false);
        }
    }, [aperturaId]);

    useEffect(() => {
        cargar();
    }, [cargar]);

    const alternar = () => {
        setAbierto((v) => {
            localStorage.setItem('caja-entregas-dia-abierto', v ? '0' : '1');
            return !v;
        });
    };

    const alternarEntrega = (id: number) =>
        setExpandidas((prev) => {
            const s = new Set(prev);
            if (s.has(id)) s.delete(id);
            else s.add(id);
            return s;
        });

    const t = datos?.totales;
    const cobrado = t ? t.efectivo + t.transferencia + t.otros : 0;
    const pct = (n: number) => (cobrado > 0 ? Math.round((n / cobrado) * 100) : 0);

    const kpis = t
        ? [
              {
                  etiqueta: 'Efectivo confirmado',
                  valor: t.efectivo,
                  detalle: `${pct(t.efectivo)}% de lo cobrado`,
                  borde: 'border-t-emerald-500',
                  color: C_EFECTIVO,
              },
              {
                  etiqueta: 'Transferencia / QR',
                  valor: t.transferencia,
                  detalle: `${pct(t.transferencia)}% de lo cobrado`,
                  borde: 'border-t-blue-500',
                  color: C_TRANSF,
              },
              { etiqueta: 'Crédito', valor: t.credito, detalle: 'No genera dinero en la entrega', borde: 'border-t-violet-500', color: C_CREDITO },
              {
                  etiqueta: 'Por cobrar',
                  valor: t.por_cobrar,
                  detalle: t.sin_confirmar ? `${plural(t.sin_confirmar, 'venta')} sin confirmar` : 'Contado no cobrado',
                  borde: 'border-t-amber-500',
                  color: C_PENDIENTE,
              },
              {
                  etiqueta: 'Total cobrado',
                  valor: cobrado,
                  detalle: t.total ? `${Math.round((cobrado / t.total) * 100)}% de ${bs(t.total)} vendidos` : 'Efectivo + transferencias',
                  borde: 'border-t-indigo-500',
                  color: 'text-indigo-700 dark:text-indigo-300',
                  destacado: true,
              },
          ]
        : [];

    return (
        <section className={`${CARD} overflow-hidden`}>
            {/* ── Barra ── */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5 dark:border-white/[0.07]">
                <button type="button" onClick={alternar} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-left">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300">
                        <Truck className="h-4 w-4" />
                    </span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Ventas de esta caja en entregas</span>
                    <span
                        className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-white/[0.06] dark:text-slate-300"
                        title="Montos registrados por los choferes en la confirmación de entrega. No se suman a la caja ni al efectivo esperado."
                    >
                        <Info className="h-3 w-3" />
                        Referencial · no afecta la caja
                    </span>
                    {t && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                            {plural(t.ventas, 'venta')} aprobada{t.ventas !== 1 ? 's' : ''} · {plural(t.entregas, 'entrega')} ·{' '}
                            <span className={`${NUM} font-medium text-slate-700 dark:text-slate-200`}>{bs(t.total)}</span>
                        </span>
                    )}
                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${abierto ? '' : '-rotate-90'}`} />
                </button>

                <button type="button" className={BTN_ICON} onClick={cargar} disabled={cargando} title="Actualizar">
                    {cargando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                </button>
            </div>

            {abierto && (
                <>
                    {error && (
                        <p className="flex items-center gap-2 px-4 py-3 text-xs text-rose-600 dark:text-rose-300">
                            <AlertTriangle className="h-4 w-4" />
                            {error}
                        </p>
                    )}

                    {!error && t && t.ventas === 0 && (
                        <p className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                            Ninguna venta aprobada de esta caja está asignada a una entrega todavía.
                        </p>
                    )}

                    {!error && t && t.ventas > 0 && (
                        <>
                            {/* ── KPIs por medio de pago ── */}
                            <div className="grid grid-cols-2 gap-px bg-slate-200 sm:grid-cols-3 lg:grid-cols-5 dark:bg-white/[0.07]">
                                {kpis.map((k) => (
                                    <div
                                        key={k.etiqueta}
                                        className={`border-t-2 px-4 py-3 ${'destacado' in k ? 'bg-indigo-50/60 dark:bg-indigo-500/[0.07]' : 'bg-white dark:bg-[#10151c]'} ${k.valor ? k.borde : 'border-t-transparent'}`}
                                    >
                                        <p className="text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                            {k.etiqueta}
                                        </p>
                                        <p
                                            className={`${NUM} mt-1 text-xl font-semibold ${k.valor ? k.color : 'text-slate-300 dark:text-slate-600'}`}
                                        >
                                            {bs(k.valor)}
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{k.detalle}</p>
                                    </div>
                                ))}
                            </div>

                            {datos?.conciliacion && <BloqueConciliacion c={datos.conciliacion} efectivoEsperado={efectivoEsperado} />}

                            {/* ── Detalle por entrega (ocultable; expandible a ventas con su confirmación) ── */}
                            <button
                                type="button"
                                onClick={alternarTabla}
                                aria-expanded={verTabla}
                                className="flex w-full items-center justify-between gap-2 border-t border-slate-200 px-4 py-2 text-left transition hover:bg-slate-50 dark:border-white/[0.07] dark:hover:bg-white/[0.03]"
                            >
                                <span className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-slate-600 uppercase dark:text-slate-300">
                                    <Truck className="h-3.5 w-3.5 text-slate-400" /> Detalle por entrega
                                    <span
                                        className={`${NUM} rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 normal-case dark:bg-white/[0.06] dark:text-slate-300`}
                                    >
                                        {plural(t.entregas, 'entrega')}
                                    </span>
                                </span>
                                <span className="flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                    {verTabla ? 'Ocultar' : 'Mostrar'}
                                    <ChevronDown className={`h-3.5 w-3.5 transition-transform ${verTabla ? 'rotate-180' : ''}`} />
                                </span>
                            </button>
                            {verTabla && (
                                <div className="max-h-[60vh] overflow-auto border-t border-slate-200 dark:border-white/[0.07]">
                                    <table className="w-full text-xs">
                                        <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#141a22]">
                                            <tr>
                                                <th className={`${TH} text-left`}>Entrega / venta</th>
                                                <th className={`${TH} text-left`}>Chofer / cliente</th>
                                                <th className={`${TH} text-center`}>Confirmación</th>
                                                <th className={`${TH} text-right`}>Total venta</th>
                                                <th className={`${TH} text-right`}>Efectivo</th>
                                                <th className={`${TH} text-right`}>Transf. / QR</th>
                                                <th className={`${TH} text-right`}>Crédito</th>
                                                <th className={`${TH} text-right`}>Por cobrar</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                            {datos!.entregas.map((e) => {
                                                const abiertaE = expandidas.has(e.id);
                                                return (
                                                    <Fragment key={e.id}>
                                                        <tr
                                                            className="cursor-pointer hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                                                            onClick={() => alternarEntrega(e.id)}
                                                        >
                                                            <td className="px-3 py-2">
                                                                <div className="flex items-center gap-1.5">
                                                                    <ChevronRight
                                                                        className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition ${abiertaE ? 'rotate-90' : ''}`}
                                                                    />
                                                                    <Link
                                                                        href={`/logistica/entregas/${e.id}`}
                                                                        onClick={(ev) => ev.stopPropagation()}
                                                                        className="font-medium text-slate-900 hover:text-sky-700 hover:underline dark:text-slate-100 dark:hover:text-sky-300"
                                                                    >
                                                                        {e.numero}
                                                                    </Link>
                                                                </div>
                                                                <div className="ml-5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                                                    {e.estado && (
                                                                        <span className="inline-flex items-center gap-1">
                                                                            <span
                                                                                className="h-1.5 w-1.5 rounded-full"
                                                                                style={{ backgroundColor: e.estado.color ?? '#94a3b8' }}
                                                                            />
                                                                            {e.estado.nombre}
                                                                        </span>
                                                                    )}
                                                                    {e.fecha_entrega && <span className="tabular-nums">· {e.fecha_entrega}</span>}
                                                                </div>
                                                            </td>
                                                            <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{e.chofer ?? '—'}</td>
                                                            <td className="px-3 py-2 text-center">
                                                                <span
                                                                    className={`${NUM} ${e.confirmadas === e.ventas ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-700 dark:text-slate-200'}`}
                                                                >
                                                                    {e.confirmadas}/{e.ventas}
                                                                </span>
                                                                {e.rechazadas > 0 && (
                                                                    <span className="ml-1 text-[11px] text-rose-600 dark:text-rose-300">
                                                                        · {e.rechazadas} rech.
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td
                                                                className={`${NUM} px-3 py-2 text-right font-medium text-slate-900 dark:text-slate-100`}
                                                            >
                                                                {bs(e.total)}
                                                            </td>
                                                            <Celda valor={e.efectivo} color={C_EFECTIVO} />
                                                            <Celda valor={e.transferencia} color={C_TRANSF} />
                                                            <Celda valor={e.credito} color={C_CREDITO} />
                                                            <Celda valor={e.por_cobrar} color={C_PENDIENTE} />
                                                        </tr>

                                                        {abiertaE &&
                                                            e.detalle.map((v) => {
                                                                const c = v.confirmacion;
                                                                const pendiente =
                                                                    !v.es_credito && c?.tipo_confirmacion !== 'RECHAZADO'
                                                                        ? Math.max(0, v.total - (c?.recibido ?? 0))
                                                                        : 0;
                                                                return (
                                                                    <tr key={v.id} className="bg-slate-50/60 dark:bg-white/[0.015]">
                                                                        <td className="py-1.5 pr-3 pl-10">
                                                                            <Link
                                                                                href={`/ventas/${v.id}`}
                                                                                className="text-slate-700 hover:text-sky-700 hover:underline dark:text-slate-300 dark:hover:text-sky-300"
                                                                            >
                                                                                {v.numero}
                                                                            </Link>
                                                                            <span className="ml-1.5 text-[11px] text-slate-400">{v.tipo_pago}</span>
                                                                        </td>
                                                                        <td
                                                                            className="max-w-[220px] truncate px-3 py-1.5 text-slate-600 dark:text-slate-400"
                                                                            title={v.cliente ?? ''}
                                                                        >
                                                                            {v.cliente ?? '—'}
                                                                        </td>
                                                                        <td className="px-3 py-1.5 text-center">
                                                                            <EstadoConfirmacion c={c} />
                                                                        </td>
                                                                        <td
                                                                            className={`${NUM} px-3 py-1.5 text-right text-slate-700 dark:text-slate-300`}
                                                                        >
                                                                            {bs(v.total)}
                                                                        </td>
                                                                        <Celda valor={c?.efectivo ?? 0} color={C_EFECTIVO} chica />
                                                                        <Celda valor={c?.transferencia ?? 0} color={C_TRANSF} chica />
                                                                        <Celda valor={v.es_credito ? v.total : 0} color={C_CREDITO} chica />
                                                                        <Celda valor={pendiente} color={C_PENDIENTE} chica />
                                                                    </tr>
                                                                );
                                                            })}
                                                    </Fragment>
                                                );
                                            })}
                                        </tbody>
                                        <tfoot className="sticky bottom-0 border-t border-slate-200 bg-slate-50 font-semibold dark:border-white/[0.07] dark:bg-[#141a22]">
                                            <tr>
                                                <td className="px-3 py-2 text-slate-700 dark:text-slate-200" colSpan={2}>
                                                    Total confirmado{' '}
                                                    <span className={`${NUM} ml-1 text-slate-900 dark:text-slate-100`}>{bs(cobrado)}</span>
                                                </td>
                                                <td className={`${NUM} px-3 py-2 text-center text-slate-700 dark:text-slate-200`}>
                                                    {t.confirmadas}/{t.ventas}
                                                </td>
                                                <td className={`${NUM} px-3 py-2 text-right text-slate-900 dark:text-slate-100`}>{bs(t.total)}</td>
                                                <Celda valor={t.efectivo} color={C_EFECTIVO} />
                                                <Celda valor={t.transferencia} color={C_TRANSF} />
                                                <Celda valor={t.credito} color={C_CREDITO} />
                                                <Celda valor={t.por_cobrar} color={C_PENDIENTE} />
                                            </tr>
                                        </tfoot>
                                    </table>
                                </div>
                            )}
                            {t.otros > 0 && (
                                <p className="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500 dark:border-white/[0.07] dark:text-slate-400">
                                    Además se registraron <span className={NUM}>{bs(t.otros)}</span> en otros medios (tarjeta, cheque).
                                </p>
                            )}
                        </>
                    )}

                    {!t && cargando && (
                        <p className="flex items-center justify-center gap-2 px-4 py-6 text-xs text-slate-500">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Cargando ventas en entregas…
                        </p>
                    )}
                </>
            )}
        </section>
    );
}

function Celda({ valor, color, chica = false }: { valor: number; color: string; chica?: boolean }) {
    return (
        <td className={`${NUM} px-3 ${chica ? 'py-1.5' : 'py-2'} text-right ${valor ? color : 'text-slate-300 dark:text-slate-600'}`}>
            {valor ? bs(valor) : '—'}
        </td>
    );
}

function EstadoConfirmacion({ c }: { c: Confirmacion | null }) {
    if (!c) {
        return (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                <Clock className="h-3 w-3" />
                Sin confirmar
            </span>
        );
    }
    if (c.tipo_confirmacion === 'RECHAZADO') {
        return (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                <XCircle className="h-3 w-3" />
                Rechazada
            </span>
        );
    }
    const parcial = c.tipo_entrega && c.tipo_entrega !== 'COMPLETA';
    return (
        <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                parcial
                    ? 'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
            }`}
            title={c.confirmado_en ? `Confirmada el ${c.confirmado_en}` : undefined}
        >
            <CheckCircle2 className="h-3 w-3" />
            {parcial ? 'Con novedad' : 'Confirmada'}
            {c.confirmado_en && <span className="font-normal opacity-70">· {c.confirmado_en}</span>}
        </span>
    );
}

/**
 * Conciliación referencial: lo que la caja registró como efectivo al vender, frente a lo que
 * confirmaron los choferes (efectivo / QR) y lo que falta cobrar. No modifica la caja.
 */
function BloqueConciliacion({ c, efectivoEsperado }: { c: Conciliacion; efectivoEsperado?: number }) {
    const [verDetalle, setVerDetalle] = useState(false);
    const cuadra = Math.abs(c.diferencia) < 0.01;
    const noRecibido = Math.max(0, c.efectivo_no_recibido);
    const fisicoEstimado = efectivoEsperado != null ? efectivoEsperado - c.efectivo_no_recibido : null;
    const lista = c.ventas_con_diferencia;

    return (
        <div className="border-t border-slate-200 dark:border-white/[0.07]">
            {/* Una sola línea: ¿cuadra? + efectivo físico estimado (los montos por medio ya están arriba) */}
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5">
                <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
                    <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            cuadra
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
                        }`}
                    >
                        {cuadra ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                        {cuadra ? 'Cuadra' : `No cuadra · ${bs(c.diferencia)}`}
                    </span>
                    <span className="text-slate-600 dark:text-slate-300">
                        Registrado en caja{' '}
                        <span className={`${NUM} font-semibold text-slate-900 dark:text-slate-100`}>{bs(c.registrado_contado)}</span>
                        {cuadra ? ' = efectivo + transf./QR + por cobrar' : ' ≠ efectivo + transf./QR + por cobrar: revisa el detalle'}
                    </span>
                </div>
                {fisicoEstimado != null && noRecibido > 0 && (
                    <div
                        className="flex items-center gap-2 text-xs"
                        title={`Efectivo esperado ${bs(efectivoEsperado ?? 0)} − ${bs(noRecibido)} registrados como efectivo que el chofer cobró por QR o aún no cobró. Referencial: no cambia el cierre.`}
                    >
                        <Banknote className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-slate-600 dark:text-slate-300">Efectivo físico estimado</span>
                        <span className={`${NUM} text-sm font-semibold text-emerald-700 dark:text-emerald-300`}>{bs(fisicoEstimado)}</span>
                        <Info className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                )}
            </div>

            {lista.length > 0 && (
                <div className="border-t border-slate-200 dark:border-white/[0.07]">
                    <button
                        type="button"
                        onClick={() => setVerDetalle((v) => !v)}
                        className="flex w-full items-center justify-between px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/[0.02]"
                    >
                        <span className="flex items-center gap-1.5">
                            <ChevronRight className={`h-3.5 w-3.5 transition ${verDetalle ? 'rotate-90' : ''}`} />
                            {plural(lista.length, 'venta')} explica{lista.length === 1 ? '' : 'n'} la diferencia entre lo registrado y lo cobrado
                        </span>
                        <span className="flex flex-wrap justify-end gap-1">
                            {(Object.keys(MOTIVO) as Array<keyof typeof MOTIVO>).map((m) => {
                                const n = lista.filter((v) => v.motivos.includes(m)).length;
                                return n ? (
                                    <span key={m} className={`rounded px-1.5 py-0.5 text-[11px] ${MOTIVO[m].clase}`}>
                                        {MOTIVO[m].texto}: {n}
                                    </span>
                                ) : null;
                            })}
                        </span>
                    </button>
                    {verDetalle && (
                        <div className="max-h-72 overflow-auto">
                            <table className="w-full text-xs">
                                <thead className="sticky top-0 bg-slate-50 dark:bg-[#141a22]">
                                    <tr>
                                        <th className={`${TH} text-left`}>Venta</th>
                                        <th className={`${TH} text-left`}>Cliente / entrega</th>
                                        <th className={`${TH} text-left`}>Motivo</th>
                                        <th className={`${TH} text-right`}>Registrado efvo.</th>
                                        <th className={`${TH} text-right`}>Efectivo</th>
                                        <th className={`${TH} text-right`}>Transf. / QR</th>
                                        <th className={`${TH} text-right`}>Pendiente</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                    {lista.map((v) => (
                                        <tr key={v.venta_id}>
                                            <td className="px-3 py-1.5 whitespace-nowrap">
                                                <Link
                                                    href={`/ventas/${v.venta_id}`}
                                                    className="text-slate-700 hover:text-sky-700 hover:underline dark:text-slate-300 dark:hover:text-sky-300"
                                                >
                                                    {v.numero}
                                                </Link>
                                            </td>
                                            <td className="max-w-[200px] px-3 py-1.5">
                                                <div className="truncate text-slate-700 dark:text-slate-300" title={v.cliente ?? ''}>
                                                    {v.cliente ?? '—'}
                                                </div>
                                                <div className="text-[11px] text-slate-400">{v.entrega}</div>
                                            </td>
                                            <td className="px-3 py-1.5">
                                                <div className="flex flex-wrap gap-1">
                                                    {v.motivos.map((m) => (
                                                        <span
                                                            key={m}
                                                            className={`rounded px-1.5 py-0.5 text-[11px] whitespace-nowrap ${MOTIVO[m].clase}`}
                                                        >
                                                            {MOTIVO[m].texto}
                                                        </span>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className={`${NUM} px-3 py-1.5 text-right text-slate-700 dark:text-slate-300`}>
                                                {bs(v.registrado_efectivo)}
                                            </td>
                                            <td
                                                className={`${NUM} px-3 py-1.5 text-right ${v.confirmado_efectivo ? C_EFECTIVO : 'text-slate-300 dark:text-slate-600'}`}
                                            >
                                                {v.confirmado_efectivo ? bs(v.confirmado_efectivo) : '—'}
                                            </td>
                                            <td
                                                className={`${NUM} px-3 py-1.5 text-right ${v.confirmado_transf ? C_TRANSF : 'text-slate-300 dark:text-slate-600'}`}
                                            >
                                                {v.confirmado_transf ? bs(v.confirmado_transf) : '—'}
                                            </td>
                                            <td
                                                className={`${NUM} px-3 py-1.5 text-right ${v.pendiente ? C_PENDIENTE : 'text-slate-300 dark:text-slate-600'}`}
                                            >
                                                {v.pendiente ? bs(v.pendiente) : '—'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
