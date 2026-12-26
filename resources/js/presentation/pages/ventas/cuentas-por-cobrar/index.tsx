import { useAuth } from '@/application/hooks/use-auth';
import AppLayout from '@/layouts/app-layout';
import RegistrarPagoModal from '@/presentation/components/clientes/RegistrarPagoModal';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { Alert, AlertDescription } from '@/presentation/components/ui/alert';
import { Button } from '@/presentation/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { Input } from '@/presentation/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/presentation/components/ui/select';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, router } from '@inertiajs/react';
import {
    AlertCircle,
    AlertTriangle,
    Banknote,
    Calendar,
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    ChevronUp,
    Clock,
    Eraser,
    Eye,
    FileSpreadsheet,
    MessageCircle,
    MoreVertical,
    Phone,
    Plus,
    Printer,
    Receipt,
    Search,
    Trash2,
    Wallet,
    XCircle,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';

// Helper functions
const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('es-BO', {
        style: 'currency',
        currency: 'BOB',
        minimumFractionDigits: 2,
    }).format(amount);
};

const formatDate = (date: string): string => {
    return new Date(date).toLocaleDateString('es-BO');
};

interface Cliente {
    id: number;
    nombre: string;
    codigo_cliente: string;
    telefono?: string | null;
}

interface Venta {
    id: number;
    numero: string;
    cliente?: Cliente;
}

interface Pago {
    id: number;
    monto: number;
    fecha_pago: string;
    tipo_pago?: { nombre: string };
    observaciones?: string;
    estado?: string; // ✅ NUEVO: Estado del pago
}

interface CuentaPorCobrar {
    id: number;
    venta_id: number;
    cliente_id: number;
    monto_original: number;
    saldo_pendiente: number;
    fecha_vencimiento: string;
    dias_vencido: number;
    estado: string;
    observaciones?: string;
    created_at?: string;
    referencia_documento?: string;
    venta?: Venta;
    cliente?: Cliente; // ✅ NUEVO: Cliente directo para créditos manuales
    pagos?: Pago[];
}

interface FiltrosCuentasPorCobrar {
    estado?: string;
    cliente_id?: number | string;
    q?: string;
    fecha_vencimiento_desde?: string;
    fecha_vencimiento_hasta?: string;
    solo_vencidas?: boolean;
    creadas?: 'hoy' | 'todas'; // Sin ningún filtro en la URL, el servidor usa 'hoy'
    sort?: string;
    order?: 'asc' | 'desc';
    per_page?: string | number;
    page?: number;
}

interface TipoPago {
    id: number;
    nombre: string;
    codigo: string;
}

interface CuentasPorCobrarIndexResponse {
    cuentas_por_cobrar: {
        data: CuentaPorCobrar[];
        current_page: number;
        last_page: number;
        per_page: number;
        total: number;
    };
    filtros: FiltrosCuentasPorCobrar;
    estadisticas: {
        monto_total_pendiente: number;
        cuentas_vencidas: number;
        monto_total_vencido: number;
        total_mes: number;
        promedio_dias_pago: number;
    };
    resumen_filtrado?: {
        cuentas: number;
        monto_original: number;
        saldo_pendiente: number;
        vencido: number;
        cuentas_vencidas: number;
        antiguedad?: {
            vigente: number;
            d1_30: number;
            d31_60: number;
            d61_90: number;
            d90_mas: number;
        };
    };
    datosParaFiltros: {
        clientes: Cliente[];
    };
    tipos_pago: TipoPago[];
}

interface Props extends InertiaPageProps {
    cuentasPorCobrar: CuentasPorCobrarIndexResponse;
}

