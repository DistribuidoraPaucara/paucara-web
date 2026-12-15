import type { Entrega, EstadoEntregaVenta, VentaEntrega } from '@/domain/entities/entregas';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/presentation/components/ui/dropdown-menu';
import ActualizarEstadoLogisticoModal from '@/presentation/components/ventas/ActualizarEstadoLogisticoModal';
import { ConfirmacionesModal } from '@/presentation/components/ventas/ConfirmacionesModal';
import QuitarVentaDeEntregaModal from '@/presentation/components/ventas/QuitarVentaDeEntregaModal';
import RegistrarConfirmacionModal from '@/presentation/components/ventas/RegistrarConfirmacionModal';
import { Link } from '@inertiajs/react';
import {
    ChevronDown,
    ChevronRight,
    ChevronUp,
    ChevronsUpDown,
    Eye,
    History,
    MinusCircle,
    MoreHorizontal,
    Navigation,
    Plus,
    RefreshCw,
    ShoppingCart,
} from 'lucide-react';
import React, { useState, type ReactNode } from 'react';
import { ReasignarVentaModal } from './ReasignarVentaModal';

interface DesglosePago {
    tipo_pago_id: number;
    tipo_pago_nombre: string;
    monto: number;
    referencia?: string;
}

interface VentasEntregaSectionProps {
    entrega?: Entrega;
    ventas: VentaEntrega[];
    totalVentas?: number;
    onCorregirPago?: (ventaId: number, ventaNumero: string, ventaTotal: number, desglose: DesglosePago[]) => void;
    onConfirmarEntrega?: (venta: VentaEntrega) => void;
}

/* ── Tokens ───────────────────────────────────────────────────── */
const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TH = 'px-3 py-2.5 text-left text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TD = 'px-3 py-2.5 align-top';

type Tono = 'emerald' | 'amber' | 'sky' | 'violet' | 'rose' | 'slate';
const PILL: Record<Tono, string> = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    amber: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    sky: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30',
    violet: 'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/30',
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
    slate: 'bg-slate-50 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300 dark:ring-slate-400/30',
};

