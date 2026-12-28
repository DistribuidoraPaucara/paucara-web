import { useEntregaNotifications } from '@/application/hooks/use-entrega-notifications';
import { useToastNotifications } from '@/application/hooks/use-toast-notifications';
import { useWebSocket } from '@/application/hooks/use-websocket';
import type { Entrega, VehiculoCompleto, VentaEntrega } from '@/domain/entities/entregas';
import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { EntregaActionsModal } from '@/presentation/components/logistica/entrega-actions-modal';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/presentation/components/ui/dropdown-menu';
import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    CalendarDays,
    CheckCircle2,
    Flag,
    Loader2,
    MapPin,
    MoreHorizontal,
    Navigation,
    Package,
    Pencil,
    Printer,
    Truck,
    UserRound,
    Users,
    Wallet,
    XCircle,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import AvanceEntrega from './components/AvanceEntrega';
import { CancelarEntregaModal } from './components/CancelarEntregaModal';
import ConfirmacionesEntregaSection from './components/ConfirmacionesEntregaSection';
import { CorregirPagoModal } from './components/CorregirPagoModal';
import FinalizarEntregaDialog from './components/FinalizarEntregaDialog';
import ProductosAgrupados from './components/ProductosAgrupados';
import ResumenPagosEntrega from './components/ResumenPagosEntrega';
import { UbicacionesMultiplesModal } from './components/UbicacionesMultiplesModal';
import VentasEntregaSection from './components/VentasEntregaSection';

interface TipoPago {
    id: number;
    nombre: string;
    activo: boolean;
}

interface DesglosePago {
    tipo_pago_id: number;
    tipo_pago_nombre: string;
    monto: number;
    referencia?: string;
}

interface ShowProps {
    entrega: Entrega;
    vehiculos?: VehiculoCompleto[];
    tiposPago: TipoPago[];
}

/* ── Tokens de estilo ─────────────────────────────────────────── */
const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const BTN_SEC =
    'inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/30 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
// Botón principal: el color lo pone cada acción de flujo (ACCION_FLUJO.clase)
const BTN_PRI = 'inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-white shadow-sm transition disabled:opacity-60';

/* Tono de los iconos de la ficha de datos */
const TONO_ICONO = {
    blue: 'bg-blue-50 text-blue-600 ring-blue-600/15 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25',
    violet: 'bg-violet-50 text-violet-600 ring-violet-600/15 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25',
    sky: 'bg-sky-50 text-sky-600 ring-sky-600/15 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-400/25',
    amber: 'bg-amber-50 text-amber-600 ring-amber-600/15 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/25',
    emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-600/15 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25',
    rose: 'bg-rose-50 text-rose-600 ring-rose-600/15 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/25',
    indigo: 'bg-indigo-50 text-indigo-600 ring-indigo-600/15 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-400/25',
    slate: 'bg-slate-100 text-slate-500 ring-slate-500/15 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-600/40',
};

/* Borde superior de la ficha según el estado de la entrega (mismo tono que la etiqueta de estado) */
const ACENTO_ESTADO: Record<string, string> = {
    emerald: 'border-t-emerald-500 dark:border-t-emerald-500',
    amber: 'border-t-amber-400 dark:border-t-amber-500',
    sky: 'border-t-sky-500 dark:border-t-sky-500',
    violet: 'border-t-violet-500 dark:border-t-violet-500',
    rose: 'border-t-rose-500 dark:border-t-rose-500',
    slate: 'border-t-slate-300 dark:border-t-slate-600',
};

const PILL: Record<string, string> = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    amber: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    sky: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30',
    violet: 'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/30',
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
    slate: 'bg-slate-50 text-slate-700 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300 dark:ring-slate-400/30',
};

function tonoEstado(codigo?: string | null): keyof typeof PILL {
    const c = (codigo ?? '').toUpperCase();
    if (c.includes('ENTREGAD')) return 'emerald';
    if (/CANCEL|ANUL|RECHAZ|NOVEDAD|FALL/.test(c)) return 'rose';
    if (/TRANSITO|CAMINO|RUTA|LLEGO/.test(c)) return 'violet';
    if (/LISTO|PROGRAM|ASIGN/.test(c)) return 'sky';
    if (/CARGA|PREPAR|PENDIENTE/.test(c)) return 'amber';
    return 'slate';
}

