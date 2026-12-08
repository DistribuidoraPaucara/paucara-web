import AppLayout from '@/layouts/app-layout';
import AnularDevolucionModal from '@/presentation/components/modals/AnularDevolucionModal';
import { UbicacionMapModal } from '@/presentation/pages/prestamos/clientes/components/UbicacionMapModal';
import { Link, usePage } from '@inertiajs/react';
import axios from 'axios';
import { AlertCircle, ArrowLeft, ChevronDown, ChevronRight, ExternalLink, Loader2, MapPin, MessageCircle, Trash2 } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';

interface PrestamoEventoShow {
    id: number;
    nombre_evento: string;
    encargado_evento?: string;
    direccion_evento?: string;
    vehiculo_asignado?: string;
    telefono_uno?: string;
    telefono_dos?: string;
    almacenes_prestables_id: number;
    cantidad: number;
    monto_garantia: string;
    fecha_prestamo: string;
    fecha_entrega?: string;
    fecha_esperada_devolucion: string;
    estado: string;
    observaciones?: string;
    cliente?: any;
    almacen?: any;
    chofer?: any;
    creador?: any;
    ubicacion?: any;
    ventas?: any[];
    detalles?: any[];
    devoluciones?: any[];
}

/* ── Estilos compartidos ─────────────────────────────────────────────── */
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TH = 'px-3 py-2 text-left text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TD = 'px-3 py-2.5 align-middle';
const BTN_SEC =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

const PILL: Record<string, string> = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    amber: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    sky: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30',
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
    slate: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40',
};

const ESTADOS_PRESTAMO: Record<string, { tono: string; label: string }> = {
    ACTIVO: { tono: 'sky', label: 'Activo' },
    PARCIALMENTE_DEVUELTO: { tono: 'amber', label: 'Parcialmente devuelto' },
    COMPLETAMENTE_DEVUELTO: { tono: 'emerald', label: 'Devuelto' },
    CANCELADO: { tono: 'slate', label: 'Cancelado' },
};

