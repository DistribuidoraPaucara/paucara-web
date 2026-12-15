import { useAuth } from '@/application/hooks/use-auth';
import type { Pagination } from '@/domain/entities/shared';
import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { CalendarRange, ChevronLeft, ChevronRight, Eye, Plus, Printer, Receipt, Search, TrendingUp, X } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';

interface Ingreso {
    id: number;
    numero: string;
    tipo_operacion: { id: number; nombre: string; codigo: string } | null;
    estado_documento: { id: number; nombre: string; codigo: string; color?: string } | null;
    usuario: { id: number; name: string } | null;
    fecha: string;
    descripcion: string | null;
    total: number | string;
    total_efectivo?: number | string | null;
    total_transferencia?: number | string | null;
    created_at: string;
}

interface Opcion {
    id: number;
    nombre?: string;
    name?: string;
}

interface Filtros {
    numero: string;
    tipo_operacion_id: string;
    usuario_id: string;
    estado: string;
    fecha_desde: string;
    fecha_hasta: string;
}

interface PageProps extends InertiaPageProps {
    ingresos: Pagination<Ingreso>;
    tipos_operacion: Opcion[];
    usuarios: Opcion[];
    filtros?: Partial<Record<keyof Filtros, string | null>>;
    resumen?: { cantidad: number; total: number; efectivo: number; transferencia: number };
}

const NUM = 'font-mono tabular-nums tracking-tight';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TH = 'px-3 py-2 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CAMPO =
    'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:ring-white/10';

const bs = (n: number | string | null | undefined) =>
    `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fecha = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const hoyISO = () => new Date().toISOString().slice(0, 10);
const inicioMesISO = () => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
};

function Pill({ clase, children }: { clase: string; children: ReactNode }) {
    return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${clase}`}>{children}</span>;
}

