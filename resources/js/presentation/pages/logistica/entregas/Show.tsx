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
import { ArrowLeft, CheckCircle2, Flag, Loader2, MapPin, MoreHorizontal, Navigation, Pencil, Printer, XCircle } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { CancelarEntregaModal } from './components/CancelarEntregaModal';
import ConfirmacionesEntregaSection from './components/ConfirmacionesEntregaSection';
import { CorregirPagoModal } from './components/CorregirPagoModal';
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
    'inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const BTN_PRI =
    'inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-sm font-medium text-white transition hover:bg-slate-700 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300';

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

function Dato({ label, children, sub }: { label: string; children: ReactNode; sub?: ReactNode }) {
    return (
        <div className="min-w-0 bg-white px-4 py-3 dark:bg-slate-900">
            <p className={EYEBROW}>{label}</p>
            <div className="mt-1 truncate text-[15px] font-semibold text-slate-900 dark:text-slate-100">{children}</div>
            {sub && <div className="mt-0.5 truncate text-[13px] text-slate-500 dark:text-slate-400">{sub}</div>}
        </div>
    );
}

/** Acción de flujo según el estado actual de la entrega. */
const ACCION_FLUJO: Record<string, { url: (id: Entrega['id']) => string; label: string; cargando: string; icon: typeof CheckCircle2 }> = {
    PREPARACION_CARGA: {
        url: (id) => `/api/entregas/${id}/listo-para-entrega`,
        label: 'Marcar listo para entrega',
        cargando: 'Procesando…',
        icon: CheckCircle2,
    },
    LISTO_PARA_ENTREGA: {
        url: (id) => `/api/chofer/entregas/${id}/iniciar-ruta`,
        label: 'Iniciar ruta',
        cargando: 'Iniciando…',
        icon: Navigation,
    },
    EN_TRANSITO: {
        url: (id) => `/api/chofer/entregas/${id}/finalizar-entrega`,
        label: 'Finalizar entrega',
        cargando: 'Finalizando…',
        icon: Flag,
    },
};

const tabClase = (activa: boolean) =>
    `inline-flex shrink-0 items-center border-b-2 px-3 pt-2 pb-2.5 text-sm font-medium transition-colors ${
        activa
            ? 'border-slate-900 text-slate-900 dark:border-slate-100 dark:text-slate-100'
            : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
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
        const handleEstadoCambio = (newEntrega: Entrega) => setEntrega(newEntrega);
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
                setTimeout(() => window.location.reload(), 1200);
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
    const pesoEntrega = Number(entrega.peso_kg ?? 0) || ventas.reduce((s, v) => s + (Number(v.peso_estimado) || 0), 0);
    const fechaProg = fechaDia(entrega.fecha_programada);
    const creada = entrega.created_at ? new Date(entrega.created_at) : null;
    const cantidadConfirmaciones = entrega.confirmacionesVentas?.length ?? 0;

    const AccionIcon = accion?.icon;

    return (
        <AppLayout>
            <Head title={`Entrega #${entrega.id}`} />

            <div className="flex flex-1 flex-col gap-4 bg-slate-50/60 p-4 md:p-6 dark:bg-slate-950">
                {/* ── Encabezado ── */}
                <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                    <div className="min-w-0">
                        <Link
                            href="/logistica/entregas"
                            className="mb-1 inline-flex items-center gap-1 text-[13px] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" /> Entregas
                        </Link>
                        <p className={EYEBROW}>Logística · Entrega</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <h1 className="text-[22px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">Entrega #{entrega.id}</h1>
                            {entrega.numero_entrega && (
                                <span className="font-mono text-sm text-slate-500 dark:text-slate-400">{entrega.numero_entrega}</span>
                            )}
                            <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[13px] font-medium ring-1 ring-inset ${PILL[tonoEstado(estadoCodigo as string)]}`}
                            >
                                {estadoNombre || 'Sin estado'}
                            </span>
                        </div>
                        <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">
                            Creada por{' '}
                            <span className="font-medium text-slate-700 dark:text-slate-300">{entrega.creado_por?.name ?? 'sin registro'}</span>
                            {creada &&
                                ` · ${creada.toLocaleString('es-BO', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {ventasMapa.length > 0 && (
                            <button type="button" className={BTN_SEC} onClick={() => setMostrarUbicaciones(true)}>
                                <MapPin className="h-4 w-4" /> Mapa
                            </button>
                        )}
                        <button type="button" className={BTN_SEC} onClick={() => setIsOutputModalOpen(true)}>
                            <Printer className="h-4 w-4" /> Imprimir
                        </button>
                        {accion && AccionIcon && (
                            <button type="button" className={BTN_PRI} onClick={ejecutarAccion} disabled={accionEnCurso}>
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
                <div className={`${CARD} shrink-0 overflow-hidden`}>
                    <div className="grid grid-cols-2 gap-px bg-slate-200 sm:grid-cols-3 xl:grid-cols-6 dark:bg-slate-800">
                        <Dato label="Chofer">{entrega.chofer?.name ?? <span className="font-normal text-slate-400">Sin asignar</span>}</Dato>
                        <Dato label="Entregador">{entrega.entregador?.name ?? <span className="font-normal text-slate-400">—</span>}</Dato>
                        <Dato label="Vehículo" sub={[entrega.vehiculo?.marca, entrega.vehiculo?.modelo].filter(Boolean).join(' ') || undefined}>
                            {entrega.vehiculo?.placa ? (
                                <span className="font-mono">{entrega.vehiculo.placa}</span>
                            ) : (
                                <span className="font-normal text-slate-400">Sin asignar</span>
                            )}
                        </Dato>
                        <Dato label="Fecha programada">
                            {fechaProg
                                ? fechaProg.toLocaleDateString('es-BO', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
                                : '—'}
                        </Dato>
                        <Dato label="Ventas · Peso" sub={`${pesoEntrega.toLocaleString('es-BO', { maximumFractionDigits: 2 })} kg`}>
                            {totales?.cantidad_ventas ?? ventas.length}
                            {(totales?.cantidad_excluidas ?? 0) > 0 && (
                                <span className="ml-1.5 text-[13px] font-normal text-slate-500">+{totales?.cantidad_excluidas} sin sumar</span>
                            )}
                        </Dato>
                        <Dato label="Monto a cobrar" sub={totales ? `Total ventas ${bs(totales.subtotal ?? 0)}` : undefined}>
                            <span className="tabular-nums">{bs(totales?.total_sin_credito ?? 0)}</span>
                        </Dato>
                    </div>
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
                                <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-[12px] text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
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
                                    <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-[12px] text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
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
