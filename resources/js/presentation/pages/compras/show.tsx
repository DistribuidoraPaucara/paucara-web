import { useAuth } from '@/application/hooks/use-auth';
import AppLayout from '@/layouts/app-layout';
import AnularCompraModal, { type ErrorAnulacion } from '@/presentation/components/compras/AnularCompraModal';
import { PrintableContent } from '@/presentation/components/Export/PrintableContent';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { MiniaturaProducto } from '@/presentation/components/productos-table/components/celdas';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/presentation/components/ui/dropdown-menu';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    Ban,
    Copy,
    CreditCard,
    Edit,
    ExternalLink,
    MoreHorizontal,
    Package,
    Printer,
    Receipt,
    RotateCcw,
    ShoppingCart,
    StickyNote,
} from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { toast } from 'react-toastify';

// Importar tipos del domain
import type { Compra } from '@/domain/entities/compras';
import type { EstadoDocumento } from '@/domain/entities/estados-documento';

interface PagoResumen {
    id: number;
    numero_pago?: string | null;
    monto: string | number;
    fecha?: string | null;
    estado?: string | null;
    anulado: boolean;
}

interface CuentaPorPagarResumen {
    id: number;
    estado?: string | null;
    monto_total: string | number;
    monto_pagado: string | number;
    saldo_pendiente: string | number;
    fecha_vencimiento?: string | null;
    pagos: PagoResumen[];
}

interface AnulacionResumen {
    aprobada: boolean;
    motivos: string[];
}

interface PageProps extends InertiaPageProps {
    compra: Compra;
    cuenta_por_pagar?: CuentaPorPagarResumen | null;
    anulacion?: AnulacionResumen;
}

const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]';
const CARD_HEAD =
    'flex items-center gap-2 border-b border-slate-200 bg-gradient-to-r from-blue-50/60 to-transparent px-4 py-3 dark:border-white/[0.07] dark:from-blue-500/[0.04] dark:to-transparent';
const BTN_SECUNDARIO =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-blue-300';
const PILL = 'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset';

// Color del vencimiento: vencido (rojo), vence en 30 días o menos (ámbar), normal (gris)
const claseVencimiento = (fecha?: string | null): string => {
    if (!fecha) return 'text-slate-500 dark:text-slate-400';
    const dias = Math.ceil((new Date(fecha).getTime() - Date.now()) / 86400000);
    if (dias < 0) return 'font-semibold text-rose-600 dark:text-rose-400';
    if (dias <= 30) return 'font-semibold text-amber-600 dark:text-amber-400';
    return 'text-slate-600 dark:text-slate-300';
};

// Cantidades: decimales solo cuando existen
const formatDecimal = (value: number | string | null | undefined): string => {
    const num = typeof value === 'string' ? parseFloat(value) : (value ?? 0);
    if (isNaN(num)) return '0';
    return num.toLocaleString('es-BO', { maximumFractionDigits: 4 });
};