export default function IngresosIndex() {
    const { props } = usePage<PageProps>();
    const { can } = useAuth();
    const { ingresos, tipos_operacion, usuarios, resumen } = props;

    const inicial: Filtros = {
        numero: props.filtros?.numero ?? '',
        tipo_operacion_id: props.filtros?.tipo_operacion_id ?? '',
        usuario_id: props.filtros?.usuario_id ?? '',
        estado: props.filtros?.estado ?? '',
        fecha_desde: props.filtros?.fecha_desde ?? '',
        fecha_hasta: props.filtros?.fecha_hasta ?? '',
    };
    const [filtros, setFiltros] = useState<Filtros>(inicial);
    const [imprimir, setImprimir] = useState<Ingreso | null>(null);

    const aplicar = (f: Filtros) => {
        const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '' && v != null));
        router.get('/ingresos', params, { preserveState: true, preserveScroll: true, replace: true });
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
        const vacio: Filtros = { numero: '', tipo_operacion_id: '', usuario_id: '', estado: '', fecha_desde: '', fecha_hasta: '' };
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
    const lista = ingresos.data ?? [];
    const kpis = [
        {
            label: 'Total ingresos',
            valor: bs(resumen?.total ?? 0),
            sub: `${resumen?.cantidad ?? ingresos.total} registro${(resumen?.cantidad ?? ingresos.total) === 1 ? '' : 's'} · sin anulados`,
            borde: 'border-t-emerald-500',
            color: 'text-emerald-600 dark:text-emerald-400',
        },
        {
            label: 'Efectivo (cajón)',
            valor: bs(resumen?.efectivo ?? 0),
            sub: hayFiltros ? 'según los filtros' : 'todos los ingresos',
            borde: 'border-t-teal-500',
            color: 'text-teal-600 dark:text-teal-400',
        },
        {
            label: 'Transf./QR (banco)',
            valor: bs(resumen?.transferencia ?? 0),
            sub: hayFiltros ? 'según los filtros' : 'todos los ingresos',
            borde: 'border-t-blue-500',
            color: 'text-blue-600 dark:text-blue-400',
        },
    ];

    return (
        <AppLayout breadcrumbs={[{ title: 'Ingresos', href: '/ingresos' }]}>
            <Head title="Ingresos" />
            <div className="flex flex-col gap-3 p-3 md:p-4">
                {/* Encabezado + KPIs */}
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                        <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                                <TrendingUp className="h-4.5 w-4.5" />
                            </span>
                            <div>
                                <h1 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">Ingresos</h1>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Entradas de dinero registradas a mano (aportes, cobros, devoluciones…)
                                </p>
                            </div>
                        </div>
                        {can('ingresos.create') && (
                            <Link
                                href="/ingresos/create"
                                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                            >
                                <Plus className="h-4 w-4" /> Nuevo ingreso
                            </Link>
                        )}
                    </div>
                    <dl className="grid grid-cols-1 gap-px bg-slate-200 sm:grid-cols-3 dark:bg-white/[0.07]">
                        {kpis.map((k) => (
                            <div key={k.label} className={`border-t-2 bg-white px-4 py-3 dark:bg-[#10151c] ${k.borde}`}>
                                <dt className={EYEBROW}>{k.label}</dt>
                                <dd className={`mt-1 text-xl font-semibold ${NUM} ${k.color}`}>{k.valor}</dd>
                                <dd className="text-[11px] text-slate-500 dark:text-slate-400">{k.sub}</dd>
                            </div>
                        ))}
                    </dl>
                </section>

                {/* Filtros */}
                <form onSubmit={buscar} className={`${CARD} flex flex-wrap items-end gap-2 px-3 py-2.5`}>
                    <div className="relative min-w-[200px] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="search"
                            value={filtros.numero}
                            onChange={(e) => set('numero', e.target.value)}
                            placeholder="Buscar por número o folio…"
                            className={`${CAMPO} w-full pl-8`}
                        />
                    </div>
                    <select
                        value={filtros.tipo_operacion_id}
                        onChange={(e) => set('tipo_operacion_id', e.target.value, true)}
                        className={CAMPO}
                        aria-label="Tipo de operación"
                    >
                        <option value="">Todos los tipos</option>
                        {tipos_operacion.map((t) => (
                            <option key={t.id} value={t.id}>
                                {t.nombre}
                            </option>
                        ))}
                    </select>
                    {usuarios.length > 0 && (
                        <select
                            value={filtros.usuario_id}
                            onChange={(e) => set('usuario_id', e.target.value, true)}
                            className={CAMPO}
                            aria-label="Usuario"
                        >
                            <option value="">Todos los usuarios</option>
                            {usuarios.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.name}
                                </option>
                            ))}
                        </select>
                    )}
                    <select value={filtros.estado} onChange={(e) => set('estado', e.target.value, true)} className={CAMPO} aria-label="Estado">
                        <option value="">Vigentes y anulados</option>
                        <option value="VIGENTE">Vigentes</option>
                        <option value="ANULADO">Anulados</option>
                    </select>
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
                                        <th className={`${TH} text-left`}>Ingreso</th>
                                        <th className={`${TH} text-left`}>Fecha</th>
                                        <th className={`${TH} text-left`}>Tipo</th>
                                        <th className={`${TH} hidden text-left lg:table-cell`}>Descripción</th>
                                        <th className={`${TH} hidden text-left md:table-cell`}>Registró</th>
                                        <th className={`${TH} text-right`}>Total</th>
                                        <th className={`${TH} text-left`}>Estado</th>
                                        <th className={`${TH} sticky right-0 bg-slate-50 text-right dark:bg-[#121820]`}>Acciones</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                    {lista.map((e) => {
                                        const anulado = e.estado_documento?.codigo === 'ANULADO';
                                        const ef = Number(e.total_efectivo || 0);
                                        const qr = Number(e.total_transferencia || 0);
                                        return (
                                            <tr
                                                key={e.id}
                                                className={`group hover:bg-slate-50 dark:hover:bg-white/[0.03] ${anulado ? 'opacity-60' : ''}`}
                                            >
                                                <td className="px-3 py-2">
                                                    <Link
                                                        href={`/ingresos/${e.id}`}
                                                        className="font-medium text-slate-900 hover:underline dark:text-slate-100"
                                                    >
                                                        {e.numero}
                                                    </Link>
                                                    <div className={`text-[11px] text-slate-400 ${NUM}`}>#{e.id}</div>
                                                </td>
                                                <td className={`px-3 py-2 whitespace-nowrap text-slate-600 dark:text-slate-300 ${NUM}`}>
                                                    {fecha(e.fecha)}
                                                </td>
                                                <td className="px-3 py-2 text-slate-700 dark:text-slate-200">{e.tipo_operacion?.nombre ?? '—'}</td>
                                                <td
                                                    className="hidden max-w-[280px] truncate px-3 py-2 text-slate-500 lg:table-cell dark:text-slate-400"
                                                    title={e.descripcion ?? ''}
                                                >
                                                    {e.descripcion || '—'}
                                                </td>
                                                <td className="hidden px-3 py-2 text-slate-600 md:table-cell dark:text-slate-300">
                                                    {e.usuario?.name ?? '—'}
                                                </td>
                                                <td className={`px-3 py-2 text-right whitespace-nowrap ${NUM}`}>
                                                    <span
                                                        className={`font-semibold ${anulado ? 'text-slate-400 line-through' : 'text-emerald-600 dark:text-emerald-400'}`}
                                                    >
                                                        {bs(e.total)}
                                                    </span>
                                                    {ef > 0 && qr > 0 && (
                                                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                            efec. {bs(ef)} · QR {bs(qr)}
                                                        </div>
                                                    )}
                                                    {ef > 0 !== qr > 0 && (
                                                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                            {qr > 0 ? 'Transf./QR' : 'Efectivo'}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2">
                                                    <div className="flex flex-wrap gap-1">
                                                        {anulado ? (
                                                            <Pill clase="bg-slate-100 text-slate-600 ring-slate-200 dark:bg-white/[0.05] dark:text-slate-400 dark:ring-white/10">
                                                                Anulado
                                                            </Pill>
                                                        ) : (
                                                            <Pill clase="bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/25">
                                                                Vigente
                                                            </Pill>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="sticky right-0 bg-white px-3 py-2 group-hover:bg-slate-50 dark:bg-[#10151c] dark:group-hover:bg-[#141a22]">
                                                    <div className="flex justify-end gap-1">
                                                        <Link
                                                            href={`/ingresos/${e.id}`}
                                                            title="Ver detalle"
                                                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-slate-100"
                                                        >
                                                            <Eye className="h-4 w-4" />
                                                        </Link>
                                                        <button
                                                            type="button"
                                                            onClick={() => setImprimir(e)}
                                                            title="Imprimir"
                                                            className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                                                        >
                                                            <Printer className="h-4 w-4" />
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
                        <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
                            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-white/[0.05]">
                                {hayFiltros ? <Search className="h-6 w-6" /> : <Receipt className="h-6 w-6" />}
                            </span>
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {hayFiltros ? 'Ningún ingreso coincide con los filtros' : 'Todavía no hay ingresos registrados'}
                            </p>
                            <p className="max-w-sm text-xs text-slate-500 dark:text-slate-400">
                                {hayFiltros
                                    ? 'Prueba con otro rango de fechas o quita algún filtro.'
                                    : 'Registra aquí el dinero que entra a la caja fuera de las ventas para llevar su control.'}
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
                                can('ingresos.create') && (
                                    <Link
                                        href="/ingresos/create"
                                        className="mt-2 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                                    >
                                        <Plus className="h-4 w-4" /> Registrar el primer ingreso
                                    </Link>
                                )
                            )}
                        </div>
                    )}

                    {/* Paginación */}
                    {ingresos.last_page > 1 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-xs dark:border-white/[0.07]">
                            <span className="text-slate-500 dark:text-slate-400">
                                <span className={NUM}>
                                    {ingresos.from}–{ingresos.to}
                                </span>{' '}
                                de <span className={NUM}>{ingresos.total}</span>
                            </span>
                            <div className="flex items-center gap-1">
                                {(ingresos.links ?? []).map((l, i) => {
                                    const esPrev = i === 0;
                                    const esNext = i === (ingresos.links?.length ?? 0) - 1;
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
                    tipoDocumento="ingreso"
                    documentoInfo={{ numero: imprimir.numero, fecha: imprimir.fecha, monto: Number(imprimir.total) }}
                />
            )}
        </AppLayout>
    );
}