/** Fecha solo-día interpretada como local (evita el corrimiento UTC de un día). */
function fechaDia(valor?: string | null): Date | null {
    if (!valor) return null;
    const [y, m, d] = valor.slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
}

const bs = (n: number) => `Bs ${n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Dato({
    label,
    children,
    sub,
    icono,
    tono = 'blue',
}: {
    label: string;
    children: ReactNode;
    sub?: ReactNode;
    icono?: ReactNode;
    tono?: keyof typeof TONO_ICONO;
}) {
    return (
        <div className="group min-w-0 bg-white px-4 py-3 transition-colors hover:bg-slate-50/70 dark:bg-slate-900 dark:hover:bg-slate-800/40">
            <div className="flex items-center gap-2">
                {icono && (
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${TONO_ICONO[tono]}`}>
                        {icono}
                    </span>
                )}
                <p className={EYEBROW}>{label}</p>
            </div>
            <div className="mt-1.5 truncate text-[15px] font-semibold text-slate-900 dark:text-slate-100">{children}</div>
            {sub && <div className="mt-0.5 truncate text-[13px] text-slate-500 dark:text-slate-400">{sub}</div>}
        </div>
    );
}

/** Acción de flujo según el estado actual de la entrega. */
// El botón toma el color del estado al que lleva: listo (cielo), en ruta (violeta), entregada (esmeralda)
const ACCION_FLUJO: Record<string, { url: (id: Entrega['id']) => string; label: string; cargando: string; icon: typeof CheckCircle2; clase: string }> = {
    PREPARACION_CARGA: {
        url: (id) => `/api/entregas/${id}/listo-para-entrega`,
        label: 'Marcar listo para entrega',
        cargando: 'Procesando…',
        icon: CheckCircle2,
        clase: 'bg-sky-600 shadow-sky-600/25 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400',
    },
    LISTO_PARA_ENTREGA: {
        url: (id) => `/api/chofer/entregas/${id}/iniciar-ruta`,
        label: 'Iniciar ruta',
        cargando: 'Iniciando…',
        icon: Navigation,
        clase: 'bg-violet-600 shadow-violet-600/25 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400',
    },
    EN_TRANSITO: {
        url: (id) => `/api/chofer/entregas/${id}/finalizar-entrega`,
        label: 'Finalizar entrega',
        cargando: 'Finalizando…',
        icon: Flag,
        clase: 'bg-emerald-600 shadow-emerald-600/25 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400',
    },
};

const tabClase = (activa: boolean) =>
    `inline-flex shrink-0 items-center border-b-2 px-3 pt-2 pb-2.5 text-sm font-medium transition-colors ${
        activa
            ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300'
            : 'border-transparent text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300'
    }`;

