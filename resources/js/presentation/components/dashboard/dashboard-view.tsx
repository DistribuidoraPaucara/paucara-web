/**
 * Vista compartida de Dashboard
 * Estilo: Enterprise Minimal + Bento + Data-Dense
 * Usada por /dashboard y /admin/dashboard para que ambos sean idénticos.
 */

import AppLayout from '@/layouts/app-layout';
import { type BreadcrumbItem } from '@/types';
import { Head, router } from '@inertiajs/react';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import {
    AlertCircle,
    ArrowDownRight,
    ArrowUpRight,
    ChevronLeft,
    ChevronRight,
    DollarSign,
    FileText,
    LayoutDashboard,
    Filter,
    Loader2,
    Package,
    ShoppingCart,
    Users,
    Wallet,
    type LucideIcon,
} from 'lucide-react';

import { ChartWrapper } from '@/presentation/components/dashboard/chart-wrapper';
import { AlertasStock } from '@/presentation/components/dashboard/alertas-stock';
import { ProductosMasVendidos } from '@/presentation/components/dashboard/productos-mas-vendidos';
import { PeriodSelector } from '@/presentation/components/dashboard/period-selector';
import CalendarioVencimientosGrid from '@/presentation/components/admin/calendario-vencimientos-grid';
import FiltrosVencimientos, { TIPOS_VENCIMIENTO_POR_DEFECTO } from '@/presentation/components/admin/filtros-vencimientos';

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

export interface DashboardData {
    metricas: {
        ventas: { total: number; cantidad: number; promedio: number; cambio_porcentual: number };
        compras: { total: number; cantidad: number; promedio: number; cambio_porcentual: number };
        inventario: { total_productos: number; stock_total: number; valor_inventario: number; productos_sin_stock: number };
        caja: { ingresos: number; egresos: number; saldo: number; total_movimientos: number };
        clientes: { total: number; nuevos: number; activos: number; con_credito: number };
        proformas: { total: number; aprobadas: number; pendientes: number; tasa_aprobacion: number };
    };
    graficoVentas: {
        labels: string[];
        datasets: Array<{
            label: string;
            data: number[];
            backgroundColor: string;
            borderColor: string;
            tension?: number;
            yAxisID?: string;
        }>;
    };
    productosMasVendidos: Array<{ nombre: string; total_vendido: number; ingresos_total: number }>;
    alertasStock: {
        stock_bajo: number;
        stock_critico: number;
        productos_afectados: Array<{
            producto: string;
            almacen: string;
            cantidad_actual: number;
            stock_minimo: number;
        }>;
    };
    ventasPorCanal: Record<string, { total: number; monto: number }>;
    cuentasVencidas?: Array<{
        id: number;
        cliente_nombre: string;
        saldo_pendiente: number;
        dias_vencido: number;
        fecha_vencimiento: string;
        referencia_documento: string;
        estado: string;
    }>;
    totalCuentasVencidas?: number;
    totalMontoVencido?: number;
    periodo: string;
    titulo: string;
    descripcion: string;
}

interface DashboardViewProps extends DashboardData {
    breadcrumbs: BreadcrumbItem[];
    /** Ruta usada al cambiar el período (p. ej. '/dashboard'). */
    basePath: string;
    headTitle: string;
    tituloPorDefecto: string;
    descripcionPorDefecto: string;
}

type Vencimiento = ComponentProps<typeof CalendarioVencimientosGrid>['vencimientos'][number];
type FiltrosState = { tipo: string[]; estado: string[]; busqueda: string };

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const num = (v: unknown): number => {
    const n = typeof v === 'string' ? parseFloat(v) : Number(v);
    return Number.isFinite(n) ? n : 0;
};

const fmtBs = (v: unknown, decimales = 2) =>
    `Bs ${num(v).toLocaleString('es-BO', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })}`;

const fmtNum = (v: unknown) => num(v).toLocaleString('es-BO', { maximumFractionDigits: 2 });

const fmtPct = (v: unknown) => `${num(v).toLocaleString('es-BO', { maximumFractionDigits: 1 })}%`;