// Montos: siempre 2 decimales
const formatMonto = (value: number | string | null | undefined, simbolo: string): string => {
    const num = typeof value === 'string' ? parseFloat(value) : (value ?? 0);
    const seguro = isNaN(num) ? 0 : num;
    return `${simbolo} ${seguro.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatFecha = (fecha?: string | null, conHora = false): string => {
    if (!fecha) return '—';
    const d = new Date(fecha);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('es-BO', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        ...(conHora ? { hour: '2-digit', minute: '2-digit' } : {}),
    });
};

const toneEstado = (estado?: EstadoDocumento): string => {
    const clave = `${estado?.codigo ?? ''} ${estado?.nombre ?? ''}`.toLowerCase();
    if (clave.includes('anul') || clave.includes('cancel'))
        return 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30';
    if (clave.includes('aprob') || clave.includes('complet'))
        return 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30';
    if (clave.includes('pend') || clave.includes('borr'))
        return 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30';
    return 'bg-slate-50 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600';
};

function Dato({ etiqueta, children, mono = false }: { etiqueta: string; children: ReactNode; mono?: boolean }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]">
            <dt className={EYEBROW}>{etiqueta}</dt>
            <dd className={`mt-1 truncate text-sm text-slate-900 dark:text-slate-100 ${mono ? 'font-mono' : ''}`}>{children}</dd>
        </div>
    );
}

function FilaResumen({ etiqueta, valor, clase = '' }: { etiqueta: string; valor: string; clase?: string }) {
    return (
        <div className="flex items-center justify-between text-sm">
            <dt className="text-slate-500 dark:text-slate-400">{etiqueta}</dt>
            <dd className={`text-slate-900 tabular-nums dark:text-slate-100 ${clase}`}>{valor}</dd>
        </div>
    );
}

export default function CompraShow() {
    const { props } = usePage<PageProps>();
    const { can } = useAuth();
    const compra = props.compra;
    const cuenta = props.cuenta_por_pagar ?? null;
    const anulacion = props.anulacion;
    const simbolo = compra.moneda?.simbolo || 'Bs';
    const detalles = compra.detalles || [];
    const totalUnidades = detalles.reduce((acc, d) => acc + Number(d.cantidad || 0), 0);
    const subtotalLineas = detalles.reduce((acc, d) => acc + Number(d.subtotal || 0), 0);
    const printableRef = useRef<HTMLDivElement>(null);
    const [mostrarModalAnular, setMostrarModalAnular] = useState(false);
    // Anular y duplicar: al anular con éxito se abre la copia para rehacer la compra
    const [duplicarDespuesAnular, setDuplicarDespuesAnular] = useState(false);
    const [errorAnulacion, setErrorAnulacion] = useState<ErrorAnulacion | null>(null);
    const [isAnulando, setIsAnulando] = useState(false);
    const [outputModal, setOutputModal] = useState(false);

    const codigoEstado = `${compra.estado_documento?.codigo ?? ''}`.toUpperCase();
    const esAnulada = codigoEstado === 'ANULADO' || codigoEstado === 'CANCELADO' || /anul/i.test(compra.estado_documento?.nombre ?? '');
    const esCredito = compra.tipo_pago?.codigo === 'CREDITO';

    const abrirAnular = (duplicar: boolean) => {
        setErrorAnulacion(null);
        setDuplicarDespuesAnular(duplicar);
        setMostrarModalAnular(true);
    };

    // Verificar si la compra está APROBADA
    const esAprobada = compra.estado_documento?.nombre?.toLowerCase() === 'aprobada' || compra.estado_documento?.codigo === 'APROBADO';

    const handleAnularCompra = async (motivo?: string) => {
        setIsAnulando(true);
        setErrorAnulacion(null);
        try {
            const response = await fetch(`/compras/${compra.id}/anular`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({ motivo }),
            });

            const data = await response.json();

            if (!response.ok) {
                // Mostrar el motivo dentro del modal (sigue abierto)
                setErrorAnulacion({ message: data.message || 'Error al anular la compra', motivos: data.motivos });
                return;
            }

            // Anular y duplicar: abrir la copia para rehacer la compra (la original ya quedó ANULADA)
            if (duplicarDespuesAnular) {
                toast.success('Compra anulada. Abriendo copia para rehacerla...');
                setMostrarModalAnular(false);
                router.visit(`/compras/${compra.id}/duplicar`);
                return;
            }

            toast.success('Compra anulada exitosamente');
            setMostrarModalAnular(false);

            // Recargar la página
            setTimeout(() => window.location.reload(), 1000);
        } catch (error) {
            console.error('Error al anular compra:', error);
            toast.error('Error al anular la compra');
        } finally {
            setIsAnulando(false);
        }
    };

    const puedeAnular = can('compras.update') && esAprobada;
    const puedeAnularYDuplicar = can('compras.anular') && can('compras.create') && esAprobada;
    const hayMasAcciones = can('compras.create') || puedeAnular || puedeAnularYDuplicar;

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Compras', href: '/compras' },
                { title: `Compra ${compra.numero}`, href: '#' },
            ]}
        >
            <Head title={`Compra ${compra.numero}`} />

            <div className="flex flex-col gap-4 bg-gradient-to-b from-slate-50 via-white to-sky-50/70 p-4 md:p-6 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
                {/* Encabezado */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm ring-1 shadow-blue-600/30 ring-blue-500/20 ring-inset dark:from-blue-500 dark:to-indigo-500">
                            <ShoppingCart className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                                Abastecimiento · Folio #{compra.id}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2">
                                <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Compra {compra.numero}</h1>
                                <span className={`${PILL} ${toneEstado(compra.estado_documento)}`}>
                                    {compra.estado_documento?.nombre || 'Sin estado'}
                                </span>
                                {esCredito && (
                                    <span
                                        className={`${PILL} bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30`}
                                    >
                                        Crédito
                                    </span>
                                )}
                            </div>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                Registrada el {formatFecha(compra.created_at, true)}
                                {compra.usuario?.name ? ` por ${compra.usuario.name}` : ''}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button type="button" onClick={() => setOutputModal(true)} className={BTN_SECUNDARIO}>
                            <Printer className="h-3.5 w-3.5" />
                            Imprimir
                        </button>

                        {can('compras.update') && !esAprobada && !esAnulada && (
                            <Link
                                href={`/compras/${compra.id}/edit`}
                                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 px-3 text-xs font-medium text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-700 hover:to-indigo-700 dark:from-blue-500 dark:to-indigo-500 dark:hover:from-blue-400 dark:hover:to-indigo-400"
                            >
                                <Edit className="h-3.5 w-3.5" />
                                Editar
                            </Link>
                        )}

                        {hayMasAcciones && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button type="button" className={BTN_SECUNDARIO} aria-label="Más acciones">
                                        <MoreHorizontal className="h-4 w-4" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56">
                                    {can('compras.create') && (
                                        <DropdownMenuItem asChild>
                                            <Link href={`/compras/${compra.id}/duplicar`}>
                                                <Copy className="mr-2 h-4 w-4" />
                                                Duplicar
                                            </Link>
                                        </DropdownMenuItem>
                                    )}
                                    {(puedeAnular || puedeAnularYDuplicar) && <DropdownMenuSeparator />}
                                    {puedeAnular && (
                                        <DropdownMenuItem
                                            onClick={() => abrirAnular(false)}
                                            disabled={isAnulando}
                                            className="text-rose-600 focus:text-rose-700 dark:text-rose-400"
                                        >
                                            <AlertCircle className="mr-2 h-4 w-4" />
                                            {isAnulando ? 'Anulando...' : 'Anular'}
                                        </DropdownMenuItem>
                                    )}
                                    {puedeAnularYDuplicar && (
                                        <DropdownMenuItem
                                            onClick={() => abrirAnular(true)}
                                            disabled={isAnulando}
                                            className="text-amber-600 focus:text-amber-700 dark:text-amber-400"
                                        >
                                            <RotateCcw className="mr-2 h-4 w-4" />
                                            Anular y duplicar
                                        </DropdownMenuItem>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                </div>

                {/* Avisos */}
                {esAnulada && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                        <Ban className="mt-0.5 h-4 w-4 shrink-0" />
                        <p>Esta compra está anulada: no suma en los totales ni afecta el inventario.</p>
                    </div>
                )}
                {anulacion?.aprobada && anulacion.motivos.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
                        <p className="font-medium">Esta compra no se puede anular por ahora:</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-5">
                            {anulacion.motivos.map((motivo, i) => (
                                <li key={i}>{motivo}</li>
                            ))}
                        </ul>
                    </div>
                )}

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
                    {/* Columna principal */}
                    <div className="min-w-0 space-y-4">
                        {/* Datos */}
                        <dl className="grid grid-cols-2 gap-2 md:grid-cols-3">
                            <Dato etiqueta="Proveedor">{compra.proveedor?.nombre || '—'}</Dato>
                            <Dato etiqueta="Fecha de compra">{formatFecha(compra.fecha)}</Dato>
                            <Dato etiqueta="N° de factura" mono>
                                {compra.numero_factura || '—'}
                            </Dato>
                            <Dato etiqueta="Tipo de pago">{compra.tipo_pago?.nombre || '—'}</Dato>
                            <Dato etiqueta="Moneda">{compra.moneda ? `${compra.moneda.codigo} · ${compra.moneda.nombre}` : '—'}</Dato>
                            <Dato etiqueta="Registrado por">{compra.usuario?.name || '—'}</Dato>
                        </dl>

                        {/* Productos */}
                        <div className={`${CARD} overflow-hidden`}>
                            <div className={CARD_HEAD}>
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600/10 text-blue-700 ring-1 ring-blue-600/20 ring-inset dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25">
                                    <Package className="h-4 w-4" />
                                </span>
                                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Productos</h2>
                                <span className="ml-auto text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                    {detalles.length} {detalles.length === 1 ? 'línea' : 'líneas'} · {formatDecimal(totalUnidades)} unidades
                                </span>
                            </div>

                            {/* Móvil: una tarjeta por producto */}
                            <ul className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
                                {detalles.map((detalle) => (
                                    <li key={`m-${detalle.id}`} className="flex gap-3 px-4 py-3 text-sm">
                                        <MiniaturaProducto url={detalle.imagen_url} nombre={detalle.producto?.nombre} />
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-start justify-between gap-2">
                                                <p className="truncate font-medium text-slate-900 dark:text-slate-100">{detalle.producto?.nombre}</p>
                                                <span className="shrink-0 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                                    {formatMonto(detalle.subtotal, simbolo)}
                                                </span>
                                            </div>
                                            <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                                {formatDecimal(detalle.cantidad)} × {formatMonto(detalle.precio_unitario, simbolo)}
                                                {detalle.lote ? ` · Lote ${detalle.lote}` : ''}
                                            </p>
                                            {detalle.fecha_vencimiento && (
                                                <p className={`mt-0.5 text-xs ${claseVencimiento(detalle.fecha_vencimiento)}`}>
                                                    Vence {formatFecha(detalle.fecha_vencimiento)}
                                                </p>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>

                            {/* Escritorio */}
                            <div className="hidden overflow-x-auto md:block">
                                <table className="w-full min-w-[760px] text-sm">
                                    <thead className="border-b border-slate-200 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                                        <tr className={EYEBROW}>
                                            <th className="px-4 py-2 text-left font-medium">Producto</th>
                                            <th className="px-4 py-2 text-right font-medium">Cantidad</th>
                                            <th className="px-4 py-2 text-right font-medium">Precio unit.</th>
                                            <th className="px-4 py-2 text-left font-medium">Lote</th>
                                            <th className="px-4 py-2 text-left font-medium">Vencimiento</th>
                                            <th className="px-4 py-2 text-right font-medium">Subtotal</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {detalles.map((detalle, i) => (
                                            <tr
                                                key={detalle.id}
                                                className={`text-sm transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03] ${i % 2 === 1 ? 'bg-slate-50/70 dark:bg-white/[0.02]' : ''}`}
                                            >
                                                <td className="px-4 py-2">
                                                    <div className="flex items-center gap-3">
                                                        <MiniaturaProducto url={detalle.imagen_url} nombre={detalle.producto?.nombre} />
                                                        <div className="min-w-0">
                                                            {can('productos.manage') && detalle.producto ? (
                                                                <a
                                                                    href={`/productos/${detalle.producto.id}/edit`}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="block truncate font-medium text-blue-700 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                                                    title="Editar producto (se abre en otra pestaña)"
                                                                >
                                                                    {detalle.producto.nombre}
                                                                </a>
                                                            ) : (
                                                                <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                                                                    {detalle.producto?.nombre}
                                                                </p>
                                                            )}
                                                            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                                                #{detalle.producto?.id}
                                                                {detalle.producto?.sku ? ` · ${detalle.producto.sku}` : ''}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2 text-right text-slate-900 tabular-nums dark:text-slate-100">
                                                    {formatDecimal(detalle.cantidad)}
                                                </td>
                                                <td className="px-4 py-2 text-right text-slate-700 tabular-nums dark:text-slate-300">
                                                    {formatMonto(detalle.precio_unitario, simbolo)}
                                                </td>
                                                <td className="px-4 py-2">
                                                    {detalle.lote ? (
                                                        <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-xs text-blue-700 ring-1 ring-blue-200 ring-inset dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/20">
                                                            {detalle.lote}
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-400">—</span>
                                                    )}
                                                </td>
                                                <td className={`px-4 py-2 text-xs tabular-nums ${claseVencimiento(detalle.fecha_vencimiento)}`}>
                                                    {detalle.fecha_vencimiento ? (
                                                        formatFecha(detalle.fecha_vencimiento)
                                                    ) : (
                                                        <span className="text-slate-400">—</span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2 text-right font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                                    {formatMonto(detalle.subtotal, simbolo)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot className="border-t border-blue-100 bg-blue-50/50 dark:border-slate-800 dark:bg-white/[0.02]">
                                        <tr className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                            <td className="px-4 py-2.5">Total</td>
                                            <td className="px-4 py-2.5 text-right tabular-nums">{formatDecimal(totalUnidades)}</td>
                                            <td colSpan={3} />
                                            <td className="px-4 py-2.5 text-right text-blue-700 tabular-nums dark:text-blue-300">
                                                {formatMonto(subtotalLineas, simbolo)}
                                            </td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>

                            {detalles.length === 0 && (
                                <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">Esta compra no tiene productos.</p>
                            )}
                        </div>
                    </div>

                    {/* Columna lateral */}
                    <aside className="space-y-4">
                        {/* Resumen */}
                        <div className={`${CARD} overflow-hidden`}>
                            <div className={CARD_HEAD}>
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600/10 text-indigo-700 ring-1 ring-indigo-600/20 ring-inset dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-400/25">
                                    <Receipt className="h-4 w-4" />
                                </span>
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Resumen</p>
                            </div>
                            <div className="p-4">
                                <dl className="space-y-2">
                                    <FilaResumen etiqueta="Subtotal" valor={formatMonto(compra.subtotal ?? subtotalLineas, simbolo)} />
                                    {Number(compra.descuento) > 0 && (
                                        <FilaResumen
                                            etiqueta="Descuento"
                                            valor={`− ${formatMonto(compra.descuento, simbolo)}`}
                                            clase="text-rose-600 dark:text-rose-400"
                                        />
                                    )}
                                    {Number(compra.impuesto) > 0 && <FilaResumen etiqueta="Impuesto" valor={formatMonto(compra.impuesto, simbolo)} />}
                                </dl>
                                <div className="mt-3 flex items-baseline justify-between border-t border-blue-100 pt-3 dark:border-white/[0.07]">
                                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Total</span>
                                    <span
                                        className={`text-2xl font-semibold tracking-tight tabular-nums ${esAnulada ? 'text-slate-400 line-through' : 'text-blue-700 dark:text-blue-300'}`}
                                    >
                                        {formatMonto(compra.total, simbolo)}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Cuenta por pagar */}
                        <div className={`${CARD} overflow-hidden`}>
                            <div className={CARD_HEAD}>
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-600/10 text-sky-700 ring-1 ring-sky-600/20 ring-inset dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-400/25">
                                    <CreditCard className="h-4 w-4" />
                                </span>
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Cuenta por pagar</p>
                                {cuenta && (
                                    <a
                                        href={`/cuentas-por-pagar/${cuenta.id}/show`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
                                    >
                                        Ver CxP <ExternalLink className="h-3 w-3" />
                                    </a>
                                )}
                            </div>

                            <div className="p-4">
                                {cuenta ? (
                                    <>
                                        <dl className="space-y-2">
                                            <FilaResumen etiqueta="Monto" valor={formatMonto(cuenta.monto_total, simbolo)} />
                                            <FilaResumen etiqueta="Pagado" valor={formatMonto(cuenta.monto_pagado, simbolo)} />
                                            <FilaResumen
                                                etiqueta="Saldo"
                                                valor={formatMonto(cuenta.saldo_pendiente, simbolo)}
                                                clase={`font-semibold ${Number(cuenta.saldo_pendiente) > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}
                                            />
                                        </dl>
                                        {Number(cuenta.monto_total) > 0 && (
                                            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                <div
                                                    className="h-full rounded-full bg-emerald-500"
                                                    style={{
                                                        width: `${Math.min(100, (Number(cuenta.monto_pagado) / Number(cuenta.monto_total)) * 100)}%`,
                                                    }}
                                                />
                                            </div>
                                        )}
                                        <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                                            <span>{cuenta.estado ?? 'Sin estado'}</span>
                                            {cuenta.fecha_vencimiento && (
                                                <span
                                                    className={claseVencimiento(Number(cuenta.saldo_pendiente) > 0 ? cuenta.fecha_vencimiento : null)}
                                                >
                                                    Vence {formatFecha(cuenta.fecha_vencimiento)}
                                                </span>
                                            )}
                                        </div>

                                        <div className="mt-3 border-t border-blue-100 pt-3 dark:border-white/[0.07]">
                                            <p className={EYEBROW}>Pagos</p>
                                            {cuenta.pagos.length === 0 ? (
                                                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Sin pagos registrados.</p>
                                            ) : (
                                                <ul className="mt-2 space-y-1.5">
                                                    {cuenta.pagos.map((pago) => (
                                                        <li key={pago.id} className="flex items-center justify-between gap-2 text-xs">
                                                            <span
                                                                className={`min-w-0 truncate ${pago.anulado ? 'text-slate-400 line-through' : 'text-slate-700 dark:text-slate-300'}`}
                                                            >
                                                                {pago.numero_pago ?? `Pago #${pago.id}`}
                                                                {pago.fecha && (
                                                                    <span className="ml-1.5 text-slate-400">{formatFecha(pago.fecha)}</span>
                                                                )}
                                                            </span>
                                                            <span
                                                                className={`shrink-0 tabular-nums ${pago.anulado ? 'text-slate-400 line-through' : 'font-medium text-slate-900 dark:text-slate-100'}`}
                                                            >
                                                                {formatMonto(pago.monto, simbolo)}
                                                            </span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </div>
                                    </>
                                ) : (
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {esCredito
                                            ? 'No se encontró la cuenta por pagar de esta compra.'
                                            : 'Compra al contado: no genera cuenta por pagar.'}
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* Observaciones */}
                        {compra.observaciones && (
                            <div className={`${CARD} overflow-hidden`}>
                                <div className={CARD_HEAD}>
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-600/10 text-amber-700 ring-1 ring-amber-600/20 ring-inset dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/25">
                                        <StickyNote className="h-4 w-4" />
                                    </span>
                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Observaciones</p>
                                </div>
                                <p className="p-4 text-sm whitespace-pre-line text-slate-700 dark:text-slate-300">{compra.observaciones}</p>
                            </div>
                        )}
                    </aside>
                </div>
            </div>

            {/* Contenido para impresión (oculto visualmente pero disponible en DOM) */}
            <div className="pointer-events-none absolute -top-full -left-full opacity-0 print:pointer-events-auto print:relative print:top-0 print:left-0 print:block print:opacity-100">
                <PrintableContent ref={printableRef} compra={compra} title={`Compra ${compra.numero}`} />
            </div>

            {/* Modal de anulación */}
            <AnularCompraModal
                isOpen={mostrarModalAnular}
                onClose={() => {
                    setMostrarModalAnular(false);
                    setErrorAnulacion(null);
                }}
                compraNumero={compra.numero}
                onConfirm={handleAnularCompra}
                isLoading={isAnulando}
                error={errorAnulacion}
                duplicarDespues={duplicarDespuesAnular}
            />

            {/* Modal de exportación/impresión */}
            <OutputSelectionModal
                isOpen={outputModal}
                onClose={() => setOutputModal(false)}
                documentoId={compra.id}
                tipoDocumento="compra"
                documentoInfo={{
                    numero: compra.numero,
                    fecha: compra.fecha ? new Date(compra.fecha).toLocaleDateString('es-ES') : undefined,
                    monto: compra.total,
                }}
            />
        </AppLayout>
    );
}
