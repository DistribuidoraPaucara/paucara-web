import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import AnularDevolucionModal from '@/presentation/components/modals/AnularDevolucionModal';
import AnularPrestamoModal from '@/presentation/components/modals/AnularPrestamoModal';
import { UbicacionMapModal } from '@/presentation/pages/prestamos/clientes/components/UbicacionMapModal';
import { AgregarUbicacionPrestamo } from '@/presentation/pages/prestamos/components/AgregarUbicacionPrestamo';
import { type BreadcrumbItem } from '@/types';
import { Head, Link, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    ArrowLeft,
    CalendarClock,
    ChevronDown,
    ChevronRight,
    ExternalLink,
    Loader2,
    MapPin,
    MessageCircle,
    PartyPopper,
    Printer,
    RotateCcw,
    StickyNote,
    Trash2,
    Truck,
    XCircle,
    type LucideIcon,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';

interface PrestamoEventoShow {
    id: number;
    nombre_evento: string;
    referencia?: string | null;
    solo_deuda?: boolean;
    encargado_evento?: string;
    direccion_evento?: string;
    vehiculo_asignado?: string;
    telefono_uno?: string;
    telefono_dos?: string;
    almacenes_prestables_id: number;
    cantidad: number;
    monto_garantia: string;
    fecha_prestamo: string;
    created_at?: string | null;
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
const TH = 'px-3 py-2 text-left text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const THEAD = 'border-b border-slate-200 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]';
const TD = 'px-3 py-2.5 align-middle';
const BTN_SEC =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[13px] font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/40 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const BTN_PRI =
    'inline-flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-[13px] font-semibold text-white shadow-sm transition hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400';

type Tono = 'blue' | 'rose' | 'amber' | 'violet' | 'emerald' | 'indigo';
const TONO_ICONO: Record<Tono, string> = {
    blue: 'bg-blue-50 text-blue-600 ring-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/30',
    rose: 'bg-rose-50 text-rose-600 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30',
    amber: 'bg-amber-50 text-amber-600 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30',
    violet: 'bg-violet-50 text-violet-600 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30',
    emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30',
    indigo: 'bg-indigo-50 text-indigo-600 ring-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-500/30',
};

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
        <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap ring-1 ring-inset ${PILL[tono] ?? PILL.slate}`}
        >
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
    return isNaN(d.getTime())
        ? '—'
        : d.toLocaleString('es-BO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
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

function Bloque({
    titulo,
    accion,
    children,
    icono: Icono,
    tono = 'blue',
}: {
    titulo: string;
    accion?: ReactNode;
    children: ReactNode;
    icono?: LucideIcon;
    tono?: Tono;
}) {
    return (
        <section className={CARD}>
            <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                <div className="flex items-center gap-2">
                    {Icono && (
                        <span className={`flex h-6 w-6 items-center justify-center rounded-md ring-1 ring-inset ${TONO_ICONO[tono]}`}>
                            <Icono className="h-3.5 w-3.5" />
                        </span>
                    )}
                    <h2 className={EYEBROW}>{titulo}</h2>
                </div>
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
    const [tabElegida, setTabElegida] = useState<'devoluciones' | 'articulos' | null>(null);
    const [imprimirOpen, setImprimirOpen] = useState(false);
    const [expandedDetalles, setExpandedDetalles] = useState<number[]>([]);
    const [expandedDevoluciones, setExpandedDevoluciones] = useState<number[]>([]);
    const [modalAnularOpen, setModalAnularOpen] = useState(false);
    const [anularPrestamoOpen, setAnularPrestamoOpen] = useState(false);
    const [devolucionSeleccionada, setDevolucionSeleccionada] = useState<{ id: number; numero: number } | null>(null);
    const [modalUbicacionOpen, setModalUbicacionOpen] = useState(false);

    const cargarPrestamo = async (id: string | number) => {
        try {
            setLoading(true);
            setError(null);
            const response = await axios.get(`/api/prestamos-evento/${id}`);
            setPrestamo(response.data.data);
        } catch (err: any) {
            setError(
                err.response?.status === 404
                    ? `No existe el préstamo #${id}.`
                    : 'No se pudo cargar el préstamo. Revisa la conexión e intenta de nuevo.',
            );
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
        const garantiaDevuelta = devolucionesActivas.reduce((s: number, dev: any) => s + Number(dev.monto_garantia_devuelta_total || 0), 0);
        return { total, devuelto, faltante, tasa, danado, cobrado, garantiaArticulos, garantiaDevuelta };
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
    const direccion =
        prestamo.direccion_evento ||
        prestamo.ubicacion?.direccion ||
        prestamo.ubicacion?.direccion_cliente?.direccion ||
        prestamo.ubicacion?.observaciones ||
        '';
    const pendiente = prestamo.estado === 'ACTIVO' || prestamo.estado === 'PARCIALMENTE_DEVUELTO';
    const dias = diasHasta(prestamo.fecha_esperada_devolucion);
    const ubic = prestamo.ubicacion;
    const tieneCoords = Boolean(ubic?.latitud && ubic?.longitud);
    const devoluciones = prestamo.devoluciones ?? [];
    const detalles = prestamo.detalles ?? [];
    // Sin devoluciones se abre directo en los artículos
    const tab = tabElegida ?? (devoluciones.length > 0 ? 'devoluciones' : 'articulos');
    const setTab = setTabElegida;
    const hayGarantiaArticulos = resumenData.garantiaArticulos > 0;
    const telefonos = [...new Set([prestamo.telefono_uno, prestamo.telefono_dos].map((t) => (t || '').trim()).filter(Boolean))];
    const localidadUbicacion = ubic?.localidad?.nombre || ubic?.direccion_cliente?.localidad?.nombre;
    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Préstamos', href: '/prestamos/eventos' },
        { title: `Préstamo #${prestamo.id}`, href: `/prestamos/eventos/${prestamo.id}` },
    ];

    let plazo: ReactNode = null;
    if (pendiente && dias != null) {
        if (dias < 0)
            plazo = (
                <Pill tono="rose">
                    Vencido hace {-dias} {-dias === 1 ? 'día' : 'días'}
                </Pill>
            );
        else if (dias === 0) plazo = <Pill tono="amber">Vence hoy</Pill>;
        else
            plazo = (
                <Pill tono={dias <= 2 ? 'amber' : 'slate'}>
                    Faltan {dias} {dias === 1 ? 'día' : 'días'}
                </Pill>
            );
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`Préstamo #${prestamo.id} · ${evento}`} />
            <div className="flex flex-1 flex-col gap-4 bg-slate-50/60 p-4 md:p-6 dark:bg-slate-950">
                {/* ENCABEZADO */}
                <div className="flex flex-wrap items-center gap-3">
                    <Link
                        href="/prestamos/eventos"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                        aria-label="Volver"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </Link>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm dark:bg-blue-500">
                        <PartyPopper className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-medium tracking-wider text-blue-600 uppercase dark:text-blue-400">Préstamo a evento</p>
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Préstamo #{prestamo.id}</h1>
                            <EstadoPrestamo estado={prestamo.estado} />
                            {plazo}
                        </div>
                        <p className="truncate text-[13px] text-slate-500 dark:text-slate-400">
                            {evento} · registrado el {fmtFechaHora(prestamo.created_at)}
                            {prestamo.creador?.name && <> · por {prestamo.creador.name}</>}
                        </p>
                    </div>
                    {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={() => setImprimirOpen(true)} className={BTN_SEC}>
                            <Printer className="h-3.5 w-3.5" /> Imprimir
                        </button>
                        {prestamo.estado !== 'CANCELADO' && (
                            <button
                                type="button"
                                onClick={() => setAnularPrestamoOpen(true)}
                                className={`${BTN_SEC} !border-red-200 !text-red-600 hover:!bg-red-50 dark:!border-red-500/30 dark:!text-red-400 dark:hover:!bg-red-500/10`}
                            >
                                <XCircle className="h-3.5 w-3.5" /> Anular préstamo
                            </button>
                        )}
                        {pendiente && (
                            <Link href={`/prestamos/eventos/${prestamo.id}/devoluciones`} className={BTN_PRI}>
                                <RotateCcw className="h-3.5 w-3.5" /> Registrar devolución
                            </Link>
                        )}
                    </div>
                </div>

                {pendiente && dias != null && dias < 0 && resumenData.faltante > 0 && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <p>
                            <span className="font-semibold">
                                Vencido hace {-dias} {-dias === 1 ? 'día' : 'días'}.
                            </span>{' '}
                            Faltan devolver{' '}
                            <span className="font-mono font-semibold tabular-nums">{resumenData.faltante.toLocaleString('es-BO')}</span> unidades
                            {(prestamo.encargado_evento || telefonos[0]) && (
                                <>
                                    {' '}
                                    · contactar a {prestamo.encargado_evento || 'el encargado'}
                                    {telefonos[0] && <> al {telefonos[0]}</>}
                                </>
                            )}
                            .
                        </p>
                    </div>
                )}

                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                    {/* COLUMNA PRINCIPAL */}
                    <div className="flex min-w-0 flex-col gap-4">
                        {/* KPIs */}
                        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 md:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
                            {[
                                { label: 'Prestado', valor: resumenData.total, cls: 'text-blue-700 dark:text-blue-300', borde: 'border-t-blue-500' },
                                {
                                    label: 'Devuelto',
                                    valor: resumenData.devuelto,
                                    cls: resumenData.devuelto > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400',
                                    borde: resumenData.devuelto > 0 ? 'border-t-emerald-500' : 'border-t-transparent',
                                },
                                {
                                    label: 'Pendiente',
                                    valor: resumenData.faltante,
                                    cls: resumenData.faltante > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400',
                                    borde: resumenData.faltante > 0 ? 'border-t-rose-500' : 'border-t-transparent',
                                },
                            ].map((k) => (
                                <div key={k.label} className={`border-t-2 bg-white p-4 dark:bg-slate-900 ${k.borde}`}>
                                    <p className={EYEBROW}>{k.label}</p>
                                    <p className={`mt-1 font-mono text-2xl font-semibold tracking-tight tabular-nums ${k.cls}`}>
                                        {k.valor.toLocaleString('es-BO')}
                                        <span className="ml-1 text-[13px] font-normal text-slate-400">u.</span>
                                    </p>
                                </div>
                            ))}
                            <div
                                className={`border-t-2 bg-white p-4 dark:bg-slate-900 ${resumenData.tasa > 0 ? 'border-t-indigo-500' : 'border-t-transparent'}`}
                            >
                                <p className={EYEBROW}>Avance</p>
                                <p className="mt-1 font-mono text-2xl font-semibold tracking-tight text-indigo-700 tabular-nums dark:text-indigo-300">
                                    {resumenData.tasa}%
                                </p>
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
                                                ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300'
                                                : 'border-transparent text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300'
                                        }`}
                                    >
                                        {label}
                                        <span
                                            className={`rounded-full px-1.5 text-[11px] tabular-nums ${
                                                tab === id
                                                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200'
                                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                            }`}
                                        >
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
                                            <thead className={THEAD}>
                                                <tr>
                                                    <th className={TH}>Artículo</th>
                                                    <th className={`${TH} text-right`}>Prestado</th>
                                                    <th className={`${TH} text-right`}>Devuelto</th>
                                                    <th className={`${TH} text-right`}>Pendiente</th>
                                                    <th className={`${TH} w-40`}>Avance</th>
                                                    {hayGarantiaArticulos && <th className={`${TH} text-right`}>Garantía</th>}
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
                                                                <td
                                                                    className={`${TD} text-right font-medium text-emerald-600 tabular-nums dark:text-emerald-400`}
                                                                >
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
                                                                        <span className="w-9 text-right text-[12px] text-slate-500 tabular-nums">
                                                                            {avance}%
                                                                        </span>
                                                                    </div>
                                                                </td>
                                                                {hayGarantiaArticulos && (
                                                                    <td className={`${TD} text-right tabular-nums`}>{bs(garantiaUnit * prestado)}</td>
                                                                )}
                                                                <td className={TD}>
                                                                    <EstadoPrestamo estado={detalle.estado} />
                                                                </td>
                                                            </tr>
                                                            {abierto && (
                                                                <tr className="bg-slate-50/70 dark:bg-slate-800/30">
                                                                    <td colSpan={hayGarantiaArticulos ? 7 : 6} className="px-4 py-3 pl-10">
                                                                        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
                                                                            <div>
                                                                                <p className={`${EYEBROW} mb-1.5`}>Salida por almacén</p>
                                                                                {almacenes.length > 0 ? (
                                                                                    <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                                                                                        {almacenes.map((a: any, idx: number) => (
                                                                                            <li
                                                                                                key={idx}
                                                                                                className="flex justify-between px-3 py-1.5"
                                                                                            >
                                                                                                <span className="text-slate-700 dark:text-slate-300">
                                                                                                    {a.almacen?.nombre ||
                                                                                                        `Almacén ${a.almacenes_prestables_id}`}
                                                                                                </span>
                                                                                                <span className="font-medium tabular-nums">
                                                                                                    {a.cantidad}
                                                                                                </span>
                                                                                            </li>
                                                                                        ))}
                                                                                    </ul>
                                                                                ) : (
                                                                                    <p className="text-slate-500 dark:text-slate-400">
                                                                                        Sin distribución registrada
                                                                                    </p>
                                                                                )}
                                                                            </div>
                                                                            {garantiaUnit > 0 && (
                                                                                <div>
                                                                                    <p className={`${EYEBROW} mb-1.5`}>Garantía</p>
                                                                                    <dl className="rounded-md border border-slate-200 bg-white px-3 py-1 dark:border-slate-800 dark:bg-slate-900">
                                                                                        <Fila label="Por unidad">{bs(garantiaUnit)}</Fila>
                                                                                        <Fila label={`Total (${prestado} u.)`}>
                                                                                            {bs(garantiaUnit * prestado)}
                                                                                        </Fila>
                                                                                    </dl>
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                </tr>
                                                            )}
                                                        </Fragment>
                                                    );
                                                })}
                                            </tbody>
                                            <tfoot className="border-t border-slate-200 bg-blue-50/60 font-medium dark:border-slate-800 dark:bg-[#0e1620]">
                                                <tr>
                                                    <td className={`${TD} pl-9 text-slate-600 dark:text-slate-300`}>Total</td>
                                                    <td className={`${TD} text-right text-blue-700 tabular-nums dark:text-blue-300`}>
                                                        {resumenData.total}
                                                    </td>
                                                    <td className={`${TD} text-right text-emerald-600 tabular-nums dark:text-emerald-400`}>
                                                        {resumenData.devuelto}
                                                    </td>
                                                    <td className={`${TD} text-right text-rose-600 tabular-nums dark:text-rose-400`}>
                                                        {resumenData.faltante}
                                                    </td>
                                                    <td className={`${TD} text-[12px] text-slate-500`}>{resumenData.tasa}% devuelto</td>
                                                    {hayGarantiaArticulos && (
                                                        <td className={`${TD} text-right tabular-nums`}>{bs(resumenData.garantiaArticulos)}</td>
                                                    )}
                                                    <td />
                                                </tr>
                                            </tfoot>
                                        </table>
                                    </div>
                                ) : (
                                    <p className="px-4 py-10 text-center text-[13px] text-slate-500 dark:text-slate-400">
                                        Este préstamo no tiene artículos.
                                    </p>
                                ))}

                            {/* TAB: DEVOLUCIONES */}
                            {tab === 'devoluciones' &&
                                (devoluciones.length > 0 ? (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-[13px]">
                                            <thead className={THEAD}>
                                                <tr>
                                                    <th className={TH}>Devolución</th>
                                                    <th className={TH}>Fecha y hora</th>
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
                                                    const devuelto = dets.reduce(
                                                        (s: number, d: any) =>
                                                            s + Number(d.cantidad_devuelta || 0) + Number(d.cantidad_dañada_total || 0),
                                                        0,
                                                    );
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
                                                                    {fmtFechaHora(dev.created_at)}
                                                                    {/* El día elegido puede ser distinto al del registro */}
                                                                    {!fmtFechaHora(dev.created_at).startsWith(fmtFecha(dev.fecha_devolucion)) && (
                                                                        <div className="text-[12px] text-slate-500 dark:text-slate-400">
                                                                            Devuelto el {fmtFecha(dev.fecha_devolucion)}
                                                                        </div>
                                                                    )}
                                                                </td>
                                                                <td className={`${TD} text-right font-medium tabular-nums ${apagado}`}>{devuelto}</td>
                                                                <td
                                                                    className={`${TD} text-right tabular-nums ${
                                                                        apagado ||
                                                                        (danado > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400')
                                                                    }`}
                                                                >
                                                                    {danado}
                                                                </td>
                                                                <td className={`${TD} text-right tabular-nums ${apagado}`}>
                                                                    {Number(dev.monto_cobrado_daño_total || 0) > 0
                                                                        ? bs(Number(dev.monto_cobrado_daño_total))
                                                                        : '—'}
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
                                                                                        Anulada por {dev.anulador?.name || 'Sistema'} ·{' '}
                                                                                        {fmtFechaHora(dev.fecha_anulacion)}
                                                                                    </p>
                                                                                    {dev.razon_anulacion && (
                                                                                        <p className="mt-0.5">{dev.razon_anulacion}</p>
                                                                                    )}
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
                                                                                            const porAlmacen =
                                                                                                d.devoluciones_almacenes ??
                                                                                                d.devolucionesAlmacenes ??
                                                                                                [];
                                                                                            return (
                                                                                                <Fragment key={d.id ?? idx}>
                                                                                                    <tr className="border-t border-slate-100 first:border-t-0 dark:border-slate-800">
                                                                                                        <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                                                                                                            {(
                                                                                                                d.prestamo_evento_detalle ??
                                                                                                                d.prestamoEventoDetalle
                                                                                                            )?.prestable?.nombre || 'N/D'}
                                                                                                        </td>
                                                                                                        <td className="px-3 py-2 text-right font-medium tabular-nums">
                                                                                                            {dv}
                                                                                                        </td>
                                                                                                        <td
                                                                                                            className={`px-3 py-2 text-right tabular-nums ${
                                                                                                                dn > 0
                                                                                                                    ? 'text-amber-600 dark:text-amber-400'
                                                                                                                    : 'text-slate-400'
                                                                                                            }`}
                                                                                                        >
                                                                                                            {dn}
                                                                                                        </td>
                                                                                                        <td className="px-3 py-2 text-right text-emerald-600 tabular-nums dark:text-emerald-400">
                                                                                                            {bueno}
                                                                                                        </td>
                                                                                                    </tr>
                                                                                                    {porAlmacen.map((a: any, j: number) => (
                                                                                                        <tr
                                                                                                            key={j}
                                                                                                            className="text-[12px] text-slate-500 dark:text-slate-400"
                                                                                                        >
                                                                                                            <td className="py-1 pr-3 pl-7">
                                                                                                                ↳{' '}
                                                                                                                {a.almacen?.nombre ||
                                                                                                                    `Almacén ${a.almacenes_prestables_id}`}
                                                                                                            </td>
                                                                                                            <td className="px-3 py-1 text-right tabular-nums">
                                                                                                                {Number(a.cantidad_devuelta || 0) +
                                                                                                                    Number(
                                                                                                                        a.cantidad_dañada_total || 0,
                                                                                                                    )}
                                                                                                            </td>
                                                                                                            <td className="px-3 py-1 text-right tabular-nums">
                                                                                                                {Number(a.cantidad_dañada_total || 0)}
                                                                                                            </td>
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
                                                                            <p className="text-slate-500 dark:text-slate-400">
                                                                                Sin detalle registrado.
                                                                            </p>
                                                                        )}

                                                                        <p className="mt-2 text-[12px] text-slate-500 dark:text-slate-400">
                                                                            Registrada por {dev.creador?.name || 'Sistema'} ·{' '}
                                                                            {fmtFechaHora(dev.created_at)}
                                                                            {Number(dev.monto_cobrado_daño_total || 0) > 0 && (
                                                                                <> · cobro por daño {bs(Number(dev.monto_cobrado_daño_total))}</>
                                                                            )}
                                                                            {Number(dev.monto_garantia_devuelta_total || 0) > 0 && (
                                                                                <>
                                                                                    {' '}
                                                                                    · garantía devuelta{' '}
                                                                                    {bs(Number(dev.monto_garantia_devuelta_total))}
                                                                                </>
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
                        <Bloque titulo="Evento" icono={PartyPopper} tono="violet">
                            <p className="truncate pt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{evento}</p>
                            <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                                {prestamo.encargado_evento && <Fila label="Encargado">{prestamo.encargado_evento}</Fila>}
                                {cliente && (
                                    <Fila label="Cliente">
                                        {cliente}
                                        {prestamo.cliente?.nit && (
                                            <span className="ml-1 font-mono text-[12px] font-normal text-slate-500">· {prestamo.cliente.nit}</span>
                                        )}
                                    </Fila>
                                )}
                            </dl>
                            {telefonos.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-2 pb-1">
                                    {telefonos.map((t) => (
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

                        <Bloque titulo="Plazo y garantía" icono={CalendarClock} tono="rose">
                            <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                                <Fila label="Prestado">{fmtFecha(prestamo.fecha_prestamo)}</Fila>
                                <Fila label="Registrado">{fmtFechaHora(prestamo.created_at)}</Fila>
                                {prestamo.fecha_entrega && <Fila label="Entrega">{fmtFecha(prestamo.fecha_entrega)}</Fila>}
                                <Fila label="Devolución esperada">{fmtFecha(prestamo.fecha_esperada_devolucion)}</Fila>
                                <Fila label="Garantía">{bs(Number(prestamo.monto_garantia || 0))}</Fila>
                                {resumenData.danado > 0 && <Fila label="Unidades dañadas">{resumenData.danado}</Fila>}
                                {resumenData.garantiaDevuelta > 0 && <Fila label="Garantía devuelta">{bs(resumenData.garantiaDevuelta)}</Fila>}
                                {resumenData.cobrado > 0 && <Fila label="Cobrado por daño">{bs(resumenData.cobrado)}</Fila>}
                            </dl>
                        </Bloque>

                        <Bloque titulo="Despacho" icono={Truck} tono="blue">
                            <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                                <Fila label="Almacén">{prestamo.almacen?.nombre || '—'}</Fila>
                                <Fila label="Chofer">{prestamo.chofer?.name || '—'}</Fila>
                                <Fila label="Vehículo">{prestamo.vehiculo_asignado || '—'}</Fila>
                                {prestamo.referencia && <Fila label="Referencia">{prestamo.referencia}</Fila>}
                                {prestamo.solo_deuda && <Fila label="Stock">Solo deuda (no descontó vacíos)</Fila>}
                                <Fila label={ventas.length > 1 ? 'Ventas' : 'Venta'}>
                                    {ventas.length > 0 ? (
                                        <span className="inline-flex flex-wrap justify-end gap-x-2">
                                            {ventas.map((v: any) => (
                                                <a
                                                    key={v.id}
                                                    href={`/ventas/${v.id}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 font-mono text-violet-700 hover:underline dark:text-violet-300"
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

                        <Bloque
                            icono={MapPin}
                            tono="emerald"
                            titulo="Ubicación"
                            accion={
                                tieneCoords ? (
                                    <button type="button" onClick={() => setModalUbicacionOpen(true)} className={BTN_SEC}>
                                        <MapPin className="h-3.5 w-3.5" /> Ver en mapa
                                    </button>
                                ) : pendiente ? (
                                    <AgregarUbicacionPrestamo
                                        tipo="evento"
                                        prestamoId={prestamo.id}
                                        direccion={direccion || undefined}
                                        localidadId={ubic?.localidad_id ?? undefined}
                                        className={BTN_SEC}
                                        onGuardada={() => cargarPrestamo(prestamo.id)}
                                    />
                                ) : undefined
                            }
                        >
                            <div className="py-1">
                                <p className="text-[13px] font-medium text-slate-900 dark:text-slate-100">{direccion || 'Sin dirección'}</p>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                    {localidadUbicacion && (
                                        <span className="text-[12px] text-slate-500 dark:text-slate-400">{localidadUbicacion}</span>
                                    )}
                                    {ubic?.es_ubicacion_manual && <Pill tono="slate">Ubicación manual</Pill>}
                                    {!tieneCoords && <Pill tono="amber">Sin punto en el mapa</Pill>}
                                </div>
                            </div>
                        </Bloque>

                        {prestamo.observaciones && (
                            <Bloque titulo="Observaciones" icono={StickyNote} tono="amber">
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

                <AnularPrestamoModal
                    prestamoId={prestamo.id}
                    endpoint="/api/prestamos-evento"
                    isOpen={anularPrestamoOpen}
                    onClose={() => setAnularPrestamoOpen(false)}
                    onAnulado={() => cargarPrestamo(prestamo.id)}
                />

                <OutputSelectionModal
                    isOpen={imprimirOpen}
                    onClose={() => setImprimirOpen(false)}
                    documentoId={prestamo.id}
                    tipoDocumento="prestamo-evento"
                />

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
                            observaciones: direccion || undefined,
                        }}
                        mostrarSelectLocalidad={false}
                        soloLectura
                        etiqueta={evento}
                        localidadNombre={localidadUbicacion}
                    />
                )}
            </div>
        </AppLayout>
    );
}
