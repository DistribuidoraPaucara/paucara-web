import { useEstadosProformas } from '@/application/hooks';
import type { ProformaAppExterna } from '@/domain/entities/logistica';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/presentation/components/ui/dropdown-menu';
import { Link } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowDown,
    ArrowUp,
    CalendarClock,
    ChevronLeft,
    ChevronRight,
    ChevronsUpDown,
    Eye,
    MapPin,
    MoreHorizontal,
    PackageSearch,
    Pencil,
    Printer,
    Search,
    SlidersHorizontal,
    X,
    XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';

// ─── Tokens de estilo ────────────────────────────────────────────────────────
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const LABEL = 'mb-1 block text-[11px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400';
const INPUT =
    'h-8 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2.5 text-xs! text-slate-800 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-slate-800';
const BTN_SEC =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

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

/** Campos que envía el backend y que no están en la entidad base */
type ProformaFila = ProformaAppExterna & {
    localidad_id?: number | null;
    localidad_nombre?: string | null;
    tipo_entrega?: string | null;
    politica_pago?: string | null;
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
    cambiarPagina: (page: number) => void;
    onVerProforma: (proforma: ProformaAppExterna) => void;
    onEditarProforma?: (proforma: ProformaAppExterna) => void;
    onRechazarProforma?: (proforma: ProformaAppExterna) => void;
    getEstadoBadge?: (estado: string, proforma: ProformaAppExterna) => unknown;
    estaVencida: (proforma: ProformaAppExterna) => boolean;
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

const etiquetaRelativa = (dias: number | null): { texto: string; tono: string } | null => {
    if (dias === null) return null;
    if (dias === 0) return { texto: 'Hoy', tono: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30' };
    if (dias === 1)
        return { texto: 'Mañana', tono: 'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/30' };
    if (dias === -1) return { texto: 'Ayer', tono: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30' };
    if (dias < 0)
        return { texto: `Hace ${-dias} d`, tono: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30' };
    return { texto: `En ${dias} d`, tono: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40' };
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
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${tono}`}>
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
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
        >
            {children}
        </button>
    );
}

function FiltroActivo({ children, onQuitar }: { children: ReactNode; onQuitar: () => void }) {
    return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pr-1 pl-2.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200 ring-inset dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700">
            {children}
            <button
                type="button"
                onClick={onQuitar}
                className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                aria-label="Quitar filtro"
            >
                <X className="h-3 w-3" />
            </button>
        </span>
    );
}

function Kpi({ etiqueta, valor, detalle, tono }: { etiqueta: string; valor: ReactNode; detalle?: ReactNode; tono?: string }) {
    return (
        <div className="bg-white px-4 py-3 dark:bg-slate-900">
            <p className={EYEBROW}>{etiqueta}</p>
            <p className={`mt-1 text-xl font-semibold tabular-nums ${tono ?? 'text-slate-900 dark:text-slate-50'}`}>{valor}</p>
            {detalle && <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{detalle}</p>}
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
    cambiarPagina,
    onVerProforma,
    onEditarProforma,
    onRechazarProforma,
    estaVencida,
}: ProformasSectionProps) {
    const [sortField, setSortField] = useState<SortField>(null);
    const [sortDirection, setSortDirection] = useState<SortDirection>(null);
    const [searchInput, setSearchInput] = useState<string>(searchProforma);
    const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);
    const [proformaParaImprimir, setProformaParaImprimir] = useState<ProformaAppExterna | null>(null);

    // Sincronizar el input si la búsqueda cambia desde fuera (p. ej. limpiar)
    useEffect(() => setSearchInput(searchProforma), [searchProforma]);

    // Estados de proforma desde la API (con fallback)
    const { estados: estadosAPI, isLoading, error } = useEstadosProformas();
    const estados = useMemo(() => ['TODOS', ...estadosAPI.map((e) => e.codigo)], [estadosAPI]);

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

    // Resumen de la página actual
    const resumen = useMemo(() => {
        let monto = 0;
        let paraHoy = 0;
        let vencidas = 0;
        for (const p of filas) {
            monto += Number(p.total) || 0;
            if (diasDesdeHoy(fechaDia(p.fecha_entrega_solicitada)) === 0) paraHoy++;
            if (estaVencida(p)) vencidas++;
        }
        return { monto, paraHoy, vencidas };
    }, [filas, estaVencida]);

    const Th = ({ campo, children, className = '' }: { campo?: SortField; children: ReactNode; className?: string }) => {
        const activo = campo && sortField === campo;
        const alinearDerecha = className.includes('text-right');
        return (
            <th className={`px-2.5 py-2 text-[11px] font-medium tracking-wider whitespace-nowrap text-slate-500 uppercase dark:text-slate-400 ${className}`}>
                {campo ? (
                    <button
                        type="button"
                        onClick={() => handleSort(campo)}
                        className={`inline-flex items-center gap-1 uppercase hover:text-slate-900 dark:hover:text-slate-100 ${alinearDerecha ? 'flex-row-reverse' : ''} ${
                            activo ? 'text-slate-900 dark:text-slate-100' : ''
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
                <div>
                    <p className={EYEBROW}>Logística · Pedidos</p>
                    <h1 className="mt-0.5 text-xl font-semibold text-slate-900 dark:text-slate-50">Proformas por convertir</h1>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Ordenadas por fecha de entrega solicitada: las más urgentes primero.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <a href="/reservas" className={BTN_SEC}>
                        <PackageSearch className="h-3.5 w-3.5" />
                        Reservas por producto
                    </a>
                </div>
            </div>

            {/* ── Resumen ────────────────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
                <Kpi
                    etiqueta="Resultados"
                    valor={total.toLocaleString('es-BO')}
                    detalle={estadoActual === 'TODOS' ? 'Todos los estados' : `Estado: ${capitalizar(estadoActual)}`}
                />
                <Kpi etiqueta="Monto en esta página" valor={`Bs ${fmtMonto(resumen.monto)}`} detalle={`${filas.length} proformas`} />
                <Kpi
                    etiqueta="Entrega para hoy"
                    valor={resumen.paraHoy}
                    detalle="En esta página"
                    tono={resumen.paraHoy > 0 ? 'text-sky-700 dark:text-sky-300' : undefined}
                />
                <Kpi
                    etiqueta="Vencidas"
                    valor={resumen.vencidas}
                    detalle="En esta página"
                    tono={resumen.vencidas > 0 ? 'text-rose-700 dark:text-rose-300' : undefined}
                />
            </div>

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
                                        {estado === 'TODOS' ? 'Todos' : capitalizar(estado)}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <button
                            type="button"
                            onClick={() => setShowAdvancedFilters((v) => !v)}
                            className={`${BTN_SEC} ${showAdvancedFilters ? 'bg-slate-100 dark:bg-slate-800' : ''}`}
                            aria-expanded={showAdvancedFilters}
                        >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Filtros
                            {filtrosAvanzados > 0 && (
                                <span className="rounded-full bg-slate-900 px-1.5 text-[10px] font-semibold text-white tabular-nums dark:bg-slate-100 dark:text-slate-900">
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
                        <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-950/40">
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
                            <button type="button" onClick={() => setTodasLasFechas(true)} className="font-semibold underline-offset-2 hover:underline">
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
                            {filtroLocalidad && <FiltroActivo onQuitar={() => setFiltroLocalidad('')}>Localidad: {nombreLocalidad ?? filtroLocalidad}</FiltroActivo>}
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
                                <FiltroActivo onQuitar={() => setFiltroUsuarioAprobador('')}>Aprobó: {nombreAprobador ?? filtroUsuarioAprobador}</FiltroActivo>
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
                <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 text-left dark:border-slate-800 dark:bg-slate-950/40">
                            <tr>
                                <Th campo="numero">Proforma</Th>
                                <Th campo="cliente">Cliente</Th>
                                <Th>Localidad</Th>
                                <Th campo="entrega">Entrega solicitada</Th>
                                <Th campo="vencimiento">Vence</Th>
                                <Th campo="creada" className="hidden xl:table-cell">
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
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {sortedProformas.length === 0 && (
                                <tr>
                                    <td colSpan={9} className="px-3 py-14 text-center">
                                        <PackageSearch className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                                        <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">No hay proformas con estos filtros</p>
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
                                const rel = etiquetaRelativa(diasDesdeHoy(entrega));
                                const vence = fechaDia(proforma.fecha_vencimiento);
                                const creada = fechaHora(proforma.created_at ?? proforma.fecha);
                                const horaIni = proforma.hora_entrega_solicitada ? String(proforma.hora_entrega_solicitada).substring(0, 5) : '';
                                const horaFin = proforma.hora_entrega_solicitada_fin ? String(proforma.hora_entrega_solicitada_fin).substring(0, 5) : '';
                                const puedeEditar = ['BORRADOR', 'PENDIENTE'].includes(codigoEstado);
                                const puedeRechazar = ['BORRADOR', 'PENDIENTE', 'APROBADA', 'VENCIDA'].includes(codigoEstado) && !proforma.venta_numero;

                                return (
                                    <tr
                                        key={proforma.id}
                                        className={`group transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                                            i % 2 === 1 ? 'bg-slate-50/50 dark:bg-slate-900/60' : ''
                                        }`}
                                    >
                                        <td className={`px-2.5 py-2.5 align-top ${vencida ? 'shadow-[inset_2px_0_0_var(--color-rose-500)]' : ''}`}>
                                            <Link
                                                href={`/proformas/${proforma.id}`}
                                                className="font-semibold text-slate-900 tabular-nums hover:underline dark:text-slate-50"
                                            >
                                                #{proforma.id}
                                            </Link>
                                            {proforma.numero && (
                                                <p className="mt-0.5 font-mono text-[10px] whitespace-nowrap text-slate-400 dark:text-slate-500">{proforma.numero}</p>
                                            )}
                                        </td>
                                        <td className="max-w-[200px] px-2.5 py-2.5 align-top">
                                            <p className="truncate font-medium text-slate-800 dark:text-slate-100" title={proforma.cliente_nombre}>
                                                {proforma.cliente_nombre}
                                            </p>
                                            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                                <span className="truncate">{proforma.usuario_creador_nombre}</span>
                                                {proforma.usuario_creador_es_preventista && (
                                                    <span className="rounded bg-sky-50 px-1 text-[10px] font-medium text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">
                                                        Preventista
                                                    </span>
                                                )}
                                            </p>
                                        </td>
                                        <td className="px-2.5 py-2.5 align-top whitespace-nowrap text-slate-600 dark:text-slate-300">
                                            <span className="inline-flex items-center gap-1">
                                                <MapPin className="h-3 w-3 text-slate-400" />
                                                {proforma.localidad_nombre || '—'}
                                            </span>
                                            {proforma.tipo_entrega && proforma.tipo_entrega !== 'N/A' && (
                                                <p className="mt-0.5 text-[10px] text-slate-400 uppercase">
                                                    {proforma.tipo_entrega === 'PICKUP' ? 'Recojo' : capitalizar(proforma.tipo_entrega)}
                                                </p>
                                            )}
                                        </td>
                                        <td className="px-2.5 py-2.5 align-top whitespace-nowrap">
                                            {entrega ? (
                                                <>
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="font-medium text-slate-800 tabular-nums dark:text-slate-100">{fmtDia(entrega)}</span>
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
                                        <td className="px-2.5 py-2.5 align-top whitespace-nowrap">
                                            <span
                                                className={`tabular-nums ${vencida ? 'font-medium text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-slate-300'}`}
                                            >
                                                {fmtDiaAnio(vence)}
                                            </span>
                                            {vencida && (
                                                <p className="mt-0.5">
                                                    <Pill tono={TONO_ESTADO.RECHAZADA}>Vencida</Pill>
                                                </p>
                                            )}
                                        </td>
                                        <td className="hidden px-2.5 py-2.5 align-top whitespace-nowrap text-slate-500 tabular-nums xl:table-cell dark:text-slate-400">
                                            {creada ? (
                                                <>
                                                    <span className="text-slate-600 dark:text-slate-300">{fmtDia(creada)}</span>
                                                    <p className="mt-0.5 text-[11px]">{fmtHora(creada)}</p>
                                                </>
                                            ) : (
                                                '—'
                                            )}
                                        </td>
                                        <td className="px-2.5 py-2.5 align-top">
                                            <Pill tono={TONO_ESTADO[codigoEstado] ?? TONO_ESTADO.BORRADOR}>
                                                <span className={`h-1.5 w-1.5 rounded-full ${PUNTO_ESTADO[codigoEstado] ?? 'bg-slate-400'}`} />
                                                {proforma.estado_logistica?.nombre || capitalizar(codigoEstado)}
                                            </Pill>
                                            {proforma.coordinacion_completada && (
                                                <p className="mt-1 text-[10px] text-emerald-600 dark:text-emerald-400">Coordinada</p>
                                            )}
                                        </td>
                                        <td className="px-2.5 py-2.5 text-right align-top whitespace-nowrap">
                                            <span className="font-semibold text-slate-900 tabular-nums dark:text-slate-50">Bs {fmtMonto(proforma.total)}</span>
                                            {proforma.politica_pago && proforma.politica_pago !== 'N/A' && (
                                                <p className="mt-0.5 text-[10px] text-slate-400">
                                                    {POLITICAS_PAGO[proforma.politica_pago] ?? proforma.politica_pago.replace(/_/g, ' ')}
                                                </p>
                                            )}
                                        </td>
                                        <td className="px-2 py-2 align-top">
                                            <div className="flex items-center justify-end gap-0.5">
                                                <button
                                                    type="button"
                                                    onClick={() => onVerProforma(proforma)}
                                                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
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
                                                        <DropdownMenuItem onClick={() => setProformaParaImprimir(proforma)} className="cursor-pointer text-xs">
                                                            <Printer className="mr-2 h-3.5 w-3.5" />
                                                            Imprimir
                                                        </DropdownMenuItem>
                                                        {puedeEditar && onEditarProforma && (
                                                            <DropdownMenuItem onClick={() => onEditarProforma(proforma)} className="cursor-pointer text-xs">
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
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* Paginación */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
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
