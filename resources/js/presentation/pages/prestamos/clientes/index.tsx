import type { PrestamoCliente } from '@/domain/entities/prestamos';
import prestamoClienteService from '@/infrastructure/services/prestamo-cliente.service';
import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import CalendarioVencimientos from '@/presentation/components/prestamos/CalendarioVencimientos';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import ToastContainer from '@/presentation/components/ui/toast-container';
import { Head, Link } from '@inertiajs/react';
import {
    AlertTriangle,
    CalendarDays,
    ChevronDown,
    ChevronRight,
    Eye,
    Loader2,
    Package,
    Plus,
    Printer,
    RotateCcw,
    Search,
    SlidersHorizontal,
    Table2,
    X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

/* ── Estilos compartidos ─────────────────────────────────────────────── */
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const LABEL = 'mb-1 block text-[13px] font-medium text-slate-600 dark:text-slate-300';
const INPUT =
    'h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm! text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:[color-scheme:dark] dark:focus:border-blue-400';
const BTN_SEC =
    'inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-[13px] font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const BTN_PRI =
    'inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-[13px] font-medium text-white transition hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600';
const TH = 'px-3 py-2 text-left text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TD = 'px-3 py-2.5 align-middle';
const ICON_BTN = 'inline-flex h-7 w-7 items-center justify-center rounded-md transition';

const PILL: Record<string, string> = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    amber: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    sky: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30',
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
    slate: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40',
};

const ESTADOS: Record<string, { tono: string; label: string }> = {
    ACTIVO: { tono: 'sky', label: 'Activo' },
    PARCIALMENTE_DEVUELTO: { tono: 'amber', label: 'Parcial' },
    COMPLETAMENTE_DEVUELTO: { tono: 'emerald', label: 'Devuelto' },
    CANCELADO: { tono: 'slate', label: 'Cancelado' },
};

/** Color del filtro de estado activo: el mismo tono que su etiqueta */
const CHIP_ACTIVO: Record<string, string> = {
    '': 'bg-blue-600 text-white shadow-sm dark:bg-blue-500',
    ACTIVO: 'bg-sky-600 text-white shadow-sm dark:bg-sky-500',
    PARCIALMENTE_DEVUELTO: 'bg-amber-500 text-white shadow-sm dark:bg-amber-500',
    COMPLETAMENTE_DEVUELTO: 'bg-emerald-600 text-white shadow-sm dark:bg-emerald-500',
    CANCELADO: 'bg-slate-600 text-white shadow-sm dark:bg-slate-500',
};

const FILTROS_ESTADO: Array<[string, string]> = [
    ['', 'Todos'],
    ['ACTIVO', 'Activos'],
    ['PARCIALMENTE_DEVUELTO', 'Parciales'],
    ['COMPLETAMENTE_DEVUELTO', 'Devueltos'],
    ['CANCELADO', 'Cancelados'],
];

