import { useEffect, useMemo, useState } from 'react';
import { Link } from '@inertiajs/react';
import {
    differenceInCalendarDays,
    eachDayOfInterval,
    endOfMonth,
    endOfWeek,
    format,
    isSameMonth,
    isToday,
    parse,
    parseISO,
    startOfMonth,
    startOfWeek,
} from 'date-fns';
import { es } from 'date-fns/locale';
import { ArrowUpRight, CalendarDays } from 'lucide-react';

interface Vencimiento {
    id: number;
    tipo:
        | 'prestamo_cliente'
        | 'prestamo_evento'
        | 'prestamo_proveedor'
        | 'cuenta_por_cobrar'
        | 'lote_producto'
        | 'proforma'
        | 'entrega';
    categoria: string;
    fecha: string;
    nombre: string;
    estado: string;
    monto: number;
    cantidad_items: number;
    referencia: string;
    observaciones?: string;
    link: string;
}

interface CalendarioVencimientosGridProps {
    vencimientos: Vencimiento[];
    mes: string;
}

/* ------------------------------------------------------------------ */
/* Config visual                                                       */
/* ------------------------------------------------------------------ */

const TIPOS: Record<Vencimiento['tipo'], { label: string; dot: string; chip: string; barra: string }> = {
    prestamo_cliente: {
        label: 'Préstamo cliente',
        dot: 'bg-sky-500',
        chip: 'bg-sky-50 text-sky-800 hover:bg-sky-100 dark:bg-sky-500/10 dark:text-sky-200 dark:hover:bg-sky-500/20',
        barra: 'bg-sky-500',
    },
    prestamo_evento: {
        label: 'Préstamo evento',
        dot: 'bg-violet-500',
        chip: 'bg-violet-50 text-violet-800 hover:bg-violet-100 dark:bg-violet-500/10 dark:text-violet-200 dark:hover:bg-violet-500/20',
        barra: 'bg-violet-500',
    },
    prestamo_proveedor: {
        label: 'Préstamo proveedor',
        dot: 'bg-indigo-500',
        chip: 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-200 dark:hover:bg-indigo-500/20',
        barra: 'bg-indigo-500',
    },
    cuenta_por_cobrar: {
        label: 'Cuenta por cobrar',
        dot: 'bg-emerald-500',
        chip: 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-200 dark:hover:bg-emerald-500/20',
        barra: 'bg-emerald-500',
    },
    lote_producto: {
        label: 'Lote',
        dot: 'bg-amber-500',
        chip: 'bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-200 dark:hover:bg-amber-500/20',
        barra: 'bg-amber-500',
    },
    proforma: {
        label: 'Proforma',
        dot: 'bg-cyan-500',
        chip: 'bg-cyan-50 text-cyan-800 hover:bg-cyan-100 dark:bg-cyan-500/10 dark:text-cyan-200 dark:hover:bg-cyan-500/20',
        barra: 'bg-cyan-500',
    },
    entrega: {
        label: 'Entrega',
        dot: 'bg-blue-600',
        chip: 'bg-blue-50 text-blue-800 hover:bg-blue-100 dark:bg-blue-500/15 dark:text-blue-200 dark:hover:bg-blue-500/25',
        barra: 'bg-blue-600',
    },
};

const CHIP_VENCIDO = 'bg-rose-50 text-rose-800 hover:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-200 dark:hover:bg-rose-500/20';
const ESTADOS_CERRADOS = ['PAGADO', 'DEVUELTO', 'ANULADO', 'CANCELADO', 'CANCELADA', 'COMPLETADO', 'ENTREGADO', 'CONVERTIDA', 'RECHAZADA'];
const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MAX_CHIPS = 2;

