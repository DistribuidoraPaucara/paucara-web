import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import SearchSelect from '@/presentation/components/ui/search-select';
import EntregaDetallesModal from '@/presentation/components/ventas/entrega-detalles-modal';
import { Head, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Banknote,
    BarChart3,
    Boxes,
    ChevronDown,
    ChevronRight,
    Coins,
    Eraser,
    FileText,
    Package,
    Printer,
    Receipt,
    Search,
    Truck,
    Undo2,
    X,
    type LucideIcon,
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';

interface Producto {
    id: number;
    nombre: string;
    codigo: string;
    cantidad_total: number;
    precio_promedio: number;
    total_venta: number;
    /** Unidades vendidas sueltas y dentro de combos (los combos se cuentan por sus componentes) */
    cantidad_directa?: number;
    cantidad_en_combos?: number;
    usuario_creador_id: number;
    total_anterior: number;
    disponible_anterior: number;
    reservado_anterior: number;
    total_posterior: number;
    disponible_posterior: number;
    reservado_posterior: number;
}

interface Venta {
    id: number;
    numero: string;
    proforma_id?: number;
    proforma_numero: string;
    proforma_fecha?: string;
    cliente: string;
    usuario: string;
    total: number;
    fecha: string;
    estado: string;
    estado_entrega?: string;
    motivo_entrega?: string;
    tienda_abierta?: boolean;
    cliente_presente?: boolean;
    observaciones_logistica?: string;
    tipo_entrega?: string;
    tipo_novedad?: string;
    tuvo_problema?: boolean;
    estado_pago?: string;
    total_dinero_recibido?: number;
    monto_pendiente?: number;
    confirmado_en?: string;
    preventista_id?: number;
    /** Nombre del preventista (users.id = ventas.preventista_id) */
    preventista?: string | null;
    proforma?: {
        id: number;
        numero: string;
        fecha: string;
        subtotal: number;
        impuesto: number;
        total: number;
        descuento: number;
        estado_logistica?: { id: number; codigo: string; nombre: string; color?: string; icono?: string };
    };
    cliente_completo?: { id: number; nombre: string; nit?: string; email?: string; telefono?: string; razon_social?: string };
    usuario_completo?: { id: number; name: string; email: string };
    tipo_pago?: { id: number; codigo: string; nombre: string };
    estado_logistica_completo?: {
        id: number;
        codigo: string;
        nombre: string;
        color?: string;
        icono?: string;
        categoria?: string;
        descripcion?: string;
    };
    entrega?: { id: number; numero_entrega: string; estado: string; fecha_entrega?: string; observaciones?: string } | null;
}

type TipoRechazo = 'RECHAZADO' | 'CLIENTE_CERRADO' | 'NO_CONTACTADO';

/** Venta del preventista que el chofer no pudo entregar (unidades físicas, combos expandidos) */
interface VentaRechazada {
    venta_id: number;
    numero: string;
    cliente: string | null;
    cliente_nit: string | null;
    preventista: string | null;
    chofer: string | null;
    fecha_venta: string;
    confirmado_en: string;
    tipo: TipoRechazo;
    tipo_label: string;
    motivo: string | null;
    estado: string | null;
    total: number;
    unidades: number;
    productos: { producto_id: number; nombre: string; codigo: string | null; cantidad: number; cantidad_en_combos: number; subtotal: number }[];
}

interface Rechazos {
    cantidad: number;
    unidades: number;
    monto: number;
    por_tipo: { tipo: TipoRechazo; label: string; cantidad: number }[];
    ventas: VentaRechazada[];
    productos: { id: number; nombre: string; codigo: string | null; cantidad: number; cantidad_en_combos: number; total: number }[];
}

interface PageProps {
    rechazos?: Rechazos | null;
    productos: Producto[];
    ventas: Venta[];
    totales: {
        cantidad_productos?: number;
        cantidad_total_vendida?: number;
        total_venta_general?: number;
        precio_promedio_general?: number;
        cantidad_en_combos?: number;
    };
    filtros: {
        fecha_desde?: string;
        fecha_hasta?: string;
        usuario_creador_id?: string;
        cliente_id?: string;
    };
    usuarios: Array<{ id: number; name: string; email: string }>;
    clientes: Array<{ id: number; nombre: string; email: string }>;
    fecha_desde: string;
    fecha_hasta: string;
    es_preventista: boolean;
    error?: string;
}

// ── Estilos ────────────────────────────────────────────────────────────────
const CARD = 'rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]';
const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const LABEL = 'mb-1 block text-[13px] font-medium text-slate-600 dark:text-slate-300';
const INPUT =
    'h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm! text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/20 dark:[color-scheme:dark]';
const BTN_SEC =
    'inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-blue-300';
const BTN_PRI =
    'inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 px-3 text-sm font-medium text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-700 hover:to-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 dark:from-blue-500 dark:to-indigo-500 dark:hover:from-blue-400 dark:hover:to-indigo-400';
const CHIP_ON =
    'rounded-full border border-transparent bg-gradient-to-r from-blue-600 to-indigo-600 px-3 py-1 text-[12px] font-medium text-white shadow-sm shadow-blue-600/25 dark:from-blue-500 dark:to-indigo-500';
const CHIP_OFF =
    'rounded-full border border-slate-300 bg-white px-3 py-1 text-[12px] font-medium text-slate-600 transition hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-300';
const TH = 'px-3 py-2 text-left text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TD = 'px-3 py-2.5';

type KpiTono = 'emerald' | 'blue' | 'violet' | 'sky' | 'amber' | 'rose' | 'slate';
const KPI_CARD: Record<KpiTono, string> = {
    emerald:
        'border-emerald-200/70 bg-gradient-to-br from-emerald-50/90 to-white dark:border-emerald-900/60 dark:from-emerald-950/40 dark:to-[#10151c]',
    blue: 'border-blue-200/70 bg-gradient-to-br from-blue-50/90 to-white dark:border-blue-900/60 dark:from-blue-950/40 dark:to-[#10151c]',
    violet: 'border-violet-200/70 bg-gradient-to-br from-violet-50/90 to-white dark:border-violet-900/60 dark:from-violet-950/40 dark:to-[#10151c]',
    sky: 'border-sky-200/70 bg-gradient-to-br from-sky-50/90 to-white dark:border-sky-900/60 dark:from-sky-950/40 dark:to-[#10151c]',
    amber: 'border-amber-200/70 bg-gradient-to-br from-amber-50/90 to-white dark:border-amber-900/60 dark:from-amber-950/40 dark:to-[#10151c]',
    rose: 'border-rose-200/70 bg-gradient-to-br from-rose-50/90 to-white dark:border-rose-900/60 dark:from-rose-950/40 dark:to-[#10151c]',
    slate: 'border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]',
};
const KPI_ICON: Record<KpiTono, string> = {
    emerald: 'bg-emerald-600/10 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25',
    blue: 'bg-blue-600/10 text-blue-700 ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25',
    violet: 'bg-violet-600/10 text-violet-700 ring-violet-600/20 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25',
    sky: 'bg-sky-600/10 text-sky-700 ring-sky-600/20 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-400/25',
    amber: 'bg-amber-600/10 text-amber-700 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/25',
    rose: 'bg-rose-600/10 text-rose-700 ring-rose-600/20 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/25',
    slate: 'bg-slate-100 text-slate-400 ring-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:ring-slate-700',
};
const KPI_VALOR: Record<KpiTono, string> = {
    emerald: 'text-emerald-700 dark:text-emerald-300',
    blue: 'text-blue-700 dark:text-blue-300',
    violet: 'text-violet-700 dark:text-violet-300',
    sky: 'text-sky-700 dark:text-sky-300',
    amber: 'text-amber-700 dark:text-amber-300',
    rose: 'text-rose-700 dark:text-rose-300',
    slate: 'text-slate-400 dark:text-slate-500',
};

type Tono = 'emerald' | 'amber' | 'sky' | 'rose' | 'slate';
const PILL: Record<Tono, string> = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30',
    amber: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30',
    sky: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30',
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30',
    slate: 'bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40',
};
function Pill({ tono, children }: { tono: Tono; children: React.ReactNode }) {
    return (
        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${PILL[tono]}`}>
            {children}
        </span>
    );
}

// ── Helpers ────────────────────────────────────────────────────────────────
const n = (v: unknown) => Number(v) || 0;
const bs = (v: unknown) => `Bs ${n(v).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cant = (v: unknown) => n(v).toLocaleString('es-BO', { maximumFractionDigits: 2 });

const pad = (x: number) => String(x).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Fecha corta local; las fechas sin hora se interpretan en hora local (no UTC). */
function fecha(v?: string | null) {
    if (!v) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' });
}

type RangoId = 'hoy' | 'ayer' | 'semana' | 'mes' | 'mes_ant';
const RANGOS: Array<{ id: RangoId; label: string }> = [
    { id: 'hoy', label: 'Hoy' },
    { id: 'ayer', label: 'Ayer' },
    { id: 'semana', label: 'Esta semana' },
    { id: 'mes', label: 'Este mes' },
    { id: 'mes_ant', label: 'Mes anterior' },
];
function rango(id: RangoId): [string, string] {
    const h = new Date();
    switch (id) {
        case 'hoy':
            return [ymd(h), ymd(h)];
        case 'ayer': {
            const a = new Date(h.getFullYear(), h.getMonth(), h.getDate() - 1);
            return [ymd(a), ymd(a)];
        }
        case 'semana': {
            const dow = (h.getDay() + 6) % 7; // lunes = 0
            return [ymd(new Date(h.getFullYear(), h.getMonth(), h.getDate() - dow)), ymd(h)];
        }
        case 'mes':
            return [ymd(new Date(h.getFullYear(), h.getMonth(), 1)), ymd(h)];
        case 'mes_ant':
            return [ymd(new Date(h.getFullYear(), h.getMonth() - 1, 1)), ymd(new Date(h.getFullYear(), h.getMonth(), 0))];
    }
}

function tonoEstado(estado?: string): Tono {
    const e = (estado || '').toUpperCase();
    if (['APROBADO', 'APROBADA', 'PAGADO', 'ENTREGADO', 'ENTREGADA'].includes(e)) return 'emerald';
    if (['PENDIENTE', 'EN_PROCESO', 'PARCIAL'].includes(e)) return 'amber';
    if (['CANCELADO', 'CANCELADA', 'ANULADO', 'ANULADA', 'RECHAZADO', 'RECHAZADA'].includes(e)) return 'rose';
    return 'slate';
}
function tonoLogistica(codigo?: string, categoria?: string): Tono {
    const c = `${codigo || ''} ${categoria || ''}`.toUpperCase();
    if (/ENTREGAD|COMPLET/.test(c)) return 'emerald';
    if (/RECHAZ|CANCEL|ANUL|DEVUEL|NOVEDAD/.test(c)) return 'rose';
    if (/RUTA|TRANSIT|CARG|DESPACH/.test(c)) return 'sky';
    if (/PENDIENT|PREPAR|ESPERA/.test(c)) return 'amber';
    return 'slate';
}

type OrdenProd = 'nombre' | 'cantidad' | 'precio' | 'total';
type OrdenVenta = 'id' | 'fecha' | 'cliente' | 'total';

// ── Página ─────────────────────────────────────────────────────────────────
export default function ReporteProductosVendidos({
    productos = [],
    ventas = [],
    totales = {},
    filtros = {},
    usuarios = [],
    clientes = [],
    fecha_desde,
    fecha_hasta,
    es_preventista,
    error,
    rechazos: rechazosProp,
}: PageProps) {
    const rech: Rechazos = rechazosProp ?? { cantidad: 0, unidades: 0, monto: 0, por_tipo: [], ventas: [], productos: [] };
    const [tab, setTab] = useState<'productos' | 'ventas' | 'rechazos'>('productos');
    const [vistaRech, setVistaRech] = useState<'ventas' | 'productos'>('ventas');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedVenta, setSelectedVenta] = useState<Venta | undefined>();
    const [fechaDesde, setFechaDesde] = useState(filtros.fecha_desde || fecha_desde || '');
    const [fechaHasta, setFechaHasta] = useState(filtros.fecha_hasta || fecha_hasta || '');
    const [usuarioId, setUsuarioId] = useState(filtros.usuario_creador_id ? String(filtros.usuario_creador_id) : 'TODOS');
    const [clienteId, setClienteId] = useState(filtros.cliente_id ? String(filtros.cliente_id) : 'TODOS');
    const [busqueda, setBusqueda] = useState('');
    const [ordenProd, setOrdenProd] = useState<{ campo: OrdenProd; dir: 'asc' | 'desc' }>({ campo: 'cantidad', dir: 'desc' });
    const [ordenVenta, setOrdenVenta] = useState<{ campo: OrdenVenta; dir: 'asc' | 'desc' }>({ campo: 'id', dir: 'desc' });
    const [expandido, setExpandido] = useState<number | null>(null);

    const fechaInvalida = !!fechaDesde && !!fechaHasta && fechaDesde > fechaHasta;

    const visitar = (desde: string, hasta: string, usuario: string, cliente: string) => {
        const params: Record<string, string> = {};
        if (desde) params.fecha_desde = desde;
        if (hasta) params.fecha_hasta = hasta;
        if (usuario && usuario !== 'TODOS') params.usuario_creador_id = usuario;
        if (cliente && cliente !== 'TODOS') params.cliente_id = cliente;
        // Los filtros quedan en la URL: el modal de impresión los toma de ahí.
        router.get('/ventas/reporte-productos-vendidos', params, { preserveScroll: true });
    };

    const handleBuscar = () => {
        if (fechaInvalida) return;
        visitar(fechaDesde, fechaHasta, usuarioId, clienteId);
    };

    const aplicarRango = (id: RangoId) => {
        const [d, h] = rango(id);
        setFechaDesde(d);
        setFechaHasta(h);
        visitar(d, h, usuarioId, clienteId);
    };

    const handleLimpiar = () => {
        setUsuarioId('TODOS');
        setClienteId('TODOS');
        setBusqueda('');
        router.get('/ventas/reporte-productos-vendidos');
    };

    const rangoActivo = RANGOS.find((r) => {
        const [d, h] = rango(r.id);
        return d === (filtros.fecha_desde || fecha_desde) && h === (filtros.fecha_hasta || fecha_hasta);
    })?.id;

    const hayFiltrosPendientes =
        fechaDesde !== (filtros.fecha_desde || fecha_desde || '') ||
        fechaHasta !== (filtros.fecha_hasta || fecha_hasta || '') ||
        usuarioId !== (filtros.usuario_creador_id ? String(filtros.usuario_creador_id) : 'TODOS') ||
        clienteId !== (filtros.cliente_id ? String(filtros.cliente_id) : 'TODOS');

    // ── Datos derivados ───────────────────────────────────────────────────
    const q = busqueda.trim().toLowerCase();

    // La cantidad física es la métrica principal del reporte (preventista y chofer)
    const maxCantProd = useMemo(() => Math.max(1, ...productos.map((p) => n(p.cantidad_total))), [productos]);
    const unidadesTotales = n(totales.cantidad_total_vendida);
    const totalVentaGeneral = n(totales.total_venta_general);

    const productosFiltrados = useMemo(() => {
        const lista = q
            ? productos.filter(
                  (p) =>
                      p.nombre?.toLowerCase().includes(q) ||
                      String(p.codigo ?? '')
                          .toLowerCase()
                          .includes(q),
              )
            : [...productos];
        const s = ordenProd.dir === 'asc' ? 1 : -1;
        lista.sort((a, b) => {
            switch (ordenProd.campo) {
                case 'nombre':
                    return s * (a.nombre || '').localeCompare(b.nombre || '', 'es');
                case 'cantidad':
                    return s * (n(a.cantidad_total) - n(b.cantidad_total));
                case 'precio':
                    return s * (n(a.precio_promedio) - n(b.precio_promedio));
                default:
                    return s * (n(a.total_venta) - n(b.total_venta));
            }
        });
        return lista;
    }, [productos, q, ordenProd]);

    const ventasFiltradas = useMemo(() => {
        const lista = q
            ? ventas.filter(
                  (v) =>
                      String(v.id).includes(q) ||
                      String(v.proforma?.id ?? v.proforma_id ?? '').includes(q) ||
                      (v.cliente || '').toLowerCase().includes(q) ||
                      (v.preventista || '').toLowerCase().includes(q) ||
                      (v.usuario || '').toLowerCase().includes(q) ||
                      (v.numero || '').toLowerCase().includes(q),
              )
            : [...ventas];
        const s = ordenVenta.dir === 'asc' ? 1 : -1;
        lista.sort((a, b) => {
            switch (ordenVenta.campo) {
                case 'fecha':
                    return s * (a.fecha || '').localeCompare(b.fecha || '');
                case 'cliente':
                    return s * (a.cliente || '').localeCompare(b.cliente || '', 'es');
                case 'total':
                    return s * (n(a.total) - n(b.total));
                default:
                    return s * (a.id - b.id);
            }
        });
        return lista;
    }, [ventas, q, ordenVenta]);

    // Unidades rechazadas por producto (para la columna de la pestaña Productos)
    const rechPorProducto = useMemo(() => new Map(rech.productos.map((p) => [p.id, n(p.cantidad)])), [rech.productos]);

    const rechVentasFiltradas = useMemo(
        () =>
            q
                ? rech.ventas.filter(
                      (v) =>
                          (v.numero || '').toLowerCase().includes(q) ||
                          (v.cliente || '').toLowerCase().includes(q) ||
                          String(v.cliente_nit ?? '').includes(q) ||
                          (v.preventista || '').toLowerCase().includes(q) ||
                          (v.chofer || '').toLowerCase().includes(q) ||
                          v.productos.some((p) => p.nombre?.toLowerCase().includes(q)),
                  )
                : rech.ventas,
        [rech.ventas, q],
    );
    const rechProductosFiltrados = useMemo(
        () =>
            q
                ? rech.productos.filter(
                      (p) =>
                          p.nombre?.toLowerCase().includes(q) ||
                          String(p.codigo ?? '')
                              .toLowerCase()
                              .includes(q),
                  )
                : rech.productos,
        [rech.productos, q],
    );

    const sumaProdFiltrados = useMemo(
        () => ({
            cantidad: productosFiltrados.reduce((acc, p) => acc + n(p.cantidad_total), 0),
            total: productosFiltrados.reduce((acc, p) => acc + n(p.total_venta), 0),
        }),
        [productosFiltrados],
    );
    const sumaVentasFiltradas = useMemo(() => ventasFiltradas.reduce((acc, v) => acc + n(v.total), 0), [ventasFiltradas]);
    const sumaVentas = useMemo(() => ventas.reduce((acc, v) => acc + n(v.total), 0), [ventas]);
    const ticketPromedio = ventas.length ? sumaVentas / ventas.length : 0;

    const preventistaNombre = useMemo(() => {
        const id = filtros.usuario_creador_id;
        if (!id) return es_preventista ? 'Mis ventas' : 'Todos los preventistas';
        return usuarios.find((u) => String(u.id) === String(id))?.name ?? `Preventista #${id}`;
    }, [filtros.usuario_creador_id, usuarios, es_preventista]);

    const clienteNombre = useMemo(() => {
        const id = filtros.cliente_id;
        if (!id) return null;
        return clientes.find((c) => String(c.id) === String(id))?.nombre ?? `Cliente #${id}`;
    }, [filtros.cliente_id, clientes]);

    // ── UI helpers ────────────────────────────────────────────────────────
    function SortTh<T extends string>({
        campo,
        actual,
        onSort,
        children,
        align = 'left',
    }: {
        campo: T;
        actual: { campo: T; dir: 'asc' | 'desc' };
        onSort: (c: T) => void;
        children: React.ReactNode;
        align?: 'left' | 'right';
    }) {
        const activo = actual.campo === campo;
        const Icon = !activo ? ArrowUpDown : actual.dir === 'asc' ? ArrowUp : ArrowDown;
        return (
            <th className={`${TH} ${align === 'right' ? 'text-right' : ''}`}>
                <button
                    type="button"
                    onClick={() => onSort(campo)}
                    className={`inline-flex items-center gap-1 uppercase transition hover:text-blue-700 dark:hover:text-blue-300 ${
                        activo ? 'text-blue-700 dark:text-blue-300' : ''
                    }`}
                >
                    {children}
                    <Icon className={`h-3 w-3 ${activo ? '' : 'opacity-40'}`} />
                </button>
            </th>
        );
    }

    const ordenarProd = (campo: OrdenProd) =>
        setOrdenProd((o) => ({
            campo,
            dir: o.campo === campo && o.dir === 'desc' ? 'asc' : o.campo === campo ? 'desc' : campo === 'nombre' ? 'asc' : 'desc',
        }));
    const ordenarVenta = (campo: OrdenVenta) =>
        setOrdenVenta((o) => ({
            campo,
            dir: o.campo === campo && o.dir === 'desc' ? 'asc' : o.campo === campo ? 'desc' : campo === 'cliente' ? 'asc' : 'desc',
        }));

    const kpis: Array<{ label: string; valor: string; sub: string; Icono: LucideIcon; tono: KpiTono; onClick?: () => void }> = [
        {
            label: 'Unidades vendidas',
            valor: cant(unidadesTotales),
            sub: n(totales.cantidad_en_combos) > 0 ? `incluye ${cant(totales.cantidad_en_combos)} dentro de combos` : 'unidades físicas',
            Icono: Package,
            tono: 'emerald',
        },
        {
            label: 'Productos distintos',
            valor: cant(totales.cantidad_productos ?? productos.length),
            sub: 'con ventas en el período',
            Icono: Boxes,
            tono: 'blue',
        },
        {
            label: 'Total vendido',
            valor: bs(totalVentaGeneral),
            sub: 'combos repartidos en sus productos',
            Icono: Banknote,
            tono: 'violet',
        },
        {
            label: 'Ventas aprobadas',
            valor: cant(ventas.length),
            sub: bs(sumaVentas),
            Icono: Receipt,
            tono: 'sky',
        },
        {
            label: 'Ticket promedio',
            valor: bs(ticketPromedio),
            sub: 'por venta',
            Icono: Coins,
            tono: 'amber',
        },
        {
            label: 'Rechazadas',
            valor: cant(rech.unidades),
            sub: rech.cantidad > 0 ? `${rech.cantidad} ${rech.cantidad === 1 ? 'venta' : 'ventas'} · ${bs(rech.monto)}` : 'ninguna venta rechazada',
            Icono: Undo2,
            tono: rech.cantidad > 0 ? 'rose' : 'slate',
            onClick: () => {
                setTab('rechazos');
                setExpandido(null);
            },
        },
    ];

    return (
        <AppLayout>
            <Head title="Reporte de productos vendidos" />

            <div className="flex flex-1 flex-col gap-4 bg-gradient-to-b from-slate-50 via-white to-sky-50/70 p-4 md:p-6 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
                {/* Encabezado */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm ring-1 shadow-blue-600/30 ring-blue-500/20 ring-inset dark:from-blue-500 dark:to-indigo-500">
                            <BarChart3 className="h-5 w-5" />
                        </div>
                        <div>
                            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                                Ventas · Reportes
                            </p>
                            <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                Productos vendidos por preventista
                            </h1>
                            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                                Proformas convertidas en ventas aprobadas · {fecha(filtros.fecha_desde || fecha_desde)} –{' '}
                                {fecha(filtros.fecha_hasta || fecha_hasta)} · {preventistaNombre}
                                {clienteNombre ? ` · ${clienteNombre}` : ''}
                            </p>
                        </div>
                    </div>
                    <button type="button" onClick={() => setIsModalOpen(true)} className={BTN_PRI}>
                        <Printer className="h-4 w-4" />
                        Imprimir / exportar
                    </button>
                </div>

                {error && (
                    <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        {error}
                    </div>
                )}

                {/* Filtros */}
                <section className={`${CARD} p-4`}>
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                        <span className={`${EYEBROW} mr-1`}>Período</span>
                        {RANGOS.map((r) => (
                            <button key={r.id} type="button" onClick={() => aplicarRango(r.id)} className={rangoActivo === r.id ? CHIP_ON : CHIP_OFF}>
                                {r.label}
                            </button>
                        ))}
                    </div>

                    <form
                        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1.4fr_10rem_10rem_auto]"
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleBuscar();
                        }}
                    >
                        <div>
                            <label className={LABEL} htmlFor="f-preventista">
                                Preventista
                            </label>
                            <select id="f-preventista" value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)} className={INPUT}>
                                {/* Sin filtro, el backend limita a un usuario con rol Preventista a sus propias ventas */}
                                <option value="TODOS">{es_preventista ? 'Mis ventas' : 'Todos'}</option>
                                {usuarios.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <span className={LABEL}>Cliente</span>
                            <SearchSelect
                                label=""
                                placeholder="Todos los clientes"
                                value={clienteId}
                                onChange={(value) => setClienteId(value === '' ? 'TODOS' : String(value))}
                                options={[
                                    { value: 'TODOS', label: 'Todos' },
                                    ...clientes.map((c) => ({ value: String(c.id), label: c.nombre, description: c.email })),
                                ]}
                                searchPlaceholder="Buscar cliente..."
                                allowClear
                            />
                        </div>

                        <div>
                            <label className={LABEL} htmlFor="f-desde">
                                Desde
                            </label>
                            <input id="f-desde" type="date" value={fechaDesde} onChange={(e) => setFechaDesde(e.target.value)} className={INPUT} />
                        </div>
                        <div>
                            <label className={LABEL} htmlFor="f-hasta">
                                Hasta
                            </label>
                            <input id="f-hasta" type="date" value={fechaHasta} onChange={(e) => setFechaHasta(e.target.value)} className={INPUT} />
                        </div>

                        <div className="flex items-end gap-2">
                            <button type="submit" disabled={fechaInvalida} className={BTN_PRI}>
                                <Search className="h-4 w-4" />
                                Aplicar
                            </button>
                            <button type="button" onClick={handleLimpiar} className={BTN_SEC} title="Volver al mes actual sin filtros">
                                <Eraser className="h-4 w-4" />
                                Limpiar
                            </button>
                        </div>
                    </form>

                    {fechaInvalida && (
                        <p className="mt-2 text-[12px] text-rose-600 dark:text-rose-400">La fecha “desde” no puede ser posterior a “hasta”.</p>
                    )}
                    {!fechaInvalida && hayFiltrosPendientes && (
                        <p className="mt-2 text-[12px] text-amber-600 dark:text-amber-400">
                            Hay cambios sin aplicar. Pulsa “Aplicar” para actualizar el reporte.
                        </p>
                    )}
                </section>

                {/* KPIs */}
                <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                    {kpis.map(({ label, valor, sub, Icono, tono, onClick }) => {
                        const contenido = (
                            <>
                                <div className="flex items-start justify-between gap-2">
                                    <p className={EYEBROW}>{label}</p>
                                    <span
                                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${KPI_ICON[tono]}`}
                                    >
                                        <Icono className="h-4 w-4" />
                                    </span>
                                </div>
                                <p className={`mt-1.5 text-xl font-semibold tabular-nums ${KPI_VALOR[tono]}`}>{valor}</p>
                                <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">{sub}</p>
                            </>
                        );
                        const base = `rounded-xl border p-4 text-left shadow-sm ${KPI_CARD[tono]}`;
                        return onClick ? (
                            <button
                                key={label}
                                type="button"
                                onClick={onClick}
                                title="Ver las ventas que el chofer no pudo entregar"
                                className={`${base} transition hover:shadow-md`}
                            >
                                {contenido}
                            </button>
                        ) : (
                            <div key={label} className={base}>
                                {contenido}
                            </div>
                        );
                    })}
                </section>

                {/* Tabla */}
                <section className={CARD}>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-blue-50/60 to-transparent px-4 dark:border-white/[0.07] dark:from-blue-500/[0.04] dark:to-transparent">
                        <div className="flex gap-4">
                            {(
                                [
                                    { id: 'productos', label: 'Productos', icon: Package, count: productos.length },
                                    { id: 'ventas', label: 'Ventas aprobadas', icon: Receipt, count: ventas.length },
                                    { id: 'rechazos', label: 'Rechazos', icon: Undo2, count: rech.cantidad },
                                ] as const
                            ).map((t) => (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => {
                                        setTab(t.id);
                                        setExpandido(null);
                                    }}
                                    className={`-mb-px inline-flex items-center gap-2 border-b-2 py-3 text-sm font-medium transition-colors ${
                                        tab === t.id
                                            ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300'
                                            : 'border-transparent text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300'
                                    }`}
                                >
                                    <t.icon className="h-4 w-4" />
                                    {t.label}
                                    <span className="rounded-full bg-blue-50 px-1.5 text-[11px] text-blue-700 tabular-nums dark:bg-blue-500/10 dark:text-blue-300">
                                        {t.count}
                                    </span>
                                </button>
                            ))}
                        </div>
                        <div className="relative w-full py-2 sm:w-72">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <input
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                placeholder={
                                    tab === 'productos'
                                        ? 'Buscar producto o código…'
                                        : tab === 'rechazos'
                                          ? 'Buscar venta, cliente, chofer o producto…'
                                          : 'Buscar folio, cliente o preventista…'
                                }
                                className={`${INPUT} pr-8 pl-8`}
                            />
                            {busqueda && (
                                <button
                                    type="button"
                                    onClick={() => setBusqueda('')}
                                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                                    aria-label="Limpiar búsqueda"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    {tab === 'productos' &&
                        (productosFiltrados.length === 0 ? (
                            <Vacio
                                icon={BarChart3}
                                titulo={q ? 'Ningún producto coincide con la búsqueda' : 'Sin productos vendidos'}
                                texto={q ? 'Prueba con otro nombre o código.' : 'No hay ventas aprobadas para los filtros seleccionados.'}
                            />
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="border-b border-slate-200 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                                        <tr>
                                            <th className="w-8" />
                                            <SortTh campo="nombre" actual={ordenProd} onSort={ordenarProd}>
                                                Producto
                                            </SortTh>
                                            <SortTh campo="cantidad" actual={ordenProd} onSort={ordenarProd} align="right">
                                                Cantidad
                                            </SortTh>
                                            {rech.cantidad > 0 && (
                                                <th
                                                    className={`${TH} text-right`}
                                                    title="Unidades de este producto en ventas que el chofer no pudo entregar"
                                                >
                                                    Rechazadas
                                                </th>
                                            )}
                                            <SortTh campo="precio" actual={ordenProd} onSort={ordenarProd} align="right">
                                                Precio prom.
                                            </SortTh>
                                            <SortTh campo="total" actual={ordenProd} onSort={ordenarProd} align="right">
                                                Total
                                            </SortTh>
                                            <th className={`${TH} w-48`} title="Porcentaje sobre el total de unidades">
                                                % unidades
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                                        {productosFiltrados.map((p) => {
                                            const abierto = expandido === p.id;
                                            const pct = unidadesTotales > 0 ? (n(p.cantidad_total) / unidadesTotales) * 100 : 0;
                                            return (
                                                <Fragment key={p.id}>
                                                    <tr
                                                        className={`cursor-pointer transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03] ${abierto ? 'bg-blue-50/50 dark:bg-white/[0.04]' : ''}`}
                                                        onClick={() => setExpandido(abierto ? null : p.id)}
                                                    >
                                                        <td className="pl-3 text-slate-400">
                                                            {abierto ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                                        </td>
                                                        <td className={TD}>
                                                            <div className="font-medium text-slate-900 dark:text-slate-100">{p.nombre}</div>
                                                            <div className="font-mono text-[11px] text-slate-500">{p.codigo || 'sin código'}</div>
                                                        </td>
                                                        <td
                                                            className={`${TD} text-right font-medium text-slate-900 tabular-nums dark:text-slate-100`}
                                                        >
                                                            <div className="text-base font-semibold">{cant(p.cantidad_total)}</div>
                                                            {n(p.cantidad_en_combos) > 0 && (
                                                                <div className="text-[11px] font-normal text-slate-500">
                                                                    {cant(p.cantidad_directa)} sueltas + {cant(p.cantidad_en_combos)} en combos
                                                                </div>
                                                            )}
                                                        </td>
                                                        {rech.cantidad > 0 && (
                                                            <td
                                                                className={`${TD} text-right tabular-nums ${rechPorProducto.get(p.id) ? 'text-rose-700 dark:text-rose-400' : 'text-slate-300 dark:text-slate-600'}`}
                                                            >
                                                                {rechPorProducto.get(p.id) ? cant(rechPorProducto.get(p.id)) : '—'}
                                                            </td>
                                                        )}
                                                        <td className={`${TD} text-right text-slate-600 tabular-nums dark:text-slate-300`}>
                                                            {bs(p.precio_promedio)}
                                                        </td>
                                                        <td className={`${TD} text-right text-slate-700 tabular-nums dark:text-slate-300`}>
                                                            {bs(p.total_venta)}
                                                        </td>
                                                        <td className={TD}>
                                                            <div className="flex items-center gap-2">
                                                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-blue-100 dark:bg-slate-800">
                                                                    <div
                                                                        className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 dark:from-blue-400 dark:to-indigo-400"
                                                                        style={{ width: `${(n(p.cantidad_total) / maxCantProd) * 100}%` }}
                                                                    />
                                                                </div>
                                                                <span className="w-12 text-right text-[12px] text-slate-500 tabular-nums">
                                                                    {pct.toFixed(1)}%
                                                                </span>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                    {abierto && (
                                                        <tr className="bg-blue-50/40 dark:bg-white/[0.02]">
                                                            <td />
                                                            <td colSpan={rech.cantidad > 0 ? 6 : 5} className="px-3 pt-1 pb-3">
                                                                <StockPeriodo p={p} />
                                                            </td>
                                                        </tr>
                                                    )}
                                                </Fragment>
                                            );
                                        })}
                                    </tbody>
                                    <tfoot className="border-t border-blue-100 bg-blue-50/50 dark:border-white/[0.07] dark:bg-white/[0.02]">
                                        <tr>
                                            <td />
                                            <td className={`${TD} text-[12px] font-medium text-slate-500 uppercase`}>
                                                {q
                                                    ? `${productosFiltrados.length} de ${productos.length} productos`
                                                    : `${productos.length} productos`}
                                            </td>
                                            <td className={`${TD} text-right font-semibold tabular-nums`}>{cant(sumaProdFiltrados.cantidad)}</td>
                                            {rech.cantidad > 0 && (
                                                <td className={`${TD} text-right font-semibold text-rose-700 tabular-nums dark:text-rose-400`}>
                                                    {cant(productosFiltrados.reduce((acc, p) => acc + (rechPorProducto.get(p.id) ?? 0), 0))}
                                                </td>
                                            )}
                                            <td />
                                            <td className={`${TD} text-right font-semibold text-blue-700 tabular-nums dark:text-blue-300`}>
                                                {bs(sumaProdFiltrados.total)}
                                            </td>
                                            <td />
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        ))}

                    {tab === 'ventas' &&
                        (ventasFiltradas.length === 0 ? (
                            <Vacio
                                icon={FileText}
                                titulo={q ? 'Ninguna venta coincide con la búsqueda' : 'Sin ventas aprobadas'}
                                texto={
                                    q ? 'Prueba con otro folio, cliente o preventista.' : 'No hay ventas aprobadas para los filtros seleccionados.'
                                }
                            />
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="border-b border-slate-200 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                                        <tr>
                                            <SortTh campo="id" actual={ordenVenta} onSort={ordenarVenta}>
                                                Venta
                                            </SortTh>
                                            <th className={TH}>Proforma</th>
                                            <SortTh campo="cliente" actual={ordenVenta} onSort={ordenarVenta}>
                                                Cliente
                                            </SortTh>
                                            <th className={TH}>Preventista</th>
                                            <SortTh campo="fecha" actual={ordenVenta} onSort={ordenarVenta}>
                                                Fecha
                                            </SortTh>
                                            <th className={TH}>Documento</th>
                                            <th className={TH}>Logística</th>
                                            <SortTh campo="total" actual={ordenVenta} onSort={ordenarVenta} align="right">
                                                Total
                                            </SortTh>
                                            <th className="w-10" />
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                                        {ventasFiltradas.map((v) => {
                                            const log = v.estado_logistica_completo;
                                            return (
                                                <tr key={v.id} className="transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03]">
                                                    <td className={TD}>
                                                        <div className="font-medium text-slate-900 dark:text-slate-100">#{v.id}</div>
                                                        {v.tipo_pago?.nombre && (
                                                            <div className="text-[11px] text-slate-500">{v.tipo_pago.nombre}</div>
                                                        )}
                                                    </td>
                                                    <td className={TD}>
                                                        <div className="text-slate-700 dark:text-slate-300">
                                                            #{v.proforma?.id ?? v.proforma_id ?? '—'}
                                                        </div>
                                                        <div className="text-[11px] text-slate-500">
                                                            {fecha(v.proforma?.fecha || v.proforma_fecha)}
                                                        </div>
                                                    </td>
                                                    <td className={TD}>
                                                        <div className="max-w-[16rem] truncate text-slate-900 dark:text-slate-100" title={v.cliente}>
                                                            {v.cliente}
                                                        </div>
                                                        {v.cliente_completo?.nit && (
                                                            <div className="text-[11px] text-slate-500">NIT {v.cliente_completo.nit}</div>
                                                        )}
                                                    </td>
                                                    <td className={TD}>
                                                        <div className="text-slate-700 dark:text-slate-200">{v.preventista || '—'}</div>
                                                        {v.usuario && v.usuario !== v.preventista && (
                                                            <div className="text-[11px] text-slate-500">Registró: {v.usuario}</div>
                                                        )}
                                                    </td>
                                                    <td className={`${TD} whitespace-nowrap text-slate-600 tabular-nums dark:text-slate-300`}>
                                                        {fecha(v.fecha)}
                                                    </td>
                                                    <td className={TD}>
                                                        <Pill tono={tonoEstado(v.estado)}>{v.estado || '—'}</Pill>
                                                    </td>
                                                    <td className={TD}>
                                                        {log ? (
                                                            <Pill tono={tonoLogistica(log.codigo, log.categoria)}>{log.nombre}</Pill>
                                                        ) : (
                                                            <span className="text-slate-400">—</span>
                                                        )}
                                                    </td>
                                                    <td
                                                        className={`${TD} text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums dark:text-slate-50`}
                                                    >
                                                        {bs(v.total)}
                                                    </td>
                                                    <td className="pr-3 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedVenta(v)}
                                                            className="rounded-md p-1.5 text-slate-400 transition hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                                                            title={v.entrega ? `Entrega ${v.entrega.numero_entrega}` : 'Detalle de entrega'}
                                                        >
                                                            <Truck className="h-4 w-4" />
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                    <tfoot className="border-t border-blue-100 bg-blue-50/50 dark:border-white/[0.07] dark:bg-white/[0.02]">
                                        <tr>
                                            <td colSpan={7} className={`${TD} text-[12px] font-medium text-slate-500 uppercase`}>
                                                {q ? `${ventasFiltradas.length} de ${ventas.length} ventas` : `${ventas.length} ventas`}
                                            </td>
                                            <td
                                                className={`${TD} text-right font-semibold whitespace-nowrap text-blue-700 tabular-nums dark:text-blue-300`}
                                            >
                                                {bs(sumaVentasFiltradas)}
                                            </td>
                                            <td />
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        ))}

                    {tab === 'rechazos' && (
                        <RechazosTabla
                            rech={rech}
                            vista={vistaRech}
                            setVista={setVistaRech}
                            ventasLista={rechVentasFiltradas}
                            productosLista={rechProductosFiltrados}
                            filtrando={!!q}
                            expandido={expandido}
                            setExpandido={setExpandido}
                        />
                    )}
                </section>
            </div>

            <OutputSelectionModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                documentoId="reporte"
                tipoDocumento="reporte-productos-vendidos"
                documentoInfo={{
                    // El modal formatea "fecha" como una sola fecha; el rango va en el título.
                    numero: `Productos vendidos · ${fecha(filtros.fecha_desde || fecha_desde)} – ${fecha(filtros.fecha_hasta || fecha_hasta)}`,
                }}
            />

            <EntregaDetallesModal isOpen={!!selectedVenta} venta={selectedVenta} onClose={() => setSelectedVenta(undefined)} />
        </AppLayout>
    );
}

// ── Subcomponentes ─────────────────────────────────────────────────────────
function Vacio({ icon: Icon, titulo, texto }: { icon: React.ComponentType<{ className?: string }>; titulo: string; texto: string }) {
    return (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="mb-3 rounded-full bg-blue-50 p-3 text-blue-600 ring-1 ring-blue-600/15 ring-inset dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/20">
                <Icon className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{titulo}</p>
            <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">{texto}</p>
        </div>
    );
}

function StockPeriodo({ p }: { p: Producto }) {
    const filas = [
        { label: 'Total', antes: p.total_anterior, despues: p.total_posterior },
        { label: 'Disponible', antes: p.disponible_anterior, despues: p.disponible_posterior },
        { label: 'Reservado', antes: p.reservado_anterior, despues: p.reservado_posterior },
    ];
    return (
        <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-white/[0.07] dark:bg-[#0f141b]">
            <p className={`${EYEBROW} mb-2`}>Stock en el período (inicio → fin)</p>
            <div className="grid gap-2 sm:grid-cols-3">
                {filas.map((f) => {
                    const delta = n(f.despues) - n(f.antes);
                    return (
                        <div key={f.label} className="rounded-md bg-blue-50/50 px-3 py-2 dark:bg-white/[0.03]">
                            <p className="text-[12px] text-slate-500">{f.label}</p>
                            <p className="mt-0.5 text-sm text-slate-900 tabular-nums dark:text-slate-100">
                                {cant(f.antes)} <span className="text-slate-400">→</span> <span className="font-semibold">{cant(f.despues)}</span>
                                {delta !== 0 && (
                                    <span className={`ml-2 text-[12px] ${delta > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                        {delta > 0 ? '+' : ''}
                                        {cant(delta)}
                                    </span>
                                )}
                            </p>
                        </div>
                    );
                })}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
                Tomado del primer y del último movimiento de inventario registrado para el producto dentro del rango (referencial).
            </p>
        </div>
    );
}

