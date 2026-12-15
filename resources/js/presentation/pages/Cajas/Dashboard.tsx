/**
 * Page: Cajas/Dashboard
 *
 * Panel del administrador: qué cajas están abiertas y cuánto efectivo deberían tener,
 * los cierres hechos hoy, los cierres pendientes de revisión y la situación de cada caja.
 */

import AppLayout from '@/layouts/app-layout';
import { type BreadcrumbItem } from '@/types';
import { Head, Link } from '@inertiajs/react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { AlertTriangle, ArrowRight, Eye, FileBarChart, LayoutDashboard, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

interface Turno {
    id: number;
    caja_id: number;
    caja_nombre: string;
    user_id: number;
    usuario: string;
    fecha: string;
    monto_apertura: number;
    entradas_efectivo: number;
    salidas_efectivo: number;
    efectivo_esperado: number;
    banco_neto: number;
    total_ventas: number;
    cierre: {
        id: number;
        fecha: string;
        monto_esperado: number;
        monto_real: number;
        diferencia: number;
        estado: string | null;
    } | null;
}

interface CajaResumen {
    id: number;
    user_id: number;
    nombre: string;
    usuario: string;
    estado: 'abierta' | 'cerrada_hoy' | 'sin_actividad';
    abierta_desde: string | null;
    efectivo_esperado: number | null;
    ultimo_cierre: string | null;
    cierres_pendientes: number;
}

interface Props {
    cajas: CajaResumen[];
    turnos: Turno[];
    metricas: {
        total_cajas: number;
        cajas_abiertas: number;
        abiertas_dias_previos: number;
        efectivo_en_cajas: number;
        banco_en_cajas: number;
        ventas_en_cajas: number;
        cierres_hoy: number;
        contado_hoy: number;
        faltante_hoy: number;
        sobrante_hoy: number;
        cierres_pendientes: number;
    };
}

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Admin', href: '/admin/dashboard' },
    { title: 'Cajas', href: '/cajas' },
    { title: 'Panel de cajas', href: '/cajas/admin/dashboard' },
];

// ── Estilo ───────────────────────────────────────────────────────────────────
const NUM = 'font-mono tabular-nums tracking-tight';
const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const BTN_GHOST =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 dark:border-white/[0.08] dark:bg-transparent dark:text-slate-200 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const BTN_ICONO =
    'inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const TH = 'px-3 py-2 text-left text-[11px] font-medium tracking-wider whitespace-nowrap text-slate-500 uppercase dark:text-slate-400';

const fmtBs = (n: number) => `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtFecha = (iso: string | null, patron = 'dd/MM HH:mm') => (iso ? format(parseISO(iso), patron, { locale: es }) : '—');
const diasAbierta = (iso: string) => differenceInCalendarDays(new Date(), parseISO(iso));

const TONO = {
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900',
    red: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
    amber: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900',
    orange: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:ring-orange-900',
    blue: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-900',
    slate: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
} as const;
const DOT = {
    green: 'bg-emerald-500',
    red: 'bg-rose-500',
    amber: 'bg-amber-500',
    orange: 'bg-orange-500',
    blue: 'bg-blue-500',
    slate: 'bg-slate-400',
} as const;
type Tono = keyof typeof TONO;

function Pill({ tono, children }: { tono: Tono; children: React.ReactNode }) {
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${TONO[tono]}`}
        >
            <span className={`h-1.5 w-1.5 rounded-full ${DOT[tono]}`} />
            {children}
        </span>
    );
}

const ESTADO_CIERRE: Record<string, { tono: Tono; texto: string }> = {
    PENDIENTE: { tono: 'amber', texto: 'Pendiente' },
    CONSOLIDADA: { tono: 'green', texto: 'Consolidada' },
    RECHAZADA: { tono: 'red', texto: 'Rechazada' },
    CORREGIDA: { tono: 'blue', texto: 'Corregida' },
};