function Pill({ tono, children, title }: { tono: Tono; children: ReactNode; title?: string }) {
    return (
        <span
            title={title}
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap ring-1 ring-inset ${PILL[tono]}`}
        >
            {children}
        </span>
    );
}

const TONO_UNIDADES: Record<EstadoEntregaVenta, string> = {
    ENTREGADO: 'text-emerald-600 dark:text-emerald-400',
    PARCIAL: 'text-amber-600 dark:text-amber-400',
    NO_ENTREGADO: 'text-rose-600 dark:text-rose-400',
    PENDIENTE: 'text-slate-500 dark:text-slate-400',
    POR_REVISAR: 'text-violet-600 dark:text-violet-400',
};

const BARRA_UNIDADES: Record<EstadoEntregaVenta, string> = {
    ENTREGADO: 'bg-emerald-500',
    PARCIAL: 'bg-amber-500',
    NO_ENTREGADO: 'bg-rose-500',
    PENDIENTE: 'bg-slate-300 dark:bg-slate-600',
    POR_REVISAR: 'bg-violet-500',
};

const NOMBRE_ESTADO_UNIDADES: Record<EstadoEntregaVenta, string> = {
    ENTREGADO: 'Entregado completo',
    PARCIAL: 'Devolución parcial',
    NO_ENTREGADO: 'No entregado',
    PENDIENTE: 'Sin confirmar',
    POR_REVISAR: 'Devolución que no cuadra con lo vendido: revisar',
};

const ESTADO_DOCUMENTO: Record<string, { tono: Tono; nombre: string }> = {
    BORRADOR: { tono: 'slate', nombre: 'Borrador' },
    PENDIENTE: { tono: 'amber', nombre: 'Pendiente' },
    APROBADO: { tono: 'emerald', nombre: 'Aprobado' },
    FACTURADO: { tono: 'sky', nombre: 'Facturado' },
    ANULADO: { tono: 'rose', nombre: 'Anulado' },
    CANCELADO: { tono: 'rose', nombre: 'Cancelado' },
};

function tonoLogistica(codigo?: string | null): Tono {
    const c = (codigo ?? '').toUpperCase();
    if (c.includes('ENTREGAD')) return 'emerald';
    if (/CANCEL|ANUL|RECHAZ|NOVEDAD|FALL|NO_ENTREG|PROBLEM/.test(c)) return 'rose';
    if (/TRANSITO|CAMINO|RUTA|LLEGO/.test(c)) return 'violet';
    if (/LISTO|PROGRAM|ASIGN/.test(c)) return 'sky';
    if (/CARGA|PREPAR|PENDIENTE/.test(c)) return 'amber';
    return 'slate';
}

const TIPO_CONFIRMACION: Record<string, { tono: Tono; nombre: string }> = {
    COMPLETA: { tono: 'emerald', nombre: 'Completa' },
    DEVOLUCION_PARCIAL: { tono: 'amber', nombre: 'Devolución parcial' },
    RECHAZADO: { tono: 'rose', nombre: 'Rechazado' },
    CLIENTE_CERRADO: { tono: 'rose', nombre: 'Cliente cerrado' },
};

const tipoConfirmacion = (codigo?: string | null) =>
    TIPO_CONFIRMACION[codigo ?? ''] ?? { tono: 'slate' as Tono, nombre: (codigo ?? 'N/A').replace(/_/g, ' ').toLowerCase() };

// Punto de color por medio de pago: efectivo (esmeralda), QR/transferencia (azul), crédito (violeta)
const puntoPago = (nombre?: string | null) => {
    const n = (nombre ?? '').toUpperCase();
    if (n.includes('EFECTIVO')) return 'bg-emerald-500';
    if (/QR|TRANSF/.test(n)) return 'bg-blue-500';
    if (n.includes('CREDIT') || n.includes('CRÉDIT')) return 'bg-violet-500';
    return 'bg-slate-400';
};
const NUM = 'font-mono tracking-tight tabular-nums';

const bs = (n: number) => `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const IMG_FALLBACK =
    'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 w=%22200%22 h=%22200%22%3E%3Crect fill=%22%23e5e7eb%22 width=%22200%22 height=%22200%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 text-anchor=%22middle%22 dy=%22.3em%22 fill=%22%23999%22 font-size=%2212%22%3ENo disponible%3C/text%3E%3C/svg%3E';

function Bloque({ titulo, children, className = '' }: { titulo: string; children: ReactNode; className?: string }) {
    return (
        <div className={`rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900 ${className}`}>
            <p className={`${EYEBROW} mb-2`}>{titulo}</p>
            {children}
        </div>
    );
}

/** Detalle de la última confirmación de entrega de una venta. */
function DetalleConfirmacion({ confirmacion }: { confirmacion: any }) {
    if (!confirmacion) {
        return (
            <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                Todavía no hay confirmación de entrega registrada para esta venta.
            </p>
        );
    }

    const tipo = tipoConfirmacion(confirmacion.tipo_confirmacion);
    const esCredito = confirmacion.venta?.tipo_pago?.codigo === 'CREDITO';
    const muestraDinero = ['COMPLETA', 'DEVOLUCION_PARCIAL'].includes(confirmacion.tipo_confirmacion) && !esCredito;
    const pendiente = Number(confirmacion.monto_pendiente || 0);
    const pagos: any[] = Array.isArray(confirmacion.desglose_pagos) ? confirmacion.desglose_pagos : [];
    const devueltos: any[] =
        confirmacion.tipo_confirmacion === 'DEVOLUCION_PARCIAL' && Array.isArray(confirmacion.productos_devueltos)
            ? confirmacion.productos_devueltos
            : [];
    const fotos: string[] = Array.isArray(confirmacion.fotos) ? confirmacion.fotos : [];

    return (
        <div className="space-y-3">
            {/* Encabezado */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Confirmación de entrega</span>
                <Pill tono={tipo.tono}>{tipo.nombre}</Pill>
                {confirmacion.confirmado_en && (
                    <span className="text-[13px] text-slate-500 dark:text-slate-400">
                        {new Date(confirmacion.confirmado_en).toLocaleString('es-BO', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                        })}
                    </span>
                )}
                {confirmacion.confirmado_por?.name && (
                    <span className="text-[13px] text-slate-500 dark:text-slate-400">
                        por <span className="font-medium text-slate-700 dark:text-slate-300">{confirmacion.confirmado_por.name}</span>
                    </span>
                )}
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {(muestraDinero || (pendiente > 0 && !esCredito)) && (
                    <Bloque titulo="Cobro">
                        <div className="flex flex-wrap gap-x-6 gap-y-2">
                            {muestraDinero && (
                                <div>
                                    <p className="text-[12px] text-slate-500 dark:text-slate-400">Dinero recibido</p>
                                    <p className="text-base font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                        {bs(confirmacion.total_dinero_recibido)}
                                    </p>
                                </div>
                            )}
                            {pendiente > 0 && !esCredito && (
                                <div>
                                    <p className="text-[12px] text-slate-500 dark:text-slate-400">Monto pendiente</p>
                                    <p className="text-base font-semibold text-rose-600 tabular-nums dark:text-rose-400">{bs(pendiente)}</p>
                                </div>
                            )}
                        </div>
                    </Bloque>
                )}

                {pagos.length > 0 && (
                    <Bloque titulo="Pagos por tipo">
                        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                            {pagos.map((pago, idx) => (
                                <li key={idx} className="flex items-baseline justify-between gap-3 py-1.5 text-sm first:pt-0 last:pb-0">
                                    <span className="min-w-0 text-slate-600 dark:text-slate-300">
                                        {pago.tipo_pago_nombre}
                                        {pago.referencia && <span className="ml-1 text-[12px] text-slate-400">({pago.referencia})</span>}
                                    </span>
                                    <span className="font-medium text-slate-900 tabular-nums dark:text-slate-100">{bs(pago.monto)}</span>
                                </li>
                            ))}
                        </ul>
                    </Bloque>
                )}

                {confirmacion.observaciones_logistica && (
                    <Bloque titulo="Observaciones">
                        <p className="text-sm whitespace-pre-line text-slate-700 dark:text-slate-300">{confirmacion.observaciones_logistica}</p>
                    </Bloque>
                )}

                {devueltos.length > 0 && (
                    <Bloque titulo={`Productos devueltos (${devueltos.length})`} className="md:col-span-2 xl:col-span-3">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-[12px] text-slate-500 dark:text-slate-400">
                                    <th className="pb-1 text-left font-medium">Producto</th>
                                    <th className="pb-1 text-right font-medium">Cant.</th>
                                    <th className="pb-1 text-right font-medium">P. unit.</th>
                                    <th className="pb-1 text-right font-medium">Subtotal</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {devueltos.map((prod, idx) => (
                                    <tr key={idx}>
                                        <td className="py-1.5 text-slate-800 dark:text-slate-200">{prod.producto_nombre}</td>
                                        <td className="py-1.5 text-right font-medium text-amber-700 tabular-nums dark:text-amber-400">
                                            -{prod.cantidad}
                                        </td>
                                        <td className="py-1.5 text-right text-slate-600 tabular-nums dark:text-slate-400">
                                            {bs(prod.precio_unitario)}
                                        </td>
                                        <td className="py-1.5 text-right text-slate-800 tabular-nums dark:text-slate-200">{bs(prod.subtotal)}</td>
                                    </tr>
                                ))}
                            </tbody>
                            {confirmacion.monto_devuelto && (
                                <tfoot>
                                    <tr className="border-t border-slate-200 dark:border-slate-700">
                                        <td colSpan={3} className="pt-1.5 text-right font-medium text-slate-600 dark:text-slate-300">
                                            Total devuelto
                                        </td>
                                        <td className="pt-1.5 text-right font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                            {bs(confirmacion.monto_devuelto)}
                                        </td>
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                    </Bloque>
                )}

                {fotos.length > 0 && (
                    <Bloque titulo={`Fotos de entrega (${fotos.length})`} className="md:col-span-2 xl:col-span-3">
                        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
                            {fotos.map((foto, idx) => (
                                <a
                                    key={idx}
                                    href={foto}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="group relative aspect-square overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
                                >
                                    <img
                                        src={foto}
                                        alt={`Foto ${idx + 1}`}
                                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                        onError={(e) => {
                                            (e.target as HTMLImageElement).src = IMG_FALLBACK;
                                        }}
                                    />
                                </a>
                            ))}
                        </div>
                    </Bloque>
                )}
            </div>
        </div>
    );
}

type CampoOrden = 'id' | 'cliente' | 'monto' | 'estado' | 'logistica' | 'confirmacion' | 'cobrado' | 'unidades' | 'peso';

export default function VentasEntregaSection({ entrega, ventas }: VentasEntregaSectionProps) {
    const [expandedVentaId, setExpandedVentaId] = useState<number | null>(null);
    const [reasignarModalOpen, setReasignarModalOpen] = useState(false);
    const [ventaAReasignar, setVentaAReasignar] = useState<VentaEntrega | undefined>(undefined);
    const [showConfirmacionesModal, setShowConfirmacionesModal] = useState(false);
    const [ventaSeleccionadaModal, setVentaSeleccionadaModal] = useState<VentaEntrega | null>(null);
    const [showRegistrarConfirmacionModal, setShowRegistrarConfirmacionModal] = useState(false);
    const [showActualizarEstadoModal, setShowActualizarEstadoModal] = useState(false);
    const [ventaActualizarEstado, setVentaActualizarEstado] = useState<VentaEntrega | null>(null);
    const [showQuitarVentaModal, setShowQuitarVentaModal] = useState(false);
    const [ventaAQuitar, setVentaAQuitar] = useState<VentaEntrega | null>(null);
    // Orden de la tabla (en el navegador: las ventas ya están cargadas)
    const [orden, setOrden] = useState<{ campo: CampoOrden; dir: 'asc' | 'desc' } | null>(null);

    // Última confirmación de una venta
    const obtenerConfirmacionVenta = (ventaId: number) => entrega?.confirmacionesVentas?.find((c: any) => c.venta_id === ventaId) ?? null;

    // Todas las confirmaciones de una venta
    const obtenerTodasConfirmacionesVenta = (ventaId: number) => entrega?.confirmacionesVentas?.filter((c: any) => c.venta_id === ventaId) ?? [];

    if (!ventas || ventas.length === 0) {
        return (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-10 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                <ShoppingCart className="h-4 w-4" /> No hay ventas asociadas a esta entrega
            </div>
        );
    }

    const cantidadExcluidas = entrega?.totales?.cantidad_excluidas ?? 0;
    const ventasVigentes = ventas.filter((v) => v.es_vigente !== false);
    const montoTotal = ventasVigentes.reduce((s, v) => s + (Number(v.subtotal) || 0), 0);
    const pesoTotal = ventasVigentes.reduce((s, v) => s + (Number(v.peso_total_estimado) || 0), 0);
    const unidadesVendidas = ventasVigentes.reduce((s, v) => s + (Number(v.unidades?.vendidas) || 0), 0);
    const unidadesEntregadas = ventasVigentes.reduce((s, v) => s + (Number(v.unidades?.entregadas) || 0), 0);

    // Valor de cada venta para ordenar
    const valorOrden = (v: VentaEntrega, campo: CampoOrden): string | number => {
        switch (campo) {
            case 'id':
                return Number(v.id);
            case 'cliente':
                return (v.cliente?.nombre || '').toLowerCase();
            case 'monto':
                return Number(v.subtotal) || 0;
            case 'estado':
                return (v.estado_documento?.nombre || '').toLowerCase();
            case 'logistica':
                return (v.estado_logistica?.nombre || v.estado_logistica?.codigo || '').toLowerCase();
            case 'confirmacion': {
                const c = obtenerConfirmacionVenta(Number(v.id));
                return c ? tipoConfirmacion(c.tipo_confirmacion).nombre.toLowerCase() : '';
            }
            case 'cobrado':
                return (v.cobro ?? []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
            case 'unidades':
                return v.unidades?.vendidas ? v.unidades.entregadas / v.unidades.vendidas : -1;
            case 'peso':
                return Number(v.peso_total_estimado) || 0;
        }
    };

    const ventasOrdenadas = orden
        ? [...ventas].sort((a, b) => {
              const va = valorOrden(a, orden.campo);
              const vb = valorOrden(b, orden.campo);
              const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'es');
              return (orden.dir === 'asc' ? r : -r) || Number(a.id) - Number(b.id);
          })
        : ventas;

    // Primer clic: ascendente (texto) o descendente (números); segundo: invierte; tercero: orden original
    const ordenarPor = (campo: CampoOrden, numerico: boolean) => {
        const inicial: 'asc' | 'desc' = numerico ? 'desc' : 'asc';
        if (!orden || orden.campo !== campo) setOrden({ campo, dir: inicial });
        else if (orden.dir === inicial) setOrden({ campo, dir: inicial === 'asc' ? 'desc' : 'asc' });
        else setOrden(null);
    };

    const thOrden = (campo: CampoOrden, etiqueta: string, opciones: { derecha?: boolean; numerico?: boolean; title?: string } = {}) => {
        const activo = orden?.campo === campo;
        const Icono = !activo ? ChevronsUpDown : orden.dir === 'asc' ? ChevronUp : ChevronDown;
        return (
            <th
                className={`${TH} ${opciones.derecha ? 'text-right' : ''}`}
                title={opciones.title}
                aria-sort={activo ? (orden.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
            >
                <button
                    type="button"
                    onClick={() => ordenarPor(campo, Boolean(opciones.numerico))}
                    className={`inline-flex items-center gap-1 uppercase transition hover:text-blue-700 dark:hover:text-blue-300 ${activo ? 'text-blue-700 dark:text-blue-300' : ''}`}
                >
                    {etiqueta}
                    <Icono className={`h-3 w-3 ${activo ? '' : 'opacity-40'}`} />
                </button>
            </th>
        );
    };

    // Columna de acciones fija a la derecha (siempre visible)
    const STICKY = 'sticky right-0 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.25)]';

    return (
        <div className="overflow-hidden rounded-xl border border-t-2 border-slate-200 border-t-blue-500 bg-white dark:border-slate-800 dark:border-t-blue-500 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-blue-100 bg-blue-50/40 px-3 py-2 text-xs dark:border-slate-800 dark:bg-white/[0.02]">
                <span className="text-slate-600 dark:text-slate-300">
                    <span className="font-semibold text-blue-700 tabular-nums dark:text-blue-300">{ventasVigentes.length}</span> ventas
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                    Monto <span className={`font-semibold text-emerald-700 dark:text-emerald-300 ${NUM}`}>{bs(montoTotal)}</span>
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                    Peso{' '}
                    <span className={`font-semibold text-indigo-700 dark:text-indigo-300 ${NUM}`}>
                        {pesoTotal.toLocaleString('es-BO', { maximumFractionDigits: 2 })} kg
                    </span>
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                    Unidades <span className="font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">{unidadesEntregadas}</span>
                    <span className="text-slate-400"> / {unidadesVendidas}</span>
                </span>
            </div>
            {cantidadExcluidas > 0 && (
                <div className="border-b border-amber-100 bg-amber-50/60 px-4 py-2 text-[13px] text-amber-800 dark:border-slate-800 dark:bg-amber-950/20 dark:text-amber-200">
                    {cantidadExcluidas} {cantidadExcluidas === 1 ? 'venta anulada o cancelada no suma' : 'ventas anuladas o canceladas no suman'} en
                    los totales (se muestran atenuadas).
                </div>
            )}
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead className="border-b border-blue-100 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                        <tr>
                            <th className="w-8 px-2 py-2.5" />
                            {thOrden('id', 'Venta', { numerico: true })}
                            {thOrden('cliente', 'Cliente')}
                            {thOrden('monto', 'Monto', { derecha: true, numerico: true })}
                            {thOrden('logistica', 'Estado', { title: 'Estado de la venta, estado logístico y confirmación de entrega' })}
                            {thOrden('cobrado', 'Cobrado', { numerico: true })}
                            {thOrden('unidades', 'Unid.', { derecha: true, numerico: true, title: 'Unidades entregadas / vendidas' })}
                            {thOrden('peso', 'Peso', { derecha: true, numerico: true })}
                            <th className={`${TH} ${STICKY} z-10 bg-blue-50 text-right dark:bg-[#0e1620]`}>Acciones</th>
                        </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {ventasOrdenadas.map((venta) => {
                            const ventaId = Number(venta.id);
                            const isExpanded = expandedVentaId === ventaId;
                            const ventaTotal = Number(venta.subtotal) || 0;
                            const pesoVenta = Number(venta.peso_total_estimado) || 0;
                            const excluida = venta.es_vigente === false;
                            const confirmacion = obtenerConfirmacionVenta(ventaId);
                            const docEstado = ESTADO_DOCUMENTO[venta.estado_documento?.codigo ?? ''] ?? {
                                tono: 'slate' as Tono,
                                nombre: venta.estado_documento?.nombre ?? '—',
                            };
                            const logistica = venta.estado_logistica;
                            const faltante = venta.faltante_cobro ?? 0;
                            const tieneCobro = !excluida && ((venta.cobro && venta.cobro.length > 0) || faltante > 0);

                            return (
                                <React.Fragment key={`venta-${venta.id}`}>
                                    <tr
                                        className={`group transition-colors hover:bg-blue-50/50 dark:hover:bg-slate-800/40 ${isExpanded ? 'bg-blue-50/60 dark:bg-slate-800/40' : ''} ${excluida ? 'opacity-55' : ''} ${faltante > 0 && !excluida ? 'shadow-[inset_3px_0_0_0_#fb7185]' : ''}`}
                                    >
                                        <td className="px-2 py-2.5 align-top">
                                            <button
                                                type="button"
                                                onClick={() => setExpandedVentaId(isExpanded ? null : ventaId)}
                                                className="rounded p-0.5 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                                                title={isExpanded ? 'Ocultar detalle' : 'Ver detalle de la confirmación'}
                                                aria-expanded={isExpanded}
                                            >
                                                <ChevronRight className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                                            </button>
                                        </td>
                                        <td className={TD}>
                                            <Link
                                                href={`/ventas/${venta.id}`}
                                                className="font-medium text-blue-700 hover:underline dark:text-blue-300"
                                            >
                                                #{venta.id}
                                            </Link>
                                            {venta.numero && (
                                                <p className="font-mono text-[12px] text-slate-500 dark:text-slate-400">{venta.numero}</p>
                                            )}
                                        </td>
                                        <td className={`${TD} max-w-[220px]`}>
                                            <p className="truncate text-slate-800 dark:text-slate-200" title={venta.cliente?.nombre}>
                                                {venta.cliente?.nombre || 'N/A'}
                                            </p>
                                        </td>
                                        <td className={`${TD} text-right whitespace-nowrap`}>
                                            <p
                                                className={`font-medium ${NUM} ${excluida ? 'text-slate-500 line-through' : 'text-slate-900 dark:text-slate-100'}`}
                                            >
                                                {bs(ventaTotal)}
                                            </p>
                                            <p className="inline-flex items-center gap-1 text-[12px] text-slate-500 dark:text-slate-400">
                                                <span className={`h-1.5 w-1.5 rounded-full ${puntoPago(venta.tipo_pago?.nombre)}`} />
                                                {venta.tipo_pago?.nombre || '—'}
                                            </p>
                                        </td>
                                        <td className={TD}>
                                            {/* Estado de la venta · logística · confirmación en una sola línea */}
                                            <div className="flex items-center gap-1 whitespace-nowrap">
                                                <Pill tono={docEstado.tono} title={`Venta: ${docEstado.nombre}`}>
                                                    {docEstado.nombre}
                                                </Pill>
                                                <ChevronRight className="h-3 w-3 shrink-0 text-slate-300 dark:text-slate-600" />
                                                {logistica ? (
                                                    <Pill
                                                        tono={tonoLogistica(logistica.codigo)}
                                                        title={`Logística: ${logistica.nombre || logistica.codigo}`}
                                                    >
                                                        {logistica.nombre || logistica.codigo}
                                                    </Pill>
                                                ) : (
                                                    <Pill tono="sky" title="Logística: Programado">
                                                        Programado
                                                    </Pill>
                                                )}
                                                <ChevronRight className="h-3 w-3 shrink-0 text-slate-300 dark:text-slate-600" />
                                                {confirmacion ? (
                                                    <Pill
                                                        tono={tipoConfirmacion(confirmacion.tipo_confirmacion).tono}
                                                        title={`Confirmación: ${tipoConfirmacion(confirmacion.tipo_confirmacion).nombre}`}
                                                    >
                                                        {tipoConfirmacion(confirmacion.tipo_confirmacion).nombre}
                                                    </Pill>
                                                ) : (
                                                    <span
                                                        title="Confirmación: sin confirmar"
                                                        className="inline-flex items-center rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[12px] text-slate-500 dark:border-slate-600 dark:text-slate-400"
                                                    >
                                                        Sin confirmar
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className={`${TD} text-[13px]`}>
                                            {tieneCobro ? (
                                                <div className="space-y-0.5">
                                                    {venta.cobro?.map((pago) => (
                                                        <div
                                                            key={`${venta.id}-${pago.tipo_pago_id ?? pago.tipo_pago}`}
                                                            className="flex items-center gap-1.5 whitespace-nowrap"
                                                        >
                                                            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${puntoPago(pago.tipo_pago)}`} />
                                                            <span className="text-slate-500 dark:text-slate-400">{pago.tipo_pago}</span>
                                                            <span
                                                                className={`font-medium ${NUM} ${faltante > 0 ? 'text-slate-900 dark:text-slate-100' : 'text-emerald-700 dark:text-emerald-300'}`}
                                                            >
                                                                {bs(pago.monto)}
                                                            </span>
                                                        </div>
                                                    ))}
                                                    {faltante > 0 && (
                                                        <div className={`font-medium whitespace-nowrap text-rose-600 dark:text-rose-400 ${NUM}`}>
                                                            Falta {bs(faltante)}
                                                        </div>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-slate-400 dark:text-slate-500">—</span>
                                            )}
                                        </td>
                                        <td className={`${TD} text-right whitespace-nowrap tabular-nums`}>
                                            {!excluida && venta.unidades ? (
                                                <div title={NOMBRE_ESTADO_UNIDADES[venta.unidades.estado]}>
                                                    <span className={`font-medium ${NUM} ${TONO_UNIDADES[venta.unidades.estado]}`}>
                                                        {venta.unidades.entregadas} / {venta.unidades.vendidas}
                                                    </span>
                                                    {/* Avance de lo entregado */}
                                                    <div className="mt-1 ml-auto h-1 w-12 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                        <div
                                                            className={`h-full rounded-full ${BARRA_UNIDADES[venta.unidades.estado]}`}
                                                            style={{
                                                                width: `${venta.unidades.vendidas ? Math.min(100, (venta.unidades.entregadas / venta.unidades.vendidas) * 100) : 0}%`,
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            ) : (
                                                <span className="text-slate-400 dark:text-slate-500">—</span>
                                            )}
                                        </td>
                                        <td className={`${TD} text-right whitespace-nowrap text-slate-600 dark:text-slate-300 ${NUM}`}>
                                            {pesoVenta.toLocaleString('es-BO', { maximumFractionDigits: 2 })} kg
                                        </td>
                                        <td
                                            className={`${STICKY} px-2 py-2 align-top group-hover:bg-[#f3f7fe] dark:group-hover:bg-[#182131] ${
                                                isExpanded ? 'bg-[#f1f6fe] dark:bg-[#182131]' : 'bg-white dark:bg-slate-900'
                                            }`}
                                        >
                                            <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                                                {!excluida && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setVentaSeleccionadaModal(venta);
                                                            setShowRegistrarConfirmacionModal(true);
                                                        }}
                                                        title={confirmacion ? 'Registrar otra confirmación' : 'Confirmar entrega'}
                                                        className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition ${
                                                            confirmacion
                                                                ? 'border border-slate-200 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-emerald-500/10'
                                                                : 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400'
                                                        }`}
                                                    >
                                                        <Plus className="h-3.5 w-3.5" />
                                                        <span className="hidden xl:inline">Confirmar</span>
                                                    </button>
                                                )}
                                                <Link
                                                    href={`/ventas/${venta.id}`}
                                                    title="Ver venta"
                                                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-blue-600 transition hover:bg-blue-50 dark:border-slate-700 dark:text-blue-400 dark:hover:bg-blue-500/10"
                                                >
                                                    <Eye className="h-3.5 w-3.5" />
                                                </Link>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <button
                                                            type="button"
                                                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-500 transition hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                                                            title="Más acciones"
                                                        >
                                                            <MoreHorizontal className="h-4 w-4" />
                                                        </button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="w-64">
                                                        <DropdownMenuItem asChild className="cursor-pointer gap-2">
                                                            <Link href={`/ventas/${venta.id}`}>
                                                                <Eye className="h-4 w-4" /> Ver venta
                                                            </Link>
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            onClick={() => {
                                                                setVentaSeleccionadaModal(venta);
                                                                setShowConfirmacionesModal(true);
                                                            }}
                                                            className="cursor-pointer gap-2"
                                                        >
                                                            <History className="h-4 w-4" /> Historial de confirmaciones
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            onClick={() => {
                                                                setVentaSeleccionadaModal(venta);
                                                                setShowRegistrarConfirmacionModal(true);
                                                            }}
                                                            className="cursor-pointer gap-2"
                                                        >
                                                            <Plus className="h-4 w-4" /> Nueva confirmación
                                                        </DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            onClick={() => {
                                                                setVentaActualizarEstado(venta);
                                                                setShowActualizarEstadoModal(true);
                                                            }}
                                                            className="cursor-pointer gap-2"
                                                        >
                                                            <RefreshCw className="h-4 w-4" /> Cambiar estado logístico
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            onClick={() => {
                                                                setVentaAReasignar(venta);
                                                                setReasignarModalOpen(true);
                                                            }}
                                                            className="cursor-pointer gap-2"
                                                        >
                                                            <Navigation className="h-4 w-4" /> Reasignar a otra entrega
                                                        </DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            onClick={() => {
                                                                setVentaAQuitar(venta);
                                                                setShowQuitarVentaModal(true);
                                                            }}
                                                            className="cursor-pointer gap-2 text-rose-600 focus:text-rose-600 dark:text-rose-400"
                                                        >
                                                            <MinusCircle className="h-4 w-4" /> Quitar de la entrega
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </div>
                                        </td>
                                    </tr>

                                    {isExpanded && (
                                        <tr className="bg-blue-50/40 dark:bg-slate-800/30">
                                            <td colSpan={9} className="px-4 pt-1 pb-4 pl-10">
                                                <DetalleConfirmacion confirmacion={confirmacion} />
                                            </td>
                                        </tr>
                                    )}
                                </React.Fragment>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <ReasignarVentaModal
                isOpen={reasignarModalOpen}
                venta={ventaAReasignar}
                entregaActual={entrega}
                onClose={() => {
                    setReasignarModalOpen(false);
                    setVentaAReasignar(undefined);
                }}
                onSuccess={() => window.location.reload()}
            />

            {ventaSeleccionadaModal && (
                <ConfirmacionesModal
                    open={showConfirmacionesModal}
                    onOpenChange={setShowConfirmacionesModal}
                    confirmaciones={obtenerTodasConfirmacionesVenta(Number(ventaSeleccionadaModal.id))}
                    venta={ventaSeleccionadaModal}
                    onConfirmacionDeleted={() => {
                        setShowConfirmacionesModal(false);
                        window.location.reload();
                    }}
                />
            )}

            {ventaSeleccionadaModal && (
                <RegistrarConfirmacionModal
                    isOpen={showRegistrarConfirmacionModal}
                    ventaId={Number(ventaSeleccionadaModal.id)}
                    ventaNumero={ventaSeleccionadaModal.numero || ''}
                    entregaId={entrega?.id != null ? Number(entrega.id) : undefined}
                    politicaPago={
                        ventaSeleccionadaModal.tipo_pago?.codigo?.toUpperCase() === 'CREDITO' ||
                        (ventaSeleccionadaModal as { politica_pago?: string }).politica_pago === 'CREDITO'
                            ? 'CREDITO'
                            : ventaSeleccionadaModal.tipo_pago?.codigo || ''
                    }
                    detalles={(ventaSeleccionadaModal.detalles ?? []).map((d) => ({
                        id: Number(d.id),
                        cantidad: Number(d.cantidad) || 0,
                        precio_unitario: Number(d.precio_unitario) || 0,
                        producto: {
                            id: Number(d.producto?.id ?? 0),
                            nombre: d.producto?.nombre ?? 'Producto',
                            sku: d.producto?.codigo,
                            precio_unitario: Number(d.precio_unitario) || 0,
                        },
                    }))}
                    onClose={() => setShowRegistrarConfirmacionModal(false)}
                    onSuccess={() => {
                        setShowRegistrarConfirmacionModal(false);
                        setTimeout(() => window.location.reload(), 500);
                    }}
                />
            )}

            {ventaActualizarEstado && (
                <ActualizarEstadoLogisticoModal
                    isOpen={showActualizarEstadoModal}
                    venta={ventaActualizarEstado}
                    onClose={() => {
                        setShowActualizarEstadoModal(false);
                        setVentaActualizarEstado(null);
                    }}
                    onSuccess={() => {
                        setShowActualizarEstadoModal(false);
                        setTimeout(() => window.location.reload(), 500);
                    }}
                />
            )}

            {ventaAQuitar && (
                <QuitarVentaDeEntregaModal
                    isOpen={showQuitarVentaModal}
                    ventaId={Number(ventaAQuitar.id)}
                    ventaNumero={ventaAQuitar.numero || ''}
                    entregaId={Number(entrega?.id ?? 0)}
                    entregaNumero={entrega?.numero_entrega || ''}
                    onClose={() => {
                        setShowQuitarVentaModal(false);
                        setVentaAQuitar(null);
                    }}
                    onSuccess={() => {
                        setShowQuitarVentaModal(false);
                        setTimeout(() => window.location.reload(), 500);
                    }}
                />
            )}
        </div>
    );
}
