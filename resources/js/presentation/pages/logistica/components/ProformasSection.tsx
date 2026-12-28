import { useEstadosProformas } from '@/application/hooks';
import type { OrdenProformas } from '@/application/hooks/use-proforma-filters';
import type { ProformaAppExterna } from '@/domain/entities/logistica';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/presentation/components/ui/dropdown-menu';
import { UbicacionesMultiplesModal } from '@/presentation/pages/logistica/entregas/components/UbicacionesMultiplesModal';
import { Link, usePage } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    AlertTriangle,
    ArrowDown,
    ArrowUp,
    BarChart3,
    CalendarClock,
    CalendarX,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronsUpDown,
    ClipboardList,
    Eye,
    Group,
    Inbox,
    MapPin,
    MoreHorizontal,
    Navigation,
    PackageSearch,
    Pencil,
    Printer,
    Route,
    Search,
    SlidersHorizontal,
    Store,
    Truck,
    X,
    XCircle,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';

// ─── Tokens de estilo ────────────────────────────────────────────────────────
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]';
/** Números con dígitos de ancho fijo (estilo analítico) */
const NUM = 'font-mono tabular-nums tracking-tight';
const LABEL = 'mb-1 block text-[11px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400';
const INPUT =
    'h-8 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2.5 text-xs! text-slate-800 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/20';
const BTN_SEC =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-200 hover:bg-blue-50/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

type SortField = 'numero' | 'cliente' | 'estado' | 'monto' | 'entrega' | 'vencimiento' | 'creada' | null;
type SortDirection = 'asc' | 'desc' | null;

interface PaginationInfo {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
}

interface GrupoCercano {
    numero: number;
    cantidad: number;
    /** Lugares distintos: varias proformas pueden ir al mismo punto */
    lugares: number;
    localidad: string | null;
}

/** Puntos de cada grupo visible, por número de grupo */
export type RecorridosGrupos = Record<
    number,
    { id: number; numero: string; cliente: string; telefono?: string | null; direccion: string; latitud: number; longitud: number }[]
>;

/** Campos que envía el backend y que no están en la entidad base */
type ProformaFila = ProformaAppExterna & {
    venta_id?: number | null;
    localidad_id?: number | null;
    localidad_nombre?: string | null;
    tipo_entrega?: string | null;
    politica_pago?: string | null;
    /** Km en línea recta desde el almacén; solo llega al ordenar por cercanía */
    distancia_km?: number | null;
    /** Solo llega al agrupar; null = sin punto en el mapa o recojo en tienda */
    grupo?: GrupoCercano | null;
};

interface ProformasSectionProps {
    proformas: ProformaAppExterna[];
    paginationInfo: PaginationInfo;
    searchProforma: string;
    setSearchProforma: (value: string) => void;
    filtroEstadoProforma: string;
    setFiltroEstadoProforma: (value: string) => void;
    soloVencidas: boolean;
    setSoloVencidas: (value: boolean) => void;
    filtroLocalidad: string;
    setFiltroLocalidad: (value: string) => void;
    localidades: Array<{ id: number; nombre: string }>;
    filtroTipoEntrega: string;
    setFiltroTipoEntrega: (value: string) => void;
    filtroPoliticaPago: string;
    setFiltroPoliticaPago: (value: string) => void;
    filtroEstadoLogistica: string;
    setFiltroEstadoLogistica: (value: string) => void;
    filtroCoordinacionCompletada: string;
    setFiltroCoordinacionCompletada: (value: string) => void;
    filtroUsuarioAprobador: string;
    setFiltroUsuarioAprobador: (value: string) => void;
    usuariosAprobadores: Array<{ id: number; name: string }>;
    estadosLogistica: Array<{ id: number; nombre: string; codigo: string }>;
    filtroFechaVencimientoDesde: string;
    setFiltroFechaVencimientoDesde: (value: string) => void;
    filtroFechaVencimientoHasta: string;
    setFiltroFechaVencimientoHasta: (value: string) => void;
    filtroFechaCreacionDesde: string;
    setFiltroFechaCreacionDesde: (value: string) => void;
    filtroFechaCreacionHasta: string;
    setFiltroFechaCreacionHasta: (value: string) => void;
    filtroFechaEntregaSolicitadaDesde: string;
    setFiltroFechaEntregaSolicitadaDesde: (value: string) => void;
    filtroFechaEntregaSolicitadaHasta: string;
    setFiltroFechaEntregaSolicitadaHasta: (value: string) => void;
    filtroHoraEntregaSolicitadaDesde: string;
    setFiltroHoraEntregaSolicitadaDesde: (value: string) => void;
    filtroHoraEntregaSolicitadaHasta: string;
    setFiltroHoraEntregaSolicitadaHasta: (value: string) => void;
    todasLasFechas: boolean;
    setTodasLasFechas: (value: boolean) => void;
    orden: OrdenProformas;
    setOrden: (value: OrdenProformas) => void;
    recorridos?: RecorridosGrupos;
    cambiarPagina: (page: number) => void;
    onVerProforma: (proforma: ProformaAppExterna) => void;
    onEditarProforma?: (proforma: ProformaAppExterna) => void;
    onRechazarProforma?: (proforma: ProformaAppExterna) => void;
    getEstadoBadge?: (estado: string, proforma: ProformaAppExterna) => unknown;
    estaVencida: (proforma: ProformaAppExterna) => boolean;
    panorama?: Panorama | null;
}

interface ResumenMonto {
    cantidad: number;
    monto: number;
}

/** Panorama de proformas abiertas (independiente de los filtros de la tabla) */
export interface Panorama {
    abiertas?: ResumenMonto;
    vencidas?: ResumenMonto;
    hoy?: ResumenMonto;
    atrasadas?: ResumenMonto;
    serie?: { dia: string; cantidad: number; convertidas: number; rechazadas: number; abiertas: number; monto: number }[];
}

// ─── Helpers de fecha ────────────────────────────────────────────────────────
const pad = (n: number) => String(n).padStart(2, '0');

/** YYYY-MM-DD local, desplazado `offset` días desde hoy */
const ymd = (offset = 0): string => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * Fechas "solo día" (entrega solicitada, vencimiento): se toman los 10 primeros
 * caracteres y se construyen en hora local para evitar el corrimiento de un día
 * que produce `new Date('YYYY-MM-DD')` (UTC) en zonas horarias negativas.
 */
const fechaDia = (valor?: string | null): Date | null => {
    if (!valor) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(valor));
    if (!m) {
        const d = new Date(valor);
        return isNaN(d.getTime()) ? null : d;
    }
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
};

const fechaHora = (valor?: string | null): Date | null => {
    if (!valor) return null;
    const d = new Date(valor);
    return isNaN(d.getTime()) ? null : d;
};

const fmtDia = (d: Date | null) => (d ? d.toLocaleDateString('es-BO', { day: '2-digit', month: 'short' }).replace('.', '') : '—');
const fmtDiaAnio = (d: Date | null) =>
    d ? d.toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '') : '—';
const fmtHora = (d: Date | null) => (d ? d.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' }) : '');

/** Diferencia en días entre una fecha (día) y hoy */
const diasDesdeHoy = (d: Date | null): number | null => {
    if (!d) return null;
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const otra = new Date(d);
    otra.setHours(0, 0, 0, 0);
    return Math.round((otra.getTime() - hoy.getTime()) / 86400000);
};

/*
 * Semáforo de la pantalla (cada color significa una sola cosa):
 *   rojo  = vencido / atrasado · ámbar = hoy / pendiente · cielo = próximo · verde = listo · gris = todo lo demás
 */
const TONO = {
    rojo: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
    ambar: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    cielo: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30',
    gris: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40',
};

const etiquetaRelativa = (dias: number | null): { texto: string; tono: string } | null => {
    if (dias === null) return null;
    if (dias === 0) return { texto: 'Hoy', tono: TONO.ambar };
    if (dias === 1) return { texto: 'Mañana', tono: TONO.cielo };
    if (dias === -1) return { texto: 'Ayer', tono: TONO.rojo };
    if (dias < 0) return { texto: `Hace ${-dias} d`, tono: TONO.rojo };
    return { texto: `En ${dias} d`, tono: TONO.gris };
};

/** Punto de color de la política de pago: ámbar = se cobra al entregar, verde = pagado antes */
const PUNTO_PAGO: Record<string, string> = {
    CONTRA_ENTREGA: 'bg-amber-500',
    MEDIO_MEDIO: 'bg-amber-500',
    ANTICIPADO_100: 'bg-emerald-500',
    CREDITO: 'bg-slate-400',
};

/** "vence hoy", "en 3 d", "hace 5 d" */
const relativoVence = (dias: number | null): string => {
    if (dias === null) return '';
    if (dias === 0) return 'vence hoy';
    if (dias === 1) return 'vence mañana';
    return dias > 0 ? `en ${dias} d` : `hace ${-dias} d`;
};
/** "hoy", "ayer", "hace 3 d" (para la fecha de creación) */
const relativoPasado = (dias: number | null): string => {
    if (dias === null) return '';
    if (dias === 0) return 'hoy';
    if (dias === -1) return 'ayer';
    return dias < 0 ? `hace ${-dias} d` : fmtDia(null);
};

const fmtMonto = (n: number) => Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ─── Turnos ─────────────────────────────────────────────────────────────────
const HORAS_MANANA = ['08:00', '09:00', '10:00', '11:00', '12:00'];
const HORAS_TARDE = ['14:00', '15:00', '16:00', '17:00', '18:00'];
const esTurnoManana = (h?: string) => !!h && (['08:', '09:', '10:', '11:'].some((p) => h.startsWith(p)) || h === '12:00');
const esTurnoTarde = (h?: string) => !!h && (['14:', '15:', '16:', '17:'].some((p) => h.startsWith(p)) || h === '18:00');

// ─── Estados ────────────────────────────────────────────────────────────────
const TONO_ESTADO: Record<string, string> = {
    PENDIENTE: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    APROBADA: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30',
    CONVERTIDA: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    RECHAZADA: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
    VENCIDA: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40',
    BORRADOR: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40',
};
const PUNTO_ESTADO: Record<string, string> = {
    PENDIENTE: 'bg-amber-500',
    APROBADA: 'bg-sky-500',
    CONVERTIDA: 'bg-emerald-500',
    RECHAZADA: 'bg-rose-500',
    VENCIDA: 'bg-slate-400',
    BORRADOR: 'bg-slate-400',
};
const capitalizar = (s: string) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : s);

