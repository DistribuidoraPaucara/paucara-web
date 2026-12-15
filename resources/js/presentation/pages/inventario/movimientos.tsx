import AppLayout from '@/layouts/app-layout';
import { ImprimirMovimientosButton } from '@/presentation/components/impresion/ImprimirMovimientosButton';
import { ImprimirProductosVendidosButton } from '@/presentation/components/impresion/ImprimirProductosVendidosButton';
import MovimientoDetallesModal from '@/presentation/components/Inventario/MovimientoDetallesModal';
import StockRecorrectorModal from '@/presentation/components/Inventario/StockRecorrectorModal';
import type { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeftRight,
    Calculator,
    CalendarRange,
    ChevronLeft,
    ChevronRight,
    Eye,
    Layers,
    Lock,
    Search,
    SlidersHorizontal,
    X,
} from 'lucide-react';
import { Fragment, useState, type ComponentProps, type FormEvent } from 'react';

type Num = number | string | null | undefined;

interface Movimiento {
    id: number;
    tipo: string;
    cantidad: Num;
    cantidad_anterior: Num;
    cantidad_posterior: Num;
    cantidad_total_anterior?: Num;
    cantidad_total_posterior?: Num;
    cantidad_disponible_anterior?: Num;
    cantidad_disponible_posterior?: Num;
    cantidad_reservada_anterior?: Num;
    cantidad_reservada_posterior?: Num;
    disponible_total_anterior?: Num;
    disponible_total_posterior?: Num;
    reservada_total_anterior?: Num;
    reservada_total_posterior?: Num;
    fecha: string;
    created_at: string;
    usuario: { id?: number; name: string; rol?: string };
    producto: { id: number | null; nombre: string; sku: string | null };
    almacen: { id: number | null; nombre: string };
    stock_producto_id: number | null;
    lote: string | null;
    numero_documento: string | null;
    referencia_tipo: string | null;
    observaciones: string | null;
    anulado: boolean;
    motivo_anulacion: string | null;
    es_conversion_aplicada?: boolean;
    cantidad_solicitada?: Num;
    unidad_venta_nombre?: string | null;
    tiene_inconsistencia?: boolean;
    inconsistencias?: string[];
    tiene_error_stock?: boolean;
    total_esperado_anterior?: Num;
    total_esperado_posterior?: Num;
}

interface Stats {
    total_movimientos: number;
    total_entradas: number;
    total_salidas: number;
    productos_afectados: number;
    unidades_entrada?: number;
    unidades_salida?: number;
    total_reservas?: number;
    total_anulados?: number;
}

interface FiltrosServidor {
    fecha_inicio?: string | null;
    fecha_fin?: string | null;
    tipo?: string | null;
    almacen_id?: number | string | null;
    producto_busqueda?: string | null;
    numero_documento?: string | null;
    observaciones?: string | null;
    anulado?: boolean | null;
    es_reversión?: boolean | null;
    referencia_tipo?: string | null;
}

interface PageProps extends InertiaPageProps {
    movimientos: {
        data: Movimiento[];
        current_page: number;
        per_page: number;
        total: number;
        last_page: number;
        from: number | null;
        to: number | null;
    };
    stats: Stats;
    filtros: FiltrosServidor;
    almacenes: { id: number; nombre: string }[];
    productosVendidosHoy?: { id: number; nombre: string; sku: string; cantidad_total: number; precio_unitario: number; subtotal: number }[];
}

interface Filtros {
    producto_busqueda: string;
    numero_documento: string;
    tipo: string;
    almacen_id: string;
    fecha_inicio: string;
    fecha_fin: string;
}

type Grupo = 'entrada' | 'salida' | 'reserva' | 'otro';