const TONO_RECHAZO: Record<TipoRechazo, Tono> = { RECHAZADO: 'rose', CLIENTE_CERRADO: 'slate', NO_CONTACTADO: 'slate' };

function RechazosTabla({
    rech,
    vista,
    setVista,
    ventasLista,
    productosLista,
    filtrando,
    expandido,
    setExpandido,
}: {
    rech: Rechazos;
    vista: 'ventas' | 'productos';
    setVista: (v: 'ventas' | 'productos') => void;
    ventasLista: VentaRechazada[];
    productosLista: Rechazos['productos'];
    filtrando: boolean;
    expandido: number | null;
    setExpandido: (id: number | null) => void;
}) {
    if (rech.cantidad === 0) {
        return <Vacio icon={Undo2} titulo="Sin rechazos" texto="El chofer entregó todas las ventas de estos filtros (o aún no las confirmó)." />;
    }
    const unidadesLista = ventasLista.reduce((acc, v) => acc + n(v.unidades), 0);
    return (
        <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2 dark:border-white/[0.07]">
                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                    Ventas que el chofer marcó como no entregadas ({rech.por_tipo.map((t) => `${t.cantidad} ${t.label.toLowerCase()}`).join(' · ')}).
                    Ya no suman en lo vendido.
                </p>
                <div className="flex gap-1.5">
                    <button type="button" className={vista === 'ventas' ? CHIP_ON : CHIP_OFF} onClick={() => setVista('ventas')}>
                        Por venta
                    </button>
                    <button type="button" className={vista === 'productos' ? CHIP_ON : CHIP_OFF} onClick={() => setVista('productos')}>
                        Por producto
                    </button>
                </div>
            </div>

            {vista === 'ventas' &&
                (ventasLista.length === 0 ? (
                    <Vacio icon={Search} titulo="Ningún rechazo coincide con la búsqueda" texto="Prueba con otra venta, cliente o producto." />
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b border-slate-200 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                                <tr>
                                    <th className="w-8" />
                                    <th className={TH}>Venta</th>
                                    <th className={TH}>Cliente</th>
                                    <th className={TH}>Preventista</th>
                                    <th className={TH}>Chofer</th>
                                    <th className={TH}>Motivo</th>
                                    <th className={`${TH} text-right`}>Unidades</th>
                                    <th className={`${TH} text-right`}>Total</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                                {ventasLista.map((v) => {
                                    const abierto = expandido === v.venta_id;
                                    return (
                                        <Fragment key={v.venta_id}>
                                            <tr
                                                className={`cursor-pointer transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03] ${abierto ? 'bg-blue-50/50 dark:bg-white/[0.04]' : ''}`}
                                                onClick={() => setExpandido(abierto ? null : v.venta_id)}
                                            >
                                                <td className="pl-3 text-slate-400">
                                                    {abierto ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                                </td>
                                                <td className={TD}>
                                                    <div className="font-medium text-slate-900 dark:text-slate-100">{v.numero}</div>
                                                    <div className="text-[11px] text-slate-500">Venta del {fecha(v.fecha_venta)}</div>
                                                </td>
                                                <td className={TD}>
                                                    <div
                                                        className="max-w-[16rem] truncate text-slate-900 dark:text-slate-100"
                                                        title={v.cliente ?? ''}
                                                    >
                                                        {v.cliente || '—'}
                                                    </div>
                                                    {v.cliente_nit && <div className="text-[11px] text-slate-500">NIT {v.cliente_nit}</div>}
                                                </td>
                                                <td className={`${TD} text-slate-700 dark:text-slate-200`}>{v.preventista || '—'}</td>
                                                <td className={TD}>
                                                    <div className="text-slate-700 dark:text-slate-200">{v.chofer || '—'}</div>
                                                    <div className="text-[11px] text-slate-500">{fecha(v.confirmado_en)}</div>
                                                </td>
                                                <td className={TD}>
                                                    <Pill tono={TONO_RECHAZO[v.tipo] ?? 'slate'}>{v.tipo_label}</Pill>
                                                    {v.motivo && <div className="mt-0.5 text-[11px] text-slate-500">{v.motivo}</div>}
                                                </td>
                                                <td
                                                    className={`${TD} text-right text-base font-semibold text-rose-700 tabular-nums dark:text-rose-400`}
                                                >
                                                    {cant(v.unidades)}
                                                </td>
                                                <td className={`${TD} text-right whitespace-nowrap text-slate-700 tabular-nums dark:text-slate-300`}>
                                                    {bs(v.total)}
                                                </td>
                                            </tr>
                                            {abierto && (
                                                <tr className="bg-blue-50/40 dark:bg-white/[0.02]">
                                                    <td />
                                                    <td colSpan={7} className="px-3 pt-1 pb-3">
                                                        <table className="w-full overflow-hidden rounded-lg border border-slate-200 bg-white text-[13px] dark:border-white/[0.07] dark:bg-[#0f141b]">
                                                            <thead className="bg-blue-50/60 dark:bg-white/[0.03]">
                                                                <tr>
                                                                    <th className={TH}>Producto no entregado</th>
                                                                    <th className={`${TH} text-right`}>Cantidad</th>
                                                                    <th className={`${TH} text-right`}>Subtotal</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                                                                {v.productos.map((p) => (
                                                                    <tr key={p.producto_id}>
                                                                        <td className="px-3 py-2">
                                                                            <div className="text-slate-800 dark:text-slate-200">{p.nombre}</div>
                                                                            {p.codigo && (
                                                                                <div className="font-mono text-[11px] text-slate-500">{p.codigo}</div>
                                                                            )}
                                                                        </td>
                                                                        <td className="px-3 py-2 text-right tabular-nums">
                                                                            <span className="font-medium text-slate-900 dark:text-slate-100">
                                                                                {cant(p.cantidad)}
                                                                            </span>
                                                                            {n(p.cantidad_en_combos) > 0 && (
                                                                                <div className="text-[11px] text-slate-500">
                                                                                    {cant(p.cantidad_en_combos)} en combo
                                                                                </div>
                                                                            )}
                                                                        </td>
                                                                        <td className="px-3 py-2 text-right text-slate-600 tabular-nums dark:text-slate-300">
                                                                            {bs(p.subtotal)}
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </td>
                                                </tr>
                                            )}
                                        </Fragment>
                                    );
                                })}
                            </tbody>
                            <tfoot className="border-t border-blue-100 bg-blue-50/50 dark:border-white/[0.07] dark:bg-white/[0.02]">
                                <tr>
                                    <td />
                                    <td colSpan={5} className={`${TD} text-[12px] font-medium text-slate-500 uppercase`}>
                                        {filtrando ? `${ventasLista.length} de ${rech.cantidad} ventas` : `${rech.cantidad} ventas sin entregar`}
                                    </td>
                                    <td className={`${TD} text-right font-semibold text-rose-700 tabular-nums dark:text-rose-400`}>
                                        {cant(unidadesLista)}
                                    </td>
                                    <td className={`${TD} text-right font-semibold whitespace-nowrap tabular-nums`}>
                                        {bs(ventasLista.reduce((acc, v) => acc + n(v.total), 0))}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                ))}

            {vista === 'productos' &&
                (productosLista.length === 0 ? (
                    <Vacio icon={Search} titulo="Ningún producto coincide con la búsqueda" texto="Prueba con otro nombre o código." />
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b border-slate-200 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                                <tr>
                                    <th className={TH}>Producto</th>
                                    <th className={`${TH} text-right`}>Unidades rechazadas</th>
                                    <th className={`${TH} text-right`}>Valor</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                                {productosLista.map((p) => (
                                    <tr key={p.id} className="transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03]">
                                        <td className={TD}>
                                            <div className="font-medium text-slate-900 dark:text-slate-100">{p.nombre}</div>
                                            <div className="font-mono text-[11px] text-slate-500">{p.codigo || 'sin código'}</div>
                                        </td>
                                        <td className={`${TD} text-right tabular-nums`}>
                                            <div className="text-base font-semibold text-rose-700 dark:text-rose-400">{cant(p.cantidad)}</div>
                                            {n(p.cantidad_en_combos) > 0 && (
                                                <div className="text-[11px] text-slate-500">
                                                    {cant(n(p.cantidad) - n(p.cantidad_en_combos))} sueltas + {cant(p.cantidad_en_combos)} en combos
                                                </div>
                                            )}
                                        </td>
                                        <td className={`${TD} text-right text-slate-700 tabular-nums dark:text-slate-300`}>{bs(p.total)}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="border-t border-blue-100 bg-blue-50/50 dark:border-white/[0.07] dark:bg-white/[0.02]">
                                <tr>
                                    <td className={`${TD} text-[12px] font-medium text-slate-500 uppercase`}>
                                        {filtrando
                                            ? `${productosLista.length} de ${rech.productos.length} productos`
                                            : `${rech.productos.length} productos`}
                                    </td>
                                    <td className={`${TD} text-right font-semibold text-rose-700 tabular-nums dark:text-rose-400`}>
                                        {cant(productosLista.reduce((acc, p) => acc + n(p.cantidad), 0))}
                                    </td>
                                    <td className={`${TD} text-right font-semibold whitespace-nowrap tabular-nums`}>
                                        {bs(productosLista.reduce((acc, p) => acc + n(p.total), 0))}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                ))}
        </div>
    );
}
