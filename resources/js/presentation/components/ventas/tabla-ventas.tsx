import { useAuth } from '@/application/hooks/use-auth';
import { useCajaWarning } from '@/application/hooks/use-caja-warning';
import type { Pagination } from '@/domain/entities/shared';
import { urlRegistrarPrestamo, type FiltrosVentas, type Venta } from '@/domain/entities/ventas';
import { nombreEstadoPrestamo } from '@/domain/entities/prestamos';
import ventasService from '@/infrastructure/services/ventas.service';
import { formatCurrencyWith2Decimals, formatDate } from '@/lib/utils';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/presentation/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/presentation/components/ui/table';
import { Link, router } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Calendar,
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Copy,
    Eye,
    FileText,
    MapPin,
    MoreHorizontal,
    Package,
    Plus,
    Printer,
    RotateCcw,
    Store,
    Trash2,
    Truck,
    Wallet,
} from 'lucide-react';
import React, { useState } from 'react';
import { toast } from 'react-toastify';
import AnularVentaModal from './AnularVentaModal';
import ConfirmacionEntregaModal from './confirmacion-entrega-modal';
import { ConfirmacionesModal } from './ConfirmacionesModal';
import DetalleReversionModal from './DetalleReversionModal';
import EstadoVentaBadge from './EstadoVentaBadge';

interface TablaVentasProps {
    ventas: Pagination<Venta>;
    filtros?: FiltrosVentas;
    onVentaDeleted?: (ventaId: number | string) => void;
}