const NUM = 'font-mono tabular-nums tracking-tight';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const EYEBROW = 'text-[13px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TH = 'px-3 py-2 text-[13px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CAMPO =
    'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-base text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:ring-indigo-500/20';

const CHIP: Record<Grupo, string> = {
    entrada: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20',
    salida: 'bg-rose-50 text-rose-700 ring-rose-600/15 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/20',
    reserva: 'bg-amber-50 text-amber-700 ring-amber-600/15 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20',
    otro: 'bg-slate-100 text-slate-700 ring-slate-500/15 dark:bg-white/[0.06] dark:text-slate-300 dark:ring-white/10',
};

const TIPOS: Record<string, { label: string; grupo: Grupo }> = {
    ENTRADA_COMPRA: { label: 'Compra', grupo: 'entrada' },
    ENTRADA_AJUSTE: { label: 'Ajuste (entrada)', grupo: 'entrada' },
    ENTRADA_DEVOLUCION: { label: 'Devolución', grupo: 'entrada' },
    ENTRADA_AJUSTE_COMPRA: { label: 'Ajuste de compra', grupo: 'entrada' },
    SALIDA_VENTA: { label: 'Venta', grupo: 'salida' },
    CONSUMO_RESERVA: { label: 'Venta de proforma', grupo: 'salida' },
    SALIDA_AJUSTE: { label: 'Ajuste (salida)', grupo: 'salida' },
    SALIDA_MERMA: { label: 'Merma', grupo: 'salida' },
    AJUSTE_ASIGNACION_COMPRA: { label: 'Ajuste de compra', grupo: 'salida' },
    RESERVA_PROFORMA: { label: 'Reserva proforma', grupo: 'reserva' },
    LIBERACION_RESERVA: { label: 'Libera reserva', grupo: 'reserva' },
    TRANSFERENCIA: { label: 'Transferencia', grupo: 'otro' },
    AJUSTE: { label: 'Ajuste', grupo: 'otro' },
    AJUSTE_MASIVO: { label: 'Ajuste masivo', grupo: 'otro' },
    ANULACION_VENTA: { label: 'Anulación venta', grupo: 'otro' },
    ANULACION_COMPRA: { label: 'Anulación compra', grupo: 'otro' },
    ANULACION_PROFORMA: { label: 'Anulación proforma', grupo: 'otro' },
    ANULACION_CONSUMO_RESERVA: { label: 'Anulación consumo', grupo: 'otro' },
};
const tipoInfo = (t: string) =>
    TIPOS[t] ?? {
        label: t.replace(/_/g, ' ').toLowerCase(),
        grupo: (t.startsWith('ENTRADA') ? 'entrada' : t.startsWith('SALIDA') ? 'salida' : 'otro') as Grupo,
    };

const OPCIONES_TIPO: { grupo: string; opciones: { value: string; label: string }[] }[] = [
    {
        grupo: 'Entradas',
        opciones: [
            { value: 'ENTRADA', label: 'Todas las entradas' },
            { value: 'ENTRADA_COMPRA', label: 'Compras' },
            { value: 'ENTRADA_AJUSTE', label: 'Ajustes (entrada)' },
            { value: 'ENTRADA_DEVOLUCION', label: 'Devoluciones' },
        ],
    },
    {
        grupo: 'Salidas',
        opciones: [
            { value: 'SALIDA', label: 'Todas las salidas' },
            { value: 'SALIDA_VENTA', label: 'Ventas (incluye proformas)' },
            { value: 'SALIDA_AJUSTE', label: 'Ajustes (salida)' },
            { value: 'SALIDA_MERMA', label: 'Mermas' },
        ],
    },
    {
        grupo: 'Reservas',
        opciones: [
            { value: 'RESERVA_PROFORMA', label: 'Reservas de proforma' },
            { value: 'LIBERACION_RESERVA', label: 'Liberación de reservas' },
            { value: 'CONSUMO_RESERVA', label: 'Venta de proforma (consumo)' },
        ],
    },
    { grupo: 'Otros', opciones: [{ value: 'TRANSFERENCIA', label: 'Transferencias' }] },
];

const n = (v: Num) => {
    const x = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
    return Number.isFinite(x) ? x : 0;
};
const cant = (v: Num) => n(v).toLocaleString('es-BO', { maximumFractionDigits: 2 });
const fecha = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' });
};
const hora = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
};
const isoLocal = (d: Date) => d.toLocaleDateString('en-CA');
const hoyISO = () => isoLocal(new Date());
const haceDiasISO = (dias: number) => {
    const d = new Date();
    d.setDate(d.getDate() - dias);
    return isoLocal(d);
};
const inicioMesISO = () => {
    const d = new Date();
    return isoLocal(new Date(d.getFullYear(), d.getMonth(), 1));
};

