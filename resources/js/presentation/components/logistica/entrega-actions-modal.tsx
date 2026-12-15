import logisticaService, { type Entrega } from '@/infrastructure/services/logistica.service';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/presentation/components/ui/alert-dialog';
import { Button } from '@/presentation/components/ui/button';
import { Textarea } from '@/presentation/components/ui/textarea';
import { router } from '@inertiajs/react';
import {
    AlertCircle,
    AlertTriangle,
    Ban,
    Camera,
    CheckCircle2,
    CreditCard,
    Loader2,
    MapPin,
    PackageCheck,
    PackageX,
    Plus,
    Store,
    User,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';

interface Venta {
    id: number;
    numero: string;
    total?: number | string;
    cliente_id?: number;
    cliente?: {
        nombre: string;
    };
    tipo_pago?: { nombre?: string; codigo?: string };
    estado_logistico_id?: number;
    detalles?: VentaDetalleItem[];
}

interface VentaDetalleItem {
    id: number;
    // Laravel serializa los decimales como string
    cantidad: number | string;
    precio_unitario: number | string;
    producto?: {
        id: number;
        nombre?: string;
    };
}

/** Valores de novedad que acepta el backend como tipo_confirmacion */
type TipoNovedad = 'DEVOLUCION_PARCIAL' | 'RECHAZADO' | 'NO_CONTACTADO' | 'CLIENTE_CERRADO';

type MotivoRechazo = 'TIENDA_CERRADA' | 'CLIENTE_AUSENTE' | 'CLIENTE_RECHAZA' | 'DIRECCION_INCORRECTA' | 'CLIENTE_NO_IDENTIFICADO' | 'OTRO';

interface DesglosePago {
    tipo_pago_id: number;
    tipo_pago_nombre: string;
    monto: number;
    referencia?: string;
}

interface EntregaActionsModalProps {
    /** Solo se usan id, estado y dirección de la entrega */
    entrega: (Pick<Entrega, 'id' | 'estado'> & { direccion?: string }) | null;
    venta?: Venta | null; // Venta específica a confirmar (opcional)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    confirmacionExistente?: any; // Datos de una confirmación existente para editar (opcional)
    isOpen: boolean;
    onClose: () => void;
    actionType: 'marcar-llegada' | 'confirmar-entrega' | 'reportar-novedad' | null;
    onSuccess?: () => void;
}

const NUM = 'font-mono tabular-nums tracking-tight';
const SECCION = 'text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400';
const INPUT =
    'h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100';
const SIN_FLECHAS = '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none';

const bs = (n: number) => `Bs ${n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Color por tipo de pago: efectivo verde, QR/transferencia azul, crédito/tarjeta violeta, cheque índigo */
const tonoPago = (codigoONombre?: string) => {
    const t = (codigoONombre || '').toUpperCase();
    if (t.includes('EFECTIVO'))
        return {
            punto: 'bg-emerald-500',
            chip: 'text-emerald-700 ring-emerald-600/25 hover:bg-emerald-50 dark:text-emerald-300 dark:ring-emerald-400/30 dark:hover:bg-emerald-500/10',
        };
    if (t.includes('QR') || t.includes('TRANSF'))
        return {
            punto: 'bg-blue-500',
            chip: 'text-blue-700 ring-blue-600/25 hover:bg-blue-50 dark:text-blue-300 dark:ring-blue-400/30 dark:hover:bg-blue-500/10',
        };
    if (t.includes('CHEQUE'))
        return {
            punto: 'bg-indigo-500',
            chip: 'text-indigo-700 ring-indigo-600/25 hover:bg-indigo-50 dark:text-indigo-300 dark:ring-indigo-400/30 dark:hover:bg-indigo-500/10',
        };
    return {
        punto: 'bg-violet-500',
        chip: 'text-violet-700 ring-violet-600/25 hover:bg-violet-50 dark:text-violet-300 dark:ring-violet-400/30 dark:hover:bg-violet-500/10',
    };
};

const NOVEDADES: Array<{ value: TipoNovedad; label: string; nota: string; Icono: typeof Store; activo: string; icono: string }> = [
    {
        value: 'CLIENTE_CERRADO',
        label: 'Tienda cerrada',
        nota: 'No se pudo entregar',
        Icono: Store,
        activo: 'border-amber-500 bg-amber-50 ring-2 ring-amber-500/20 dark:bg-amber-500/10',
        icono: 'text-amber-600 dark:text-amber-400',
    },
    {
        value: 'RECHAZADO',
        label: 'Rechazado',
        nota: 'El cliente no recibió',
        Icono: Ban,
        activo: 'border-rose-500 bg-rose-50 ring-2 ring-rose-500/20 dark:bg-rose-500/10',
        icono: 'text-rose-600 dark:text-rose-400',
    },
    {
        value: 'DEVOLUCION_PARCIAL',
        label: 'Devolución parcial',
        nota: 'Recibió una parte',
        Icono: PackageX,
        activo: 'border-violet-500 bg-violet-50 ring-2 ring-violet-500/20 dark:bg-violet-500/10',
        icono: 'text-violet-600 dark:text-violet-400',
    },
];

const MOTIVOS_RECHAZO: Array<{ value: MotivoRechazo; label: string }> = [
    { value: 'CLIENTE_RECHAZA', label: 'Cliente rechaza' },
    { value: 'CLIENTE_AUSENTE', label: 'Cliente ausente' },
    { value: 'DIRECCION_INCORRECTA', label: 'Dirección incorrecta' },
    { value: 'CLIENTE_NO_IDENTIFICADO', label: 'No identificado' },
    { value: 'OTRO', label: 'Otro' },
];

export function EntregaActionsModal({ entrega, venta, confirmacionExistente, isOpen, onClose, actionType, onSuccess }: EntregaActionsModalProps) {
    const [loading, setLoading] = useState(false);
    const [motivo, setMotivo] = useState('');
    const [descripcion, setDescripcion] = useState('');
    const [observaciones, setObservaciones] = useState('');
    const [fotos, setFotos] = useState<string[]>([]);
    // Tipo de confirmación (COMPLETA o CON_NOVEDAD) y subtipo de novedad
    const [tipoConfirmacion, setTipoConfirmacion] = useState<'COMPLETA' | 'CON_NOVEDAD' | null>(null);
    const [tipoNovedad, setTipoNovedad] = useState<string | null>(null);
    // Contexto de entrega
    const [tiendaAbierta, setTiendaAbierta] = useState<boolean | null>(null);
    const [clientePresente, setClientePresente] = useState<boolean | null>(null);
    const [motivoRechazo, setMotivoRechazo] = useState<string | null>(null);
    // Múltiples pagos (desglose)
    const [desglose, setDesglose] = useState<DesglosePago[]>([]);
    // Productos devueltos (DEVOLUCION_PARCIAL): {detalleId: cantidad}
    const [productosDevueltos, setProductosDevueltos] = useState<Record<number, number>>({});
    const [tiposPago, setTiposPago] = useState<Array<{ id: number; codigo: string; nombre: string }>>([]);
    const [cargandoTiposPago, setCargandoTiposPago] = useState(true);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Cargar tipos de pago al abrir el modal
    useEffect(() => {
        if (isOpen && actionType === 'confirmar-entrega') {
            cargarTiposPago();
        }
    }, [isOpen, actionType]);

    // Cargar datos de confirmación existente para editar
    useEffect(() => {
        if (isOpen && confirmacionExistente) {
            // El backend guarda en tipo_confirmacion el valor específico (COMPLETA, DEVOLUCION_PARCIAL, RECHAZADO…);
            // el modal lo separa en Completa / Con novedad + subtipo
            const tc: string | null = confirmacionExistente.tipo_confirmacion || null;
            setTipoConfirmacion(tc === 'COMPLETA' ? 'COMPLETA' : tc || confirmacionExistente.tipo_novedad ? 'CON_NOVEDAD' : null);
            setTipoNovedad(confirmacionExistente.tipo_novedad || (tc && tc !== 'COMPLETA' && tc !== 'CON_NOVEDAD' ? tc : null));
            setTiendaAbierta(confirmacionExistente.tienda_abierta ?? null);
            setClientePresente(confirmacionExistente.cliente_presente ?? null);
            setMotivoRechazo(confirmacionExistente.motivo_rechazo || null);
            setObservaciones(confirmacionExistente.observaciones_logistica || '');

            if (Array.isArray(confirmacionExistente.pagos)) {
                setDesglose(
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    confirmacionExistente.pagos.map((p: any) => ({ ...p, monto: Number(p.monto) || 0 })),
                );
            }

            if (Array.isArray(confirmacionExistente.productos_devueltos)) {
                const productosMap: Record<number, number> = {};
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                confirmacionExistente.productos_devueltos.forEach((p: any) => {
                    const detalle = venta?.detalles?.find((d) => d.producto?.id === p.producto_id || d.id === p.id);
                    if (detalle) productosMap[detalle.id] = Number(p.cantidad);
                });
                setProductosDevueltos(productosMap);
            }

            if (Array.isArray(confirmacionExistente.fotos)) {
                setFotos(confirmacionExistente.fotos);
            }
        }
    }, [isOpen, confirmacionExistente, venta]);

    // Limpiar campos según tipo de confirmación y novedad seleccionados
    useEffect(() => {
        if (tipoConfirmacion === 'COMPLETA') {
            setTipoNovedad(null);
            setMotivoRechazo(null);
            setTiendaAbierta(null);
            setClientePresente(null);
            setProductosDevueltos({});
            setFotos([]);
        } else if (tipoConfirmacion === 'CON_NOVEDAD') {
            if (tipoNovedad === 'DEVOLUCION_PARCIAL') {
                setMotivoRechazo(null);
                setTiendaAbierta(null);
                setClientePresente(null);
            } else if (tipoNovedad === 'CLIENTE_CERRADO') {
                setProductosDevueltos({});
                setMotivoRechazo(null);
            } else if (tipoNovedad === 'RECHAZADO') {
                setProductosDevueltos({});
            } else if (tipoNovedad === 'NO_CONTACTADO') {
                setMotivoRechazo(null);
                setTiendaAbierta(null);
                setClientePresente(null);
                setProductosDevueltos({});
            }
        }
    }, [tipoConfirmacion, tipoNovedad]);

    const cargarTiposPago = async () => {
        try {
            setCargandoTiposPago(true);
            const response = await fetch('/api/tipos-pago');
            const data = await response.json();
            if (data.success && data.data) setTiposPago(data.data);
        } catch (error) {
            console.error('Error cargando tipos de pago:', error);
        } finally {
            setCargandoTiposPago(false);
        }
    };

    // ── Montos ───────────────────────────────────────
    const totalVenta = Number(venta?.total ?? 0) || 0;
    const totalRecibido = desglose.reduce((sum, p) => sum + (Number(p.monto) || 0), 0);
    const montoDevolucion = (venta?.detalles ?? []).reduce((sum, d) => sum + (productosDevueltos[d.id] || 0) * (Number(d.precio_unitario) || 0), 0);
    const montoAjustado = Math.max(0, totalVenta - montoDevolucion);
    const montoPendiente = Math.max(0, montoAjustado - totalRecibido);
    const excede = totalRecibido > montoAjustado + 0.005;
    const estadoPago = desglose.length === 0 ? 'NO_PAGADO' : montoPendiente > 0.005 ? 'PARCIAL' : 'PAGADO';
    const esCredito = (venta?.tipo_pago?.codigo || venta?.tipo_pago?.nombre || '').toUpperCase().includes('CREDITO');

    const muestraPagos = tipoConfirmacion === 'COMPLETA' || (tipoConfirmacion === 'CON_NOVEDAD' && tipoNovedad === 'DEVOLUCION_PARCIAL');
    const muestraFotos = tipoConfirmacion === 'CON_NOVEDAD';
    const listo = actionType !== 'confirmar-entrega' || tipoConfirmacion === 'COMPLETA' || (tipoConfirmacion === 'CON_NOVEDAD' && !!tipoNovedad);

    // ── Pagos ────────────────────────────────────────
    const agregarPago = (tipo?: { id: number; nombre: string }) => {
        const resto = Math.max(0, montoAjustado - totalRecibido);
        setDesglose([
            ...desglose,
            { tipo_pago_id: tipo?.id ?? 0, tipo_pago_nombre: tipo?.nombre ?? '', monto: tipo ? Math.round(resto * 100) / 100 : 0 },
        ]);
    };

    const actualizarPago = (index: number, campo: keyof DesglosePago, valor: string | number) => {
        const nuevos = [...desglose];
        nuevos[index] = { ...nuevos[index], [campo]: valor };
        setDesglose(nuevos);
    };

    const completarPago = (index: number) => {
        const otros = desglose.reduce((s, p, i) => (i === index ? s : s + (Number(p.monto) || 0)), 0);
        actualizarPago(index, 'monto', Math.round(Math.max(0, montoAjustado - otros) * 100) / 100);
    };

    const removerPago = (index: number) => setDesglose(desglose.filter((_, i) => i !== index));

    // Auto-fill según tipo de novedad
    const manejarTipoNovedad = (tipo: string) => {
        setTipoNovedad(tipo);
        switch (tipo) {
            case 'CLIENTE_CERRADO':
                setTiendaAbierta(false);
                setMotivoRechazo('TIENDA_CERRADA');
                break;
            case 'RECHAZADO':
                setMotivoRechazo('CLIENTE_RECHAZA');
                break;
            case 'NO_CONTACTADO':
                setClientePresente(false);
                setMotivoRechazo('CLIENTE_AUSENTE');
                break;
        }
        setDesglose([]);
    };

    if (!entrega) return null;

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.size > 5 * 1024 * 1024) {
                toast.error('La imagen no puede superar 5MB');
                return;
            }
            const reader = new FileReader();
            reader.onload = () => {
                if (typeof reader.result === 'string') setFotos((prev) => [...prev, reader.result as string]);
            };
            reader.readAsDataURL(file);
        }
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleRemoveFoto = (index: number) => setFotos(fotos.filter((_, i) => i !== index));

    const handleMarcarLlegada = async () => {
        if (!navigator.geolocation) {
            toast.error('Geolocalización no disponible en este navegador');
            return;
        }
        setLoading(true);
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                try {
                    await logisticaService.marcarLlegada(entrega.id, {
                        latitud: position.coords.latitude,
                        longitud: position.coords.longitude,
                    });
                    toast.success('Llegada marcada correctamente');
                    onClose();
                    onSuccess?.();
                } catch (error) {
                    console.error('Error:', error);
                } finally {
                    setLoading(false);
                }
            },
            (error) => {
                toast.error('No se pudo obtener la ubicación: ' + error.message);
                setLoading(false);
            },
            { timeout: 10000 },
        );
    };

    const handleConfirmarEntrega = async () => {
        if (!tipoConfirmacion) {
            toast.error('Elige cómo fue la entrega: completa o con novedad');
            return;
        }
        if (tipoConfirmacion === 'CON_NOVEDAD' && !tipoNovedad) {
            toast.error('Elige el tipo de novedad');
            return;
        }
        if (desglose.some((p) => !p.tipo_pago_id || !(Number(p.monto) > 0))) {
            toast.error('Completa el tipo y el monto de cada pago, o quita las filas vacías');
            return;
        }
        if (tipoNovedad === 'DEVOLUCION_PARCIAL' && montoDevolucion <= 0) {
            toast.error('Indica la cantidad devuelta de al menos un producto');
            return;
        }

        try {
            setLoading(true);

            if (venta && venta.id) {
                const productosDevueltosArray =
                    venta.detalles
                        ?.filter((d) => productosDevueltos[d.id] > 0)
                        .map((d) => {
                            const precioUnitario = Number(d.precio_unitario) || 0;
                            const cantidadDevuelta = productosDevueltos[d.id];
                            return {
                                producto_id: d.producto?.id || d.id,
                                producto_nombre: d.producto?.nombre || 'Producto sin nombre',
                                cantidad: cantidadDevuelta,
                                precio_unitario: precioUnitario,
                                subtotal: cantidadDevuelta * precioUnitario,
                            };
                        }) || [];

                // El backend no acepta 'CON_NOVEDAD': espera COMPLETA o el tipo de novedad concreto
                const novedad = (tipoNovedad || undefined) as TipoNovedad | undefined;
                const productos = productosDevueltosArray.length > 0 ? productosDevueltosArray : undefined;
                const datos = {
                    tipo_confirmacion: tipoConfirmacion === 'COMPLETA' ? ('COMPLETA' as const) : novedad,
                    tipo_novedad: novedad,
                    pagos: desglose.length > 0 ? desglose.map((p) => ({ ...p, monto: Number(p.monto) || 0 })) : undefined,
                    tienda_abierta: tiendaAbierta !== null ? tiendaAbierta : undefined,
                    cliente_presente: clientePresente !== null ? clientePresente : undefined,
                    motivo_rechazo: (motivoRechazo || undefined) as MotivoRechazo | undefined,
                    observaciones_logistica: observaciones || undefined,
                    fotos: fotos.length > 0 ? fotos : undefined,
                };

                if (confirmacionExistente?.id) {
                    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
                    const response = await fetch(`/api/chofer/entregas/${entrega.id}/ventas/${venta.id}/confirmaciones/${confirmacionExistente.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken, Accept: 'application/json' },
                        // El endpoint de edición recibe los productos como productos_devueltos
                        body: JSON.stringify({ ...datos, productos_devueltos: productos }),
                    });
                    const responseData = await response.json().catch(() => ({}));
                    if (!response.ok) {
                        throw new Error(responseData.message || 'Error al actualizar la confirmación');
                    }
                    toast.success(`Venta ${venta.numero} actualizada`);
                } else {
                    // El endpoint de creación recibe los productos como productos_rechazados.
                    // El servicio ya muestra el aviso de éxito o error.
                    await logisticaService.confirmarVentaEnEntrega(entrega.id, venta.id, { ...datos, productos_rechazados: productos });
                }
            } else {
                await logisticaService.confirmarEntrega(entrega.id, {
                    fotos: fotos.length > 0 ? fotos : undefined,
                    observaciones: observaciones || undefined,
                });
                toast.success('Entrega confirmada correctamente');
            }

            onClose();
            onSuccess?.();
            setTimeout(() => router.reload(), 500);
        } catch (error) {
            console.error('Error confirmando entrega:', error);
            // En la creación el servicio ya avisó; en la edición mostramos el mensaje del backend
            if (confirmacionExistente?.id || !venta) {
                toast.error(error instanceof Error ? error.message : 'Error al confirmar');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleReportarNovedad = async () => {
        if (!motivo.trim()) {
            toast.error('El motivo es obligatorio');
            return;
        }
        try {
            setLoading(true);
            await logisticaService.reportarNovedad(entrega.id, {
                motivo,
                descripcion: descripcion || undefined,
                foto: fotos.length > 0 ? fotos[0] : undefined,
            });
            toast.success('Novedad reportada correctamente');
            onClose();
            onSuccess?.();
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Error al reportar novedad');
        } finally {
            setLoading(false);
        }
    };

    const handleClose = () => {
        if (loading) return;
        setMotivo('');
        setDescripcion('');
        setObservaciones('');
        setFotos([]);
        setProductosDevueltos({});
        setTipoConfirmacion(null);
        setTipoNovedad(null);
        setTiendaAbierta(null);
        setClientePresente(null);
        setMotivoRechazo(null);
        setDesglose([]);
        onClose();
    };

    const ejecutar = () => {
        if (actionType === 'marcar-llegada') handleMarcarLlegada();
        else if (actionType === 'confirmar-entrega') handleConfirmarEntrega();
        else if (actionType === 'reportar-novedad') handleReportarNovedad();
    };

    const editando = Boolean(confirmacionExistente?.id);
    const titulo =
        actionType === 'marcar-llegada'
            ? 'Marcar llegada'
            : actionType === 'reportar-novedad'
              ? 'Reportar novedad'
              : `${editando ? 'Editar entrega' : 'Confirmar entrega'}${venta ? ` · ${venta.numero}` : ''}`;

    // Color del encabezado y del botón principal según lo elegido
    const tono =
        actionType === 'reportar-novedad' || tipoConfirmacion === 'CON_NOVEDAD'
            ? { icono: 'bg-orange-500', boton: 'bg-orange-600 hover:bg-orange-700 dark:bg-orange-500 dark:hover:bg-orange-400' }
            : actionType === 'marcar-llegada'
              ? { icono: 'bg-sky-600', boton: 'bg-sky-600 hover:bg-sky-700' }
              : { icono: 'bg-emerald-600', boton: 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400' };
    const IconoTitulo =
        actionType === 'marcar-llegada'
            ? MapPin
            : actionType === 'reportar-novedad' || tipoConfirmacion === 'CON_NOVEDAD'
              ? AlertTriangle
              : PackageCheck;

    const textoBoton = loading
        ? 'Guardando…'
        : actionType !== 'confirmar-entrega'
          ? 'Confirmar'
          : !tipoConfirmacion
            ? 'Elige cómo fue la entrega'
            : editando
              ? 'Guardar cambios'
              : tipoConfirmacion === 'COMPLETA'
                ? 'Confirmar entrega'
                : 'Registrar novedad';

    return (
        <AlertDialog open={isOpen} onOpenChange={(abierto) => !abierto && handleClose()}>
            <AlertDialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl dark:border-white/[0.07] dark:bg-[#10151c]">
                {/* ── Encabezado ── */}
                <AlertDialogHeader className="border-b border-slate-200 px-6 py-4 text-left dark:border-white/[0.07]">
                    <div className="flex items-center gap-3">
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition-colors ${tono.icono}`}>
                            <IconoTitulo className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <AlertDialogTitle className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                {titulo}
                            </AlertDialogTitle>
                            <AlertDialogDescription className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {venta?.cliente?.nombre && (
                                    <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                                        <User className="h-3.5 w-3.5" /> {venta.cliente.nombre}
                                    </span>
                                )}
                                {entrega.direccion && (
                                    <span className="inline-flex min-w-0 items-center gap-1">
                                        <MapPin className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{entrega.direccion}</span>
                                    </span>
                                )}
                                {!venta && <span>Entrega #{entrega.id}</span>}
                            </AlertDialogDescription>
                        </div>
                        {venta && (
                            <div className="ml-auto shrink-0 text-right">
                                <p className={SECCION}>Total venta</p>
                                <p className={`text-lg font-semibold text-blue-700 dark:text-blue-300 ${NUM}`}>{bs(totalVenta)}</p>
                            </div>
                        )}
                    </div>
                </AlertDialogHeader>

                {/* ── Cuerpo ── */}
                <div className="flex-1 space-y-5 overflow-y-auto bg-slate-50/70 px-6 py-5 dark:bg-white/[0.02]">
                    {actionType === 'marcar-llegada' && (
                        <p className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-200">
                            Se enviará tu ubicación actual. Ten el GPS activado para mayor precisión.
                        </p>
                    )}

                    {actionType === 'confirmar-entrega' && (
                        <>
                            {/* 1. ¿Cómo fue la entrega? */}
                            <section className="space-y-2">
                                <p className={SECCION}>¿Cómo fue la entrega?</p>
                                <div className="grid grid-cols-2 gap-3">
                                    {(
                                        [
                                            {
                                                valor: 'COMPLETA',
                                                label: 'Entrega completa',
                                                nota: 'El cliente recibió todo',
                                                Icono: CheckCircle2,
                                                activo: 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/20 dark:bg-emerald-500/10',
                                                icono: 'text-emerald-600 dark:text-emerald-400',
                                            },
                                            {
                                                valor: 'CON_NOVEDAD',
                                                label: 'Con novedad',
                                                nota: 'Cerrada, rechazo o devolución',
                                                Icono: AlertTriangle,
                                                activo: 'border-orange-500 bg-orange-50 ring-2 ring-orange-500/20 dark:bg-orange-500/10',
                                                icono: 'text-orange-600 dark:text-orange-400',
                                            },
                                        ] as const
                                    ).map((op) => {
                                        const sel = tipoConfirmacion === op.valor;
                                        return (
                                            <button
                                                key={op.valor}
                                                type="button"
                                                onClick={() => {
                                                    setTipoConfirmacion(op.valor);
                                                    setDesglose([]);
                                                    if (op.valor === 'COMPLETA') setTipoNovedad(null);
                                                }}
                                                className={`flex items-center gap-3 rounded-xl border bg-white p-3 text-left transition dark:bg-[#10151c] ${
                                                    sel
                                                        ? op.activo
                                                        : 'border-slate-200 hover:border-slate-300 dark:border-white/[0.08] dark:hover:border-white/[0.15]'
                                                }`}
                                            >
                                                <op.Icono className={`h-6 w-6 shrink-0 ${sel ? op.icono : 'text-slate-300 dark:text-slate-600'}`} />
                                                <span>
                                                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{op.label}</span>
                                                    <span className="block text-xs text-slate-500 dark:text-slate-400">{op.nota}</span>
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </section>

                            {/* 2. Tipo de novedad */}
                            {tipoConfirmacion === 'CON_NOVEDAD' && (
                                <section className="space-y-2">
                                    <p className={SECCION}>Tipo de novedad</p>
                                    <div className="grid grid-cols-3 gap-2">
                                        {NOVEDADES.map((op) => {
                                            const sel = tipoNovedad === op.value;
                                            return (
                                                <button
                                                    key={op.value}
                                                    type="button"
                                                    onClick={() => manejarTipoNovedad(op.value)}
                                                    className={`rounded-xl border bg-white p-2.5 text-left transition dark:bg-[#10151c] ${
                                                        sel
                                                            ? op.activo
                                                            : 'border-slate-200 hover:border-slate-300 dark:border-white/[0.08] dark:hover:border-white/[0.15]'
                                                    }`}
                                                >
                                                    <op.Icono className={`mb-1 h-5 w-5 ${sel ? op.icono : 'text-slate-300 dark:text-slate-600'}`} />
                                                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{op.label}</span>
                                                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">{op.nota}</span>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {tipoNovedad === 'RECHAZADO' && (
                                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                            <span className="mr-1 text-xs text-slate-500 dark:text-slate-400">Motivo:</span>
                                            {MOTIVOS_RECHAZO.map((m) => (
                                                <button
                                                    key={m.value}
                                                    type="button"
                                                    onClick={() => setMotivoRechazo(m.value)}
                                                    className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition ring-inset ${
                                                        motivoRechazo === m.value
                                                            ? 'bg-rose-600 text-white ring-rose-600'
                                                            : 'bg-white text-slate-600 ring-slate-200 hover:bg-rose-50 hover:text-rose-700 dark:bg-transparent dark:text-slate-300 dark:ring-white/[0.1]'
                                                    }`}
                                                >
                                                    {m.label}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </section>
                            )}

                            {/* 3. Productos devueltos */}
                            {tipoNovedad === 'DEVOLUCION_PARCIAL' && venta?.detalles && venta.detalles.length > 0 && (
                                <section className="space-y-2">
                                    <div className="flex items-baseline justify-between">
                                        <p className={`${SECCION} text-violet-700 dark:text-violet-400`}>Productos devueltos</p>
                                        <span className="text-xs text-slate-500 dark:text-slate-400">Indica cuánto devolvió de cada uno</span>
                                    </div>
                                    <div className="overflow-hidden rounded-xl border border-t-2 border-slate-200 border-t-violet-500 bg-white dark:border-white/[0.07] dark:border-t-violet-500 dark:bg-[#10151c]">
                                        <table className="min-w-full text-sm">
                                            <thead className="border-b border-slate-100 bg-violet-50/60 dark:border-white/[0.05] dark:bg-violet-500/[0.06]">
                                                <tr className="text-[11px] tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                                    <th className="px-3 py-1.5 text-left font-semibold">Producto</th>
                                                    <th className="px-3 py-1.5 text-right font-semibold">Vendido</th>
                                                    <th className="px-3 py-1.5 text-center font-semibold">Devuelto</th>
                                                    <th className="px-3 py-1.5 text-right font-semibold">Importe</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                                {venta.detalles.map((detalle) => {
                                                    const precio = Number(detalle.precio_unitario) || 0;
                                                    const maximo = Number(detalle.cantidad) || 0;
                                                    const devuelto = productosDevueltos[detalle.id] || 0;
                                                    return (
                                                        <tr
                                                            key={detalle.id}
                                                            className={devuelto > 0 ? 'bg-violet-50/40 dark:bg-violet-500/[0.04]' : ''}
                                                        >
                                                            <td className="px-3 py-1.5">
                                                                <p className="font-medium text-slate-900 dark:text-slate-100">
                                                                    {detalle.producto?.nombre || 'Producto sin nombre'}
                                                                </p>
                                                                <p className={`text-[11px] text-slate-400 ${NUM}`}>{bs(precio)} c/u</p>
                                                            </td>
                                                            <td className={`px-3 py-1.5 text-right text-slate-600 dark:text-slate-300 ${NUM}`}>
                                                                {maximo}
                                                            </td>
                                                            <td className="px-3 py-1.5 text-center">
                                                                <input
                                                                    type="number"
                                                                    min={0}
                                                                    max={maximo}
                                                                    value={devuelto || ''}
                                                                    onWheel={(e) => e.currentTarget.blur()}
                                                                    onChange={(e) => {
                                                                        const valor = Math.min(maximo, Math.max(0, parseFloat(e.target.value) || 0));
                                                                        const nuevos = { ...productosDevueltos };
                                                                        if (valor > 0) nuevos[detalle.id] = valor;
                                                                        else delete nuevos[detalle.id];
                                                                        setProductosDevueltos(nuevos);
                                                                    }}
                                                                    placeholder="0"
                                                                    className={`${INPUT} h-8 w-20 text-center ${NUM} ${SIN_FLECHAS}`}
                                                                />
                                                            </td>
                                                            <td
                                                                className={`px-3 py-1.5 text-right ${NUM} ${devuelto > 0 ? 'font-medium text-violet-700 dark:text-violet-300' : 'text-slate-300 dark:text-slate-600'}`}
                                                            >
                                                                {devuelto > 0 ? `−${bs(devuelto * precio)}` : '—'}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}

                            {/* 4. Cobro */}
                            {muestraPagos && (
                                <section className="space-y-2">
                                    <div className="flex items-baseline justify-between">
                                        <p className={`${SECCION} text-emerald-700 dark:text-emerald-400`}>Cobro</p>
                                        {esCredito && (
                                            <span className="inline-flex items-center gap-1 text-xs text-violet-700 dark:text-violet-300">
                                                <CreditCard className="h-3.5 w-3.5" /> Venta a crédito: el cobro es opcional
                                            </span>
                                        )}
                                    </div>

                                    {/* Resumen en vivo */}
                                    <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-white/[0.07] dark:bg-white/[0.07]">
                                        {[
                                            {
                                                label: montoDevolucion > 0 ? 'A cobrar (ajustado)' : 'A cobrar',
                                                valor: bs(montoAjustado),
                                                nota: montoDevolucion > 0 ? `${bs(totalVenta)} − ${bs(montoDevolucion)}` : '',
                                                acento: 'border-t-blue-500',
                                                texto: 'text-blue-700 dark:text-blue-300',
                                            },
                                            {
                                                label: 'Recibido',
                                                valor: bs(totalRecibido),
                                                nota: `${desglose.length} ${desglose.length === 1 ? 'pago' : 'pagos'}`,
                                                acento: totalRecibido > 0 ? 'border-t-emerald-500' : 'border-t-transparent',
                                                texto:
                                                    totalRecibido > 0
                                                        ? 'text-emerald-700 dark:text-emerald-300'
                                                        : 'text-slate-300 dark:text-slate-600',
                                            },
                                            excede
                                                ? {
                                                      label: 'Excede',
                                                      valor: bs(totalRecibido - montoAjustado),
                                                      nota: 'Revisa los montos',
                                                      acento: 'border-t-rose-500',
                                                      texto: 'text-rose-700 dark:text-rose-300',
                                                  }
                                                : estadoPago === 'PAGADO'
                                                  ? {
                                                        label: 'Pendiente',
                                                        valor: bs(0),
                                                        nota: 'Pagado ✓',
                                                        acento: 'border-t-emerald-500',
                                                        texto: 'text-emerald-700 dark:text-emerald-300',
                                                    }
                                                  : {
                                                        label: 'Pendiente',
                                                        valor: bs(montoPendiente),
                                                        nota:
                                                            estadoPago === 'PARCIAL'
                                                                ? 'Pago parcial'
                                                                : esCredito
                                                                  ? 'Queda a crédito'
                                                                  : 'Sin pagos aún',
                                                        acento: 'border-t-amber-500',
                                                        texto: 'text-amber-700 dark:text-amber-300',
                                                    },
                                        ].map((c) => (
                                            <div key={c.label} className={`border-t-2 bg-white px-3 py-2 dark:bg-[#10151c] ${c.acento}`}>
                                                <p className={SECCION}>{c.label}</p>
                                                <p className={`truncate text-base font-semibold ${NUM} ${c.texto}`}>{c.valor}</p>
                                                <p className="truncate text-[11px] text-slate-400">{c.nota || ' '}</p>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Filas de pago */}
                                    {desglose.length > 0 && (
                                        <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-white/[0.05] dark:border-white/[0.07] dark:bg-[#10151c]">
                                            {desglose.map((pago, index) => {
                                                const tipo = tiposPago.find((t) => t.id === pago.tipo_pago_id);
                                                const t = tonoPago(tipo?.codigo || tipo?.nombre || pago.tipo_pago_nombre);
                                                return (
                                                    <div key={index} className="flex items-center gap-2 px-3 py-2">
                                                        <span
                                                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${pago.tipo_pago_id ? t.punto : 'bg-slate-300'}`}
                                                        />
                                                        <select
                                                            value={pago.tipo_pago_id ? String(pago.tipo_pago_id) : ''}
                                                            onChange={(e) => {
                                                                const id = parseInt(e.target.value) || 0;
                                                                const nuevos = [...desglose];
                                                                nuevos[index] = {
                                                                    ...nuevos[index],
                                                                    tipo_pago_id: id,
                                                                    tipo_pago_nombre: tiposPago.find((x) => x.id === id)?.nombre || '',
                                                                };
                                                                setDesglose(nuevos);
                                                            }}
                                                            className={`${INPUT} w-36 shrink-0`}
                                                        >
                                                            <option value="">Tipo…</option>
                                                            {tiposPago.map((tp) => (
                                                                <option key={tp.id} value={String(tp.id)}>
                                                                    {tp.nombre}
                                                                </option>
                                                            ))}
                                                        </select>
                                                        <div className="relative min-w-0 flex-1">
                                                            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-slate-400">
                                                                Bs
                                                            </span>
                                                            <input
                                                                type="number"
                                                                step="0.01"
                                                                min={0}
                                                                placeholder="0.00"
                                                                value={pago.monto || ''}
                                                                onWheel={(e) => e.currentTarget.blur()}
                                                                onChange={(e) => actualizarPago(index, 'monto', parseFloat(e.target.value) || 0)}
                                                                className={`${INPUT} pr-16 pl-8 text-right font-semibold ${NUM} ${SIN_FLECHAS}`}
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() => completarPago(index)}
                                                                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
                                                                title="Completar con lo que falta"
                                                            >
                                                                Completar
                                                            </button>
                                                        </div>
                                                        <input
                                                            type="text"
                                                            placeholder="Referencia"
                                                            value={pago.referencia || ''}
                                                            onChange={(e) => actualizarPago(index, 'referencia', e.target.value)}
                                                            className={`${INPUT} hidden w-32 shrink-0 sm:block`}
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => removerPago(index)}
                                                            title="Quitar pago"
                                                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                                                        >
                                                            <X className="h-4 w-4" />
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {/* Agregar pago rápido por tipo */}
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {cargandoTiposPago ? (
                                            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Cargando tipos de pago…
                                            </span>
                                        ) : (
                                            <>
                                                <span className="mr-1 text-xs text-slate-500 dark:text-slate-400">Agregar:</span>
                                                {tiposPago
                                                    .filter((tp) => !(tp.codigo || tp.nombre).toUpperCase().includes('CREDITO'))
                                                    .map((tp) => (
                                                        <button
                                                            key={tp.id}
                                                            type="button"
                                                            onClick={() => agregarPago(tp)}
                                                            className={`inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium ring-1 transition ring-inset dark:bg-transparent ${tonoPago(tp.codigo || tp.nombre).chip}`}
                                                        >
                                                            <span className={`h-1.5 w-1.5 rounded-full ${tonoPago(tp.codigo || tp.nombre).punto}`} />
                                                            {tp.nombre}
                                                        </button>
                                                    ))}
                                                <button
                                                    type="button"
                                                    onClick={() => agregarPago()}
                                                    className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/[0.05]"
                                                >
                                                    <Plus className="h-3 w-3" /> Otro
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </section>
                            )}

                            {/* 5. Fotos (solo con novedad) */}
                            {muestraFotos && (
                                <section className="space-y-2">
                                    <p className={SECCION}>
                                        Fotos de evidencia <span className="font-normal normal-case">(opcional)</span>
                                    </p>
                                    <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
                                    <div className="grid grid-cols-4 gap-2">
                                        {fotos.map((foto, index) => (
                                            <div
                                                key={index}
                                                className="group relative aspect-square overflow-hidden rounded-lg border border-slate-200 dark:border-white/[0.08]"
                                            >
                                                <img src={foto} alt={`Foto ${index + 1}`} className="h-full w-full object-cover" />
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveFoto(index)}
                                                    className="absolute top-1 right-1 rounded bg-rose-600 p-0.5 text-white opacity-0 transition-opacity group-hover:opacity-100"
                                                    title="Quitar foto"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                        <button
                                            type="button"
                                            onClick={() => fileInputRef.current?.click()}
                                            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white text-xs text-slate-500 hover:border-orange-400 hover:text-orange-600 dark:border-white/[0.12] dark:bg-transparent dark:text-slate-400"
                                        >
                                            <Camera className="h-5 w-5" />
                                            {fotos.length === 0 ? 'Añadir' : 'Otra'}
                                        </button>
                                    </div>
                                </section>
                            )}

                            {/* 6. Observaciones */}
                            <section className="space-y-1.5">
                                <label htmlFor="obs-entrega" className={SECCION}>
                                    Observaciones
                                </label>
                                <Textarea
                                    id="obs-entrega"
                                    placeholder={tipoConfirmacion === 'CON_NOVEDAD' ? 'Describe qué pasó…' : 'Notas sobre la entrega…'}
                                    value={observaciones}
                                    onChange={(e) => setObservaciones(e.target.value)}
                                    rows={2}
                                    className="bg-white dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100"
                                />
                            </section>
                        </>
                    )}

                    {actionType === 'reportar-novedad' && (
                        <div className="space-y-3">
                            <div className="space-y-1.5">
                                <label className={SECCION}>Motivo *</label>
                                <input
                                    placeholder="Ej: Cliente ausente, dirección incorrecta"
                                    value={motivo}
                                    onChange={(e) => setMotivo(e.target.value)}
                                    className={INPUT}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className={SECCION}>Descripción (opcional)</label>
                                <Textarea
                                    placeholder="Detalles adicionales…"
                                    value={descripcion}
                                    onChange={(e) => setDescripcion(e.target.value)}
                                    rows={3}
                                    className="bg-white dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100"
                                />
                            </div>
                            <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
                            <Button type="button" variant="outline" className="w-full" onClick={() => fileInputRef.current?.click()}>
                                <Camera className="mr-2 h-4 w-4" />
                                {fotos.length > 0 ? 'Foto cargada ✓' : 'Foto de evidencia (opcional)'}
                            </Button>
                        </div>
                    )}
                </div>

                {/* ── Pie ── */}
                <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-6 py-3 dark:border-white/[0.07] dark:bg-[#10151c]">
                    <div className="hidden min-w-0 text-xs text-slate-500 sm:block dark:text-slate-400">
                        {actionType === 'confirmar-entrega' && muestraPagos ? (
                            excede ? (
                                <span className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400">
                                    <AlertCircle className="h-3.5 w-3.5" /> Lo recibido supera lo que debe pagar
                                </span>
                            ) : estadoPago === 'PAGADO' ? (
                                <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Pagado completo
                                </span>
                            ) : (
                                <span>
                                    Quedará pendiente <strong className={`text-amber-700 dark:text-amber-300 ${NUM}`}>{bs(montoPendiente)}</strong>
                                </span>
                            )
                        ) : tipoConfirmacion === 'CON_NOVEDAD' && !tipoNovedad ? (
                            'Elige el tipo de novedad'
                        ) : null}
                    </div>
                    <div className="ml-auto flex gap-2">
                        <AlertDialogCancel
                            disabled={loading}
                            className="mt-0 dark:border-white/[0.1] dark:bg-transparent dark:text-slate-100 dark:hover:bg-white/[0.05]"
                        >
                            Cancelar
                        </AlertDialogCancel>
                        <Button
                            type="button"
                            onClick={ejecutar}
                            disabled={loading || !listo || excede}
                            className={`gap-1.5 text-white ${tono.boton}`}
                        >
                            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                            {textoBoton}
                        </Button>
                    </div>
                </div>
            </AlertDialogContent>
        </AlertDialog>
    );
}
