import { useAuth } from '@/application/hooks/use-auth';
import { useCajaWarning } from '@/application/hooks/use-caja-warning';
import { nombreEstadoPrestamo } from '@/domain/entities/prestamos';
import { urlRegistrarPrestamo, type VentaShow } from '@/domain/entities/ventas';
import AppLayout from '@/layouts/app-layout';
import EditarClienteLink from '@/presentation/components/clientes/EditarClienteLink';
import { formatCurrencyWith2Decimals } from '@/lib/utils';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { Dialog, DialogContent } from '@/presentation/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/presentation/components/ui/dropdown-menu';
import ActualizarEstadoLogisticoModal from '@/presentation/components/ventas/ActualizarEstadoLogisticoModal';
import AnularVentaModal from '@/presentation/components/ventas/AnularVentaModal';
import ConfirmacionEntregaModal from '@/presentation/components/ventas/confirmacion-entrega-modal';
import { ConfirmacionesModal } from '@/presentation/components/ventas/ConfirmacionesModal';
import RegistrarConfirmacionModal from '@/presentation/components/ventas/RegistrarConfirmacionModal';
import { UbicacionesMultiplesModal } from '@/presentation/pages/logistica/entregas/components/UbicacionesMultiplesModal';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, router, usePage } from '@inertiajs/react';
import {
    ArrowUpRight,
    ChevronDown,
    ClipboardCheck,
    Copy,
    CreditCard,
    Edit,
    FileText,
    Link2,
    MapPin,
    MessageCircle,
    Package,
    Plus,
    Printer,
    Receipt,
    RotateCcw,
    StickyNote,
    Store,
    Truck,
    User,
    XCircle,
} from 'lucide-react';
import React, { useState } from 'react';
import { toast } from 'react-toastify';

// Peso en kilogramos con hasta 3 decimales
const formatearPesoKg = (kg: number) => `${kg.toLocaleString('es-BO', { maximumFractionDigits: 3 })} kg`;

interface PageProps extends InertiaPageProps {
    venta: VentaShow;
    puede_editar_cliente?: boolean;
}