export default function EntregaShow({ entrega: initialEntrega, tiposPago }: ShowProps) {
    const [entrega, setEntrega] = useState<Entrega>(initialEntrega);
    const [isOutputModalOpen, setIsOutputModalOpen] = useState(false);
    const [accionEnCurso, setAccionEnCurso] = useState(false);
    const [corrigiendo, setCorrigiendo] = useState<{ ventaId: number; ventaNumero: string; ventaTotal: number; desglose: DesglosePago[] } | null>(
        null,
    );
    const [confirmandoEntrega, setConfirmandoEntrega] = useState<VentaEntrega | null>(null);
    const [confirmacionExistente, setConfirmacionExistente] = useState<any>(null);
    const [mostrarUbicaciones, setMostrarUbicaciones] = useState(false);
    const [mostrarCancelarModal, setMostrarCancelarModal] = useState(false);
    const [confirmarFinalizar, setConfirmarFinalizar] = useState(false);
    const [tab, setTab] = useState<'ventas' | 'pagos' | 'reportes' | 'productos'>('ventas');

    useEffect(() => {
        setEntrega(initialEntrega);
    }, [initialEntrega]);

    // Cargar la confirmación existente cuando se selecciona una venta
    useEffect(() => {
        if (confirmandoEntrega && entrega.confirmacionesVentas) {
            const confirmacion = entrega.confirmacionesVentas.find((c: any) => c.venta_id === confirmandoEntrega.id);
            setConfirmacionExistente(confirmacion || null);
        } else {
            setConfirmacionExistente(null);
        }
    }, [confirmandoEntrega, entrega.confirmacionesVentas]);

    // Sincronización en tiempo real
    const { isConnected, on, off } = useWebSocket();
    const { showNotification } = useToastNotifications();

    useEntregaNotifications(Number(entrega.id), {
        onNotification: (data) => showNotification(data),
        enableLogging: false,
    });

    useEffect(() => {
        if (!isConnected) return;
        const evento = `entrega.${entrega.id}:estado-cambio`;
        // El aviso no trae la entrega completa: se piden los datos al servidor
        const handleEstadoCambio = () => router.reload({ only: ['entrega'] });
        on(evento, handleEstadoCambio);
        return () => off(evento, handleEstadoCambio);
    }, [on, off, isConnected, entrega.id]);

    const estadoCodigo = entrega.estado_entrega_codigo ?? entrega.estado;
    const estadoNombre = entrega.estado_entrega_nombre || entrega.estado_entrega?.nombre || String(entrega.estado ?? '').replace(/_/g, ' ');
    const accion = ACCION_FLUJO[estadoCodigo as string];
    const puedeCancelar = ['PROGRAMADO', 'PENDIENTE', 'EN_TRANSITO', 'PREPARACION_CARGA'].includes(estadoCodigo as string);

    /** Ejecuta la acción de flujo (listo / iniciar ruta / finalizar). */
    const ejecutarAccion = async () => {
        if (!accion) return;
        setAccionEnCurso(true);
        try {
            const response = await fetch(accion.url(entrega.id), {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
            });
            const data = await response.json().catch(() => ({}));
            if (response.ok && data.success) {
                showNotification({ title: 'Listo', description: data.message || 'Operación completada', type: 'success' });
                router.reload({ only: ['entrega'], onFinish: () => setAccionEnCurso(false) });
            } else {
                showNotification({
                    title: 'No se pudo completar',
                    description: data.message || data.error || 'Operación no completada',
                    type: 'error',
                });
                setAccionEnCurso(false);
            }
        } catch (error) {
            showNotification({ title: 'Error', description: error instanceof Error ? error.message : 'Error desconocido', type: 'error' });
            setAccionEnCurso(false);
        }
    };

    const ventas = entrega.ventas ?? [];
    // En el mapa solo las ventas vigentes: las anuladas/canceladas no se entregan (mismo criterio que la tabla)
    const ventasMapa = ventas.filter((v: any) => v.es_vigente !== false);
    const totales = entrega.totales;
    const pesoEntrega = Number(entrega.peso_kg ?? 0) || ventasMapa.reduce((s, v) => s + (Number(v.peso_total_estimado) || 0), 0);
    const fechaProg = fechaDia(entrega.fecha_programada);
    // Semáforo de la fecha programada (solo mientras la entrega sigue abierta)
    const cerradaEntrega = ['emerald', 'rose'].includes(tonoEstado(entrega.estado_entrega_codigo ?? (entrega.estado as string)));
    const fechaRel = (() => {
        if (!fechaProg) return null;
        const hoy = new Date();
        const dias = Math.round((fechaProg.getTime() - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime()) / 86400000);
        const texto = dias === 0 ? 'Hoy' : dias === 1 ? 'Mañana' : dias === -1 ? 'Ayer' : dias < 0 ? `Atrasada ${-dias} d` : `En ${dias} d`;
        const tono: keyof typeof PILL = cerradaEntrega ? 'slate' : dias < 0 ? 'rose' : dias === 0 ? 'amber' : dias === 1 ? 'sky' : 'slate';
        return { texto, tono };
    })();
    const creada = entrega.created_at ? new Date(entrega.created_at) : null;
    const cantidadConfirmaciones = entrega.confirmacionesVentas?.length ?? 0;

    const AccionIcon = accion?.icon;

    return (
        <AppLayout>
            <Head title={`Entrega #${entrega.id}`} />

            <div className="flex flex-1 flex-col gap-4 [&>*]:shrink-0 bg-gradient-to-b from-slate-50 via-white to-sky-50/70 p-4 md:p-6 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
                {/* ── Encabezado compacto: una línea (volver · entrega · estado · creada) + acciones ── */}
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                        <Link
                            href="/logistica/entregas"
                            className="inline-flex items-center gap-1 text-slate-500 transition hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" /> Entregas
                        </Link>
                        <span className="text-slate-300 dark:text-slate-600">/</span>
                        <Truck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        <h1 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">Entrega #{entrega.id}</h1>
                        {entrega.numero_entrega && (
                            <span className="font-mono text-[12px] text-slate-500 dark:text-slate-400">{entrega.numero_entrega}</span>
                        )}
                        <span
                            className={`inline-flex items-center rounded-full px-2 py-px text-[12px] font-medium ring-1 ring-inset ${PILL[tonoEstado(estadoCodigo as string)]}`}
                        >
                            {estadoNombre || 'Sin estado'}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                            · {entrega.creado_por?.name ?? 'sin registro'}
                            {creada &&
                                `, ${creada.toLocaleString('es-BO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {ventasMapa.length > 0 && (
                            <button type="button" className={BTN_SEC} onClick={() => setMostrarUbicaciones(true)}>
                                <MapPin className="h-4 w-4 text-rose-500 dark:text-rose-400" /> Mapa
                            </button>
                        )}
                        <button type="button" className={BTN_SEC} onClick={() => setIsOutputModalOpen(true)}>
                            <Printer className="h-4 w-4 text-blue-600 dark:text-blue-400" /> Imprimir
                        </button>
                        {accion && AccionIcon && (
                            <button type="button" className={`${BTN_PRI} ${accion.clase}`} onClick={estadoCodigo === 'EN_TRANSITO' ? () => setConfirmarFinalizar(true) : ejecutarAccion} disabled={accionEnCurso}>
                                {accionEnCurso ? <Loader2 className="h-4 w-4 animate-spin" /> : <AccionIcon className="h-4 w-4" />}
                                {accionEnCurso ? accion.cargando : accion.label}
                            </button>
                        )}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button type="button" className={`${BTN_SEC} px-2`} title="Más acciones">
                                    <MoreHorizontal className="h-4 w-4" />
                                    <span className="sr-only">Más acciones</span>
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                                <DropdownMenuItem onClick={() => router.visit(`/logistica/entregas/${entrega.id}/edit`)}>
                                    <Pencil className="mr-2 h-4 w-4" /> Editar entrega
                                </DropdownMenuItem>
                                {puedeCancelar && (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                            onClick={() => setMostrarCancelarModal(true)}
                                            className="text-rose-600 focus:bg-rose-50 focus:text-rose-600 dark:text-rose-400 dark:focus:bg-rose-950/30 dark:focus:text-rose-400"
                                        >
                                            <XCircle className="mr-2 h-4 w-4" /> Cancelar entrega
                                        </DropdownMenuItem>
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </div>

                {/* ── Datos de la entrega ── */}
                <div className={`${CARD} shrink-0 overflow-hidden border-t-4 ${ACENTO_ESTADO[tonoEstado(estadoCodigo as string)]}`}>
                    <div className="grid grid-cols-2 gap-px bg-slate-200 sm:grid-cols-3 xl:grid-cols-6 dark:bg-slate-800">
                        <Dato label="Chofer" icono={<UserRound className="h-3.5 w-3.5" />} tono="blue">
                            {entrega.chofer?.name ?? <span className="font-normal text-slate-400">Sin asignar</span>}
                        </Dato>
                        <Dato label="Entregador" icono={<Users className="h-3.5 w-3.5" />} tono="violet">
                            {entrega.entregador?.name ?? <span className="font-normal text-slate-400">—</span>}
                        </Dato>
                        <Dato
                            label="Vehículo"
                            icono={<Truck className="h-3.5 w-3.5" />}
                            tono="sky"
                            sub={[entrega.vehiculo?.marca, entrega.vehiculo?.modelo].filter(Boolean).join(' ') || undefined}
                        >
                            {entrega.vehiculo?.placa ? (
                                <span className="font-mono">{entrega.vehiculo.placa}</span>
                            ) : (
                                <span className="font-normal text-slate-400">Sin asignar</span>
                            )}
                        </Dato>
                        <Dato
                            label="Fecha programada"
                            icono={<CalendarDays className="h-3.5 w-3.5" />}
                            tono={fechaRel && fechaRel.tono !== 'slate' ? (fechaRel.tono as keyof typeof TONO_ICONO) : 'slate'}
                            sub={
                                fechaRel ? (
                                    <span className={`inline-flex items-center rounded-full px-2 py-px text-[12px] font-medium ring-1 ring-inset ${PILL[fechaRel.tono]}`}>
                                        {fechaRel.texto}
                                    </span>
                                ) : undefined
                            }
                        >
                            {fechaProg
                                ? fechaProg.toLocaleDateString('es-BO', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
                                : '—'}
                        </Dato>
                        <Dato
                            label="Ventas · Peso"
                            icono={<Package className="h-3.5 w-3.5" />}
                            tono="indigo"
                            sub={<span className="font-mono">{pesoEntrega.toLocaleString('es-BO', { maximumFractionDigits: 2 })} kg</span>}
                        >
                            {totales?.cantidad_ventas ?? ventas.length}
                            {(totales?.cantidad_excluidas ?? 0) > 0 && (
                                <span className="ml-1.5 text-[13px] font-normal text-amber-600 dark:text-amber-400">+{totales?.cantidad_excluidas} sin sumar</span>
                            )}
                        </Dato>
                        <Dato
                            label="Monto a cobrar"
                            icono={<Wallet className="h-3.5 w-3.5" />}
                            tono="emerald"
                            sub={totales ? `Total ventas ${bs(totales.subtotal ?? 0)}` : undefined}
                        >
                            <span className="font-mono tracking-tight text-emerald-600 tabular-nums dark:text-emerald-400">
                                {bs(totales?.a_cobrar ?? totales?.total_sin_credito ?? 0)}
                            </span>
                        </Dato>
                    </div>
                    <AvanceEntrega ventas={ventasMapa} />
                </div>

                {/* ── Pestañas ── */}
                {ventas.length > 0 && entrega.id ? (
                    <div className="w-full">
                        <div role="tablist" className="flex w-full gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={tab === 'ventas'}
                                className={tabClase(tab === 'ventas')}
                                onClick={() => setTab('ventas')}
                            >
                                Ventas
                                <span className="ml-1.5 rounded-full bg-blue-100 px-1.5 text-[12px] text-blue-700 tabular-nums dark:bg-blue-500/15 dark:text-blue-300">
                                    {totales?.cantidad_ventas ?? ventas.length}
                                </span>
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={tab === 'pagos'}
                                className={tabClase(tab === 'pagos')}
                                onClick={() => setTab('pagos')}
                            >
                                Resumen de pagos
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={tab === 'reportes'}
                                className={tabClase(tab === 'reportes')}
                                onClick={() => setTab('reportes')}
                            >
                                Reportes del chofer
                                {cantidadConfirmaciones > 0 && (
                                    <span className="ml-1.5 rounded-full bg-blue-100 px-1.5 text-[12px] text-blue-700 tabular-nums dark:bg-blue-500/15 dark:text-blue-300">
                                        {cantidadConfirmaciones}
                                    </span>
                                )}
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={tab === 'productos'}
                                className={tabClase(tab === 'productos')}
                                onClick={() => setTab('productos')}
                            >
                                Productos
                            </button>
                        </div>

                        {tab === 'ventas' && (
                            <div className="mt-4 w-full">
                                <VentasEntregaSection
                                    entrega={entrega}
                                    ventas={ventas}
                                    totalVentas={ventas.length}
                                    onConfirmarEntrega={(venta) => setConfirmandoEntrega(venta)}
                                    onCorregirPago={(ventaId, ventaNumero, ventaTotal, desglose) =>
                                        setCorrigiendo({ ventaId, ventaNumero, ventaTotal, desglose })
                                    }
                                />
                            </div>
                        )}

                        {tab === 'pagos' && (
                            <div className="mt-4 w-full">
                                <ResumenPagosEntrega entregaId={entrega.id} />
                            </div>
                        )}

                        {tab === 'reportes' && (
                            <div className="mt-4 w-full">
                                {cantidadConfirmaciones > 0 ? (
                                    <ConfirmacionesEntregaSection confirmaciones={entrega.confirmacionesVentas!} ventasEnEntrega={ventas} />
                                ) : (
                                    <div className={`${CARD} px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400`}>
                                        El chofer todavía no registró reportes de entrega.
                                    </div>
                                )}
                            </div>
                        )}

                        {tab === 'productos' && (
                            <div className="mt-4 w-full">
                                <ProductosAgrupados entregaId={entrega.id as number} mostrarDetalleVentas={true} />
                            </div>
                        )}
                    </div>
                ) : (
                    <div className={`${CARD} px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400`}>
                        Esta entrega no tiene ventas asignadas.
                    </div>
                )}
            </div>

            {/* ── Modales ── */}
            <OutputSelectionModal
                isOpen={isOutputModalOpen}
                onClose={() => setIsOutputModalOpen(false)}
                documentoId={entrega.id as number | string}
                tipoDocumento="entrega"
                documentoInfo={{
                    numero: entrega.numero_entrega,
                    fecha: entrega.fecha_asignacion,
                }}
            />

            {confirmandoEntrega && (
                <EntregaActionsModal
                    entrega={{
                        id: entrega.id,
                        estado: entrega.estado,
                        direccion: confirmandoEntrega.direccion_cliente?.direccion || confirmandoEntrega.direccion_entrega || '',
                    }}
                    venta={confirmandoEntrega as any}
                    confirmacionExistente={confirmacionExistente}
                    isOpen={Boolean(confirmandoEntrega)}
                    onClose={() => setConfirmandoEntrega(null)}
                    actionType="confirmar-entrega"
                    onSuccess={() => {
                        setConfirmandoEntrega(null);
                        setTimeout(() => router.reload(), 1000);
                    }}
                />
            )}

            {corrigiendo && (
                <CorregirPagoModal
                    isOpen={Boolean(corrigiendo)}
                    onClose={() => setCorrigiendo(null)}
                    entregaId={entrega.id as number}
                    ventaId={corrigiendo.ventaId}
                    ventaNumero={corrigiendo.ventaNumero}
                    ventaTotal={corrigiendo.ventaTotal}
                    desgloseActual={corrigiendo.desglose}
                    tiposPago={tiposPago}
                />
            )}

            {ventasMapa.length > 0 && (
                <UbicacionesMultiplesModal
                    isOpen={mostrarUbicaciones}
                    onClose={() => setMostrarUbicaciones(false)}
                    ubicaciones={ventasMapa.map((venta: any) => ({
                        id: venta.direccion_cliente?.id || venta.id,
                        venta_id: venta.id,
                        venta_numero: venta.numero,
                        cliente_nombre: venta.cliente?.nombre || 'Cliente desconocido',
                        cliente_telefono: venta.cliente?.telefono,
                        cliente_foto: venta.cliente?.foto_perfil ? `/storage/${venta.cliente.foto_perfil}` : undefined,
                        direccion: venta.direccion_cliente?.direccion || 'Sin dirección',
                        observaciones: venta.direccion_cliente?.observaciones,
                        latitud: venta.direccion_cliente?.latitud,
                        longitud: venta.direccion_cliente?.longitud,
                        estado: entrega.estado_entrega?.nombre,
                        tipo_entrega: venta.confirmacion_entrega?.tipo_entrega || 'COMPLETA',
                        visitada: venta.visitada,
                        confirmacion_entrega: venta.confirmacion_entrega
                            ? {
                                  tipo_confirmacion: venta.confirmacion_entrega.tipo_confirmacion,
                                  total_dinero_recibido: venta.confirmacion_entrega.total_dinero_recibido,
                                  monto_pendiente: venta.confirmacion_entrega.monto_pendiente,
                                  confirmado_en: venta.confirmacion_entrega.confirmado_en,
                              }
                            : undefined,
                    }))}
                    titulo={`Ubicaciones de la entrega ${entrega.numero_entrega || ''}`}
                />
            )}

            <FinalizarEntregaDialog
                abierto={confirmarFinalizar}
                onCerrar={() => setConfirmarFinalizar(false)}
                onFinalizar={() => {
                    setConfirmarFinalizar(false);
                    ejecutarAccion();
                }}
                sinReporte={ventas.filter((v) => v.estado_logistica?.codigo === 'EN_TRANSITO')}
            />

            <CancelarEntregaModal
                isOpen={mostrarCancelarModal}
                onClose={() => setMostrarCancelarModal(false)}
                entrega={{
                    id: Number(entrega.id),
                    numero_entrega: entrega.numero_entrega ?? '',
                    estado: entrega.estado,
                }}
            />
        </AppLayout>
    );
}
