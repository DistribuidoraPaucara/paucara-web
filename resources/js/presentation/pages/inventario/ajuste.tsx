import { useAuth } from '@/application/hooks/use-auth';
import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowDownRight,
    ArrowUpRight,
    Ban,
    CalendarRange,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Loader2,
    Plus,
    Printer,
    Search,
    SlidersHorizontal,
    X,
} from 'lucide-react';
import { Fragment, useState, type FormEvent } from 'react';
import { toast } from 'react-hot-toast';

interface Linea {
    id: number;
    producto: string;
    sku: string | null;
    lote: string | null;
    operacion: 'entrada' | 'salida';
    cantidad: number;
    antes: number;
    despues: number;
    tipo: string | null;
}

interface Ajuste {
    id: number;
    numero: string;
    estado: 'procesado' | 'anulado' | 'pendiente' | string;
    cantidad_productos: number;
    cantidad_entradas: number;
    cantidad_salidas: number;
    observacion: string | null;
    created_at: string | null;
    almacen: { id: number; nombre: string } | null;
    user: { id: number; name: string } | null;
    anulacion: { fecha: string | null; usuario: string | null; motivo: string | null } | null;
    lineas: Linea[];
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
    operacion: string;
    estado: string;
    almacen_id: string;
    fecha_desde: string;
    fecha_hasta: string;
}

interface PageProps extends InertiaPageProps {
    ajustes: Paginado<Ajuste>;
    almacenes: { id: number; nombre: string }[];
    filtros?: Partial<Record<keyof Filtros, string | number | null>>;
    resumen?: { cantidad: number; anulados: number; entradas: number; salidas: number; mes: number };
}

const NUM = 'font-mono tabular-nums tracking-tight';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TH = 'px-3 py-2 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CAMPO =
    'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:ring-white/10';
const VACIO: Filtros = { buscar: '', operacion: '', estado: '', almacen_id: '', fecha_desde: '', fecha_hasta: '' };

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

