import AppLayout from '@/layouts/app-layout';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { Head, Link } from '@inertiajs/react';
import { AlertCircle, ChevronDown, ChevronRight, Download, ExternalLink, Loader2, Printer, RotateCcw, Search, Truck } from 'lucide-react';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';

/* ─── Tipos (respuesta de GET /api/choferes/{id}/entregas-reporte) ─── */
type TipoConfirmacion = 'COMPLETA' | 'DEVOLUCION_PARCIAL';

interface Filtros {
    chofer_id: number | null;
    fecha_desde: string;
    fecha_hasta: string;
}

interface ProductoDetalle {
    producto_id: number;
    nombre: string;
    sku: string;
    unidad_medida: string;
    cantidad: number;
    precio_unitario: number;
    subtotal: number;
}

interface VentaAgrupada {
    venta_id: number;
    numero_venta: string;
    cliente: { id: number; nombre: string; nit: string };
    total_venta: number;
    tipo_confirmacion: TipoConfirmacion;
    confirmado_en: string;
    monto_devuelto: number;
    productos: ProductoDetalle[];
}

interface Resumen {
    total_confirmaciones: number;
    confirmaciones_completas: number;
    devoluciones_parciales: number;
    total_ventas: number;
    total_productos: number;
    total_monetario: number;
    total_devuelto: number;
}

interface ProductoResumen {
    producto_id: number;
    nombre: string;
    sku: string;
    unidad_medida: string;
    cantidad_total: number;
    valor_total: number;
}

interface Reporte {
    chofer: { id: number; nombre: string; email: string };
    filtros: Filtros;
    resumen: Resumen;
    productos_resumen: ProductoResumen[];
    productos_por_venta: VentaAgrupada[];
}

interface Chofer {
    id: number;
    nombre: string;
    email?: string;
}

interface Props {
    choferes: Chofer[];
}

/* ─── Estilos ─── */
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const LABEL = 'mb-1 block text-[13px] font-medium text-slate-600 dark:text-slate-300';
const INPUT =
    'h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm! text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:[color-scheme:dark] dark:focus:ring-slate-800';
const BTN_SEC =
    'inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const CHIP = 'inline-flex h-7 items-center rounded-md border px-2.5 text-[12px] font-medium whitespace-nowrap transition-colors';
const CHIP_OFF = `${CHIP} border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800`;
const CHIP_ON = `${CHIP} border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900`;
const TH = 'px-3 py-2 text-left text-[12px] font-medium tracking-wider whitespace-nowrap text-slate-500 uppercase dark:text-slate-400';
const TD = 'px-3 py-2.5';

const PILL = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20',
    amber: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20',
};
const CONFIRMACION: Record<TipoConfirmacion, { tono: keyof typeof PILL; nombre: string }> = {
    COMPLETA: { tono: 'emerald', nombre: 'Completa' },
    DEVOLUCION_PARCIAL: { tono: 'amber', nombre: 'Devolución parcial' },
};