/** Páginas a mostrar: 1 … actual-1 actual actual+1 … última */
const paginas = (actual: number, ultima: number): (number | '…')[] => {
    const set = new Set([1, ultima, actual - 1, actual, actual + 1].filter((p) => p >= 1 && p <= ultima));
    const lista = [...set].sort((a, b) => a - b);
    const res: (number | '…')[] = [];
    lista.forEach((p, i) => {
        if (i > 0 && p - lista[i - 1] > 1) res.push('…');
        res.push(p);
    });
    return res;
};

/** Total, disponible y reservado antes » después. Lo que cambió va resaltado. */
function StockCelda({ total, disp, res }: { total: [Num, Num]; disp: [Num, Num]; res: [Num, Num] }) {
    const filas = [
        { label: 'Total', v: total, color: 'text-slate-900 dark:text-slate-100', fondo: 'bg-slate-100 dark:bg-white/[0.06]' },
        { label: 'Disp.', v: disp, color: 'text-emerald-700 dark:text-emerald-300', fondo: 'bg-emerald-50 dark:bg-emerald-500/10' },
        { label: 'Res.', v: res, color: 'text-amber-700 dark:text-amber-300', fondo: 'bg-amber-50 dark:bg-amber-500/10' },
    ];
    return (
        <div className={`inline-grid grid-cols-[auto_auto_auto_auto] items-center gap-x-1.5 gap-y-0.5 ${NUM}`}>
            {filas.map((f) => {
                const cambio = Math.abs(n(f.v[1]) - n(f.v[0])) > 0.001;
                return (
                    <Fragment key={f.label}>
                        <span className="text-left font-sans text-[12px] text-slate-400 dark:text-slate-500">{f.label}</span>
                        <span
                            className={`text-right text-sm ${cambio ? 'text-slate-500 dark:text-slate-400' : 'text-slate-400 dark:text-slate-500'}`}
                        >
                            {cant(f.v[0])}
                        </span>
                        <span className="text-[12px] text-slate-300 dark:text-slate-600">»</span>
                        <span
                            className={`rounded px-1 text-right text-sm ${
                                cambio ? `font-semibold ${f.color} ${f.fondo}` : 'text-slate-400 dark:text-slate-500'
                            }`}
                        >
                            {cant(f.v[1])}
                        </span>
                    </Fragment>
                );
            })}
        </div>
    );
}