export default function AjustesIndex() {
    const { props } = usePage<PageProps>();
    const { can } = useAuth();
    const { ajustes, almacenes = [], resumen } = props;

    const inicial: Filtros = {
        buscar: String(props.filtros?.buscar ?? ''),
        operacion: String(props.filtros?.operacion ?? ''),
        estado: String(props.filtros?.estado ?? ''),
        almacen_id: props.filtros?.almacen_id ? String(props.filtros.almacen_id) : '',
        fecha_desde: String(props.filtros?.fecha_desde ?? ''),
        fecha_hasta: String(props.filtros?.fecha_hasta ?? ''),
    };
    const [filtros, setFiltros] = useState<Filtros>(inicial);
    const [abiertos, setAbiertos] = useState<Record<number, boolean>>({});
    const [imprimir, setImprimir] = useState<Ajuste | null>(null);
    const [anular, setAnular] = useState<Ajuste | null>(null);
    const [motivo, setMotivo] = useState('');
    const [anulando, setAnulando] = useState(false);

    const aplicar = (f: Filtros) => {
        const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '' && v != null));
        router.get('/inventario/ajuste', params, { preserveState: true, preserveScroll: true, replace: true });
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
        setFiltros(VACIO);
        aplicar(VACIO);
    };
    const rango = (desde: string, hasta: string) => {
        const nuevo = { ...filtros, fecha_desde: desde, fecha_hasta: hasta };
        setFiltros(nuevo);
        aplicar(nuevo);
    };
    const alternar = (id: number) => setAbiertos((p) => ({ ...p, [id]: !p[id] }));

    const confirmarAnulacion = async () => {
        if (!anular) return;
        setAnulando(true);
        try {
            const { data } = await axios.post(`/api/inventario/ajuste/${anular.id}/anular`, { motivo: motivo.trim() });
            if (data?.success === false) throw new Error(data.message);
            toast.success(data?.message || `Ajuste ${anular.numero} anulado`);
            setAnular(null);
            setMotivo('');
            router.reload({ only: ['ajustes', 'resumen'] });
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err) ? err.response?.data?.message : err instanceof Error ? err.message : null;
            toast.error(msg || 'No se pudo anular el ajuste');
        } finally {
            setAnulando(false);
        }
    };

    const hayFiltros = Object.values(inicial).some((v) => v !== '');
    const esHoy = inicial.fecha_desde === hoyISO() && inicial.fecha_hasta === hoyISO();
    const esMes = inicial.fecha_desde === inicioMesISO() && inicial.fecha_hasta === hoyISO();
    const lista = ajustes.data ?? [];
    const entradas = resumen?.entradas ?? 0;
    const salidas = resumen?.salidas ?? 0;
    const neto = entradas - salidas;
    const anulados = resumen?.anulados ?? 0;

    const kpis = [
        {
            label: 'Ajustes',
            valor: cant(resumen?.cantidad ?? ajustes.total),
            sub: anulados ? `${anulados} anulado${anulados === 1 ? '' : 's'} no suma${anulados === 1 ? '' : 'n'}` : `${resumen?.mes ?? 0} este mes`,
            borde: 'border-t-sky-500',
            color: 'text-slate-900 dark:text-slate-100',
        },
        {
            label: 'Unidades que entraron',
            valor: `+${cant(entradas)}`,
            sub: hayFiltros ? 'según los filtros' : 'todos los ajustes',
            borde: 'border-t-emerald-500',
            color: 'text-emerald-600 dark:text-emerald-400',
        },
        {
            label: 'Unidades que salieron',
            valor: `−${cant(salidas)}`,
            sub: hayFiltros ? 'según los filtros' : 'todos los ajustes',
            borde: 'border-t-rose-500',
            color: 'text-rose-600 dark:text-rose-400',
        },
        {
            label: 'Diferencia neta',
            valor: `${neto > 0 ? '+' : neto < 0 ? '−' : ''}${cant(Math.abs(neto))}`,
            sub: neto === 0 ? 'entradas = salidas' : neto > 0 ? 'el stock subió' : 'el stock bajó',
            borde: 'border-t-amber-400',
            color: 'text-amber-600 dark:text-amber-400',
        },
    ];

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Inventario', href: '/inventario' },
                { title: 'Ajustes', href: '/inventario/ajuste' },
            ]}
        >
            <Head title="Ajustes de inventario" />
            <div className="flex flex-col gap-3 p-3 md:p-4">
                {/* Encabezado + KPIs */}
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                        <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300">
                                <SlidersHorizontal className="h-4.5 w-4.5" />
                            </span>
                            <div>
                                <h1 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">Ajustes de inventario</h1>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Correcciones manuales de stock: entradas y salidas por conteo o diferencia
                                </p>
                            </div>
                        </div>
                        <Link
                            href="/inventario/ajuste-tabla"
                            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-700"
                        >
                            <Plus className="h-4 w-4" /> Nuevo ajuste
                        </Link>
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
                </section>

                {/* Filtros */}
                <form onSubmit={buscar} className={`${CARD} flex flex-wrap items-end gap-2 px-3 py-2.5`}>
                    <div className="relative min-w-[220px] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="search"
                            value={filtros.buscar}
                            onChange={(e) => set('buscar', e.target.value)}
                            placeholder="Buscar por número, producto u observación…"
                            className={`${CAMPO} w-full pl-8`}
                        />
                    </div>
                    <select
                        value={filtros.operacion}
                        onChange={(e) => set('operacion', e.target.value, true)}
                        className={CAMPO}
                        aria-label="Operación"
                    >
                        <option value="">Entradas y salidas</option>
                        <option value="entrada">Con entradas</option>
                        <option value="salida">Con salidas</option>
                    </select>
                    <select value={filtros.estado} onChange={(e) => set('estado', e.target.value, true)} className={CAMPO} aria-label="Estado">
                        <option value="">Todos los estados</option>
                        <option value="procesado">Procesados</option>
                        <option value="anulado">Anulados</option>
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
                                        <th className={`${TH} w-8`} />
                                        <th className={`${TH} text-left`}>Ajuste</th>
                                        <th className={`${TH} text-left`}>Fecha</th>
                                        <th className={`${TH} text-left`}>Productos</th>
                                        <th className={`${TH} hidden text-left xl:table-cell`}>Observación</th>
                                        <th className={`${TH} text-right`}>Entró</th>
                                        <th className={`${TH} text-right`}>Salió</th>
                                        <th className={`${TH} sticky right-0 bg-slate-50 text-right dark:bg-[#121820]`}>Acciones</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                    {lista.map((a) => {
                                        const anulado = a.estado === 'anulado';
                                        const abierto = !!abiertos[a.id];
                                        const nombres = [...new Set(a.lineas.map((l) => l.producto))];
                                        return (
                                            <Fragment key={a.id}>
                                                <tr
                                                    onClick={() => alternar(a.id)}
                                                    className={`group cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.03] ${anulado ? 'opacity-60' : ''} ${abierto ? 'bg-slate-50/70 dark:bg-white/[0.02]' : ''}`}
                                                >
                                                    <td className="py-2 pl-3 align-top">
                                                        <ChevronDown
                                                            className={`mt-0.5 h-4 w-4 text-slate-400 transition-transform ${abierto ? '' : '-rotate-90'}`}
                                                            aria-hidden
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2 align-top">
                                                        <div
                                                            className={`font-medium whitespace-nowrap text-slate-900 dark:text-slate-100 ${anulado ? 'line-through' : ''}`}
                                                        >
                                                            {a.numero}
                                                        </div>
                                                        <div className="text-[11px] text-slate-400">
                                                            {a.almacen?.nombre ?? 'Sin almacén'}
                                                            {anulado && (
                                                                <span className="ml-1.5 rounded bg-slate-100 px-1 font-medium text-slate-600 no-underline dark:bg-white/[0.08] dark:text-slate-300">
                                                                    Anulado
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2 align-top whitespace-nowrap">
                                                        <div className={`text-slate-700 dark:text-slate-200 ${NUM}`}>{fecha(a.created_at)}</div>
                                                        <div className="text-[11px] text-slate-400">
                                                            {hora(a.created_at)} · {a.user?.name ?? 'Sistema'}
                                                        </div>
                                                    </td>
                                                    <td className="max-w-[300px] px-3 py-2 align-top">
                                                        <div className="truncate text-slate-700 dark:text-slate-200" title={nombres.join(', ')}>
                                                            {nombres.length ? nombres.slice(0, 2).join(', ') : '—'}
                                                        </div>
                                                        <div className="text-[11px] text-slate-400">
                                                            {a.cantidad_productos} producto{a.cantidad_productos === 1 ? '' : 's'}
                                                            {nombres.length > 2 && <> · +{nombres.length - 2} más</>}
                                                        </div>
                                                    </td>
                                                    <td
                                                        className="hidden max-w-[280px] truncate px-3 py-2 align-top text-slate-500 xl:table-cell dark:text-slate-400"
                                                        title={a.observacion ?? ''}
                                                    >
                                                        {a.observacion || '—'}
                                                    </td>
                                                    <td className={`px-3 py-2 text-right align-top ${NUM}`}>
                                                        {a.cantidad_entradas > 0 ? (
                                                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                                                +{cant(a.cantidad_entradas)}
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-300 dark:text-slate-600">—</span>
                                                        )}
                                                    </td>
                                                    <td className={`px-3 py-2 text-right align-top ${NUM}`}>
                                                        {a.cantidad_salidas > 0 ? (
                                                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                                                                −{cant(a.cantidad_salidas)}
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-300 dark:text-slate-600">—</span>
                                                        )}
                                                    </td>
                                                    <td
                                                        className="sticky right-0 bg-white px-3 py-2 align-top group-hover:bg-slate-50 dark:bg-[#10151c] dark:group-hover:bg-[#141a22]"
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <div className="flex justify-end gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => setImprimir(a)}
                                                                title="Imprimir"
                                                                className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                                                            >
                                                                <Printer className="h-4 w-4" />
                                                            </button>
                                                            {!anulado && can('inventario.ajuste.anular') && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setMotivo('');
                                                                        setAnular(a);
                                                                    }}
                                                                    title="Anular ajuste"
                                                                    className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                                                                >
                                                                    <Ban className="h-4 w-4" />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>

                                                {abierto && (
                                                    <tr className="bg-slate-50/70 dark:bg-white/[0.02]">
                                                        <td />
                                                        <td colSpan={7} className="px-3 pt-1 pb-3">
                                                            {a.anulacion && (
                                                                <div className="mb-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-300">
                                                                    <span className="font-semibold">Anulado</span>
                                                                    {a.anulacion.fecha && (
                                                                        <>
                                                                            {' '}
                                                                            el {fecha(a.anulacion.fecha)} {hora(a.anulacion.fecha)}
                                                                        </>
                                                                    )}
                                                                    {a.anulacion.usuario && <> por {a.anulacion.usuario}</>}
                                                                    {a.anulacion.motivo && <> · Motivo: {a.anulacion.motivo}</>}. El stock de estas
                                                                    líneas ya fue revertido.
                                                                </div>
                                                            )}
                                                            {a.observacion && (
                                                                <p className="mb-2 text-xs text-slate-500 xl:hidden dark:text-slate-400">
                                                                    <span className="font-medium text-slate-600 dark:text-slate-300">
                                                                        Observación:
                                                                    </span>{' '}
                                                                    {a.observacion}
                                                                </p>
                                                            )}
                                                            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[#10151c]">
                                                                <table className="w-full text-xs">
                                                                    <thead className="bg-slate-50 dark:bg-white/[0.02]">
                                                                        <tr>
                                                                            <th className={`${TH} text-left`}>Producto</th>
                                                                            <th className={`${TH} text-left`}>Motivo</th>
                                                                            <th className={`${TH} text-right`}>Movimiento</th>
                                                                            <th className={`${TH} text-right`}>Stock antes » después</th>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                                                        {a.lineas.map((l) => {
                                                                            const entra = l.operacion === 'entrada';
                                                                            return (
                                                                                <tr key={l.id}>
                                                                                    <td className="px-3 py-1.5">
                                                                                        <div className="text-sm text-slate-800 dark:text-slate-100">
                                                                                            {l.producto}
                                                                                        </div>
                                                                                        <div className="text-[11px] text-slate-400">
                                                                                            {[l.sku, l.lote && `Lote ${l.lote}`]
                                                                                                .filter(Boolean)
                                                                                                .join(' · ') || '—'}
                                                                                        </div>
                                                                                    </td>
                                                                                    <td className="px-3 py-1.5 text-slate-500 dark:text-slate-400">
                                                                                        {l.tipo ?? '—'}
                                                                                    </td>
                                                                                    <td className="px-3 py-1.5 text-right">
                                                                                        <span
                                                                                            className={`inline-flex items-center gap-0.5 font-semibold ${NUM} ${
                                                                                                entra
                                                                                                    ? 'text-emerald-600 dark:text-emerald-400'
                                                                                                    : 'text-rose-600 dark:text-rose-400'
                                                                                            }`}
                                                                                        >
                                                                                            {entra ? (
                                                                                                <ArrowUpRight className="h-3.5 w-3.5" />
                                                                                            ) : (
                                                                                                <ArrowDownRight className="h-3.5 w-3.5" />
                                                                                            )}
                                                                                            {entra ? '+' : '−'}
                                                                                            {cant(l.cantidad)}
                                                                                        </span>
                                                                                    </td>
                                                                                    <td
                                                                                        className={`px-3 py-1.5 text-right whitespace-nowrap text-slate-600 dark:text-slate-300 ${NUM}`}
                                                                                    >
                                                                                        {cant(l.antes)}{' '}
                                                                                        <span className="text-slate-300 dark:text-slate-600">»</span>{' '}
                                                                                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                                                                                            {cant(l.despues)}
                                                                                        </span>
                                                                                    </td>
                                                                                </tr>
                                                                            );
                                                                        })}
                                                                        {!a.lineas.length && (
                                                                            <tr>
                                                                                <td colSpan={4} className="px-3 py-4 text-center text-slate-400">
                                                                                    Este ajuste no tiene movimientos registrados
                                                                                </td>
                                                                            </tr>
                                                                        )}
                                                                    </tbody>
                                                                </table>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
                            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-white/[0.05]">
                                {hayFiltros ? <Search className="h-6 w-6" /> : <SlidersHorizontal className="h-6 w-6" />}
                            </span>
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {hayFiltros ? 'Ningún ajuste coincide con los filtros' : 'Todavía no hay ajustes registrados'}
                            </p>
                            <p className="max-w-sm text-xs text-slate-500 dark:text-slate-400">
                                {hayFiltros
                                    ? 'Prueba con otro rango de fechas o quita algún filtro.'
                                    : 'Usa un ajuste para corregir el stock cuando el conteo físico no coincide con el sistema.'}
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
                                <Link
                                    href="/inventario/ajuste-tabla"
                                    className="mt-2 inline-flex items-center gap-2 rounded-lg bg-sky-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-sky-700"
                                >
                                    <Plus className="h-4 w-4" /> Registrar el primer ajuste
                                </Link>
                            )}
                        </div>
                    )}

                    {/* Paginación */}
                    {ajustes.last_page > 1 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-xs dark:border-white/[0.07]">
                            <span className="text-slate-500 dark:text-slate-400">
                                <span className={NUM}>
                                    {ajustes.from}–{ajustes.to}
                                </span>{' '}
                                de <span className={NUM}>{ajustes.total}</span>
                            </span>
                            <div className="flex items-center gap-1">
                                {(ajustes.links ?? []).map((l, i) => {
                                    const esPrev = i === 0;
                                    const esNext = i === (ajustes.links?.length ?? 0) - 1;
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
                    tipoDocumento="ajuste"
                    documentoInfo={{ numero: imprimir.numero, fecha: fecha(imprimir.created_at) }}
                />
            )}

            {/* Confirmar anulación */}
            <Dialog
                open={anular !== null}
                onOpenChange={(open) => {
                    if (!open && !anulando) setAnular(null);
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>¿Anular el ajuste {anular?.numero}?</DialogTitle>
                        <DialogDescription>
                            Se revertirá el stock de sus {anular?.lineas.length ?? 0} línea{anular?.lineas.length === 1 ? '' : 's'}
                            {anular && (anular.cantidad_entradas > 0 || anular.cantidad_salidas > 0) && (
                                <>
                                    {' '}
                                    (
                                    {[
                                        anular.cantidad_entradas > 0 && `se quitan ${cant(anular.cantidad_entradas)} u. que entraron`,
                                        anular.cantidad_salidas > 0 && `se devuelven ${cant(anular.cantidad_salidas)} u. que salieron`,
                                    ]
                                        .filter(Boolean)
                                        .join(' y ')}
                                    )
                                </>
                            )}
                            . Esta acción no se puede deshacer.
                        </DialogDescription>
                    </DialogHeader>
                    <div>
                        <label htmlFor="motivo-anulacion" className="text-sm font-medium text-slate-700 dark:text-slate-200">
                            Motivo <span className="font-normal text-slate-400">(opcional)</span>
                        </label>
                        <textarea
                            id="motivo-anulacion"
                            value={motivo}
                            onChange={(e) => setMotivo(e.target.value)}
                            placeholder="Ej.: se registró la cantidad equivocada"
                            rows={3}
                            maxLength={500}
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:ring-rose-500/20"
                        />
                    </div>
                    <DialogFooter>
                        <button
                            type="button"
                            onClick={() => setAnular(null)}
                            disabled={anulando}
                            className="inline-flex h-9 items-center rounded-lg border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.04]"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={confirmarAnulacion}
                            disabled={anulando}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                            {anulando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />}
                            {anulando ? 'Anulando…' : 'Anular ajuste'}
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}