export default function TablaVentas({ ventas, filtros }: TablaVentasProps) {
    const { can } = useAuth();
    const { shouldShowBanner: sinCajaAbierta } = useCajaWarning();
    const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
    const [anularModal, setAnularModal] = useState<{ isOpen: boolean; venta?: Venta; duplicarDespues?: boolean }>({ isOpen: false });
    const [isAnulando, setIsAnulando] = useState(false);
    const [outputModal, setOutputModal] = useState<{ isOpen: boolean; venta?: Venta }>({ isOpen: false });
    const [registrandoEnCaja, setRegistrandoEnCaja] = useState<number | null>(null);
    // ✅ NUEVO (2026-02-10): Estado para modal de verificación de reversión de stock
    const [detalleReversionData, setDetalleReversionData] = useState<any>(null);
    const [isDetalleReversionOpen, setIsDetalleReversionOpen] = useState(false);
    // ✅ NUEVO: Estado para modal de confirmación de entrega
    const [confirmacionEntregaModal, setConfirmacionEntregaModal] = useState<{ isOpen: boolean; venta?: Venta }>({ isOpen: false });
    // ✅ NUEVO: Estado para modal de confirmaciones (ver todas)
    const [showConfirmacionesModal, setShowConfirmacionesModal] = useState(false);
    const [selectedVentaForConfirmaciones, setSelectedVentaForConfirmaciones] = useState<Venta | null>(null);

    // ✅ DEBUG: Verificar datos de dirección en consola
    React.useEffect(() => {
        if (ventas.data && ventas.data.length > 0) {
            const ventaConDelivery = ventas.data.find((v) => v.requiere_envio);
            if (ventaConDelivery) {
                console.log('📦 Venta con delivery - DEBUG:', {
                    id: ventaConDelivery.id,
                    numero: ventaConDelivery.numero,
                    requiere_envio: ventaConDelivery.requiere_envio,
                    direccionCliente: ventaConDelivery.direccionCliente,
                    estado_logistico: ventaConDelivery.estado_logistico,
                    estado_logistico_id: ventaConDelivery.estado_logistico_id,
                });
            }
        }
    }, [ventas]);

    const toggleRowExpanded = (ventaId: number) => {
        const newExpanded = new Set(expandedRows);
        if (newExpanded.has(ventaId)) {
            newExpanded.delete(ventaId);
        } else {
            newExpanded.add(ventaId);
        }
        setExpandedRows(newExpanded);
    };

    const openAnularModal = (venta: Venta, duplicarDespues = false) => {
        setAnularModal({ isOpen: true, venta, duplicarDespues });
    };

    const closeAnularModal = () => {
        setAnularModal({ isOpen: false });
    };

    const handleAnularVenta = async (motivo?: string) => {
        if (!anularModal.venta) return;

        console.log('🔴 [ANULAR VENTA FRONTEND] INICIANDO', {
            venta_id: anularModal.venta.id,
            venta_numero: anularModal.venta.numero,
            motivo: motivo,
        });

        setIsAnulando(true);
        try {
            console.log('🔴 [ANULAR VENTA FRONTEND] Enviando request al backend...');

            const response = await fetch(`/ventas/${anularModal.venta.id}/anular`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({ motivo }),
            });

            console.log('🔴 [ANULAR VENTA FRONTEND] Response recibido', {
                status: response.status,
                ok: response.ok,
            });

            const data = await response.json();

            console.log('🔴 [ANULAR VENTA FRONTEND] Data del response', {
                success: data.success,
                message: data.message,
                data: data.data,
            });

            if (!response.ok) {
                console.error('🔴 [ANULAR VENTA FRONTEND] Error en respuesta', data.message);
                toast.error(data.message || 'Error al anular la venta');
                return;
            }

            console.log('🟢 [ANULAR VENTA FRONTEND] Anulación exitosa, mostrando toast y recargando...');
            // Anular y duplicar: abrir la copia para rehacer la venta (la original ya quedó ANULADA)
            if (anularModal.duplicarDespues) {
                const ventaId = anularModal.venta.id;
                toast.success('Venta anulada. Abriendo copia para rehacerla...');
                closeAnularModal();
                router.visit(`/ventas/${ventaId}/duplicar`);
                return;
            }

            toast.success('Venta anulada exitosamente');
            closeAnularModal();

            // Recargar la página
            console.log('🟢 [ANULAR VENTA FRONTEND] Recargando página en 1 segundo...');
            setTimeout(() => {
                console.log('🟢 [ANULAR VENTA FRONTEND] Ejecutando reload...');
                window.location.reload();
            }, 1000);
        } catch (error) {
            console.error('🔴 [ANULAR VENTA FRONTEND] ERROR DE EXCEPCIÓN', error);
            toast.error('Error al anular la venta');
        } finally {
            setIsAnulando(false);
        }
    };

    const handleRegistrarEnCaja = async (venta: Venta) => {
        // Pedir confirmación
        if (!window.confirm(`¿Registrar la venta #${venta.numero} en movimientos de caja?`)) {
            return;
        }

        setRegistrandoEnCaja(venta.id);
        try {
            const response = await fetch(`/api/ventas/${venta.id}/registrar-en-caja`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
            });

            const data = await response.json();

            console.log('📋 Respuesta de registrar en caja:', {
                status: response.status,
                ok: response.ok,
                data: data,
            });

            if (!response.ok) {
                console.error('❌ Error al registrar:', data.message);
                toast.error(data.message || 'Error al registrar en caja');

                // Mostrar detalles específicos
                if (data.estado_actual) {
                    console.log('Estado actual de venta:', data.estado_actual);
                }
                return;
            }

            toast.success(`✅ Venta #${venta.numero} registrada en caja`);

            // Recargar página después de 1 segundo
            setTimeout(() => {
                window.location.reload();
            }, 1000);
        } catch (error) {
            console.error('❌ Error de excepción:', error);
            toast.error('Error al registrar en caja');
        } finally {
            setRegistrandoEnCaja(null);
        }
    };

    const handleSort = (field: string) => {
        const nuevoOrden = filtros?.sort_by === field && filtros?.sort_order === 'desc' ? 'asc' : 'desc';
        ventasService.sort(field, nuevoOrden);
    };

    const SortIcon = ({ field }: { field: string }) => {
        const activo = (filtros?.sort_by || 'id') === field;
        if (!activo) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
        return (filtros?.sort_order || 'desc') === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />;
    };

    const TH = 'h-9 px-2 text-left text-[11px] font-medium tracking-wider whitespace-nowrap text-slate-500 uppercase dark:text-slate-400';
    const TH_SORT = `${TH} cursor-pointer select-none transition hover:text-blue-700 dark:hover:text-blue-300`;
    const ICON_BTN =
        'inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';

    const totalNumero = (v: Venta) => (typeof v.total === 'string' ? parseFloat(v.total) : Number(v.total || 0));
    const monedaPagina = ventas.data?.[0]?.moneda?.codigo;
    const sumaPagina = (ventas.data || []).filter((v) => v.estado_documento?.codigo !== 'ANULADO').reduce((acc, v) => acc + totalNumero(v), 0);

    const fechaCorta = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
    const horaCorta = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' }) : '');

    if (!ventas.data || ventas.data.length === 0) {
        const conFiltros = Object.entries(filtros || {}).some(
            ([k, v]) => !['sort_by', 'sort_order', 'fecha_desde', 'fecha_hasta'].includes(k) && v !== undefined && v !== null && v !== '',
        );
        return (
            <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600 ring-1 ring-blue-600/15 ring-inset dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/20">
                    <FileText className="h-5 w-5" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">No hay ventas para mostrar</h3>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                    {conFiltros
                        ? 'Ninguna venta coincide con la búsqueda o los filtros aplicados. Prueba ampliar el rango de fechas.'
                        : 'No se registraron ventas en el periodo seleccionado.'}
                </p>
                {can('ventas.create') && (
                    <Link
                        href="/ventas/create"
                        className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 px-3 text-xs font-medium text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-700 hover:to-indigo-700 dark:from-blue-500 dark:to-indigo-500 dark:hover:from-blue-400 dark:hover:to-indigo-400"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Nueva venta
                    </Link>
                )}
            </div>
        );
    }

    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            {/* Resumen del listado */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-blue-100 bg-blue-50/40 px-3 py-2 text-xs dark:border-slate-800 dark:bg-white/[0.02]">
                <span className="text-slate-600 dark:text-slate-300">
                    <span className="font-semibold text-slate-900 tabular-nums dark:text-white">
                        {(ventas.total ?? ventas.data.length).toLocaleString('es-BO')}
                    </span>{' '}
                    ventas
                    {ventas.from != null && (
                        <span className="text-slate-400 dark:text-slate-500">
                            {' '}
                            · {ventas.from}–{ventas.to}
                        </span>
                    )}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                    Suma en página{' '}
                    <span className="font-semibold text-slate-900 tabular-nums dark:text-white">
                        {formatCurrencyWith2Decimals(sumaPagina, monedaPagina)}
                    </span>
                    <span className="text-slate-400 dark:text-slate-500"> (sin anuladas)</span>
                </span>
                <label className="ml-auto flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    Filas
                    <select
                        value={ventas.per_page || filtros?.per_page || 50}
                        onChange={(e) => ventasService.changePerPage(Number(e.target.value))}
                        className="h-7 rounded-md border border-slate-200 bg-white px-1.5 text-xs text-slate-700 tabular-nums transition outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:focus:border-blue-400 dark:focus:ring-blue-400/20"
                    >
                        {[15, 25, 50, 100].map((n) => (
                            <option key={n} value={n}>
                                {n}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            <div className="overflow-x-auto">
                <Table>
                    <TableHeader className="bg-blue-50/80 dark:bg-[#0e1620]">
                        <TableRow className="border-slate-200 hover:bg-transparent dark:border-slate-800">
                            <TableHead className={TH_SORT} onClick={() => handleSort('id')}>
                                <span className="inline-flex items-center gap-1">
                                    Folio <SortIcon field="id" />
                                </span>
                            </TableHead>
                            <TableHead className={TH}>Cliente</TableHead>
                            <TableHead className={TH}>Estado</TableHead>
                            <TableHead className={TH}>Pago</TableHead>
                            <TableHead className={TH}>Entrega</TableHead>
                            <TableHead className={`${TH} hidden lg:table-cell`}>Creada por</TableHead>
                            <TableHead className={TH_SORT} onClick={() => handleSort('created_at')}>
                                <span className="inline-flex items-center gap-1">
                                    Fecha <SortIcon field="created_at" />
                                </span>
                            </TableHead>
                            <TableHead className={`${TH_SORT} text-right`} onClick={() => handleSort('total')}>
                                <span className="inline-flex items-center gap-1">
                                    Total <SortIcon field="total" />
                                </span>
                            </TableHead>
                            <TableHead className={`${TH} sticky right-0 z-10 w-[1%] bg-blue-50 text-right dark:bg-[#0e1620]`}>
                                <span className="sr-only">Acciones</span>
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {ventas.data.map((venta) => {
                            const anulada = venta.estado_documento?.codigo === 'ANULADO';
                            const aprobada = venta.estado_documento?.codigo === 'APROBADO';
                            const expandida = expandedRows.has(Number(venta.id));
                            const logistica = venta.estadoLogistica as { nombre?: string; color?: string } | null | undefined;
                            return (
                                <React.Fragment key={venta.id}>
                                    <TableRow
                                        className={`border-slate-100 text-xs transition-colors hover:bg-blue-50/40 dark:border-slate-800 dark:hover:bg-white/[0.03] ${
                                            expandida ? 'bg-blue-50/50 dark:bg-white/[0.02]' : ''
                                        }`}
                                    >
                                        <TableCell className="px-2 py-2 whitespace-nowrap">
                                            <Link
                                                href={ventasService.showUrl(venta.id)}
                                                className="font-semibold text-blue-700 tabular-nums hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                            >
                                                #{venta.id}
                                            </Link>
                                            {venta.numero && (
                                                <div className="hidden text-[11px] text-slate-400 tabular-nums xl:block dark:text-slate-500">{venta.numero}</div>
                                            )}
                                            {/* Préstamos de envases/prestables hechos con esta venta */}
                                            {[
                                                ...(venta.prestamos_cliente ?? []).map((p) => ({ ...p, ruta: 'clientes', tipo: '' })),
                                                ...(venta.prestamos_evento ?? []).map((p) => ({ ...p, ruta: 'eventos', tipo: ' (evento)' })),
                                            ].map((p) => (
                                                <Link
                                                    key={`${p.ruta}-${p.id}`}
                                                    href={`/prestamos/${p.ruta}/${p.id}`}
                                                    title={`Préstamo #${p.id}${p.tipo} · ${nombreEstadoPrestamo(p.estado)}`}
                                                    className={`mt-0.5 flex items-center gap-1 text-[11px] font-medium tabular-nums hover:underline ${
                                                        p.estado === 'COMPLETAMENTE_DEVUELTO'
                                                            ? 'text-slate-400 dark:text-slate-500'
                                                            : 'text-violet-700 dark:text-violet-300'
                                                    }`}
                                                >
                                                    <Package className="h-3 w-3" />
                                                    Préstamo #{p.id}
                                                </Link>
                                            ))}
                                            {/* Sin préstamo vigente y con canastillas/envases: registrar uno con esta venta */}
                                            {!anulada &&
                                                venta.tiene_prestables &&
                                                ![...(venta.prestamos_cliente ?? []), ...(venta.prestamos_evento ?? [])].some((p) => p.estado !== 'CANCELADO') && (
                                                    <a
                                                        href={urlRegistrarPrestamo(venta.id, venta.cliente_id ?? venta.cliente?.id)}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        title="Registrar préstamo de canastillas/envases con esta venta"
                                                        className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-amber-700 hover:underline dark:text-amber-400"
                                                    >
                                                        <Plus className="h-3 w-3" />
                                                        Registrar préstamo
                                                    </a>
                                                )}
                                        </TableCell>
                                        <TableCell className="max-w-[200px] px-2 py-2">
                                            <div className="truncate font-medium text-slate-900 dark:text-white" title={venta.cliente?.nombre}>
                                                {venta.cliente?.nombre || 'Sin cliente'}
                                            </div>
                                            {venta.cliente?.nit && (
                                                <div className="truncate text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                                                    NIT/CI {venta.cliente.nit}
                                                </div>
                                            )}
                                        </TableCell>
                                        <TableCell className="px-2 py-2">
                                            <EstadoDocumentoPill
                                                codigo={venta.estado_documento?.codigo || 'PENDIENTE'}
                                                nombre={venta.estado_documento?.nombre}
                                            />
                                        </TableCell>
                                        <TableCell className="px-2 py-2 whitespace-nowrap text-slate-700 dark:text-slate-300">
                                            <TipoPagoVenta venta={venta} />
                                        </TableCell>
                                        <TableCell className="px-2 py-2 whitespace-nowrap">
                                            {venta.requiere_envio ? (
                                                logistica ? (
                                                    <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                                                        <span
                                                            className="h-1.5 w-1.5 rounded-full"
                                                            style={{ backgroundColor: logistica.color || '#64748b' }}
                                                        />
                                                        {logistica.nombre}
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                                                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                                        Sin asignar
                                                    </span>
                                                )
                                            ) : (
                                                <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                                                    <Store className="h-3.5 w-3.5" />
                                                    Presencial
                                                </span>
                                            )}
                                        </TableCell>
                                        <TableCell className="hidden max-w-[110px] px-2 py-2 lg:table-cell">
                                            <div className="truncate text-slate-600 dark:text-slate-400" title={venta.usuario?.name}>
                                                {venta.usuario?.name || '—'}
                                            </div>
                                        </TableCell>
                                        <TableCell className="px-2 py-2 whitespace-nowrap">
                                            {venta.created_at ? (
                                                <>
                                                    <div className="text-slate-700 tabular-nums dark:text-slate-300">
                                                        {fechaCorta(venta.created_at)}
                                                    </div>
                                                    <div className="text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                                                        {horaCorta(venta.created_at)}
                                                    </div>
                                                </>
                                            ) : (
                                                <span className="text-slate-400">—</span>
                                            )}
                                        </TableCell>
                                        <TableCell
                                            className={`px-2 py-2 text-right font-semibold whitespace-nowrap tabular-nums ${
                                                anulada ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-900 dark:text-white'
                                            }`}
                                        >
                                            {formatCurrencyWith2Decimals(totalNumero(venta), venta.moneda?.codigo)}
                                        </TableCell>
                                        <TableCell className="sticky right-0 z-[1] bg-white px-1.5 py-2 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.15)] dark:bg-slate-900">
                                            <div className="flex items-center justify-end gap-0.5">
                                                <Link
                                                    href={ventasService.showUrl(venta.id)}
                                                    className={ICON_BTN}
                                                    title="Ver venta"
                                                    aria-label="Ver venta"
                                                >
                                                    <Eye className="h-4 w-4" />
                                                </Link>
                                                <button
                                                    type="button"
                                                    onClick={() => setOutputModal({ isOpen: true, venta })}
                                                    className={ICON_BTN}
                                                    title="Imprimir o exportar"
                                                    aria-label="Imprimir o exportar"
                                                >
                                                    <Printer className="h-4 w-4" />
                                                </button>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <button type="button" className={ICON_BTN} aria-label="Más acciones">
                                                            <MoreHorizontal className="h-4 w-4" />
                                                        </button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="w-56">
                                                        {can('ventas.create') && (
                                                            <DropdownMenuItem asChild>
                                                                <Link href={`/ventas/${venta.id}/duplicar`} className="cursor-pointer">
                                                                    <Copy className="mr-2 h-4 w-4" />
                                                                    Duplicar venta
                                                                </Link>
                                                            </DropdownMenuItem>
                                                        )}
                                                        {venta.requiere_envio && (
                                                            <DropdownMenuItem onSelect={() => toggleRowExpanded(Number(venta.id))}>
                                                                <Truck className="mr-2 h-4 w-4" />
                                                                {expandida ? 'Ocultar entrega' : 'Ver detalles de entrega'}
                                                            </DropdownMenuItem>
                                                        )}
                                                        {aprobada && (
                                                            <>
                                                                <DropdownMenuSeparator />
                                                                {can('ventas.anular') && can('ventas.create') && (
                                                                    <DropdownMenuItem
                                                                        disabled={sinCajaAbierta}
                                                                        onSelect={() => openAnularModal(venta, true)}
                                                                    >
                                                                        <RotateCcw className="mr-2 h-4 w-4" />
                                                                        <span className="flex flex-col">
                                                                            Anular y duplicar
                                                                            {sinCajaAbierta && (
                                                                                <span className="text-[11px] text-slate-400">
                                                                                    Requiere caja abierta
                                                                                </span>
                                                                            )}
                                                                        </span>
                                                                    </DropdownMenuItem>
                                                                )}
                                                                <DropdownMenuItem
                                                                    onSelect={() => openAnularModal(venta)}
                                                                    className="text-rose-600 focus:bg-rose-50 focus:text-rose-700 dark:text-rose-400 dark:focus:bg-rose-950/40"
                                                                >
                                                                    <Trash2 className="mr-2 h-4 w-4" />
                                                                    Anular venta
                                                                </DropdownMenuItem>
                                                            </>
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                                {venta.requiere_envio ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleRowExpanded(Number(venta.id))}
                                                        className={ICON_BTN}
                                                        aria-expanded={expandida}
                                                        title={expandida ? 'Ocultar entrega' : 'Ver detalles de entrega'}
                                                        aria-label={expandida ? 'Ocultar entrega' : 'Ver detalles de entrega'}
                                                    >
                                                        <ChevronDown className={`h-4 w-4 transition-transform ${expandida ? 'rotate-180' : ''}`} />
                                                    </button>
                                                ) : (
                                                    <span className="w-7" aria-hidden />
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>

                                    {/* Detalle de entrega */}
                                    {venta.requiere_envio && expandida && (
                                        <tr className="border-b border-slate-200 bg-blue-50/40 dark:border-slate-800 dark:bg-slate-950/40">
                                            <td colSpan={9} className="px-3 py-3">
                                                <div className="grid gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 text-xs sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 dark:border-slate-800 dark:bg-slate-800">
                                                    <DetalleCelda icono={<Package className="h-3.5 w-3.5" />} titulo="Entrega asignada">
                                                        {venta.entrega ? (
                                                            <div className="space-y-0.5">
                                                                <Link
                                                                    href={`/logistica/entregas/${venta.entrega.id}`}
                                                                    className="font-semibold text-blue-700 tabular-nums hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                                                >
                                                                    #{venta.entrega.id}
                                                                </Link>
                                                                {(venta.entrega.chofer?.name || venta.entrega.chofer?.nombre) && (
                                                                    <div>Chofer: {venta.entrega.chofer.name || venta.entrega.chofer.nombre}</div>
                                                                )}
                                                                {(venta.entrega.entregador?.name || venta.entrega.entregador?.nombre) && (
                                                                    <div>
                                                                        Entregador: {venta.entrega.entregador.name || venta.entrega.entregador.nombre}
                                                                    </div>
                                                                )}
                                                                {venta.entrega.vehiculo && (
                                                                    <div>
                                                                        Vehículo: {venta.entrega.vehiculo.placa}
                                                                        {venta.entrega.vehiculo.marca ? ` · ${venta.entrega.vehiculo.marca}` : ''}
                                                                    </div>
                                                                )}
                                                                {venta.entrega.fecha_programada && (
                                                                    <div>Programada: {formatDate(String(venta.entrega.fecha_programada))}</div>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-amber-700 dark:text-amber-400">Aún no asignada a una entrega</span>
                                                        )}
                                                    </DetalleCelda>
                                                    <DetalleCelda icono={<MapPin className="h-3.5 w-3.5" />} titulo="Dirección">
                                                        {venta.direccionCliente ? (
                                                            <div className="space-y-0.5">
                                                                {venta.direccionCliente.direccion && (
                                                                    <div className="text-slate-900 dark:text-white">
                                                                        {venta.direccionCliente.direccion}
                                                                    </div>
                                                                )}
                                                                {venta.direccionCliente.localidad && <div>{venta.direccionCliente.localidad}</div>}
                                                                {venta.direccionCliente.observaciones && (
                                                                    <div className="text-slate-500 dark:text-slate-400">
                                                                        {venta.direccionCliente.observaciones}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400">Sin dirección registrada</span>
                                                        )}
                                                    </DetalleCelda>
                                                    <DetalleCelda icono={<Truck className="h-3.5 w-3.5" />} titulo="Estado logístico">
                                                        <EstadoVentaBadge
                                                            estado={venta.estado_logistico || 'SIN_ENTREGA'}
                                                            tamaño="sm"
                                                            conIcono={false}
                                                            mostrarLabel
                                                        />
                                                        {venta.peso_total_estimado ? (
                                                            <div className="mt-1 tabular-nums">
                                                                Peso estimado: {Number(venta.peso_total_estimado).toFixed(2)} kg
                                                            </div>
                                                        ) : null}
                                                    </DetalleCelda>
                                                    <DetalleCelda icono={<Calendar className="h-3.5 w-3.5" />} titulo="Compromiso">
                                                        {venta.fecha_entrega_comprometida ? (
                                                            <div className="text-slate-900 dark:text-white">
                                                                {formatDate(String(venta.fecha_entrega_comprometida))}
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400">Sin fecha comprometida</span>
                                                        )}
                                                        {venta.entregaConfirmacion && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedVentaForConfirmaciones(venta);
                                                                    setShowConfirmacionesModal(true);
                                                                }}
                                                                className="mt-2 inline-flex h-7 items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                                                            >
                                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                                                Ver confirmaciones
                                                            </button>
                                                        )}
                                                    </DetalleCelda>
                                                    <DetalleCelda icono={<Wallet className="h-3.5 w-3.5" />} titulo="Montos entregados">
                                                        <MontosEntregados venta={venta} />
                                                    </DetalleCelda>
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                </React.Fragment>
                            );
                        })}
                    </TableBody>
                </Table>
            </div>

            {/* Paginación */}
            {ventas.last_page > 1 && (
                <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
                    <span className="text-slate-500 tabular-nums dark:text-slate-400">
                        Página {ventas.current_page} de {ventas.last_page}
                    </span>
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={() => ventasService.goToPage(ventas.current_page - 1)}
                            disabled={ventas.current_page <= 1}
                            className={`${ICON_BTN} border border-slate-200 disabled:pointer-events-none disabled:opacity-40 dark:border-slate-700`}
                            aria-label="Página anterior"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        {(() => {
                            const maxButtons = 5;
                            let startPage = Math.max(1, ventas.current_page - Math.floor(maxButtons / 2));
                            const endPage = Math.min(ventas.last_page, startPage + maxButtons - 1);
                            if (endPage - startPage < maxButtons - 1) startPage = Math.max(1, endPage - maxButtons + 1);
                            const pages: number[] = [];
                            for (let i = startPage; i <= endPage; i++) pages.push(i);
                            return pages.map((pageNum) => (
                                <button
                                    key={pageNum}
                                    type="button"
                                    onClick={() => ventasService.goToPage(pageNum)}
                                    aria-current={pageNum === ventas.current_page ? 'page' : undefined}
                                    className={`h-7 min-w-7 rounded-md px-2 font-medium tabular-nums transition ${
                                        pageNum === ventas.current_page
                                            ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25 dark:from-blue-500 dark:to-indigo-500'
                                            : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-blue-500/10 dark:hover:text-blue-300'
                                    }`}
                                >
                                    {pageNum}
                                </button>
                            ));
                        })()}
                        <button
                            type="button"
                            onClick={() => ventasService.goToPage(ventas.current_page + 1)}
                            disabled={ventas.current_page >= ventas.last_page}
                            className={`${ICON_BTN} border border-slate-200 disabled:pointer-events-none disabled:opacity-40 dark:border-slate-700`}
                            aria-label="Página siguiente"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            )}
            {/* Modal de anulación */}
            <AnularVentaModal
                isOpen={anularModal.isOpen}
                onClose={closeAnularModal}
                ventaNumero={anularModal.venta?.numero || ''}
                onConfirm={handleAnularVenta}
                isLoading={isAnulando}
                duplicarDespues={anularModal.duplicarDespues}
            />

            {/* Modal de exportación/impresión */}
            <OutputSelectionModal
                isOpen={outputModal.isOpen}
                onClose={() => setOutputModal({ isOpen: false })}
                documentoId={outputModal.venta?.id || ''}
                tipoDocumento="venta"
                documentoInfo={{
                    numero: outputModal.venta?.numero,
                    fecha: outputModal.venta?.fecha ? new Date(outputModal.venta.fecha).toLocaleDateString('es-ES') : undefined,
                    monto: outputModal.venta?.total,
                }}
            />

            {/* ✅ NUEVO (2026-02-10): Modal de detalles de reversión de stock */}
            <DetalleReversionModal
                isOpen={isDetalleReversionOpen}
                onClose={() => setIsDetalleReversionOpen(false)}
                data={detalleReversionData}
                onReversionExecuted={() => {
                    // Cerrar modal y el usuario verá el indicador actualizado en el siguiente click
                    setIsDetalleReversionOpen(false);
                    // Limpiar datos del modal
                    setDetalleReversionData(null);
                }}
            />

            {/* ✅ NUEVO: Modal de Confirmación de Entrega */}
            <ConfirmacionEntregaModal
                isOpen={confirmacionEntregaModal.isOpen}
                entrega={confirmacionEntregaModal.venta?.entregaConfirmacion}
                ventaNumero={confirmacionEntregaModal.venta?.numero}
                onClose={() => setConfirmacionEntregaModal({ isOpen: false })}
            />

            {/* ✅ Modal de Confirmaciones (Ver todas) */}
            {selectedVentaForConfirmaciones && (
                <ConfirmacionesModal
                    open={showConfirmacionesModal}
                    onOpenChange={setShowConfirmacionesModal}
                    confirmaciones={selectedVentaForConfirmaciones.confirmaciones || []}
                    venta={selectedVentaForConfirmaciones}
                />
            )}
        </div>
    );
}

const TONOS_ESTADO: Record<string, string> = {
    APROBADO: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900',
    PENDIENTE: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900',
    BORRADOR: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
    ANULADO: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
    CANCELADA: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
    FACTURADA: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-900',
    PAGADA: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-900',
};

const ETIQUETAS_ESTADO: Record<string, string> = {
    APROBADO: 'Aprobada',
    PENDIENTE: 'Pendiente',
    BORRADOR: 'Borrador',
    ANULADO: 'Anulada',
    CANCELADA: 'Cancelada',
    FACTURADA: 'Facturada',
    PAGADA: 'Pagada',
};

function EstadoDocumentoPill({ codigo, nombre }: { codigo: string; nombre?: string }) {
    const clave = codigo.toUpperCase();
    return (
        <span
            className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${
                TONOS_ESTADO[clave] ?? TONOS_ESTADO.BORRADOR
            }`}
        >
            {ETIQUETAS_ESTADO[clave] ?? nombre ?? codigo}
        </span>
    );
}

const CREDITO_TONO = {
    pagado: { color: 'text-emerald-700 dark:text-emerald-400', texto: 'Crédito pagado' },
    pendiente: { color: 'text-amber-700 dark:text-amber-400', texto: 'Crédito pendiente' },
    parcial: { color: 'text-sky-700 dark:text-sky-400', texto: 'Crédito con pago parcial' },
    vencido: { color: 'text-rose-700 dark:text-rose-400', texto: 'Crédito vencido' },
    anulado: { color: 'text-slate-400 line-through dark:text-slate-500', texto: 'Crédito anulado' },
};

/** Tipo de pago; si es crédito, el color indica la situación de su cuenta por cobrar */
function TipoPagoVenta({ venta }: { venta: Venta }) {
    const tipo = venta.tipoPago as { nombre?: string; codigo?: string } | undefined;
    if (!tipo?.nombre) return <span className="text-slate-400">—</span>;
    const tono = tipo.codigo === 'CREDITO' && venta.credito ? CREDITO_TONO[venta.credito.situacion] : null;
    if (!tono) return <>{tipo.nombre}</>;
    const debe = venta.credito && !['pagado', 'anulado'].includes(venta.credito.situacion);
    return (
        <span
            className={`font-semibold ${tono.color}`}
            title={debe ? `${tono.texto} · saldo ${formatCurrencyWith2Decimals(venta.credito!.saldo)}` : tono.texto}
        >
            {tipo.nombre}
        </span>
    );
}

/** Lo que el chofer registró en la última confirmación: efectivo, transferencia/QR y lo que falta */
function MontosEntregados({ venta }: { venta: Venta }) {
    const m = venta.montosEntregados;
    if (!m) {
        return <span className="text-slate-400">Sin confirmación de entrega</span>;
    }
    const total = Number(venta.total || 0);
    const recibido = Number(m.efectivo) + Number(m.transferencia) + Number(m.otros);
    const esCredito = (venta.tipoPago as { codigo?: string } | undefined)?.codigo === 'CREDITO';
    const rechazada = m.tipo_confirmacion === 'RECHAZADO';
    const falta = esCredito || rechazada ? 0 : Math.max(0, total - recibido);
    const fila = (etiqueta: string, valor: number, color: string) => (
        <div className="flex items-center justify-between gap-3">
            <span>{etiqueta}</span>
            <span className={`font-mono tabular-nums ${valor ? `font-semibold ${color}` : 'text-slate-300 dark:text-slate-600'}`}>
                {valor ? formatCurrencyWith2Decimals(valor) : '—'}
            </span>
        </div>
    );
    return (
        <div className="space-y-0.5">
            {rechazada && <div className="font-medium text-rose-600 dark:text-rose-400">Entrega rechazada</div>}
            {fila('Efectivo', Number(m.efectivo), 'text-emerald-700 dark:text-emerald-300')}
            {fila('Transf. / QR', Number(m.transferencia), 'text-blue-700 dark:text-blue-300')}
            {Number(m.otros) > 0 && fila('Otros', Number(m.otros), 'text-slate-700 dark:text-slate-200')}
            <div className="mt-1 border-t border-slate-100 pt-1 dark:border-slate-800">
                {esCredito ? (
                    <div className="flex items-center justify-between gap-3">
                        <span>Crédito</span>
                        <span className="font-medium text-violet-700 dark:text-violet-300">Por cobrar en cuotas</span>
                    </div>
                ) : (
                    fila('Falta', falta, 'text-amber-700 dark:text-amber-300')
                )}
            </div>
            {m.confirmado_en && <div className="text-[11px] text-slate-400">Confirmado {m.confirmado_en}</div>}
        </div>
    );
}

function DetalleCelda({ icono, titulo, children }: { icono: React.ReactNode; titulo: string; children: React.ReactNode }) {
    return (
        <div className="bg-white p-3 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">
                {icono}
                {titulo}
            </div>
            {children}
        </div>
    );
}