/** Mes actual en hora local como 'YYYY-MM'. */
const mesActual = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** Desplaza un 'YYYY-MM' n meses sin pasar por UTC (evita saltos de mes por zona horaria). */
const desplazarMes = (mes: string, delta: number) => {
    const [y, m] = mes.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const etiquetaMes = (mes: string) => {
    const [y, m] = mes.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
};

// Colores de tono medio: visibles tanto en fondo blanco como en slate-900 (modo oscuro).
const PALETA_CANALES = ['#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#f43f5e', '#64748b'];

/* ------------------------------------------------------------------ */
/* Átomos de UI                                                        */
/* ------------------------------------------------------------------ */

const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const NUM = 'font-mono tracking-tight tabular-nums';

/**
 * Color de cada KPI (el mismo significado que en el resto del sistema):
 * ventas azul, compras naranja (egreso), caja verde, inventario índigo (productos), clientes violeta, proformas cian.
 */
const TONO_KPI = {
    blue: { franja: 'shadow-[inset_0_2px_0_0_#3b82f6]', fondo: 'to-blue-50/60', icono: 'bg-blue-50 text-blue-600 ring-blue-600/15 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25', valor: 'text-blue-700 dark:text-blue-300' },
    orange: { franja: 'shadow-[inset_0_2px_0_0_#f97316]', fondo: 'to-orange-50/60', icono: 'bg-orange-50 text-orange-600 ring-orange-600/15 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-400/25', valor: 'text-orange-700 dark:text-orange-300' },
    emerald: { franja: 'shadow-[inset_0_2px_0_0_#10b981]', fondo: 'to-emerald-50/60', icono: 'bg-emerald-50 text-emerald-600 ring-emerald-600/15 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25', valor: 'text-emerald-700 dark:text-emerald-300' },
    indigo: { franja: 'shadow-[inset_0_2px_0_0_#6366f1]', fondo: 'to-indigo-50/60', icono: 'bg-indigo-50 text-indigo-600 ring-indigo-600/15 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-400/25', valor: 'text-indigo-700 dark:text-indigo-300' },
    violet: { franja: 'shadow-[inset_0_2px_0_0_#8b5cf6]', fondo: 'to-violet-50/60', icono: 'bg-violet-50 text-violet-600 ring-violet-600/15 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25', valor: 'text-violet-700 dark:text-violet-300' },
    cyan: { franja: 'shadow-[inset_0_2px_0_0_#06b6d4]', fondo: 'to-cyan-50/60', icono: 'bg-cyan-50 text-cyan-600 ring-cyan-600/15 dark:bg-cyan-500/15 dark:text-cyan-300 dark:ring-cyan-400/25', valor: 'text-cyan-700 dark:text-cyan-300' },
} as const;
const BTN_GHOST =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

function Delta({ valor, invertir = false }: { valor: number; invertir?: boolean }) {
    const positivo = valor > 0;
    const neutro = valor === 0;
    const bueno = invertir ? !positivo : positivo;
    const tono = neutro
        ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
        : bueno
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
          : 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300';
    const Icon = positivo ? ArrowUpRight : ArrowDownRight;

    return (
        <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${tono}`}>
            {!neutro && <Icon className="h-3 w-3" />}
            {valor > 0 ? '+' : ''}
            {fmtPct(valor)}
        </span>
    );
}

interface KpiProps {
    label: string;
    icon: LucideIcon;
    valor: string;
    delta?: ReactNode;
    stats: Array<{ label: string; valor: string; tono?: string }>;
    loading?: boolean;
    tono: keyof typeof TONO_KPI;
}

function Kpi({ label, icon: Icon, valor, delta, stats, loading, tono }: KpiProps) {
    const t = TONO_KPI[tono];
    return (
        <div className={`flex flex-col justify-between gap-3 bg-gradient-to-b from-white p-4 dark:from-slate-900 dark:to-slate-900 ${t.fondo} ${t.franja}`}>
            <div className="flex items-center justify-between">
                <p className={EYEBROW}>{label}</p>
                <span className={`flex h-6 w-6 items-center justify-center rounded-md ring-1 ring-inset ${t.icono}`}>
                    <Icon className="h-3.5 w-3.5" />
                </span>
            </div>

            {loading ? (
                <div className="h-7 w-28 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
            ) : (
                <div className="flex flex-wrap items-baseline gap-2">
                    <p className={`text-xl font-semibold ${NUM} ${t.valor}`}>{valor}</p>
                    {delta}
                </div>
            )}

            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-slate-100 pt-2 dark:border-slate-800">
                {stats.map((s) => (
                    <div key={s.label} className="min-w-0">
                        <dt className="truncate text-[10px] uppercase tracking-wide text-slate-400 dark:text-slate-500">{s.label}</dt>
                        <dd className={`truncate text-xs font-medium ${NUM} ${s.tono ?? 'text-slate-700 dark:text-slate-300'}`}>{s.valor}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

function SectionHeader({ titulo, subtitulo, acciones }: { titulo: string; subtitulo?: string; acciones?: ReactNode }) {
    return (
        <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{titulo}</h2>
                {subtitulo && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitulo}</p>}
            </div>
            {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Vista                                                               */
/* ------------------------------------------------------------------ */

export function DashboardView({
    breadcrumbs,
    basePath,
    headTitle,
    tituloPorDefecto,
    descripcionPorDefecto,
    metricas,
    graficoVentas,
    productosMasVendidos,
    alertasStock,
    ventasPorCanal,
    cuentasVencidas = [],
    totalCuentasVencidas = 0,
    totalMontoVencido = 0,
    periodo: initialPeriodo = 'mes_actual',
    titulo,
    descripcion,
}: DashboardViewProps) {
    const [periodo, setPeriodo] = useState(initialPeriodo);
    const [loading, setLoading] = useState(false);
    const [vencimientos, setVencimientos] = useState<Vencimiento[]>([]);
    const [mesCalendario, setMesCalendario] = useState(mesActual);
    const [filtros, setFiltros] = useState<FiltrosState>({ tipo: TIPOS_VENCIMIENTO_POR_DEFECTO, estado: [], busqueda: '' });
    const [loadingVencimientos, setLoadingVencimientos] = useState(true);
    const [filtrosExpandidos, setFiltrosExpandidos] = useState(false);

    /* ---------- datos seguros ---------- */
    const m = metricas ?? ({} as DashboardData['metricas']);
    const ventas = m.ventas ?? ({} as DashboardData['metricas']['ventas']);
    const compras = m.compras ?? ({} as DashboardData['metricas']['compras']);
    const inventario = m.inventario ?? ({} as DashboardData['metricas']['inventario']);
    const caja = m.caja ?? ({} as DashboardData['metricas']['caja']);
    const clientes = m.clientes ?? ({} as DashboardData['metricas']['clientes']);
    const proformas = m.proformas ?? ({} as DashboardData['metricas']['proformas']);

    const safeGraficoVentas = graficoVentas || { labels: [], datasets: [] };
    const safeProductosMasVendidos = productosMasVendidos || [];
    const safeAlertasStock = alertasStock || { stock_bajo: 0, stock_critico: 0, productos_afectados: [] };
    const safeVentasPorCanal = ventasPorCanal || {};

    /* ---------- período ---------- */
    const handlePeriodChange = (nuevo: string) => {
        setPeriodo(nuevo);
        setLoading(true);
        router.get(basePath, { periodo: nuevo }, { preserveScroll: true, onFinish: () => setLoading(false) });
    };

    /* ---------- vencimientos ---------- */
    useEffect(() => {
        const controller = new AbortController();

        (async () => {
            try {
                setLoadingVencimientos(true);
                const params = new URLSearchParams({ mes: mesCalendario });
                if (filtros.tipo.length > 0) params.append('tipo', filtros.tipo.join(','));
                if (filtros.estado.length > 0) params.append('estado', filtros.estado.join(','));
                if (filtros.busqueda) params.append('busqueda', filtros.busqueda);

                const response = await fetch(`/api/calendario-vencimientos?${params}`, { signal: controller.signal });
                const data = await response.json();
                if (data.success) setVencimientos(data.data);
            } catch (error) {
                if ((error as Error).name !== 'AbortError') console.error('Error cargando vencimientos:', error);
            } finally {
                if (!controller.signal.aborted) setLoadingVencimientos(false);
            }
        })();

        return () => controller.abort();
    }, [mesCalendario, filtros]);

    /* ---------- ventas por canal ---------- */
    const canalesConsolidados = Object.entries(safeVentasPorCanal).reduce(
        (acc, [canal, datos]) => {
            const norm = canal.toUpperCase().trim();
            const clave = norm === 'WEB' || norm === 'PRESENCIAL' || norm === 'DIRECTO' ? 'DIRECTO/PRESENCIAL' : canal;
            acc[clave] ??= { total: 0, monto: 0 };
            acc[clave].total += num(datos.total);
            acc[clave].monto += num(datos.monto);
            return acc;
        },
        {} as Record<string, { total: number; monto: number }>,
    );
    const canales = Object.entries(canalesConsolidados).sort((a, b) => b[1].monto - a[1].monto);
    const montoCanales = canales.reduce((s, [, d]) => s + d.monto, 0);

    const ventasPorCanalData = {
        labels: canales.map(([c]) => c),
        datasets: [
            {
                data: canales.map(([, d]) => d.monto),
                backgroundColor: canales.map((_, i) => PALETA_CANALES[i % PALETA_CANALES.length]),
                borderWidth: 0,
            },
        ],
    };

    /* ---------- render ---------- */
    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={headTitle} />

            <div className="flex h-full flex-1 flex-col gap-5 overflow-x-auto p-4 md:p-6">
                {/* ===== Encabezado ===== */}
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/30 dark:from-blue-500 dark:to-indigo-500">
                            <LayoutDashboard className="h-4 w-4" />
                        </span>
                        <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">{titulo || tituloPorDefecto}</h1>
                        <span className="hidden truncate text-[13px] text-slate-500 md:inline dark:text-slate-400">· {descripcion || descripcionPorDefecto}</span>
                    </div>
                    <div className="flex items-center gap-3">
                        {loading && (
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Actualizando…
                            </span>
                        )}
                        <PeriodSelector value={periodo} onChange={handlePeriodChange} />
                    </div>
                </header>

                {/* ===== Calendario de vencimientos ===== */}
                <section className="space-y-3">
                    <SectionHeader
                        titulo="Calendario de vencimientos"
                        subtitulo="Préstamos, cuentas por cobrar, lotes, proformas y entregas · selecciona un día para ver su agenda"
                        acciones={
                            <>
                                <div className="inline-flex h-8 items-center overflow-hidden rounded-md border border-blue-200 bg-white dark:border-blue-500/30 dark:bg-slate-900">
                                    <button
                                        type="button"
                                        aria-label="Mes anterior"
                                        onClick={() => setMesCalendario((mes) => desplazarMes(mes, -1))}
                                        className="flex h-full w-8 items-center justify-center text-blue-600 transition hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-500/10"
                                    >
                                        <ChevronLeft className="h-4 w-4" />
                                    </button>
                                    <span className="min-w-[130px] border-x border-blue-200 bg-blue-50/60 px-2 text-center text-xs font-semibold capitalize text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                                        {etiquetaMes(mesCalendario)}
                                    </span>
                                    <button
                                        type="button"
                                        aria-label="Mes siguiente"
                                        onClick={() => setMesCalendario((mes) => desplazarMes(mes, 1))}
                                        className="flex h-full w-8 items-center justify-center text-blue-600 transition hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-500/10"
                                    >
                                        <ChevronRight className="h-4 w-4" />
                                    </button>
                                </div>
                                {mesCalendario !== mesActual() && (
                                    <button type="button" onClick={() => setMesCalendario(mesActual())} className={BTN_GHOST}>
                                        Hoy
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setFiltrosExpandidos((v) => !v)}
                                    aria-expanded={filtrosExpandidos}
                                    className={`${BTN_GHOST} ${filtrosExpandidos ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-300' : ''}`}
                                >
                                    <Filter className="h-3.5 w-3.5" />
                                    Filtros
                                </button>
                            </>
                        }
                    />

                    {filtrosExpandidos && <FiltrosVencimientos filtros={filtros} onFiltrosChange={setFiltros} />}

                    <div className="relative" aria-busy={loadingVencimientos}>
                        <CalendarioVencimientosGrid vencimientos={vencimientos} mes={mesCalendario} />
                        {loadingVencimientos && (
                            <div className="absolute inset-0 flex items-start justify-center rounded-xl bg-white/60 pt-24 backdrop-blur-[1px] dark:bg-slate-900/60">
                                <span className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    Cargando calendario…
                                </span>
                            </div>
                        )}
                    </div>
                </section>

                {/* ===== KPIs (bento 1px) ===== */}
                <section className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
                    <Kpi
                        label="Ventas"
                        tono="blue"
                        icon={DollarSign}
                        loading={loading}
                        valor={fmtBs(ventas.total)}
                        delta={<Delta valor={num(ventas.cambio_porcentual)} />}
                        stats={[
                            { label: 'Operaciones', valor: fmtNum(ventas.cantidad) },
                            { label: 'Ticket prom.', valor: fmtBs(ventas.promedio) },
                        ]}
                    />
                    <Kpi
                        label="Compras"
                        tono="orange"
                        icon={ShoppingCart}
                        loading={loading}
                        valor={fmtBs(compras.total)}
                        delta={<Delta valor={num(compras.cambio_porcentual)} invertir />}
                        stats={[
                            { label: 'Órdenes', valor: fmtNum(compras.cantidad) },
                            { label: 'Promedio', valor: fmtBs(compras.promedio) },
                        ]}
                    />
                    <Kpi
                        label="Caja · saldo"
                        tono="emerald"
                        icon={Wallet}
                        loading={loading}
                        valor={fmtBs(caja.saldo)}
                        stats={[
                            { label: 'Ingresos', valor: fmtBs(caja.ingresos), tono: 'text-emerald-700 dark:text-emerald-400' },
                            { label: 'Egresos', valor: fmtBs(caja.egresos), tono: 'text-rose-700 dark:text-rose-400' },
                        ]}
                    />
                    <Kpi
                        label="Inventario · valor"
                        tono="indigo"
                        icon={Package}
                        loading={loading}
                        valor={fmtBs(inventario.valor_inventario)}
                        stats={[
                            { label: 'Productos', valor: fmtNum(inventario.total_productos) },
                            {
                                label: 'Sin stock',
                                valor: fmtNum(inventario.productos_sin_stock),
                                tono: num(inventario.productos_sin_stock) > 0 ? 'text-rose-700 dark:text-rose-400' : undefined,
                            },
                        ]}
                    />
                    <Kpi
                        label="Clientes"
                        tono="violet"
                        icon={Users}
                        loading={loading}
                        valor={fmtNum(clientes.total)}
                        stats={[
                            { label: 'Nuevos', valor: fmtNum(clientes.nuevos), tono: num(clientes.nuevos) > 0 ? 'text-emerald-700 dark:text-emerald-400' : undefined },
                            { label: 'Activos', valor: fmtNum(clientes.activos) },
                        ]}
                    />
                    <Kpi
                        label="Proformas"
                        tono="cyan"
                        icon={FileText}
                        loading={loading}
                        valor={fmtNum(proformas.total)}
                        delta={
                            <span className="rounded bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300">
                                {fmtPct(proformas.tasa_aprobacion)} aprob.
                            </span>
                        }
                        stats={[
                            { label: 'Aprobadas', valor: fmtNum(proformas.aprobadas), tono: 'text-emerald-700 dark:text-emerald-400' },
                            { label: 'Pendientes', valor: fmtNum(proformas.pendientes), tono: 'text-amber-700 dark:text-amber-400' },
                        ]}
                    />
                </section>

                {/* ===== Analítica (bento 12 col) ===== */}
                <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <ChartWrapper
                        title="Evolución de ventas"
                        type="line"
                        data={safeGraficoVentas}
                        loading={loading}
                        height={260}
                        acento="blue"
                        className="lg:col-span-8"
                    />

                    <ChartWrapper
                        title="Ventas por canal"
                        type="doughnut"
                        data={ventasPorCanalData}
                        loading={loading}
                        height={150}
                        hideLegend
                        acento="sky"
                        className="lg:col-span-4"
                        footer={
                            canales.length === 0 ? (
                                <p className="py-4 text-center text-[11px] text-slate-500 dark:text-slate-400">Sin ventas en el período</p>
                            ) : (
                                <table className="w-full text-xs tabular-nums">
                                    <thead className="text-[10px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
                                        <tr>
                                            <th className="py-1 text-left font-medium">Canal</th>
                                            <th className="py-1 text-right font-medium">Ops</th>
                                            <th className="py-1 text-right font-medium">Monto</th>
                                            <th className="py-1 text-right font-medium">%</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {canales.map(([canal, d], i) => (
                                            <tr key={canal}>
                                                <td className="py-1.5">
                                                    <span className="flex min-w-0 items-center gap-1.5">
                                                        <span
                                                            className="h-2 w-2 shrink-0 rounded-sm"
                                                            style={{ backgroundColor: PALETA_CANALES[i % PALETA_CANALES.length] }}
                                                        />
                                                        <span className="truncate text-slate-700 dark:text-slate-300">{canal}</span>
                                                    </span>
                                                </td>
                                                <td className="py-1.5 text-right text-slate-500 dark:text-slate-400">{fmtNum(d.total)}</td>
                                                <td className={`py-1.5 text-right font-medium text-emerald-700 dark:text-emerald-300 ${NUM}`}>{fmtBs(d.monto, 0)}</td>
                                                <td className="py-1.5 text-right text-slate-500 dark:text-slate-400">
                                                    {montoCanales > 0 ? fmtPct((d.monto / montoCanales) * 100) : '—'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )
                        }
                    />

                    <ProductosMasVendidos productos={safeProductosMasVendidos} loading={loading} className="lg:col-span-4" />

                    {/* Cuentas por cobrar vencidas */}
                    <div className={`${CARD} flex flex-col overflow-hidden border-t-2 border-t-rose-500 lg:col-span-8 dark:border-t-rose-500`}>
                        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                            <div className="flex min-w-0 items-center gap-2.5">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400">
                                    <AlertCircle className="h-3.5 w-3.5" />
                                </span>
                                <div className="min-w-0">
                                    <p className={EYEBROW}>Cuentas por cobrar vencidas</p>
                                    <p className="text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                                        {totalCuentasVencidas} cuenta{totalCuentasVencidas !== 1 ? 's' : ''}
                                    </p>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className={EYEBROW}>Monto vencido</p>
                                <p className={`text-sm font-semibold text-rose-700 dark:text-rose-300 ${NUM}`}>{fmtBs(totalMontoVencido)}</p>
                            </div>
                        </div>

                        {totalCuentasVencidas === 0 ? (
                            <div className="flex flex-1 items-center justify-center py-10 text-xs text-slate-500 dark:text-slate-400">
                                No hay cuentas vencidas
                            </div>
                        ) : (
                            <>
                                <div className="max-h-[320px] flex-1 overflow-auto">
                                    <table className="w-full text-xs tabular-nums">
                                        <thead className="sticky top-0 z-10 bg-rose-50 text-[10px] uppercase tracking-wider text-slate-500 dark:bg-[#1a1218] dark:text-slate-400">
                                            <tr>
                                                <th className="px-4 py-2 text-left font-medium">Cliente</th>
                                                <th className="px-4 py-2 text-left font-medium">Referencia</th>
                                                <th className="px-4 py-2 text-left font-medium">Vence</th>
                                                <th className="px-4 py-2 text-right font-medium">Saldo</th>
                                                <th className="px-4 py-2 text-right font-medium">Atraso</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {cuentasVencidas.map((c) => (
                                                <tr
                                                    key={c.id}
                                                    className={`hover:bg-rose-50/40 dark:hover:bg-slate-800/50 ${
                                                        c.dias_vencido > 30
                                                            ? 'shadow-[inset_3px_0_0_0_#f43f5e]'
                                                            : c.dias_vencido > 15
                                                              ? 'shadow-[inset_3px_0_0_0_#f97316]'
                                                              : 'shadow-[inset_3px_0_0_0_#f59e0b]'
                                                    }`}
                                                >
                                                    <td className="max-w-[200px] truncate px-4 py-1.5 font-medium text-slate-900 dark:text-slate-100">
                                                        {c.cliente_nombre}
                                                    </td>
                                                    <td className="px-4 py-1.5 font-mono text-blue-600 dark:text-blue-400">{c.referencia_documento}</td>
                                                    <td className="px-4 py-1.5 text-slate-500 dark:text-slate-400">{c.fecha_vencimiento}</td>
                                                    <td className={`px-4 py-1.5 text-right font-semibold text-rose-700 dark:text-rose-300 ${NUM}`}>
                                                        {fmtBs(c.saldo_pendiente)}
                                                    </td>
                                                    <td className="px-4 py-1.5 text-right">
                                                        <span
                                                            className={`inline-flex min-w-[52px] justify-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                                                c.dias_vencido > 30
                                                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                                                                    : c.dias_vencido > 15
                                                                      ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300'
                                                                      : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                                            }`}
                                                        >
                                                            {c.dias_vencido} d
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                {cuentasVencidas.length < totalCuentasVencidas && (
                                    <p className="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                        Mostrando {cuentasVencidas.length} de {totalCuentasVencidas}. Ver todas en el módulo de Cuentas por Cobrar.
                                    </p>
                                )}
                            </>
                        )}
                    </div>
                </section>

                {/* ===== Stock ===== */}
                <AlertasStock alertas={safeAlertasStock} loading={loading} />

            </div>
        </AppLayout>
    );
}