export default function VentaShow() {
    const { venta, puede_editar_cliente } = usePage<PageProps>().props;
    const { can } = useAuth();
    const [imagenCargada, setImagenCargada] = useState(true);
    const [anularModal, setAnularModal] = useState<{ isOpen: boolean; duplicarDespues?: boolean }>({ isOpen: false });
    const { shouldShowBanner: sinCajaAbierta } = useCajaWarning();
    const [isAnulando, setIsAnulando] = useState(false);
    const [outputModal, setOutputModal] = useState(false);
    // ✅ NUEVO: Estado para modal de confirmación de entrega
    const [confirmacionEntregaModal, setConfirmacionEntregaModal] = useState<{ isOpen: boolean }>({ isOpen: false });
    // ✅ NUEVO (2026-06-02): Estado para modo de reporte en modal de impresión
    const [modoReporte, setModoReporte] = useState<string>('');
    // ✅ NUEVO: Estado para modal de ubicación de entrega
    const [showMapaUbicacion, setShowMapaUbicacion] = useState(false);
    // ✅ NUEVO: Estado para modal de confirmaciones de entrega
    const [showConfirmacionesModal, setShowConfirmacionesModal] = useState(false);
    // ✅ NUEVO: Estado para modal de imagen ampliada del cliente
    const [showImagenModal, setShowImagenModal] = useState(false);
    // ✅ NUEVO: Estado para modal de registrar confirmación
    const [showRegistrarConfirmacionModal, setShowRegistrarConfirmacionModal] = useState(false);
    // ✅ NUEVO: Estado para modal de actualizar estado logístico
    const [showActualizarEstadoModal, setShowActualizarEstadoModal] = useState(false);

    // Verificar si la venta está APROBADA
    const esAprobada = venta.estado_documento?.nombre?.toLowerCase() === 'aprobada' || venta.estado_documento?.codigo === 'APROBADO';
    const ultimaConfirmacion = venta.confirmaciones && venta.confirmaciones.length > 0 ? venta.confirmaciones[venta.confirmaciones.length - 1] : null;
    const confirmacionEntrega = ultimaConfirmacion ?? venta.entregaConfirmacion;

    const handleAnularVenta = async (motivo?: string) => {
        setIsAnulando(true);
        try {
            const response = await fetch(`/ventas/${venta.id}/anular`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({ motivo }),
            });

            const data = await response.json();

            if (!response.ok) {
                toast.error(data.message || 'Error al anular la venta');
                return;
            }

            // Anular y duplicar: abrir la copia para rehacer la venta (la original ya quedó ANULADA)
            if (anularModal.duplicarDespues) {
                toast.success('Venta anulada. Abriendo copia para rehacerla...');
                setAnularModal({ isOpen: false });
                router.visit(`/ventas/${venta.id}/duplicar`);
                return;
            }

            toast.success('Venta anulada exitosamente');
            setAnularModal({ isOpen: false });

            // Recargar la página
            setTimeout(() => window.location.reload(), 1000);
        } catch (error) {
            console.error('Error al anular venta:', error);
            toast.error('Error al anular la venta');
        } finally {
            setIsAnulando(false);
        }
    };

    // ── Helpers de presentación ─────────────────────────────
    const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
    const CARD = 'rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]';
    const CARD_HEAD =
        'flex items-center gap-2 border-b border-slate-200 bg-gradient-to-r from-blue-50/60 to-transparent px-4 py-3 dark:border-white/[0.07] dark:from-blue-500/[0.04] dark:to-transparent';
    const BTN =
        'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-blue-300';
    const moneda = venta.moneda?.codigo;
    const bs = (v: number | string | null | undefined) => formatCurrencyWith2Decimals(Number(v || 0), moneda);

    /** "2026-12-06" o ISO → Date local (evita el corrimiento de un día por UTC). */
    const aFecha = (v?: string | null) => {
        if (!v) return null;
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.slice(0, 10));
        return v.length <= 10 && m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(v);
    };
    const fmtDia = (v?: string | null) => aFecha(v)?.toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' }) ?? '—';
    const fmtHora = (v?: string | null) => (v ? new Date(v).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' }) : '');
    const fmtCant = (n: number | string) => {
        const x = Number(n || 0);
        return x % 1 === 0 ? String(x) : x.toFixed(2);
    };

    type ImagenProducto = { url: string; es_principal?: boolean };
    type ProductoDetalle = {
        id: number;
        nombre: string;
        sku?: string;
        peso?: number | string;
        es_combo?: boolean;
        marca?: { nombre?: string };
        unidad?: { nombre?: string };
        imagenes?: ImagenProducto[];
        combo_items?: Array<{
            cantidad?: number;
            precio_unitario?: number;
            producto_id?: number;
            producto?: { id: number; nombre: string; sku?: string; precio_venta?: number; imagenes?: ImagenProducto[] };
        }>;
    };
    const productoDe = (d: (typeof venta.detalles)[number]) => d.producto as unknown as ProductoDetalle;
    const imagenDe = (imgs?: ImagenProducto[]) => (imgs || []).find((i) => i.es_principal) || (imgs || [])[0];

    const codigoEstado = (venta.estado_documento?.codigo || '').toUpperCase();
    const esAnulada = codigoEstado === 'ANULADO';
    const pesoTotal = venta.detalles.reduce((acc, d) => acc + Number(d.cantidad || 0) * Number(productoDe(d)?.peso || 0), 0);
    const tonoEstado: Record<string, string> = {
        APROBADO: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900',
        PENDIENTE: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900',
        ANULADO: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
    };
    const tonoNeutro = 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';

    const cxc = venta.cuenta_por_cobrar;
    const estadoCxc = (cxc?.estado || '').toUpperCase();
    const tonoCxc: Record<string, string> = {
        PAGADO: tonoEstado.APROBADO,
        PARCIAL: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-900',
        PENDIENTE: tonoEstado.PENDIENTE,
        VENCIDO: tonoEstado.ANULADO,
        ANULADO: tonoNeutro,
    };
    const etiquetaCxc: Record<string, string> = {
        PAGADO: 'Pagado',
        PARCIAL: 'Pago parcial',
        PENDIENTE: 'Pendiente',
        VENCIDO: 'Vencido',
        ANULADO: 'Anulado',
    };

    const parsearLista = <T,>(v: unknown): T[] => {
        if (Array.isArray(v)) return v as T[];
        if (typeof v === 'string' && v) {
            try {
                const p = JSON.parse(v);
                return Array.isArray(p) ? (p as T[]) : [];
            } catch {
                return [];
            }
        }
        return [];
    };
    // El backend envía la relación como `tipoPago`; se acepta también `tipo_pago` por compatibilidad
    const tipoPagoVenta = venta.tipo_pago ?? (venta as unknown as { tipoPago?: { nombre?: string; codigo?: string } | null }).tipoPago ?? null;
    // A crédito = promesa de pago: no se registran montos al confirmar la entrega
    const esVentaCredito = tipoPagoVenta?.codigo?.toUpperCase() === 'CREDITO' || venta.politica_pago === 'CREDITO';
    const pagosEntrega = confirmacionEntrega ? parsearLista<{ tipo_pago_nombre?: string; monto?: number }>(confirmacionEntrega.desglose_pagos) : [];
    const devueltos = confirmacionEntrega
        ? parsearLista<{ producto_nombre?: string; cantidad?: number; subtotal?: number }>(confirmacionEntrega.productos_devueltos)
        : [];
    const fotosEntrega = confirmacionEntrega ? parsearLista<string>(confirmacionEntrega.fotos) : [];
    const evidencias: Array<{ url: string; etiqueta: string }> = [
        ...fotosEntrega.map((url, i) => ({ url, etiqueta: `Foto ${i + 1}` })),
        ...(confirmacionEntrega?.firma_digital_url ? [{ url: confirmacionEntrega.firma_digital_url, etiqueta: 'Firma' }] : []),
        ...(confirmacionEntrega?.foto_comprobante ? [{ url: confirmacionEntrega.foto_comprobante, etiqueta: 'Comprobante' }] : []),
    ];
    // Rango "09:00 – 17:00"; una sola hora si no hay rango o empieza y termina igual
    const horaEntrega =
        [...new Set([venta.ventana_entrega_ini ?? venta.hora_entrega_comprometida, venta.ventana_entrega_fin])].filter(Boolean).join(' – ') || null;
    const tieneUbicacion = Boolean(venta.requiere_envio && venta.direccion_cliente);
    const telefonoWa = venta.cliente?.telefono ? venta.cliente.telefono.replace(/\D/g, '') : '';

    const Dato = ({ etiqueta, children, className = '' }: { etiqueta: string; children: React.ReactNode; className?: string }) => (
        <div className={`rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-white/[0.07] dark:bg-[#10151c] ${className}`}>
            <div className={EYEBROW}>{etiqueta}</div>
            <div className="mt-1 text-sm text-slate-900 dark:text-white">{children}</div>
        </div>
    );

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Ventas', href: '/ventas' },
                { title: `Venta #${venta.id}`, href: '#' },
            ]}
        >
            <Head title={`Venta #${venta.id}`} />

            <div className="flex flex-col gap-4 bg-gradient-to-b from-slate-50 via-white to-sky-50/70 p-4 md:p-6 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
                {/* Encabezado */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm ring-1 shadow-blue-600/30 ring-blue-500/20 ring-inset dark:from-blue-500 dark:to-indigo-500">
                            <Receipt className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                                Comercial · Detalle
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2">
                                <h1 className="text-xl font-semibold tracking-tight text-slate-900 tabular-nums dark:text-white">#{venta.id}</h1>
                                {venta.numero && <span className="text-sm text-slate-500 tabular-nums dark:text-slate-400">{venta.numero}</span>}
                                <span
                                    className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tonoEstado[codigoEstado] ?? tonoNeutro}`}
                                >
                                    {venta.estado_documento?.nombre || 'Sin estado'}
                                </span>
                                {venta.requiere_envio ? (
                                    venta.estado_logistica ? (
                                        <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                            <span
                                                className="h-1.5 w-1.5 rounded-full"
                                                style={{ backgroundColor: venta.estado_logistica.color || '#64748b' }}
                                            />
                                            {venta.estado_logistica.nombre}
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                                            <Truck className="h-3 w-3" /> Envío sin asignar
                                        </span>
                                    )
                                ) : (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                        <Store className="h-3 w-3" /> Retiro en local
                                    </span>
                                )}
                            </div>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                Registrada el {fmtDia(venta.created_at)} a las {fmtHora(venta.created_at)} por {venta.usuario?.name || '—'}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                        <div className="rounded-xl border border-blue-200/70 bg-gradient-to-br from-blue-50/90 to-white px-4 py-2.5 text-right shadow-sm dark:border-blue-900/60 dark:from-blue-950/40 dark:to-[#10151c]">
                            <div className="text-[11px] font-medium tracking-wider text-blue-600 uppercase dark:text-blue-400">Total</div>
                            <div
                                className={`text-2xl font-semibold tracking-tight tabular-nums ${
                                    esAnulada ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-900 dark:text-white'
                                }`}
                            >
                                {bs(venta.total)}
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {tieneUbicacion && (
                                <button type="button" className={BTN} onClick={() => setShowMapaUbicacion(true)}>
                                    <MapPin className="h-3.5 w-3.5" /> Ubicación
                                </button>
                            )}
                            <button
                                type="button"
                                className={BTN}
                                onClick={() => {
                                    setModoReporte('');
                                    setOutputModal(true);
                                }}
                            >
                                <Printer className="h-3.5 w-3.5" /> Imprimir
                            </button>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button type="button" className={BTN}>
                                        Más <ChevronDown className="h-3.5 w-3.5" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-60">
                                    {can('ventas.update') && esAprobada && (
                                        <DropdownMenuItem onClick={() => setShowRegistrarConfirmacionModal(true)}>
                                            <ClipboardCheck className="mr-2 h-4 w-4" /> Registrar confirmación
                                        </DropdownMenuItem>
                                    )}
                                    {venta.confirmaciones && venta.confirmaciones.length > 0 && (
                                        <DropdownMenuItem onClick={() => setShowConfirmacionesModal(true)}>
                                            <Package className="mr-2 h-4 w-4" /> Ver confirmaciones ({venta.confirmaciones.length})
                                        </DropdownMenuItem>
                                    )}
                                    {venta.entregaConfirmacion && (
                                        <DropdownMenuItem
                                            onClick={() => {
                                                setModoReporte('entrega');
                                                setOutputModal(true);
                                            }}
                                        >
                                            <FileText className="mr-2 h-4 w-4" /> Reporte de entrega
                                        </DropdownMenuItem>
                                    )}
                                    <DropdownMenuItem onClick={() => setShowActualizarEstadoModal(true)}>
                                        <Truck className="mr-2 h-4 w-4" /> Actualizar estado logístico
                                    </DropdownMenuItem>
                                    {can('ventas.create') && (
                                        <DropdownMenuItem asChild>
                                            <a
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                href={`/ventas/${venta.id}/duplicar`}
                                                className="cursor-pointer"
                                            >
                                                <Copy className="mr-2 h-4 w-4" /> Duplicar venta
                                            </a>
                                        </DropdownMenuItem>
                                    )}
                                    {can('ventas.update') && !esAprobada && !esAnulada && (
                                        <DropdownMenuItem asChild>
                                            <a target="_blank" rel="noopener noreferrer" href={`/ventas/${venta.id}/edit`} className="cursor-pointer">
                                                <Edit className="mr-2 h-4 w-4" /> Editar
                                            </a>
                                        </DropdownMenuItem>
                                    )}
                                    {esAprobada && (can('ventas.update') || (can('ventas.anular') && can('ventas.create'))) && (
                                        <DropdownMenuSeparator />
                                    )}
                                    {can('ventas.anular') && can('ventas.create') && esAprobada && (
                                        <DropdownMenuItem
                                            onClick={() => setAnularModal({ isOpen: true, duplicarDespues: true })}
                                            disabled={isAnulando || sinCajaAbierta}
                                        >
                                            <RotateCcw className="mr-2 h-4 w-4" />
                                            <span className="flex flex-col">
                                                Anular y duplicar
                                                {sinCajaAbierta && <span className="text-[11px] text-slate-400">Requiere caja abierta</span>}
                                            </span>
                                        </DropdownMenuItem>
                                    )}
                                    {can('ventas.update') && esAprobada && (
                                        <DropdownMenuItem
                                            onClick={() => setAnularModal({ isOpen: true })}
                                            disabled={isAnulando}
                                            className="text-rose-600 focus:bg-rose-50 focus:text-rose-700 dark:text-rose-400 dark:focus:bg-rose-950/40"
                                        >
                                            <XCircle className="mr-2 h-4 w-4" />
                                            {isAnulando ? 'Anulando…' : 'Anular venta'}
                                        </DropdownMenuItem>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                </div>

                {esAnulada && (
                    <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 dark:border-rose-900 dark:bg-rose-950/30">
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                        <div className="text-sm">
                            <p className="font-medium text-rose-800 dark:text-rose-200">Esta venta fue anulada</p>
                            <p className="text-xs text-rose-700/80 dark:text-rose-300/80">El total no se considera en los reportes de ventas.</p>
                        </div>
                    </div>
                )}

                {/* Datos generales */}
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-6">
                    <div className="col-span-2 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]">
                        <button
                            type="button"
                            onClick={() => venta.cliente?.foto_perfil && setShowImagenModal(true)}
                            className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-50 text-blue-600 ring-1 ring-blue-600/15 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/20"
                            aria-label="Ver foto del cliente"
                        >
                            {venta.cliente?.foto_perfil && imagenCargada ? (
                                <img
                                    src={`/storage/${venta.cliente.foto_perfil}`}
                                    alt={venta.cliente.nombre}
                                    className="h-full w-full object-cover"
                                    onError={() => setImagenCargada(false)}
                                />
                            ) : (
                                <User className="h-5 w-5" />
                            )}
                        </button>
                        <div className="min-w-0">
                            <div className={EYEBROW}>Cliente</div>
                            <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                {venta.cliente?.nombre || 'Sin cliente'}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                                {venta.cliente?.nit && <span className="tabular-nums">NIT/CI {venta.cliente.nit}</span>}
                                {telefonoWa && (
                                    <a
                                        href={`https://wa.me/${telefonoWa}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-emerald-700 hover:underline dark:text-emerald-400"
                                    >
                                        <MessageCircle className="h-3 w-3" />
                                        {venta.cliente.telefono}
                                    </a>
                                )}
                                {puede_editar_cliente && venta.cliente && <EditarClienteLink clienteId={venta.cliente.id} />}
                            </div>
                        </div>
                    </div>
                    <Dato etiqueta="Vendedor">{venta.usuario?.name || '—'}</Dato>
                    <Dato etiqueta="Preventista">{venta.preventista?.name || <span className="text-slate-400">No asignado</span>}</Dato>
                    <Dato etiqueta="Tipo de pago">{tipoPagoVenta?.nombre || <span className="text-slate-400">No especificado</span>}</Dato>
                    <Dato etiqueta="Origen">
                        <span className="flex flex-wrap gap-x-3">
                            {venta.proforma ? (
                                <a
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    href={`/proformas/${venta.proforma.id}`}
                                    className="font-medium text-blue-700 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                >
                                    Proforma #{venta.proforma.id}
                                </a>
                            ) : (
                                <span className="text-slate-500 dark:text-slate-400">Venta directa</span>
                            )}
                        </span>
                    </Dato>
                    {venta.requiere_envio && (
                        <>
                            <Dato etiqueta="Entrega">
                                {venta.entrega ? (
                                    <a
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        href={`/logistica/entregas/${venta.entrega.id}`}
                                        className="font-medium text-blue-700 tabular-nums hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                    >
                                        #{venta.entrega.id}
                                    </a>
                                ) : (
                                    <span className="text-amber-700 dark:text-amber-400">Sin asignar</span>
                                )}
                            </Dato>
                            <Dato etiqueta="Compromiso de entrega">
                                {venta.fecha_entrega_comprometida ? (
                                    <span className="tabular-nums">
                                        {fmtDia(venta.fecha_entrega_comprometida)}
                                        <span className="block text-[13px] text-slate-500 dark:text-slate-400">{horaEntrega ?? 'Sin hora'}</span>
                                    </span>
                                ) : (
                                    <span className="text-slate-400">Sin fecha</span>
                                )}
                            </Dato>
                            <Dato etiqueta="Dirección" className="col-span-2">
                                {venta.direccion_cliente ? (
                                    <span className="flex items-start justify-between gap-2">
                                        <span className="min-w-0">
                                            <span className="block truncate">{venta.direccion_cliente.direccion || 'Sin dirección'}</span>
                                            {venta.direccion_cliente.observaciones && (
                                                <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                                                    {venta.direccion_cliente.observaciones}
                                                </span>
                                            )}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setShowMapaUbicacion(true)}
                                            className="shrink-0 text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                        >
                                            Ver mapa
                                        </button>
                                    </span>
                                ) : (
                                    <span className="text-slate-400">Sin dirección registrada</span>
                                )}
                            </Dato>
                        </>
                    )}
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Productos */}
                    <section className={`${CARD} overflow-hidden lg:col-span-8`}>
                        <div className={CARD_HEAD}>
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600/10 text-blue-700 ring-1 ring-blue-600/20 ring-inset dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25">
                                <Package className="h-4 w-4" />
                            </span>
                            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Productos</h2>
                            <span className="rounded-full bg-blue-50 px-1.5 text-[11px] font-medium text-blue-700 tabular-nums ring-1 ring-blue-200 ring-inset dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/20">
                                {venta.detalles.length}
                            </span>
                            <span className="ml-auto text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                Peso total {formatearPesoKg(pesoTotal)}
                            </span>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                                <thead className="bg-blue-50/80 dark:bg-[#0e1620]">
                                    <tr className="text-[11px] tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                        <th className="h-9 px-4 text-left font-medium">Producto</th>
                                        <th className="h-9 px-3 text-left font-medium">Unidad</th>
                                        <th className="h-9 px-3 text-right font-medium">Cant.</th>
                                        <th className="h-9 px-3 text-right font-medium">P. unit.</th>
                                        <th className="h-9 px-3 text-right font-medium">Peso</th>
                                        <th className="h-9 px-4 text-right font-medium">Subtotal</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {venta.detalles.map((detalle) => {
                                        const producto = productoDe(detalle);
                                        const esCombo = producto?.es_combo === true;
                                        const comboItems = producto?.combo_items || [];
                                        const imagen = imagenDe(producto?.imagenes);
                                        const pesoLinea = Number(detalle.cantidad || 0) * Number(producto?.peso || 0);
                                        return (
                                            <React.Fragment key={detalle.id}>
                                                <tr className="hover:bg-blue-50/40 dark:hover:bg-white/[0.03]">
                                                    <td className="px-4 py-2">
                                                        <div className="flex items-center gap-3">
                                                            {imagen ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => window.open(imagen.url, '_blank')}
                                                                    className="h-9 w-9 shrink-0 overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
                                                                >
                                                                    <img
                                                                        src={imagen.url}
                                                                        alt={producto.nombre}
                                                                        className="h-full w-full object-cover"
                                                                    />
                                                                </button>
                                                            ) : (
                                                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-100 dark:bg-slate-800">
                                                                    <Package className="h-4 w-4 text-slate-400" />
                                                                </div>
                                                            )}
                                                            <div className="min-w-0">
                                                                <a
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    href={`/productos/${producto.id}/edit`}
                                                                    className="line-clamp-2 font-medium text-blue-700 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                                                >
                                                                    {producto.nombre}
                                                                </a>
                                                                <div className="flex flex-wrap gap-x-2 text-[11px] text-slate-400 dark:text-slate-500">
                                                                    <span className="tabular-nums">#{producto.id}</span>
                                                                    {producto.sku && <span>{producto.sku}</span>}
                                                                    {producto.marca?.nombre && <span>{producto.marca.nombre}</span>}
                                                                    {esCombo && (
                                                                        <span className="font-medium text-violet-600 dark:text-violet-400">
                                                                            Combo
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{producto.unidad?.nombre || '—'}</td>
                                                    <td className="px-3 py-2 text-right font-medium text-slate-900 tabular-nums dark:text-white">
                                                        {fmtCant(detalle.cantidad)}
                                                    </td>
                                                    <td className="px-3 py-2 text-right whitespace-nowrap text-slate-600 tabular-nums dark:text-slate-300">
                                                        {bs(detalle.precio_unitario)}
                                                    </td>
                                                    <td className="px-3 py-2 text-right whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400">
                                                        {formatearPesoKg(pesoLinea)}
                                                    </td>
                                                    <td className="px-4 py-2 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums dark:text-white">
                                                        {bs(detalle.subtotal)}
                                                    </td>
                                                </tr>
                                                {esCombo &&
                                                    comboItems.map((item, idx) => {
                                                        const cantidadTotal = (item.cantidad || 0) * Number(detalle.cantidad || 1);
                                                        const precio =
                                                            item.precio_unitario && item.precio_unitario > 0
                                                                ? item.precio_unitario
                                                                : item.producto?.precio_venta || 0;
                                                        return (
                                                            <tr
                                                                key={`${detalle.id}-item-${idx}`}
                                                                className="bg-blue-50/30 text-slate-500 dark:bg-white/[0.02] dark:text-slate-400"
                                                            >
                                                                <td className="py-1.5 pr-4 pl-16">
                                                                    <span className="mr-1.5 text-slate-300 dark:text-slate-600">└</span>
                                                                    {item.producto ? (
                                                                        <a
                                                                            target="_blank"
                                                                            rel="noopener noreferrer"
                                                                            href={`/productos/${item.producto.id}/edit`}
                                                                            className="text-blue-700 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                                                        >
                                                                            {item.producto.nombre}
                                                                        </a>
                                                                    ) : (
                                                                        `Producto #${item.producto_id}`
                                                                    )}
                                                                </td>
                                                                <td className="px-3 py-1.5">{item.producto?.sku || ''}</td>
                                                                <td className="px-3 py-1.5 text-right tabular-nums">{fmtCant(cantidadTotal)}</td>
                                                                <td className="px-3 py-1.5 text-right tabular-nums">{bs(precio)}</td>
                                                                <td />
                                                                <td className="px-4 py-1.5 text-right tabular-nums">{bs(cantidadTotal * precio)}</td>
                                                            </tr>
                                                        );
                                                    })}
                                            </React.Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {/* Columna lateral */}
                    <div className="flex flex-col gap-4 lg:col-span-4">
                        <section className={CARD}>
                            <div className={CARD_HEAD}>
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600/10 text-indigo-700 ring-1 ring-indigo-600/20 ring-inset dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-400/25">
                                    <Receipt className="h-4 w-4" />
                                </span>
                                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Resumen</h2>
                            </div>
                            <dl className="space-y-2 px-4 py-3 text-sm">
                                <div className="flex justify-between">
                                    <dt className="text-slate-500 dark:text-slate-400">Subtotal</dt>
                                    <dd className="text-slate-900 tabular-nums dark:text-white">{bs(venta.subtotal)}</dd>
                                </div>
                                {Number(venta.descuento) > 0 && (
                                    <div className="flex justify-between">
                                        <dt className="text-slate-500 dark:text-slate-400">Descuento</dt>
                                        <dd className="text-rose-600 tabular-nums dark:text-rose-400">−{bs(venta.descuento)}</dd>
                                    </div>
                                )}
                                <div className="flex items-baseline justify-between border-t border-blue-100 pt-2 dark:border-white/[0.07]">
                                    <dt className="font-medium text-slate-900 dark:text-white">Total</dt>
                                    <dd className="text-lg font-semibold text-blue-700 tabular-nums dark:text-blue-300">{bs(venta.total)}</dd>
                                </div>
                            </dl>
                            {((venta.detalles_pago_venta && venta.detalles_pago_venta.length > 0) || Number(venta.monto_pagado) > 0) && (
                                <div className="border-t border-slate-200 px-4 py-3 dark:border-slate-800">
                                    <div className={`${EYEBROW} mb-2`}>Pagos</div>
                                    <ul className="space-y-1.5 text-sm">
                                        {(venta.detalles_pago_venta || []).map((p) => (
                                            <li key={p.id} className="flex justify-between">
                                                <span className="text-slate-600 dark:text-slate-300">{p.tipo_pago?.nombre || '—'}</span>
                                                <span className="font-medium text-slate-900 tabular-nums dark:text-white">{bs(p.monto)}</span>
                                            </li>
                                        ))}
                                        {Number(venta.monto_pagado) > 0 && (
                                            <li className="flex justify-between rounded-md bg-emerald-50 px-2 py-1 dark:bg-emerald-950/30">
                                                <span className="text-emerald-700 dark:text-emerald-300">Monto pagado</span>
                                                <span className="font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                                                    {bs(venta.monto_pagado)}
                                                </span>
                                            </li>
                                        )}
                                    </ul>
                                </div>
                            )}
                        </section>

                        {cxc && (
                            <section className={CARD}>
                                <div className={CARD_HEAD}>
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-600/10 text-sky-700 ring-1 ring-sky-600/20 ring-inset dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-400/25">
                                        <CreditCard className="h-4 w-4" />
                                    </span>
                                    <a
                                        href={`/ventas/cuentas-por-cobrar/${cxc.id}/show`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-sm font-semibold text-blue-700 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                        title="Abrir cuenta por cobrar en una pestaña nueva"
                                    >
                                        Cuenta por cobrar <span className="font-normal text-slate-400 tabular-nums">#{cxc.id}</span>
                                        <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
                                    </a>
                                    <span
                                        className={`ml-auto inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tonoCxc[estadoCxc] ?? tonoNeutro}`}
                                    >
                                        {etiquetaCxc[estadoCxc] ?? cxc.estado}
                                    </span>
                                </div>
                                <dl className="grid grid-cols-2 gap-2 p-3 text-sm">
                                    <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-white/[0.07] dark:bg-[#0f141b]">
                                        <dt className={EYEBROW}>Monto original</dt>
                                        <dd className="mt-1 font-medium text-slate-900 tabular-nums dark:text-white">{bs(cxc.monto_original)}</dd>
                                    </div>
                                    <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-white/[0.07] dark:bg-[#0f141b]">
                                        <dt className={EYEBROW}>Saldo pendiente</dt>
                                        <dd
                                            className={`mt-1 font-semibold tabular-nums ${
                                                parseFloat(cxc.saldo_pendiente) > 0
                                                    ? 'text-rose-600 dark:text-rose-400'
                                                    : 'text-emerald-600 dark:text-emerald-400'
                                            }`}
                                        >
                                            {bs(cxc.saldo_pendiente)}
                                        </dd>
                                    </div>
                                    {cxc.fecha_vencimiento && (
                                        <div className="col-span-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-white/[0.07] dark:bg-[#0f141b]">
                                            <dt className={EYEBROW}>Vencimiento</dt>
                                            <dd
                                                className={`mt-1 tabular-nums ${cxc.dias_vencido > 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}
                                            >
                                                {fmtDia(cxc.fecha_vencimiento)}
                                                {cxc.dias_vencido > 0 && <span className="ml-1 text-xs">· {cxc.dias_vencido} días vencida</span>}
                                            </dd>
                                        </div>
                                    )}
                                </dl>
                                <div className="border-t border-slate-200 px-4 py-2.5 dark:border-slate-800">
                                    <a
                                        href={`/ventas/cuentas-por-cobrar/${cxc.id}/show`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-blue-300"
                                    >
                                        Ver cuenta y pagos <ArrowUpRight className="h-3.5 w-3.5" />
                                    </a>
                                </div>
                                {cxc.observaciones && (
                                    <p className="border-t border-slate-200 px-4 py-3 text-xs whitespace-pre-wrap text-slate-600 dark:border-slate-800 dark:text-slate-300">
                                        {cxc.observaciones}
                                    </p>
                                )}
                            </section>
                        )}

                        {venta.observaciones && (
                            <section className={CARD}>
                                <div className={CARD_HEAD}>
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-600/10 text-amber-700 ring-1 ring-amber-600/20 ring-inset dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/25">
                                        <StickyNote className="h-4 w-4" />
                                    </span>
                                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Observaciones</h2>
                                </div>
                                <p className="px-4 py-3 text-sm break-words whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                                    {venta.observaciones}
                                </p>
                            </section>
                        )}
                    </div>
                </div>

                {/* Préstamos relacionados (y registrar uno si la venta lleva canastillas/envases) */}
                {(venta.tiene_prestables || (venta.prestamos_cliente?.length ?? 0) > 0 || (venta.prestamos_evento?.length ?? 0) > 0) && (
                    <section className={CARD}>
                        <div className={CARD_HEAD}>
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-600/10 text-violet-700 ring-1 ring-violet-600/20 ring-inset dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25">
                                <Link2 className="h-4 w-4" />
                            </span>
                            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Préstamos relacionados</h2>
                            {/* Con un préstamo vigente o ya devuelto no se ofrece otro; si se canceló, sí */}
                            {venta.tiene_prestables &&
                                !esAnulada &&
                                ![...(venta.prestamos_cliente ?? []), ...(venta.prestamos_evento ?? [])].some((p) => p.estado !== 'CANCELADO') && (
                                    <a
                                        href={urlRegistrarPrestamo(venta.id, venta.cliente_id ?? venta.cliente?.id)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="ml-auto inline-flex items-center gap-1 rounded-lg border border-violet-300 px-2.5 py-1 text-xs font-medium text-violet-700 transition hover:bg-violet-50 dark:border-violet-700 dark:text-violet-300 dark:hover:bg-violet-950/40"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Registrar préstamo
                                    </a>
                                )}
                        </div>
                        {(venta.prestamos_cliente?.length ?? 0) === 0 && (venta.prestamos_evento?.length ?? 0) === 0 && (
                            <p className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                                Esta venta lleva canastillas/envases y no tiene préstamos. Regístralo si el cliente no devolvió todos los vacíos.
                            </p>
                        )}
                        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                            {[
                                ...(venta.prestamos_cliente || []).map((p) => ({
                                    clave: `pc-${p.id}`,
                                    href: `/prestamos/clientes/${p.id}`,
                                    titulo: `Préstamo #${p.id}`,
                                    detalle: p.cliente_nombre,
                                    tipo: 'Cliente',
                                    ...p,
                                })),
                                ...(venta.prestamos_evento || []).map((p) => ({
                                    clave: `pe-${p.id}`,
                                    href: `/prestamos/eventos/${p.id}`,
                                    titulo: `Préstamo #${p.id}`,
                                    detalle: p.nombre_evento || 'Evento',
                                    tipo: 'Evento',
                                    ...p,
                                })),
                            ].map((p) => (
                                <li key={p.clave}>
                                    <a
                                        href={p.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-xs transition hover:bg-blue-50/40 dark:hover:bg-white/[0.03]"
                                    >
                                        <span className="w-14 text-[11px] text-slate-400 uppercase">{p.tipo}</span>
                                        <span className="font-semibold text-slate-900 tabular-nums dark:text-white">{p.titulo}</span>
                                        <span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300">{p.detalle}</span>
                                        <span className="text-slate-500 tabular-nums dark:text-slate-400">
                                            {fmtDia(p.fecha_prestamo)} → {fmtDia(p.fecha_esperada_devolucion)}
                                        </span>
                                        <span
                                            className={`inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                                                p.estado === 'COMPLETAMENTE_DEVUELTO'
                                                    ? tonoEstado.APROBADO
                                                    : p.estado === 'VENCIDO' || p.estado === 'ANULADO'
                                                      ? tonoEstado.ANULADO
                                                      : p.estado === 'ACTIVO' || p.estado === 'PARCIALMENTE_DEVUELTO'
                                                        ? tonoCxc.PARCIAL
                                                        : tonoNeutro
                                            }`}
                                        >
                                            {nombreEstadoPrestamo(p.estado)}
                                        </span>
                                        <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                {/* Confirmación de entrega */}
                {confirmacionEntrega && (
                    <section className={CARD}>
                        <div className={`${CARD_HEAD} flex-wrap`}>
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600/10 text-emerald-700 ring-1 ring-emerald-600/20 ring-inset dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25">
                                <ClipboardCheck className="h-4 w-4" />
                            </span>
                            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Confirmación de entrega</h2>
                            {confirmacionEntrega.tipo_confirmacion && (
                                <span
                                    className={`inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                                        confirmacionEntrega.tipo_confirmacion === 'COMPLETA' ? tonoEstado.APROBADO : tonoEstado.PENDIENTE
                                    }`}
                                >
                                    {String(confirmacionEntrega.tipo_confirmacion)
                                        .replace(/_/g, ' ')
                                        .toLowerCase()
                                        .replace(/^\w/, (c) => c.toUpperCase())}
                                </span>
                            )}
                            <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
                                {confirmacionEntrega.confirmado_por?.name && <>Por {confirmacionEntrega.confirmado_por.name}</>}
                                {confirmacionEntrega.confirmado_en && (
                                    <>
                                        {' · '}
                                        {fmtDia(confirmacionEntrega.confirmado_en)} {fmtHora(confirmacionEntrega.confirmado_en)}
                                    </>
                                )}
                            </span>
                            {venta.confirmaciones && venta.confirmaciones.length > 1 && (
                                <button type="button" className={BTN} onClick={() => setShowConfirmacionesModal(true)}>
                                    Ver las {venta.confirmaciones.length}
                                </button>
                            )}
                        </div>

                        <div className="grid gap-4 p-4 lg:grid-cols-2">
                            {(pagosEntrega.length > 0 || confirmacionEntrega.total_dinero_recibido || confirmacionEntrega.monto_pendiente) && (
                                <div>
                                    <div className={`${EYEBROW} mb-2`}>Cobro en la entrega</div>
                                    <ul className="space-y-1.5 text-sm">
                                        {pagosEntrega.map((p, i) => (
                                            <li key={i} className="flex justify-between">
                                                <span className="text-slate-600 dark:text-slate-300">{p.tipo_pago_nombre || 'Desconocido'}</span>
                                                <span className="font-medium text-slate-900 tabular-nums dark:text-white">{bs(p.monto)}</span>
                                            </li>
                                        ))}
                                        {Number(confirmacionEntrega.total_dinero_recibido) > 0 && (
                                            <li className="flex justify-between rounded-md bg-emerald-50 px-2 py-1 dark:bg-emerald-950/30">
                                                <span className="text-emerald-700 dark:text-emerald-300">Recibido</span>
                                                <span className="font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                                                    {bs(confirmacionEntrega.total_dinero_recibido)}
                                                </span>
                                            </li>
                                        )}
                                        {Number(confirmacionEntrega.monto_pendiente) > 0 && (
                                            <li className="flex justify-between rounded-md bg-amber-50 px-2 py-1 dark:bg-amber-950/30">
                                                <span className="text-amber-700 dark:text-amber-300">Saldo pendiente</span>
                                                <span className="font-semibold text-amber-700 tabular-nums dark:text-amber-300">
                                                    {bs(confirmacionEntrega.monto_pendiente)}
                                                </span>
                                            </li>
                                        )}
                                    </ul>
                                </div>
                            )}

                            {devueltos.length > 0 && (
                                <div>
                                    <div className={`${EYEBROW} mb-2`}>Productos devueltos ({devueltos.length})</div>
                                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs dark:divide-slate-800 dark:border-slate-800">
                                        {devueltos.map((d, i) => (
                                            <li key={i} className="flex items-center justify-between gap-2 px-3 py-2">
                                                <span className="min-w-0 truncate text-slate-700 dark:text-slate-200">
                                                    {d.producto_nombre || 'Producto desconocido'}
                                                    <span className="ml-1 text-slate-400 tabular-nums">× {d.cantidad}</span>
                                                </span>
                                                <span className="font-medium text-slate-900 tabular-nums dark:text-white">{bs(d.subtotal)}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {confirmacionEntrega.observaciones_logistica && (
                                <div className="lg:col-span-2">
                                    <div className={`${EYEBROW} mb-1`}>Observaciones de logística</div>
                                    <p className="text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                                        {confirmacionEntrega.observaciones_logistica}
                                    </p>
                                </div>
                            )}

                            {evidencias.length > 0 && (
                                <div className="lg:col-span-2">
                                    <div className={`${EYEBROW} mb-2`}>Evidencia ({evidencias.length})</div>
                                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                                        {evidencias.map((e) => (
                                            <button
                                                key={e.url}
                                                type="button"
                                                onClick={() => window.open(e.url, '_blank')}
                                                className="group relative aspect-square overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
                                            >
                                                <img
                                                    src={e.url}
                                                    alt={e.etiqueta}
                                                    className="h-full w-full object-cover transition group-hover:scale-105"
                                                />
                                                <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
                                                    {e.etiqueta}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </section>
                )}
            </div>

            {/* Modal de anulación */}
            <AnularVentaModal
                isOpen={anularModal.isOpen}
                onClose={() => setAnularModal({ isOpen: false })}
                ventaNumero={venta.numero}
                onConfirm={handleAnularVenta}
                isLoading={isAnulando}
                duplicarDespues={anularModal.duplicarDespues}
            />

            {/* Modal de exportación/impresión */}
            <OutputSelectionModal
                isOpen={outputModal}
                onClose={() => {
                    setOutputModal(false);
                    setModoReporte('');
                }}
                documentoId={venta.id}
                tipoDocumento="venta"
                documentoInfo={{
                    numero: venta.numero,
                    fecha: venta.fecha ? new Date(venta.fecha).toLocaleDateString('es-ES') : undefined,
                    monto: venta.total,
                }}
                // ✅ NUEVO (2026-06-02): Modo de reporte para filtrar formatos
                modoReporte={modoReporte}
            />

            {/* ✅ Modal de Confirmación de Entrega DEPRECADO */}
            <ConfirmacionEntregaModal
                isOpen={confirmacionEntregaModal.isOpen}
                entrega={venta.entregaConfirmacion}
                ventaNumero={venta.numero}
                onClose={() => setConfirmacionEntregaModal({ isOpen: false })}
            />

            {/* ✅ NUEVO: Modal de Ubicación de Entrega con Mapa Mejorado */}
            <UbicacionesMultiplesModal
                isOpen={showMapaUbicacion}
                onClose={() => setShowMapaUbicacion(false)}
                ubicaciones={
                    venta.direccion_cliente
                        ? [
                              {
                                  id: venta.direccion_cliente.id,
                                  venta_id: venta.id,
                                  venta_numero: venta.numero,
                                  cliente_nombre: venta.cliente?.nombre || 'Cliente desconocido',
                                  cliente_telefono: venta.cliente?.telefono,
                                  cliente_foto: venta.cliente?.foto_perfil ? `/storage/${venta.cliente.foto_perfil}` : undefined,
                                  direccion: venta.direccion_cliente.direccion || 'Sin dirección',
                                  observaciones: venta.direccion_cliente.observaciones,
                                  latitud: venta.direccion_cliente.latitud,
                                  longitud: venta.direccion_cliente.longitud,
                                  estado: venta.estado_documento?.nombre,
                                  tipo_entrega: venta.confirmacion_entrega?.tipo_entrega || 'COMPLETA',
                                  confirmacion_entrega: venta.confirmacion_entrega
                                      ? {
                                            tipo_confirmacion: venta.confirmacion_entrega.tipo_confirmacion,
                                            total_dinero_recibido: venta.confirmacion_entrega.total_dinero_recibido,
                                            monto_pendiente: venta.confirmacion_entrega.monto_pendiente,
                                            confirmado_en: venta.confirmacion_entrega.confirmado_en,
                                        }
                                      : undefined,
                              },
                          ]
                        : []
                }
                titulo={`Ubicación de Entrega - Venta ${venta.numero}`}
            />

            {/* ✅ Modal de Confirmaciones de Entrega */}
            <ConfirmacionesModal
                open={showConfirmacionesModal}
                onOpenChange={setShowConfirmacionesModal}
                confirmaciones={venta.confirmaciones}
                venta={venta}
                onConfirmacionDeleted={() => window.location.reload()}
            />
            {/* ✅ Modal de Registrar Confirmación de Entrega */}
            <RegistrarConfirmacionModal
                isOpen={showRegistrarConfirmacionModal}
                ventaId={venta.id}
                ventaNumero={venta.numero}
                entregaId={venta.entrega?.id}
                politicaPago={esVentaCredito ? 'CREDITO' : tipoPagoVenta?.codigo || ''}
                detalles={venta.detalles}
                onClose={() => setShowRegistrarConfirmacionModal(false)}
                onSuccess={() => {
                    // Recargar la página para mostrar la nueva confirmación
                    setTimeout(() => window.location.reload(), 500);
                }}
            />

            {/* ✅ Modal de Imagen Ampliada del Cliente */}
            <Dialog open={showImagenModal} onOpenChange={setShowImagenModal}>
                <DialogContent className="h-screen w-screen max-w-full rounded-none p-0">
                    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black">
                        {venta.cliente.foto_perfil && (
                            <img
                                src={`/storage/${venta.cliente.foto_perfil}`}
                                alt={venta.cliente.nombre}
                                className="max-h-full max-w-full object-contain"
                            />
                        )}
                        <div className="absolute top-4 right-4 left-4 flex items-center justify-between">
                            <div className="rounded-lg bg-black/70 px-3 py-2 text-white">
                                <p className="font-semibold">{venta.cliente.nombre}</p>
                                {venta.cliente.telefono && <p className="text-xs opacity-90">{venta.cliente.telefono}</p>}
                            </div>
                            <button
                                onClick={() => setShowImagenModal(false)}
                                className="rounded-full bg-black/70 p-2 text-white transition-colors hover:bg-black"
                                title="Cerrar"
                            >
                                ✕
                            </button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {/* ✅ Modal de Actualizar Estado Logístico */}
            <ActualizarEstadoLogisticoModal
                isOpen={showActualizarEstadoModal}
                onClose={() => setShowActualizarEstadoModal(false)}
                venta={venta}
                onSuccess={() => {
                    setShowActualizarEstadoModal(false);
                    setTimeout(() => window.location.reload(), 500);
                }}
            />
        </AppLayout>
    );
}