const CuentasPorCobrarIndex: React.FC<Props> = ({ cuentasPorCobrar }) => {
    const { can } = useAuth();
    // Inicializar hooks con valores por defecto seguros
    const filtrosDefault: FiltrosCuentasPorCobrar = {};
    const [filtros, setFiltros] = useState<FiltrosCuentasPorCobrar>(cuentasPorCobrar?.filtros || filtrosDefault);
    const [searchInput, setSearchInput] = useState<string>(cuentasPorCobrar?.filtros?.q || '');
    const [modalDetalle, setModalDetalle] = useState<{ isOpen: boolean; cuenta?: CuentaPorCobrar }>({ isOpen: false });

    // Estados para el modal de pago
    const [mostrarModalPago, setMostrarModalPago] = useState(false);
    const [cuentaSeleccionadaPago, setCuentaSeleccionadaPago] = useState<CuentaPorCobrar | null>(null);

    // Estados para expandir/contraer filas de pagos
    const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

    const toggleRowExpanded = (cuentaId: number) => {
        const newExpandedRows = new Set(expandedRows);
        if (newExpandedRows.has(cuentaId)) {
            newExpandedRows.delete(cuentaId);
        } else {
            newExpandedRows.add(cuentaId);
        }
        setExpandedRows(newExpandedRows);
    };

    // ✅ NUEVO: Estado para controlar el menú popup
    const [menuAbiertoId, setMenuAbiertoId] = useState<number | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    // ✅ NUEVO: Cerrar menú al hacer click fuera
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setMenuAbiertoId(null);
            }
        };

        if (menuAbiertoId !== null) {
            document.addEventListener('mousedown', handleClickOutside);
            return () => {
                document.removeEventListener('mousedown', handleClickOutside);
            };
        }
    }, [menuAbiertoId]);

    // Estados para anular pagos
    const [pagoAAnular, setPagoAAnular] = useState<{ id: number; monto: number; cuenta_id: number } | null>(null);
    const [motivoAnulacion, setMotivoAnulacion] = useState('');
    const [anulandoPago, setAnulandoPago] = useState(false);

    // ✅ NUEVO: Estados para anular cuentas por cobrar
    const [cuentaAAnular, setCuentaAAnular] = useState<CuentaPorCobrar | null>(null);
    const [motivoCuentaAnulacion, setMotivoCuentaAnulacion] = useState('');
    const [anulandoCuenta, setAnulandoCuenta] = useState(false);

    // Estados para modal de impresión
    const [modalImpresionOpen, setModalImpresionOpen] = useState(false);
    const [cuentaAImprimir, setCuentaAImprimir] = useState<CuentaPorCobrar | null>(null);

    // Estados para modal de impresión de pago individual
    const [modalImpresionPagoOpen, setModalImpresionPagoOpen] = useState(false);
    const [pagoAImprimir, setPagoAImprimir] = useState<Pago | null>(null);

    // Estados para modal de editar fecha de vencimiento
    const [modalEditarFechaOpen, setModalEditarFechaOpen] = useState(false);
    const [cuentaEditarFecha, setCuentaEditarFecha] = useState<CuentaPorCobrar | null>(null);
    const [nuevaFechaVencimiento, setNuevaFechaVencimiento] = useState('');
    const [editandoFecha, setEditandoFecha] = useState(false);

    // ✅ Array de estados disponibles para filtrado (VENCIDO se calcula por fechas, no es un estado real)
    const estadosDisponibles = [
        { valor: 'PENDIENTE', etiqueta: 'Pendiente' },
        { valor: 'PAGADO', etiqueta: 'Pagado' },
        { valor: 'PARCIAL', etiqueta: 'Parcial' },
        { valor: 'ANULADO', etiqueta: 'Anulado' },
    ];

    // Validación defensiva para evitar errores si cuentasPorCobrar es undefined
    if (!cuentasPorCobrar || !cuentasPorCobrar.filtros) {
        return (
            <AppLayout>
                <div className="flex min-h-screen items-center justify-center">
                    <div className="text-center">
                        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Cargando...</h2>
                        <p className="text-gray-600 dark:text-gray-400">Por favor espere mientras se cargan los datos.</p>
                    </div>
                </div>
            </AppLayout>
        );
    }

    const handleFiltroChange = (field: keyof FiltrosCuentasPorCobrar, value: string | boolean) => {
        const nuevosFiltros: FiltrosCuentasPorCobrar = { ...filtros, [field]: value };
        // Buscar o filtrar por vencimiento es sobre todas las cuentas, no solo las creadas hoy
        if (value && ['q', 'fecha_vencimiento_desde', 'fecha_vencimiento_hasta'].includes(field)) nuevosFiltros.creadas = 'todas';
        setFiltros(nuevosFiltros);

        // Aplicar filtros inmediatamente
        router.get('/ventas/cuentas-por-cobrar', nuevosFiltros as Record<string, string | boolean | undefined>, {
            preserveState: true,
            preserveScroll: true,
        });
    };

    const handleBusqueda = () => {
        handleFiltroChange('q', searchInput);
    };

    const handleBusquedaEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            handleBusqueda();
        }
    };

    const limpiarFiltros = () => {
        const filtrosVacios: FiltrosCuentasPorCobrar = { creadas: 'todas' };
        setFiltros(filtrosVacios);
        router.get('/ventas/cuentas-por-cobrar', { creadas: 'todas' });
    };

    // Tras un pago o anulación: vuelve a consultar sin perder los filtros ni la página
    const recargarLista = () => {
        router.get('/ventas/cuentas-por-cobrar', {
            ...filtros,
            page: cuentasPorCobrar.cuentas_por_cobrar.current_page,
        } as Record<string, string | number | boolean | undefined>);
    };

    // Filtros rápidos: fusionan cambios en los filtros actuales y vuelven a consultar
    const aplicarFiltrosRapidos = (cambios: Partial<FiltrosCuentasPorCobrar>, quitar: (keyof FiltrosCuentasPorCobrar)[] = []) => {
        const nuevosFiltros: FiltrosCuentasPorCobrar = { ...filtros, ...cambios };
        quitar.forEach((clave) => delete nuevosFiltros[clave]);
        setFiltros(nuevosFiltros);
        router.get('/ventas/cuentas-por-cobrar', nuevosFiltros as Record<string, string | boolean | undefined>, {
            preserveState: true,
            preserveScroll: true,
        });
    };

    const fechaISO = (fecha: Date) => {
        const y = fecha.getFullYear();
        const m = String(fecha.getMonth() + 1).padStart(2, '0');
        const d = String(fecha.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    };

    const hoyISO = fechaISO(new Date());
    const en7DiasISO = fechaISO(new Date(Date.now() + 7 * 86400000));
    const chipsRapidos = [
        {
            id: 'hoy',
            etiqueta: 'Creadas hoy',
            activo: filtros.creadas === 'hoy',
            accion: () =>
                filtros.creadas === 'hoy'
                    ? aplicarFiltrosRapidos({ creadas: 'todas' })
                    : aplicarFiltrosRapidos({ creadas: 'hoy' }, ['solo_vencidas', 'fecha_vencimiento_desde', 'fecha_vencimiento_hasta']),
        },
        {
            id: 'todas',
            etiqueta: 'Todas',
            activo:
                filtros.creadas !== 'hoy' &&
                !filtros.solo_vencidas &&
                !filtros.estado &&
                !filtros.fecha_vencimiento_desde &&
                !filtros.fecha_vencimiento_hasta,
            accion: () =>
                aplicarFiltrosRapidos({ creadas: 'todas' }, ['solo_vencidas', 'estado', 'fecha_vencimiento_desde', 'fecha_vencimiento_hasta']),
        },
        {
            id: 'vencidas',
            etiqueta: 'Vencidas',
            activo: Boolean(filtros.solo_vencidas),
            accion: () =>
                aplicarFiltrosRapidos({ solo_vencidas: !filtros.solo_vencidas, creadas: 'todas' }, filtros.solo_vencidas ? ['solo_vencidas'] : []),
        },
        {
            id: 'semana',
            etiqueta: 'Vencen en 7 días',
            activo: filtros.fecha_vencimiento_desde === hoyISO && filtros.fecha_vencimiento_hasta === en7DiasISO,
            accion: () =>
                filtros.fecha_vencimiento_desde === hoyISO && filtros.fecha_vencimiento_hasta === en7DiasISO
                    ? aplicarFiltrosRapidos({}, ['fecha_vencimiento_desde', 'fecha_vencimiento_hasta'])
                    : aplicarFiltrosRapidos({ fecha_vencimiento_desde: hoyISO, fecha_vencimiento_hasta: en7DiasISO, creadas: 'todas' }),
        },
        {
            id: 'pendientes',
            etiqueta: 'Pendientes',
            activo: String(filtros.estado || '').toUpperCase() === 'PENDIENTE',
            accion: () =>
                String(filtros.estado || '').toUpperCase() === 'PENDIENTE'
                    ? aplicarFiltrosRapidos({}, ['estado'])
                    : aplicarFiltrosRapidos({ estado: 'PENDIENTE' }),
        },
        {
            id: 'parciales',
            etiqueta: 'Parciales',
            activo: String(filtros.estado || '').toUpperCase() === 'PARCIAL',
            accion: () =>
                String(filtros.estado || '').toUpperCase() === 'PARCIAL'
                    ? aplicarFiltrosRapidos({}, ['estado'])
                    : aplicarFiltrosRapidos({ estado: 'PARCIAL' }),
        },
    ];

    // Teléfono de contacto de la cuenta (cliente directo o cliente de la venta)
    const telefonoDeCuenta = (cuenta: CuentaPorCobrar) => (cuenta.cliente?.telefono || cuenta.venta?.cliente?.telefono || '').trim();

    // Número para WhatsApp: solo dígitos, con código de Bolivia (591) si son 8 dígitos locales
    const numeroWhatsApp = (telefono: string) => {
        const digitos = telefono.replace(/\D/g, '');
        return digitos.length === 8 ? `591${digitos}` : digitos;
    };

    // Ordenar desde el encabezado: primer clic descendente, segundo clic ascendente
    const ordenarPor = (campo: string) => {
        const esActual = (filtros.sort || 'id') === campo;
        const order: 'asc' | 'desc' = esActual && (filtros.order || 'desc') === 'desc' ? 'asc' : 'desc';
        const nuevosFiltros = { ...filtros, sort: campo, order };
        setFiltros(nuevosFiltros);
        router.get('/ventas/cuentas-por-cobrar', nuevosFiltros as Record<string, string | boolean | undefined>, {
            preserveState: true,
            preserveScroll: true,
        });
    };

    // Encabezado ordenable: muestra la flecha solo en la columna activa
    const thOrdenable = (campo: string, etiqueta: string, alineacion: 'left' | 'center' | 'right' = 'left') => {
        const activo = (filtros.sort || 'id') === campo;
        const Icono = activo && filtros.order === 'asc' ? ChevronUp : ChevronDown;
        return (
            <th
                className={`px-3 py-2 text-[11px] font-semibold tracking-wider text-blue-900/70 uppercase dark:text-slate-400 ${alineacion === 'center' ? 'text-center' : alineacion === 'right' ? 'text-right' : 'text-left'}`}
            >
                <button
                    type="button"
                    onClick={() => ordenarPor(campo)}
                    className={`inline-flex items-center gap-1 uppercase hover:text-blue-700 dark:hover:text-blue-300 ${activo ? 'text-blue-700 dark:text-blue-300' : ''}`}
                    title={`Ordenar por ${etiqueta}`}
                >
                    {etiqueta}
                    <Icono className={`h-3 w-3 ${activo ? 'opacity-100' : 'opacity-30'}`} />
                </button>
            </th>
        );
    };

    // ✅ NUEVO: Abre el reporte PDF con los filtros ya aplicados en la lista
    const generarReporte = () => {
        // Incluye el texto de búsqueda escrito aunque todavía no se haya pulsado "Buscar"
        const filtrosActivos = { ...filtros, q: searchInput.trim() };
        const params = new URLSearchParams();
        Object.entries(filtrosActivos).forEach(([clave, valor]) => {
            if (valor !== undefined && valor !== null && valor !== '' && valor !== false) {
                params.append(clave, String(valor));
            }
        });
        window.open(`/ventas/cuentas-por-cobrar/reporte?${params.toString()}`, '_blank');
    };

    // Descarga Excel (.xlsx) con los mismos filtros y orden de la tabla
    const exportarExcel = () => {
        const filtrosActivos = { ...filtros, q: searchInput.trim() };
        const params = new URLSearchParams();
        Object.entries(filtrosActivos).forEach(([clave, valor]) => {
            if (valor !== undefined && valor !== null && valor !== '' && valor !== false) {
                params.append(clave, String(valor));
            }
        });
        window.location.href = `/ventas/cuentas-por-cobrar/exportar-excel?${params.toString()}`;
    };

    const handleAbrirModalPago = (cuenta: CuentaPorCobrar) => {
        setCuentaSeleccionadaPago(cuenta);
        setMostrarModalPago(true);
    };

    const handlePagoRegistrado = () => {
        // Recargar la página para actualizar los datos
        recargarLista();
    };

    const handleAnularPago = async () => {
        if (!pagoAAnular) return;

        try {
            setAnulandoPago(true);
            const response = await fetch(`/ventas/cuentas-por-cobrar/${pagoAAnular.cuenta_id}/anular-pago/${pagoAAnular.id}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({
                    motivo: motivoAnulacion,
                }),
            });

            const data = await response.json();

            if (data.success) {
                toast.success(`✅ Pago de ${formatCurrency(pagoAAnular.monto)} anulado exitosamente`);
                setPagoAAnular(null);
                setMotivoAnulacion('');
                recargarLista();
            } else {
                toast.error(data.message || 'Error al anular el pago');
            }
        } catch (error) {
            console.error('Error anulando pago:', error);
            toast.error('Error al anular el pago');
        } finally {
            setAnulandoPago(false);
        }
    };

    // ✅ NUEVO: Anular cuenta por cobrar completa
    const handleAnularCuenta = async () => {
        if (!cuentaAAnular) return;

        try {
            setAnulandoCuenta(true);
            const response = await fetch(`/ventas/cuentas-por-cobrar/${cuentaAAnular.id}/anular`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({
                    motivo: motivoCuentaAnulacion,
                }),
            });

            const data = await response.json();

            if (data.success) {
                toast.success(
                    `✅ Cuenta por cobrar #${cuentaAAnular.id} anulada exitosamente (Monto: ${formatCurrency(cuentaAAnular.saldo_pendiente)})`,
                );
                setCuentaAAnular(null);
                setMotivoCuentaAnulacion('');
                recargarLista();
            } else {
                toast.error(data.message || 'Error al anular la cuenta');
            }
        } catch (error) {
            console.error('Error anulando cuenta:', error);
            toast.error('Error al anular la cuenta');
        } finally {
            setAnulandoCuenta(false);
        }
    };

    // ✅ NUEVO: Guardar nueva fecha de vencimiento
    const handleGuardarFechaVencimiento = async () => {
        if (!cuentaEditarFecha || !nuevaFechaVencimiento) return;

        try {
            setEditandoFecha(true);
            const response = await fetch(`/ventas/cuentas-por-cobrar/${cuentaEditarFecha.id}/actualizar-fecha-vencimiento`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({
                    fecha_vencimiento: nuevaFechaVencimiento,
                }),
            });

            const data = await response.json();

            if (data.success) {
                toast.success(`✅ Fecha de vencimiento actualizada a ${new Date(nuevaFechaVencimiento).toLocaleDateString('es-BO')}`);
                setModalEditarFechaOpen(false);
                setCuentaEditarFecha(null);
                setNuevaFechaVencimiento('');
                recargarLista();
            } else {
                toast.error(data.message || 'Error al actualizar la fecha');
            }
        } catch (error) {
            console.error('Error actualizando fecha:', error);
            toast.error('Error al actualizar la fecha de vencimiento');
        } finally {
            setEditandoFecha(false);
        }
    };

    // ── Estilos ───────────────────────────────────────
    const NUM = 'font-mono tracking-tight tabular-nums';
    const THEAD = 'border-b border-blue-100 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]';
    const TH = 'px-3 py-2 text-[11px] font-semibold tracking-wider text-blue-900/70 uppercase dark:text-slate-400';
    const INPUT =
        'h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400';

    const ESTADO_PILL: Record<string, { clase: string; Icono: typeof Clock; label: string }> = {
        PENDIENTE: {
            clase: 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/30',
            Icono: Clock,
            label: 'Pendiente',
        },
        PARCIAL: {
            clase: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
            Icono: Clock,
            label: 'Parcial',
        },
        PAGADO: {
            clase: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
            Icono: CheckCircle2,
            label: 'Pagado',
        },
        ANULADO: {
            clase: 'bg-slate-100 text-slate-500 ring-slate-400/30 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-600/40',
            Icono: XCircle,
            label: 'Anulado',
        },
    };

    const EstadoBadgeComponent = ({ estado }: { estado: string }) => {
        const info = ESTADO_PILL[(estado || '').toUpperCase().trim()] ?? ESTADO_PILL.PENDIENTE;
        return (
            <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${info.clase}`}
            >
                <info.Icono className="h-3 w-3" />
                {info.label}
            </span>
        );
    };

    const PAGO_PILL: Record<string, string> = {
        CONFIRMADO: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300',
        REGISTRADO: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300',
        PENDIENTE: 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300',
        PROCESANDO: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300',
        ANULADO: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300',
        RECHAZADO: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300',
    };

    const EstadoPagoBadgeComponent = ({ estado }: { estado?: string }) => {
        if (!estado) return null;
        const clase = PAGO_PILL[estado.toUpperCase()] ?? 'bg-slate-100 text-slate-600 ring-slate-400/30';
        return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${clase}`}>{estado}</span>;
    };

    // Color del tipo de pago: efectivo verde, QR/transferencia azul, cheque índigo, otros violeta
    const puntoPago = (nombre?: string) => {
        const n = (nombre || '').toUpperCase();
        if (n.includes('EFECTIVO')) return 'bg-emerald-500';
        if (n.includes('QR') || n.includes('TRANSF')) return 'bg-blue-500';
        if (n.includes('CHEQUE')) return 'bg-indigo-500';
        return 'bg-violet-500';
    };

    // Días hasta el vencimiento (negativo = vencida), contados en fecha local
    const diasHasta = (fecha: string) => {
        const [y, m, d] = fecha.slice(0, 10).split('-').map(Number);
        const hoy = new Date();
        return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) / 86400000);
    };

    // Semáforo por cuenta: franja de la fila + texto de vencimiento
    const urgencia = (cuenta: CuentaPorCobrar) => {
        const estado = (cuenta.estado || '').toUpperCase();
        if (estado === 'PAGADO') return { franja: '#10b981', texto: 'Cobrada', tono: 'text-emerald-600 dark:text-emerald-400' };
        if (estado === 'ANULADO') return { franja: '#94a3b8', texto: 'Anulada', tono: 'text-slate-400' };
        const dias = diasHasta(cuenta.fecha_vencimiento);
        if (dias < -30) return { franja: '#e11d48', texto: `Vencida hace ${-dias} d`, tono: 'font-semibold text-rose-700 dark:text-rose-400' };
        if (dias < -15) return { franja: '#f97316', texto: `Vencida hace ${-dias} d`, tono: 'font-semibold text-orange-600 dark:text-orange-400' };
        if (dias < 0)
            return {
                franja: '#f59e0b',
                texto: `Vencida hace ${-dias} ${dias === -1 ? 'día' : 'd'}`,
                tono: 'font-medium text-amber-700 dark:text-amber-400',
            };
        if (dias === 0) return { franja: '#f59e0b', texto: 'Vence hoy', tono: 'font-semibold text-amber-600 dark:text-amber-400' };
        if (dias <= 7) return { franja: '#0ea5e9', texto: dias === 1 ? 'Vence mañana' : `En ${dias} días`, tono: 'text-sky-600 dark:text-sky-400' };
        return { franja: '#3b82f6', texto: `En ${dias} días`, tono: 'text-slate-500 dark:text-slate-400' };
    };

    const TONO_CHIP: Record<string, string> = {
        hoy: 'border-emerald-600 bg-emerald-600 text-white',
        todas: 'border-blue-600 bg-blue-600 text-white',
        vencidas: 'border-rose-600 bg-rose-600 text-white',
        semana: 'border-sky-600 bg-sky-600 text-white',
        pendientes: 'border-blue-600 bg-blue-600 text-white',
        parciales: 'border-amber-400 bg-amber-400 text-amber-950',
    };
    const PUNTO_CHIP: Record<string, string> = {
        hoy: 'bg-emerald-500',
        todas: 'bg-slate-400',
        vencidas: 'bg-rose-500',
        semana: 'bg-sky-500',
        pendientes: 'bg-blue-500',
        parciales: 'bg-amber-500',
    };

    const est = cuentasPorCobrar.estadisticas;
    const resumen = cuentasPorCobrar.resumen_filtrado;
    const pag = cuentasPorCobrar.cuentas_por_cobrar;
    const irAPagina = (page: number) =>
        router.get('/ventas/cuentas-por-cobrar', { ...filtros, page } as Record<string, string | number | boolean | undefined>, {
            preserveScroll: true,
        });
    const paginas = Array.from({ length: Math.min(5, pag.last_page) }, (_, i) => {
        if (pag.last_page <= 5 || pag.current_page <= 3) return i + 1;
        if (pag.current_page >= pag.last_page - 2) return pag.last_page - 4 + i;
        return pag.current_page - 2 + i;
    });
    const hayFiltros = Boolean(
        filtros.creadas === 'hoy' ||
            searchInput ||
            filtros.q ||
            filtros.estado ||
            filtros.solo_vencidas ||
            filtros.fecha_vencimiento_desde ||
            filtros.fecha_vencimiento_hasta,
    );

    const KPIS = [
        {
            label: 'Total pendiente',
            valor: formatCurrency(est.monto_total_pendiente),
            nota: 'por cobrar',
            Icono: Wallet,
            acento: '#f59e0b',
            texto: 'text-amber-700 dark:text-amber-300',
            chip: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
        },
        {
            label: 'Vencido',
            valor: formatCurrency(est.monto_total_vencido),
            nota: `${est.cuentas_vencidas} cuentas`,
            Icono: AlertTriangle,
            acento: '#e11d48',
            texto: 'text-rose-700 dark:text-rose-300',
            chip: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
        },
        {
            label: 'Cuentas vencidas',
            valor: String(est.cuentas_vencidas),
            nota: 'requieren gestión',
            Icono: AlertCircle,
            acento: '#f97316',
            texto: 'text-orange-700 dark:text-orange-300',
            chip: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300',
        },
        {
            label: 'Promedio de pago',
            valor: `${Math.round(Number(est.promedio_dias_pago) || 0)} d`,
            nota: 'días hasta cobrar',
            Icono: Calendar,
            acento: '#6366f1',
            texto: 'text-indigo-700 dark:text-indigo-300',
            chip: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
        },
    ];

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Ventas', href: '/ventas' },
                { title: 'Cuentas por Cobrar', href: '/ventas/cuentas-por-cobrar' },
            ]}
        >
            <Head title="Cuentas por Cobrar" />

            <div className="space-y-3 p-3">
                {/* Header compacto */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm">
                            <Receipt className="h-4 w-4" />
                        </span>
                        <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Cuentas por cobrar</h1>
                        <span className="hidden text-sm text-slate-500 md:inline dark:text-slate-400">· créditos de clientes</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={exportarExcel}
                            className="h-8 gap-1.5 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
                        >
                            <FileSpreadsheet className="h-4 w-4" />
                            <span className="hidden sm:inline">Excel</span>
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={generarReporte}
                            className="h-8 gap-1.5 text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/10"
                        >
                            <Printer className="h-4 w-4" />
                            <span className="hidden sm:inline">Reporte</span>
                        </Button>
                        <Button
                            size="sm"
                            onClick={() => router.visit('/admin/creditos/crear')}
                            className="h-8 gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
                        >
                            <Plus className="h-4 w-4" />
                            Crédito manual
                        </Button>
                    </div>
                </div>

                {/* KPIs: tira bento */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
                    {KPIS.map((k) => (
                        <div
                            key={k.label}
                            className="flex items-center gap-3 bg-white px-3 py-2.5 dark:bg-slate-900"
                            style={{ boxShadow: `inset 0 2px 0 0 ${k.acento}` }}
                        >
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${k.chip}`}>
                                <k.Icono className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                                <p className="text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">{k.label}</p>
                                <p className={`truncate text-lg leading-tight font-semibold ${NUM} ${k.texto}`}>{k.valor}</p>
                                <p className="text-[11px] text-slate-400">{k.nota}</p>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Filtros */}
                <div className="rounded-lg border border-t-2 border-slate-200 border-t-blue-500 bg-white p-3 dark:border-slate-800 dark:border-t-blue-500 dark:bg-slate-900">
                    <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                        {chipsRapidos.map((chip) => (
                            <button
                                key={chip.id}
                                type="button"
                                onClick={chip.accion}
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                                    chip.activo
                                        ? TONO_CHIP[chip.id]
                                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                                }`}
                            >
                                <span className={`h-1.5 w-1.5 rounded-full ${chip.activo ? 'bg-current' : PUNTO_CHIP[chip.id]}`} />
                                {chip.etiqueta}
                            </button>
                        ))}
                    </div>
                    <div className="grid grid-cols-2 items-end gap-2 md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
                        <div className="relative col-span-2 md:col-span-1">
                            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Buscar</label>
                            <Search className="pointer-events-none absolute bottom-2.5 left-2.5 h-4 w-4 text-slate-400" />
                            <input
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                onKeyDown={handleBusquedaEnter}
                                placeholder="Cliente, N° cuenta, N° venta, referencia…"
                                className={`${INPUT} pl-8`}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Estado</label>
                            <Select
                                value={filtros.estado || 'all'}
                                onValueChange={(value) => handleFiltroChange('estado', value === 'all' ? '' : value)}
                            >
                                <SelectTrigger className="h-9 text-sm focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950">
                                    <SelectValue placeholder="Estado" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Todos</SelectItem>
                                    {estadosDisponibles.map((estado) => (
                                        <SelectItem key={estado.valor} value={estado.valor}>
                                            {estado.etiqueta}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div>
                            <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-violet-500" /> Vence desde
                            </label>
                            <input
                                type="date"
                                value={filtros.fecha_vencimiento_desde || ''}
                                onChange={(e) => handleFiltroChange('fecha_vencimiento_desde', e.target.value)}
                                className={INPUT}
                            />
                        </div>
                        <div>
                            <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-violet-500" /> Vence hasta
                            </label>
                            <input
                                type="date"
                                value={filtros.fecha_vencimiento_hasta || ''}
                                onChange={(e) => handleFiltroChange('fecha_vencimiento_hasta', e.target.value)}
                                className={INPUT}
                            />
                        </div>
                        <div className="col-span-2 flex justify-end gap-2 md:col-span-1">
                            <Button
                                onClick={handleBusqueda}
                                title="Buscar"
                                aria-label="Buscar"
                                className="h-9 w-9 shrink-0 bg-blue-600 p-0 text-white hover:bg-blue-700"
                            >
                                <Search className="h-4 w-4" />
                            </Button>
                            <Button
                                variant="outline"
                                onClick={limpiarFiltros}
                                disabled={!hayFiltros}
                                title="Limpiar filtros"
                                aria-label="Limpiar filtros"
                                className="h-9 w-9 shrink-0 border-rose-300 p-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:border-rose-500/40 dark:text-rose-300 dark:hover:bg-rose-500/10"
                            >
                                <Eraser className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                </div>

                {/* Resumen de lo filtrado + antigüedad del saldo */}
                {resumen && (
                    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-3 py-2 text-xs">
                            <span className="text-slate-500 dark:text-slate-400">
                                Resultado <strong className={`text-slate-900 dark:text-white ${NUM}`}>{resumen.cuentas}</strong> cuentas
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                                Original{' '}
                                <strong className={`text-blue-700 dark:text-blue-300 ${NUM}`}>{formatCurrency(resumen.monto_original)}</strong>
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                                Saldo{' '}
                                <strong className={`text-amber-700 dark:text-amber-300 ${NUM}`}>{formatCurrency(resumen.saldo_pendiente)}</strong>
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                                Vencido <strong className={`text-rose-700 dark:text-rose-300 ${NUM}`}>{formatCurrency(resumen.vencido)}</strong>
                                <span className="ml-1 rounded-full bg-rose-50 px-1.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-600/20 ring-inset dark:bg-rose-500/10 dark:text-rose-300">
                                    {resumen.cuentas_vencidas}
                                </span>
                            </span>
                        </div>
                        {resumen.antiguedad &&
                            (() => {
                                const tramos = [
                                    { clave: 'vigente', etiqueta: 'Por vencer', color: 'bg-emerald-500' },
                                    { clave: 'd1_30', etiqueta: '1–30 d', color: 'bg-amber-400' },
                                    { clave: 'd31_60', etiqueta: '31–60 d', color: 'bg-orange-500' },
                                    { clave: 'd61_90', etiqueta: '61–90 d', color: 'bg-rose-500' },
                                    { clave: 'd90_mas', etiqueta: '+90 d', color: 'bg-rose-800' },
                                ] as const;
                                const antig = resumen.antiguedad!;
                                const total = tramos.reduce((acc, t) => acc + Number(antig[t.clave] || 0), 0);
                                return (
                                    <div className="border-t border-slate-100 px-3 py-2 dark:border-slate-800">
                                        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                            {tramos.map((t) => {
                                                const monto = Number(antig[t.clave] || 0);
                                                return monto > 0 ? (
                                                    <div
                                                        key={t.clave}
                                                        className={t.color}
                                                        style={{ width: `${total > 0 ? (monto / total) * 100 : 0}%` }}
                                                        title={`${t.etiqueta}: ${formatCurrency(monto)}`}
                                                    />
                                                ) : null;
                                            })}
                                        </div>
                                        <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] sm:grid-cols-5">
                                            {tramos.map((t) => {
                                                const monto = Number(antig[t.clave] || 0);
                                                return (
                                                    <div key={t.clave} className={`flex items-center gap-1.5 ${monto ? '' : 'opacity-50'}`}>
                                                        <span className={`h-2 w-2 shrink-0 rounded-full ${t.color}`} />
                                                        <span className="text-slate-500 dark:text-slate-400">{t.etiqueta}</span>
                                                        <span className={`ml-auto font-medium text-slate-800 dark:text-slate-100 ${NUM}`}>
                                                            {formatCurrency(monto)}
                                                        </span>
                                                        {total > 0 && monto > 0 && (
                                                            <span className="text-slate-400">{Math.round((monto / total) * 100)}%</span>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })()}
                    </div>
                )}

                {/* Tabla */}
                <div className="overflow-hidden rounded-lg border border-t-2 border-slate-200 border-t-amber-500 bg-white dark:border-slate-800 dark:border-t-amber-500 dark:bg-slate-900">
                    <div className="overflow-x-auto">
                        <table className="min-w-full text-sm">
                            <thead className={`sticky top-0 z-10 ${THEAD}`}>
                                <tr>
                                    {thOrdenable('id', 'Folio')}
                                    {thOrdenable('venta_id', 'Venta')}
                                    {thOrdenable('cliente', 'Cliente')}
                                    {thOrdenable('monto_original', 'Original', 'right')}
                                    {thOrdenable('saldo_pendiente', 'Saldo', 'right')}
                                    {thOrdenable('estado', 'Estado')}
                                    {thOrdenable('fecha_vencimiento', 'Vencimiento')}
                                    {thOrdenable('created_at', 'Creada')}
                                    <th
                                        className={`${TH} sticky right-0 z-20 bg-blue-50 text-right shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.25)] dark:bg-[#0e1620]`}
                                    >
                                        Acciones
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {pag.data.map((cuenta, idx) => {
                                    const estado = (cuenta.estado || '').toUpperCase();
                                    const activa = estado !== 'PAGADO' && estado !== 'ANULADO';
                                    const u = urgencia(cuenta);
                                    const original = Number(cuenta.monto_original) || 0;
                                    const saldo = Number(cuenta.saldo_pendiente) || 0;
                                    const pct = original > 0 ? Math.min(100, Math.max(0, ((original - saldo) / original) * 100)) : 0;
                                    const vencida = activa && diasHasta(cuenta.fecha_vencimiento) < 0;
                                    const telefono = telefonoDeCuenta(cuenta);
                                    const abierta = expandedRows.has(cuenta.id);
                                    const nPagos = cuenta.pagos?.length ?? 0;
                                    return (
                                        <React.Fragment key={cuenta.id}>
                                            <tr
                                                className={`group transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${estado === 'ANULADO' ? 'opacity-60' : ''} ${vencida ? 'bg-rose-50/30 dark:bg-rose-500/[0.04]' : ''}`}
                                                style={{ boxShadow: `inset 3px 0 0 0 ${u.franja}` }}
                                            >
                                                <td className="px-3 py-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => router.visit(`/ventas/cuentas-por-cobrar/${cuenta.id}/show`)}
                                                        className={`font-medium text-slate-700 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400 ${NUM}`}
                                                        title="Abrir detalle"
                                                    >
                                                        #{cuenta.id}
                                                    </button>
                                                </td>
                                                <td className="px-3 py-2">
                                                    {cuenta.venta ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => router.visit(`/ventas/${cuenta.venta?.id}`)}
                                                            className={`font-medium whitespace-nowrap text-blue-600 hover:underline dark:text-blue-400 ${NUM}`}
                                                            title="Ver venta"
                                                        >
                                                            {cuenta.venta.numero || `#${cuenta.venta.id}`}
                                                        </button>
                                                    ) : (
                                                        <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-700 ring-1 ring-violet-600/20 ring-inset dark:bg-violet-500/10 dark:text-violet-300">
                                                            Manual
                                                        </span>
                                                    )}
                                                    {cuenta.referencia_documento && (
                                                        <p
                                                            className="max-w-[140px] truncate text-[11px] text-slate-400"
                                                            title={cuenta.referencia_documento}
                                                        >
                                                            {cuenta.referencia_documento}
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2">
                                                    <p className="max-w-[220px] truncate font-medium text-slate-900 dark:text-white">
                                                        {cuenta.cliente?.nombre || cuenta.venta?.cliente?.nombre || 'Sin cliente'}
                                                    </p>
                                                    {telefono && (
                                                        <a
                                                            href={`tel:${telefono}`}
                                                            className={`text-[11px] text-slate-400 hover:text-blue-600 ${NUM}`}
                                                        >
                                                            {telefono}
                                                        </a>
                                                    )}
                                                </td>
                                                <td className={`px-3 py-2 text-right whitespace-nowrap text-blue-700 dark:text-blue-300 ${NUM}`}>
                                                    {formatCurrency(original)}
                                                </td>
                                                <td className="px-3 py-2 text-right whitespace-nowrap">
                                                    <p
                                                        className={`font-semibold ${NUM} ${
                                                            estado === 'PAGADO'
                                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                                : estado === 'ANULADO'
                                                                  ? 'text-slate-400 line-through'
                                                                  : vencida
                                                                    ? 'text-rose-700 dark:text-rose-300'
                                                                    : 'text-amber-700 dark:text-amber-300'
                                                        }`}
                                                    >
                                                        {formatCurrency(saldo)}
                                                    </p>
                                                    {activa && pct > 0 && (
                                                        <div
                                                            className="mt-1 ml-auto h-1 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                                                            title={`Cobrado ${Math.round(pct)}%`}
                                                        >
                                                            <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2">
                                                    <EstadoBadgeComponent estado={cuenta.estado} />
                                                </td>
                                                <td className="px-3 py-2 whitespace-nowrap">
                                                    <p className={`text-slate-700 dark:text-slate-300 ${NUM}`}>
                                                        {formatDate(cuenta.fecha_vencimiento)}
                                                    </p>
                                                    <p className={`text-[11px] ${u.tono}`}>{u.texto}</p>
                                                </td>
                                                <td className={`px-3 py-2 text-xs whitespace-nowrap text-slate-500 dark:text-slate-400 ${NUM}`}>
                                                    {cuenta.created_at ? formatDate(cuenta.created_at) : '—'}
                                                </td>
                                                <td
                                                    className={`sticky right-0 px-3 py-2 ${menuAbiertoId === cuenta.id ? 'z-30' : 'z-10'} shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.25)] group-hover:bg-slate-50 dark:group-hover:bg-[#172030] ${
                                                        vencida ? 'bg-[#fffafb] dark:bg-[#15161d]' : 'bg-white dark:bg-slate-900'
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                                                        {activa && can('ventas.pagos.registrar') && (
                                                            <Button
                                                                size="sm"
                                                                onClick={() => handleAbrirModalPago(cuenta)}
                                                                title="Registrar abono"
                                                                className="h-7 gap-1 bg-emerald-600 px-2 text-xs text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400"
                                                            >
                                                                <Banknote className="h-3.5 w-3.5" />
                                                                <span className="hidden xl:inline">Abonar</span>
                                                            </Button>
                                                        )}
                                                        {nPagos > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleRowExpanded(cuenta.id)}
                                                                title={abierta ? 'Ocultar cobros' : 'Ver cobros'}
                                                                className={`inline-flex h-7 items-center gap-0.5 rounded-md border px-1.5 text-xs font-medium ${
                                                                    abierta
                                                                        ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-300'
                                                                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                                                                }`}
                                                            >
                                                                <span className={NUM}>{nPagos}</span>
                                                                {abierta ? (
                                                                    <ChevronUp className="h-3.5 w-3.5" />
                                                                ) : (
                                                                    <ChevronDown className="h-3.5 w-3.5" />
                                                                )}
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setCuentaAImprimir(cuenta);
                                                                setModalImpresionOpen(true);
                                                            }}
                                                            title="Imprimir"
                                                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-blue-600 hover:bg-blue-50 dark:border-slate-700 dark:text-blue-400 dark:hover:bg-blue-500/10"
                                                        >
                                                            <Printer className="h-3.5 w-3.5" />
                                                        </button>
                                                        <div className="relative" ref={menuAbiertoId === cuenta.id ? menuRef : null}>
                                                            <button
                                                                type="button"
                                                                onClick={() => setMenuAbiertoId(menuAbiertoId === cuenta.id ? null : cuenta.id)}
                                                                title="Más opciones"
                                                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                                            >
                                                                <MoreVertical className="h-3.5 w-3.5" />
                                                            </button>
                                                            {menuAbiertoId === cuenta.id && (
                                                                <div
                                                                    className={`absolute right-0 z-50 w-56 ${idx >= pag.data.length - 3 && pag.data.length > 4 ? 'bottom-full mb-1' : 'top-full mt-1'} overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-xl dark:border-slate-700 dark:bg-slate-900`}
                                                                >
                                                                    <button
                                                                        onClick={() => {
                                                                            setMenuAbiertoId(null);
                                                                            router.visit(`/ventas/cuentas-por-cobrar/${cuenta.id}/show`);
                                                                        }}
                                                                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-blue-500/10"
                                                                    >
                                                                        <Eye className="h-4 w-4 text-blue-500" /> Abrir detalle
                                                                    </button>
                                                                    {telefono && (
                                                                        <>
                                                                            <a
                                                                                href={`tel:${telefono}`}
                                                                                onClick={() => setMenuAbiertoId(null)}
                                                                                className="flex w-full items-center gap-2 px-3 py-2 text-left text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                                                                            >
                                                                                <Phone className="h-4 w-4 text-sky-500" /> Llamar{' '}
                                                                                <span className={`ml-auto text-xs text-slate-400 ${NUM}`}>
                                                                                    {telefono}
                                                                                </span>
                                                                            </a>
                                                                            <a
                                                                                href={`https://wa.me/${numeroWhatsApp(telefono)}`}
                                                                                target="_blank"
                                                                                rel="noopener noreferrer"
                                                                                onClick={() => setMenuAbiertoId(null)}
                                                                                className="flex w-full items-center gap-2 px-3 py-2 text-left text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
                                                                            >
                                                                                <MessageCircle className="h-4 w-4" /> WhatsApp
                                                                            </a>
                                                                        </>
                                                                    )}
                                                                    {activa && (
                                                                        <button
                                                                            onClick={() => {
                                                                                setCuentaEditarFecha(cuenta);
                                                                                setNuevaFechaVencimiento(cuenta.fecha_vencimiento.slice(0, 10));
                                                                                setModalEditarFechaOpen(true);
                                                                                setMenuAbiertoId(null);
                                                                            }}
                                                                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-500/10"
                                                                        >
                                                                            <Calendar className="h-4 w-4" /> Cambiar vencimiento
                                                                        </button>
                                                                    )}
                                                                    {estado !== 'ANULADO' && (
                                                                        <button
                                                                            onClick={() => {
                                                                                setCuentaAAnular(cuenta);
                                                                                setMenuAbiertoId(null);
                                                                            }}
                                                                            className="mt-1 flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2 text-left text-rose-600 hover:bg-rose-50 dark:border-slate-800 dark:text-rose-400 dark:hover:bg-rose-500/10"
                                                                        >
                                                                            <XCircle className="h-4 w-4" /> Anular cuenta
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                            {abierta && nPagos > 0 && (
                                                <tr className="bg-slate-50/70 dark:bg-slate-950/40">
                                                    <td colSpan={9} className="px-3 py-2 pl-8">
                                                        <div className="overflow-hidden rounded-md border border-t-2 border-slate-200 border-t-emerald-500 bg-white dark:border-slate-800 dark:border-t-emerald-500 dark:bg-slate-900">
                                                            <table className="min-w-full text-xs">
                                                                <thead className={THEAD}>
                                                                    <tr>
                                                                        <th className={`${TH} py-1.5 text-left`}>Cobro</th>
                                                                        <th className={`${TH} py-1.5 text-left`}>Fecha</th>
                                                                        <th className={`${TH} py-1.5 text-left`}>Tipo</th>
                                                                        <th className={`${TH} py-1.5 text-right`}>Monto</th>
                                                                        <th className={`${TH} py-1.5 text-left`}>Estado</th>
                                                                        <th className={`${TH} py-1.5 text-left`}>Observaciones</th>
                                                                        <th className={`${TH} py-1.5`} />
                                                                    </tr>
                                                                </thead>
                                                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                                    {cuenta.pagos!.map((pago) => {
                                                                        const anulado = (pago.estado || '').toUpperCase() === 'ANULADO';
                                                                        return (
                                                                            <tr key={pago.id} className={anulado ? 'opacity-50' : ''}>
                                                                                <td className={`px-3 py-1.5 text-slate-500 ${NUM}`}>#{pago.id}</td>
                                                                                <td
                                                                                    className={`px-3 py-1.5 text-slate-600 dark:text-slate-300 ${NUM}`}
                                                                                >
                                                                                    {formatDate(pago.fecha_pago)}
                                                                                </td>
                                                                                <td className="px-3 py-1.5">
                                                                                    <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                                                                                        <span
                                                                                            className={`h-2 w-2 rounded-full ${puntoPago(pago.tipo_pago?.nombre)}`}
                                                                                        />
                                                                                        {pago.tipo_pago?.nombre || 'Sin tipo'}
                                                                                    </span>
                                                                                </td>
                                                                                <td
                                                                                    className={`px-3 py-1.5 text-right font-semibold ${NUM} ${anulado ? 'text-slate-400 line-through' : 'text-emerald-700 dark:text-emerald-400'}`}
                                                                                >
                                                                                    {formatCurrency(Number(pago.monto))}
                                                                                </td>
                                                                                <td className="px-3 py-1.5">
                                                                                    <EstadoPagoBadgeComponent estado={pago.estado} />
                                                                                </td>
                                                                                <td
                                                                                    className="max-w-[260px] truncate px-3 py-1.5 text-slate-500 dark:text-slate-400"
                                                                                    title={pago.observaciones || ''}
                                                                                >
                                                                                    {pago.observaciones || '—'}
                                                                                </td>
                                                                                <td className="px-3 py-1.5">
                                                                                    <div className="flex justify-end gap-1">
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => {
                                                                                                setPagoAImprimir(pago);
                                                                                                setModalImpresionPagoOpen(true);
                                                                                            }}
                                                                                            title="Imprimir cobro"
                                                                                            className="inline-flex h-6 w-6 items-center justify-center rounded text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/10"
                                                                                        >
                                                                                            <Printer className="h-3.5 w-3.5" />
                                                                                        </button>
                                                                                        {!anulado && (
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() =>
                                                                                                    setPagoAAnular({
                                                                                                        id: pago.id,
                                                                                                        monto: Number(pago.monto),
                                                                                                        cuenta_id: cuenta.id,
                                                                                                    })
                                                                                                }
                                                                                                title="Anular cobro"
                                                                                                className="inline-flex h-6 w-6 items-center justify-center rounded text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                                                                                            >
                                                                                                <Trash2 className="h-3.5 w-3.5" />
                                                                                            </button>
                                                                                        )}
                                                                                    </div>
                                                                                </td>
                                                                            </tr>
                                                                        );
                                                                    })}
                                                                </tbody>
                                                            </table>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {pag.data.length === 0 && (
                        <div className="py-12 text-center">
                            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
                            <h3 className="mt-2 text-sm font-medium text-slate-900 dark:text-white">
                                {filtros.creadas === 'hoy' ? 'No hay cuentas creadas hoy' : 'No hay cuentas por cobrar'}
                            </h3>
                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">No se encontraron cuentas con los filtros aplicados.</p>
                            {filtros.creadas === 'hoy' && (
                                <Button variant="outline" size="sm" className="mt-3" onClick={limpiarFiltros}>
                                    Ver todas las cuentas
                                </Button>
                            )}
                        </div>
                    )}

                    {/* Paginación */}
                    {pag.data.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
                            <span className="text-slate-500 dark:text-slate-400">
                                <span className={`font-medium text-slate-900 dark:text-white ${NUM}`}>
                                    {(pag.current_page - 1) * pag.per_page + 1}–{Math.min(pag.current_page * pag.per_page, pag.total)}
                                </span>{' '}
                                de <span className={`font-medium text-slate-900 dark:text-white ${NUM}`}>{pag.total}</span>
                            </span>
                            <div className="flex items-center gap-3">
                                <label className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                                    Por página
                                    <select
                                        value={filtros.per_page || pag.per_page}
                                        onChange={(e) => handleFiltroChange('per_page', e.target.value)}
                                        className="h-7 rounded-md border border-slate-200 bg-white px-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                    >
                                        {[25, 50, 100, 250].map((n) => (
                                            <option key={n} value={n}>
                                                {n}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <div className="flex items-center gap-0.5">
                                    {[
                                        { Icono: ChevronsLeft, page: 1, off: pag.current_page === 1, t: 'Primera' },
                                        { Icono: ChevronLeft, page: pag.current_page - 1, off: pag.current_page === 1, t: 'Anterior' },
                                    ].map(({ Icono, page, off, t }) => (
                                        <button
                                            key={t}
                                            type="button"
                                            title={t}
                                            disabled={off}
                                            onClick={() => irAPagina(page)}
                                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
                                        >
                                            <Icono className="h-4 w-4" />
                                        </button>
                                    ))}
                                    {paginas.map((n) => (
                                        <button
                                            key={n}
                                            type="button"
                                            onClick={() => irAPagina(n)}
                                            className={`h-7 min-w-7 rounded-md px-2 ${NUM} ${
                                                n === pag.current_page
                                                    ? 'bg-blue-600 font-semibold text-white'
                                                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                                            }`}
                                        >
                                            {n}
                                        </button>
                                    ))}
                                    {[
                                        { Icono: ChevronRight, page: pag.current_page + 1, off: pag.current_page === pag.last_page, t: 'Siguiente' },
                                        { Icono: ChevronsRight, page: pag.last_page, off: pag.current_page === pag.last_page, t: 'Última' },
                                    ].map(({ Icono, page, off, t }) => (
                                        <button
                                            key={t}
                                            type="button"
                                            title={t}
                                            disabled={off}
                                            onClick={() => irAPagina(page)}
                                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
                                        >
                                            <Icono className="h-4 w-4" />
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Modal de Detalle */}
                <Dialog open={modalDetalle.isOpen} onOpenChange={() => setModalDetalle({ isOpen: false })}>
                    <DialogContent className="max-w-2xl">
                        <DialogHeader>
                            <DialogTitle>Detalle de Cuenta por Cobrar</DialogTitle>
                        </DialogHeader>
                        {modalDetalle.cuenta && (
                            <div className="space-y-6">
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Venta</label>
                                        <p className="mt-1 text-sm text-gray-900 dark:text-white">
                                            {modalDetalle.cuenta.venta?.numero || `#${modalDetalle.cuenta.venta_id}`}
                                        </p>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Cliente</label>
                                        <p className="mt-1 text-sm text-gray-900 dark:text-white">
                                            {/* ✅ CORREGIDO: Mostrar cliente directo o cliente de venta */}
                                            {modalDetalle.cuenta.cliente?.nombre || modalDetalle.cuenta.venta?.cliente?.nombre || 'Sin cliente'}
                                        </p>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Monto Original</label>
                                        <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
                                            {formatCurrency(modalDetalle.cuenta.monto_original)}
                                        </p>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Saldo Pendiente</label>
                                        <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
                                            {formatCurrency(modalDetalle.cuenta.saldo_pendiente)}
                                        </p>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Fecha Vencimiento</label>
                                        <p className="mt-1 text-sm text-gray-900 dark:text-white">
                                            {formatDate(modalDetalle.cuenta.fecha_vencimiento)}
                                        </p>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Estado</label>
                                        <EstadoBadgeComponent estado={modalDetalle.cuenta.estado} />
                                    </div>
                                </div>

                                {modalDetalle.cuenta.observaciones && (
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Observaciones</label>
                                        <p className="mt-1 text-sm text-gray-900 dark:text-white">{modalDetalle.cuenta.observaciones}</p>
                                    </div>
                                )}

                                {modalDetalle.cuenta.pagos && modalDetalle.cuenta.pagos.length > 0 && (
                                    <div>
                                        <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">Historial de Cobros</label>
                                        <div className="space-y-2">
                                            {modalDetalle.cuenta.pagos.map((pago) => (
                                                <div
                                                    key={pago.id}
                                                    className="flex items-center justify-between rounded-lg bg-gray-50 p-3 dark:bg-gray-800"
                                                >
                                                    <div className="flex-1">
                                                        <div className="mb-1 flex items-center gap-2">
                                                            <p className="text-sm font-medium text-gray-900 dark:text-white">
                                                                {formatCurrency(pago.monto)}
                                                            </p>
                                                            {/* ✅ MEJORADO: Mostrar estado del pago con icono */}
                                                            <EstadoPagoBadgeComponent estado={pago.estado} />
                                                        </div>
                                                        <p className="text-xs text-gray-500 dark:text-gray-400">
                                                            {formatDate(pago.fecha_pago)} - {pago.tipo_pago?.nombre}
                                                        </p>
                                                    </div>
                                                    {pago.observaciones && (
                                                        <p className="max-w-xs truncate text-xs text-gray-500 dark:text-gray-400">
                                                            {pago.observaciones}
                                                        </p>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className="flex justify-end space-x-3">
                                    <Button variant="outline" onClick={() => setModalDetalle({ isOpen: false })}>
                                        Cerrar
                                    </Button>
                                    {modalDetalle.cuenta.estado !== 'PAGADO' && can('ventas.pagos.registrar') && (
                                        <Button
                                            onClick={() => {
                                                setModalDetalle({ isOpen: false });
                                                handleAbrirModalPago(modalDetalle.cuenta!);
                                            }}
                                            className="bg-green-600 hover:bg-green-700"
                                        >
                                            Registrar Cobro
                                        </Button>
                                    )}
                                </div>
                            </div>
                        )}
                    </DialogContent>
                </Dialog>

                {/* Modal para Registrar Pago */}
                <RegistrarPagoModal
                    show={mostrarModalPago}
                    onHide={() => {
                        setMostrarModalPago(false);
                        setCuentaSeleccionadaPago(null);
                    }}
                    clienteId={cuentaSeleccionadaPago?.cliente_id || 0}
                    cuentaPorCobrar={
                        cuentaSeleccionadaPago
                            ? {
                                  ...cuentaSeleccionadaPago,
                                  numero_venta: cuentaSeleccionadaPago.venta?.numero,
                                  monto_original: Number(cuentaSeleccionadaPago.monto_original),
                                  saldo_pendiente: Number(cuentaSeleccionadaPago.saldo_pendiente),
                                  dias_vencido: Number(cuentaSeleccionadaPago.dias_vencido ?? 0),
                              }
                            : undefined
                    }
                    onPagoRegistrado={handlePagoRegistrado}
                    tipo="ventas"
                    tipos_pago={cuentasPorCobrar?.tipos_pago || []}
                />

                {/* Modal de confirmación para anular pago */}
                {pagoAAnular && (
                    <Dialog
                        open={!!pagoAAnular}
                        onOpenChange={() => {
                            setPagoAAnular(null);
                            setMotivoAnulacion('');
                        }}
                    >
                        <DialogContent className="max-w-md">
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2 text-red-600">⚠️ Anular Pago</DialogTitle>
                            </DialogHeader>
                            <div className="space-y-4">
                                <Alert variant="destructive" className="border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/50">
                                    <AlertTriangle className="h-4 w-4" />
                                    <AlertDescription className="text-red-800 dark:text-red-200">
                                        ¿Está seguro de que desea anular este pago de <strong>{formatCurrency(pagoAAnular.monto)}</strong>?
                                        <p className="mt-2 text-xs">
                                            Esta acción no puede deshacerse. Se revertirán todos los movimientos asociados.
                                        </p>
                                    </AlertDescription>
                                </Alert>

                                <div className="space-y-2">
                                    <label className="text-sm font-medium text-gray-900 dark:text-white">Motivo de anulación (opcional)</label>
                                    <textarea
                                        value={motivoAnulacion}
                                        onChange={(e) => setMotivoAnulacion(e.target.value)}
                                        placeholder="Ej: Pago registrado erróneamente, cliente no confirma..."
                                        className="w-full resize-none rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                                        rows={3}
                                        disabled={anulandoPago}
                                    />
                                </div>
                            </div>
                            <DialogFooter className="flex gap-3">
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        setPagoAAnular(null);
                                        setMotivoAnulacion('');
                                    }}
                                    disabled={anulandoPago}
                                    className="flex-1"
                                >
                                    Cancelar
                                </Button>
                                <Button variant="destructive" onClick={handleAnularPago} disabled={anulandoPago} className="flex-1">
                                    {anulandoPago ? '⏳ Anulando...' : '❌ Anular Pago'}
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                )}

                {/* ✅ NUEVO: Modal de confirmación para anular cuenta por cobrar */}
                {cuentaAAnular && (
                    <Dialog
                        open={!!cuentaAAnular}
                        onOpenChange={() => {
                            setCuentaAAnular(null);
                            setMotivoCuentaAnulacion('');
                        }}
                    >
                        <DialogContent className="max-w-md">
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2 text-red-600">⚠️ Anular Cuenta por Cobrar</DialogTitle>
                            </DialogHeader>
                            <div className="space-y-4">
                                <Alert variant="destructive" className="border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/50">
                                    <AlertTriangle className="h-4 w-4" />
                                    <AlertDescription className="text-red-800 dark:text-red-200">
                                        ¿Está seguro de que desea anular esta cuenta por cobrar?
                                        <div className="mt-2 space-y-1 text-sm">
                                            <p>
                                                <strong>Folio:</strong> #{cuentaAAnular.id}
                                            </p>
                                            <p>
                                                <strong>Cliente:</strong> {cuentaAAnular.cliente?.nombre}
                                            </p>
                                            <p>
                                                <strong>Monto a anular:</strong> {formatCurrency(cuentaAAnular.saldo_pendiente)}
                                            </p>
                                            <p className="mt-2 text-xs">
                                                Esta acción no puede deshacerse. Se revertirán todos los movimientos asociados.
                                            </p>
                                        </div>
                                    </AlertDescription>
                                </Alert>

                                <div className="space-y-2">
                                    <label className="text-sm font-medium text-gray-900 dark:text-white">Motivo de anulación (obligatorio)</label>
                                    <textarea
                                        value={motivoCuentaAnulacion}
                                        onChange={(e) => setMotivoCuentaAnulacion(e.target.value)}
                                        placeholder="Ej: Crédito no cobrable, acuerdo con cliente, producto dañado..."
                                        className="w-full resize-none rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                                        rows={3}
                                        disabled={anulandoCuenta}
                                    />
                                </div>
                            </div>
                            <DialogFooter className="flex gap-3">
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        setCuentaAAnular(null);
                                        setMotivoCuentaAnulacion('');
                                    }}
                                    disabled={anulandoCuenta}
                                    className="flex-1"
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    variant="destructive"
                                    onClick={handleAnularCuenta}
                                    disabled={anulandoCuenta || !motivoCuentaAnulacion.trim()}
                                    className="flex-1"
                                >
                                    {anulandoCuenta ? '⏳ Anulando...' : '❌ Anular Cuenta'}
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                )}

                {/* Modal de Impresión - Cuenta por Cobrar */}
                {cuentaAImprimir && (
                    <OutputSelectionModal
                        isOpen={modalImpresionOpen}
                        onClose={() => {
                            setModalImpresionOpen(false);
                            setCuentaAImprimir(null);
                        }}
                        documentoId={cuentaAImprimir.id}
                        tipoDocumento="cuenta-por-cobrar"
                        documentoInfo={{
                            numero: `Cuenta #${cuentaAImprimir.id}`,
                            fecha: formatDate(cuentaAImprimir.fecha_vencimiento),
                            monto: cuentaAImprimir.saldo_pendiente,
                        }}
                    />
                )}

                {/* Modal de Impresión - Pago Individual */}
                {pagoAImprimir && (
                    <OutputSelectionModal
                        isOpen={modalImpresionPagoOpen}
                        onClose={() => {
                            setModalImpresionPagoOpen(false);
                            setPagoAImprimir(null);
                        }}
                        documentoId={pagoAImprimir.id}
                        tipoDocumento="pago"
                        documentoInfo={{
                            numero: `Pago #${pagoAImprimir.id}`,
                            fecha: formatDate(pagoAImprimir.fecha_pago),
                            monto: pagoAImprimir.monto,
                        }}
                    />
                )}

                {/* Modal para Editar Fecha de Vencimiento */}
                <Dialog open={modalEditarFechaOpen} onOpenChange={setModalEditarFechaOpen}>
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle className="text-lg font-bold text-gray-900 dark:text-white">📅 Editar Fecha de Vencimiento</DialogTitle>
                        </DialogHeader>

                        {cuentaEditarFecha && (
                            <div className="space-y-6 py-4">
                                {/* Info de la cuenta */}
                                <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-900/30 dark:bg-blue-950/20">
                                    <p className="text-sm text-gray-600 dark:text-gray-400">Cuenta por Cobrar</p>
                                    <p className="text-lg font-bold text-gray-900 dark:text-white">#{cuentaEditarFecha.id}</p>
                                    <p className="mt-2 text-sm text-gray-700 dark:text-gray-300">
                                        Cliente:{' '}
                                        <span className="font-semibold">
                                            {cuentaEditarFecha.cliente?.nombre || cuentaEditarFecha.venta?.cliente?.nombre || 'Sin cliente'}
                                        </span>
                                    </p>
                                    <p className="text-sm text-gray-700 dark:text-gray-300">
                                        Saldo:{' '}
                                        <span className="font-semibold text-amber-600">{formatCurrency(cuentaEditarFecha.saldo_pendiente)}</span>
                                    </p>
                                </div>

                                {/* Fecha actual */}
                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-gray-700 dark:text-gray-400">Fecha Vencimiento Actual</label>
                                    <div className="rounded-lg bg-gray-100 p-3 dark:bg-gray-800">
                                        <p className="text-sm font-medium text-gray-900 dark:text-white">
                                            {new Date(cuentaEditarFecha.fecha_vencimiento).toLocaleDateString('es-BO')}
                                        </p>
                                    </div>
                                </div>

                                {/* Nueva fecha */}
                                <div className="space-y-2">
                                    <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">Nueva Fecha de Vencimiento</label>
                                    <Input
                                        type="date"
                                        value={nuevaFechaVencimiento}
                                        onChange={(e) => setNuevaFechaVencimiento(e.target.value)}
                                        className="bg-white dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                                        min={new Date().toISOString().split('T')[0]}
                                    />
                                    {nuevaFechaVencimiento && (
                                        <p className="text-xs text-gray-600 dark:text-gray-400">
                                            Nueva fecha: {new Date(nuevaFechaVencimiento).toLocaleDateString('es-BO')}
                                        </p>
                                    )}
                                </div>

                                {/* Alerta */}
                                <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/30 dark:bg-amber-950/20">
                                    <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-600 dark:text-amber-400" />
                                    <p className="text-xs text-amber-700 dark:text-amber-300">
                                        Al cambiar la fecha, se recalcularán automáticamente los días vencidos.
                                    </p>
                                </div>
                            </div>
                        )}

                        <DialogFooter className="flex gap-2">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setModalEditarFechaOpen(false);
                                    setCuentaEditarFecha(null);
                                    setNuevaFechaVencimiento('');
                                }}
                                disabled={editandoFecha}
                            >
                                Cancelar
                            </Button>
                            <Button
                                onClick={handleGuardarFechaVencimiento}
                                disabled={!nuevaFechaVencimiento || editandoFecha}
                                className="bg-blue-600 hover:bg-blue-700"
                            >
                                {editandoFecha ? 'Guardando...' : 'Guardar Cambios'}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>
        </AppLayout>
    );
};

export default CuentasPorCobrarIndex;
