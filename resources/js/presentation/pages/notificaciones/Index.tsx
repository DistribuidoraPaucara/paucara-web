import { useDebouncedValue } from '@/application/hooks/use-debounce';
import notificacionesService, {
    type Estadisticas,
    type FiltrosNotificaciones,
    type NotificacionRecurrente,
    type Paginacion,
} from '@/infrastructure/services/notificaciones.service';
import AppLayout from '@/layouts/app-layout';
import { DEFAULT_IMAGE_PATH } from '@/presentation/components/notificaciones/ImagenNotificacionInput';
import {
    describirDias,
    formatearEnvio,
    motivoSinEnvios,
    proximosEnvios,
    type Programacion,
} from '@/presentation/components/notificaciones/programacion';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/presentation/components/ui/alert-dialog';
import { Button } from '@/presentation/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { Head, Link } from '@inertiajs/react';
import {
    BellOff,
    BellRing,
    CalendarDays,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    Edit,
    ImageOff,
    Info,
    Loader2,
    Megaphone,
    Percent,
    Plus,
    RotateCcw,
    Search,
    Send,
    Trash2,
    Users,
    type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';

type AccionPendiente = { tipo: 'enviar' | 'eliminar'; notificacion: NotificacionRecurrente } | null;

const MAX_HORAS_VISIBLES = 4;
const NUM = 'font-mono tracking-tight tabular-nums';
const LABEL = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';

// Color por tipo: se usa en la franja de la fila, la pill y los chips del filtro
const TIPOS: Record<string, { label: string; icono: LucideIcon; hex: string; pill: string; chip: string }> = {
    promocion: {
        label: 'Promoción',
        icono: Megaphone,
        hex: '#2563eb',
        pill: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/30',
        chip: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-300',
    },
    oferta: {
        label: 'Oferta',
        icono: Percent,
        hex: '#e11d48',
        pill: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30',
        chip: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300',
    },
    evento: {
        label: 'Evento',
        icono: CalendarDays,
        hex: '#7c3aed',
        pill: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30',
        chip: 'border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-500/40 dark:bg-violet-500/10 dark:text-violet-300',
    },
    informativo: {
        label: 'Informativo',
        icono: Info,
        hex: '#64748b',
        pill: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-500/10 dark:text-slate-300 dark:ring-slate-500/30',
        chip: 'border-slate-400 bg-slate-100 text-slate-700 dark:border-slate-500/50 dark:bg-slate-500/10 dark:text-slate-200',
    },
};
const tipoDe = (tipo: string) => TIPOS[tipo] ?? TIPOS.informativo;

const ROL_PILL: Record<string, string> = {
    cliente: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30',
    preventista: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30',
    chofer: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30',
};
const ROL_PILL_DEFAULT = 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-500/10 dark:text-slate-300 dark:ring-slate-500/30';

function MiniaturaImagen({ url, onAbrir }: { url?: string | null; onAbrir: (url: string) => void }) {
    const [fallo, setFallo] = useState(false);
    const porDefecto = !url || url.endsWith(DEFAULT_IMAGE_PATH);
    const src = url || DEFAULT_IMAGE_PATH;

    if (fallo) {
        return (
            <div
                className="flex h-10 w-14 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800"
                title="No se pudo cargar la imagen"
            >
                <ImageOff className="h-4 w-4" />
            </div>
        );
    }

    return (
        <button
            type="button"
            onClick={() => onAbrir(src)}
            title={porDefecto ? 'Imagen por defecto' : 'Ver imagen'}
            className="h-10 w-14 shrink-0 overflow-hidden rounded-md border border-slate-200 transition hover:ring-2 hover:ring-blue-400 dark:border-slate-700"
        >
            <img
                src={src}
                alt=""
                loading="lazy"
                onError={() => setFallo(true)}
                className={`h-full w-full object-cover ${porDefecto ? 'opacity-50 grayscale' : ''}`}
            />
        </button>
    );
}

// Notificaciones antiguas solo tienen hora_envio, sin filas en horarios
const programacionDe = (notif: NotificacionRecurrente): Programacion => ({
    ...notif,
    horarios: notif.horarios && notif.horarios.length > 0 ? notif.horarios : notif.hora_envio ? [{ hora: notif.hora_envio, activo: true }] : [],
});

function ProgramacionCelda({ notif }: { notif: NotificacionRecurrente }) {
    const programacion = programacionDe(notif);
    const horarios = [...(programacion.horarios ?? [])].sort((a, b) => a.hora.localeCompare(b.hora));
    const visibles = horarios.slice(0, MAX_HORAS_VISIBLES);
    const ocultos = horarios.length - visibles.length;

    return (
        <div>
            <div className="font-medium text-slate-700 dark:text-slate-200">{describirDias(programacion)}</div>
            <div className="mt-1 flex flex-wrap items-center gap-1" title={horarios.map((h) => h.hora.substring(0, 5)).join(', ')}>
                {visibles.map((h) => (
                    <span
                        key={h.id ?? h.hora}
                        className={`rounded px-1.5 py-0.5 text-[11px] ring-1 ring-inset ${NUM} ${
                            h.activo
                                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30'
                                : 'bg-slate-100 text-slate-400 line-through ring-slate-200 dark:bg-slate-800 dark:ring-slate-700'
                        }`}
                    >
                        {h.hora.substring(0, 5)}
                    </span>
                ))}
                {ocultos > 0 && <span className="text-[11px] text-slate-500">+{ocultos}</span>}
                {horarios.length === 0 && <span className="text-[11px] text-slate-500">Sin horarios</span>}
            </div>
        </div>
    );
}

function ProximoEnvioCelda({ notif, ahora }: { notif: NotificacionRecurrente; ahora: Date }) {
    if (!notif.activo) {
        return (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200 ring-inset dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700">
                <BellOff className="h-3 w-3" />
                Desactivada
            </span>
        );
    }
    const programacion = programacionDe(notif);
    const [proximo] = proximosEnvios(programacion, 1, ahora);
    if (!proximo) {
        return (
            <span
                className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200 ring-inset dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30"
                title={motivoSinEnvios(programacion, ahora) ?? undefined}
            >
                <Clock className="h-3 w-3" />
                Sin envíos pendientes
            </span>
        );
    }
    const esHoy = proximo.toDateString() === ahora.toDateString();
    return (
        <span
            className={`inline-flex items-center gap-1.5 ${NUM} ${
                esHoy ? 'font-semibold text-sky-700 dark:text-sky-300' : 'text-slate-700 dark:text-slate-300'
            }`}
        >
            <span className={`h-1.5 w-1.5 rounded-full ${esHoy ? 'animate-pulse bg-sky-500' : 'bg-slate-300 dark:bg-slate-600'}`} />
            {formatearEnvio(proximo, ahora)}
        </span>
    );
}

function AlcanceCelda({ enviadas, vistas }: { enviadas: number; vistas: number }) {
    const pct = enviadas > 0 ? Math.min(100, Math.round((vistas / enviadas) * 100)) : 0;
    return (
        <div className="w-24">
            <div className="flex items-baseline justify-between gap-2">
                <span className={`font-semibold text-slate-800 dark:text-slate-100 ${NUM}`}>{enviadas}</span>
                <span className={`text-[11px] text-slate-500 ${NUM}`} title={`${vistas} vistas`}>
                    {enviadas > 0 ? `${pct}% vistas` : '—'}
                </span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
            </div>
        </div>
    );
}

interface Props {
    estadisticas?: Estadisticas;
}

const DEFAULT_ESTADISTICAS: Estadisticas = {
    total: 0,
    activas: 0,
    inactivas: 0,
    proximas: 0,
};

export default function NotificacionesIndex({ estadisticas: initialStats }: Props) {
    const [notificaciones, setNotificaciones] = useState<NotificacionRecurrente[]>([]);
    const [estadisticas, setEstadisticas] = useState<Estadisticas>(initialStats ?? DEFAULT_ESTADISTICAS);
    const [loading, setLoading] = useState(false);
    const [cargado, setCargado] = useState(false);
    const [filtros, setFiltros] = useState<FiltrosNotificaciones>({
        search: '',
        tipo: '',
        activo: undefined,
        page: 1,
    });
    const [busqueda, setBusqueda] = useState('');
    const busquedaDebounced = useDebouncedValue(busqueda, 400);
    const [paginacion, setPaginacion] = useState<Paginacion | null>(null);
    const [procesandoId, setProcesandoId] = useState<number | null>(null);
    const [accionPendiente, setAccionPendiente] = useState<AccionPendiente>(null);
    const [imagenAmpliada, setImagenAmpliada] = useState<{ url: string; titulo: string } | null>(null);

    // La búsqueda solo dispara la petición cuando el usuario deja de escribir
    useEffect(() => {
        setFiltros((prev) => (prev.search === busquedaDebounced ? prev : { ...prev, search: busquedaDebounced, page: 1 }));
    }, [busquedaDebounced]);

    const cargarNotificaciones = useCallback(async () => {
        setLoading(true);
        try {
            const resultado = await notificacionesService.obtener(filtros);
            setNotificaciones(resultado.notificaciones);
            setEstadisticas(resultado.estadisticas);
            setPaginacion(resultado.pagination ?? null);
        } catch (error) {
            toast.error('Error al cargar notificaciones');
            console.error(error);
        } finally {
            setLoading(false);
            setCargado(true);
        }
    }, [filtros]);

    useEffect(() => {
        cargarNotificaciones();
    }, [cargarNotificaciones]);

    const handleFiltroTipo = (value: string) => {
        setFiltros((prev) => ({ ...prev, tipo: prev.tipo === value ? '' : value, page: 1 }));
    };

    const handleFiltroActivo = (value: boolean | undefined) => {
        setFiltros((prev) => ({ ...prev, activo: value, page: 1 }));
    };

    const hayFiltros = !!busqueda || !!filtros.tipo || filtros.activo !== undefined;

    const limpiarFiltros = () => {
        setBusqueda('');
        setFiltros({ search: '', tipo: '', activo: undefined, page: 1 });
    };

    const irAPagina = (page: number) => {
        setFiltros((prev) => ({ ...prev, page }));
    };

    const mensajeError = (error: unknown, porDefecto: string) =>
        (error as { response?: { data?: { message?: string } } })?.response?.data?.message || porDefecto;

    const eliminarNotificacion = async (id: number) => {
        setProcesandoId(id);
        try {
            await notificacionesService.eliminar(id);
            toast.success('Notificación eliminada');
            // Si era el último registro de la página, retroceder una página
            const pagina = filtros.page ?? 1;
            if (notificaciones.length === 1 && pagina > 1) {
                irAPagina(pagina - 1);
            } else {
                cargarNotificaciones();
            }
        } catch (error) {
            toast.error(mensajeError(error, 'Error al eliminar notificación'));
            console.error(error);
        } finally {
            setProcesandoId(null);
        }
    };

    const enviarManual = async (notificacion: NotificacionRecurrente) => {
        setProcesandoId(notificacion.id);
        try {
            await notificacionesService.enviar(notificacion.id);
            toast.success(`Enviando "${notificacion.titulo}" a ${destinatarios(notificacion)}. Puede tardar unos segundos.`);
            // El envío corre en segundo plano: recargar luego para ver el contador y el último envío
            window.setTimeout(cargarNotificaciones, 8000);
        } catch (error) {
            toast.error(mensajeError(error, 'Error al enviar notificación'));
            console.error(error);
        } finally {
            setProcesandoId(null);
        }
    };

    const confirmarAccion = () => {
        if (!accionPendiente) return;
        const { tipo, notificacion } = accionPendiente;
        setAccionPendiente(null);
        if (tipo === 'enviar') enviarManual(notificacion);
        else eliminarNotificacion(notificacion.id);
    };

    const destinatarios = (notif: NotificacionRecurrente) =>
        notif.roles && notif.roles.length > 0 ? notif.roles.map((r) => r.display_name || r.name).join(', ') : 'todos los usuarios';

    // Referencia de "ahora" para las columnas de envíos; se renueva con cada carga
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const ahora = useMemo(() => new Date(), [notificaciones]);

    const kpis: { label: string; valor: number; hex: string; icono: LucideIcon; chip: string; texto: string; hint: string }[] = [
        {
            label: 'Total',
            valor: estadisticas.total,
            hex: '#2563eb',
            icono: Megaphone,
            chip: 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300',
            texto: 'text-slate-900 dark:text-slate-100',
            hint: 'notificaciones creadas',
        },
        {
            label: 'Activas',
            valor: estadisticas.activas,
            hex: '#059669',
            icono: BellRing,
            chip: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300',
            texto: 'text-emerald-700 dark:text-emerald-300',
            hint: 'se envían según su horario',
        },
        {
            label: 'Inactivas',
            valor: estadisticas.inactivas,
            hex: '#94a3b8',
            icono: BellOff,
            chip: 'bg-slate-100 text-slate-500 dark:bg-slate-500/10 dark:text-slate-400',
            texto: 'text-slate-500 dark:text-slate-400',
            hint: 'pausadas, no se envían',
        },
        {
            label: 'Próximas',
            valor: estadisticas.proximas,
            hex: '#0284c7',
            icono: Clock,
            chip: 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300',
            texto: 'text-sky-700 dark:text-sky-300',
            hint: 'con envío programado',
        },
    ];

    const estadoChips: { label: string; valor: boolean | undefined; activo: string }[] = [
        {
            label: 'Todas',
            valor: undefined,
            activo: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-300',
        },
        {
            label: 'Activas',
            valor: true,
            activo: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300',
        },
        {
            label: 'Inactivas',
            valor: false,
            activo: 'border-slate-400 bg-slate-100 text-slate-700 dark:border-slate-500/50 dark:bg-slate-500/10 dark:text-slate-200',
        },
    ];
    const chipBase = 'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition';
    const chipInactivo =
        'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800';

    const accionNotif = accionPendiente?.notificacion;
    const esEliminar = accionPendiente?.tipo === 'eliminar';

    return (
        <AppLayout>
            <Head title="Notificaciones Recurrentes" />

            <div className="space-y-4 p-2">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-sm">
                            <Megaphone className="h-4 w-4" />
                        </div>
                        <div>
                            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Notificaciones recurrentes</h1>
                            <p className="hidden text-xs text-slate-500 md:inline dark:text-slate-400">
                                Anuncios y promociones que la app envía automáticamente
                            </p>
                        </div>
                    </div>
                    <Link href="/notificaciones/create">
                        <Button size="sm" className="gap-1.5 bg-blue-600 hover:bg-blue-700">
                            <Plus className="h-4 w-4" />
                            Nueva notificación
                        </Button>
                    </Link>
                </div>

                {/* KPIs (bento) */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 md:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
                    {kpis.map((k) => (
                        <div key={k.label} className="bg-white p-3.5 dark:bg-slate-900" style={{ boxShadow: `inset 0 2px 0 0 ${k.hex}` }}>
                            <div className="flex items-center justify-between">
                                <p className={LABEL}>{k.label}</p>
                                <span className={`flex h-6 w-6 items-center justify-center rounded-md ${k.chip}`}>
                                    <k.icono className="h-3.5 w-3.5" />
                                </span>
                            </div>
                            <p className={`mt-1 text-2xl font-semibold ${NUM} ${k.texto}`}>{k.valor}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">{k.hint}</p>
                        </div>
                    ))}
                </div>

                {/* Filtros */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="relative min-w-[220px] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                            placeholder="Buscar por título o descripción…"
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            className="h-8 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-8 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className={LABEL}>Tipo</span>
                        {Object.entries(TIPOS).map(([valor, t]) => (
                            <button
                                key={valor}
                                type="button"
                                onClick={() => handleFiltroTipo(valor)}
                                className={`${chipBase} ${filtros.tipo === valor ? t.chip : chipInactivo}`}
                            >
                                <t.icono className="h-3 w-3" />
                                {t.label}
                            </button>
                        ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className={LABEL}>Estado</span>
                        {estadoChips.map((c) => (
                            <button
                                key={c.label}
                                type="button"
                                onClick={() => handleFiltroActivo(c.valor)}
                                className={`${chipBase} ${filtros.activo === c.valor ? c.activo : chipInactivo}`}
                            >
                                {c.label}
                            </button>
                        ))}
                    </div>
                    {hayFiltros && (
                        <button
                            type="button"
                            onClick={limpiarFiltros}
                            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            title="Limpiar filtros"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Limpiar
                        </button>
                    )}
                </div>

                {/* Tabla */}
                {!cargado && loading ? (
                    <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-12 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Cargando notificaciones…
                    </div>
                ) : notificaciones.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center dark:border-slate-700 dark:bg-slate-900">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-500 dark:bg-violet-500/10">
                            <Megaphone className="h-5 w-5" />
                        </div>
                        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                            {hayFiltros ? 'Ninguna notificación coincide con los filtros' : 'Aún no hay notificaciones'}
                        </p>
                        {hayFiltros ? (
                            <Button variant="outline" size="sm" onClick={limpiarFiltros} className="gap-1.5">
                                <RotateCcw className="h-3.5 w-3.5" />
                                Limpiar filtros
                            </Button>
                        ) : (
                            <Link href="/notificaciones/create">
                                <Button size="sm" className="gap-1.5 bg-blue-600 hover:bg-blue-700">
                                    <Plus className="h-4 w-4" />
                                    Crear la primera
                                </Button>
                            </Link>
                        )}
                    </div>
                ) : (
                    <div
                        className={`max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-white text-xs transition-opacity dark:border-slate-800 dark:bg-slate-900 ${
                            loading ? 'opacity-60' : ''
                        }`}
                    >
                        <table className="w-full border-collapse">
                            <thead className="sticky top-0 z-20">
                                <tr className="border-b border-blue-100 bg-blue-50/80 text-left text-[11px] font-medium tracking-wider text-slate-500 uppercase backdrop-blur dark:border-slate-800 dark:bg-[#0e1620] dark:text-slate-400">
                                    <th className="px-3 py-2.5">Notificación</th>
                                    <th className="px-3 py-2.5">Tipo</th>
                                    <th className="px-3 py-2.5">Programación</th>
                                    <th className="px-3 py-2.5">Próximo envío</th>
                                    <th className="px-3 py-2.5">Enviadas</th>
                                    <th className="px-3 py-2.5">Destinatarios</th>
                                    <th className="px-3 py-2.5">Último envío</th>
                                    <th className="sticky right-0 bg-blue-50 px-3 py-2.5 text-right shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.25)] dark:bg-[#0e1620]">
                                        Acciones
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {notificaciones.map((notif) => {
                                    const tipo = tipoDe(notif.tipo);
                                    const procesando = procesandoId === notif.id;
                                    return (
                                        <tr
                                            key={notif.id}
                                            className="group border-b border-slate-100 align-middle transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                                            style={{ boxShadow: `inset 3px 0 0 0 ${notif.activo ? tipo.hex : '#cbd5e1'}` }}
                                        >
                                            <td className="max-w-xs px-3 py-2.5">
                                                <div className={`flex items-center gap-3 ${notif.activo ? '' : 'opacity-60'}`}>
                                                    <MiniaturaImagen
                                                        key={notif.imagen_url ?? 'default'}
                                                        url={notif.imagen_url}
                                                        onAbrir={(url) => setImagenAmpliada({ url, titulo: notif.titulo })}
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className={`text-[11px] text-slate-400 ${NUM}`}>#{notif.id}</span>
                                                            <span
                                                                className="truncate font-semibold text-slate-800 dark:text-slate-100"
                                                                title={notif.titulo}
                                                            >
                                                                {notif.titulo}
                                                            </span>
                                                        </div>
                                                        {notif.descripcion && (
                                                            <p
                                                                className="truncate text-[11px] text-slate-500 dark:text-slate-400"
                                                                title={notif.descripcion}
                                                            >
                                                                {notif.descripcion}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <span
                                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${tipo.pill}`}
                                                >
                                                    <tipo.icono className="h-3 w-3" />
                                                    {tipo.label}
                                                </span>
                                            </td>
                                            <td className="min-w-44 px-3 py-2.5">
                                                <ProgramacionCelda notif={notif} />
                                            </td>
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                <ProximoEnvioCelda notif={notif} ahora={ahora} />
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <AlcanceCelda enviadas={notif.total_enviadas} vistas={notif.vistas} />
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <div className="flex flex-wrap gap-1">
                                                    {notif.roles && notif.roles.length > 0 ? (
                                                        notif.roles.map((role) => (
                                                            <span
                                                                key={role.id}
                                                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ring-1 ring-inset ${
                                                                    ROL_PILL[role.name] ?? ROL_PILL_DEFAULT
                                                                }`}
                                                            >
                                                                {role.display_name || role.name}
                                                            </span>
                                                        ))
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200 ring-inset dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-500/30">
                                                            <Users className="h-3 w-3" />
                                                            Todos
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className={`px-3 py-2.5 whitespace-nowrap text-slate-500 dark:text-slate-400 ${NUM}`}>
                                                {notif.ultimo_envio ? formatearEnvio(new Date(notif.ultimo_envio), ahora) : '—'}
                                            </td>
                                            <td className="sticky right-0 bg-white px-3 py-2.5 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.25)] group-hover:bg-slate-50 dark:bg-slate-900 dark:group-hover:bg-[#172030]">
                                                <div className="flex justify-end gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => setAccionPendiente({ tipo: 'enviar', notificacion: notif })}
                                                        disabled={procesando}
                                                        className="inline-flex h-7 items-center gap-1 rounded-md bg-blue-600 px-2 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                                                        title="Enviar ahora"
                                                    >
                                                        {procesando ? (
                                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        ) : (
                                                            <Send className="h-3.5 w-3.5" />
                                                        )}
                                                        <span className="hidden xl:inline">Enviar</span>
                                                    </button>
                                                    <Link
                                                        href={`/notificaciones/${notif.id}/edit`}
                                                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                                                        title="Editar"
                                                    >
                                                        <Edit className="h-3.5 w-3.5" />
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        onClick={() => setAccionPendiente({ tipo: 'eliminar', notificacion: notif })}
                                                        disabled={procesando}
                                                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-rose-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 dark:hover:bg-rose-500/10"
                                                        title="Eliminar"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Paginación */}
                {paginacion && paginacion.total > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                            <span className={NUM}>
                                {(paginacion.current_page - 1) * paginacion.per_page + 1}–
                                {Math.min(paginacion.current_page * paginacion.per_page, paginacion.total)}
                            </span>{' '}
                            de <span className={`font-semibold text-slate-700 dark:text-slate-200 ${NUM}`}>{paginacion.total}</span>
                        </span>
                        {paginacion.last_page > 1 && (
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    disabled={loading || paginacion.current_page <= 1}
                                    onClick={() => irAPagina(paginacion.current_page - 1)}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
                                    title="Anterior"
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </button>
                                <span className={`px-2 ${NUM}`}>
                                    {paginacion.current_page} / {paginacion.last_page}
                                </span>
                                <button
                                    type="button"
                                    disabled={loading || paginacion.current_page >= paginacion.last_page}
                                    onClick={() => irAPagina(paginacion.current_page + 1)}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
                                    title="Siguiente"
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Imagen ampliada */}
            <Dialog open={imagenAmpliada !== null} onOpenChange={(open) => !open && setImagenAmpliada(null)}>
                <DialogContent className="sm:max-w-lg dark:bg-[#10151c]">
                    <DialogHeader>
                        <DialogTitle className="truncate pr-6">{imagenAmpliada?.titulo}</DialogTitle>
                    </DialogHeader>
                    {imagenAmpliada && (
                        <img
                            src={imagenAmpliada.url}
                            alt={`Imagen de ${imagenAmpliada.titulo}`}
                            className="max-h-[70vh] w-full rounded-lg object-contain"
                        />
                    )}
                </DialogContent>
            </Dialog>

            {/* Confirmación de enviar / eliminar */}
            <AlertDialog open={accionPendiente !== null} onOpenChange={(open) => !open && setAccionPendiente(null)}>
                <AlertDialogContent className="dark:bg-[#10151c]">
                    <AlertDialogHeader>
                        <div className="flex items-start gap-3">
                            <div
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                    esEliminar
                                        ? 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300'
                                        : 'bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300'
                                }`}
                            >
                                {esEliminar ? <Trash2 className="h-5 w-5" /> : <Send className="h-5 w-5" />}
                            </div>
                            <div className="min-w-0 text-left">
                                <AlertDialogTitle>{esEliminar ? '¿Eliminar notificación?' : '¿Enviar notificación ahora?'}</AlertDialogTitle>
                                <AlertDialogDescription className="mt-1">
                                    {esEliminar
                                        ? 'Se eliminará junto con todos sus horarios. Esta acción no se puede deshacer.'
                                        : 'Se envía de inmediato. Este envío no reemplaza a los horarios programados.'}
                                </AlertDialogDescription>
                            </div>
                        </div>
                    </AlertDialogHeader>

                    {accionNotif && (
                        <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                            <img src={accionNotif.imagen_url || DEFAULT_IMAGE_PATH} alt="" className="h-12 w-16 shrink-0 rounded-md object-cover" />
                            <div className="min-w-0 text-xs">
                                <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{accionNotif.titulo}</p>
                                <p className="mt-0.5 flex items-center gap-1 text-slate-500 dark:text-slate-400">
                                    <Users className="h-3 w-3 shrink-0" />
                                    <span className="truncate">Para {destinatarios(accionNotif)}</span>
                                </p>
                                {!esEliminar && !accionNotif.activo && (
                                    <p className="mt-0.5 flex items-center gap-1 text-amber-600 dark:text-amber-400">
                                        <BellOff className="h-3 w-3" />
                                        Está desactivada, pero el envío manual sale igual
                                    </p>
                                )}
                                {!esEliminar && accionNotif.activo && (
                                    <p className="mt-0.5 flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                        <CheckCircle2 className="h-3 w-3" />
                                        Activa · {accionNotif.total_enviadas} envíos hasta ahora
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmarAccion}
                            className={esEliminar ? 'bg-rose-600 text-white hover:bg-rose-700' : 'bg-blue-600 text-white hover:bg-blue-700'}
                        >
                            {esEliminar ? 'Eliminar' : 'Enviar ahora'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppLayout>
    );
}
