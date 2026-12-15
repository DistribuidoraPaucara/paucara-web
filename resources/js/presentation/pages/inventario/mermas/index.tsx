import { useAuth } from '@/application/hooks/use-auth';
import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { EstadoMermaCrudModal } from '@/presentation/components/Inventario/EstadoMermaCrudModal';
import { TipoMermaCrudModal } from '@/presentation/components/Inventario/TipoMermaCrudModal';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { CalendarRange, ChevronLeft, ChevronRight, Eye, PackageX, Plus, Printer, Search, Settings2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface Merma {
    id: number;
    numero: string;
    tipo_merma: string;
    estado: string;
    cantidad_productos: number;
    unidades: number;
    productos: string[];
    productos_extra: number;
    costo_total: number;
    observacion: string | null;
    created_at: string | null;
    almacen: { id: number; nombre: string } | null;
    user: { id: number; name: string } | null;
}

interface Paginado<T> {
    data: T[];
    current_page: number;
    last_page: number;
    from: number | null;
    to: number | null;
    total: number;
    links?: { url: string | null; label: string; active: boolean }[];
}

interface Filtros {
    buscar: string;
    tipo_merma: string;
    almacen_id: string;
    fecha_desde: string;
    fecha_hasta: string;
}

interface PageProps extends InertiaPageProps {
    mermas: Paginado<Merma>;
    almacenes: { id: number; nombre: string }[];
    tipos: { clave: string; label: string; activo?: boolean }[];
    filtros?: Partial<Record<keyof Filtros, string | number | null>>;
    resumen?: { cantidad: number; costo: number; unidades: number; costo_mes: number };
    por_tipo?: { tipo: string; cantidad: number; costo: number }[];
}

const NUM = 'font-mono tabular-nums tracking-tight';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TH = 'px-3 py-2 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CAMPO =
    'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:ring-white/10';
const BTN_SEC =
    'inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.04]';

/** Paleta fija por posición para la distribución por tipo (de mayor a menor costo) */
const PALETA = [
    { barra: 'bg-orange-500', punto: 'bg-orange-500' },
    { barra: 'bg-rose-500', punto: 'bg-rose-500' },
    { barra: 'bg-amber-400', punto: 'bg-amber-400' },
    { barra: 'bg-violet-500', punto: 'bg-violet-500' },
    { barra: 'bg-sky-500', punto: 'bg-sky-500' },
    { barra: 'bg-teal-500', punto: 'bg-teal-500' },
    { barra: 'bg-slate-400', punto: 'bg-slate-400' },
];

const bs = (n: number | string | null | undefined) =>
    `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cant = (n: number) => Number(n || 0).toLocaleString('es-BO', { maximumFractionDigits: 2 });

const fecha = (iso: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' });
};
const hora = (iso: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
};

const hoyISO = () => new Date().toLocaleDateString('en-CA');
const inicioMesISO = () => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toLocaleDateString('en-CA');
};

export default function MermasIndex() {
    const { props } = usePage<PageProps>();
    const { can } = useAuth();
    const { mermas, almacenes = [], tipos = [], resumen, por_tipo: porTipo = [] } = props;

    const inicial: Filtros = {
        buscar: String(props.filtros?.buscar ?? ''),
        tipo_merma: String(props.filtros?.tipo_merma ?? ''),
        almacen_id: props.filtros?.almacen_id ? String(props.filtros.almacen_id) : '',
        fecha_desde: String(props.filtros?.fecha_desde ?? ''),
        fecha_hasta: String(props.filtros?.fecha_hasta ?? ''),
    };
    const [filtros, setFiltros] = useState<Filtros>(inicial);
    const [imprimir, setImprimir] = useState<Merma | null>(null);
    const [modalTipos, setModalTipos] = useState(false);
    const [modalEstados, setModalEstados] = useState(false);

    const etiquetaTipo = (clave: string) => tipos.find((t) => t.clave === clave)?.label ?? clave;

    const aplicar = (f: Filtros) => {
        const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '' && v != null));
        router.get('/inventario/mermas', params, { preserveState: true, preserveScroll: true, replace: true });
    };
    const set = (campo: keyof Filtros, valor: string, aplicarYa = false) => {
        const nuevo = { ...filtros, [campo]: valor };
        setFiltros(nuevo);
        if (aplicarYa) aplicar(nuevo);
    };
    const buscar = (e: FormEvent) => {
        e.preventDefault();
        aplicar(filtros);
    };
    const limpiar = () => {
        const vacio: Filtros = { buscar: '', tipo_merma: '', almacen_id: '', fecha_desde: '', fecha_hasta: '' };
        setFiltros(vacio);
        aplicar(vacio);
    };
    const rango = (desde: string, hasta: string) => {
        const nuevo = { ...filtros, fecha_desde: desde, fecha_hasta: hasta };
        setFiltros(nuevo);
        aplicar(nuevo);
    };

    const hayFiltros = Object.values(inicial).some((v) => v !== '');
    const esHoy = inicial.fecha_desde === hoyISO() && inicial.fecha_hasta === hoyISO();
    const esMes = inicial.fecha_desde === inicioMesISO() && inicial.fecha_hasta === hoyISO();
    const lista = mermas.data ?? [];
    const costoTotal = resumen?.costo ?? 0;
    const promedio = resumen?.cantidad ? costoTotal / resumen.cantidad : 0;

    const kpis = [
        {
            label: 'Costo de mermas',
            valor: bs(costoTotal),
            sub: hayFiltros ? 'según los filtros' : 'todas las mermas',
            borde: 'border-t-orange-500',
            color: 'text-orange-600 dark:text-orange-400',
        },
        {
            label: 'Registros',
            valor: String(resumen?.cantidad ?? mermas.total),
            sub: `promedio ${bs(promedio)} c/u`,
            borde: 'border-t-slate-400',
            color: 'text-slate-900 dark:text-slate-100',
        },
        {
            label: 'Unidades perdidas',
            valor: cant(resumen?.unidades ?? 0),
            sub: 'suma de todos los productos',
            borde: 'border-t-rose-500',
            color: 'text-rose-600 dark:text-rose-400',
        },
        {
            label: 'Este mes',
            valor: bs(resumen?.costo_mes ?? 0),
            sub: new Date().toLocaleDateString('es-BO', { month: 'long', year: 'numeric' }),
            borde: 'border-t-amber-400',
            color: 'text-amber-600 dark:text-amber-400',
        },
    ];

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Inventario', href: '/inventario' },
                { title: 'Mermas', href: '/inventario/mermas' },
            ]}
        >
            <Head title="Mermas de inventario" />
            <div className="flex flex-col gap-3 p-3 md:p-4">
                {/* Encabezado + KPIs */}
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                        <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300">
                                <PackageX className="h-4.5 w-4.5" />
                            </span>
                            <div>
                                <h1 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">Mermas de inventario</h1>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Productos perdidos, dañados o vencidos que salieron del stock
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button type="button" onClick={() => setModalTipos(true)} className={BTN_SEC} title="Configurar tipos de merma">
                                <Settings2 className="h-4 w-4" /> Tipos
                            </button>
                            <button type="button" onClick={() => setModalEstados(true)} className={BTN_SEC} title="Configurar estados de merma">
                                <Settings2 className="h-4 w-4" /> Estados
                            </button>
                            {can('inventario.mermas.registrar') && (
                                <Link
                                    href="/inventario/mermas/registrar"
                                    className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700"
                                >
                                    <Plus className="h-4 w-4" /> Nueva merma
                                </Link>
                            )}
                        </div>
                    </div>
                    <dl className="grid grid-cols-2 gap-px bg-slate-200 lg:grid-cols-4 dark:bg-white/[0.07]">
                        {kpis.map((k) => (
                            <div key={k.label} className={`border-t-2 bg-white px-4 py-3 dark:bg-[#10151c] ${k.borde}`}>
                                <dt className={EYEBROW}>{k.label}</dt>
                                <dd className={`mt-1 text-xl font-semibold ${NUM} ${k.color}`}>{k.valor}</dd>
                                <dd className="text-[11px] text-slate-500 first-letter:uppercase dark:text-slate-400">{k.sub}</dd>
                            </div>
                        ))}
                    </dl>

                    {/* Distribución por tipo (clic = filtrar) */}
                    {porTipo.length > 0 && costoTotal > 0 && (
                        <div className="border-t border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                            <div className="mb-2 flex items-center justify-between">
                                <span className={EYEBROW}>Costo por tipo</span>
                                {inicial.tipo_merma && (
                                    <button
                                        type="button"
                                        onClick={() => set('tipo_merma', '', true)}
                                        className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                                    >
                                        Ver todos los tipos
                                    </button>
                                )}
                            </div>
                            <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]">
                                {porTipo.map((t, i) => (
                                    <div
                                        key={t.tipo}
                                        className={PALETA[Math.min(i, PALETA.length - 1)].barra}
                                        style={{ width: `${(t.costo / costoTotal) * 100}%` }}
                                        title={`${etiquetaTipo(t.tipo)}: ${bs(t.costo)}`}
                                    />
                                ))}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {porTipo.map((t, i) => {
                                    const activo = inicial.tipo_merma === t.tipo;
                                    return (
                                        <button
                                            key={t.tipo}
                                            type="button"
                                            onClick={() => set('tipo_merma', activo ? '' : t.tipo, true)}
                                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition ${
                                                activo
                                                    ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                                                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.05]'
                                            }`}
                                        >
                                            <span className={`h-2 w-2 rounded-full ${PALETA[Math.min(i, PALETA.length - 1)].punto}`} />
                                            {etiquetaTipo(t.tipo)}
                                            <span className={`${NUM} opacity-70`}>
                                                {bs(t.costo)} · {Math.round((t.costo / costoTotal) * 100)}%
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </section>

                {/* Filtros */}
                <form onSubmit={buscar} className={`${CARD} flex flex-wrap items-end gap-2 px-3 py-2.5`}>
                    <div className="relative min-w-[220px] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="search"
                            value={filtros.buscar}
                            onChange={(e) => set('buscar', e.target.value)}
                            placeholder="Buscar por número, producto o motivo…"
                            className={`${CAMPO} w-full pl-8`}
                        />
                    </div>
                    <select
                        value={filtros.tipo_merma}
                        onChange={(e) => set('tipo_merma', e.target.value, true)}
                        className={CAMPO}
                        aria-label="Tipo de merma"
                    >
                        <option value="">Todos los tipos</option>
                        {tipos.map((t) => (
                            <option key={t.clave} value={t.clave}>
                                {t.label}
                            </option>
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
                    <div className="flex items-center gap-1">
                        <CalendarRange className="h-4 w-4 text-slate-400" />
                        <input
                            type="date"
                            value={filtros.fecha_desde}
                            onChange={(e) => set('fecha_desde', e.target.value, true)}
                            className={CAMPO}
                            aria-label="Desde"
                        />
                        <span className="text-xs text-slate-400">–</span>
                        <input
                            type="date"
                            value={filtros.fecha_hasta}
                            onChange={(e) => set('fecha_hasta', e.target.value, true)}
                            className={CAMPO}
                            aria-label="Hasta"
                        />
                    </div>
                    <div className="flex items-center gap-1">
                        {[
                            { label: 'Hoy', activo: esHoy, fn: () => rango(hoyISO(), hoyISO()) },
                            { label: 'Este mes', activo: esMes, fn: () => rango(inicioMesISO(), hoyISO()) },
                        ].map((r) => (
                            <button
                                key={r.label}
                                type="button"
                                onClick={r.fn}
                                className={`h-9 rounded-lg border px-2.5 text-xs font-medium transition ${
                                    r.activo
                                        ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.05]'
                                }`}
                            >
                                {r.label}
                            </button>
                        ))}
                    </div>
                    <button
                        type="submit"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-sm font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                    >
                        <Search className="h-4 w-4" /> Buscar
                    </button>
                    {hayFiltros && (
                        <button
                            type="button"
                            onClick={limpiar}
                            className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-white/[0.05]"
                        >
                            <X className="h-4 w-4" /> Limpiar
                        </button>
                    )}
                </form>

                {/* Tabla */}
                <section className={`${CARD} overflow-hidden`}>
                    {lista.length ? (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50 dark:border-white/[0.07] dark:bg-white/[0.02]">
                                    <tr>
                                        <th className={`${TH} text-left`}>Merma</th>
                                        <th className={`${TH} text-left`}>Fecha</th>
                                        <th className={`${TH} text-left`}>Tipo</th>
                                        <th className={`${TH} text-left`}>Productos</th>
                                        <th className={`${TH} hidden text-left xl:table-cell`}>Motivo</th>
                                        <th className={`${TH} text-right`}>Unidades</th>
                                        <th className={`${TH} text-right`}>Costo</th>
                                        <th className={`${TH} sticky right-0 bg-slate-50 text-right dark:bg-[#121820]`}>Acciones</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                    {lista.map((m) => (
                                        <tr key={m.id} className="group hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                                            <td className="px-3 py-2 align-top">
                                                <Link
                                                    href={`/inventario/mermas/${m.id}`}
                                                    className="font-medium whitespace-nowrap text-slate-900 hover:underline dark:text-slate-100"
                                                >
                                                    {m.numero}
                                                </Link>
                                                <div className="text-[11px] text-slate-400">
                                                    {m.almacen?.nombre ?? 'Sin almacén'}
                                                    {m.estado && m.estado !== 'procesado' && (
                                                        <span className="ml-1.5 rounded bg-amber-50 px-1 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                                                            {m.estado}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-3 py-2 align-top whitespace-nowrap">
                                                <div className={`text-slate-700 dark:text-slate-200 ${NUM}`}>{fecha(m.created_at)}</div>
                                                <div className="text-[11px] text-slate-400">
                                                    {hora(m.created_at)} · {m.user?.name ?? 'Sistema'}
                                                </div>
                                            </td>
                                            <td className="px-3 py-2 align-top">
                                                <span className="inline-flex rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-orange-700 ring-1 ring-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:ring-orange-500/25">
                                                    {etiquetaTipo(m.tipo_merma)}
                                                </span>
                                            </td>
                                            <td className="max-w-[300px] px-3 py-2 align-top">
                                                <div className="truncate text-slate-700 dark:text-slate-200" title={m.productos.join(', ')}>
                                                    {m.productos.length ? m.productos.join(', ') : '—'}
                                                </div>
                                                <div className="text-[11px] text-slate-400">
                                                    {m.cantidad_productos} producto{m.cantidad_productos === 1 ? '' : 's'}
                                                    {m.productos_extra > 0 && <> · +{m.productos_extra} más</>}
                                                </div>
                                            </td>
                                            <td
                                                className="hidden max-w-[260px] truncate px-3 py-2 align-top text-slate-500 xl:table-cell dark:text-slate-400"
                                                title={m.observacion ?? ''}
                                            >
                                                {m.observacion || '—'}
                                            </td>
                                            <td className={`px-3 py-2 text-right align-top text-slate-700 dark:text-slate-200 ${NUM}`}>
                                                {cant(m.unidades)}
                                            </td>
                                            <td
                                                className={`px-3 py-2 text-right align-top font-semibold whitespace-nowrap text-orange-600 dark:text-orange-400 ${NUM}`}
                                            >
                                                {bs(m.costo_total)}
                                            </td>
                                            <td className="sticky right-0 bg-white px-3 py-2 align-top group-hover:bg-slate-50 dark:bg-[#10151c] dark:group-hover:bg-[#141a22]">
                                                <div className="flex justify-end gap-1">
                                                    <Link
                                                        href={`/inventario/mermas/${m.id}`}
                                                        title="Ver detalle"
                                                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-slate-100"
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        onClick={() => setImprimir(m)}
                                                        title="Imprimir"
                                                        className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                                                    >
                                                        <Printer className="h-4 w-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
                            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-white/[0.05]">
                                {hayFiltros ? <Search className="h-6 w-6" /> : <PackageX className="h-6 w-6" />}
                            </span>
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {hayFiltros ? 'Ninguna merma coincide con los filtros' : 'Todavía no hay mermas registradas'}
                            </p>
                            <p className="max-w-sm text-xs text-slate-500 dark:text-slate-400">
                                {hayFiltros
                                    ? 'Prueba con otro rango de fechas o quita algún filtro.'
                                    : 'Registra aquí los productos dañados, vencidos o perdidos para descontarlos del stock.'}
                            </p>
                            {hayFiltros ? (
                                <button
                                    type="button"
                                    onClick={limpiar}
                                    className="mt-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                                >
                                    Quitar filtros
                                </button>
                            ) : (
                                can('inventario.mermas.registrar') && (
                                    <Link
                                        href="/inventario/mermas/registrar"
                                        className="mt-2 inline-flex items-center gap-2 rounded-lg bg-orange-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-orange-700"
                                    >
                                        <Plus className="h-4 w-4" /> Registrar la primera merma
                                    </Link>
                                )
                            )}
                        </div>
                    )}

                    {/* Paginación */}
                    {mermas.last_page > 1 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-xs dark:border-white/[0.07]">
                            <span className="text-slate-500 dark:text-slate-400">
                                <span className={NUM}>
                                    {mermas.from}–{mermas.to}
                                </span>{' '}
                                de <span className={NUM}>{mermas.total}</span>
                            </span>
                            <div className="flex items-center gap-1">
                                {(mermas.links ?? []).map((l, i) => {
                                    const esPrev = i === 0;
                                    const esNext = i === (mermas.links?.length ?? 0) - 1;
                                    return (
                                        <button
                                            key={i}
                                            type="button"
                                            disabled={!l.url}
                                            onClick={() => l.url && router.get(l.url, {}, { preserveScroll: true, preserveState: true })}
                                            className={`flex h-7 min-w-7 items-center justify-center rounded-md px-2 ${NUM} transition ${
                                                l.active
                                                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                                    : l.url
                                                      ? 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.06]'
                                                      : 'cursor-not-allowed text-slate-300 dark:text-slate-600'
                                            }`}
                                        >
                                            {esPrev ? <ChevronLeft className="h-4 w-4" /> : esNext ? <ChevronRight className="h-4 w-4" /> : l.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </section>
            </div>

            {imprimir && (
                <OutputSelectionModal
                    isOpen={!!imprimir}
                    onClose={() => setImprimir(null)}
                    documentoId={imprimir.id}
                    tipoDocumento="merma"
                    documentoInfo={{ numero: imprimir.numero, fecha: fecha(imprimir.created_at), monto: imprimir.costo_total }}
                />
            )}

            <TipoMermaCrudModal open={modalTipos} onOpenChange={setModalTipos} />
            <EstadoMermaCrudModal open={modalEstados} onOpenChange={setModalEstados} />
        </AppLayout>
    );
}
