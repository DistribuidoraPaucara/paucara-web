import { useAuth } from '@/application/hooks/use-auth';
import type { Pagination } from '@/domain/entities/shared';
import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { CalendarRange, ChevronLeft, ChevronRight, Clock, Eye, Plus, Printer, Receipt, Search, TrendingDown, X } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';

interface Egreso {
    id: number;
    numero: string;
    tipo_operacion: { id: number; nombre: string; codigo: string } | null;
    estado_documento: { id: number; nombre: string; codigo: string; color?: string } | null;
    usuario: { id: number; name: string } | null;
    fecha: string;
    descripcion: string | null;
    total: number | string;
    monto_pendiente?: number | string | null;
    estado_pago: string | null;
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
    estado_pago: string;
    fecha_desde: string;
    fecha_hasta: string;
}

interface PageProps extends InertiaPageProps {
    egresos: Pagination<Egreso>;
    tipos_operacion: Opcion[];
    usuarios: Opcion[];
    filtros?: Partial<Record<keyof Filtros, string | null>>;
    resumen?: { cantidad: number; anulados?: number; total: number; pendiente: number };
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

const ESTADOS_PAGO: Record<string, { texto: string; clase: string }> = {
    PAGADA: {
        texto: 'Pagada',
        clase: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/25',
    },
    PENDIENTE: {
        texto: 'Pendiente',
        clase: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/25',
    },
};

function Pill({ clase, children }: { clase: string; children: ReactNode }) {
    return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${clase}`}>{children}</span>;
}

export default function EgresosIndex() {
    const { props } = usePage<PageProps>();
    const { can } = useAuth();
    const { egresos, tipos_operacion, usuarios, resumen } = props;

    const inicial: Filtros = {
        numero: props.filtros?.numero ?? '',
        tipo_operacion_id: props.filtros?.tipo_operacion_id ?? '',
        usuario_id: props.filtros?.usuario_id ?? '',
        estado_pago: props.filtros?.estado_pago ?? '',
        fecha_desde: props.filtros?.fecha_desde ?? '',
        fecha_hasta: props.filtros?.fecha_hasta ?? '',
    };
    const [filtros, setFiltros] = useState<Filtros>(inicial);
    const [imprimir, setImprimir] = useState<Egreso | null>(null);

    const aplicar = (f: Filtros) => {
        const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '' && v != null));
        router.get('/egresos', params, { preserveState: true, preserveScroll: true, replace: true });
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
        const vacio: Filtros = { numero: '', tipo_operacion_id: '', usuario_id: '', estado_pago: '', fecha_desde: '', fecha_hasta: '' };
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
    const lista = egresos.data ?? [];
    const kpis = [
        {
            label: 'Total egresos',
            valor: bs(resumen?.total ?? 0),
            sub:
                `${resumen?.cantidad ?? egresos.total} registro${(resumen?.cantidad ?? egresos.total) === 1 ? '' : 's'}` +
                (resumen?.anulados
                    ? ` · ${resumen.anulados} anulado${resumen.anulados === 1 ? '' : 's'} no suma${resumen.anulados === 1 ? '' : 'n'}`
                    : ''),
            borde: 'border-t-rose-500',
            color: 'text-rose-600 dark:text-rose-400',
        },
        {
            label: 'Pendiente de pago',
            valor: bs(resumen?.pendiente ?? 0),
            sub: 'monto aún no pagado',
            borde: 'border-t-amber-500',
            color: 'text-amber-600 dark:text-amber-400',
        },
        {
            label: 'Pagado',
            valor: bs((resumen?.total ?? 0) - (resumen?.pendiente ?? 0)),
            sub: hayFiltros ? 'según los filtros' : 'todos los egresos',
            borde: 'border-t-emerald-500',
            color: 'text-emerald-600 dark:text-emerald-400',
        },
    ];

    return (
        <AppLayout breadcrumbs={[{ title: 'Egresos', href: '/egresos' }]}>
            <Head title="Egresos" />
            <div className="flex flex-col gap-3 p-3 md:p-4">
                {/* Encabezado + KPIs */}
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                        <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                                <TrendingDown className="h-4.5 w-4.5" />
                            </span>
                            <div>
                                <h1 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">Egresos</h1>
                                <p className="text-xs text-slate-500 dark:text-slate-400">Gastos y pagos registrados fuera de la caja diaria</p>
                            </div>
                        </div>
                        {can('egresos.create') && (
                            <Link
                                href="/egresos/create"
                                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700"
                            >
                                <Plus className="h-4 w-4" /> Nuevo egreso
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
                    <select
                        value={filtros.estado_pago}
                        onChange={(e) => set('estado_pago', e.target.value, true)}
                        className={CAMPO}
                        aria-label="Estado de pago"
                    >
                        <option value="">Todos los estados</option>
                        <option value="PAGADA">Pagadas</option>
                        <option value="PENDIENTE">Pendientes</option>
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
                                        <th className={`${TH} text-left`}>Egreso</th>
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
                                        const pago = ESTADOS_PAGO[e.estado_pago ?? ''];
                                        const pendiente = Number(e.monto_pendiente || 0);
                                        return (
                                            <tr
                                                key={e.id}
                                                className={`group hover:bg-slate-50 dark:hover:bg-white/[0.03] ${anulado ? 'opacity-60' : ''}`}
                                            >
                                                <td className="px-3 py-2">
                                                    <Link
                                                        href={`/egresos/${e.id}`}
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
                                                        className={`font-semibold ${anulado ? 'text-slate-400 line-through' : 'text-rose-600 dark:text-rose-400'}`}
                                                    >
                                                        {bs(e.total)}
                                                    </span>
                                                    {pendiente > 0 && !anulado && (
                                                        <div className="text-[11px] text-amber-600 dark:text-amber-400">debe {bs(pendiente)}</div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2">
                                                    <div className="flex flex-wrap gap-1">
                                                        {anulado ? (
                                                            <Pill clase="bg-slate-100 text-slate-600 ring-slate-200 dark:bg-white/[0.05] dark:text-slate-400 dark:ring-white/10">
                                                                Anulado
                                                            </Pill>
                                                        ) : pago ? (
                                                            <Pill clase={pago.clase}>{pago.texto}</Pill>
                                                        ) : (
                                                            <Pill clase="bg-slate-100 text-slate-600 ring-slate-200 dark:bg-white/[0.05] dark:text-slate-300 dark:ring-white/10">
                                                                {e.estado_documento?.nombre ?? '—'}
                                                            </Pill>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="sticky right-0 bg-white px-3 py-2 group-hover:bg-slate-50 dark:bg-[#10151c] dark:group-hover:bg-[#141a22]">
                                                    <div className="flex justify-end gap-1">
                                                        <Link
                                                            href={`/egresos/${e.id}`}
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
                                {hayFiltros ? 'Ningún egreso coincide con los filtros' : 'Todavía no hay egresos registrados'}
                            </p>
                            <p className="max-w-sm text-xs text-slate-500 dark:text-slate-400">
                                {hayFiltros
                                    ? 'Prueba con otro rango de fechas o quita algún filtro.'
                                    : 'Registra aquí los gastos y pagos de la empresa (servicios, sueldos, compras menores) para llevar su control.'}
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
                                can('egresos.create') && (
                                    <Link
                                        href="/egresos/create"
                                        className="mt-2 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-rose-700"
                                    >
                                        <Plus className="h-4 w-4" /> Registrar el primer egreso
                                    </Link>
                                )
                            )}
                        </div>
                    )}

                    {/* Paginación */}
                    {egresos.last_page > 1 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-xs dark:border-white/[0.07]">
                            <span className="text-slate-500 dark:text-slate-400">
                                <span className={NUM}>
                                    {egresos.from}–{egresos.to}
                                </span>{' '}
                                de <span className={NUM}>{egresos.total}</span>
                            </span>
                            <div className="flex items-center gap-1">
                                {(egresos.links ?? []).map((l, i) => {
                                    const esPrev = i === 0;
                                    const esNext = i === (egresos.links?.length ?? 0) - 1;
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

                {resumen && resumen.pendiente > 0 && !inicial.estado_pago && (
                    <button
                        type="button"
                        onClick={() => set('estado_pago', 'PENDIENTE', true)}
                        className="inline-flex items-center gap-1.5 self-start text-xs font-medium text-amber-700 hover:underline dark:text-amber-300"
                    >
                        <Clock className="h-3.5 w-3.5" /> Ver solo los pendientes de pago
                    </button>
                )}
            </div>

            {imprimir && (
                <OutputSelectionModal
                    isOpen={!!imprimir}
                    onClose={() => setImprimir(null)}
                    documentoId={imprimir.id}
                    tipoDocumento="egreso"
                    documentoInfo={{ numero: imprimir.numero, fecha: imprimir.fecha, monto: Number(imprimir.total) }}
                />
            )}
        </AppLayout>
    );
}
