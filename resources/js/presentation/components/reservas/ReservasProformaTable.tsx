import { reservasProformaApi } from '@/application/api/reservas-proforma';
import type { ReservaProforma, ReservaProformaFilters } from '@/domain/entities/reservas-proforma';
import { Button } from '@/presentation/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/presentation/components/ui/dropdown-menu';
import { Link } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    AlertTriangle,
    ArrowRight,
    ArrowUpDown,
    Boxes,
    CalendarClock,
    CalendarDays,
    Check,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    Eye,
    FileText,
    Layers,
    Lock,
    MoreVertical,
    Package,
    RotateCcw,
    Search,
    SlidersHorizontal,
    Unlock,
    User,
    Warehouse,
    X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';

interface ReservasProformaTableProps {
    onFiltersChange?: (filters: ReservaProformaFilters) => void;
}

interface Indicadores {
    activas: number;
    vencidas: number;
    vencen_24h: number;
    unidades: number;
    proformas: number;
    productos: number;
}

type Estado = '' | 'ACTIVA' | 'LIBERADA' | 'CONSUMIDA';
type Vencimiento = '' | 'expirada' | 'pronto' | 'vigente';

// ─── Utilidades ────────────────────────────────────────────────────────

const fechaLocal = (d: Date = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const haceDias = (dias: number) => {
    const d = new Date();
    d.setDate(d.getDate() - dias);
    return fechaLocal(d);
};
const HOY = fechaLocal();

const cantidad = (v: number) => (Number.isInteger(v) ? v.toLocaleString('es-BO') : v.toLocaleString('es-BO', { maximumFractionDigits: 2 }));
const bs = (v: number) => `Bs ${Number(v || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fecha = (iso: string | null) => {
    if (!iso) return '—';
    const [y, m, d] = iso.split('T')[0].split('-').map(Number);
    if (!y || !m || !d) return '—';
    return new Date(y, m - 1, d).toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' });
};
const fechaHora = (iso: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('es-BO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

/** Cuánto falta (o pasó) para que venza la reserva */
function vencimiento(r: ReservaProforma): { texto: string; clase: string } {
    if (r.estado !== 'ACTIVA' || !r.fecha_expiracion) return { texto: fecha(r.fecha_expiracion), clase: 'text-slate-500' };
    const ms = new Date(r.fecha_expiracion).getTime() - Date.now();
    const horas = Math.round(Math.abs(ms) / 36e5);
    const dias = Math.round(Math.abs(ms) / 864e5);
    const lapso = horas < 24 ? `${Math.max(1, horas)} h` : `${dias} ${dias === 1 ? 'día' : 'días'}`;
    if (ms < 0) return { texto: `Vencida hace ${lapso}`, clase: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300' };
    if (horas < 24) return { texto: `Vence en ${lapso}`, clase: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' };
    return { texto: `En ${lapso}`, clase: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' };
}

type Urgencia = 'vencida' | 'pronto' | 'normal' | 'cerrada';
function urgencia(r: ReservaProforma): Urgencia {
    if (r.estado !== 'ACTIVA') return 'cerrada';
    if (!r.fecha_expiracion) return 'normal';
    const ms = new Date(r.fecha_expiracion).getTime() - Date.now();
    return ms < 0 ? 'vencida' : ms < 864e5 ? 'pronto' : 'normal';
}
const URGENCIA_BORDE: Record<Urgencia, string> = {
    vencida: 'border-l-red-500',
    pronto: 'border-l-amber-400',
    normal: 'border-l-blue-400/60',
    cerrada: 'border-l-transparent',
};

/** "Hoy", "Mañana", "Ayer" o la fecha corta */
const hora = (iso: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
};

const diaRelativo = (iso: string | null) => {
    if (!iso) return '—';
    const dia = iso.split('T')[0];
    const dif = Math.round((new Date(`${dia}T00:00:00`).getTime() - new Date(`${HOY}T00:00:00`).getTime()) / 864e5);
    if (dif === 0) return 'Hoy';
    if (dif === 1) return 'Mañana';
    if (dif === -1) return 'Ayer';
    return fecha(iso);
};

const ESTADOS: { id: Estado; label: string; punto: string; chip: string; icono: LucideIcon; color: string }[] = [
    {
        id: 'ACTIVA',
        label: 'Activas',
        icono: Lock,
        color: 'text-blue-600 dark:text-blue-400',
        punto: 'bg-blue-500',
        chip: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
    },
    {
        id: 'CONSUMIDA',
        label: 'Consumidas',
        icono: CheckCircle2,
        color: 'text-emerald-600 dark:text-emerald-400',
        punto: 'bg-emerald-500',
        chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    {
        id: 'LIBERADA',
        label: 'Liberadas',
        icono: Unlock,
        color: 'text-slate-500 dark:text-slate-300',
        punto: 'bg-slate-400',
        chip: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    },
    { id: '', label: 'Todas', icono: Layers, color: 'text-slate-500 dark:text-slate-300', punto: 'bg-slate-300', chip: '' },
];
const chipEstado = (e: string) => ESTADOS.find((x) => x.id === e)?.chip || 'bg-slate-100 text-slate-600';

const ORDENES = [
    { id: 'fecha_expiracion-asc', label: 'Vencen primero' },
    { id: 'creada-desc', label: 'Creadas recientes' },
    { id: 'fecha_reserva-asc', label: 'Entrega más próxima' },
    { id: 'cantidad-desc', label: 'Mayor cantidad' },
    { id: 'proforma-desc', label: 'Por proforma' },
];

const RANGOS = [
    { id: 'hoy', label: 'Hoy', desde: HOY, hasta: HOY },
    { id: '7', label: '7 días', desde: haceDias(6), hasta: HOY },
    { id: '30', label: '30 días', desde: haceDias(29), hasta: HOY },
    { id: 'todo', label: 'Todo', desde: '', hasta: '' },
];
// Al entrar: reservas activas creadas en los últimos 7 días
const RANGO_INICIAL = RANGOS[1];

// Fecha dentro de una pieza con borde propio (sin borde ni ancho completo)
const FECHA =
    'h-7 w-[8.25rem] rounded bg-transparent px-1 text-xs text-slate-700 focus:bg-slate-50 focus:outline-none dark:text-slate-200 dark:focus:bg-slate-800 [color-scheme:light] dark:[color-scheme:dark]';

// ─── Componentes pequeños ──────────────────────────────────────────────

function Kpi({
    titulo,
    valor,
    detalle,
    icono: Icono,
    tono,
    activo,
    alerta,
    onClick,
}: {
    titulo: string;
    valor: string;
    detalle?: string;
    icono: React.ElementType;
    tono: string;
    activo?: boolean;
    alerta?: boolean;
    onClick?: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={!onClick}
            className={`flex items-start gap-3 rounded-xl border bg-white p-3.5 text-left transition dark:bg-slate-900 ${
                activo
                    ? 'border-blue-400 ring-2 ring-blue-500/20'
                    : alerta
                      ? 'border-red-300 dark:border-red-500/40'
                      : 'border-slate-200 dark:border-slate-800'
            } ${onClick ? 'hover:border-slate-300 hover:shadow-sm dark:hover:border-slate-700' : 'cursor-default'}`}
        >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tono}`}>
                <Icono className="h-4.5 w-4.5" />
            </span>
            <span className="min-w-0">
                <span className="block text-[11px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">{titulo}</span>
                <span className="block text-2xl leading-tight font-bold text-slate-900 tabular-nums dark:text-white">{valor}</span>
                {detalle && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{detalle}</span>}
            </span>
        </button>
    );
}

