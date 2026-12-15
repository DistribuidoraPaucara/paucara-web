/**
 * Page: Cajas/ReportesDiarios
 *
 * Revisión de todos los cierres de caja (todos los usuarios): filtros, totales del
 * resultado filtrado, estado de revisión (Pendiente / Consolidada / Rechazada / Corregida),
 * detalle, impresión y descarga de PDF.
 */

import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { Pagination } from '@/presentation/components/ui/pagination';
import { type BreadcrumbItem } from '@/types';
import { Head, router } from '@inertiajs/react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { ArrowRight, Download, Eye, FileBarChart, MessageSquare, Printer, Search, X } from 'lucide-react';
import { useState } from 'react';

interface CierreDiario {
    id: number;
    apertura_caja_id: number;
    usuario_id: number;
    fecha_ejecucion: string;
    fecha_apertura: string | null;
    apertura_monto: number;
    total_monto_esperado: number;
    total_monto_real: number;
    total_diferencias: number;
    observaciones: string | null;
    usuario: { id: number | null; name: string };
    caja: { id: number; nombre: string };
    estado_cierre: { codigo: string; nombre: string } | null;
    verificador: string | null;
    fecha_verificacion: string | null;
    observaciones_verificacion: string | null;
    observaciones_rechazo: string | null;
}

interface Usuario {
    id: number;
    name: string;
}

interface Filtros {
    busqueda?: string;
    desde?: string;
    hasta?: string;
    usuario_id?: string;
    solo_discrepancias?: boolean;
    estado?: string;
}

interface PaginationLink {
    url: string | null;
    label: string;
    active: boolean;
}

interface Props {
    cierres: {
        data: CierreDiario[];
        links: PaginationLink[];
        total: number;
        per_page: number;
        current_page: number;
        last_page: number;
    };
    estadisticas: {
        total_cierres: number;
        total_esperado: number;
        total_contado: number;
        con_faltante: number;
        total_faltante: number;
        con_sobrante: number;
        total_sobrante: number;
        pendientes: number;
    };
    usuarios: Usuario[];
    filtros: Filtros;
}

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Admin', href: '/admin/dashboard' },
    { title: 'Cajas', href: '/cajas' },
    { title: 'Reportes diarios', href: '/cajas/admin/reportes-diarios' },
];

const URL_BASE = '/cajas/admin/reportes-diarios';

const NUM = 'font-mono tabular-nums tracking-tight';
const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const LABEL = 'mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400';
const CAMPO =
    'h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 focus:outline-none dark:border-white/[0.08] dark:bg-[#10151c] dark:text-slate-100 dark:focus:border-blue-400';
const BTN_ICONO =
    'inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const TH = 'px-3 py-2 text-left text-[11px] font-medium tracking-wider whitespace-nowrap text-slate-500 uppercase dark:text-slate-400';