function EstadoTurno({ turno }: { turno: Turno }) {
    if (turno.cierre) {
        const e = ESTADO_CIERRE[turno.cierre.estado ?? ''];
        return <Pill tono={e?.tono ?? 'slate'}>{e ? `Cerrada · ${e.texto}` : 'Cerrada'}</Pill>;
    }
    const dias = diasAbierta(turno.fecha);
    return dias > 0 ? <Pill tono="orange">Abierta · {dias === 1 ? 'desde ayer' : `hace ${dias} días`}</Pill> : <Pill tono="green">Abierta</Pill>;
}

function Diferencia({ valor }: { valor: number }) {
    if (Math.abs(valor) < 0.005) return <Pill tono="green">Cuadra</Pill>;
    return (
        <span className={`font-semibold ${NUM} ${valor < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`}>
            {valor > 0 ? '+' : '−'}
            {fmtBs(Math.abs(valor))}
        </span>
    );
}

type FiltroCajas = 'todas' | 'abierta' | 'cerrada_hoy' | 'sin_actividad' | 'pendientes';

export default function Dashboard({ cajas, turnos, metricas }: Props) {
    const [busqueda, setBusqueda] = useState('');
    const [filtro, setFiltro] = useState<FiltroCajas>('todas');

    const hoy = format(new Date(), "EEEE, d 'de' MMMM", { locale: es });
    const hoyLargo = hoy.charAt(0).toUpperCase() + hoy.slice(1);

    const atrasadas = turnos.filter((t) => !t.cierre && diasAbierta(t.fecha) > 1);

    const conteo = useMemo(
        () => ({
            todas: cajas.length,
            abierta: cajas.filter((c) => c.estado === 'abierta').length,
            cerrada_hoy: cajas.filter((c) => c.estado === 'cerrada_hoy').length,
            sin_actividad: cajas.filter((c) => c.estado === 'sin_actividad').length,
            pendientes: cajas.filter((c) => c.cierres_pendientes > 0).length,
        }),
        [cajas],
    );

    const cajasFiltradas = useMemo(() => {
        const texto = busqueda.trim().toLowerCase();
        return cajas.filter((c) => {
            if (filtro === 'pendientes' ? c.cierres_pendientes === 0 : filtro !== 'todas' && c.estado !== filtro) return false;
            return !texto || c.nombre.toLowerCase().includes(texto) || c.usuario.toLowerCase().includes(texto);
        });
    }, [cajas, busqueda, filtro]);

    const kpis = [
        {
            label: 'Cajas abiertas',
            valor: `${metricas.cajas_abiertas}`,
            sufijo: ` / ${metricas.total_cajas}`,
            sub: metricas.abiertas_dias_previos > 0 ? `${metricas.abiertas_dias_previos} abierta(s) desde días anteriores` : 'todas abiertas hoy',
            borde: 'border-t-emerald-500',
            texto: 'text-emerald-700 dark:text-emerald-300',
        },
        {
            label: 'Efectivo en cajas abiertas',
            valor: fmtBs(metricas.efectivo_en_cajas),
            sub: `ventas de esos turnos ${fmtBs(metricas.ventas_en_cajas)}`,
            borde: 'border-t-indigo-500',
            texto: 'text-indigo-700 dark:text-indigo-300',
            fondo: '!bg-indigo-50/50 dark:!bg-indigo-500/[0.06]',
        },
        {
            label: 'Va al banco',
            valor: fmtBs(metricas.banco_en_cajas),
            sub: 'transferencias / QR, no se cuentan',
            borde: 'border-t-blue-500',
            texto: 'text-blue-700 dark:text-blue-300',
        },
        {
            label: 'Cierres de hoy',
            valor: `${metricas.cierres_hoy}`,
            sub:
                metricas.cierres_hoy === 0
                    ? 'ninguna caja cerrada hoy'
                    : metricas.faltante_hoy < 0
                      ? `faltante ${fmtBs(Math.abs(metricas.faltante_hoy))}`
                      : metricas.sobrante_hoy > 0
                        ? `sobrante ${fmtBs(metricas.sobrante_hoy)}`
                        : `contado ${fmtBs(metricas.contado_hoy)} · cuadran`,
            borde: metricas.faltante_hoy < 0 ? 'border-t-rose-500' : 'border-t-slate-400',
            texto: metricas.faltante_hoy < 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-800 dark:text-slate-100',
        },
        {
            label: 'Pendientes de revisión',
            valor: `${metricas.cierres_pendientes}`,
            sub: 'cierres sin consolidar',
            borde: 'border-t-amber-500',
            texto: 'text-amber-700 dark:text-amber-300',
            href: '/cajas/admin/reportes-diarios?estado=PENDIENTE',
        },
    ];

    const FILTROS: Array<{ v: FiltroCajas; label: string; activo: string }> = [
        { v: 'todas', label: 'Todas', activo: 'bg-blue-600 text-white ring-blue-600 dark:bg-blue-500' },
        { v: 'abierta', label: 'Abiertas', activo: 'bg-emerald-600 text-white ring-emerald-600 dark:bg-emerald-500' },
        { v: 'cerrada_hoy', label: 'Cerradas hoy', activo: 'bg-slate-700 text-white ring-slate-700 dark:bg-slate-500' },
        { v: 'sin_actividad', label: 'Sin turno', activo: 'bg-slate-700 text-white ring-slate-700 dark:bg-slate-500' },
        { v: 'pendientes', label: 'Con pendientes', activo: 'bg-amber-600 text-white ring-amber-600 dark:bg-amber-500' },
    ];

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Panel de cajas" />

            <div className="mx-auto max-w-7xl space-y-4 p-4 sm:px-6 lg:px-8">
                {/* Encabezado */}
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white dark:bg-blue-500">
                            <LayoutDashboard className="h-5 w-5" />
                        </div>
                        <div>
                            <p className={EYEBROW}>Finanzas · Caja</p>
                            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Panel de cajas</h1>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{hoyLargo} · cajas abiertas, cierres de hoy y revisión</p>
                        </div>
                    </div>
                    <Link href="/cajas/admin/reportes-diarios" className={BTN_GHOST}>
                        <FileBarChart className="h-3.5 w-3.5" /> Reportes diarios
                    </Link>
                </header>

                {/* Aviso: cajas abiertas hace varios días */}
                {atrasadas.length > 0 && (
                    <div className="flex items-start gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-xs text-orange-800 dark:border-orange-500/20 dark:bg-orange-500/10 dark:text-orange-300">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                            <p className="font-semibold">
                                {atrasadas.length === 1 ? 'Hay 1 caja abierta' : `Hay ${atrasadas.length} cajas abiertas`} desde hace más de un día
                            </p>
                            <p>
                                {atrasadas.map((t, i) => (
                                    <span key={t.id}>
                                        {i > 0 && ' · '}
                                        <Link href={`/cajas/user/${t.user_id}`} className="font-medium underline-offset-2 hover:underline">
                                            {t.caja_nombre}
                                        </Link>{' '}
                                        ({diasAbierta(t.fecha)} días, {fmtBs(t.efectivo_esperado)} en efectivo)
                                    </span>
                                ))}
                            </p>
                        </div>
                    </div>
                )}

                {/* Indicadores */}
                <dl className={`${CARD} grid grid-cols-2 gap-px overflow-hidden !bg-slate-200 md:grid-cols-5 dark:!bg-white/[0.07]`}>
                    {kpis.map((k) => {
                        const contenido = (
                            <>
                                <dt className={EYEBROW}>{k.label}</dt>
                                <dd className={`mt-1 text-xl font-semibold ${NUM} ${k.texto}`}>
                                    {k.valor}
                                    {k.sufijo && <span className="text-sm text-slate-400">{k.sufijo}</span>}
                                </dd>
                                <dd className="text-[11px] text-slate-500 dark:text-slate-400">{k.sub}</dd>
                            </>
                        );
                        const clase = `block border-t-2 bg-white px-4 py-3 dark:bg-[#10151c] ${k.borde} ${k.fondo ?? ''}`;
                        return k.href ? (
                            <Link key={k.label} href={k.href} className={`${clase} transition hover:!bg-amber-50/60 dark:hover:!bg-amber-500/[0.06]`}>
                                {contenido}
                                <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                    Revisar <ArrowRight className="h-3 w-3" />
                                </span>
                            </Link>
                        ) : (
                            <div key={k.label} className={clase}>
                                {contenido}
                            </div>
                        );
                    })}
                </dl>

                {/* Turnos en curso y cierres de hoy */}
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex items-center justify-between px-4 py-3">
                        <div>
                            <p className={EYEBROW}>Turnos en curso y cierres de hoy</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Montos en efectivo; lo que va al banco se muestra aparte</p>
                        </div>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-blue-700 dark:text-blue-400">{turnos.length}</span> turno(s)
                        </span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead className="bg-blue-50/80 dark:bg-[#0e1620]">
                                <tr>
                                    <th className={TH}>Caja</th>
                                    <th className={TH}>Abierta → cerrada</th>
                                    <th className={`${TH} text-right`}>Inicial</th>
                                    <th className={`${TH} text-right`}>Entradas</th>
                                    <th className={`${TH} text-right`}>Salidas</th>
                                    <th className={`${TH} text-right`}>Esperado</th>
                                    <th className={`${TH} text-right`}>Banco</th>
                                    <th className={`${TH} text-right`}>Contado</th>
                                    <th className={`${TH} text-right`}>Diferencia</th>
                                    <th className={TH}>Estado</th>
                                    <th className={TH} />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                {turnos.length > 0 ? (
                                    turnos.map((t) => {
                                        const esperado = t.cierre ? t.cierre.monto_esperado : t.efectivo_esperado;
                                        return (
                                            <tr key={t.id} className="transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03]">
                                                <td className="px-3 py-2">
                                                    <span className="font-medium text-slate-800 dark:text-slate-100">{t.caja_nombre}</span>
                                                    <span className={`block text-[11px] text-slate-400 ${NUM}`}>
                                                        apertura #{t.id}
                                                        {t.cierre && ` · cierre #${t.cierre.id}`}
                                                    </span>
                                                </td>
                                                <td className={`px-3 py-2 whitespace-nowrap text-slate-600 dark:text-slate-300 ${NUM}`}>
                                                    {fmtFecha(t.fecha)}
                                                    <ArrowRight className="mx-1 inline h-3 w-3 text-slate-400" />
                                                    {t.cierre ? (
                                                        fmtFecha(t.cierre.fecha)
                                                    ) : (
                                                        <span className="text-emerald-600 dark:text-emerald-400">en curso</span>
                                                    )}
                                                </td>
                                                <td className={`px-3 py-2 text-right whitespace-nowrap text-blue-700 dark:text-blue-300 ${NUM}`}>
                                                    {fmtBs(t.monto_apertura)}
                                                </td>
                                                <td
                                                    className={`px-3 py-2 text-right whitespace-nowrap text-emerald-700 dark:text-emerald-400 ${NUM}`}
                                                >
                                                    +{fmtBs(t.entradas_efectivo)}
                                                </td>
                                                <td className={`px-3 py-2 text-right whitespace-nowrap text-rose-700 dark:text-rose-400 ${NUM}`}>
                                                    −{fmtBs(t.salidas_efectivo)}
                                                </td>
                                                <td
                                                    className={`px-3 py-2 text-right font-semibold whitespace-nowrap text-indigo-700 dark:text-indigo-300 ${NUM}`}
                                                >
                                                    {fmtBs(esperado)}
                                                </td>
                                                <td
                                                    className={`px-3 py-2 text-right whitespace-nowrap ${NUM} ${t.banco_neto ? 'text-blue-700 dark:text-blue-300' : 'text-slate-400'}`}
                                                >
                                                    {fmtBs(t.banco_neto)}
                                                </td>
                                                <td className={`px-3 py-2 text-right whitespace-nowrap ${NUM} text-slate-900 dark:text-slate-100`}>
                                                    {t.cierre ? fmtBs(t.cierre.monto_real) : <span className="text-slate-400">—</span>}
                                                </td>
                                                <td className="px-3 py-2 text-right whitespace-nowrap">
                                                    {t.cierre ? (
                                                        <Diferencia valor={t.cierre.diferencia} />
                                                    ) : (
                                                        <span className="text-slate-400">—</span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2">
                                                    <EstadoTurno turno={t} />
                                                </td>
                                                <td className="px-3 py-2 text-right">
                                                    <Link
                                                        href={t.cierre ? `/cajas/admin/reportes-diarios/${t.cierre.id}` : `/cajas/user/${t.user_id}`}
                                                        title={t.cierre ? 'Ver detalle del cierre' : 'Ver la caja'}
                                                        className={BTN_ICONO}
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </Link>
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={11} className="px-4 py-12 text-center">
                                            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                                No hay cajas abiertas ni cierres hoy
                                            </p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                Los turnos aparecerán aquí cuando se abra una caja
                                            </p>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* Todas las cajas */}
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                        <div className="flex flex-wrap gap-1.5">
                            {FILTROS.map((f) => (
                                <button
                                    key={f.v}
                                    type="button"
                                    onClick={() => setFiltro(f.v)}
                                    className={`rounded-md px-2.5 py-1 text-xs font-medium ring-1 transition ring-inset ${filtro === f.v ? f.activo : 'bg-white text-slate-600 ring-slate-200 hover:bg-blue-50 dark:bg-transparent dark:text-slate-300 dark:ring-white/[0.08]'}`}
                                >
                                    {f.label} <span className="opacity-70">{conteo[f.v]}</span>
                                </button>
                            ))}
                        </div>
                        <div className="relative w-full sm:w-60">
                            <Search className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                placeholder="Buscar caja o usuario"
                                className="h-8 w-full rounded-md border border-slate-200 bg-white pr-2.5 pl-7 text-xs text-slate-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 focus:outline-none dark:border-white/[0.08] dark:bg-[#10151c] dark:text-slate-100"
                            />
                        </div>
                    </div>

                    {cajasFiltradas.length > 0 ? (
                        <ul className="grid gap-px bg-slate-200 sm:grid-cols-2 lg:grid-cols-4 dark:bg-white/[0.07]">
                            {cajasFiltradas.map((c) => {
                                const dias = c.abierta_desde ? diasAbierta(c.abierta_desde) : 0;
                                const borde =
                                    c.estado === 'abierta'
                                        ? dias > 1
                                            ? 'border-l-orange-500'
                                            : 'border-l-emerald-500'
                                        : c.estado === 'cerrada_hoy'
                                          ? 'border-l-slate-400'
                                          : 'border-l-transparent';
                                return (
                                    <li key={c.id} className={`border-l-2 bg-white dark:bg-[#10151c] ${borde}`}>
                                        <Link
                                            href={`/cajas/user/${c.user_id}`}
                                            className="block px-4 py-3 transition hover:bg-blue-50/40 dark:hover:bg-white/[0.03]"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{c.nombre}</p>
                                                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{c.usuario}</p>
                                                </div>
                                                {c.estado === 'abierta' ? (
                                                    <Pill tono={dias > 1 ? 'orange' : 'green'}>Abierta</Pill>
                                                ) : c.estado === 'cerrada_hoy' ? (
                                                    <Pill tono="slate">Cerrada hoy</Pill>
                                                ) : (
                                                    <Pill tono="slate">Sin turno</Pill>
                                                )}
                                            </div>
                                            <div className="mt-2 flex items-end justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                                                <span>
                                                    {c.estado === 'abierta' && c.abierta_desde
                                                        ? dias > 0
                                                            ? `desde ${fmtFecha(c.abierta_desde, 'dd/MM')} (${dias} d)`
                                                            : `desde ${fmtFecha(c.abierta_desde, 'HH:mm')}`
                                                        : c.ultimo_cierre
                                                          ? `último cierre ${fmtFecha(c.ultimo_cierre, 'dd/MM/yy')}`
                                                          : 'nunca se cerró'}
                                                    {c.cierres_pendientes > 0 && (
                                                        <span className="ml-1.5 font-medium text-amber-700 dark:text-amber-400">
                                                            · {c.cierres_pendientes} pend.
                                                        </span>
                                                    )}
                                                </span>
                                                {c.efectivo_esperado !== null && (
                                                    <span className={`font-semibold text-indigo-700 dark:text-indigo-300 ${NUM}`}>
                                                        {fmtBs(c.efectivo_esperado)}
                                                    </span>
                                                )}
                                            </div>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <p className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">No hay cajas con este filtro</p>
                    )}
                </section>
            </div>
        </AppLayout>
    );
}