function Dato({ etiqueta, valor, mono }: { etiqueta: string; valor: React.ReactNode; mono?: boolean }) {
    return (
        <div className="flex justify-between gap-3 py-1.5">
            <dt className="text-slate-500 dark:text-slate-400">{etiqueta}</dt>
            <dd className={`text-right font-medium text-slate-800 dark:text-slate-100 ${mono ? 'font-mono' : ''}`}>{valor}</dd>
        </div>
    );
}

// ─── Componente principal ──────────────────────────────────────────────

export default function ReservasProformaTable({ onFiltersChange }: ReservasProformaTableProps) {
    const PER_PAGE = 50;

    const [reservas, setReservas] = useState<ReservaProforma[]>([]);
    const [indicadores, setIndicadores] = useState<Indicadores | null>(null);
    const [cargando, setCargando] = useState(false);
    const [pagina, setPagina] = useState(1);
    const [totalPaginas, setTotalPaginas] = useState(1);
    const [total, setTotal] = useState(0);
    const [masFiltros, setMasFiltros] = useState(false);
    const [agrupar, setAgrupar] = useState(() => localStorage.getItem('reservas-agrupar') !== '0');
    const [cerrados, setCerrados] = useState<Set<string>>(new Set());

    // Búsquedas de texto: se aplican con Enter o con "Buscar"
    const [textos, setTextos] = useState({ proforma: '', cliente: '', producto: '' });
    const [estado, setEstado] = useState<Estado>('ACTIVA');
    const [vence, setVence] = useState<Vencimiento>('');
    const [reservaDesde, setReservaDesde] = useState(RANGO_INICIAL.desde);
    const [reservaHasta, setReservaHasta] = useState(HOY);
    // A qué fecha se aplica el rango: cuándo se creó la reserva o qué día pidió el cliente la entrega
    const [campoFecha, setCampoFecha] = useState<'creada' | 'entrega'>('creada');
    const [venceRango, setVenceRango] = useState({ desde: '', hasta: '' });
    const [ordenamiento, setOrdenamiento] = useState('fecha_expiracion-asc');
    const [aplicados, setAplicados] = useState(textos);

    const [detalle, setDetalle] = useState<ReservaProforma | null>(null);
    const [aLiberar, setALiberar] = useState<ReservaProforma | null>(null);
    const [liberando, setLiberando] = useState(false);

    const filtros: ReservaProformaFilters = {
        ordenamiento,
        ...(estado && { estado }),
        ...(vence && { vencimiento: vence }),
        ...(aplicados.proforma && { proforma_busqueda: aplicados.proforma }),
        ...(aplicados.cliente && { cliente_nombre: aplicados.cliente }),
        ...(aplicados.producto && { producto_busqueda: aplicados.producto }),
        ...(reservaDesde && (campoFecha === 'creada' ? { fecha_creacion_desde: reservaDesde } : { fecha_reserva_desde: reservaDesde })),
        ...(reservaHasta && (campoFecha === 'creada' ? { fecha_creacion_hasta: reservaHasta } : { fecha_reserva_hasta: reservaHasta })),
        ...(venceRango.desde && { fecha_vencimiento_desde: venceRango.desde }),
        ...(venceRango.hasta && { fecha_vencimiento_hasta: venceRango.hasta }),
    };
    const claveFiltros = JSON.stringify(filtros);

    const cargar = useCallback(async () => {
        setCargando(true);
        try {
            const r = await reservasProformaApi.obtenerLista({ ...JSON.parse(claveFiltros), per_page: PER_PAGE, page: pagina });
            setReservas(r.data);
            setTotalPaginas(r.pagination.last_page);
            setTotal(r.pagination.total);
            setIndicadores((r as unknown as { indicadores?: Indicadores }).indicadores ?? null);
        } catch {
            toast.error('No se pudieron cargar las reservas');
        } finally {
            setCargando(false);
        }
    }, [claveFiltros, pagina]);

    useEffect(() => {
        cargar();
    }, [cargar]);

    // Volver a la página 1 al cambiar filtros
    useEffect(() => {
        setPagina(1);
        onFiltersChange?.(JSON.parse(claveFiltros));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [claveFiltros]);

    const buscar = () => setAplicados(textos);

    const rangoActivo = RANGOS.find((r) => r.desde === reservaDesde && r.hasta === reservaHasta)?.id ?? null;
    const filtrosExtra = [venceRango.desde, venceRango.hasta].filter(Boolean).length;
    const hayFiltros = !!(
        aplicados.proforma ||
        aplicados.cliente ||
        aplicados.producto ||
        vence ||
        filtrosExtra ||
        estado !== 'ACTIVA' ||
        rangoActivo !== RANGO_INICIAL.id
    );

    const textosPendientes = textos.proforma !== aplicados.proforma || textos.cliente !== aplicados.cliente || textos.producto !== aplicados.producto;

    const fechaCortaChip = (f: string) => (f ? f.split('-').reverse().slice(0, 2).join('/') : '…');
    const chips: { clave: string; texto: string; quitar: () => void }[] = [
        ...(aplicados.proforma ? [{ clave: 'proforma', texto: `Proforma: ${aplicados.proforma}`, quitar: () => quitarTexto('proforma') }] : []),
        ...(aplicados.cliente ? [{ clave: 'cliente', texto: `Cliente: ${aplicados.cliente}`, quitar: () => quitarTexto('cliente') }] : []),
        ...(aplicados.producto ? [{ clave: 'producto', texto: `Producto: ${aplicados.producto}`, quitar: () => quitarTexto('producto') }] : []),
        ...(vence
            ? [
                  {
                      clave: 'vence',
                      texto: vence === 'expirada' ? 'Solo vencidas' : vence === 'pronto' ? 'Vencen en 24 h' : 'Vigentes',
                      quitar: () => setVence(''),
                  },
              ]
            : []),
        ...(venceRango.desde || venceRango.hasta
            ? [
                  {
                      clave: 'venceRango',
                      texto: `Vence ${fechaCortaChip(venceRango.desde)} – ${fechaCortaChip(venceRango.hasta)}`,
                      quitar: () => setVenceRango({ desde: '', hasta: '' }),
                  },
              ]
            : []),
    ];

    function quitarTexto(clave: 'proforma' | 'cliente' | 'producto') {
        setTextos((t) => ({ ...t, [clave]: '' }));
        setAplicados((a) => ({ ...a, [clave]: '' }));
    }

    const limpiar = () => {
        const vacio = { proforma: '', cliente: '', producto: '' };
        setTextos(vacio);
        setAplicados(vacio);
        setEstado('ACTIVA');
        setVence('');
        setReservaDesde(RANGO_INICIAL.desde);
        setReservaHasta(HOY);
        setCampoFecha('creada');
        setVenceRango({ desde: '', hasta: '' });
    };

    // Indicadores como accesos rápidos: muestran todas las activas en ese estado, de cualquier fecha
    const verActivas = (v: Vencimiento) => {
        setEstado('ACTIVA');
        setVence(v);
        setReservaDesde('');
        setReservaHasta('');
    };

    const confirmarLiberar = async () => {
        if (!aLiberar) return;
        setLiberando(true);
        try {
            const r = await reservasProformaApi.liberar(aLiberar.id);
            if (r.success) {
                toast.success(
                    `Reserva #${aLiberar.id} liberada: ${cantidad(aLiberar.cantidad_reservada)} u de ${aLiberar.producto_nombre} vuelven al stock`,
                );
                setALiberar(null);
                setDetalle(null);
                cargar();
            } else {
                toast.error((r as { message?: string }).message ?? 'No se pudo liberar la reserva');
            }
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'No se pudo liberar la reserva');
        } finally {
            setLiberando(false);
        }
    };

    useEffect(() => {
        localStorage.setItem('reservas-agrupar', agrupar ? '1' : '0');
    }, [agrupar]);

    const alternarGrupo = (clave: string) =>
        setCerrados((c) => {
            const n = new Set(c);
            if (n.has(clave)) n.delete(clave);
            else n.add(clave);
            return n;
        });

    // Agrupa por proforma respetando el orden en que llegan (o una fila por grupo si no se agrupa)
    const ORDEN_URG: Record<Urgencia, number> = { vencida: 0, pronto: 1, normal: 2, cerrada: 3 };
    const grupos: {
        clave: string;
        primera: ReservaProforma;
        filas: ReservaProforma[];
        unidades: number;
        valor: number;
        urgente: { texto: string; clase: string } | null;
    }[] = [];
    if (agrupar) {
        const indice = new Map<number, (typeof grupos)[number]>();
        for (const r of reservas) {
            let g = indice.get(r.proforma_id);
            if (!g) {
                g = { clave: `p${r.proforma_id}`, primera: r, filas: [], unidades: 0, valor: 0, urgente: null };
                indice.set(r.proforma_id, g);
                grupos.push(g);
            }
            g.filas.push(r);
            g.unidades += Number(r.cantidad_reservada) || 0;
            g.valor += Number(r.valor_reservado) || 0;
        }
        for (const g of grupos) {
            const peor = [...g.filas].sort((a, b) => ORDEN_URG[urgencia(a)] - ORDEN_URG[urgencia(b)])[0];
            const u = urgencia(peor);
            g.urgente = u === 'vencida' || u === 'pronto' ? vencimiento(peor) : null;
        }
    } else {
        grupos.push({ clave: 'todas', primera: reservas[0], filas: reservas, unidades: 0, valor: 0, urgente: null });
    }

    const alEnter = (e: React.KeyboardEvent) => e.key === 'Enter' && buscar();

    return (
        <div className="space-y-4">
            {/* Indicadores (globales, no dependen de los filtros) */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Kpi
                    titulo="Reservas activas"
                    valor={indicadores ? cantidad(indicadores.activas) : '—'}
                    detalle={indicadores ? `${indicadores.proformas} proformas` : undefined}
                    icono={Package}
                    tono="bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300"
                    activo={estado === 'ACTIVA' && vence === '' && !reservaDesde}
                    onClick={() => verActivas('')}
                />
                <Kpi
                    titulo="Vencidas sin liberar"
                    valor={indicadores ? cantidad(indicadores.vencidas) : '—'}
                    detalle={indicadores && indicadores.vencidas > 0 ? 'Retienen stock' : 'Todo al día'}
                    icono={AlertTriangle}
                    tono={
                        indicadores && indicadores.vencidas > 0
                            ? 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300'
                            : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300'
                    }
                    alerta={!!indicadores && indicadores.vencidas > 0}
                    activo={vence === 'expirada'}
                    onClick={() => verActivas('expirada')}
                />
                <Kpi
                    titulo="Vencen en 24 h"
                    valor={indicadores ? cantidad(indicadores.vencen_24h) : '—'}
                    detalle="Convertir o renovar"
                    icono={CalendarClock}
                    tono="bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300"
                    activo={vence === 'pronto'}
                    onClick={() => verActivas('pronto')}
                />
                <Kpi
                    titulo="Stock comprometido"
                    valor={indicadores ? cantidad(indicadores.unidades) : '—'}
                    detalle={indicadores ? `unidades en ${indicadores.productos} productos` : undefined}
                    icono={Boxes}
                    tono="bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"
                />
            </div>

            {/* Filtros + tabla */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <div className="space-y-2.5 border-b border-slate-100 p-3 dark:border-slate-800">
                    {/* Fila 1: estado · fecha de reserva · orden y más filtros */}
                    <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
                        <div className="inline-flex h-9 shrink-0 items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                            {ESTADOS.map((e) => (
                                <button
                                    key={e.id || 'todas'}
                                    type="button"
                                    onClick={() => {
                                        setEstado(e.id);
                                        if (e.id !== 'ACTIVA') setVence('');
                                    }}
                                    title={e.label}
                                    aria-label={e.label}
                                    aria-pressed={estado === e.id}
                                    className={`inline-flex h-full items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition ${
                                        estado === e.id
                                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                                            : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                                    }`}
                                >
                                    <e.icono className={`h-3.5 w-3.5 ${estado === e.id ? e.color : ''}`} aria-hidden />
                                    <span className={estado === e.id ? '' : 'hidden xl:inline'}>{e.label}</span>
                                </button>
                            ))}
                        </div>

                        {/* Rango de fechas (creación o entrega): atajos + desde/hasta en una sola pieza */}
                        <div className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white pr-1 pl-2 dark:border-slate-700 dark:bg-slate-900">
                            <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                            <select
                                value={campoFecha}
                                onChange={(e) => setCampoFecha(e.target.value as 'creada' | 'entrega')}
                                className="h-7 cursor-pointer rounded bg-transparent pr-1 text-xs font-medium text-slate-700 focus:outline-none dark:text-slate-200 dark:[color-scheme:dark]"
                                title="Creadas: el día que se registró la reserva · Entrega: el día que el cliente pidió recibir el pedido"
                                aria-label="Filtrar por fecha de"
                            >
                                <option value="creada">Creadas</option>
                                <option value="entrega">Entrega</option>
                            </select>
                            <div className="ml-1 inline-flex rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
                                {RANGOS.map((r) => (
                                    <button
                                        key={r.id}
                                        type="button"
                                        onClick={() => {
                                            setReservaDesde(r.desde);
                                            setReservaHasta(r.hasta);
                                        }}
                                        className={`rounded px-2 py-0.5 text-xs font-medium transition ${
                                            rangoActivo === r.id
                                                ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-950 dark:text-blue-300'
                                                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                                        }`}
                                    >
                                        {r.label}
                                    </button>
                                ))}
                            </div>
                            <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />
                            <input
                                type="date"
                                value={reservaDesde}
                                max={reservaHasta || undefined}
                                onChange={(e) => setReservaDesde(e.target.value)}
                                className={FECHA}
                                aria-label="Desde"
                            />
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                            <input
                                type="date"
                                value={reservaHasta}
                                min={reservaDesde || undefined}
                                onChange={(e) => setReservaHasta(e.target.value)}
                                className={FECHA}
                                aria-label="Hasta"
                            />
                        </div>

                        <div className="ml-auto flex items-center gap-1.5">
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="outline"
                                        size="icon"
                                        className="h-9 w-9"
                                        title={`Ordenar: ${ORDENES.find((o) => o.id === ordenamiento)?.label ?? ''}`}
                                        aria-label="Ordenar"
                                    >
                                        <ArrowUpDown className="h-4 w-4" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-48">
                                    {ORDENES.map((o) => (
                                        <DropdownMenuItem key={o.id} onClick={() => setOrdenamiento(o.id)} className="justify-between gap-2">
                                            {o.label}
                                            {ordenamiento === o.id && <Check className="h-4 w-4 text-blue-600" />}
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                            <Button
                                variant="outline"
                                size="icon"
                                className={`relative h-9 w-9 ${masFiltros || filtrosExtra ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-300' : ''}`}
                                onClick={() => setMasFiltros((v) => !v)}
                                aria-expanded={masFiltros}
                                title="Más filtros (creación y vencimiento)"
                                aria-label="Más filtros"
                            >
                                <SlidersHorizontal className="h-4 w-4" />
                                {filtrosExtra > 0 && (
                                    <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] text-white">
                                        {filtrosExtra}
                                    </span>
                                )}
                            </Button>
                        </div>
                    </div>

                    {/* Fila 2: búsqueda en una sola barra */}
                    <div className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500/20 sm:h-10 sm:flex-row dark:border-slate-700 dark:bg-slate-900">
                        {(
                            [
                                ['proforma', FileText, 'Proforma (ID o número)'],
                                ['cliente', User, 'Cliente'],
                                ['producto', Package, 'Producto (ID, SKU o nombre)'],
                            ] as const
                        ).map(([clave, Icono, ph], i) => (
                            <div
                                key={clave}
                                className={`relative flex flex-1 items-center ${i > 0 ? 'border-t border-slate-200 sm:border-t-0 sm:border-l dark:border-slate-700' : ''}`}
                            >
                                <Icono className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" aria-hidden />
                                <input
                                    value={textos[clave]}
                                    onChange={(e) => setTextos((t) => ({ ...t, [clave]: e.target.value }))}
                                    onKeyDown={alEnter}
                                    placeholder={ph}
                                    aria-label={ph}
                                    className="h-10 w-full bg-transparent pr-8 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
                                />
                                {textos[clave] && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setTextos((t) => ({ ...t, [clave]: '' }));
                                            setAplicados((a) => ({ ...a, [clave]: '' }));
                                        }}
                                        className="absolute right-2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                        aria-label={`Limpiar ${ph}`}
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                        ))}
                        <button
                            type="button"
                            onClick={buscar}
                            className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 px-5 text-sm font-medium text-white transition ${
                                textosPendientes ? 'bg-blue-600 hover:bg-blue-700' : 'bg-blue-500/90 hover:bg-blue-600'
                            }`}
                        >
                            <Search className="h-4 w-4" /> Buscar
                            {textosPendientes && <span className="h-1.5 w-1.5 rounded-full bg-white" title="Hay cambios sin buscar" />}
                        </button>
                    </div>

                    {masFiltros && (
                        <div className="flex flex-wrap gap-x-6 gap-y-3 rounded-lg bg-slate-50 p-3 dark:bg-slate-800/40">
                            {([['Vence entre', venceRango, setVenceRango]] as const).map(([titulo, valor, set]) => (
                                <div key={titulo} className="flex flex-wrap items-center gap-2">
                                    <span className="w-24 text-xs font-medium text-slate-600 dark:text-slate-300">{titulo}</span>
                                    <div className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-1 dark:border-slate-700 dark:bg-slate-900">
                                        <input
                                            type="date"
                                            value={valor.desde}
                                            max={valor.hasta || undefined}
                                            onChange={(e) => set({ ...valor, desde: e.target.value })}
                                            className={FECHA}
                                            aria-label={`${titulo}: desde`}
                                        />
                                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                                        <input
                                            type="date"
                                            value={valor.hasta}
                                            min={valor.desde || undefined}
                                            onChange={(e) => set({ ...valor, hasta: e.target.value })}
                                            className={FECHA}
                                            aria-label={`${titulo}: hasta`}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Filtros aplicados: cada uno se quita por separado */}
                    {hayFiltros && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {chips.length > 0 && <span className="text-xs text-slate-500">Filtrando por:</span>}
                            {chips.map((c) => (
                                <span
                                    key={c.clave}
                                    className="inline-flex items-center gap-1 rounded-full bg-blue-50 py-0.5 pr-1 pl-2.5 text-xs font-medium text-blue-700 dark:bg-blue-500/10 dark:text-blue-300"
                                >
                                    {c.texto}
                                    <button
                                        type="button"
                                        onClick={c.quitar}
                                        className="rounded-full p-0.5 hover:bg-blue-100 dark:hover:bg-blue-500/20"
                                        aria-label={`Quitar ${c.texto}`}
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                </span>
                            ))}
                            <button
                                type="button"
                                onClick={limpiar}
                                className="ml-1 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-blue-600 hover:underline dark:hover:text-blue-400"
                            >
                                <RotateCcw className="h-3 w-3" /> Restablecer
                            </button>
                        </div>
                    )}
                </div>

                {/* Tabla */}
                <div className="max-h-[70vh] overflow-auto">
                    {reservas.length === 0 ? (
                        <div className="flex flex-col items-center gap-2 py-14 text-sm text-slate-500">
                            {cargando ? (
                                <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-blue-500" />
                            ) : (
                                <Package className="h-7 w-7 text-slate-300 dark:text-slate-600" />
                            )}
                            {cargando ? 'Cargando reservas…' : 'No hay reservas con estos filtros'}
                            {!cargando && rangoActivo !== 'todo' && (
                                <button
                                    type="button"
                                    onClick={() => verActivas('')}
                                    className="text-xs text-blue-600 hover:underline dark:text-blue-400"
                                >
                                    Ver todas las activas
                                </button>
                            )}
                        </div>
                    ) : (
                        <table className={`w-full min-w-[960px] text-sm transition-opacity ${cargando ? 'opacity-60' : ''}`}>
                            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                                <tr className="text-left text-[11px] tracking-wide text-slate-500 uppercase">
                                    <th className="py-2 pr-3 pl-4 font-medium">{agrupar ? 'Producto' : 'Proforma / cliente'}</th>
                                    {!agrupar && <th className="px-3 py-2 font-medium">Producto</th>}
                                    <th className="px-3 py-2 font-medium">Almacén / lote</th>
                                    <th className="px-3 py-2 text-right font-medium">Reservado</th>
                                    <th className="px-3 py-2 font-medium">Stock del lote</th>
                                    <th className="px-3 py-2 font-medium">Creada</th>
                                    <th className="px-3 py-2 font-medium" title="Día que el cliente pidió recibir el pedido">
                                        Entrega
                                    </th>
                                    <th className="px-3 py-2 font-medium">Vencimiento</th>
                                    <th className="px-3 py-2 font-medium">Estado</th>
                                    <th className="w-24 px-3 py-2" />
                                </tr>
                            </thead>
                            {grupos.map((g) => (
                                <tbody key={g.clave} className="border-b border-slate-100 dark:border-slate-800">
                                    {agrupar && (
                                        <tr className="bg-slate-50/70 dark:bg-slate-800/30">
                                            <td colSpan={8} className="py-2 pr-3 pl-4">
                                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => alternarGrupo(g.clave)}
                                                        className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700"
                                                        aria-label={cerrados.has(g.clave) ? 'Mostrar productos' : 'Ocultar productos'}
                                                        aria-expanded={!cerrados.has(g.clave)}
                                                    >
                                                        <ChevronRight
                                                            className={`h-4 w-4 transition-transform ${cerrados.has(g.clave) ? '' : 'rotate-90'}`}
                                                        />
                                                    </button>
                                                    <Link
                                                        href={`/proformas/${g.primera.proforma_id}`}
                                                        className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:underline dark:text-blue-400"
                                                    >
                                                        <FileText className="h-4 w-4" />
                                                        {g.primera.proforma_numero || `#${g.primera.proforma_id}`}
                                                    </Link>
                                                    <span className="inline-flex min-w-0 items-center gap-1 text-slate-700 dark:text-slate-200">
                                                        <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                                        <span className="max-w-[260px] truncate font-medium">{g.primera.cliente_nombre ?? '—'}</span>
                                                    </span>
                                                    <span className="text-xs text-slate-500">
                                                        {g.filas.length} {g.filas.length === 1 ? 'producto' : 'productos'} ·{' '}
                                                        <b className="font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                                                            {cantidad(g.unidades)}
                                                        </b>{' '}
                                                        u.
                                                    </span>
                                                    {g.valor > 0 && (
                                                        <span
                                                            className="rounded-md bg-violet-50 px-1.5 py-0.5 text-xs font-medium text-violet-700 tabular-nums dark:bg-violet-500/10 dark:text-violet-300"
                                                            title="Valor reservado según los precios de la proforma"
                                                        >
                                                            {bs(g.valor)}
                                                            {Number(g.primera.proforma_total) > 0 && (
                                                                <span className="font-normal text-violet-500">
                                                                    {' '}
                                                                    de {bs(Number(g.primera.proforma_total))}
                                                                </span>
                                                            )}
                                                        </span>
                                                    )}
                                                    {g.urgente && (
                                                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${g.urgente.clase}`}>
                                                            {g.urgente.texto}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-3 py-2 text-right">
                                                <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs">
                                                    <Link href={`/proformas/${g.primera.proforma_id}`}>Abrir</Link>
                                                </Button>
                                            </td>
                                        </tr>
                                    )}
                                    {!cerrados.has(g.clave) &&
                                        g.filas.map((r) => {
                                            const v = vencimiento(r);
                                            const urg = urgencia(r);
                                            const sinStock = r.estado === 'ACTIVA' && Number(r.stock_disponible) <= 0;
                                            const pct =
                                                Number(r.stock_total) > 0
                                                    ? Math.min(100, (Number(r.stock_reservado) / Number(r.stock_total)) * 100)
                                                    : 0;
                                            return (
                                                <tr
                                                    key={r.id}
                                                    onClick={() => setDetalle(r)}
                                                    className={`group cursor-pointer border-l-[3px] transition hover:bg-blue-50/40 dark:hover:bg-slate-800/40 ${URGENCIA_BORDE[urg]}`}
                                                >
                                                    {!agrupar && (
                                                        <td className="py-2 pr-3 pl-4">
                                                            <Link
                                                                href={`/proformas/${r.proforma_id}`}
                                                                onClick={(e) => e.stopPropagation()}
                                                                className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                                                            >
                                                                {r.proforma_numero || `#${r.proforma_id}`}
                                                            </Link>
                                                            <p className="max-w-[220px] truncate text-xs text-slate-700 dark:text-slate-300">
                                                                {r.cliente_nombre ?? '—'}
                                                            </p>
                                                        </td>
                                                    )}
                                                    <td className={agrupar ? 'py-2 pr-3 pl-11' : 'px-3 py-2'}>
                                                        <Link
                                                            href={`/productos/${r.producto_id}`}
                                                            onClick={(e) => e.stopPropagation()}
                                                            className="block max-w-[260px] truncate font-medium text-slate-800 hover:text-blue-600 hover:underline dark:text-slate-100"
                                                            title={r.producto_nombre}
                                                        >
                                                            {r.producto_nombre}
                                                        </Link>
                                                        <span className="font-mono text-[11px] text-slate-400">
                                                            {[r.producto_sku || r.producto_codigo, `res. #${r.id}`].filter(Boolean).join(' · ')}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-2 text-xs">
                                                        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                                                            <Warehouse className="h-3.5 w-3.5 text-slate-400" />
                                                            {r.almacen_nombre ?? '—'}
                                                        </span>
                                                        {r.lote && (
                                                            <p className="font-mono text-[11px] text-slate-400">
                                                                Lote {r.lote}
                                                                {r.fecha_vencimiento_lote && ` · vto ${fecha(r.fecha_vencimiento_lote)}`}
                                                            </p>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2 text-right">
                                                        <span className="text-base font-semibold text-slate-900 tabular-nums dark:text-white">
                                                            {cantidad(r.cantidad_reservada)}
                                                        </span>
                                                        <span className="ml-0.5 text-[11px] text-slate-400">u.</span>
                                                        {r.valor_reservado != null && (
                                                            <p
                                                                className="text-[11px] text-slate-500 tabular-nums"
                                                                title={`${bs(r.precio_venta ?? 0)} c/u en la proforma`}
                                                            >
                                                                {bs(r.valor_reservado)}
                                                            </p>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <div className="w-32">
                                                            <div className="flex justify-between text-[11px] tabular-nums">
                                                                <span
                                                                    className={
                                                                        sinStock
                                                                            ? 'font-semibold text-red-600 dark:text-red-400'
                                                                            : 'text-emerald-600 dark:text-emerald-400'
                                                                    }
                                                                >
                                                                    {sinStock ? 'Sin libre' : `${cantidad(Number(r.stock_disponible))} libres`}
                                                                </span>
                                                                <span className="text-slate-400">de {cantidad(Number(r.stock_total))}</span>
                                                            </div>
                                                            <div
                                                                className="mt-1 h-1.5 overflow-hidden rounded-full bg-emerald-100 dark:bg-emerald-500/15"
                                                                title={`${cantidad(Number(r.stock_reservado))} reservadas en total`}
                                                            >
                                                                <div
                                                                    className={`h-full rounded-full ${sinStock ? 'bg-red-500' : 'bg-blue-500'}`}
                                                                    style={{ width: `${pct}%` }}
                                                                />
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2 text-xs whitespace-nowrap text-slate-600 dark:text-slate-300">
                                                        {diaRelativo(r.created_at)}
                                                        <span className="ml-1 text-[11px] text-slate-400 tabular-nums">{hora(r.created_at)}</span>
                                                    </td>
                                                    <td className="px-3 py-2 text-xs whitespace-nowrap">
                                                        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200">
                                                            <CalendarClock className="h-3.5 w-3.5 text-slate-400" />
                                                            {diaRelativo(r.fecha_reserva)}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-2 text-xs whitespace-nowrap" title={fechaHora(r.fecha_expiracion)}>
                                                        {r.estado === 'ACTIVA' ? (
                                                            <span className={`rounded-full px-2 py-0.5 font-medium ${v.clase}`}>{v.texto}</span>
                                                        ) : (
                                                            <span className="text-slate-400">{fecha(r.fecha_expiracion)}</span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <span
                                                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${chipEstado(r.estado)}`}
                                                        >
                                                            {(() => {
                                                                const Ic = ESTADOS.find((x) => x.id === r.estado)?.icono;
                                                                return Ic ? <Ic className="h-3 w-3" /> : null;
                                                            })()}
                                                            {r.estado.charAt(0) + r.estado.slice(1).toLowerCase()}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                                                        <div className="flex items-center justify-end gap-0.5">
                                                            <Button
                                                                size="sm"
                                                                variant="ghost"
                                                                className="h-8 w-8 p-0 text-slate-500 hover:text-blue-600"
                                                                onClick={() => setDetalle(r)}
                                                                title="Ver detalle"
                                                                aria-label="Ver detalle"
                                                            >
                                                                <Eye className="h-4 w-4" />
                                                            </Button>
                                                            {r.estado === 'ACTIVA' && (
                                                                <Button
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    className="h-8 w-8 p-0 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                                                                    onClick={() => setALiberar(r)}
                                                                    title="Liberar reserva"
                                                                    aria-label="Liberar reserva"
                                                                >
                                                                    <Unlock className="h-4 w-4" />
                                                                </Button>
                                                            )}
                                                            <DropdownMenu>
                                                                <DropdownMenuTrigger asChild>
                                                                    <Button
                                                                        size="sm"
                                                                        variant="ghost"
                                                                        className="h-8 w-8 p-0"
                                                                        aria-label="Más acciones"
                                                                    >
                                                                        <MoreVertical className="h-4 w-4" />
                                                                    </Button>
                                                                </DropdownMenuTrigger>
                                                                <DropdownMenuContent align="end" className="w-56">
                                                                    <DropdownMenuItem asChild className="gap-2">
                                                                        <Link href={`/proformas/${r.proforma_id}`}>
                                                                            <FileText className="h-4 w-4" /> Abrir proforma
                                                                        </Link>
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem asChild className="gap-2">
                                                                        <Link href={`/productos/${r.producto_id}`}>
                                                                            <Package className="h-4 w-4" /> Ficha del producto
                                                                        </Link>
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem asChild className="gap-2">
                                                                        <Link href={`/reservas/producto/${r.producto_id}`}>
                                                                            <Boxes className="h-4 w-4" /> Reservas de este producto
                                                                        </Link>
                                                                    </DropdownMenuItem>
                                                                </DropdownMenuContent>
                                                            </DropdownMenu>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                </tbody>
                            ))}
                        </table>
                    )}
                </div>

                {/* Paginación */}
                {total > 0 && (
                    <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5 dark:border-slate-800">
                        <div className="flex items-center gap-3">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 select-none dark:text-slate-300">
                                <input
                                    type="checkbox"
                                    checked={agrupar}
                                    onChange={(e) => setAgrupar(e.target.checked)}
                                    className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-600"
                                />
                                Agrupar por proforma
                            </label>
                            <span className="text-xs text-slate-500">
                                {(pagina - 1) * PER_PAGE + 1}–{Math.min(pagina * PER_PAGE, total)} de {cantidad(total)} reservas
                            </span>
                        </div>
                        {totalPaginas > 1 && (
                            <div className="flex items-center gap-1">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 w-7 p-0"
                                    disabled={pagina <= 1}
                                    onClick={() => setPagina(pagina - 1)}
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </Button>
                                <span className="px-2 text-xs text-slate-500">
                                    {pagina} / {totalPaginas}
                                </span>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 w-7 p-0"
                                    disabled={pagina >= totalPaginas}
                                    onClick={() => setPagina(pagina + 1)}
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </Button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Detalle: dos columnas, recuadro de color a la derecha */}
            <Dialog open={!!detalle} onOpenChange={(o) => !o && setDetalle(null)}>
                <DialogContent className="sm:max-w-2xl">
                    {detalle && (
                        <>
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2">
                                    Reserva #{detalle.id}
                                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${chipEstado(detalle.estado)}`}>
                                        {detalle.estado.charAt(0) + detalle.estado.slice(1).toLowerCase()}
                                    </span>
                                </DialogTitle>
                                <DialogDescription>
                                    Proforma {detalle.proforma_numero ?? `#${detalle.proforma_id}`} · {detalle.cliente_nombre ?? 'Sin cliente'}
                                </DialogDescription>
                            </DialogHeader>
                            <div className="grid gap-4 sm:grid-cols-5">
                                <dl className="divide-y divide-slate-100 text-sm sm:col-span-3 dark:divide-slate-800">
                                    <Dato etiqueta="Producto" valor={detalle.producto_nombre} />
                                    {detalle.producto_sku && <Dato etiqueta="SKU" valor={detalle.producto_sku} mono />}
                                    <Dato
                                        etiqueta="Almacén"
                                        valor={
                                            <span className="inline-flex items-center gap-1">
                                                <Warehouse className="h-3.5 w-3.5 text-slate-400" /> {detalle.almacen_nombre ?? '—'}
                                            </span>
                                        }
                                    />
                                    <Dato etiqueta="Lote" valor={detalle.lote || '—'} mono />
                                    {detalle.fecha_vencimiento_lote && (
                                        <Dato etiqueta="Vence el lote" valor={fecha(detalle.fecha_vencimiento_lote)} />
                                    )}
                                    <Dato etiqueta="Creada" valor={fechaHora(detalle.created_at)} />
                                    <Dato etiqueta="Entrega solicitada" valor={fecha(detalle.fecha_reserva)} />
                                    <Dato etiqueta="Vence la reserva" valor={fechaHora(detalle.fecha_expiracion)} />
                                </dl>
                                <div className="space-y-3 rounded-xl bg-gradient-to-br from-blue-50 to-violet-50 p-4 sm:col-span-2 dark:from-blue-500/10 dark:to-violet-500/10">
                                    <div>
                                        <p className="text-[11px] font-semibold tracking-wide text-blue-700 uppercase dark:text-blue-300">
                                            Reservado
                                        </p>
                                        <p className="text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
                                            {cantidad(detalle.cantidad_reservada)}
                                        </p>
                                        {detalle.valor_reservado != null && detalle.valor_reservado > 0 && (
                                            <p className="text-xs text-slate-500">
                                                {bs(detalle.valor_reservado)} · {bs(detalle.precio_venta ?? 0)} c/u
                                            </p>
                                        )}
                                    </div>
                                    <div className="space-y-1 border-t border-blue-200/60 pt-3 text-xs dark:border-blue-500/20">
                                        <p className="flex justify-between">
                                            <span className="text-slate-500">Stock del lote</span>
                                            <b className="tabular-nums">{cantidad(detalle.stock_total ?? 0)}</b>
                                        </p>
                                        <p className="flex justify-between">
                                            <span className="text-slate-500">Reservado en total</span>
                                            <b className="text-amber-600 tabular-nums">{cantidad(detalle.stock_reservado ?? 0)}</b>
                                        </p>
                                        <p className="flex justify-between">
                                            <span className="text-slate-500">Disponible</span>
                                            <b className="text-emerald-600 tabular-nums">{cantidad(detalle.stock_disponible ?? 0)}</b>
                                        </p>
                                    </div>
                                    {detalle.estado === 'ACTIVA' && (
                                        <p className={`rounded-md px-2 py-1 text-center text-xs font-medium ${vencimiento(detalle).clase}`}>
                                            <Clock className="mr-1 inline h-3 w-3" />
                                            {vencimiento(detalle).texto}
                                        </p>
                                    )}
                                </div>
                            </div>
                            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                                <Button variant="outline" asChild>
                                    <Link href={`/proformas/${detalle.proforma_id}`}>
                                        <FileText className="mr-1 h-4 w-4" /> Abrir proforma
                                    </Link>
                                </Button>
                                {detalle.estado === 'ACTIVA' && (
                                    <Button variant="destructive" onClick={() => setALiberar(detalle)}>
                                        <Unlock className="mr-1 h-4 w-4" /> Liberar reserva
                                    </Button>
                                )}
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* Confirmación de liberar */}
            <Dialog open={!!aLiberar} onOpenChange={(o) => !o && !liberando && setALiberar(null)}>
                <DialogContent className="sm:max-w-md">
                    {aLiberar && (
                        <>
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2 text-red-600 dark:text-red-400">
                                    <Unlock className="h-5 w-5" /> Liberar reserva #{aLiberar.id}
                                </DialogTitle>
                                <DialogDescription>El stock vuelve a quedar disponible para otras ventas.</DialogDescription>
                            </DialogHeader>
                            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm dark:border-red-500/30 dark:bg-red-500/10">
                                <p>
                                    <b className="tabular-nums">{cantidad(aLiberar.cantidad_reservada)}</b> u de <b>{aLiberar.producto_nombre}</b>
                                </p>
                                <p className="text-xs text-slate-600 dark:text-slate-300">
                                    Proforma #{aLiberar.proforma_id} · {aLiberar.cliente_nombre ?? 'Sin cliente'}
                                </p>
                                <p className="mt-2 text-xs text-red-700 dark:text-red-300">
                                    Si la proforma se convierte en venta después, puede quedar sin stock reservado.
                                </p>
                            </div>
                            <div className="flex justify-end gap-2">
                                <Button variant="outline" onClick={() => setALiberar(null)} disabled={liberando}>
                                    Cancelar
                                </Button>
                                <Button variant="destructive" onClick={confirmarLiberar} disabled={liberando}>
                                    {liberando ? 'Liberando…' : 'Sí, liberar'}
                                </Button>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