export default function MovimientosInventario() {
    const { props } = usePage<PageProps>();
    const { movimientos, stats, almacenes = [], productosVendidosHoy = [] } = props;
    const fs = props.filtros ?? {};

    const inicial: Filtros = {
        producto_busqueda: String(fs.producto_busqueda ?? ''),
        numero_documento: String(fs.numero_documento ?? ''),
        tipo: String(fs.tipo ?? ''),
        almacen_id: fs.almacen_id ? String(fs.almacen_id) : '',
        fecha_inicio: String(fs.fecha_inicio ?? hoyISO()),
        fecha_fin: String(fs.fecha_fin ?? hoyISO()),
    };
    const [filtros, setFiltros] = useState<Filtros>(inicial);
    const [porLote, setPorLote] = useState(false);
    const [detalle, setDetalle] = useState<Movimiento | null>(null);
    const [recalcularId, setRecalcularId] = useState<number | undefined>();
    const [recalcularAbierto, setRecalcularAbierto] = useState(false);

    // Filtros que llegan por URL desde otras pantallas (se conservan y se pueden quitar)
    const extras: { clave: keyof FiltrosServidor; label: string }[] = [];
    if (fs.referencia_tipo) extras.push({ clave: 'referencia_tipo', label: `Origen: ${fs.referencia_tipo}` });
    if (fs.observaciones) extras.push({ clave: 'observaciones', label: `Observación: ${fs.observaciones}` });
    if (fs.anulado != null) extras.push({ clave: 'anulado', label: fs.anulado ? 'Solo anulados' : 'Sin anulados' });
    if (fs['es_reversión']) extras.push({ clave: 'es_reversión', label: 'Solo reversiones' });

    const params = (f: Filtros, extra: Record<string, unknown> = {}, sin?: keyof FiltrosServidor) => {
        const base: Record<string, unknown> = { ...f, per_page: movimientos.per_page };
        extras.forEach((e) => {
            if (e.clave !== sin) base[e.clave] = typeof fs[e.clave] === 'boolean' ? (fs[e.clave] ? 1 : 0) : fs[e.clave];
        });
        return Object.fromEntries(Object.entries({ ...base, ...extra }).filter(([, v]) => v !== '' && v != null));
    };
    const ir = (p: Record<string, unknown>) =>
        router.get('/inventario/movimientos', p as never, { preserveState: true, preserveScroll: true, replace: true });

    const aplicar = (f: Filtros) => ir(params(f));
    const set = (campo: keyof Filtros, valor: string, aplicarYa = false) => {
        const nuevo = { ...filtros, [campo]: valor };
        setFiltros(nuevo);
        if (aplicarYa) aplicar(nuevo);
    };
    const buscar = (e: FormEvent) => {
        e.preventDefault();
        aplicar(filtros);
    };
    const rango = (desde: string, hasta: string) => {
        const nuevo = { ...filtros, fecha_inicio: desde, fecha_fin: hasta };
        setFiltros(nuevo);
        aplicar(nuevo);
    };
    const limpiar = () => {
        const vacio: Filtros = { producto_busqueda: '', numero_documento: '', tipo: '', almacen_id: '', fecha_inicio: hoyISO(), fecha_fin: hoyISO() };
        setFiltros(vacio);
        ir({ ...vacio, per_page: movimientos.per_page });
    };
    const quitarExtra = (clave: keyof FiltrosServidor) => ir(params(filtros, {}, clave));
    const pagina = (page: number) => ir(params(inicial, { page }));
    const porPagina = (per_page: number) => ir(params(inicial, { per_page, page: 1 }));

    const hayFiltros = !!inicial.producto_busqueda || !!inicial.numero_documento || !!inicial.tipo || !!inicial.almacen_id || extras.length > 0;
    const esRango = (d: string, h: string) => inicial.fecha_inicio === d && inicial.fecha_fin === h;
    const periodo =
        inicial.fecha_inicio === inicial.fecha_fin
            ? inicial.fecha_inicio === hoyISO()
                ? 'hoy'
                : `el ${fecha(inicial.fecha_inicio + 'T12:00:00')}`
            : `del ${fecha(inicial.fecha_inicio + 'T12:00:00')} al ${fecha(inicial.fecha_fin + 'T12:00:00')}`;

    const entradasU = n(stats?.unidades_entrada);
    const salidasU = n(stats?.unidades_salida);
    const neto = entradasU - salidasU;
    const kpis = [
        {
            label: 'Movimientos',
            valor: cant(stats?.total_movimientos),
            sub: `${cant(stats?.productos_afectados)} producto(s) · ${periodo}`,
            color: 'text-slate-900 dark:text-slate-100',
            borde: 'border-indigo-500',
        },
        {
            label: 'Unidades que entraron',
            valor: entradasU ? `+${cant(entradasU)}` : '0',
            sub: `${cant(stats?.total_entradas)} movimiento(s) de entrada`,
            color: 'text-emerald-600 dark:text-emerald-400',
            borde: 'border-emerald-500',
        },
        {
            label: 'Unidades que salieron',
            valor: salidasU ? `−${cant(salidasU)}` : '0',
            sub: `${cant(stats?.total_salidas)} movimiento(s) de salida`,
            color: 'text-rose-600 dark:text-rose-400',
            borde: 'border-rose-500',
        },
        {
            label: 'Diferencia neta',
            valor: neto > 0 ? `+${cant(neto)}` : neto < 0 ? `−${cant(-neto)}` : '0',
            sub: `${cant(stats?.total_reservas)} reserva(s) de proforma, no cambian el stock`,
            color: 'text-amber-600 dark:text-amber-400',
            borde: 'border-amber-500',
        },
    ];

    const filas = movimientos?.data ?? [];
    const conProblema = filas.filter((m) => m.tiene_inconsistencia).length;

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Inventario', href: '/inventario' },
                { title: 'Movimientos', href: '/inventario/movimientos' },
            ]}
        >
            <Head title="Movimientos de inventario" />
            <div className="flex flex-col gap-3 p-3 md:p-4">
                {/* Encabezado + KPIs */}
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                                <ArrowLeftRight className="h-4.5 w-4.5" />
                            </span>
                            <div>
                                <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">Movimientos de inventario</h1>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Cada entrada, salida y reserva de stock, con el stock antes y después
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <ImprimirProductosVendidosButton
                                productosVendidos={productosVendidosHoy}
                                fecha={hoyISO()}
                                className="h-9 rounded-lg text-base"
                            />
                            <ImprimirMovimientosButton
                                movimientos={filas as unknown as ComponentProps<typeof ImprimirMovimientosButton>['movimientos']}
                                filtros={params(inicial)}
                                className="h-9 rounded-lg text-base"
                            />
                            <Link
                                href="/inventario/ajuste-tabla"
                                className="inline-flex h-9 items-center gap-2 rounded-lg bg-indigo-600 px-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-indigo-700"
                            >
                                <SlidersHorizontal className="h-4 w-4" /> Ajustar stock
                            </Link>
                        </div>
                    </div>
                    <dl className="grid grid-cols-2 gap-px bg-slate-200 lg:grid-cols-4 dark:bg-white/[0.07]">
                        {kpis.map((k) => (
                            <div key={k.label} className={`border-t-2 bg-white px-4 py-3 dark:bg-[#10151c] ${k.borde}`}>
                                <dt className={EYEBROW}>{k.label}</dt>
                                <dd className={`mt-1 text-[22px] font-semibold ${NUM} ${k.color}`}>{k.valor}</dd>
                                <dd className="text-[13px] text-slate-500 first-letter:uppercase dark:text-slate-400">{k.sub}</dd>
                            </div>
                        ))}
                    </dl>
                </section>

                {/* Filtros */}
                <form onSubmit={buscar} className={`${CARD} flex flex-col gap-2 px-3 py-2.5`}>
                    <div className="flex flex-wrap items-end gap-2">
                        <div className="relative min-w-[220px] flex-1">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <input
                                type="search"
                                value={filtros.producto_busqueda}
                                onChange={(e) => set('producto_busqueda', e.target.value)}
                                placeholder="Producto: nombre, SKU, código o ID…"
                                className={`${CAMPO} w-full pl-8`}
                            />
                        </div>
                        <input
                            type="search"
                            value={filtros.numero_documento}
                            onChange={(e) => set('numero_documento', e.target.value)}
                            placeholder="N.º documento (VEN-, PRO-, AJ-…)"
                            className={`${CAMPO} w-56`}
                            aria-label="Número de documento"
                        />
                        <select value={filtros.tipo} onChange={(e) => set('tipo', e.target.value, true)} className={CAMPO} aria-label="Tipo">
                            <option value="">Todos los tipos</option>
                            {OPCIONES_TIPO.map((g) => (
                                <optgroup key={g.grupo} label={g.grupo}>
                                    {g.opciones.map((o) => (
                                        <option key={o.value} value={o.value}>
                                            {o.label}
                                        </option>
                                    ))}
                                </optgroup>
                            ))}
                        </select>
                        {almacenes.length > 1 && (
                            <select
                                value={filtros.almacen_id}
                                onChange={(e) => set('almacen_id', e.target.value, true)}
                                className={CAMPO}
                                aria-label="Almacén"
                            >
                                <option value="">Todos los almacenes</option>
                                {almacenes.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.nombre}
                                    </option>
                                ))}
                            </select>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1">
                            <CalendarRange className="h-4 w-4 text-slate-400" />
                            <input
                                type="date"
                                value={filtros.fecha_inicio}
                                onChange={(e) => set('fecha_inicio', e.target.value, true)}
                                className={CAMPO}
                                aria-label="Desde"
                            />
                            <span className="text-sm text-slate-400">–</span>
                            <input
                                type="date"
                                value={filtros.fecha_fin}
                                onChange={(e) => set('fecha_fin', e.target.value, true)}
                                className={CAMPO}
                                aria-label="Hasta"
                            />
                        </div>
                        <div className="flex items-center gap-1">
                            {[
                                { label: 'Hoy', d: hoyISO(), h: hoyISO() },
                                { label: '7 días', d: haceDiasISO(6), h: hoyISO() },
                                { label: 'Este mes', d: inicioMesISO(), h: hoyISO() },
                            ].map((r) => (
                                <button
                                    key={r.label}
                                    type="button"
                                    onClick={() => rango(r.d, r.h)}
                                    className={`h-9 rounded-lg border px-2.5 text-sm font-medium transition ${
                                        esRango(r.d, r.h)
                                            ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.05]'
                                    }`}
                                >
                                    {r.label}
                                </button>
                            ))}
                        </div>
                        <div className="ml-auto flex items-center gap-2">
                            {hayFiltros && (
                                <button
                                    type="button"
                                    onClick={limpiar}
                                    className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-base text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-white/[0.05]"
                                >
                                    <X className="h-4 w-4" /> Limpiar
                                </button>
                            )}
                            <button
                                type="submit"
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-base font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                            >
                                <Search className="h-4 w-4" /> Buscar
                            </button>
                        </div>
                    </div>
                    {extras.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2 dark:border-white/[0.05]">
                            {extras.map((e) => (
                                <span
                                    key={e.clave}
                                    className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[13px] font-medium text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300"
                                >
                                    {e.label}
                                    <button type="button" onClick={() => quitarExtra(e.clave)} aria-label={`Quitar ${e.label}`}>
                                        <X className="h-3 w-3" />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                </form>

                {/* Tabla */}
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-white/[0.07]">
                        <div className="text-sm text-slate-500 dark:text-slate-400">
                            {conProblema > 0 ? (
                                <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                                    <AlertTriangle className="h-3.5 w-3.5" /> {conProblema} movimiento(s) con datos de stock que no cuadran en esta
                                    página
                                </span>
                            ) : (
                                'Stock total = suma de todos los lotes del producto'
                            )}
                        </div>
                        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-600 select-none dark:text-slate-300">
                            <input
                                type="checkbox"
                                checked={porLote}
                                onChange={(e) => setPorLote(e.target.checked)}
                                className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600"
                            />
                            <Layers className="h-3.5 w-3.5 text-slate-400" /> Ver stock del lote
                        </label>
                    </div>

                    {filas.length ? (
                        <div className="overflow-x-auto">
                            <table className="w-full text-base">
                                <thead className="border-b border-slate-200 bg-slate-50 dark:border-white/[0.07] dark:bg-white/[0.02]">
                                    <tr>
                                        <th className={`${TH} text-left`}>Fecha</th>
                                        <th className={`${TH} text-left`}>Tipo · documento</th>
                                        <th className={`${TH} text-left`}>Producto</th>
                                        <th className={`${TH} text-right`}>Movimiento</th>
                                        <th className={`${TH} text-right`}>Stock antes » después</th>
                                        {porLote && <th className={`${TH} text-right`}>Lote antes » después</th>}
                                        <th className={`${TH} w-20`} />
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                    {filas.map((m) => {
                                        const info = tipoInfo(m.tipo);
                                        const c = n(m.cantidad);
                                        const esReserva = info.grupo === 'reserva';
                                        const lote = m.lote && m.lote !== '-' ? m.lote : null;
                                        return (
                                            <tr
                                                key={m.id}
                                                className={`align-top transition hover:bg-slate-50/70 dark:hover:bg-white/[0.02] ${m.anulado ? 'opacity-60' : ''}`}
                                            >
                                                <td className="px-3 py-2.5 whitespace-nowrap">
                                                    <div className={`text-slate-900 dark:text-slate-100 ${NUM}`}>{fecha(m.created_at)}</div>
                                                    <div className="text-[13px] text-slate-500 dark:text-slate-400">
                                                        <span className={NUM}>{hora(m.created_at)}</span> · {m.usuario?.name ?? 'Sistema'}
                                                    </div>
                                                    <div className={`text-[12px] text-slate-400 ${NUM}`}>#{m.id}</div>
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <span
                                                        className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[13px] font-medium whitespace-nowrap ring-1 ring-inset ${CHIP[info.grupo]}`}
                                                        title={m.tipo}
                                                    >
                                                        {esReserva && <Lock className="h-3 w-3" />}
                                                        {info.label}
                                                    </span>
                                                    {m.anulado && (
                                                        <span className="ml-1 rounded-md bg-slate-800 px-1.5 py-0.5 text-[12px] font-semibold text-white dark:bg-slate-200 dark:text-slate-900">
                                                            ANULADO
                                                        </span>
                                                    )}
                                                    {m.numero_documento && (
                                                        <div className={`mt-1 text-sm text-slate-600 dark:text-slate-300 ${NUM}`}>
                                                            {m.numero_documento}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <div className="font-medium text-slate-900 dark:text-slate-100">{m.producto?.nombre}</div>
                                                    <div className="text-[13px] text-slate-400">
                                                        {[
                                                            m.producto?.sku,
                                                            lote ? `Lote ${lote}` : null,
                                                            almacenes.length > 1 ? m.almacen?.nombre : null,
                                                        ]
                                                            .filter(Boolean)
                                                            .join(' · ') || 'Sin SKU'}
                                                    </div>
                                                    {m.es_conversion_aplicada && m.unidad_venta_nombre && (
                                                        <div className="text-[13px] text-indigo-600 dark:text-indigo-400">
                                                            Vendido como {cant(m.cantidad_solicitada)} {m.unidad_venta_nombre}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                                    {esReserva ? (
                                                        <>
                                                            <div className={`font-semibold text-amber-600 dark:text-amber-400 ${NUM}`}>
                                                                {cant(Math.abs(c))}
                                                            </div>
                                                            <div className="text-[12px] text-slate-400">
                                                                {m.tipo === 'LIBERACION_RESERVA' ? 'vuelve a disponible' : 'apartado, no sale'}
                                                            </div>
                                                        </>
                                                    ) : (
                                                        <div
                                                            className={`font-semibold ${NUM} ${
                                                                c > 0
                                                                    ? 'text-emerald-600 dark:text-emerald-400'
                                                                    : c < 0
                                                                      ? 'text-rose-600 dark:text-rose-400'
                                                                      : 'text-slate-400'
                                                            }`}
                                                        >
                                                            {c > 0 ? `+${cant(c)}` : c < 0 ? `−${cant(-c)}` : '0'}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                                    <StockCelda
                                                        total={[m.cantidad_total_anterior, m.cantidad_total_posterior]}
                                                        disp={[m.disponible_total_anterior, m.disponible_total_posterior]}
                                                        res={[m.reservada_total_anterior, m.reservada_total_posterior]}
                                                    />
                                                    {m.tiene_error_stock && (
                                                        <div className={`text-[12px] font-medium text-amber-600 dark:text-amber-400 ${NUM}`}>
                                                            esperado {cant(m.total_esperado_anterior)} » {cant(m.total_esperado_posterior)}
                                                        </div>
                                                    )}
                                                </td>
                                                {porLote && (
                                                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                                        <StockCelda
                                                            total={[m.cantidad_anterior, m.cantidad_posterior]}
                                                            disp={[m.cantidad_disponible_anterior, m.cantidad_disponible_posterior]}
                                                            res={[m.cantidad_reservada_anterior, m.cantidad_reservada_posterior]}
                                                        />
                                                    </td>
                                                )}
                                                <td className="px-2 py-2.5">
                                                    <div className="flex items-center justify-end gap-0.5">
                                                        {m.tiene_inconsistencia && (
                                                            <span
                                                                className="rounded-md p-1.5 text-amber-500"
                                                                title={`Revisar: ${(m.inconsistencias ?? []).join(' | ')}`}
                                                            >
                                                                <AlertTriangle className="h-4 w-4" />
                                                            </span>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => setDetalle(m)}
                                                            title="Ver detalle"
                                                            className="rounded-md p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-500/10 dark:hover:text-indigo-300"
                                                        >
                                                            <Eye className="h-4 w-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setRecalcularId(m.id);
                                                                setRecalcularAbierto(true);
                                                            }}
                                                            title="Recorrer el stock desde este movimiento"
                                                            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.06] dark:hover:text-slate-200"
                                                        >
                                                            <Calculator className="h-4 w-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-500 dark:bg-indigo-500/10">
                                <ArrowLeftRight className="h-6 w-6" />
                            </span>
                            <p className="text-base font-medium text-slate-900 dark:text-slate-100">No hay movimientos {periodo}</p>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Prueba con otro rango de fechas o quita algún filtro.</p>
                        </div>
                    )}

                    {/* Paginación */}
                    {movimientos.total > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-sm dark:border-white/[0.07]">
                            <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
                                <span>
                                    <span className={NUM}>
                                        {movimientos.from}–{movimientos.to}
                                    </span>{' '}
                                    de <span className={NUM}>{cant(movimientos.total)}</span>
                                </span>
                                <select
                                    value={movimientos.per_page}
                                    onChange={(e) => porPagina(Number(e.target.value))}
                                    className="h-7 rounded-md border border-slate-200 bg-white px-1.5 text-sm dark:border-white/[0.1] dark:bg-white/[0.03]"
                                    aria-label="Filas por página"
                                >
                                    {[15, 25, 50, 100].map((v) => (
                                        <option key={v} value={v}>
                                            {v} por página
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {movimientos.last_page > 1 && (
                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        disabled={movimientos.current_page <= 1}
                                        onClick={() => pagina(movimientos.current_page - 1)}
                                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-300 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:disabled:text-slate-600"
                                        aria-label="Anterior"
                                    >
                                        <ChevronLeft className="h-4 w-4" />
                                    </button>
                                    {paginas(movimientos.current_page, movimientos.last_page).map((p, i) =>
                                        p === '…' ? (
                                            <span key={`d${i}`} className="px-1 text-slate-400">
                                                …
                                            </span>
                                        ) : (
                                            <button
                                                key={p}
                                                type="button"
                                                onClick={() => pagina(p)}
                                                className={`flex h-7 min-w-7 items-center justify-center rounded-md px-2 ${NUM} transition ${
                                                    p === movimientos.current_page
                                                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.06]'
                                                }`}
                                            >
                                                {p}
                                            </button>
                                        ),
                                    )}
                                    <button
                                        type="button"
                                        disabled={movimientos.current_page >= movimientos.last_page}
                                        onClick={() => pagina(movimientos.current_page + 1)}
                                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-300 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:disabled:text-slate-600"
                                        aria-label="Siguiente"
                                    >
                                        <ChevronRight className="h-4 w-4" />
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </section>
            </div>

            <MovimientoDetallesModal
                isOpen={!!detalle}
                onClose={() => setDetalle(null)}
                movimiento={detalle as unknown as ComponentProps<typeof MovimientoDetallesModal>['movimiento']}
            />
            <StockRecorrectorModal
                isOpen={recalcularAbierto}
                onClose={() => {
                    setRecalcularAbierto(false);
                    setRecalcularId(undefined);
                }}
                movimientoIdInicial={recalcularId}
            />
        </AppLayout>
    );
}