function Pill({ tono, children }: { tono: string; children: ReactNode }) {
    return (
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap ring-1 ring-inset ${PILL[tono] ?? PILL.slate}`}>
            {children}
        </span>
    );
}

function EstadoPrestamo({ estado }: { estado: string }) {
    const e = ESTADOS_PRESTAMO[estado] ?? { tono: 'slate', label: estado ? estado.replace(/_/g, ' ').toLowerCase() : '—' };
    return <Pill tono={e.tono}>{e.label}</Pill>;
}

/* ── Fechas: los campos de solo fecha se leen en hora local ──────────── */
function fechaLocal(valor?: string | null): Date | null {
    if (!valor) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fmtFecha(valor?: string | null): string {
    const d = fechaLocal(valor);
    return d ? d.toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
}

function fmtFechaHora(valor?: string | null): string {
    if (!valor) return '—';
    const d = new Date(valor);
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('es-BO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function diasHasta(valor?: string | null): number | null {
    const d = fechaLocal(valor);
    if (!d) return null;
    const hoy = new Date();
    const h = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    return Math.round((d.getTime() - h.getTime()) / 86_400_000);
}

/** Número para wa.me: solo dígitos; los celulares bolivianos de 8 dígitos llevan el prefijo 591. */
const numeroWhatsApp = (telefono: string) => {
    const digitos = telefono.replace(/\D/g, '');
    return digitos.length === 8 ? `591${digitos}` : digitos;
};

const bs = (n: number) => `Bs ${n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/* ── Piezas de layout ────────────────────────────────────────────────── */
function Fila({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex items-baseline justify-between gap-3 py-1.5">
            <dt className="shrink-0 text-[13px] text-slate-500 dark:text-slate-400">{label}</dt>
            <dd className="min-w-0 truncate text-right text-[13px] font-medium text-slate-900 dark:text-slate-100">{children}</dd>
        </div>
    );
}

function Bloque({ titulo, accion, children }: { titulo: string; accion?: ReactNode; children: ReactNode }) {
    return (
        <section className={CARD}>
            <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                <h2 className={EYEBROW}>{titulo}</h2>
                {accion}
            </header>
            <div className="px-4 py-2">{children}</div>
        </section>
    );
}

function Barra({ valor }: { valor: number }) {
    return (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, Math.max(0, valor))}%` }} />
        </div>
    );
}

export default function PrestamosEventosShow() {
    const { url } = usePage();
    const prestamoId = url.split('?')[0].split('/').pop();
    const [prestamo, setPrestamo] = useState<PrestamoEventoShow | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [tab, setTab] = useState<'devoluciones' | 'articulos'>('devoluciones');
    const [expandedDetalles, setExpandedDetalles] = useState<number[]>([]);
    const [expandedDevoluciones, setExpandedDevoluciones] = useState<number[]>([]);
    const [modalAnularOpen, setModalAnularOpen] = useState(false);
    const [devolucionSeleccionada, setDevolucionSeleccionada] = useState<{ id: number; numero: number } | null>(null);
    const [modalUbicacionOpen, setModalUbicacionOpen] = useState(false);

    const cargarPrestamo = async (id: string | number) => {
        try {
            setLoading(true);
            setError(null);
            const response = await axios.get(`/api/prestamos-evento/${id}`);
            setPrestamo(response.data.data);
        } catch (err: any) {
            console.error('Error cargando préstamo:', err.response?.data || err.message);
            setError(err.response?.data?.message || 'No se pudo cargar el préstamo.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (prestamoId) cargarPrestamo(prestamoId);
    }, [prestamoId]);

    const devolucionesActivas = useMemo(() => prestamo?.devoluciones?.filter((d: any) => d.estado !== 'ANULADA') ?? [], [prestamo]);

    /** Unidades devueltas por detalle: buen estado (cantidad_devuelta) + dañadas (cantidad_dañada_total), igual que el backend. */
    const devueltoPorDetalle = useMemo(() => {
        const mapa = new Map<number, number>();
        devolucionesActivas.forEach((dev: any) =>
            dev.detalles?.forEach((det: any) => {
                const id = (det.prestamo_evento_detalle ?? det.prestamoEventoDetalle)?.id;
                if (id != null) mapa.set(id, (mapa.get(id) ?? 0) + Number(det.cantidad_devuelta || 0) + Number(det.cantidad_dañada_total || 0));
            }),
        );
        return mapa;
    }, [devolucionesActivas]);

    const resumenData = useMemo(() => {
        const detalles = prestamo?.detalles ?? [];
        const total = detalles.reduce((s: number, d: any) => s + Number(d.cantidad_prestada || 0), 0);
        const devuelto = detalles.reduce((s: number, d: any) => s + (devueltoPorDetalle.get(d.id) ?? 0), 0);
        const faltante = Math.max(0, total - devuelto);
        const tasa = total > 0 ? Math.round((devuelto / total) * 100) : 0;
        const danado = devolucionesActivas.reduce(
            (s: number, dev: any) => s + (dev.detalles ?? []).reduce((a: number, d: any) => a + Number(d.cantidad_dañada_total || 0), 0),
            0,
        );
        const cobrado = devolucionesActivas.reduce((s: number, dev: any) => s + Number(dev.monto_cobrado_daño_total || 0), 0);
        const garantiaArticulos = detalles.reduce(
            (s: number, d: any) => s + Number(d.prestable?.condiciones?.[0]?.monto_garantia || 0) * Number(d.cantidad_prestada || 0),
            0,
        );
        return { total, devuelto, faltante, tasa, danado, cobrado, garantiaArticulos };
    }, [prestamo, devueltoPorDetalle, devolucionesActivas]);

    const toggle = (set: typeof setExpandedDetalles, id: number) => set((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

    /* ── Estados de carga ─────────────────────────────────────────────── */
    if (loading && !prestamo) {
        return (
            <AppLayout>
                <div className="flex flex-1 items-center justify-center gap-2 bg-slate-50/60 p-10 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" /> Cargando préstamo…
                </div>
            </AppLayout>
        );
    }

    if (!prestamo) {
        return (
            <AppLayout>
                <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-slate-50/60 p-10 dark:bg-slate-950">
                    <AlertCircle className="h-6 w-6 text-rose-500" />
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Préstamo no encontrado</p>
                    {error && <p className="text-[13px] text-slate-500 dark:text-slate-400">{error}</p>}
                    <Link href="/prestamos/eventos" className={BTN_SEC}>
                        <ArrowLeft className="h-3.5 w-3.5" /> Volver a préstamos
                    </Link>
                </div>
            </AppLayout>
        );
    }

    const evento = prestamo.nombre_evento || 'Evento sin nombre';
    const cliente = prestamo.cliente?.nombre || prestamo.cliente?.razon_social || null;
    const ventas = prestamo.ventas ?? [];
    const direccion = prestamo.direccion_evento || prestamo.ubicacion?.direccion || '';
    const pendiente = prestamo.estado === 'ACTIVO' || prestamo.estado === 'PARCIALMENTE_DEVUELTO';
    const dias = diasHasta(prestamo.fecha_esperada_devolucion);
    const ubic = prestamo.ubicacion;
    const tieneCoords = Boolean(ubic?.latitud && ubic?.longitud);
    const devoluciones = prestamo.devoluciones ?? [];
    const detalles = prestamo.detalles ?? [];

    let plazo: ReactNode = null;
    if (pendiente && dias != null) {
        if (dias < 0) plazo = <Pill tono="rose">Vencido hace {-dias} {-dias === 1 ? 'día' : 'días'}</Pill>;
        else if (dias === 0) plazo = <Pill tono="amber">Vence hoy</Pill>;
        else plazo = <Pill tono={dias <= 2 ? 'amber' : 'slate'}>Faltan {dias} {dias === 1 ? 'día' : 'días'}</Pill>;
    }

    return (
        <AppLayout>
            <div className="flex flex-1 flex-col gap-4 bg-slate-50/60 p-4 md:p-6 dark:bg-slate-950">
                {/* ENCABEZADO */}
                <div className="flex flex-wrap items-center gap-3">
                    <Link
                        href="/prestamos/eventos"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                        aria-label="Volver"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </Link>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Préstamo #{prestamo.id}</h1>
                            <EstadoPrestamo estado={prestamo.estado} />
                            {plazo}
                        </div>
                        <p className="truncate text-[13px] text-slate-500 dark:text-slate-400">
                            {evento} · prestado el {fmtFecha(prestamo.fecha_prestamo)}
                            {prestamo.creador?.name && <> · por {prestamo.creador.name}</>}
                        </p>
                    </div>
                    {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
                </div>

                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                    {/* COLUMNA PRINCIPAL */}
                    <div className="flex min-w-0 flex-col gap-4">
                        {/* KPIs */}
                        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 md:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
                            {[
                                { label: 'Prestado', valor: resumenData.total, cls: 'text-slate-900 dark:text-slate-100' },
                                { label: 'Devuelto', valor: resumenData.devuelto, cls: 'text-emerald-600 dark:text-emerald-400' },
                                {
                                    label: 'Pendiente',
                                    valor: resumenData.faltante,
                                    cls: resumenData.faltante > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400',
                                },
                            ].map((k) => (
                                <div key={k.label} className="bg-white p-4 dark:bg-slate-900">
                                    <p className={EYEBROW}>{k.label}</p>
                                    <p className={`mt-1 text-2xl font-semibold tabular-nums ${k.cls}`}>
                                        {k.valor}
                                        <span className="ml-1 text-[13px] font-normal text-slate-400">u.</span>
                                    </p>
                                </div>
                            ))}
                            <div className="bg-white p-4 dark:bg-slate-900">
                                <p className={EYEBROW}>Avance</p>
                                <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">{resumenData.tasa}%</p>
                                <div className="mt-2">
                                    <Barra valor={resumenData.tasa} />
                                </div>
                            </div>
                        </div>

                        {/* TABS */}
                        <section className={CARD}>
                            <div className="flex gap-4 border-b border-slate-200 px-4 dark:border-slate-800">
                                {(
                                    [
                                        ['devoluciones', 'Devoluciones', devoluciones.length],
                                        ['articulos', 'Artículos prestados', detalles.length],
                                    ] as const
                                ).map(([id, label, n]) => (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => setTab(id)}
                                        className={`flex items-center gap-1.5 border-b-2 py-2.5 text-[13px] font-medium transition-colors ${
                                            tab === id
                                                ? 'border-slate-900 text-slate-900 dark:border-slate-100 dark:text-slate-100'
                                                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                                        }`}
                                    >
                                        {label}
                                        <span className="rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                                            {n}
                                        </span>
                                    </button>
                                ))}
                            </div>

                            {/* TAB: ARTÍCULOS */}
                            {tab === 'articulos' &&
                                (detalles.length > 0 ? (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-[13px]">
                                            <thead className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/40">
                                                <tr>
                                                    <th className={TH}>Artículo</th>
                                                    <th className={`${TH} text-right`}>Prestado</th>
                                                    <th className={`${TH} text-right`}>Devuelto</th>
                                                    <th className={`${TH} text-right`}>Pendiente</th>
                                                    <th className={`${TH} w-40`}>Avance</th>
                                                    <th className={`${TH} text-right`}>Garantía</th>
                                                    <th className={TH}>Estado</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {detalles.map((detalle: any) => {
                                                    const prestado = Number(detalle.cantidad_prestada || 0);
                                                    const devuelto = devueltoPorDetalle.get(detalle.id) ?? 0;
                                                    const falta = Math.max(0, prestado - devuelto);
                                                    const avance = prestado > 0 ? Math.min(100, Math.round((devuelto / prestado) * 100)) : 0;
                                                    const garantiaUnit = Number(detalle.prestable?.condiciones?.[0]?.monto_garantia || 0);
                                                    const abierto = expandedDetalles.includes(detalle.id);
                                                    const almacenes = detalle.almacenes ?? [];

                                                    return (
                                                        <Fragment key={detalle.id}>
                                                            <tr
                                                                className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                                                onClick={() => toggle(setExpandedDetalles, detalle.id)}
                                                            >
                                                                <td className={TD}>
                                                                    <div className="flex items-center gap-2">
                                                                        {abierto ? (
                                                                            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                                                                        ) : (
                                                                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                                                        )}
                                                                        <div className="min-w-0">
                                                                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                                                                                {detalle.prestable?.nombre || 'N/D'}
                                                                            </p>
                                                                            {detalle.prestable?.tipo && (
                                                                                <p className="text-[12px] text-slate-500 capitalize dark:text-slate-400">
                                                                                    {String(detalle.prestable.tipo).toLowerCase()}
                                                                                </p>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                </td>
                                                                <td className={`${TD} text-right font-medium tabular-nums`}>{prestado}</td>
                                                                <td className={`${TD} text-right font-medium text-emerald-600 tabular-nums dark:text-emerald-400`}>
                                                                    {devuelto}
                                                                </td>
                                                                <td
                                                                    className={`${TD} text-right font-medium tabular-nums ${
                                                                        falta > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'
                                                                    }`}
                                                                >
                                                                    {falta}
                                                                </td>
                                                                <td className={TD}>
                                                                    <div className="flex items-center gap-2">
                                                                        <Barra valor={avance} />
                                                                        <span className="w-9 text-right text-[12px] text-slate-500 tabular-nums">{avance}%</span>
                                                                    </div>
                                                                </td>
                                                                <td className={`${TD} text-right tabular-nums`}>{bs(garantiaUnit * prestado)}</td>
                                                                <td className={TD}>
                                                                    <EstadoPrestamo estado={detalle.estado} />
                                                                </td>
                                                            </tr>
                                                            {abierto && (
                                                                <tr className="bg-slate-50/70 dark:bg-slate-800/30">
                                                                    <td colSpan={7} className="px-4 py-3 pl-10">
                                                                        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
                                                                            <div>
                                                                                <p className={`${EYEBROW} mb-1.5`}>Salida por almacén</p>
                                                                                {almacenes.length > 0 ? (
                                                                                    <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                                                                                        {almacenes.map((a: any, idx: number) => (
                                                                                            <li key={idx} className="flex justify-between px-3 py-1.5">
                                                                                                <span className="text-slate-700 dark:text-slate-300">
                                                                                                    {a.almacen?.nombre || `Almacén ${a.almacenes_prestables_id}`}
                                                                                                </span>
                                                                                                <span className="font-medium tabular-nums">{a.cantidad}</span>
                                                                                            </li>
                                                                                        ))}
                                                                                    </ul>
                                                                                ) : (
                                                                                    <p className="text-slate-500 dark:text-slate-400">Sin distribución registrada</p>
                                                                                )}
                                                                            </div>
                                                                            <div>
                                                                                <p className={`${EYEBROW} mb-1.5`}>Garantía</p>
                                                                                <dl className="rounded-md border border-slate-200 bg-white px-3 py-1 dark:border-slate-800 dark:bg-slate-900">
                                                                                    <Fila label="Por unidad">{bs(garantiaUnit)}</Fila>
                                                                                    <Fila label={`Total (${prestado} u.)`}>{bs(garantiaUnit * prestado)}</Fila>
                                                                                </dl>
                                                                            </div>
                                                                        </div>
                                                                    </td>
                                                                </tr>
                                                            )}
                                                        </Fragment>
                                                    );
                                                })}
                                            </tbody>
                                            <tfoot className="border-t border-slate-200 bg-slate-50/80 font-medium dark:border-slate-800 dark:bg-slate-800/40">
                                                <tr>
                                                    <td className={`${TD} pl-9 text-slate-600 dark:text-slate-300`}>Total</td>
                                                    <td className={`${TD} text-right tabular-nums`}>{resumenData.total}</td>
                                                    <td className={`${TD} text-right text-emerald-600 tabular-nums dark:text-emerald-400`}>{resumenData.devuelto}</td>
                                                    <td className={`${TD} text-right text-rose-600 tabular-nums dark:text-rose-400`}>{resumenData.faltante}</td>
                                                    <td className={`${TD} text-[12px] text-slate-500`}>{resumenData.tasa}% devuelto</td>
                                                    <td className={`${TD} text-right tabular-nums`}>{bs(resumenData.garantiaArticulos)}</td>
                                                    <td />
                                                </tr>
                                            </tfoot>
                                        </table>
                                    </div>
                                ) : (
                                    <p className="px-4 py-10 text-center text-[13px] text-slate-500 dark:text-slate-400">Este préstamo no tiene artículos.</p>
                                ))}

                            {/* TAB: DEVOLUCIONES */}
                            {tab === 'devoluciones' &&
                                (devoluciones.length > 0 ? (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-[13px]">
                                            <thead className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/40">
                                                <tr>
                                                    <th className={TH}>Devolución</th>
                                                    <th className={TH}>Fecha</th>
                                                    <th className={`${TH} text-right`}>Devuelto</th>
                                                    <th className={`${TH} text-right`}>Dañado</th>
                                                    <th className={`${TH} text-right`}>Cobro daño</th>
                                                    <th className={TH}>Registró</th>
                                                    <th className={TH}>Estado</th>
                                                    <th className={`${TH} text-right`}>
                                                        <span className="sr-only">Acciones</span>
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {devoluciones.map((dev: any) => {
                                                    const abierto = expandedDevoluciones.includes(dev.id);
                                                    const anulada = dev.estado === 'ANULADA';
                                                    const dets = dev.detalles ?? [];
                                                    const devuelto = dets.reduce((s: number, d: any) => s + Number(d.cantidad_devuelta || 0) + Number(d.cantidad_dañada_total || 0), 0);
                                                    const danado = dets.reduce((s: number, d: any) => s + Number(d.cantidad_dañada_total || 0), 0);
                                                    const apagado = anulada ? 'text-slate-400 line-through dark:text-slate-500' : '';

                                                    return (
                                                        <Fragment key={dev.id}>
                                                            <tr
                                                                className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                                                onClick={() => toggle(setExpandedDevoluciones, dev.id)}
                                                            >
                                                                <td className={TD}>
                                                                    <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                                                                        {abierto ? (
                                                                            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                                                                        ) : (
                                                                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                                                        )}
                                                                        #{dev.id}
                                                                    </div>
                                                                </td>
                                                                <td className={`${TD} whitespace-nowrap text-slate-700 dark:text-slate-300`}>
                                                                    {fmtFecha(dev.fecha_devolucion)}
                                                                </td>
                                                                <td className={`${TD} text-right font-medium tabular-nums ${apagado}`}>{devuelto}</td>
                                                                <td
                                                                    className={`${TD} text-right tabular-nums ${
                                                                        apagado || (danado > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400')
                                                                    }`}
                                                                >
                                                                    {danado}
                                                                </td>
                                                                <td className={`${TD} text-right tabular-nums ${apagado}`}>
                                                                    {Number(dev.monto_cobrado_daño_total || 0) > 0 ? bs(Number(dev.monto_cobrado_daño_total)) : '—'}
                                                                </td>
                                                                <td className={`${TD} max-w-40 truncate text-slate-700 dark:text-slate-300`}>
                                                                    {dev.creador?.name || 'Sistema'}
                                                                </td>
                                                                <td className={TD}>
                                                                    <Pill tono={anulada ? 'rose' : 'emerald'}>{anulada ? 'Anulada' : 'Activa'}</Pill>
                                                                </td>
                                                                <td className={`${TD} text-right`}>
                                                                    {dev.estado === 'ACTIVA' && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                setDevolucionSeleccionada({ id: dev.id, numero: dev.id });
                                                                                setModalAnularOpen(true);
                                                                            }}
                                                                            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                                                                        >
                                                                            <Trash2 className="h-3.5 w-3.5" />
                                                                            Anular
                                                                        </button>
                                                                    )}
                                                                </td>
                                                            </tr>

                                                            {abierto && (
                                                                <tr className="bg-slate-50/70 dark:bg-slate-800/30">
                                                                    <td colSpan={8} className="px-4 py-3 pl-10">
                                                                        {anulada && (
                                                                            <div className="mb-3 flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                                                                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                                                                <div>
                                                                                    <p className="font-medium">
                                                                                        Anulada por {dev.anulador?.name || 'Sistema'} · {fmtFechaHora(dev.fecha_anulacion)}
                                                                                    </p>
                                                                                    {dev.razon_anulacion && <p className="mt-0.5">{dev.razon_anulacion}</p>}
                                                                                </div>
                                                                            </div>
                                                                        )}

                                                                        {dets.length > 0 ? (
                                                                            <div className="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                                                                                <table className="w-full text-[13px]">
                                                                                    <thead className="border-b border-slate-200 dark:border-slate-800">
                                                                                        <tr>
                                                                                            <th className={TH}>Artículo / almacén</th>
                                                                                            <th className={`${TH} text-right`}>Devuelto</th>
                                                                                            <th className={`${TH} text-right`}>Dañado</th>
                                                                                            <th className={`${TH} text-right`}>Buen estado</th>
                                                                                        </tr>
                                                                                    </thead>
                                                                                    <tbody>
                                                                                        {dets.map((d: any, idx: number) => {
                                                                                            const bueno = Number(d.cantidad_devuelta || 0);
                                                                                            const dn = Number(d.cantidad_dañada_total || 0);
                                                                                            const dv = bueno + dn;
                                                                                            const porAlmacen = d.devoluciones_almacenes ?? d.devolucionesAlmacenes ?? [];
                                                                                            return (
                                                                                                <Fragment key={d.id ?? idx}>
                                                                                                    <tr className="border-t border-slate-100 first:border-t-0 dark:border-slate-800">
                                                                                                        <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                                                                                                            {(d.prestamo_evento_detalle ?? d.prestamoEventoDetalle)?.prestable?.nombre || 'N/D'}
                                                                                                        </td>
                                                                                                        <td className="px-3 py-2 text-right font-medium tabular-nums">{dv}</td>
                                                                                                        <td
                                                                                                            className={`px-3 py-2 text-right tabular-nums ${
                                                                                                                dn > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'
                                                                                                            }`}
                                                                                                        >
                                                                                                            {dn}
                                                                                                        </td>
                                                                                                        <td className="px-3 py-2 text-right text-emerald-600 tabular-nums dark:text-emerald-400">
                                                                                                            {bueno}
                                                                                                        </td>
                                                                                                    </tr>
                                                                                                    {porAlmacen.map((a: any, j: number) => (
                                                                                                        <tr key={j} className="text-[12px] text-slate-500 dark:text-slate-400">
                                                                                                            <td className="py-1 pr-3 pl-7">↳ {a.almacen?.nombre || `Almacén ${a.almacenes_prestables_id}`}</td>
                                                                                                            <td className="px-3 py-1 text-right tabular-nums">{Number(a.cantidad_devuelta || 0) + Number(a.cantidad_dañada_total || 0)}</td>
                                                                                                            <td className="px-3 py-1 text-right tabular-nums">{Number(a.cantidad_dañada_total || 0)}</td>
                                                                                                            <td className="px-3 py-1 text-right tabular-nums">
                                                                                                                {Number(a.cantidad_devuelta || 0)}
                                                                                                            </td>
                                                                                                        </tr>
                                                                                                    ))}
                                                                                                </Fragment>
                                                                                            );
                                                                                        })}
                                                                                    </tbody>
                                                                                </table>
                                                                            </div>
                                                                        ) : (
                                                                            <p className="text-slate-500 dark:text-slate-400">Sin detalle registrado.</p>
                                                                        )}

                                                                        <p className="mt-2 text-[12px] text-slate-500 dark:text-slate-400">
                                                                            Registrada por {dev.creador?.name || 'Sistema'} · {fmtFechaHora(dev.created_at)}
                                                                            {Number(dev.monto_cobrado_daño_total || 0) > 0 && (
                                                                                <> · cobro por daño {bs(Number(dev.monto_cobrado_daño_total))}</>
                                                                            )}
                                                                        </p>
                                                                    </td>
                                                                </tr>
                                                            )}
                                                        </Fragment>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <p className="px-4 py-10 text-center text-[13px] text-slate-500 dark:text-slate-400">
                                        Aún no se registraron devoluciones.
                                    </p>
                                ))}
                        </section>
                    </div>

                    {/* COLUMNA LATERAL */}
                    <aside className="flex flex-col gap-4 lg:sticky lg:top-4">
                        <Bloque titulo="Evento">
                            <p className="truncate pt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{evento}</p>
                            <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                                {prestamo.encargado_evento && <Fila label="Encargado">{prestamo.encargado_evento}</Fila>}
                                {cliente && (
                                    <Fila label="Cliente">
                                        {cliente}
                                        {prestamo.cliente?.nit && <span className="ml-1 font-mono text-[12px] font-normal text-slate-500">· {prestamo.cliente.nit}</span>}
                                    </Fila>
                                )}
                            </dl>
                            {(prestamo.telefono_uno || prestamo.telefono_dos) && (
                                <div className="mt-2 flex flex-wrap gap-2 pb-1">
                                    {[prestamo.telefono_uno, prestamo.telefono_dos].filter(Boolean).map((t) => (
                                        <a
                                            key={t}
                                            href={`https://wa.me/${numeroWhatsApp(t as string)}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            title="Escribir por WhatsApp"
                                            className={`${BTN_SEC} text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10`}
                                        >
                                            <MessageCircle className="h-3.5 w-3.5" />
                                            <span className="font-mono">{t}</span>
                                        </a>
                                    ))}
                                </div>
                            )}
                        </Bloque>

                        <Bloque titulo="Plazo y garantía">
                            <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                                <Fila label="Prestado">{fmtFecha(prestamo.fecha_prestamo)}</Fila>
                                {prestamo.fecha_entrega && <Fila label="Entrega">{fmtFecha(prestamo.fecha_entrega)}</Fila>}
                                <Fila label="Devolución esperada">{fmtFecha(prestamo.fecha_esperada_devolucion)}</Fila>
                                <Fila label="Garantía">{bs(Number(prestamo.monto_garantia || 0))}</Fila>
                                {resumenData.danado > 0 && <Fila label="Unidades dañadas">{resumenData.danado}</Fila>}
                                {resumenData.cobrado > 0 && <Fila label="Cobrado por daño">{bs(resumenData.cobrado)}</Fila>}
                            </dl>
                        </Bloque>

                        <Bloque titulo="Despacho">
                            <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                                <Fila label="Almacén">{prestamo.almacen?.nombre || '—'}</Fila>
                                <Fila label="Chofer">{prestamo.chofer?.name || '—'}</Fila>
                                <Fila label="Vehículo">{prestamo.vehiculo_asignado || '—'}</Fila>
                                <Fila label={ventas.length > 1 ? 'Ventas' : 'Venta'}>
                                    {ventas.length > 0 ? (
                                        <span className="inline-flex flex-wrap justify-end gap-x-2">
                                            {ventas.map((v: any) => (
                                                <a
                                                    key={v.id}
                                                    href={`/ventas/${v.id}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 text-sky-700 hover:underline dark:text-sky-400"
                                                >
                                                    #{v.id}
                                                    <ExternalLink className="h-3 w-3" />
                                                </a>
                                            ))}
                                        </span>
                                    ) : (
                                        <span className="text-slate-400">Sin venta</span>
                                    )}
                                </Fila>
                            </dl>
                        </Bloque>

                        {(ubic || direccion) && (
                            <Bloque
                                titulo="Ubicación"
                                accion={
                                    tieneCoords ? (
                                        <button type="button" onClick={() => setModalUbicacionOpen(true)} className={BTN_SEC}>
                                            <MapPin className="h-3.5 w-3.5" /> Ver en mapa
                                        </button>
                                    ) : undefined
                                }
                            >
                                <div className="py-1">
                                    <p className="text-[13px] font-medium text-slate-900 dark:text-slate-100">{direccion || 'Sin dirección'}</p>
                                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                        {ubic?.localidad?.nombre && <span className="text-[12px] text-slate-500 dark:text-slate-400">{ubic.localidad.nombre}</span>}
                                        {ubic?.es_ubicacion_manual && <Pill tono="slate">Ubicación manual</Pill>}
                                        {!tieneCoords && <Pill tono="amber">Sin coordenadas</Pill>}
                                    </div>
                                </div>
                            </Bloque>
                        )}

                        {prestamo.observaciones && (
                            <Bloque titulo="Observaciones">
                                <p className="py-1 text-[13px] whitespace-pre-line text-slate-700 dark:text-slate-300">{prestamo.observaciones}</p>
                            </Bloque>
                        )}
                    </aside>
                </div>

                {/* MODAL ANULAR DEVOLUCIÓN */}
                {devolucionSeleccionada && (
                    <AnularDevolucionModal
                        prestamo_id={prestamo.id}
                        devolucion_id={devolucionSeleccionada.id}
                        devolucion_numero={devolucionSeleccionada.numero}
                        isOpen={modalAnularOpen}
                        onClose={() => {
                            setModalAnularOpen(false);
                            setDevolucionSeleccionada(null);
                        }}
                        onAnulada={() => {
                            if (prestamoId) cargarPrestamo(prestamoId);
                        }}
                        endpoint="/api/prestamos-evento"
                    />
                )}

                {/* MODAL VER UBICACIÓN EN MAPA */}
                {ubic && tieneCoords && (
                    <UbicacionMapModal
                        isOpen={modalUbicacionOpen}
                        onClose={() => setModalUbicacionOpen(false)}
                        onSelect={() => setModalUbicacionOpen(false)}
                        localidades={[]}
                        ubicacionInicial={{
                            latitud: parseFloat(ubic.latitud),
                            longitud: parseFloat(ubic.longitud),
                        }}
                        mostrarSelectLocalidad={false}
                        soloLectura
                    />
                )}
            </div>
        </AppLayout>
    );
}