const POLITICAS_PAGO: Record<string, string> = {
    CONTRA_ENTREGA: 'Contra entrega',
    ANTICIPADO_100: 'Anticipado 100%',
    MEDIO_MEDIO: 'Medio / medio',
    CREDITO: 'Crédito',
};

// ─── Sub-componentes ────────────────────────────────────────────────────────
function Pill({ tono, children }: { tono: string; children: ReactNode }) {
    return (
        <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${tono}`}
        >
            {children}
        </span>
    );
}

function Chip({ activo, onClick, children, title }: { activo: boolean; onClick: () => void; children: ReactNode; title?: string }) {
    return (
        <button
            type="button"
            title={title}
            onClick={onClick}
            aria-pressed={activo}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                activo
                    ? 'border-blue-600 bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25 dark:border-blue-500 dark:from-blue-500 dark:to-indigo-500'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:bg-blue-50/60 dark:border-white/10 dark:bg-transparent dark:text-slate-300 dark:hover:bg-white/5'
            }`}
        >
            {children}
        </button>
    );
}

function FiltroActivo({ children, onQuitar }: { children: ReactNode; onQuitar: () => void }) {
    return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 py-0.5 pr-1 pl-2.5 text-[11px] font-medium text-blue-700 ring-1 ring-blue-200 ring-inset dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/20">
            {children}
            <button
                type="button"
                onClick={onQuitar}
                className="rounded-full p-0.5 text-blue-500/70 hover:bg-blue-100 hover:text-blue-800 dark:text-blue-300/70 dark:hover:bg-blue-500/20 dark:hover:text-blue-200"
                aria-label="Quitar filtro"
            >
                <X className="h-3 w-3" />
            </button>
        </span>
    );
}

const KPI_PALETAS = {
    blue: {
        card: 'border-blue-200/70 bg-gradient-to-br from-blue-50/90 to-white dark:border-blue-900/60 dark:from-blue-950/40 dark:to-[#10151c]',
        icono: 'bg-blue-600/10 text-blue-700 ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25',
        anillo: 'ring-blue-500/60 dark:ring-blue-400/50',
    },
    amber: {
        card: 'border-amber-200/70 bg-gradient-to-br from-amber-50/90 to-white dark:border-amber-900/60 dark:from-amber-950/40 dark:to-[#10151c]',
        icono: 'bg-amber-600/10 text-amber-700 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/25',
        anillo: 'ring-amber-500/60 dark:ring-amber-400/50',
    },
    rose: {
        card: 'border-rose-200/70 bg-gradient-to-br from-rose-50/90 to-white dark:border-rose-900/60 dark:from-rose-950/40 dark:to-[#10151c]',
        icono: 'bg-rose-600/10 text-rose-700 ring-rose-600/20 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/25',
        anillo: 'ring-rose-500/60 dark:ring-rose-400/50',
    },
} as const;

function Kpi({
    etiqueta,
    valor,
    detalle,
    icono: Icono,
    paleta,
    tono,
    onClick,
    activo,
    titulo,
}: {
    etiqueta: string;
    valor: ReactNode;
    detalle?: ReactNode;
    icono: LucideIcon;
    paleta: keyof typeof KPI_PALETAS;
    tono?: string;
    onClick?: () => void;
    activo?: boolean;
    titulo?: string;
}) {
    const clase = `rounded-xl border p-4 text-left shadow-sm ${KPI_PALETAS[paleta].card} ${
        onClick ? 'transition-all hover:-translate-y-0.5 hover:shadow-md' : ''
    } ${activo ? `ring-2 ring-offset-1 ring-offset-white dark:ring-offset-[#0a0d12] ${KPI_PALETAS[paleta].anillo}` : ''}`;
    const contenido = (
        <>
            <div className="flex items-start justify-between gap-2">
                <p className={EYEBROW}>{etiqueta}</p>
                <span
                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${KPI_PALETAS[paleta].icono}`}
                >
                    <Icono className="h-4 w-4" />
                </span>
            </div>
            <p className={`mt-1.5 text-2xl font-semibold ${NUM} ${tono ?? 'text-slate-900 dark:text-slate-50'}`}>{valor}</p>
            {detalle && <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{detalle}</p>}
        </>
    );
    return onClick ? (
        <button type="button" onClick={onClick} title={titulo} aria-pressed={activo} className={clase}>
            {contenido}
        </button>
    ) : (
        <div className={clase}>{contenido}</div>
    );
}

/** Proformas recibidas por día: barra = total del día, apilada por cómo terminaron */
function GraficoRecibidas({
    serie,
    diaActivo,
    onDia,
}: {
    serie: NonNullable<Panorama['serie']>;
    diaActivo: (dia: string) => boolean;
    onDia: (dia: string) => void;
}) {
    const max = Math.max(1, ...serie.map((d) => d.cantidad));
    const hoyStr = ymd(0);
    const total = serie.reduce((a, d) => a + d.cantidad, 0);
    const convertidas = serie.reduce((a, d) => a + d.convertidas, 0);
    const rechazadas = serie.reduce((a, d) => a + d.rechazadas, 0);
    const abiertas = total - convertidas - rechazadas;
    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
    return (
        <div className={`${CARD} p-4`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">Proformas recibidas · últimos 14 días</p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-700 tabular-nums dark:text-slate-200">{total}</span> recibidas ·{' '}
                        <span className="font-medium text-slate-700 tabular-nums dark:text-slate-200">{pct(convertidas)}%</span> convertidas en venta
                    </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-sm bg-slate-400 dark:bg-slate-500" /> Convertidas {convertidas}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-sm bg-amber-400" /> Abiertas {abiertas}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-sm bg-rose-400" /> Rechazadas {rechazadas}
                    </span>
                </div>
            </div>
            <div className="mt-4 flex h-32 items-end gap-1.5">
                {serie.map((d) => {
                    const esHoy = d.dia === hoyStr;
                    const activo = diaActivo(d.dia);
                    const fecha = fechaDia(d.dia);
                    return (
                        <button
                            key={d.dia}
                            type="button"
                            onClick={() => onDia(d.dia)}
                            title={`${fmtDia(fecha)} · ${d.cantidad} recibidas (${d.convertidas} convertidas, ${d.abiertas} abiertas, ${d.rechazadas} rechazadas) · Bs ${fmtMonto(d.monto)}\nClic para ver las proformas creadas ese día`}
                            className={`group flex h-full flex-1 flex-col justify-end rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${activo ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-white dark:ring-blue-400 dark:ring-offset-[#10151c]' : ''}`}
                        >
                            {d.cantidad === 0 ? (
                                <div className="h-0.5 rounded-sm bg-slate-200 dark:bg-white/10" />
                            ) : (
                                <div
                                    className="flex flex-col-reverse overflow-hidden rounded-sm transition-opacity group-hover:opacity-80"
                                    style={{ height: `${Math.max(6, (d.cantidad / max) * 100)}%` }}
                                >
                                    <div
                                        className={esHoy ? 'bg-blue-600 dark:bg-blue-400' : 'bg-slate-300 dark:bg-slate-600'}
                                        style={{ flexGrow: d.convertidas }}
                                    />
                                    <div className="bg-amber-400" style={{ flexGrow: d.abiertas }} />
                                    <div className="bg-rose-400" style={{ flexGrow: d.rechazadas }} />
                                </div>
                            )}
                        </button>
                    );
                })}
            </div>
            <div className="mt-2 flex justify-between text-[10px] text-slate-400 dark:text-slate-500">
                <span>{fmtDia(fechaDia(serie[0]?.dia))}</span>
                <span className="font-medium text-blue-600 dark:text-blue-400">Hoy</span>
            </div>
        </div>
    );
}