const fmtBs = (n: number) => `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtFecha = (iso: string | null, patron = 'dd/MM/yy HH:mm') => (iso ? format(parseISO(iso), patron, { locale: es }) : '—');

const TONO = {
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900',
    red: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
    amber: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900',
    blue: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-900',
    slate: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
} as const;
const DOT = { green: 'bg-emerald-500', red: 'bg-rose-500', amber: 'bg-amber-500', blue: 'bg-blue-500', slate: 'bg-slate-400' } as const;
type Tono = keyof typeof TONO;

function Pill({ tono, children, title }: { tono: Tono; children: React.ReactNode; title?: string }) {
    return (
        <span
            title={title}
            className={`inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${TONO[tono]}`}
        >
            <span className={`h-1.5 w-1.5 rounded-full ${DOT[tono]}`} />
            {children}
        </span>
    );
}

const ESTADOS: Record<string, { tono: Tono; texto: string }> = {
    PENDIENTE: { tono: 'amber', texto: 'Pendiente' },
    CONSOLIDADA: { tono: 'green', texto: 'Consolidada' },
    RECHAZADA: { tono: 'red', texto: 'Rechazada' },
    CORREGIDA: { tono: 'blue', texto: 'Corregida' },
};

function Diferencia({ valor }: { valor: number }) {
    const dif = Number(valor);
    if (Math.abs(dif) < 0.005) return <Pill tono="green">Cuadra</Pill>;
    return (
        <span className={`font-semibold ${NUM} ${dif < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`}>
            {dif > 0 ? '+' : '−'}
            {fmtBs(Math.abs(dif))}
            <span className="ml-1 text-[10px] font-medium uppercase">{dif < 0 ? 'falta' : 'sobra'}</span>
        </span>
    );
}

export default function ReportesDiarios({ cierres, estadisticas, usuarios, filtros }: Props) {
    const [busqueda, setBusqueda] = useState(filtros.busqueda || '');
    const [desde, setDesde] = useState(filtros.desde || '');
    const [hasta, setHasta] = useState(filtros.hasta || '');
    const [usuarioId, setUsuarioId] = useState(filtros.usuario_id ? String(filtros.usuario_id) : '');
    const [estado, setEstado] = useState(filtros.estado || '');
    const [soloDiscrepancias, setSoloDiscrepancias] = useState(filtros.solo_discrepancias || false);
    const [cierreSeleccionado, setCierreSeleccionado] = useState<CierreDiario | null>(null);

    const consultar = (
        cambios: Partial<{ busqueda: string; desde: string; hasta: string; usuario_id: string; estado: string; solo_discrepancias: boolean }> = {},
    ) => {
        const valores = { busqueda: busqueda.trim(), desde, hasta, usuario_id: usuarioId, estado, solo_discrepancias: soloDiscrepancias, ...cambios };
        const params: Record<string, string> = {};
        Object.entries(valores).forEach(([k, v]) => {
            if (v === true) params[k] = '1';
            else if (typeof v === 'string' && v !== '') params[k] = v;
        });
        router.get(URL_BASE, params, { preserveState: true, preserveScroll: true });
    };

    const limpiarFiltros = () => {
        setBusqueda('');
        setDesde('');
        setHasta('');
        setUsuarioId('');
        setEstado('');
        setSoloDiscrepancias(false);
        router.get(URL_BASE, {}, { preserveScroll: true });
    };

    const hayFiltrosActivos =
        !!filtros.busqueda || !!filtros.desde || !!filtros.hasta || !!filtros.usuario_id || !!filtros.estado || !!filtros.solo_discrepancias;

    const stats = [
        {
            label: 'Cierres',
            valor: String(estadisticas.total_cierres),
            sub: 'en el resultado',
            borde: 'border-t-blue-500',
            texto: 'text-blue-700 dark:text-blue-300',
            activo: estadisticas.total_cierres > 0,
        },
        {
            label: 'Contado',
            valor: fmtBs(estadisticas.total_contado),
            sub: `esperado ${fmtBs(estadisticas.total_esperado)}`,
            borde: 'border-t-indigo-500',
            texto: 'text-indigo-700 dark:text-indigo-300',
            activo: estadisticas.total_contado !== 0,
        },
        {
            label: 'Faltantes',
            valor: fmtBs(Math.abs(estadisticas.total_faltante)),
            sub: `${estadisticas.con_faltante} cierre(s)`,
            borde: 'border-t-rose-500',
            texto: 'text-rose-700 dark:text-rose-300',
            activo: estadisticas.con_faltante > 0,
        },
        {
            label: 'Sobrantes',
            valor: fmtBs(estadisticas.total_sobrante),
            sub: `${estadisticas.con_sobrante} cierre(s)`,
            borde: 'border-t-amber-500',
            texto: 'text-amber-700 dark:text-amber-300',
            activo: estadisticas.con_sobrante > 0,
        },
        {
            label: 'Pendientes de revisión',
            valor: String(estadisticas.pendientes),
            sub: 'sin consolidar',
            borde: 'border-t-orange-500',
            texto: 'text-orange-700 dark:text-orange-300',
            activo: estadisticas.pendientes > 0,
        },
    ];

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Reportes diarios de cajas" />

            <div className="mx-auto max-w-7xl space-y-4 p-4 sm:px-6 lg:px-8">
                {/* Encabezado */}
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white dark:bg-blue-500">
                            <FileBarChart className="h-5 w-5" />
                        </div>
                        <div>
                            <p className={EYEBROW}>Finanzas · Caja</p>
                            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Reportes diarios</h1>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Todos los cierres de caja de todos los usuarios, para revisar y consolidar
                            </p>
                        </div>
                    </div>
                </header>

                <section className={`${CARD} overflow-hidden`}>
                    {/* Totales del resultado filtrado */}
                    <dl className="grid grid-cols-2 gap-px bg-slate-200 md:grid-cols-5 dark:bg-white/[0.07]">
                        {stats.map((s) => (
                            <div
                                key={s.label}
                                className={`border-t-2 bg-white px-4 py-3 dark:bg-[#10151c] ${s.activo ? s.borde : 'border-t-transparent'}`}
                            >
                                <dt className={EYEBROW}>{s.label}</dt>
                                <dd className={`mt-1 text-lg font-semibold ${NUM} ${s.activo ? s.texto : 'text-slate-300 dark:text-slate-600'}`}>
                                    {s.valor}
                                </dd>
                                <dd className="text-[11px] text-slate-500 dark:text-slate-400">{s.sub}</dd>
                            </div>
                        ))}
                    </dl>

                    {/* Filtros */}
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            consultar();
                        }}
                        className="grid grid-cols-2 items-end gap-3 border-y border-slate-200 bg-blue-50/40 px-4 py-3 md:grid-cols-4 lg:grid-cols-7 dark:border-white/[0.07] dark:bg-white/[0.02]"
                    >
                        <div className="col-span-2">
                            <label className={LABEL}>Buscar</label>
                            <div className="relative">
                                <Search className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="N.º de cierre, de apertura o usuario"
                                    value={busqueda}
                                    onChange={(e) => setBusqueda(e.target.value)}
                                    className={`${CAMPO} pl-7`}
                                />
                            </div>
                        </div>
                        <div>
                            <label className={LABEL}>Desde</label>
                            <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className={CAMPO} />
                        </div>
                        <div>
                            <label className={LABEL}>Hasta</label>
                            <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className={CAMPO} />
                        </div>
                        <div>
                            <label className={LABEL}>Usuario</label>
                            <select
                                value={usuarioId}
                                onChange={(e) => {
                                    setUsuarioId(e.target.value);
                                    consultar({ usuario_id: e.target.value });
                                }}
                                className={CAMPO}
                            >
                                <option value="">Todos</option>
                                {usuarios.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={LABEL}>Revisión</label>
                            <select
                                value={estado}
                                onChange={(e) => {
                                    setEstado(e.target.value);
                                    consultar({ estado: e.target.value });
                                }}
                                className={CAMPO}
                            >
                                <option value="">Todas</option>
                                <option value="PENDIENTE">Pendientes</option>
                                <option value="CONSOLIDADA">Consolidadas</option>
                                <option value="RECHAZADA">Rechazadas</option>
                                <option value="CORREGIDA">Corregidas</option>
                            </select>
                        </div>
                        <div className="flex gap-2">
                            <button
                                type="submit"
                                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 text-xs font-medium text-white transition hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600"
                            >
                                <Search className="h-3.5 w-3.5" /> Buscar
                            </button>
                            {hayFiltrosActivos && (
                                <button
                                    type="button"
                                    onClick={limpiarFiltros}
                                    title="Limpiar filtros"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 dark:border-white/[0.08] dark:bg-transparent dark:text-slate-300 dark:hover:bg-white/[0.04]"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                        <label className="col-span-2 flex cursor-pointer items-center gap-2 text-xs text-slate-600 md:col-span-4 lg:col-span-7 dark:text-slate-300">
                            <input
                                type="checkbox"
                                checked={soloDiscrepancias}
                                onChange={(e) => {
                                    setSoloDiscrepancias(e.target.checked);
                                    consultar({ solo_discrepancias: e.target.checked });
                                }}
                                className="h-3.5 w-3.5 rounded border-slate-300 accent-rose-600 dark:border-slate-600"
                            />
                            Solo cierres con faltante o sobrante
                        </label>
                    </form>

                    {/* Tabla */}
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead className="bg-blue-50/80 dark:bg-[#0e1620]">
                                <tr>
                                    <th className={TH}>Cierre</th>
                                    <th className={TH}>Caja / usuario</th>
                                    <th className={TH}>Apertura → cierre</th>
                                    <th className={`${TH} text-right`}>Inicial</th>
                                    <th className={`${TH} text-right`}>Esperado</th>
                                    <th className={`${TH} text-right`}>Contado</th>
                                    <th className={`${TH} text-right`}>Diferencia</th>
                                    <th className={TH}>Revisión</th>
                                    <th className={`${TH} text-right`}>Acciones</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                {cierres.data.length > 0 ? (
                                    cierres.data.map((c) => {
                                        const est = c.estado_cierre ? ESTADOS[c.estado_cierre.codigo] : undefined;
                                        const notaRevision = c.observaciones_rechazo || c.observaciones_verificacion;
                                        return (
                                            <tr key={c.id} className="align-top transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03]">
                                                <td className="px-3 py-2 whitespace-nowrap">
                                                    <span className={`font-semibold text-blue-700 dark:text-blue-400 ${NUM}`}>#{c.id}</span>
                                                    <span className={`block text-[11px] text-slate-400 ${NUM}`}>apertura #{c.apertura_caja_id}</span>
                                                </td>
                                                <td className="px-3 py-2">
                                                    <span className="font-medium text-slate-800 dark:text-slate-100">{c.caja.nombre}</span>
                                                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">{c.usuario.name}</span>
                                                    {c.observaciones && (
                                                        <span
                                                            title={c.observaciones}
                                                            className="mt-0.5 flex max-w-[16rem] items-center gap-1 truncate text-[11px] text-slate-400 italic"
                                                        >
                                                            <MessageSquare className="h-3 w-3 shrink-0" />
                                                            <span className="truncate">{c.observaciones}</span>
                                                        </span>
                                                    )}
                                                </td>
                                                <td className={`px-3 py-2 whitespace-nowrap text-slate-600 dark:text-slate-300 ${NUM}`}>
                                                    <span className="inline-flex items-center gap-1">
                                                        {fmtFecha(c.fecha_apertura)}
                                                        <ArrowRight className="h-3 w-3 text-slate-400" />
                                                        {fmtFecha(c.fecha_ejecucion)}
                                                    </span>
                                                </td>
                                                <td className={`px-3 py-2 text-right whitespace-nowrap text-blue-700 dark:text-blue-300 ${NUM}`}>
                                                    {fmtBs(c.apertura_monto)}
                                                </td>
                                                <td className={`px-3 py-2 text-right whitespace-nowrap text-indigo-700 dark:text-indigo-300 ${NUM}`}>
                                                    {fmtBs(c.total_monto_esperado)}
                                                </td>
                                                <td
                                                    className={`px-3 py-2 text-right font-semibold whitespace-nowrap text-slate-900 dark:text-slate-100 ${NUM}`}
                                                >
                                                    {fmtBs(c.total_monto_real)}
                                                </td>
                                                <td className="px-3 py-2 text-right whitespace-nowrap">
                                                    <Diferencia valor={c.total_diferencias} />
                                                </td>
                                                <td className="px-3 py-2">
                                                    {est ? (
                                                        <Pill tono={est.tono} title={c.estado_cierre?.nombre}>
                                                            {est.texto}
                                                        </Pill>
                                                    ) : (
                                                        <Pill tono="slate">Sin estado</Pill>
                                                    )}
                                                    {c.verificador && (
                                                        <span className="mt-0.5 block text-[11px] whitespace-nowrap text-slate-500 dark:text-slate-400">
                                                            {c.verificador} · {fmtFecha(c.fecha_verificacion, 'dd/MM HH:mm')}
                                                        </span>
                                                    )}
                                                    {notaRevision && (
                                                        <span
                                                            title={notaRevision}
                                                            className="block max-w-[12rem] truncate text-[11px] text-slate-400 italic"
                                                        >
                                                            {notaRevision}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2">
                                                    <div className="flex justify-end gap-0.5">
                                                        <button
                                                            type="button"
                                                            title="Ver detalle"
                                                            className={BTN_ICONO}
                                                            onClick={() => router.visit(`${URL_BASE}/${c.id}`)}
                                                        >
                                                            <Eye className="h-4 w-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            title="Imprimir"
                                                            className={BTN_ICONO}
                                                            onClick={() => setCierreSeleccionado(c)}
                                                        >
                                                            <Printer className="h-4 w-4" />
                                                        </button>
                                                        <a
                                                            title="Descargar PDF (A4)"
                                                            className={BTN_ICONO}
                                                            href={`${URL_BASE}/${c.id}/descargar?formato=A4`}
                                                        >
                                                            <Download className="h-4 w-4" />
                                                        </a>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={9} className="px-4 py-12 text-center">
                                            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">No hay cierres con estos filtros</p>
                                            {hayFiltrosActivos && (
                                                <button
                                                    type="button"
                                                    onClick={limpiarFiltros}
                                                    className="mt-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                                                >
                                                    Limpiar filtros
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {cierres.last_page > 1 && (
                        <div className="border-t border-slate-200 bg-blue-50/40 p-3 dark:border-white/[0.07] dark:bg-white/[0.02]">
                            <Pagination
                                links={cierres.links}
                                onPageChange={(url: string) => url && router.get(url, {}, { preserveScroll: true })}
                                currentPage={cierres.current_page}
                                totalPages={cierres.last_page}
                                totalItems={cierres.total}
                                itemsPerPage={cierres.per_page}
                            />
                        </div>
                    )}
                </section>
            </div>

            {cierreSeleccionado && (
                <OutputSelectionModal
                    isOpen
                    onClose={() => setCierreSeleccionado(null)}
                    documentoId={cierreSeleccionado.apertura_caja_id}
                    tipoDocumento="caja"
                    printType="cierre"
                    documentoInfo={{
                        numero: `Cierre #${cierreSeleccionado.id}`,
                        fecha: fmtFecha(cierreSeleccionado.fecha_ejecucion, 'dd/MM/yyyy HH:mm'),
                    }}
                />
            )}
        </AppLayout>
    );
}