const clave = (fecha: string) => fecha.slice(0, 10);
const fmtBs = (v: number) =>
    `Bs ${Number(v || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const estaCerrado = (v: Vencimiento) => ESTADOS_CERRADOS.includes((v.estado || '').toUpperCase());

const diasRestantes = (v: Vencimiento) => differenceInCalendarDays(parseISO(clave(v.fecha)), new Date());

const estaVencido = (v: Vencimiento) => !estaCerrado(v) && diasRestantes(v) < 0;

function BadgePlazo({ v }: { v: Vencimiento }) {
    if (estaCerrado(v)) {
        return (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                {v.estado}
            </span>
        );
    }
    const d = diasRestantes(v);
    const [texto, tono] =
        d < 0
            ? [`Vencido ${Math.abs(d)}d`, 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300']
            : d === 0
              ? ['Hoy', 'bg-amber-400 text-amber-950']
              : d <= 7
                ? [`En ${d}d`, 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300']
                : [`En ${d}d`, 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'];
    return <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${tono}`}>{texto}</span>;
}

function FilaAgenda({ v, mostrarFecha = false }: { v: Vencimiento; mostrarFecha?: boolean }) {
    const tipo = TIPOS[v.tipo];
    return (
        <Link
            href={v.link}
            className="group flex items-stretch gap-3 rounded-lg px-2 py-2 transition hover:bg-blue-50/60 dark:hover:bg-slate-800/60"
        >
            <span className={`w-1 shrink-0 rounded-full ${estaVencido(v) ? 'bg-rose-500' : (tipo?.barra ?? 'bg-slate-400')}`} />
            <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">{v.nombre}</p>
                    <p
                        className={`shrink-0 font-mono text-xs font-semibold tracking-tight tabular-nums ${
                            estaVencido(v)
                                ? 'text-rose-700 dark:text-rose-300'
                                : estaCerrado(v)
                                  ? 'text-slate-400 dark:text-slate-500'
                                  : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                    >
                        {fmtBs(v.monto)}
                    </p>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {mostrarFecha && (
                            <span className="font-medium text-slate-600 dark:text-slate-300">
                                {format(parseISO(clave(v.fecha)), 'd MMM', { locale: es })} ·{' '}
                            </span>
                        )}
                        {v.categoria}
                        {v.referencia && <> · <span className="font-mono text-blue-600 dark:text-blue-400">{v.referencia}</span></>}
                    </p>
                    <BadgePlazo v={v} />
                </div>
            </div>
            <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300 opacity-0 transition group-hover:opacity-100 dark:text-slate-600" />
        </Link>
    );
}

/* ------------------------------------------------------------------ */
/* Componente                                                          */
/* ------------------------------------------------------------------ */

export default function CalendarioVencimientosGrid({ vencimientos, mes }: CalendarioVencimientosGridProps) {
    const mesObj = useMemo(() => parse(mes, 'yyyy-MM', new Date()), [mes]);

    const dias = useMemo(
        () =>
            eachDayOfInterval({
                start: startOfWeek(startOfMonth(mesObj), { weekStartsOn: 1 }),
                end: endOfWeek(endOfMonth(mesObj), { weekStartsOn: 1 }),
            }),
        [mesObj],
    );

    const porFecha = useMemo(() => {
        const map = new Map<string, Vencimiento[]>();
        vencimientos.forEach((v) => {
            const k = clave(v.fecha);
            if (!map.has(k)) map.set(k, []);
            map.get(k)!.push(v);
        });
        return map;
    }, [vencimientos]);

    // Día seleccionado: hoy si está en el mes visible, si no el primer día con vencimientos (o el 1).
    const diaInicial = useMemo(() => {
        const hoy = new Date();
        if (isSameMonth(hoy, mesObj)) return format(hoy, 'yyyy-MM-dd');
        const conDatos = [...porFecha.keys()].filter((k) => k.startsWith(mes)).sort()[0];
        return conDatos ?? `${mes}-01`;
    }, [mesObj, mes, porFecha]);

    const [seleccionado, setSeleccionado] = useState(diaInicial);
    useEffect(() => setSeleccionado(diaInicial), [diaInicial]);

    const delMes = vencimientos.filter((v) => clave(v.fecha).startsWith(mes));
    const totalMes = delMes.reduce((s, v) => s + Number(v.monto || 0), 0);
    const vencidosMes = delMes.filter(estaVencido).length;
    const maxPorDia = Math.max(1, ...dias.map((d) => porFecha.get(format(d, 'yyyy-MM-dd'))?.length ?? 0));

    const delDia = porFecha.get(seleccionado) ?? [];
    const totalDia = delDia.reduce((s, v) => s + Number(v.monto || 0), 0);
    const proximos = delMes
        .filter((v) => clave(v.fecha) > seleccionado && !estaCerrado(v))
        .sort((a, b) => clave(a.fecha).localeCompare(clave(b.fecha)))
        .slice(0, 5);

    return (
        <div className="overflow-hidden rounded-xl border border-t-2 border-slate-200 border-t-blue-500 bg-white dark:border-slate-800 dark:border-t-blue-500 dark:bg-slate-900">
            {/* Barra superior */}
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
                <div className="flex items-center gap-4 text-xs tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">{delMes.length}</span> vencimientos
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-semibold tracking-tight text-emerald-700 dark:text-emerald-300">{fmtBs(totalMes)}</span> en el mes
                    </span>
                    {vencidosMes > 0 && (
                        <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700 ring-1 ring-rose-600/20 ring-inset dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30">
                            <span className="font-mono font-semibold">{vencidosMes}</span> vencidos
                        </span>
                    )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    {Object.entries(TIPOS).map(([k, t]) => {
                        const n = delMes.filter((v) => v.tipo === k).length;
                        return (
                            <span key={k} className={`flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 ${n === 0 ? 'opacity-50' : ''}`}>
                                <span className={`h-2 w-2 rounded-full ${t.dot}`} />
                                {t.label}
                                <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-300">{n}</span>
                            </span>
                        );
                    })}
                    <span className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                        Vencido
                    </span>
                </div>
            </div>

            <div className="grid lg:grid-cols-[minmax(0,1fr)_320px]">
                {/* ===== Cuadrícula del mes ===== */}
                <div className="min-w-0">
                    <div className="grid grid-cols-7 border-b border-blue-100 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                        {DIAS_SEMANA.map((d, i) => (
                            <div
                                key={d}
                                className={`py-2 text-center text-[10px] font-medium uppercase tracking-wider ${
                                    i >= 5 ? 'text-violet-500 dark:text-violet-400' : 'text-slate-500 dark:text-slate-400'
                                }`}
                            >
                                {d}
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-7">
                        {dias.map((dia, i) => {
                            const k = format(dia, 'yyyy-MM-dd');
                            const items = porFecha.get(k) ?? [];
                            const esDelMes = isSameMonth(dia, mesObj);
                            const esHoy = isToday(dia);
                            const esSel = k === seleccionado;
                            const finDeSemana = i % 7 >= 5;
                            const hayVencidos = items.some(estaVencido);
                            const intensidad = items.length / maxPorDia;

                            return (
                                <button
                                    key={k}
                                    type="button"
                                    onClick={() => setSeleccionado(k)}
                                    aria-pressed={esSel}
                                    aria-label={`${format(dia, "d 'de' MMMM", { locale: es })}: ${items.length} vencimientos`}
                                    className={`group relative flex min-h-[64px] flex-col gap-1 border-b border-r border-slate-100 p-1.5 text-left outline-none transition sm:min-h-[104px] dark:border-slate-800 ${
                                        i % 7 === 6 ? 'border-r-0' : ''
                                    } ${
                                        esSel
                                            ? 'bg-blue-50/70 dark:bg-blue-500/10'
                                            : esDelMes
                                              ? finDeSemana
                                                  ? 'bg-violet-50/30 hover:bg-blue-50/40 dark:bg-slate-900 dark:hover:bg-slate-800/40'
                                                  : 'bg-white hover:bg-blue-50/40 dark:bg-slate-900 dark:hover:bg-slate-800/40'
                                              : 'bg-slate-50/70 dark:bg-slate-950/40'
                                    } focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500`}
                                >
                                    {esSel && <span className="absolute inset-x-0 top-0 h-0.5 bg-blue-500" />}

                                    <div className="flex items-center justify-between">
                                        <span
                                            className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs tabular-nums ${
                                                esHoy
                                                    ? 'bg-blue-600 font-semibold text-white shadow-sm shadow-blue-600/30 dark:bg-blue-500'
                                                    : esDelMes
                                                      ? 'font-medium text-slate-700 dark:text-slate-300'
                                                      : 'text-slate-300 dark:text-slate-700'
                                            }`}
                                        >
                                            {format(dia, 'd')}
                                        </span>
                                        {items.length > 0 && (
                                            <span
                                                className={`rounded px-1 text-[10px] font-semibold tabular-nums ${
                                                    hayVencidos
                                                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                                                        : 'text-blue-700 dark:text-blue-300'
                                                }`}
                                                style={
                                                    hayVencidos
                                                        ? undefined
                                                        : { backgroundColor: `rgba(59,130,246,${0.08 + intensidad * 0.22})` }
                                                }
                                            >
                                                {items.length}
                                            </span>
                                        )}
                                    </div>

                                    {/* Chips (≥ sm) */}
                                    <div className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                                        {items.slice(0, MAX_CHIPS).map((v) => (
                                            <span
                                                key={`${v.tipo}-${v.id}`}
                                                className={`flex min-w-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                                                    estaVencido(v) ? CHIP_VENCIDO : (TIPOS[v.tipo]?.chip ?? 'bg-slate-100 text-slate-700')
                                                } ${estaCerrado(v) ? 'line-through opacity-50' : ''}`}
                                            >
                                                <span
                                                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${estaVencido(v) ? 'bg-rose-500' : TIPOS[v.tipo]?.dot}`}
                                                />
                                                <span className="truncate">{v.nombre}</span>
                                            </span>
                                        ))}
                                        {items.length > MAX_CHIPS && (
                                            <span className="px-1.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                                                +{items.length - MAX_CHIPS} más
                                            </span>
                                        )}
                                    </div>

                                    {/* Puntos (móvil) */}
                                    {items.length > 0 && (
                                        <div className="mt-auto flex flex-wrap gap-0.5 sm:hidden">
                                            {items.slice(0, 4).map((v) => (
                                                <span
                                                    key={`${v.tipo}-${v.id}`}
                                                    className={`h-1.5 w-1.5 rounded-full ${estaVencido(v) ? 'bg-rose-500' : TIPOS[v.tipo]?.dot}`}
                                                />
                                            ))}
                                        </div>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* ===== Agenda del día ===== */}
                <aside className="flex min-h-0 flex-col border-t border-slate-200 lg:border-l lg:border-t-0 dark:border-slate-800">
                    <div className="border-b border-blue-100 bg-blue-50/60 px-4 py-3 dark:border-slate-800 dark:bg-[#0e1620]">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">Agenda</p>
                        <p className="mt-0.5 text-sm font-semibold capitalize text-slate-900 dark:text-slate-100">
                            {format(parseISO(seleccionado), "EEEE d 'de' MMMM", { locale: es })}
                        </p>
                        <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                            {delDia.length} vencimiento{delDia.length !== 1 ? 's' : ''}
                            {delDia.length > 0 && (
                                <>
                                    {' '}
                                    · <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">{fmtBs(totalDia)}</span>
                                </>
                            )}
                        </p>
                    </div>

                    <div className="flex-1 overflow-y-auto p-2 lg:max-h-[560px]">
                        {delDia.length > 0 ? (
                            <div className="space-y-0.5">
                                {delDia.map((v) => (
                                    <FilaAgenda key={`${v.tipo}-${v.id}`} v={v} />
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center gap-1 px-4 py-6 text-center">
                                <CalendarDays className="h-6 w-6 text-slate-300 dark:text-slate-600" />
                                <p className="text-xs text-slate-500 dark:text-slate-400">Sin vencimientos este día</p>
                            </div>
                        )}

                        {proximos.length > 0 && (
                            <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                                <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                                    Próximos
                                </p>
                                <div className="space-y-0.5">
                                    {proximos.map((v) => (
                                        <FilaAgenda key={`p-${v.tipo}-${v.id}`} v={v} mostrarFecha />
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </aside>
            </div>
        </div>
    );
}