/* ─── Formato ─── */
const bs = (v: number) => `Bs ${Number(v || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cant = (v: number) => Number(v || 0).toLocaleString('es-BO', { maximumFractionDigits: 2 });
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fechaCorta = (s: string) => {
    const [y, m, d] = s.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('es-BO', { day: 'numeric', month: 'short', year: 'numeric' });
};
const iniciales = (nombre: string) =>
    nombre
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase())
        .join('');

/** Rangos rápidos en fecha local (Bolivia), nunca en UTC */
function rango(clave: 'hoy' | 'semana' | 'mes' | 'mes_pasado'): { desde: string; hasta: string } {
    const hoy = new Date();
    if (clave === 'hoy') return { desde: ymd(hoy), hasta: ymd(hoy) };
    if (clave === 'semana') {
        const lunes = new Date(hoy);
        lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
        return { desde: ymd(lunes), hasta: ymd(hoy) };
    }
    if (clave === 'mes') return { desde: ymd(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), hasta: ymd(hoy) };
    return { desde: ymd(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)), hasta: ymd(new Date(hoy.getFullYear(), hoy.getMonth(), 0)) };
}
type Contenido = 'completo' | 'ventas' | 'productos';
type Formato = 'A4' | 'TICKET_80';
const CONTENIDOS: { valor: Contenido; nombre: string; detalle: string }[] = [
    { valor: 'completo', nombre: 'Completo', detalle: 'Ventas con sus productos + resumen de productos' },
    { valor: 'ventas', nombre: 'Solo ventas', detalle: 'Una línea por venta, sin detalle' },
    { valor: 'productos', nombre: 'Solo productos', detalle: 'Resumen de productos entregados' },
];
const FORMATOS: { valor: Formato; nombre: string; detalle: string }[] = [
    { valor: 'A4', nombre: 'Hoja A4', detalle: 'Con logo y datos de la empresa' },
    { valor: 'TICKET_80', nombre: 'Ticket 80 mm', detalle: 'Para impresora térmica' },
];
const OPCION = 'flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors';
const OPCION_OFF = `${OPCION} border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/60`;
const OPCION_ON = `${OPCION} border-slate-900 bg-slate-50 dark:border-slate-300 dark:bg-slate-800/60`;

const RANGOS = [
    { clave: 'hoy', nombre: 'Hoy' },
    { clave: 'semana', nombre: 'Esta semana' },
    { clave: 'mes', nombre: 'Este mes' },
    { clave: 'mes_pasado', nombre: 'Mes pasado' },
] as const;

export default function ChoferEntregasReporte({ choferes }: Props) {
    const inicial = rango('mes');
    const [filtros, setFiltros] = useState<Filtros>({ chofer_id: null, fecha_desde: inicial.desde, fecha_hasta: inicial.hasta });
    const [reporte, setReporte] = useState<Reporte | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [tab, setTab] = useState<'ventas' | 'productos'>('ventas');
    const [expandidas, setExpandidas] = useState<Set<number>>(new Set());
    const [busqueda, setBusqueda] = useState('');
    const [imprimirOpen, setImprimirOpen] = useState(false);
    const [contenido, setContenido] = useState<Contenido>('completo');
    const [formato, setFormato] = useState<Formato>('A4');
    const [usarBusqueda, setUsarBusqueda] = useState(true);

    /** URL del PDF con exactamente los filtros de la pantalla */
    const urlImpresion = (accion: 'stream' | 'download') => {
        const p = new URLSearchParams({
            chofer_id: String(filtros.chofer_id ?? ''),
            fecha_desde: filtros.fecha_desde,
            fecha_hasta: filtros.fecha_hasta,
            contenido,
            formato,
            accion,
        });
        if (usarBusqueda && busqueda.trim()) p.set('busqueda', busqueda.trim());
        return `/logistica/reportes/chofer-entregas/imprimir?${p}`;
    };

    const rangoInvalido = filtros.fecha_desde > filtros.fecha_hasta;

    const cargar = useCallback(async (f: Filtros) => {
        if (!f.chofer_id || f.fecha_desde > f.fecha_hasta) return;
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams({ fecha_desde: f.fecha_desde, fecha_hasta: f.fecha_hasta });
            const response = await fetch(`/api/choferes/${f.chofer_id}/entregas-reporte?${params}`, { headers: { Accept: 'application/json' } });
            const data = await response.json().catch(() => null);
            if (!response.ok || !data?.success) throw new Error(data?.message || 'No se pudo obtener el reporte');
            setReporte(data.data);
            setExpandidas(new Set());
        } catch (err) {
            setReporte(null);
            setError(err instanceof Error ? err.message : 'No se pudo obtener el reporte');
        } finally {
            setLoading(false);
        }
    }, []);

    // Se recalcula solo al cambiar chofer o fechas
    useEffect(() => {
        cargar(filtros);
    }, [filtros, cargar]);

    const limpiar = () => {
        const r = rango('mes');
        setFiltros({ chofer_id: null, fecha_desde: r.desde, fecha_hasta: r.hasta });
        setReporte(null);
        setError(null);
        setBusqueda('');
    };

    const toggle = (id: number) =>
        setExpandidas((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const rangoActivo = RANGOS.find((r) => {
        const x = rango(r.clave);
        return x.desde === filtros.fecha_desde && x.hasta === filtros.fecha_hasta;
    })?.clave;

    /* ─── Derivados ─── */
    const ventas = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        const lista = reporte?.productos_por_venta ?? [];
        if (!q) return lista;
        return lista.filter(
            (v) =>
                v.numero_venta?.toLowerCase().includes(q) ||
                v.cliente?.nombre?.toLowerCase().includes(q) ||
                String(v.cliente?.nit ?? '').includes(q) ||
                v.productos.some((p) => p.nombre?.toLowerCase().includes(q)),
        );
    }, [reporte, busqueda]);

    const productos = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        const lista = [...(reporte?.productos_resumen ?? [])].sort((a, b) => b.valor_total - a.valor_total);
        if (!q) return lista;
        return lista.filter((p) => p.nombre?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q));
    }, [reporte, busqueda]);

    const totales = useMemo(() => {
        const lista = reporte?.productos_resumen ?? [];
        return {
            unidades: lista.reduce((s, p) => s + Number(p.cantidad_total || 0), 0),
            neto: lista.reduce((s, p) => s + Number(p.valor_total || 0), 0),
            // La barra se escala contra el producto de mayor valor para que se lea aunque haya muchos productos
            maxValor: lista.reduce((m, p) => Math.max(m, Number(p.valor_total || 0)), 0),
        };
    }, [reporte]);

    const choferSel = choferes.find((c) => c.id === filtros.chofer_id);
    const r = reporte?.resumen;

    return (
        <AppLayout breadcrumbs={[{ title: 'Logística', href: '#' }, { title: 'Entregas por chofer', href: '#' }]}>
            <Head title="Reporte de entregas por chofer" />

            <div className="flex flex-1 flex-col gap-4 bg-slate-50/60 p-4 md:p-6 dark:bg-slate-950">
                {/* Encabezado */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <div className={EYEBROW}>Logística · Reportes</div>
                        <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Entregas por chofer</h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                            Ventas que el chofer confirmó como entregadas (completas o con devolución parcial) y los productos que entregó.
                        </p>
                    </div>
                    {reporte && (
                        <button type="button" className={BTN_SEC} onClick={() => setImprimirOpen(true)} disabled={loading}>
                            <Printer className="h-4 w-4" />
                            Imprimir
                        </button>
                    )}
                </div>

                {/* Filtros */}
                <section className={`${CARD} p-4 print:hidden`}>
                    <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
                        <div>
                            <label className={LABEL} htmlFor="rep-chofer">
                                Chofer
                            </label>
                            <select
                                id="rep-chofer"
                                value={filtros.chofer_id ?? ''}
                                onChange={(e) => setFiltros({ ...filtros, chofer_id: e.target.value ? Number(e.target.value) : null })}
                                className={INPUT}
                            >
                                <option value="">Selecciona un chofer…</option>
                                {choferes.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.nombre}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={LABEL} htmlFor="rep-desde">
                                Desde
                            </label>
                            <input
                                id="rep-desde"
                                type="date"
                                value={filtros.fecha_desde}
                                max={filtros.fecha_hasta}
                                onChange={(e) => e.target.value && setFiltros({ ...filtros, fecha_desde: e.target.value })}
                                className={INPUT}
                            />
                        </div>
                        <div>
                            <label className={LABEL} htmlFor="rep-hasta">
                                Hasta
                            </label>
                            <input
                                id="rep-hasta"
                                type="date"
                                value={filtros.fecha_hasta}
                                min={filtros.fecha_desde}
                                onChange={(e) => e.target.value && setFiltros({ ...filtros, fecha_hasta: e.target.value })}
                                className={INPUT}
                            />
                        </div>
                        <button type="button" className={BTN_SEC} onClick={limpiar} disabled={!filtros.chofer_id && rangoActivo === 'mes'}>
                            <RotateCcw className="h-4 w-4" />
                            Limpiar
                        </button>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-[12px] text-slate-500 dark:text-slate-400">Periodo:</span>
                        {RANGOS.map((x) => (
                            <button
                                key={x.clave}
                                type="button"
                                className={rangoActivo === x.clave ? CHIP_ON : CHIP_OFF}
                                onClick={() => {
                                    const v = rango(x.clave);
                                    setFiltros({ ...filtros, fecha_desde: v.desde, fecha_hasta: v.hasta });
                                }}
                            >
                                {x.nombre}
                            </button>
                        ))}
                        {rangoInvalido && <span className="ml-2 text-[12px] text-rose-600 dark:text-rose-400">La fecha "desde" es posterior a "hasta".</span>}
                    </div>
                </section>

                {error && (
                    <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        {error}
                        <button type="button" className="ml-auto font-medium underline" onClick={() => cargar(filtros)}>
                            Reintentar
                        </button>
                    </div>
                )}

                {/* Sin chofer */}
                {!filtros.chofer_id && (
                    <div className={`${CARD} flex flex-col items-center justify-center gap-2 px-6 py-14 text-center`}>
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
                            <Truck className="h-5 w-5 text-slate-500" />
                        </div>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Elige un chofer para ver sus entregas</p>
                        <p className="text-[13px] text-slate-500 dark:text-slate-400">
                            {choferes.length} {choferes.length === 1 ? 'chofer activo' : 'choferes activos'} · el reporte se actualiza al cambiar el periodo.
                        </p>
                    </div>
                )}

                {filtros.chofer_id && loading && !reporte && (
                    <div className={`${CARD} flex items-center justify-center gap-2 py-14 text-sm text-slate-500 dark:text-slate-400`}>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Generando reporte…
                    </div>
                )}

                {reporte && r && (
                    <div className={`flex flex-col gap-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
                        {/* Chofer y periodo */}
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
                                {iniciales(reporte.chofer.nombre || choferSel?.nombre || '?')}
                            </div>
                            <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-slate-100">{reporte.chofer.nombre}</div>
                                <div className="text-[13px] text-slate-500 dark:text-slate-400">
                                    {fechaCorta(reporte.filtros.fecha_desde)}
                                    {reporte.filtros.fecha_hasta !== reporte.filtros.fecha_desde && ` – ${fechaCorta(reporte.filtros.fecha_hasta)}`}
                                    {reporte.chofer.email && ` · ${reporte.chofer.email}`}
                                </div>
                            </div>
                            {loading && <Loader2 className="ml-auto h-4 w-4 animate-spin text-slate-400" />}
                        </div>

                        {/* KPIs */}
                        <div className="grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
                            <div className="bg-white p-4 dark:bg-slate-900">
                                <div className={EYEBROW}>Ventas entregadas</div>
                                <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-50">{r.total_confirmaciones}</div>
                                <div className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">
                                    <span className="text-emerald-700 dark:text-emerald-300">{r.confirmaciones_completas} completas</span>
                                    {' · '}
                                    <span className={r.devoluciones_parciales > 0 ? 'text-amber-700 dark:text-amber-300' : ''}>
                                        {r.devoluciones_parciales} con devolución
                                    </span>
                                </div>
                            </div>
                            <div className="bg-white p-4 dark:bg-slate-900">
                                <div className={EYEBROW}>Total vendido</div>
                                <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-50">{bs(r.total_monetario)}</div>
                                <div className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">Suma de las ventas confirmadas</div>
                            </div>
                            <div className="bg-white p-4 dark:bg-slate-900">
                                <div className={EYEBROW}>Devuelto</div>
                                <div
                                    className={`mt-1 text-2xl font-semibold tabular-nums ${r.total_devuelto > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-slate-50'}`}
                                >
                                    {bs(r.total_devuelto)}
                                </div>
                                <div className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">
                                    {r.total_monetario > 0 ? `${((r.total_devuelto / r.total_monetario) * 100).toFixed(1)}% de lo vendido` : '—'}
                                </div>
                            </div>
                            <div className="bg-white p-4 dark:bg-slate-900">
                                <div className={EYEBROW}>Neto entregado</div>
                                <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-50">{bs(totales.neto)}</div>
                                <div className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">
                                    {cant(totales.unidades)} unidades · {reporte.productos_resumen.length} productos
                                </div>
                            </div>
                        </div>

                        {/* Tabla */}
                        <section className={`${CARD} overflow-hidden`}>
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 dark:border-slate-800">
                                <div className="flex gap-4">
                                    {(
                                        [
                                            ['ventas', 'Ventas', reporte.productos_por_venta.length],
                                            ['productos', 'Productos', reporte.productos_resumen.length],
                                        ] as const
                                    ).map(([k, nombre, n]) => (
                                        <button
                                            key={k}
                                            type="button"
                                            onClick={() => setTab(k)}
                                            className={`-mb-px border-b-2 py-3 text-sm font-medium transition-colors ${
                                                tab === k
                                                    ? 'border-slate-900 text-slate-900 dark:border-slate-100 dark:text-slate-100'
                                                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                                            }`}
                                        >
                                            {nombre}
                                            <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                                                {n}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                                <div className="relative w-full py-2 sm:w-64 print:hidden">
                                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="search"
                                        value={busqueda}
                                        onChange={(e) => setBusqueda(e.target.value)}
                                        placeholder={tab === 'ventas' ? 'Venta, cliente, NIT o producto…' : 'Producto o SKU…'}
                                        className={`${INPUT} h-8 pl-8`}
                                    />
                                </div>
                            </div>

                            {tab === 'ventas' &&
                                (reporte.productos_por_venta.length === 0 ? (
                                    <div className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                                        Este chofer no confirmó entregas en el periodo.
                                    </div>
                                ) : ventas.length === 0 ? (
                                    <div className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">Ninguna venta coincide con “{busqueda}”.</div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-sm">
                                            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60">
                                                <tr>
                                                    <th className={`${TH} w-8`} />
                                                    <th className={TH}>Venta</th>
                                                    <th className={TH}>Cliente</th>
                                                    <th className={TH}>Confirmada</th>
                                                    <th className={TH}>Resultado</th>
                                                    <th className={`${TH} text-right`}>Productos</th>
                                                    <th className={`${TH} text-right`}>Devuelto</th>
                                                    <th className={`${TH} text-right`}>Total venta</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {ventas.map((v) => {
                                                    const abierta = expandidas.has(v.venta_id);
                                                    const conf = CONFIRMACION[v.tipo_confirmacion] ?? CONFIRMACION.COMPLETA;
                                                    const fecha = new Date(v.confirmado_en);
                                                    return (
                                                        <Fragment key={v.venta_id}>
                                                            <tr
                                                                className={`cursor-pointer transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${abierta ? 'bg-slate-50/70 dark:bg-slate-800/40' : ''}`}
                                                                onClick={() => toggle(v.venta_id)}
                                                            >
                                                                <td className={`${TD} text-slate-400`}>
                                                                    {abierta ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                                                </td>
                                                                <td className={TD}>
                                                                    <Link
                                                                        href={`/ventas/${v.venta_id}`}
                                                                        onClick={(e) => e.stopPropagation()}
                                                                        className="font-medium text-slate-900 hover:underline dark:text-slate-100"
                                                                    >
                                                                        {v.numero_venta}
                                                                    </Link>
                                                                </td>
                                                                <td className={TD}>
                                                                    <div className="font-medium text-slate-800 dark:text-slate-200">{v.cliente?.nombre || '—'}</div>
                                                                    {v.cliente?.nit && <div className="text-[12px] text-slate-500">NIT {v.cliente.nit}</div>}
                                                                </td>
                                                                <td className={`${TD} whitespace-nowrap`}>
                                                                    <div className="text-slate-700 dark:text-slate-300">
                                                                        {fecha.toLocaleDateString('es-BO', { day: 'numeric', month: 'short' })}
                                                                    </div>
                                                                    <div className="text-[12px] text-slate-500">
                                                                        {fecha.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}
                                                                    </div>
                                                                </td>
                                                                <td className={TD}>
                                                                    <span
                                                                        className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${PILL[conf.tono]}`}
                                                                    >
                                                                        {conf.nombre}
                                                                    </span>
                                                                </td>
                                                                <td className={`${TD} text-right text-slate-600 tabular-nums dark:text-slate-300`}>{v.productos.length}</td>
                                                                <td
                                                                    className={`${TD} text-right tabular-nums ${v.monto_devuelto > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-400'}`}
                                                                >
                                                                    {v.monto_devuelto > 0 ? bs(v.monto_devuelto) : '—'}
                                                                </td>
                                                                <td className={`${TD} text-right font-medium text-slate-900 tabular-nums dark:text-slate-100`}>
                                                                    {bs(v.total_venta)}
                                                                </td>
                                                            </tr>
                                                            {abierta && (
                                                                <tr className="bg-slate-50/70 dark:bg-slate-900/50">
                                                                    <td />
                                                                    <td colSpan={7} className="px-3 pt-1 pb-3">
                                                                        <table className="w-full overflow-hidden rounded-lg border border-slate-200 bg-white text-[13px] dark:border-slate-800 dark:bg-slate-900">
                                                                            <thead className="bg-slate-50 dark:bg-slate-900/60">
                                                                                <tr>
                                                                                    <th className={TH}>Producto entregado</th>
                                                                                    <th className={`${TH} text-right`}>Cantidad</th>
                                                                                    <th className={`${TH} text-right`}>P. unit.</th>
                                                                                    <th className={`${TH} text-right`}>Subtotal</th>
                                                                                </tr>
                                                                            </thead>
                                                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                                                {v.productos.map((p, i) => (
                                                                                    <tr key={`${p.producto_id}-${i}`}>
                                                                                        <td className="px-3 py-2">
                                                                                            <div className="text-slate-800 dark:text-slate-200">{p.nombre}</div>
                                                                                            <div className="text-[11px] text-slate-500">
                                                                                                {[p.sku, p.unidad_medida].filter(Boolean).join(' · ')}
                                                                                            </div>
                                                                                        </td>
                                                                                        <td className="px-3 py-2 text-right text-slate-700 tabular-nums dark:text-slate-300">
                                                                                            {cant(p.cantidad)}
                                                                                        </td>
                                                                                        <td className="px-3 py-2 text-right text-slate-500 tabular-nums">{bs(p.precio_unitario)}</td>
                                                                                        <td className="px-3 py-2 text-right font-medium text-slate-900 tabular-nums dark:text-slate-100">
                                                                                            {bs(p.subtotal)}
                                                                                        </td>
                                                                                    </tr>
                                                                                ))}
                                                                            </tbody>
                                                                        </table>
                                                                        {v.monto_devuelto > 0 && (
                                                                            <p className="mt-2 text-right text-[12px] text-amber-700 dark:text-amber-300">
                                                                                El cliente devolvió {bs(v.monto_devuelto)}; las cantidades ya descuentan lo devuelto.
                                                                            </p>
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            )}
                                                        </Fragment>
                                                    );
                                                })}
                                            </tbody>
                                            {!busqueda && (
                                                <tfoot className="border-t border-slate-200 bg-slate-50 text-sm font-medium dark:border-slate-800 dark:bg-slate-900/60">
                                                    <tr>
                                                        <td colSpan={6} className="px-3 py-2 text-slate-600 dark:text-slate-300">
                                                            Total · {r.total_confirmaciones} ventas
                                                        </td>
                                                        <td className="px-3 py-2 text-right text-amber-700 tabular-nums dark:text-amber-300">{bs(r.total_devuelto)}</td>
                                                        <td className="px-3 py-2 text-right text-slate-900 tabular-nums dark:text-slate-100">{bs(r.total_monetario)}</td>
                                                    </tr>
                                                </tfoot>
                                            )}
                                        </table>
                                    </div>
                                ))}

                            {tab === 'productos' &&
                                (reporte.productos_resumen.length === 0 ? (
                                    <div className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">Sin productos entregados en el periodo.</div>
                                ) : productos.length === 0 ? (
                                    <div className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">Ningún producto coincide con “{busqueda}”.</div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-sm">
                                            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60">
                                                <tr>
                                                    <th className={`${TH} w-10`}>#</th>
                                                    <th className={TH}>Producto</th>
                                                    <th className={`${TH} text-right`}>Cantidad</th>
                                                    <th className={TH}>Unidad</th>
                                                    <th className={`${TH} text-right`}>Valor</th>
                                                    <th className={`${TH} w-40`}>Participación</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {productos.map((p, i) => {
                                                    const pct = totales.neto > 0 ? (p.valor_total / totales.neto) * 100 : 0;
                                                    return (
                                                        <tr key={p.producto_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                                            <td className={`${TD} text-slate-400 tabular-nums`}>{i + 1}</td>
                                                            <td className={TD}>
                                                                <div className="font-medium text-slate-800 dark:text-slate-200">{p.nombre}</div>
                                                                {p.sku && <div className="text-[12px] text-slate-500">{p.sku}</div>}
                                                            </td>
                                                            <td className={`${TD} text-right font-medium text-slate-900 tabular-nums dark:text-slate-100`}>
                                                                {cant(p.cantidad_total)}
                                                            </td>
                                                            <td className={`${TD} text-slate-500`}>{p.unidad_medida || '—'}</td>
                                                            <td className={`${TD} text-right font-medium text-slate-900 tabular-nums dark:text-slate-100`}>
                                                                {bs(p.valor_total)}
                                                            </td>
                                                            <td className={TD}>
                                                                <div className="flex items-center gap-2">
                                                                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                                        <div className="h-full rounded-full bg-slate-700 dark:bg-slate-300" style={{ width: `${totales.maxValor > 0 ? (p.valor_total / totales.maxValor) * 100 : 0}%` }} />
                                                                    </div>
                                                                    <span className="w-11 text-right text-[12px] text-slate-500 tabular-nums">{pct.toFixed(1)}%</span>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                            {!busqueda && (
                                                <tfoot className="border-t border-slate-200 bg-slate-50 text-sm font-medium dark:border-slate-800 dark:bg-slate-900/60">
                                                    <tr>
                                                        <td colSpan={2} className="px-3 py-2 text-slate-600 dark:text-slate-300">
                                                            Total
                                                        </td>
                                                        <td className="px-3 py-2 text-right text-slate-900 tabular-nums dark:text-slate-100">{cant(totales.unidades)}</td>
                                                        <td />
                                                        <td className="px-3 py-2 text-right text-slate-900 tabular-nums dark:text-slate-100">{bs(totales.neto)}</td>
                                                        <td />
                                                    </tr>
                                                </tfoot>
                                            )}
                                        </table>
                                    </div>
                                ))}
                        </section>
                    </div>
                )}
            </div>
            {/* Impresión: PDF generado en el servidor con los mismos filtros */}
            <Dialog open={imprimirOpen} onOpenChange={setImprimirOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Imprimir reporte</DialogTitle>
                        <DialogDescription>
                            {choferSel?.nombre ?? reporte?.chofer.nombre} · {fechaCorta(filtros.fecha_desde)}
                            {filtros.fecha_hasta !== filtros.fecha_desde && ` – ${fechaCorta(filtros.fecha_hasta)}`}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        <div>
                            <div className={`${EYEBROW} mb-1.5`}>Contenido</div>
                            <div className="grid gap-1.5">
                                {CONTENIDOS.map((o) => (
                                    <label key={o.valor} className={contenido === o.valor ? OPCION_ON : OPCION_OFF}>
                                        <input
                                            type="radio"
                                            name="rep-contenido"
                                            className="mt-0.5 accent-slate-900 dark:accent-slate-100"
                                            checked={contenido === o.valor}
                                            onChange={() => setContenido(o.valor)}
                                        />
                                        <span>
                                            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">{o.nombre}</span>
                                            <span className="block text-[12px] text-slate-500 dark:text-slate-400">{o.detalle}</span>
                                        </span>
                                    </label>
                                ))}
                            </div>
                        </div>

                        <div>
                            <div className={`${EYEBROW} mb-1.5`}>Formato</div>
                            <div className="grid grid-cols-2 gap-1.5">
                                {FORMATOS.map((o) => (
                                    <label key={o.valor} className={formato === o.valor ? OPCION_ON : OPCION_OFF}>
                                        <input
                                            type="radio"
                                            name="rep-formato"
                                            className="mt-0.5 accent-slate-900 dark:accent-slate-100"
                                            checked={formato === o.valor}
                                            onChange={() => setFormato(o.valor)}
                                        />
                                        <span>
                                            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">{o.nombre}</span>
                                            <span className="block text-[12px] text-slate-500 dark:text-slate-400">{o.detalle}</span>
                                        </span>
                                    </label>
                                ))}
                            </div>
                        </div>

                        {busqueda.trim() && (
                            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                                <input
                                    type="checkbox"
                                    className="accent-slate-900 dark:accent-slate-100"
                                    checked={usarBusqueda}
                                    onChange={(e) => setUsarBusqueda(e.target.checked)}
                                />
                                Aplicar la búsqueda “{busqueda.trim()}”
                            </label>
                        )}
                    </div>

                    <div className="flex justify-end gap-2 pt-1">
                        <a href={urlImpresion('download')} className={BTN_SEC} onClick={() => setImprimirOpen(false)}>
                            <Download className="h-4 w-4" />
                            Descargar
                        </a>
                        <a
                            href={urlImpresion('stream')}
                            target="_blank"
                            rel="noopener"
                            onClick={() => setImprimirOpen(false)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300"
                        >
                            <ExternalLink className="h-4 w-4" />
                            Ver PDF
                        </a>
                    </div>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}