function Pill({ tono, children }: { tono: string; children: ReactNode }) {
    return (
        <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap ring-1 ring-inset ${PILL[tono] ?? PILL.slate}`}
        >
            {children}
        </span>
    );
}

function Estado({ estado }: { estado: string }) {
    const e = ESTADOS[estado] ?? { tono: 'slate', label: estado ? estado.replace(/_/g, ' ').toLowerCase() : '—' };
    return <Pill tono={e.tono}>{e.label}</Pill>;
}

/* ── Fechas: los campos de solo fecha se leen en hora local ──────────── */
const ymdDe = (valor?: string | null) => (valor ? valor.slice(0, 10) : '');

function fechaLocal(valor?: string | null): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor || '');
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

function fmtFecha(valor?: string | null): string {
    const d = fechaLocal(valor);
    return d ? d.toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
}

function diasHasta(valor?: string | null): number | null {
    const d = fechaLocal(valor);
    if (!d) return null;
    const h = new Date();
    return Math.round((d.getTime() - new Date(h.getFullYear(), h.getMonth(), h.getDate()).getTime()) / 86_400_000);
}

const bs = (n: number) => `Bs ${n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const abierto = (estado: string) => estado === 'ACTIVO' || estado === 'PARCIALMENTE_DEVUELTO';

/* ── Cálculo de devoluciones: devuelto = buen estado (cantidad_devuelta) + dañadas, igual que el backend ── */
interface LineaResumen {
    id: number;
    nombre: string;
    tipo: string;
    prestado: number;
    devuelto: number;
    pendiente: number;
    estado: string;
}

interface ResumenPrestamo {
    lineas: LineaResumen[];
    canastillas: { prestado: number; pendiente: number };
    embases: { prestado: number; pendiente: number };
    prestado: number;
    pendiente: number;
    dias: number | null;
    vencido: boolean;
}

function resumirPrestamo(p: PrestamoCliente): ResumenPrestamo {
    const devueltoPorDetalle = new Map<number, number>();
    ((p.devoluciones ?? []) as any[])
        .filter((dev) => String(dev?.estado || '').toUpperCase() !== 'ANULADA')
        .forEach((dev) =>
            (dev.detalles ?? []).forEach((d: any) => {
                const id = Number(d.prestamo_cliente_detalle_id ?? d.detalle_prestamo_cliente?.id ?? d.detallePrestamoCliente?.id);
                if (id)
                    devueltoPorDetalle.set(
                        id,
                        (devueltoPorDetalle.get(id) ?? 0) + Number(d.cantidad_devuelta || 0) + Number(d.cantidad_dañada_total || 0),
                    );
            }),
        );

    const cancelado = p.estado === 'CANCELADO';
    const r: ResumenPrestamo = {
        lineas: [],
        canastillas: { prestado: 0, pendiente: 0 },
        embases: { prestado: 0, pendiente: 0 },
        prestado: 0,
        pendiente: 0,
        dias: null,
        vencido: false,
    };

    ((p.detalles ?? []) as any[]).forEach((d) => {
        const prestado = Number(d.cantidad_prestada || 0);
        const devuelto = devueltoPorDetalle.get(Number(d.id)) ?? 0;
        const pendiente = cancelado ? 0 : Math.max(0, prestado - devuelto);
        const tipo = String(d.prestable?.tipo || '');
        r.lineas.push({ id: Number(d.id), nombre: d.prestable?.nombre || 'N/D', tipo, prestado, devuelto, pendiente, estado: d.estado });
        r.prestado += prestado;
        r.pendiente += pendiente;
        if (tipo === 'CANASTILLA') {
            r.canastillas.prestado += prestado;
            r.canastillas.pendiente += pendiente;
        } else if (tipo === 'EMBASES') {
            r.embases.prestado += prestado;
            r.embases.pendiente += pendiente;
        }
    });

    r.dias = diasHasta(p.fecha_esperada_devolucion);
    r.vencido = abierto(p.estado) && r.dias != null && r.dias < 0;
    return r;
}

/** Celda "pendiente / prestado" para canastillas o embases */
function Cantidades({ prestado, pendiente, cerrado }: { prestado: number; pendiente: number; cerrado: boolean }) {
    if (prestado === 0) return <span className="text-slate-300 dark:text-slate-600">—</span>;
    return (
        <span className="tabular-nums">
            <span className={`font-medium ${pendiente > 0 && !cerrado ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>{pendiente}</span>
            <span className="text-slate-400"> / {prestado}</span>
        </span>
    );
}

export default function PrestamosClientesIndex() {
    const [prestamos, setPrestamos] = useState<PrestamoCliente[]>([]);
    // Lista sin filtros del servidor: los indicadores siempre reflejan la cartera completa
    const [base, setBase] = useState<PrestamoCliente[]>([]);
    const [loading, setLoading] = useState(true);
    const [vista, setVista] = useState<'calendario' | 'tabla'>('calendario');
    const [expandidos, setExpandidos] = useState<Set<number>>(new Set());

    // Impresión y anulación
    const [prestamoImprimir, setPrestamoImprimir] = useState<PrestamoCliente | null>(null);
    const [prestamoAnular, setPrestamoAnular] = useState<PrestamoCliente | null>(null);
    const [razonAnulacion, setRazonAnulacion] = useState('');
    const [anulando, setAnulando] = useState(false);

    // Filtros (estado, prestable, venta y fecha de préstamo van al backend; el resto se filtra aquí)
    const [filtroEstado, setFiltroEstado] = useState('');
    const [filtroPrestableId, setFiltroPrestableId] = useState('');
    const [filtroVentaId, setFiltroVentaId] = useState('');
    const [filtroFechaDesde, setFiltroFechaDesde] = useState('');
    const [filtroFechaHasta, setFiltroFechaHasta] = useState('');
    const [busqueda, setBusqueda] = useState('');
    const [filtroVencimientoDesde, setFiltroVencimientoDesde] = useState('');
    const [filtroVencimientoHasta, setFiltroVencimientoHasta] = useState('');
    const [soloVencidos, setSoloVencidos] = useState(false);
    const [mostrarFiltros, setMostrarFiltros] = useState(false);
    const [ventaDebounced, setVentaDebounced] = useState('');

    // Prestables vistos en cualquier carga, para que el select no pierda opciones al filtrar
    const [prestablesConocidos, setPrestablesConocidos] = useState<Array<{ id: number; nombre: string }>>([]);

    const [toasts, setToasts] = useState<Array<{ id: string; message: string; type: 'success' | 'error' | 'warning' | 'info' }>>([]);
    const removeToast = (id: string) => setToasts((prev) => prev.filter((t) => t.id !== id));
    const addToast = (message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info', duration = 4000) => {
        const id = `${Date.now()}-${Math.random()}`;
        setToasts((prev) => [...prev, { id, message, type }]);
        setTimeout(() => removeToast(id), duration);
    };

    // El ID de venta se escribe a mano: esperar a que termine de teclear
    useEffect(() => {
        const t = setTimeout(() => setVentaDebounced(filtroVentaId.trim()), 400);
        return () => clearTimeout(t);
    }, [filtroVentaId]);

    const cargarBase = async () => {
        try {
            const response = await prestamoClienteService.getAll({ per_page: 100 });
            setBase((response as any).data || []);
        } catch {
            /* los indicadores conservan el último valor */
        }
    };

    const seq = useRef(0);
    const fetchPrestamos = async () => {
        const mio = ++seq.current;
        setLoading(true);
        try {
            const params: Record<string, string | number> = { per_page: 100 };
            if (filtroEstado) params.estado = filtroEstado;
            if (filtroPrestableId) params.prestable_id = filtroPrestableId;
            if (ventaDebounced) params.venta_id = ventaDebounced;
            if (filtroFechaDesde) params.fecha_desde = filtroFechaDesde;
            if (filtroFechaHasta) params.fecha_hasta = filtroFechaHasta;
            const response = await prestamoClienteService.getAll(params);
            if (mio !== seq.current) return;
            const data: PrestamoCliente[] = (response as any).data || [];
            setPrestamos(data);
            if (Object.keys(params).length === 1) setBase(data);
            setPrestablesConocidos((prev) => {
                const mapa = new Map(prev.map((x) => [x.id, x.nombre]));
                data.forEach((p) =>
                    ((p.detalles ?? []) as any[]).forEach((d) => d.prestable?.id && mapa.set(Number(d.prestable.id), d.prestable.nombre)),
                );
                return [...mapa.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre));
            });
        } catch (error) {
            if (mio !== seq.current) return;
            console.error('Error cargando préstamos:', error);
            addToast('Error cargando préstamos', 'error');
        } finally {
            if (mio === seq.current) setLoading(false);
        }
    };

    useEffect(() => {
        fetchPrestamos();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filtroEstado, filtroPrestableId, ventaDebounced, filtroFechaDesde, filtroFechaHasta]);

    const resumenes = useMemo(() => new Map(prestamos.map((p) => [Number(p.id), resumirPrestamo(p)])), [prestamos]);

    const resumenesBase = useMemo(() => new Map(base.map((p) => [Number(p.id), resumirPrestamo(p)])), [base]);

    const kpis = useMemo(() => {
        let abiertos = 0;
        let vencidos = 0;
        let canastillas = 0;
        let embases = 0;
        let garantia = 0;
        base.forEach((p) => {
            if (!abierto(p.estado)) return;
            const r = resumenesBase.get(Number(p.id))!;
            abiertos++;
            if (r.vencido) vencidos++;
            canastillas += r.canastillas.pendiente;
            embases += r.embases.pendiente;
            garantia += Number(p.monto_garantia || 0);
        });
        return { abiertos, vencidos, canastillas, embases, garantia };
    }, [base, resumenesBase]);

    const prestamosFiltrados = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        return prestamos
            .filter((p) => {
                if (q) {
                    const c: any = p.cliente ?? {};
                    const texto = [c.nombre, c.razon_social, c.nit, c.codigo_cliente, p.referencia, `#${p.id}`, p.venta_id ? `#${p.venta_id}` : '']
                        .filter(Boolean)
                        .join(' ')
                        .toLowerCase();
                    if (!texto.includes(q)) return false;
                }
                const vence = ymdDe(p.fecha_esperada_devolucion);
                if (filtroVencimientoDesde && (!vence || vence < filtroVencimientoDesde)) return false;
                if (filtroVencimientoHasta && (!vence || vence > filtroVencimientoHasta)) return false;
                if (soloVencidos && !resumenes.get(Number(p.id))?.vencido) return false;
                return true;
            })
            .sort((a, b) => Number(b.id) - Number(a.id));
    }, [prestamos, resumenes, busqueda, filtroVencimientoDesde, filtroVencimientoHasta, soloVencidos]);

    const filtrosAvanzados = [
        filtroPrestableId,
        filtroVentaId,
        filtroFechaDesde,
        filtroFechaHasta,
        filtroVencimientoDesde,
        filtroVencimientoHasta,
    ].filter(Boolean).length;
    const hayFiltros = filtrosAvanzados > 0 || !!filtroEstado || !!busqueda || soloVencidos;

    const limpiarFiltros = () => {
        setFiltroEstado('');
        setFiltroPrestableId('');
        setFiltroVentaId('');
        setFiltroFechaDesde('');
        setFiltroFechaHasta('');
        setBusqueda('');
        setFiltroVencimientoDesde('');
        setFiltroVencimientoHasta('');
        setSoloVencidos(false);
    };

    const toggleExpandido = (id: number) =>
        setExpandidos((prev) => {
            const s = new Set(prev);
            if (s.has(id)) s.delete(id);
            else s.add(id);
            return s;
        });

    const handleAnular = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!prestamoAnular || anulando) return;
        setAnulando(true);
        try {
            const response = await fetch(`/api/prestamos-cliente/${prestamoAnular.id}/anular`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({ razon_anulacion: razonAnulacion }),
            });
            if (response.ok) {
                setPrestamoAnular(null);
                setRazonAnulacion('');
                await Promise.all([fetchPrestamos(), cargarBase()]);
                addToast('Préstamo anulado', 'success');
            } else {
                const data = await response.json().catch(() => ({}));
                addToast(data.message || 'Error al anular el préstamo', 'error');
            }
        } catch (error: any) {
            console.error('Error al anular préstamo:', error);
            addToast(error?.message || 'Error al anular el préstamo', 'error');
        } finally {
            setAnulando(false);
        }
    };

    const nombreCliente = (p: PrestamoCliente) => p.cliente?.nombre || p.cliente?.razon_social || 'Cliente sin nombre';

    return (
        <AppLayout>
            <Head title="Préstamos a clientes" />
            <div className="flex flex-1 flex-col gap-4 bg-slate-50/60 p-4 md:p-6 dark:bg-slate-950">
                {/* ENCABEZADO */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white dark:bg-blue-500">
                            <Package className="h-5 w-5" />
                        </div>
                        <div>
                            <p className={EYEBROW}>Préstamos</p>
                            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Préstamos a clientes</h1>
                            <p className="text-[13px] text-slate-500 dark:text-slate-400">
                                Canastillas y embases en manos de clientes, plazos y garantías.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                            {(
                                [
                                    ['tabla', 'Tabla', Table2],
                                    ['calendario', 'Calendario', CalendarDays],
                                ] as const
                            ).map(([id, label, Icono]) => (
                                <button
                                    key={id}
                                    type="button"
                                    onClick={() => setVista(id)}
                                    className={`inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-[13px] font-medium transition-colors ${
                                        vista === id
                                            ? 'bg-blue-600 text-white dark:bg-blue-500'
                                            : 'text-slate-600 hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-300'
                                    }`}
                                >
                                    <Icono className="h-3.5 w-3.5" />
                                    {label}
                                </button>
                            ))}
                        </div>
                        <Link href="/prestamos/clientes/crear" className={BTN_PRI}>
                            <Plus className="h-4 w-4" /> Nuevo préstamo
                        </Link>
                    </div>
                </div>

                {/* KPIs */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 md:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
                    <div className={`border-t-2 bg-white p-4 dark:bg-slate-900 ${kpis.vencidos > 0 ? 'border-t-rose-500' : 'border-t-blue-500'}`}>
                        <p className={EYEBROW}>Préstamos abiertos</p>
                        <p className="mt-1 text-2xl font-semibold text-blue-700 tabular-nums dark:text-blue-300">{kpis.abiertos}</p>
                        {kpis.vencidos > 0 ? (
                            <button
                                type="button"
                                onClick={() => {
                                    if (filtroEstado === 'COMPLETAMENTE_DEVUELTO' || filtroEstado === 'CANCELADO') setFiltroEstado('');
                                    setSoloVencidos(true);
                                    setVista('tabla');
                                }}
                                className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-rose-600 hover:underline dark:text-rose-400"
                            >
                                <AlertTriangle className="h-3 w-3" />
                                {kpis.vencidos} vencido{kpis.vencidos !== 1 ? 's' : ''}
                            </button>
                        ) : (
                            <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">Ninguno vencido</p>
                        )}
                    </div>
                    <div
                        className={`border-t-2 bg-white p-4 dark:bg-slate-900 ${kpis.canastillas > 0 ? 'border-t-amber-500' : 'border-t-transparent'}`}
                    >
                        <p className={EYEBROW}>Canastillas por devolver</p>
                        <p
                            className={`mt-1 text-2xl font-semibold tabular-nums ${kpis.canastillas > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}
                        >
                            {kpis.canastillas}
                        </p>
                        <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">En préstamos abiertos</p>
                    </div>
                    <div className={`border-t-2 bg-white p-4 dark:bg-slate-900 ${kpis.embases > 0 ? 'border-t-violet-500' : 'border-t-transparent'}`}>
                        <p className={EYEBROW}>Embases por devolver</p>
                        <p
                            className={`mt-1 text-2xl font-semibold tabular-nums ${kpis.embases > 0 ? 'text-violet-600 dark:text-violet-400' : 'text-slate-400'}`}
                        >
                            {kpis.embases}
                        </p>
                        <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">En préstamos abiertos</p>
                    </div>
                    <div
                        className={`border-t-2 bg-white p-4 dark:bg-slate-900 ${kpis.garantia > 0 ? 'border-t-emerald-500' : 'border-t-transparent'}`}
                    >
                        <p className={EYEBROW}>Garantías retenidas</p>
                        <p
                            className={`mt-1 text-2xl font-semibold tabular-nums ${kpis.garantia > 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-400'}`}
                        >
                            {bs(kpis.garantia)}
                        </p>
                        <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">Se liberan al devolver</p>
                    </div>
                </div>

                {vista === 'calendario' ? (
                    <CalendarioVencimientos
                        prestamos={(base.length ? base : prestamos) as any}
                        onFechaChange={(desde, hasta) => {
                            setFiltroVencimientoDesde(desde);
                            setFiltroVencimientoHasta(hasta);
                        }}
                        tipo="cliente"
                        titulo="Calendario de devoluciones esperadas"
                    />
                ) : (
                    <section className={CARD}>
                        {/* BARRA DE FILTROS */}
                        <div className="flex flex-col gap-3 border-b border-slate-200 bg-blue-50/40 p-3 dark:border-slate-800 dark:bg-white/[0.02]">
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="relative min-w-56 flex-1">
                                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="text"
                                        value={busqueda}
                                        onChange={(e) => setBusqueda(e.target.value)}
                                        placeholder="Buscar cliente, NIT, código, referencia o #préstamo…"
                                        className={`${INPUT} pl-8`}
                                    />
                                </div>
                                <div className="inline-flex flex-wrap rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800/60">
                                    {FILTROS_ESTADO.map(([valor, label]) => (
                                        <button
                                            key={valor || 'todos'}
                                            type="button"
                                            onClick={() => setFiltroEstado(valor)}
                                            className={`h-8 rounded px-2.5 text-[13px] font-medium transition-colors ${
                                                filtroEstado === valor
                                                    ? (CHIP_ACTIVO[valor] ?? CHIP_ACTIVO[''])
                                                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSoloVencidos((v) => !v)}
                                    className={
                                        soloVencidos
                                            ? 'inline-flex h-9 items-center gap-1.5 rounded-md border border-rose-300 bg-rose-50 px-3 text-[13px] font-medium text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300'
                                            : BTN_SEC
                                    }
                                >
                                    <AlertTriangle className="h-3.5 w-3.5" /> Vencidos
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMostrarFiltros((v) => !v)}
                                    className={
                                        mostrarFiltros
                                            ? 'inline-flex h-9 items-center gap-1.5 rounded-md border border-blue-300 bg-blue-50 px-3 text-[13px] font-medium text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-300'
                                            : BTN_SEC
                                    }
                                >
                                    <SlidersHorizontal className="h-3.5 w-3.5" /> Más filtros
                                    {filtrosAvanzados > 0 && (
                                        <span className="rounded-full bg-blue-600 px-1.5 text-[11px] text-white tabular-nums dark:bg-blue-500">
                                            {filtrosAvanzados}
                                        </span>
                                    )}
                                </button>
                                {hayFiltros && (
                                    <button
                                        type="button"
                                        onClick={limpiarFiltros}
                                        className="inline-flex h-9 items-center gap-1 px-2 text-[13px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                                    >
                                        <X className="h-3.5 w-3.5" /> Limpiar
                                    </button>
                                )}
                            </div>

                            {mostrarFiltros && (
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                                    <div className="lg:col-span-2">
                                        <label className={LABEL}>Artículo</label>
                                        <select value={filtroPrestableId} onChange={(e) => setFiltroPrestableId(e.target.value)} className={INPUT}>
                                            <option value="">Todos</option>
                                            {prestablesConocidos.map((x) => (
                                                <option key={x.id} value={x.id}>
                                                    {x.nombre}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className={LABEL}>N.º de venta</label>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            value={filtroVentaId}
                                            onChange={(e) => setFiltroVentaId(e.target.value.replace(/\D/g, ''))}
                                            placeholder="Ej. 4284"
                                            className={INPUT}
                                        />
                                    </div>
                                    <div className="hidden lg:block" />
                                    <div className="hidden lg:block" />
                                    <div className="hidden lg:block" />
                                    <div>
                                        <label className={LABEL}>Prestado desde</label>
                                        <input
                                            type="date"
                                            value={filtroFechaDesde}
                                            onChange={(e) => setFiltroFechaDesde(e.target.value)}
                                            className={INPUT}
                                        />
                                    </div>
                                    <div>
                                        <label className={LABEL}>Prestado hasta</label>
                                        <input
                                            type="date"
                                            value={filtroFechaHasta}
                                            onChange={(e) => setFiltroFechaHasta(e.target.value)}
                                            className={INPUT}
                                        />
                                    </div>
                                    <div>
                                        <label className={LABEL}>Vence desde</label>
                                        <input
                                            type="date"
                                            value={filtroVencimientoDesde}
                                            onChange={(e) => setFiltroVencimientoDesde(e.target.value)}
                                            className={INPUT}
                                        />
                                    </div>
                                    <div>
                                        <label className={LABEL}>Vence hasta</label>
                                        <input
                                            type="date"
                                            value={filtroVencimientoHasta}
                                            onChange={(e) => setFiltroVencimientoHasta(e.target.value)}
                                            className={INPUT}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* TABLA */}
                        {loading && prestamos.length === 0 ? (
                            <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-slate-500 dark:text-slate-400">
                                <Loader2 className="h-4 w-4 animate-spin" /> Cargando préstamos…
                            </div>
                        ) : prestamosFiltrados.length === 0 ? (
                            <div className="flex flex-col items-center gap-3 py-16 text-center">
                                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                    {hayFiltros ? 'Ningún préstamo coincide con los filtros' : 'Aún no hay préstamos a clientes'}
                                </p>
                                {hayFiltros ? (
                                    <button type="button" onClick={limpiarFiltros} className={BTN_SEC}>
                                        <X className="h-3.5 w-3.5" /> Limpiar filtros
                                    </button>
                                ) : (
                                    <Link href="/prestamos/clientes/crear" className={BTN_PRI}>
                                        <Plus className="h-4 w-4" /> Registrar el primero
                                    </Link>
                                )}
                            </div>
                        ) : (
                            <div className={`max-h-[70vh] overflow-auto ${loading ? 'opacity-60' : ''}`}>
                                <table className="w-full text-[13px]">
                                    <thead className="sticky top-0 z-10 border-b border-blue-100 bg-blue-50 dark:border-slate-800 dark:bg-[#0e1620]">
                                        <tr>
                                            <th className={`${TH} w-24`}>Préstamo</th>
                                            <th className={TH}>Referencia</th>
                                            <th className={TH}>Cliente</th>
                                            <th className={TH}>Prestado</th>
                                            <th className={TH}>Vence</th>
                                            <th className={`${TH} text-right`} title="Pendientes / prestadas">
                                                Canastillas
                                            </th>
                                            <th className={`${TH} text-right`} title="Pendientes / prestados">
                                                Embases
                                            </th>
                                            <th className={`${TH} text-right`}>Garantía</th>
                                            <th className={TH}>Estado</th>
                                            <th className={`${TH} text-right`}>
                                                <span className="sr-only">Acciones</span>
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {prestamosFiltrados.map((p) => {
                                            const id = Number(p.id);
                                            const r = resumenes.get(id)!;
                                            const abiertoP = abierto(p.estado);
                                            const desplegado = expandidos.has(id);
                                            const c: any = p.cliente ?? {};

                                            let plazo: ReactNode = null;
                                            if (abiertoP && r.dias != null) {
                                                if (r.dias < 0) plazo = <Pill tono="rose">Vencido {-r.dias} d</Pill>;
                                                else if (r.dias === 0) plazo = <Pill tono="amber">Hoy</Pill>;
                                                else if (r.dias <= 2) plazo = <Pill tono="amber">En {r.dias} d</Pill>;
                                            }

                                            return (
                                                <React.Fragment key={id}>
                                                    <tr
                                                        className={`cursor-pointer hover:bg-blue-50/40 dark:hover:bg-white/[0.03] ${desplegado ? 'bg-blue-50/60 dark:bg-blue-500/[0.06]' : ''} ${
                                                            p.estado === 'CANCELADO' ? 'text-slate-400 dark:text-slate-500' : ''
                                                        }`}
                                                        onClick={() => toggleExpandido(id)}
                                                    >
                                                        <td className={TD}>
                                                            <div className="flex items-center gap-1.5 font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                                                                {desplegado ? (
                                                                    <ChevronDown className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                                                                ) : (
                                                                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                                                )}
                                                                #{id}
                                                            </div>
                                                        </td>
                                                        <td
                                                            className={`${TD} max-w-40 truncate text-slate-700 dark:text-slate-300`}
                                                            title={p.referencia ?? undefined}
                                                        >
                                                            {p.referencia || '—'}
                                                        </td>
                                                        <td className={`${TD} max-w-64`}>
                                                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                                                                {nombreCliente(p)}
                                                            </p>
                                                            <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                                                                {[c.codigo_cliente, p.venta_id ? `Venta #${p.venta_id}` : null]
                                                                    .filter(Boolean)
                                                                    .join(' · ') || '—'}
                                                            </p>
                                                        </td>
                                                        <td className={`${TD} whitespace-nowrap text-slate-700 tabular-nums dark:text-slate-300`}>
                                                            {fmtFecha(p.fecha_prestamo)}
                                                        </td>
                                                        <td className={`${TD} whitespace-nowrap`}>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="text-slate-700 tabular-nums dark:text-slate-300">
                                                                    {p.fecha_esperada_devolucion
                                                                        ? fmtFecha(p.fecha_esperada_devolucion)
                                                                        : 'Sin plazo'}
                                                                </span>
                                                                {plazo}
                                                            </div>
                                                        </td>
                                                        <td className={`${TD} text-right`}>
                                                            <Cantidades
                                                                prestado={r.canastillas.prestado}
                                                                pendiente={r.canastillas.pendiente}
                                                                cerrado={!abiertoP}
                                                            />
                                                        </td>
                                                        <td className={`${TD} text-right`}>
                                                            <Cantidades
                                                                prestado={r.embases.prestado}
                                                                pendiente={r.embases.pendiente}
                                                                cerrado={!abiertoP}
                                                            />
                                                        </td>
                                                        <td
                                                            className={`${TD} text-right whitespace-nowrap text-emerald-700 tabular-nums dark:text-emerald-400`}
                                                        >
                                                            {Number(p.monto_garantia || 0) > 0 ? (
                                                                bs(Number(p.monto_garantia))
                                                            ) : (
                                                                <span className="text-slate-400">—</span>
                                                            )}
                                                        </td>
                                                        <td className={TD}>
                                                            <Estado estado={p.estado} />
                                                        </td>
                                                        <td className={`${TD} text-right`} onClick={(e) => e.stopPropagation()}>
                                                            <div className="flex items-center justify-end gap-0.5">
                                                                <Link
                                                                    href={`/prestamos/clientes/${id}`}
                                                                    title="Ver detalle"
                                                                    aria-label="Ver detalle"
                                                                    className={`${ICON_BTN} text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300`}
                                                                >
                                                                    <Eye className="h-4 w-4" />
                                                                </Link>
                                                                <button
                                                                    type="button"
                                                                    title="Imprimir"
                                                                    aria-label="Imprimir"
                                                                    onClick={() => setPrestamoImprimir(p)}
                                                                    className={`${ICON_BTN} text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300`}
                                                                >
                                                                    <Printer className="h-4 w-4" />
                                                                </button>
                                                                {abiertoP && (
                                                                    <Link
                                                                        href={`/prestamos/clientes/${id}/registrar-devolucion`}
                                                                        title="Registrar devolución"
                                                                        aria-label="Registrar devolución"
                                                                        className={`${ICON_BTN} text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10`}
                                                                    >
                                                                        <RotateCcw className="h-4 w-4" />
                                                                    </Link>
                                                                )}
                                                                {p.estado !== 'CANCELADO' && (
                                                                    <button
                                                                        type="button"
                                                                        title="Anular préstamo"
                                                                        aria-label="Anular préstamo"
                                                                        onClick={() => {
                                                                            setRazonAnulacion('');
                                                                            setPrestamoAnular(p);
                                                                        }}
                                                                        className={`${ICON_BTN} text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10`}
                                                                    >
                                                                        <X className="h-4 w-4" />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>

                                                    {desplegado && (
                                                        <tr className="bg-blue-50/40 shadow-[inset_3px_0_0_#3b82f6] dark:bg-blue-500/[0.04]">
                                                            <td colSpan={10} className="px-4 py-3 pl-10">
                                                                {r.lineas.length > 0 ? (
                                                                    <div className="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                                                                        <table className="w-full text-[13px]">
                                                                            <thead className="border-b border-blue-100 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                                                                                <tr>
                                                                                    <th className={TH}>Artículo</th>
                                                                                    <th className={`${TH} text-right`}>Prestado</th>
                                                                                    <th className={`${TH} text-right`}>Devuelto</th>
                                                                                    <th className={`${TH} text-right`}>Pendiente</th>
                                                                                    <th className={`${TH} w-40`}>Avance</th>
                                                                                    <th className={TH}>Estado</th>
                                                                                </tr>
                                                                            </thead>
                                                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                                                {r.lineas.map((l) => {
                                                                                    const avance =
                                                                                        l.prestado > 0
                                                                                            ? Math.min(
                                                                                                  100,
                                                                                                  Math.round((l.devuelto / l.prestado) * 100),
                                                                                              )
                                                                                            : 0;
                                                                                    return (
                                                                                        <tr key={l.id}>
                                                                                            <td className="px-3 py-2">
                                                                                                <span className="font-medium text-slate-900 dark:text-slate-100">
                                                                                                    {l.nombre}
                                                                                                </span>
                                                                                                {l.tipo && (
                                                                                                    <span className="ml-2 text-[12px] text-slate-500 capitalize dark:text-slate-400">
                                                                                                        {l.tipo.toLowerCase()}
                                                                                                    </span>
                                                                                                )}
                                                                                            </td>
                                                                                            <td className="px-3 py-2 text-right tabular-nums">
                                                                                                {l.prestado}
                                                                                            </td>
                                                                                            <td className="px-3 py-2 text-right text-emerald-600 tabular-nums dark:text-emerald-400">
                                                                                                {l.devuelto}
                                                                                            </td>
                                                                                            <td
                                                                                                className={`px-3 py-2 text-right tabular-nums ${
                                                                                                    l.pendiente > 0
                                                                                                        ? 'text-rose-600 dark:text-rose-400'
                                                                                                        : 'text-slate-400'
                                                                                                }`}
                                                                                            >
                                                                                                {l.pendiente}
                                                                                            </td>
                                                                                            <td className="px-3 py-2">
                                                                                                <div className="flex items-center gap-2">
                                                                                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                                                                        <div
                                                                                                            className="h-full rounded-full bg-emerald-500"
                                                                                                            style={{ width: `${avance}%` }}
                                                                                                        />
                                                                                                    </div>
                                                                                                    <span className="w-9 text-right text-[12px] text-slate-500 tabular-nums">
                                                                                                        {avance}%
                                                                                                    </span>
                                                                                                </div>
                                                                                            </td>
                                                                                            <td className="px-3 py-2">
                                                                                                {l.estado && <Estado estado={l.estado} />}
                                                                                            </td>
                                                                                        </tr>
                                                                                    );
                                                                                })}
                                                                            </tbody>
                                                                        </table>
                                                                    </div>
                                                                ) : (
                                                                    <p className="text-slate-500 dark:text-slate-400">Sin artículos registrados.</p>
                                                                )}
                                                                {p.observaciones && (
                                                                    <p className="mt-2 text-[12px] text-slate-500 dark:text-slate-400">
                                                                        Obs.: {p.observaciones}
                                                                    </p>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    )}
                                                </React.Fragment>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {prestamosFiltrados.length > 0 && (
                            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2 text-[12px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                <span>
                                    {prestamosFiltrados.length} de {prestamos.length} préstamo{prestamos.length !== 1 ? 's' : ''}
                                </span>
                                {prestamos.length >= 100 && <span>Se muestran los 100 más recientes; afina los filtros para ver otros.</span>}
                            </div>
                        )}
                    </section>
                )}

                {/* MODAL IMPRESIÓN */}
                {prestamoImprimir && (
                    <OutputSelectionModal
                        isOpen
                        onClose={() => setPrestamoImprimir(null)}
                        documentoId={prestamoImprimir.id}
                        tipoDocumento="prestamo-cliente"
                        documentoInfo={{
                            numero: nombreCliente(prestamoImprimir),
                            fecha: ymdDe(prestamoImprimir.fecha_prestamo),
                            monto: Number(prestamoImprimir.monto_garantia ?? 0),
                        }}
                    />
                )}

                {/* MODAL ANULAR */}
                <Dialog
                    open={!!prestamoAnular}
                    onOpenChange={(o) => {
                        if (!o && !anulando) setPrestamoAnular(null);
                    }}
                >
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle>Anular préstamo #{prestamoAnular?.id}</DialogTitle>
                            <DialogDescription>{prestamoAnular ? nombreCliente(prestamoAnular) : ''}</DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleAnular} className="space-y-4">
                            <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>Lo que quede pendiente vuelve automáticamente al stock del almacén. Esta acción no se puede deshacer.</span>
                            </div>
                            <div>
                                <label className={LABEL}>Motivo (opcional)</label>
                                <textarea
                                    value={razonAnulacion}
                                    onChange={(e) => setRazonAnulacion(e.target.value)}
                                    rows={3}
                                    placeholder="Ej. error al registrar, el cliente no recogió…"
                                    className={`${INPUT} h-auto py-2`}
                                />
                            </div>
                            <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => setPrestamoAnular(null)} disabled={anulando} className={BTN_SEC}>
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={anulando}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-rose-600 px-3 text-[13px] font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                                >
                                    {anulando && <Loader2 className="h-4 w-4 animate-spin" />}
                                    Anular préstamo
                                </button>
                            </div>
                        </form>
                    </DialogContent>
                </Dialog>

                <ToastContainer toasts={toasts} onClose={removeToast} />
            </div>
        </AppLayout>
    );
}