// ─── Componente principal ───────────────────────────────────────────────────
export function ProformasSection({
    proformas,
    paginationInfo,
    searchProforma,
    setSearchProforma,
    filtroEstadoProforma,
    setFiltroEstadoProforma,
    soloVencidas,
    setSoloVencidas,
    filtroLocalidad,
    setFiltroLocalidad,
    localidades,
    filtroTipoEntrega,
    setFiltroTipoEntrega,
    filtroPoliticaPago,
    setFiltroPoliticaPago,
    filtroEstadoLogistica,
    setFiltroEstadoLogistica,
    filtroCoordinacionCompletada,
    setFiltroCoordinacionCompletada,
    filtroUsuarioAprobador,
    setFiltroUsuarioAprobador,
    usuariosAprobadores,
    estadosLogistica,
    filtroFechaVencimientoDesde,
    setFiltroFechaVencimientoDesde,
    filtroFechaVencimientoHasta,
    setFiltroFechaVencimientoHasta,
    filtroFechaCreacionDesde,
    setFiltroFechaCreacionDesde,
    filtroFechaCreacionHasta,
    setFiltroFechaCreacionHasta,
    filtroFechaEntregaSolicitadaDesde,
    setFiltroFechaEntregaSolicitadaDesde,
    filtroFechaEntregaSolicitadaHasta,
    setFiltroFechaEntregaSolicitadaHasta,
    filtroHoraEntregaSolicitadaDesde,
    setFiltroHoraEntregaSolicitadaDesde,
    filtroHoraEntregaSolicitadaHasta,
    setFiltroHoraEntregaSolicitadaHasta,
    todasLasFechas,
    setTodasLasFechas,
    orden,
    setOrden,
    recorridos,
    cambiarPagina,
    onVerProforma,
    onEditarProforma,
    onRechazarProforma,
    estaVencida,
    panorama,
}: ProformasSectionProps) {
    const [sortField, setSortField] = useState<SortField>(null);
    const [sortDirection, setSortDirection] = useState<SortDirection>(null);
    const { punto_salida: puntoSalida } = usePage<{ punto_salida?: { lat: number; lng: number } | null }>().props;
    const [searchInput, setSearchInput] = useState<string>(searchProforma);
    const [grupoEnMapa, setGrupoEnMapa] = useState<{ titulo: string; puntos: RecorridosGrupos[number] } | null>(null);
    const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);
    const [proformaParaImprimir, setProformaParaImprimir] = useState<ProformaAppExterna | null>(null);
    // Gráfico + alertas: oculto al iniciar; se recuerda la última elección en este navegador
    const [verAnalisis, setVerAnalisis] = useState<boolean>(() => {
        try {
            return localStorage.getItem('pedidos.verAnalisis') === '1';
        } catch {
            return false;
        }
    });
    const alternarAnalisis = () =>
        setVerAnalisis((v) => {
            try {
                localStorage.setItem('pedidos.verAnalisis', v ? '0' : '1');
            } catch {
                /* almacenamiento no disponible */
            }
            return !v;
        });

    // Sincronizar el input si la búsqueda cambia desde fuera (p. ej. limpiar)
    useEffect(() => setSearchInput(searchProforma), [searchProforma]);

    // Estados de proforma desde la API (con fallback)
    const { estados: estadosAPI, isLoading, error } = useEstadosProformas();
    const estados = useMemo(() => ['TODOS', 'ABIERTAS', ...estadosAPI.map((e) => e.codigo)], [estadosAPI]);

    // PENDIENTE como estado por defecto al cargar
    useEffect(() => {
        if ((!filtroEstadoProforma || filtroEstadoProforma === 'TODOS') && estados.length > 0) {
            setFiltroEstadoProforma('PENDIENTE');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [estados.length]);

    const hoy = ymd(0);
    const ayer = ymd(-1);
    const manana = ymd(1);
    const diaActivo = (dia: string) => filtroFechaEntregaSolicitadaDesde === dia && filtroFechaEntregaSolicitadaHasta === dia;
    const ponerDia = (dia: string) => {
        if (diaActivo(dia)) {
            setFiltroFechaEntregaSolicitadaDesde('');
            setFiltroFechaEntregaSolicitadaHasta('');
        } else {
            setFiltroFechaEntregaSolicitadaDesde(dia);
            setFiltroFechaEntregaSolicitadaHasta(dia);
        }
    };

    const turnoManana = esTurnoManana(filtroHoraEntregaSolicitadaDesde);
    const turnoTarde = esTurnoTarde(filtroHoraEntregaSolicitadaDesde);
    const ponerTurno = (desde: string, hasta: string, activo: boolean) => {
        setFiltroHoraEntregaSolicitadaDesde(activo ? '' : desde);
        setFiltroHoraEntregaSolicitadaHasta(activo ? '' : hasta);
    };
    const ponerHora = (hora: string) => {
        setFiltroHoraEntregaSolicitadaDesde(hora);
        setFiltroHoraEntregaSolicitadaHasta(hora);
    };

    // Filtros del panel avanzado (para el contador del botón)
    const filtrosAvanzados = [
        filtroLocalidad,
        filtroTipoEntrega,
        filtroPoliticaPago,
        filtroCoordinacionCompletada,
        filtroUsuarioAprobador,
        filtroFechaCreacionDesde || filtroFechaCreacionHasta,
        filtroFechaVencimientoDesde || filtroFechaVencimientoHasta,
    ].filter(Boolean).length;

    const hayFiltrosActivos =
        !!filtroLocalidad ||
        !!filtroTipoEntrega ||
        !!filtroPoliticaPago ||
        !!filtroEstadoLogistica ||
        !!filtroCoordinacionCompletada ||
        !!filtroUsuarioAprobador ||
        soloVencidas ||
        !!(filtroFechaVencimientoDesde || filtroFechaVencimientoHasta) ||
        !!(filtroFechaCreacionDesde || filtroFechaCreacionHasta) ||
        !!(filtroFechaEntregaSolicitadaDesde || filtroFechaEntregaSolicitadaHasta) ||
        !!(filtroHoraEntregaSolicitadaDesde || filtroHoraEntregaSolicitadaHasta);

    const limpiarFiltros = () => {
        setFiltroLocalidad('');
        setFiltroTipoEntrega('');
        setFiltroPoliticaPago('');
        setFiltroEstadoLogistica('');
        setFiltroCoordinacionCompletada('');
        setFiltroUsuarioAprobador('');
        setSoloVencidas(false);
        setFiltroFechaVencimientoDesde('');
        setFiltroFechaVencimientoHasta('');
        setFiltroFechaCreacionDesde('');
        setFiltroFechaCreacionHasta('');
        setFiltroFechaEntregaSolicitadaDesde('');
        setFiltroFechaEntregaSolicitadaHasta('');
        setFiltroHoraEntregaSolicitadaDesde('');
        setFiltroHoraEntregaSolicitadaHasta('');
        setTodasLasFechas(true);
    };

    const mostrarTodas = () => {
        setFiltroEstadoProforma('TODOS');
        setFiltroFechaEntregaSolicitadaDesde('');
        setFiltroFechaEntregaSolicitadaHasta('');
        setFiltroHoraEntregaSolicitadaDesde('');
        setFiltroHoraEntregaSolicitadaHasta('');
        setSoloVencidas(false);
        setTodasLasFechas(true);
    };

    // El backend aplica "solo entregas de hoy" cuando no recibe ningún filtro
    const hoySoloPorDefecto =
        !todasLasFechas && !hayFiltrosActivos && !searchProforma.trim() && ['', 'PENDIENTE', 'TODOS'].includes(filtroEstadoProforma || '');

    // Ordenamiento (cliente, sobre la página actual)
    const handleSort = (field: SortField) => {
        setOrden(''); // Un solo orden a la vez
        if (sortField === field && sortDirection === 'asc') {
            setSortDirection('desc');
        } else if (sortField === field && sortDirection === 'desc') {
            setSortField(null);
            setSortDirection(null);
        } else {
            setSortField(field);
            setSortDirection('asc');
        }
    };

    const alternarOrden = (valor: OrdenProformas) => {
        setSortField(null);
        setSortDirection(null);
        setOrden(orden === valor ? '' : valor);
    };

    const filas = proformas as ProformaFila[];

    const sortedProformas = useMemo(() => {
        if (!sortField || !sortDirection) return filas;
        const valor = (p: ProformaFila): string | number => {
            switch (sortField) {
                case 'numero':
                    return Number(p.id) || 0;
                case 'cliente':
                    return (p.cliente_nombre || '').toLowerCase();
                case 'estado':
                    return (p.estado || '').toLowerCase();
                case 'monto':
                    return Number(p.total) || 0;
                case 'entrega':
                    return fechaDia(p.fecha_entrega_solicitada)?.getTime() ?? Number.MAX_SAFE_INTEGER;
                case 'vencimiento':
                    return fechaDia(p.fecha_vencimiento)?.getTime() ?? Number.MAX_SAFE_INTEGER;
                case 'creada':
                    return fechaHora(p.created_at ?? p.fecha)?.getTime() ?? 0;
                default:
                    return 0;
            }
        };
        return [...filas].sort((a, b) => {
            const va = valor(a);
            const vb = valor(b);
            if (va < vb) return sortDirection === 'asc' ? -1 : 1;
            if (va > vb) return sortDirection === 'asc' ? 1 : -1;
            return 0;
        });
    }, [filas, sortField, sortDirection]);

    // Clic en una barra: proformas creadas ese día (todos los estados y fechas de entrega)
    const diaCreacionActivo = (dia: string) => filtroFechaCreacionDesde === dia && filtroFechaCreacionHasta === dia;
    const ponerDiaCreacion = (dia: string) => {
        if (diaCreacionActivo(dia)) {
            setFiltroFechaCreacionDesde('');
            setFiltroFechaCreacionHasta('');
            return;
        }
        setFiltroEstadoProforma('TODOS');
        setFiltroFechaEntregaSolicitadaDesde('');
        setFiltroFechaEntregaSolicitadaHasta('');
        setTodasLasFechas(true);
        setFiltroFechaCreacionDesde(dia);
        setFiltroFechaCreacionHasta(dia);
    };
    const verVencidas = () => {
        if (soloVencidas) {
            setSoloVencidas(false);
            return;
        }
        setFiltroEstadoProforma('ABIERTAS');
        setFiltroFechaEntregaSolicitadaDesde('');
        setFiltroFechaEntregaSolicitadaHasta('');
        setTodasLasFechas(true);
        setSoloVencidas(true);
    };
    const verAtrasadas = () => {
        setFiltroEstadoProforma('ABIERTAS');
        setTodasLasFechas(true);
        setFiltroFechaEntregaSolicitadaDesde('');
        setFiltroFechaEntregaSolicitadaHasta(ymd(-1));
    };
    const atrasadasActivo =
        filtroEstadoProforma === 'ABIERTAS' && !filtroFechaEntregaSolicitadaDesde && filtroFechaEntregaSolicitadaHasta === ymd(-1);

    const Th = ({ campo, children, className = '' }: { campo?: SortField; children: ReactNode; className?: string }) => {
        const activo = campo && sortField === campo;
        const alinearDerecha = className.includes('text-right');
        return (
            <th
                className={`sticky top-0 z-10 bg-blue-50/80 px-3 py-2 text-[11px] font-medium tracking-wider whitespace-nowrap text-slate-500 uppercase dark:bg-[#0e1620] dark:text-slate-400 ${className}`}
            >
                {campo ? (
                    <button
                        type="button"
                        onClick={() => handleSort(campo)}
                        className={`inline-flex items-center gap-1 uppercase hover:text-blue-700 dark:hover:text-blue-300 ${alinearDerecha ? 'flex-row-reverse' : ''} ${
                            activo ? 'text-blue-700 dark:text-blue-300' : ''
                        }`}
                    >
                        {children}
                        {activo ? (
                            sortDirection === 'asc' ? (
                                <ArrowUp className="h-3 w-3" />
                            ) : (
                                <ArrowDown className="h-3 w-3" />
                            )
                        ) : (
                            <ChevronsUpDown className="h-3 w-3 opacity-40" />
                        )}
                    </button>
                ) : (
                    children
                )}
            </th>
        );
    };

    const estadoActual = filtroEstadoProforma || 'PENDIENTE';
    const nombreLocalidad = localidades.find((l) => l.id.toString() === filtroLocalidad)?.nombre;
    const nombreAprobador = usuariosAprobadores.find((u) => u.id.toString() === filtroUsuarioAprobador)?.name;
    const nombreEstadoLogistica = estadosLogistica.find((e) => e.id.toString() === filtroEstadoLogistica)?.nombre;
    const anioActual = new Date().getFullYear();
    const fmtRango = (v: string) => {
        const d = fechaDia(v);
        return d && d.getFullYear() !== anioActual ? fmtDiaAnio(d) : fmtDia(d);
    };
    const rango = (desde: string, hasta: string) =>
        desde && hasta && desde === hasta ? fmtRango(desde) : `${desde ? fmtRango(desde) : '…'} – ${hasta ? fmtRango(hasta) : '…'}`;

    const total = paginationInfo?.total ?? 0;
    const paginaActual = paginationInfo?.current_page ?? 1;
    const ultimaPagina = paginationInfo?.last_page ?? 1;

    return (
        <div className="space-y-4">
            {/* ── Encabezado ─────────────────────────────────────────── */}
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm ring-1 shadow-blue-600/30 ring-blue-500/20 ring-inset dark:from-blue-500 dark:to-indigo-500">
                        <ClipboardList className="h-5 w-5" />
                    </div>
                    <div>
                        <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                            Logística · Pedidos
                        </p>
                        <h1 className="mt-0.5 text-xl font-semibold text-slate-900 dark:text-slate-50">Proformas por convertir</h1>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {orden === 'cercania'
                                ? 'Ordenadas por cercanía: las más próximas al almacén primero.'
                                : orden === 'grupos'
                                  ? 'Agrupadas las que están cerca entre sí, en orden de recorrido desde el almacén.'
                                  : 'Ordenadas por fecha de entrega solicitada: las más urgentes primero.'}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <a href="/reservas" className={BTN_SEC}>
                        <PackageSearch className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                        Reservas por producto
                    </a>
                </div>
            </div>

            {/* ── Panorama (proformas abiertas, sin depender de los filtros) ── */}
            {panorama?.abiertas && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Kpi
                        etiqueta="Abiertas"
                        valor={panorama.abiertas.cantidad.toLocaleString('es-BO')}
                        detalle={
                            <>
                                Bs <span className="tabular-nums">{fmtMonto(panorama.abiertas.monto)}</span> por convertir
                            </>
                        }
                        icono={Inbox}
                        paleta="blue"
                        tono="text-blue-900 dark:text-blue-100"
                    />
                    <Kpi
                        etiqueta="Entrega hoy"
                        valor={panorama.hoy?.cantidad ?? 0}
                        detalle={
                            (panorama.hoy?.cantidad ?? 0) > 0 ? (
                                <>
                                    Bs <span className="tabular-nums">{fmtMonto(panorama.hoy?.monto ?? 0)}</span>
                                </>
                            ) : (
                                'Sin entregas para hoy'
                            )
                        }
                        tono={(panorama.hoy?.cantidad ?? 0) > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-300 dark:text-slate-600'}
                        icono={CalendarClock}
                        paleta="amber"
                        onClick={() => ponerDia(hoy)}
                        activo={diaActivo(hoy)}
                        titulo="Ver las proformas con entrega hoy"
                    />
                    <Kpi
                        etiqueta="Entrega atrasada"
                        valor={panorama.atrasadas?.cantidad ?? 0}
                        detalle={
                            (panorama.atrasadas?.cantidad ?? 0) > 0 ? (
                                <>
                                    Bs <span className="tabular-nums">{fmtMonto(panorama.atrasadas?.monto ?? 0)}</span> · fecha ya pasó
                                </>
                            ) : (
                                'Ninguna atrasada'
                            )
                        }
                        tono={(panorama.atrasadas?.cantidad ?? 0) > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-300 dark:text-slate-600'}
                        icono={AlertTriangle}
                        paleta="rose"
                        onClick={verAtrasadas}
                        activo={atrasadasActivo}
                        titulo="Ver las proformas con fecha de entrega anterior a hoy"
                    />
                    <Kpi
                        etiqueta="Vencidas"
                        valor={panorama.vencidas?.cantidad ?? 0}
                        detalle={
                            (panorama.vencidas?.cantidad ?? 0) > 0 ? (
                                <>
                                    Bs <span className="tabular-nums">{fmtMonto(panorama.vencidas?.monto ?? 0)}</span> sin convertir
                                </>
                            ) : (
                                'Ninguna vencida'
                            )
                        }
                        tono={(panorama.vencidas?.cantidad ?? 0) > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-300 dark:text-slate-600'}
                        icono={CalendarX}
                        paleta="rose"
                        onClick={verVencidas}
                        activo={soloVencidas}
                        titulo="Ver solo las proformas vencidas"
                    />
                </div>
            )}

            {panorama?.serie &&
                panorama.serie.length > 0 &&
                (() => {
                    const recibidas = panorama.serie.reduce((a, d) => a + d.cantidad, 0);
                    const convertidas = panorama.serie.reduce((a, d) => a + d.convertidas, 0);
                    return (
                        <button
                            type="button"
                            onClick={alternarAnalisis}
                            aria-expanded={verAnalisis}
                            className="flex w-full items-center gap-2 rounded-lg px-1 py-0.5 text-left text-xs text-slate-500 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300"
                        >
                            <BarChart3 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                            <span className="font-medium text-blue-700 dark:text-blue-300">
                                {verAnalisis ? 'Ocultar análisis' : 'Ver análisis de 14 días'}
                            </span>
                            {!verAnalisis && (
                                <span className="truncate">
                                    · <span className="tabular-nums">{recibidas}</span> recibidas ·{' '}
                                    <span className="tabular-nums">{recibidas > 0 ? Math.round((convertidas / recibidas) * 100) : 0}%</span>{' '}
                                    convertidas
                                    {(panorama.vencidas?.cantidad ?? 0) > 0 && (
                                        <>
                                            {' '}
                                            ·{' '}
                                            <span className="font-medium text-rose-600 tabular-nums dark:text-rose-400">
                                                {panorama.vencidas?.cantidad} vencidas
                                            </span>
                                        </>
                                    )}
                                </span>
                            )}
                            <ChevronDown className={`ml-auto h-3.5 w-3.5 shrink-0 transition-transform ${verAnalisis ? 'rotate-180' : ''}`} />
                        </button>
                    );
                })()}

            {verAnalisis && panorama?.serie && panorama.serie.length > 0 && (
                <div className="grid gap-4 lg:grid-cols-3">
                    <div className="lg:col-span-2">
                        <GraficoRecibidas serie={panorama.serie} diaActivo={diaCreacionActivo} onDia={ponerDiaCreacion} />
                    </div>
                    <div className={`${CARD} flex flex-col gap-3 p-4`}>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">Atención</p>
                        {(panorama.vencidas?.cantidad ?? 0) > 0 && (
                            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[12px] text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/[0.07] dark:text-rose-200">
                                <span className="font-semibold tabular-nums">{panorama.vencidas?.cantidad}</span> proformas abiertas ya vencieron (Bs{' '}
                                <span className="tabular-nums">{fmtMonto(panorama.vencidas?.monto ?? 0)}</span>). Conviene convertirlas o rechazarlas.{' '}
                                <button type="button" onClick={verVencidas} className="font-semibold underline underline-offset-2 hover:no-underline">
                                    {soloVencidas ? 'Quitar filtro' : 'Revisar'}
                                </button>
                            </div>
                        )}
                        {(panorama.atrasadas?.cantidad ?? 0) > 0 && (
                            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[12px] text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/[0.07] dark:text-amber-200">
                                <span className="font-semibold tabular-nums">{panorama.atrasadas?.cantidad}</span> con fecha de entrega pasada y sin
                                convertir.{' '}
                                <button
                                    type="button"
                                    onClick={verAtrasadas}
                                    className="font-semibold underline underline-offset-2 hover:no-underline"
                                >
                                    Ver
                                </button>
                            </div>
                        )}
                        {(panorama.vencidas?.cantidad ?? 0) === 0 && (panorama.atrasadas?.cantidad ?? 0) === 0 && (
                            <p className="text-[12px] text-slate-500 dark:text-slate-400">
                                Todo al día: no hay proformas vencidas ni entregas atrasadas.
                            </p>
                        )}
                        <p className="mt-auto border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
                            Resultado de la tabla:{' '}
                            <span className="font-medium text-slate-700 tabular-nums dark:text-slate-200">{total.toLocaleString('es-BO')}</span>{' '}
                            {estadoActual === 'TODOS'
                                ? 'proformas'
                                : estadoActual === 'ABIERTAS'
                                  ? 'proformas abiertas'
                                  : `en estado ${capitalizar(estadoActual).toLowerCase()}`}
                        </p>
                    </div>
                </div>
            )}

            {/* ── Filtros + tabla ────────────────────────────────────── */}
            <div className={CARD}>
                {/* Toolbar */}
                <div className="space-y-3 border-b border-slate-200 p-3 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                        <form
                            className="relative min-w-[240px] flex-1"
                            onSubmit={(e) => {
                                e.preventDefault();
                                setSearchProforma(searchInput.trim());
                            }}
                        >
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Buscar por N° de proforma, cliente, NIT/CI, teléfono o preventista… (Enter)"
                                className={`${INPUT} pr-8 pl-8`}
                            />
                            {searchInput && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearchInput('');
                                        setSearchProforma('');
                                    }}
                                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                    aria-label="Limpiar búsqueda"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </form>

                        <div className="flex items-center gap-1.5">
                            <label htmlFor="estado-select" className="text-xs text-slate-500 dark:text-slate-400">
                                Estado
                            </label>
                            <select
                                id="estado-select"
                                value={estadoActual}
                                onChange={(e) => setFiltroEstadoProforma(e.target.value)}
                                disabled={isLoading}
                                className={`${INPUT} w-auto min-w-[130px] pr-7`}
                                title={error ? `No se pudieron cargar los estados: ${error.message}` : undefined}
                            >
                                {estados.map((estado) => (
                                    <option key={estado} value={estado}>
                                        {estado === 'TODOS' ? 'Todos' : estado === 'ABIERTAS' ? 'Abiertas' : capitalizar(estado)}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <button
                            type="button"
                            onClick={() => setShowAdvancedFilters((v) => !v)}
                            className={`${BTN_SEC} ${showAdvancedFilters ? 'border-blue-200 bg-blue-50/80 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300' : ''}`}
                            aria-expanded={showAdvancedFilters}
                        >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Filtros
                            {filtrosAvanzados > 0 && (
                                <span className="rounded-full bg-blue-600 px-1.5 text-[10px] font-semibold text-white tabular-nums dark:bg-blue-500">
                                    {filtrosAvanzados}
                                </span>
                            )}
                        </button>

                        <button type="button" onClick={mostrarTodas} className={BTN_SEC} title="Quita estado, fecha, turno y vencidas">
                            Mostrar todas
                        </button>
                    </div>

                    {/* Atajos: entrega solicitada, turnos, vencidas */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <div className="flex items-center gap-1.5">
                            <span className="text-xs text-slate-500 dark:text-slate-400">Entrega</span>
                            <Chip activo={diaActivo(ayer)} onClick={() => ponerDia(ayer)}>
                                Ayer <span className="opacity-60">{fmtDia(fechaDia(ayer))}</span>
                            </Chip>
                            <Chip activo={diaActivo(hoy)} onClick={() => ponerDia(hoy)}>
                                Hoy <span className="opacity-60">{fmtDia(fechaDia(hoy))}</span>
                            </Chip>
                            <Chip activo={diaActivo(manana)} onClick={() => ponerDia(manana)}>
                                Mañana <span className="opacity-60">{fmtDia(fechaDia(manana))}</span>
                            </Chip>
                        </div>

                        <span className="hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-700" />

                        <div className="flex items-center gap-1.5">
                            <span className="text-xs text-slate-500 dark:text-slate-400">Turno</span>
                            <Chip activo={turnoManana} onClick={() => ponerTurno('08:00', '12:00', turnoManana)}>
                                Mañana <span className="opacity-60">08–12</span>
                            </Chip>
                            <Chip activo={turnoTarde} onClick={() => ponerTurno('14:00', '18:00', turnoTarde)}>
                                Tarde <span className="opacity-60">14–18</span>
                            </Chip>
                        </div>

                        <span className="hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-700" />

                        <button
                            type="button"
                            onClick={() => setSoloVencidas(!soloVencidas)}
                            aria-pressed={soloVencidas}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                                soloVencidas
                                    ? 'border-rose-600 bg-rose-600 text-white'
                                    : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-500/10 dark:text-rose-300'
                            }`}
                        >
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Solo vencidas
                        </button>

                        {puntoSalida && (
                            <>
                                <span className="hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-700" />
                                <div className="flex items-center gap-1.5">
                                    <span className="text-xs text-slate-500 dark:text-slate-400">Ordenar</span>
                                    <Chip
                                        activo={orden === 'cercania'}
                                        onClick={() => alternarOrden('cercania')}
                                        title="Primero las más cercanas al almacén (distancia en línea recta). Clic otra vez para volver al orden por fecha."
                                    >
                                        <Navigation className="h-3.5 w-3.5" />
                                        Más cercanas
                                    </Chip>
                                    <Chip
                                        activo={orden === 'grupos'}
                                        onClick={() => alternarOrden('grupos')}
                                        title="Junta las proformas que están cerca entre sí (alrededor de 1 km). Clic otra vez para volver al orden por fecha."
                                    >
                                        <Group className="h-3.5 w-3.5" />
                                        Agrupar cercanas
                                    </Chip>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Hora específica dentro del turno */}
                    {(turnoManana || turnoTarde) && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs text-slate-500 dark:text-slate-400">Hora exacta</span>
                            {(turnoManana ? HORAS_MANANA : HORAS_TARDE).map((hora) => (
                                <Chip
                                    key={hora}
                                    activo={filtroHoraEntregaSolicitadaDesde === hora && filtroHoraEntregaSolicitadaHasta === hora}
                                    onClick={() => ponerHora(hora)}
                                >
                                    {hora}
                                </Chip>
                            ))}
                            <button
                                type="button"
                                onClick={() => ponerTurno(turnoManana ? '08:00' : '14:00', turnoManana ? '12:00' : '18:00', false)}
                                className="ml-1 text-xs text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline dark:hover:text-slate-200"
                            >
                                Todo el turno
                            </button>
                        </div>
                    )}

                    {/* Panel de filtros avanzados */}
                    {showAdvancedFilters && (
                        <div className="grid gap-3 rounded-lg border border-blue-100 bg-blue-50/40 p-3 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-950/40">
                            <div className="lg:col-span-2">
                                <label className={LABEL}>Localidad</label>
                                <select value={filtroLocalidad} onChange={(e) => setFiltroLocalidad(e.target.value)} className={INPUT}>
                                    <option value="">Todas</option>
                                    {localidades.map((l) => (
                                        <option key={l.id} value={l.id.toString()}>
                                            {l.nombre}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="lg:col-span-2">
                                <label className={LABEL}>Tipo de entrega</label>
                                <select value={filtroTipoEntrega} onChange={(e) => setFiltroTipoEntrega(e.target.value)} className={INPUT}>
                                    <option value="">Todos</option>
                                    <option value="DELIVERY">Delivery</option>
                                    <option value="PICKUP">Recojo en tienda</option>
                                </select>
                            </div>
                            <div className="lg:col-span-2">
                                <label className={LABEL}>Política de pago</label>
                                <select value={filtroPoliticaPago} onChange={(e) => setFiltroPoliticaPago(e.target.value)} className={INPUT}>
                                    <option value="">Todas</option>
                                    {Object.entries(POLITICAS_PAGO).map(([valor, texto]) => (
                                        <option key={valor} value={valor}>
                                            {texto}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="lg:col-span-3">
                                <label className={LABEL}>Aprobada por</label>
                                <select value={filtroUsuarioAprobador} onChange={(e) => setFiltroUsuarioAprobador(e.target.value)} className={INPUT}>
                                    <option value="">Cualquiera</option>
                                    {usuariosAprobadores.map((u) => (
                                        <option key={u.id} value={u.id.toString()}>
                                            {u.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="lg:col-span-3">
                                <label className={LABEL}>Coordinación</label>
                                <select
                                    value={filtroCoordinacionCompletada}
                                    onChange={(e) => setFiltroCoordinacionCompletada(e.target.value)}
                                    className={INPUT}
                                >
                                    <option value="">Todas</option>
                                    <option value="true">Completada</option>
                                    <option value="false">Pendiente</option>
                                </select>
                            </div>
                            <div className="lg:col-span-2">
                                <label className={LABEL}>Entrega solicitada</label>
                                <div className="flex items-center gap-1">
                                    <input
                                        type="date"
                                        value={filtroFechaEntregaSolicitadaDesde}
                                        onChange={(e) => setFiltroFechaEntregaSolicitadaDesde(e.target.value)}
                                        className={INPUT}
                                        aria-label="Entrega desde"
                                    />
                                    <span className="text-slate-400">–</span>
                                    <input
                                        type="date"
                                        value={filtroFechaEntregaSolicitadaHasta}
                                        onChange={(e) => setFiltroFechaEntregaSolicitadaHasta(e.target.value)}
                                        className={INPUT}
                                        aria-label="Entrega hasta"
                                    />
                                </div>
                            </div>
                            <div className="lg:col-span-2">
                                <label className={LABEL}>Creada</label>
                                <div className="flex items-center gap-1">
                                    <input
                                        type="date"
                                        value={filtroFechaCreacionDesde}
                                        onChange={(e) => setFiltroFechaCreacionDesde(e.target.value)}
                                        className={INPUT}
                                        aria-label="Creada desde"
                                    />
                                    <span className="text-slate-400">–</span>
                                    <input
                                        type="date"
                                        value={filtroFechaCreacionHasta}
                                        onChange={(e) => setFiltroFechaCreacionHasta(e.target.value)}
                                        className={INPUT}
                                        aria-label="Creada hasta"
                                    />
                                </div>
                            </div>
                            <div className="lg:col-span-2">
                                <label className={LABEL}>Vencimiento</label>
                                <div className="flex items-center gap-1">
                                    <input
                                        type="date"
                                        value={filtroFechaVencimientoDesde}
                                        onChange={(e) => setFiltroFechaVencimientoDesde(e.target.value)}
                                        className={INPUT}
                                        aria-label="Vence desde"
                                    />
                                    <span className="text-slate-400">–</span>
                                    <input
                                        type="date"
                                        value={filtroFechaVencimientoHasta}
                                        onChange={(e) => setFiltroFechaVencimientoHasta(e.target.value)}
                                        className={INPUT}
                                        aria-label="Vence hasta"
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Rango por defecto / todas las fechas */}
                    {hoySoloPorDefecto && (
                        <div className="flex flex-wrap items-center gap-2 rounded-md bg-sky-50 px-2.5 py-1.5 text-[11px] text-sky-800 ring-1 ring-sky-600/15 ring-inset dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-400/20">
                            <CalendarClock className="h-3.5 w-3.5" />
                            Mostrando solo las entregas solicitadas para <strong>hoy</strong> (vista por defecto).
                            <button
                                type="button"
                                onClick={() => setTodasLasFechas(true)}
                                className="font-semibold underline-offset-2 hover:underline"
                            >
                                Ver todas las fechas
                            </button>
                        </div>
                    )}
                    {todasLasFechas && !filtroFechaEntregaSolicitadaDesde && !filtroFechaEntregaSolicitadaHasta && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <FiltroActivo onQuitar={() => setTodasLasFechas(false)}>Entrega: todas las fechas</FiltroActivo>
                        </div>
                    )}

                    {/* Filtros activos */}
                    {hayFiltrosActivos && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">Filtrando por:</span>
                            {(filtroFechaEntregaSolicitadaDesde || filtroFechaEntregaSolicitadaHasta) && (
                                <FiltroActivo
                                    onQuitar={() => {
                                        setFiltroFechaEntregaSolicitadaDesde('');
                                        setFiltroFechaEntregaSolicitadaHasta('');
                                    }}
                                >
                                    Entrega: {rango(filtroFechaEntregaSolicitadaDesde, filtroFechaEntregaSolicitadaHasta)}
                                </FiltroActivo>
                            )}
                            {(filtroHoraEntregaSolicitadaDesde || filtroHoraEntregaSolicitadaHasta) && (
                                <FiltroActivo
                                    onQuitar={() => {
                                        setFiltroHoraEntregaSolicitadaDesde('');
                                        setFiltroHoraEntregaSolicitadaHasta('');
                                    }}
                                >
                                    Hora:{' '}
                                    {filtroHoraEntregaSolicitadaDesde === filtroHoraEntregaSolicitadaHasta
                                        ? filtroHoraEntregaSolicitadaDesde
                                        : `${filtroHoraEntregaSolicitadaDesde || '…'} – ${filtroHoraEntregaSolicitadaHasta || '…'}`}
                                </FiltroActivo>
                            )}
                            {soloVencidas && <FiltroActivo onQuitar={() => setSoloVencidas(false)}>Solo vencidas</FiltroActivo>}
                            {filtroLocalidad && (
                                <FiltroActivo onQuitar={() => setFiltroLocalidad('')}>Localidad: {nombreLocalidad ?? filtroLocalidad}</FiltroActivo>
                            )}
                            {filtroTipoEntrega && (
                                <FiltroActivo onQuitar={() => setFiltroTipoEntrega('')}>
                                    {filtroTipoEntrega === 'DELIVERY' ? 'Delivery' : 'Recojo en tienda'}
                                </FiltroActivo>
                            )}
                            {filtroPoliticaPago && (
                                <FiltroActivo onQuitar={() => setFiltroPoliticaPago('')}>
                                    Pago: {POLITICAS_PAGO[filtroPoliticaPago] ?? filtroPoliticaPago.replace(/_/g, ' ')}
                                </FiltroActivo>
                            )}
                            {filtroEstadoLogistica && (
                                <FiltroActivo onQuitar={() => setFiltroEstadoLogistica('')}>
                                    Estado logístico: {nombreEstadoLogistica ?? filtroEstadoLogistica}
                                </FiltroActivo>
                            )}
                            {filtroCoordinacionCompletada && (
                                <FiltroActivo onQuitar={() => setFiltroCoordinacionCompletada('')}>
                                    Coordinación {filtroCoordinacionCompletada === 'true' ? 'completada' : 'pendiente'}
                                </FiltroActivo>
                            )}
                            {filtroUsuarioAprobador && (
                                <FiltroActivo onQuitar={() => setFiltroUsuarioAprobador('')}>
                                    Aprobó: {nombreAprobador ?? filtroUsuarioAprobador}
                                </FiltroActivo>
                            )}
                            {(filtroFechaCreacionDesde || filtroFechaCreacionHasta) && (
                                <FiltroActivo
                                    onQuitar={() => {
                                        setFiltroFechaCreacionDesde('');
                                        setFiltroFechaCreacionHasta('');
                                    }}
                                >
                                    Creada: {rango(filtroFechaCreacionDesde, filtroFechaCreacionHasta)}
                                </FiltroActivo>
                            )}
                            {(filtroFechaVencimientoDesde || filtroFechaVencimientoHasta) && (
                                <FiltroActivo
                                    onQuitar={() => {
                                        setFiltroFechaVencimientoDesde('');
                                        setFiltroFechaVencimientoHasta('');
                                    }}
                                >
                                    Vence: {rango(filtroFechaVencimientoDesde, filtroFechaVencimientoHasta)}
                                </FiltroActivo>
                            )}
                            <button
                                type="button"
                                onClick={limpiarFiltros}
                                className="ml-1 text-[11px] font-medium text-rose-600 hover:underline dark:text-rose-400"
                            >
                                Limpiar todo
                            </button>
                        </div>
                    )}
                </div>

                {/* Tabla */}
                <div className="max-h-[70vh] overflow-auto">
                    <table className="w-full text-xs">
                        <thead className="text-left shadow-[inset_0_-1px_0_var(--color-slate-200)] dark:shadow-[inset_0_-1px_0_rgb(255_255_255/0.07)]">
                            <tr>
                                <Th campo="numero">Proforma</Th>
                                <Th campo="cliente">Cliente</Th>
                                <Th>Localidad</Th>
                                <Th campo="entrega">Entrega solicitada</Th>
                                <Th campo="vencimiento">Vence</Th>
                                <Th campo="creada" className="hidden 2xl:table-cell">
                                    Creada
                                </Th>
                                <Th campo="estado">Estado</Th>
                                <Th campo="monto" className="text-right">
                                    Monto
                                </Th>
                                <Th className="w-px">
                                    <span className="sr-only">Acciones</span>
                                </Th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                            {sortedProformas.length === 0 && (
                                <tr>
                                    <td colSpan={9} className="px-3 py-14 text-center">
                                        <PackageSearch className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                                        <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                                            No hay proformas con estos filtros
                                        </p>
                                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                            Prueba con otra fecha de entrega o usa “Mostrar todas”.
                                        </p>
                                    </td>
                                </tr>
                            )}
                            {sortedProformas.map((proforma, i) => {
                                const vencida = estaVencida(proforma);
                                const codigoEstado = (proforma.estado || '').toUpperCase();
                                const entrega = fechaDia(proforma.fecha_entrega_solicitada);
                                // Cerrada (convertida en venta o rechazada): ya no hay urgencia que mostrar
                                const cerrada = ['CONVERTIDA', 'RECHAZADA'].includes(codigoEstado) || !!proforma.venta_numero;
                                const diasEntrega = diasDesdeHoy(entrega);
                                const relBase = etiquetaRelativa(diasEntrega);
                                const rel = relBase && cerrada ? { ...relBase, tono: TONO.gris } : relBase;
                                const vence = fechaDia(proforma.fecha_vencimiento);
                                const diasVence = diasDesdeHoy(vence);
                                const venceProximo = !cerrada && !vencida && diasVence !== null && diasVence >= 0 && diasVence <= 2;
                                // Borde de urgencia: rojo = vencida o entrega atrasada, ámbar = entrega hoy
                                const bordeUrgencia = cerrada
                                    ? ''
                                    : vencida || (diasEntrega !== null && diasEntrega < 0)
                                      ? 'shadow-[inset_3px_0_0_var(--color-rose-500)]'
                                      : diasEntrega === 0
                                        ? 'shadow-[inset_3px_0_0_var(--color-amber-400)]'
                                        : '';
                                const creada = fechaHora(proforma.created_at ?? proforma.fecha);
                                const diasCreada = diasDesdeHoy(creada);
                                const fila = proforma as ProformaFila;
                                const horaIni = proforma.hora_entrega_solicitada ? String(proforma.hora_entrega_solicitada).substring(0, 5) : '';
                                const horaFin = proforma.hora_entrega_solicitada_fin
                                    ? String(proforma.hora_entrega_solicitada_fin).substring(0, 5)
                                    : '';
                                const puedeEditar = ['BORRADOR', 'PENDIENTE'].includes(codigoEstado);
                                const puedeRechazar =
                                    ['BORRADOR', 'PENDIENTE', 'APROBADA', 'VENCIDA'].includes(codigoEstado) && !proforma.venta_numero;

                                // Encabezado al empezar cada grupo (espera a que lleguen los datos agrupados)
                                const agrupado = orden === 'grupos' && filas.some((f) => f.grupo);
                                const grupo = fila.grupo ?? null;
                                const anterior = i > 0 ? (sortedProformas[i - 1] as ProformaFila) : null;
                                const abreGrupo = agrupado && (!anterior || anterior.grupo?.numero !== grupo?.numero);

                                return (
                                    <Fragment key={proforma.id}>
                                        {abreGrupo && (
                                            <tr className="bg-blue-50 dark:bg-blue-500/10">
                                                <td colSpan={9} className="px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
                                                    {grupo ? (
                                                        <span className="flex items-center gap-1.5">
                                                            <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                                                            <strong className="font-semibold text-blue-800 dark:text-blue-200">
                                                                Grupo {grupo.numero}
                                                                {grupo.localidad ? ` · ${grupo.localidad}` : ''}
                                                            </strong>
                                                            · {grupo.cantidad} {grupo.cantidad === 1 ? 'proforma' : 'proformas'}
                                                            {recorridos?.[grupo.numero] ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setGrupoEnMapa({
                                                                            titulo: `Recorrido del grupo ${grupo.numero}${grupo.localidad ? ` · ${grupo.localidad}` : ''}`,
                                                                            puntos: recorridos[grupo.numero],
                                                                        })
                                                                    }
                                                                    className="ml-2 inline-flex h-7 items-center gap-1.5 rounded-md border border-blue-200 bg-white px-2.5 font-medium text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-500/30 dark:bg-transparent dark:text-blue-300 dark:hover:bg-blue-500/20"
                                                                >
                                                                    <Route className="h-3.5 w-3.5" />
                                                                    Ver recorrido
                                                                </button>
                                                            ) : (
                                                                grupo.lugares > 25 && (
                                                                    <span className="ml-2 text-slate-500 dark:text-slate-400">
                                                                        {grupo.lugares} lugares: usa los filtros para ver el recorrido (máximo 25)
                                                                    </span>
                                                                )
                                                            )}
                                                        </span>
                                                    ) : (
                                                        <strong className="font-semibold">Sin punto en el mapa o recojo en tienda</strong>
                                                    )}
                                                </td>
                                            </tr>
                                        )}
                                        <tr
                                            onClick={() => onVerProforma(proforma)}
                                            title="Clic para abrir la proforma"
                                            className={`group cursor-pointer transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03] ${
                                                i % 2 === 1 ? 'bg-slate-50/40 dark:bg-white/[0.015]' : ''
                                            }`}
                                        >
                                            <td className={`px-3 py-2.5 align-top ${bordeUrgencia}`}>
                                                <Link
                                                    href={`/proformas/${proforma.id}`}
                                                    onClick={(e) => e.stopPropagation()}
                                                    className={`font-semibold text-blue-700 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300 ${NUM}`}
                                                >
                                                    #{proforma.id}
                                                </Link>
                                                {proforma.numero && (
                                                    <p className="mt-0.5 font-mono text-[10px] whitespace-nowrap text-slate-400 dark:text-slate-500">
                                                        {proforma.numero}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="max-w-[220px] px-3 py-2.5 align-top">
                                                <p
                                                    className="truncate text-[13px] font-medium text-slate-800 dark:text-slate-100"
                                                    title={proforma.cliente_nombre}
                                                >
                                                    {proforma.cliente_nombre}
                                                </p>
                                                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                                    <span className="truncate">{proforma.usuario_creador_nombre}</span>
                                                    {proforma.usuario_creador_es_preventista && (
                                                        <span className="rounded bg-slate-100 px-1 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                                            Preventista
                                                        </span>
                                                    )}
                                                </p>
                                            </td>
                                            <td className="max-w-[170px] px-3 py-2.5 align-top text-slate-600 dark:text-slate-300">
                                                <span className="flex items-center gap-1" title={proforma.localidad_nombre || undefined}>
                                                    <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                                                    <span className="truncate">{proforma.localidad_nombre || '—'}</span>
                                                </span>
                                                {orden && proforma.tipo_entrega !== 'PICKUP' && (
                                                    <p
                                                        className={`mt-0.5 flex items-center gap-1 text-[11px] whitespace-nowrap ${
                                                            fila.distancia_km != null
                                                                ? 'font-medium text-blue-700 tabular-nums dark:text-blue-300'
                                                                : 'text-slate-400 dark:text-slate-500'
                                                        }`}
                                                    >
                                                        <Navigation className="h-3 w-3" />
                                                        {fila.distancia_km != null
                                                            ? `a ${fila.distancia_km.toLocaleString('es-BO', { minimumFractionDigits: 1 })} km`
                                                            : 'Sin punto en el mapa'}
                                                    </p>
                                                )}
                                                {proforma.tipo_entrega && proforma.tipo_entrega !== 'N/A' && (
                                                    <p className="mt-0.5 flex items-center gap-1 text-[11px] whitespace-nowrap text-slate-500 dark:text-slate-400">
                                                        {proforma.tipo_entrega === 'PICKUP' ? (
                                                            <Store className="h-3 w-3" />
                                                        ) : (
                                                            <Truck className="h-3 w-3" />
                                                        )}
                                                        {proforma.tipo_entrega === 'PICKUP' ? 'Recojo en tienda' : capitalizar(proforma.tipo_entrega)}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 align-top whitespace-nowrap">
                                                {entrega ? (
                                                    <>
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="font-medium text-slate-800 tabular-nums dark:text-slate-100">
                                                                {fmtDia(entrega)}
                                                            </span>
                                                            {rel && <Pill tono={rel.tono}>{rel.texto}</Pill>}
                                                        </div>
                                                        {horaIni && (
                                                            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                                                <CalendarClock className="h-3 w-3" />
                                                                {horaIni}
                                                                {horaFin && horaFin !== horaIni ? ` – ${horaFin}` : ''}
                                                            </p>
                                                        )}
                                                    </>
                                                ) : (
                                                    <span className="text-slate-400">Sin fecha</span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 align-top whitespace-nowrap">
                                                <span
                                                    className={`tabular-nums ${
                                                        vencida
                                                            ? 'font-medium text-rose-700 dark:text-rose-300'
                                                            : venceProximo
                                                              ? 'font-medium text-amber-700 dark:text-amber-300'
                                                              : 'text-slate-600 dark:text-slate-300'
                                                    }`}
                                                    title={vence ? fmtDiaAnio(vence) : undefined}
                                                >
                                                    {vence ? (vence.getFullYear() === anioActual ? fmtDia(vence) : fmtDiaAnio(vence)) : '—'}
                                                </span>
                                                {vence && !cerrada && (
                                                    <p
                                                        className={`mt-0.5 text-[11px] ${
                                                            vencida
                                                                ? 'font-medium text-rose-600 dark:text-rose-400'
                                                                : venceProximo
                                                                  ? 'text-amber-600 dark:text-amber-400'
                                                                  : 'text-slate-400 dark:text-slate-500'
                                                        }`}
                                                    >
                                                        {cerrada ? '' : vencida ? `vencida ${relativoVence(diasVence)}` : relativoVence(diasVence)}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="hidden px-3 py-2.5 align-top whitespace-nowrap text-slate-500 tabular-nums 2xl:table-cell dark:text-slate-400">
                                                {creada ? (
                                                    <>
                                                        <span className="text-slate-600 dark:text-slate-300" title={fmtDiaAnio(creada)}>
                                                            {fmtDia(creada)}
                                                        </span>
                                                        <p className="mt-0.5 text-[11px]">
                                                            {relativoPasado(diasCreada)} · {fmtHora(creada)}
                                                        </p>
                                                    </>
                                                ) : (
                                                    '—'
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 align-top">
                                                <Pill tono={TONO_ESTADO[codigoEstado] ?? TONO_ESTADO.BORRADOR}>
                                                    <span className={`h-1.5 w-1.5 rounded-full ${PUNTO_ESTADO[codigoEstado] ?? 'bg-slate-400'}`} />
                                                    {proforma.estado_logistica?.nombre || capitalizar(codigoEstado)}
                                                </Pill>
                                                {proforma.venta_numero && (
                                                    <p className="mt-1 text-[11px]">
                                                        {fila.venta_id ? (
                                                            <Link
                                                                href={`/ventas/${fila.venta_id}`}
                                                                onClick={(e) => e.stopPropagation()}
                                                                className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                                                            >
                                                                → {proforma.venta_numero}
                                                            </Link>
                                                        ) : (
                                                            <span className="text-emerald-700 dark:text-emerald-400">→ {proforma.venta_numero}</span>
                                                        )}
                                                    </p>
                                                )}
                                                {proforma.coordinacion_completada && (
                                                    <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">Coordinada</p>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right align-top whitespace-nowrap">
                                                <span className={`font-semibold text-slate-900 dark:text-slate-50 ${NUM}`}>
                                                    Bs {fmtMonto(proforma.total)}
                                                </span>
                                                {proforma.politica_pago && proforma.politica_pago !== 'N/A' && (
                                                    <p className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                                        <span
                                                            className={`h-1.5 w-1.5 rounded-full ${PUNTO_PAGO[proforma.politica_pago] ?? 'bg-slate-300'}`}
                                                        />
                                                        {POLITICAS_PAGO[proforma.politica_pago] ?? proforma.politica_pago.replace(/_/g, ' ')}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="px-2 py-2 align-top" onClick={(e) => e.stopPropagation()}>
                                                <div className="flex items-center justify-end gap-0.5 opacity-60 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                                                    <button
                                                        type="button"
                                                        onClick={() => onVerProforma(proforma)}
                                                        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-200 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                                                        title="Ver proforma"
                                                    >
                                                        <Eye className="h-3.5 w-3.5" />
                                                        Ver
                                                    </button>
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <button
                                                                type="button"
                                                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                                                                aria-label="Más acciones"
                                                            >
                                                                <MoreHorizontal className="h-4 w-4" />
                                                            </button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end" className="w-40">
                                                            <DropdownMenuItem
                                                                onClick={() => setProformaParaImprimir(proforma)}
                                                                className="cursor-pointer text-xs"
                                                            >
                                                                <Printer className="mr-2 h-3.5 w-3.5" />
                                                                Imprimir
                                                            </DropdownMenuItem>
                                                            {puedeEditar && onEditarProforma && (
                                                                <DropdownMenuItem
                                                                    onClick={() => onEditarProforma(proforma)}
                                                                    className="cursor-pointer text-xs"
                                                                >
                                                                    <Pencil className="mr-2 h-3.5 w-3.5" />
                                                                    Editar
                                                                </DropdownMenuItem>
                                                            )}
                                                            {puedeRechazar && onRechazarProforma && (
                                                                <DropdownMenuItem
                                                                    onClick={() => onRechazarProforma(proforma)}
                                                                    className="cursor-pointer text-xs text-rose-600 focus:text-rose-700 dark:text-rose-400"
                                                                >
                                                                    <XCircle className="mr-2 h-3.5 w-3.5" />
                                                                    Anular
                                                                </DropdownMenuItem>
                                                            )}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </div>
                                            </td>
                                        </tr>
                                    </Fragment>
                                );
                            })}
                        </tbody>
                        {sortedProformas.length > 0 && (
                            <tfoot>
                                <tr className="border-t border-slate-200 bg-blue-50/50 text-[12px] dark:border-white/[0.07] dark:bg-white/[0.02]">
                                    <td colSpan={4} className="px-3 py-2 font-medium text-slate-600 dark:text-slate-300">
                                        Total de esta página · {sortedProformas.length} {sortedProformas.length === 1 ? 'proforma' : 'proformas'}
                                    </td>
                                    <td className="px-3 py-2" />
                                    <td className="hidden 2xl:table-cell" />
                                    <td className="px-3 py-2" />
                                    <td className={`px-3 py-2 text-right font-semibold text-slate-900 dark:text-slate-50 ${NUM}`}>
                                        Bs {fmtMonto(sortedProformas.reduce((a, p) => a + (Number(p.total) || 0), 0))}
                                    </td>
                                    <td />
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </div>

                {/* Paginación */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-xs text-slate-500 dark:border-white/[0.07] dark:text-slate-400">
                    <span className="tabular-nums">
                        {total > 0 ? (
                            <>
                                Mostrando <span className="font-medium text-slate-700 dark:text-slate-200">{paginationInfo.from ?? 0}</span>–
                                <span className="font-medium text-slate-700 dark:text-slate-200">{paginationInfo.to ?? 0}</span> de{' '}
                                <span className="font-medium text-slate-700 dark:text-slate-200">{total.toLocaleString('es-BO')}</span>
                            </>
                        ) : (
                            'Sin resultados'
                        )}
                        {sortField && <span className="ml-2 text-slate-400">· orden aplicado a esta página</span>}
                    </span>
                    <div className="flex items-center gap-1.5">
                        <button type="button" className={BTN_SEC} onClick={() => cambiarPagina(paginaActual - 1)} disabled={paginaActual <= 1}>
                            <ChevronLeft className="h-3.5 w-3.5" />
                            Anterior
                        </button>
                        <span className="px-1 tabular-nums">
                            Página <span className="font-medium text-slate-700 dark:text-slate-200">{paginaActual}</span> de {ultimaPagina}
                        </span>
                        <button
                            type="button"
                            className={BTN_SEC}
                            onClick={() => cambiarPagina(paginaActual + 1)}
                            disabled={paginaActual >= ultimaPagina}
                        >
                            Siguiente
                            <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>
            </div>

            <UbicacionesMultiplesModal
                isOpen={!!grupoEnMapa}
                onClose={() => setGrupoEnMapa(null)}
                planificando
                recorridoAutomatico
                titulo={grupoEnMapa?.titulo}
                ubicaciones={(grupoEnMapa?.puntos ?? []).map((p) => ({
                    id: p.id,
                    venta_id: p.id,
                    venta_numero: p.numero,
                    cliente_nombre: p.cliente,
                    cliente_telefono: p.telefono ?? undefined,
                    direccion: p.direccion,
                    latitud: p.latitud,
                    longitud: p.longitud,
                }))}
            />

            {/* Modal de impresión */}
            {proformaParaImprimir && (
                <OutputSelectionModal
                    isOpen
                    onClose={() => setProformaParaImprimir(null)}
                    tipoDocumento="proforma"
                    documentoId={proformaParaImprimir.id}
                    documentoInfo={{
                        numero: proformaParaImprimir.numero,
                        fecha: proformaParaImprimir.created_at,
                        monto: proformaParaImprimir.total,
                    }}
                />
            )}
        </div>
    );
}
