import AppLayout from '@/layouts/app-layout';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, History, Search, X } from 'lucide-react';
import { FormEvent, Fragment, useState } from 'react';

interface Cambio {
    campo: string;
    antes: string | null;
    despues: string | null;
}

interface Registro {
    id: number;
    fecha: string;
    usuario: string;
    modulo: string;
    evento: string;
    descripcion: string;
    url: string | null;
    cambios: Cambio[];
    datos: { campo: string; valor: string }[];
    origen: string | null;
    ip: string | null;
    dispositivo: string | null;
}

interface Filtros {
    usuario_id?: string;
    modulo?: string;
    evento?: string;
    desde?: string;
    hasta?: string;
    buscar?: string;
}

interface PageProps extends InertiaPageProps {
    registros: {
        data: Registro[];
        current_page: number;
        last_page: number;
        total: number;
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    filtros: Filtros;
    usuarios: { id: number; name: string }[];
    modulos: Record<string, string>;
    eventos: Record<string, string>;
}

const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const TH = 'px-3 py-2 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CAMPO =
    'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:border-white/10 dark:bg-[#0c1117] dark:text-slate-100 dark:focus:ring-white/10';
const BOTON =
    'inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.05]';

const VERDE = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
const ROJO = 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300';
const GRIS = 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300';

const COLOR_EVENTO: Record<string, string> = {
    inicio_sesion: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    cierre_sesion: GRIS,
    creado: VERDE,
    aprobado: VERDE,
    editado: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    confirmado: VERDE,
    finalizado: VERDE,
    despachado: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    convertido: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
    rechazado: ROJO,
    anulado: ROJO,
    eliminado: ROJO,
};

const fechaHora = (iso: string) => {
    const f = new Date(iso);
    return {
        dia: f.toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' }),
        hora: f.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    };
};

export default function BitacoraIndex() {
    const { registros, filtros, usuarios, modulos, eventos } = usePage<PageProps>().props;
    const [abierto, setAbierto] = useState<number | null>(null);
    const [buscar, setBuscar] = useState(filtros.buscar ?? '');

    const filtrar = (cambio: Filtros) => {
        const datos = Object.fromEntries(Object.entries({ ...filtros, ...cambio }).filter(([, v]) => v));
        router.get('/bitacora', datos, { preserveState: true, preserveScroll: true, replace: true });
    };

    const enviarBusqueda = (e: FormEvent) => {
        e.preventDefault();
        filtrar({ buscar: buscar.trim() });
    };

    const limpiar = () => {
        setBuscar('');
        router.get('/bitacora', {}, { preserveState: true, replace: true });
    };

    const hayFiltros = Object.keys(filtros).length > 0;

    return (
        <AppLayout breadcrumbs={[{ title: 'Bitácora', href: '/bitacora' }]}>
            <Head title="Bitácora" />
            <div className="flex flex-col gap-3 p-3 md:p-4">
                <section className={CARD}>
                    <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                            <History className="h-4.5 w-4.5" />
                        </span>
                        <div>
                            <h1 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">Bitácora</h1>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Quién hizo qué y cuándo: sesiones, ventas, compras, proformas, entregas, egresos e ingresos. Guarda los últimos
                                12 meses.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                        <form onSubmit={enviarBusqueda} className="relative w-full sm:w-56">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <input
                                type="search"
                                aria-label="Buscar por número de documento"
                                value={buscar}
                                onChange={(e) => setBuscar(e.target.value)}
                                placeholder="N.º de documento + Enter"
                                className={`${CAMPO} w-full pl-8`}
                            />
                        </form>
                        <select
                            aria-label="Usuario"
                            value={filtros.usuario_id ?? ''}
                            onChange={(e) => filtrar({ usuario_id: e.target.value })}
                            className={`${CAMPO} max-w-56`}
                        >
                            <option value="">Todos los usuarios</option>
                            {usuarios.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.name}
                                </option>
                            ))}
                        </select>
                        <select aria-label="Módulo" value={filtros.modulo ?? ''} onChange={(e) => filtrar({ modulo: e.target.value })} className={CAMPO}>
                            <option value="">Todos los módulos</option>
                            {Object.entries(modulos).map(([k, v]) => (
                                <option key={k} value={k}>
                                    {v}
                                </option>
                            ))}
                        </select>
                        <select aria-label="Acción" value={filtros.evento ?? ''} onChange={(e) => filtrar({ evento: e.target.value })} className={CAMPO}>
                            <option value="">Todas las acciones</option>
                            {Object.entries(eventos).map(([k, v]) => (
                                <option key={k} value={k}>
                                    {v}
                                </option>
                            ))}
                        </select>
                        <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            Desde
                            <input type="date" value={filtros.desde ?? ''} onChange={(e) => filtrar({ desde: e.target.value })} className={CAMPO} />
                        </label>
                        <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            Hasta
                            <input type="date" value={filtros.hasta ?? ''} onChange={(e) => filtrar({ hasta: e.target.value })} className={CAMPO} />
                        </label>
                        {hayFiltros && (
                            <button type="button" onClick={limpiar} className={BOTON}>
                                <X className="h-3.5 w-3.5" /> Limpiar
                            </button>
                        )}
                    </div>
                </section>

                <section className={`${CARD} overflow-x-auto`}>
                    <table className="w-full text-sm">
                        <thead className="border-b border-slate-200 text-left dark:border-white/[0.07]">
                            <tr>
                                <th className={TH}>Fecha</th>
                                <th className={TH}>Usuario</th>
                                <th className={TH}>Acción</th>
                                <th className={TH}>Detalle</th>
                                <th className={TH}>Desde</th>
                            </tr>
                        </thead>
                        <tbody>
                            {registros.data.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-3 py-10 text-center text-slate-500 dark:text-slate-400">
                                        {hayFiltros
                                            ? 'Ninguna acción coincide con los filtros.'
                                            : 'Todavía no hay acciones registradas. Aparecen a medida que se usa el sistema.'}
                                    </td>
                                </tr>
                            )}
                            {registros.data.map((r) => {
                                const { dia, hora } = fechaHora(r.fecha);
                                const esAbierto = abierto === r.id;
                                return (
                                    <Fragment key={r.id}>
                                        <tr
                                            onClick={() => setAbierto(esAbierto ? null : r.id)}
                                            className="cursor-pointer border-b border-slate-100 transition hover:bg-slate-50 dark:border-white/[0.05] dark:hover:bg-white/[0.03]"
                                        >
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                <button
                                                    type="button"
                                                    aria-expanded={esAbierto}
                                                    aria-label="Ver detalle"
                                                    className="mr-2 align-middle text-slate-400"
                                                >
                                                    {esAbierto ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                                </button>
                                                <span className="text-slate-900 tabular-nums dark:text-slate-100">{dia}</span>{' '}
                                                <span className="text-slate-500 tabular-nums dark:text-slate-400">{hora}</span>
                                            </td>
                                            <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100">{r.usuario}</td>
                                            <td className="px-3 py-2.5">
                                                <span
                                                    className={`rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${COLOR_EVENTO[r.evento] ?? GRIS}`}
                                                >
                                                    {eventos[r.evento] ?? r.evento}
                                                </span>
                                            </td>
                                            <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                                                {r.descripcion}
                                                {r.cambios.length > 0 && (
                                                    <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                                                        {r.cambios.length === 1 ? '1 cambio' : `${r.cambios.length} cambios`}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">{r.origen}</td>
                                        </tr>
                                        {esAbierto && (
                                            <tr className="border-b border-slate-100 bg-slate-50/60 dark:border-white/[0.05] dark:bg-white/[0.02]">
                                                <td colSpan={5} className="px-4 py-3 md:pl-10">
                                                    <Detalle registro={r} />
                                                </td>
                                            </tr>
                                        )}
                                    </Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </section>

                {registros.total > 0 && (
                    <div className="flex items-center justify-between px-1 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                            {registros.total.toLocaleString('es-BO')} acciones · página {registros.current_page} de {registros.last_page}
                        </span>
                        <div className="flex gap-2">
                            {registros.prev_page_url && (
                                <Link href={registros.prev_page_url} className={BOTON}>
                                    <ChevronLeft className="h-4 w-4" /> Más recientes
                                </Link>
                            )}
                            {registros.next_page_url && (
                                <Link href={registros.next_page_url} className={BOTON}>
                                    Más antiguas <ChevronRight className="h-4 w-4" />
                                </Link>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </AppLayout>
    );
}

function Detalle({ registro: r }: { registro: Registro }) {
    return (
        <div className="flex flex-col gap-3 text-sm">
            {r.cambios.length > 0 && (
                <ul className="flex flex-col gap-1.5">
                    {r.cambios.map((c, i) => (
                        <li key={i} className="flex flex-wrap items-baseline gap-x-2">
                            <span className="min-w-40 text-slate-500 dark:text-slate-400">{c.campo}</span>
                            <span className="whitespace-pre-line text-rose-700 dark:text-rose-300">{c.antes ?? 'vacío'}</span>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 self-center text-slate-400" />
                            <span className="font-medium whitespace-pre-line text-emerald-700 dark:text-emerald-300">{c.despues ?? 'vacío'}</span>
                        </li>
                    ))}
                </ul>
            )}
            {r.datos.length > 0 && (
                <dl className="flex flex-wrap gap-x-6 gap-y-1.5">
                    {r.datos.map((d) => (
                        <div key={d.campo}>
                            <dt className="text-xs text-slate-500 dark:text-slate-400">{d.campo}</dt>
                            <dd className="text-slate-900 dark:text-slate-100">{d.valor}</dd>
                        </div>
                    ))}
                </dl>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                {r.url && (
                    <Link href={r.url} className="font-medium text-indigo-600 hover:underline dark:text-indigo-300">
                        Ver documento
                    </Link>
                )}
                {r.ip && <span>IP {r.ip}</span>}
                {r.dispositivo && <span className="break-all">{r.dispositivo}</span>}
            </div>
        </div>
    );
}
