import type { EstadoDocumento } from '@/domain/entities/estados-documento';
import type { Id } from '@/domain/entities/shared';
import type { Cliente, Moneda } from '@/domain/entities/ventas';
import { Dialog, Transition } from '@headlessui/react';
import { Check, Loader2, ShoppingCart } from 'lucide-react';
import { Fragment, useRef } from 'react';

// Confirmación compacta antes de crear/actualizar una venta: resumen corto y dos botones.
// Mantiene las mismas props que la vista previa anterior.

interface DetalleVentaConProducto {
    cantidad?: number | string;
    precio_unitario?: number | string;
    subtotal?: number | string;
    producto?: { nombre?: string };
}

interface VentaPreviewData {
    numero: string;
    fecha: string;
    subtotal: number;
    descuento: number;
    impuesto: number;
    total: number;
    observaciones?: string;
    cliente_id: Id;
    usuario_id: number;
    estado_documento_id: Id;
    moneda_id: Id;
    proforma_id?: Id;
    tipo_pago_id?: Id;
    tipo_documento_id?: Id;
    requiere_envio?: boolean;
    canal_origen?: 'APP_EXTERNA' | 'WEB' | 'PRESENCIAL';
    estado_logistico?: string;
    empresa_logistica_id?: number | null;
}

interface VentaPreviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    data: VentaPreviewData;
    detallesWithProducts: DetalleVentaConProducto[];
    cliente: Cliente | undefined;
    moneda: Moneda | undefined;
    estadoDocumento: EstadoDocumento | undefined;
    processing: boolean;
    isEditing: boolean;
    comboItemsMap?: Record<number, any[]>;
}

export default function VentaPreviewModal({
    isOpen,
    onClose,
    onConfirm,
    data,
    detallesWithProducts,
    cliente,
    moneda,
    processing,
    isEditing,
}: VentaPreviewModalProps) {
    // El foco empieza en Confirmar: la venta se guarda con Enter
    const confirmarRef = useRef<HTMLButtonElement>(null);
    const simbolo = moneda?.simbolo ?? '';
    const unidades = detallesWithProducts.reduce((acc, d) => acc + Number(d.cantidad || 0), 0);
    const total = Number(data.total || 0);
    const dinero = (v: number) => v.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    return (
        <Transition appear show={isOpen} as={Fragment}>
            <Dialog as="div" className="relative z-50" onClose={processing ? () => {} : onClose} initialFocus={confirmarRef}>
                <Transition.Child
                    as={Fragment}
                    enter="ease-out duration-200"
                    enterFrom="opacity-0"
                    enterTo="opacity-100"
                    leave="ease-in duration-150"
                    leaveFrom="opacity-100"
                    leaveTo="opacity-0"
                >
                    <div className="fixed inset-0 bg-black/30" />
                </Transition.Child>

                <div className="fixed inset-0 flex items-center justify-center p-4">
                    <Transition.Child
                        as={Fragment}
                        enter="ease-out duration-200"
                        enterFrom="opacity-0 scale-95"
                        enterTo="opacity-100 scale-100"
                        leave="ease-in duration-150"
                        leaveFrom="opacity-100 scale-100"
                        leaveTo="opacity-0 scale-95"
                    >
                        <Dialog.Panel className="w-full max-w-md overflow-hidden rounded-xl border-t-2 border-blue-500 bg-white shadow-xl dark:bg-slate-900">
                            <div className="flex items-center gap-3 px-5 pt-5">
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white dark:bg-blue-500">
                                    <ShoppingCart className="h-5 w-5" />
                                </span>
                                <div>
                                    <p className="text-[11px] font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">Ventas</p>
                                    <Dialog.Title className="text-base font-semibold text-slate-900 dark:text-white">
                                        {isEditing ? 'Confirmar actualización' : 'Confirmar venta'}
                                    </Dialog.Title>
                                </div>
                            </div>

                            <dl className="mx-5 mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm dark:divide-slate-800 dark:border-slate-800">
                                <div className="flex justify-between gap-4 px-3 py-2">
                                    <dt className="text-slate-500 dark:text-slate-400">Cliente</dt>
                                    <dd className="truncate text-right font-medium text-slate-900 dark:text-white">{cliente?.nombre ?? '—'}</dd>
                                </div>
                                <div className="flex justify-between px-3 py-2">
                                    <dt className="text-slate-500 dark:text-slate-400">Productos</dt>
                                    <dd className="font-mono text-slate-900 tabular-nums dark:text-white">
                                        {detallesWithProducts.length} · {unidades.toLocaleString('es-BO', { maximumFractionDigits: 3 })} u.
                                    </dd>
                                </div>
                                <div className="flex justify-between px-3 py-2">
                                    <dt className="text-slate-500 dark:text-slate-400">Entrega</dt>
                                    <dd className="text-slate-900 dark:text-white">{data.requiere_envio ? 'Envío' : 'Retiro en local'}</dd>
                                </div>
                                {Number(data.descuento) > 0 && (
                                    <div className="flex justify-between px-3 py-2">
                                        <dt className="text-slate-500 dark:text-slate-400">Descuento</dt>
                                        <dd className="font-mono text-rose-600 tabular-nums dark:text-rose-400">−{dinero(Number(data.descuento))}</dd>
                                    </div>
                                )}
                                <div className="flex items-center justify-between bg-blue-50/70 px-3 py-2.5 dark:bg-blue-950/30">
                                    <dt className="font-semibold text-slate-900 dark:text-white">Total</dt>
                                    <dd className="font-mono text-xl font-bold text-blue-700 tabular-nums dark:text-blue-300">
                                        {simbolo} {dinero(total)}
                                    </dd>
                                </div>
                            </dl>

                            <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/40">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    disabled={processing}
                                    className="inline-flex h-9 items-center rounded-md border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    Cancelar
                                </button>
                                <button
                                    ref={confirmarRef}
                                    type="button"
                                    onClick={onConfirm}
                                    // Mantener apretado Ctrl+Enter no debe confirmar sin querer: hace falta otro Enter
                                    onKeyDown={(e) => e.key === 'Enter' && e.repeat && e.preventDefault()}
                                    disabled={processing}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-50 dark:focus-visible:ring-offset-slate-900 dark:bg-blue-500 dark:hover:bg-blue-400"
                                >
                                    {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                                    {processing ? 'Guardando…' : isEditing ? 'Actualizar' : 'Confirmar'}
                                </button>
                            </div>
                        </Dialog.Panel>
                    </Transition.Child>
                </div>
            </Dialog>
        </Transition>
    );
}
