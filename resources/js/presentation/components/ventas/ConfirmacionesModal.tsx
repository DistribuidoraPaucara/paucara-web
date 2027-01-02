import { useAuth } from '@/application/hooks/use-auth';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { Loader2, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { toast } from 'react-toastify';

interface ConfirmacionesModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    confirmaciones?: any[];
    venta: any;
    onConfirmacionDeleted?: () => void;
}

const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

type Tono = 'emerald' | 'amber' | 'rose' | 'violet' | 'slate';
const PILL: Record<Tono, string> = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    amber: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
    violet: 'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/30',
    slate: 'bg-slate-50 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300 dark:ring-slate-400/30',
};

const TIPO: Record<string, { tono: Tono; nombre: string }> = {
    COMPLETA: { tono: 'emerald', nombre: 'Completa' },
    DEVOLUCION_PARCIAL: { tono: 'amber', nombre: 'Devolución parcial' },
    RECHAZADO: { tono: 'rose', nombre: 'Rechazado' },
    CLIENTE_CERRADO: { tono: 'rose', nombre: 'Cliente cerrado' },
    CON_NOVEDAD: { tono: 'violet', nombre: 'Con novedad' },
};

const ESTADO_PAGO: Record<string, { tono: Tono; nombre: string }> = {
    PAGADO: { tono: 'emerald', nombre: 'Pagado' },
    PARCIAL: { tono: 'amber', nombre: 'Pago parcial' },
    CREDITO: { tono: 'violet', nombre: 'Crédito' },
    NO_PAGADO: { tono: 'rose', nombre: 'No pagado' },
};

function Pill({ tono, children }: { tono: Tono; children: ReactNode }) {
    return (
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap ring-1 ring-inset ${PILL[tono]}`}>
            {children}
        </span>
    );
}

const bs = (n: number | string | null | undefined) =>
    `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Algunos campos llegan como JSON en texto y otros ya como arreglo. */
const comoArreglo = (v: unknown): any[] => {
    if (Array.isArray(v)) return v;
    if (typeof v === 'string') {
        try {
            const r = JSON.parse(v);
            return Array.isArray(r) ? r : [];
        } catch {
            return [];
        }
    }
    return [];
};

function Bloque({ titulo, children, className = '' }: { titulo: string; children: ReactNode; className?: string }) {
    return (
        <div className={`rounded-lg border border-slate-200 p-3 dark:border-slate-700 ${className}`}>
            <p className={`${EYEBROW} mb-2`}>{titulo}</p>
            {children}
        </div>
    );
}

export function ConfirmacionesModal({ open, onOpenChange, confirmaciones = [], venta, onConfirmacionDeleted }: ConfirmacionesModalProps) {
    const { hasRole } = useAuth();
    // La misma regla que EntregaVentaConfirmacion::puedeGestionar
    const puedeEliminar = ['chofer', 'admin', 'Super Admin'].some(hasRole);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

    // La más reciente primero
    const ordenadas = useMemo(
        () =>
            [...(confirmaciones ?? [])].sort(
                (a, b) => new Date(b.confirmado_en ?? b.created_at ?? 0).getTime() - new Date(a.confirmado_en ?? a.created_at ?? 0).getTime(),
            ),
        [confirmaciones],
    );

    const handleDelete = async (confirmacionId: number) => {
        setDeletingId(confirmacionId);
        try {
            const response = await fetch(`/ventas/${venta.id}/confirmaciones/${confirmacionId}`, {
                method: 'DELETE',
                headers: {
                    'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content || '',
                    Accept: 'application/json',
                },
            });
            if (!response.ok) throw new Error('Error al eliminar la confirmación');
            toast.success('Confirmación eliminada');
            setConfirmDeleteId(null);
            onConfirmacionDeleted?.();
        } catch {
            toast.error('No se pudo eliminar la confirmación');
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[88vh] flex-col gap-0 p-0 sm:max-w-3xl">
                <DialogHeader className="shrink-0 border-b border-slate-200 px-5 py-4 text-left dark:border-slate-800">
                    <p className={EYEBROW}>Venta #{venta?.id}</p>
                    <DialogTitle className="text-lg font-semibold text-slate-900 dark:text-slate-100">Historial de confirmaciones</DialogTitle>
                    <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">
                        {venta?.cliente?.nombre ? `${venta.cliente.nombre} · ` : ''}
                        {ordenadas.length} {ordenadas.length === 1 ? 'confirmación registrada' : 'confirmaciones registradas'}
                    </DialogDescription>
                </DialogHeader>

                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                    {ordenadas.length === 0 ? (
                        <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">No hay confirmaciones registradas para esta venta.</p>
                    ) : (
                        <ol className="relative space-y-4 border-l border-slate-200 pl-5 dark:border-slate-700">
                            {ordenadas.map((c: any, idx: number) => {
                                const tipo = TIPO[c.tipo_confirmacion] ?? { tono: 'slate' as Tono, nombre: c.tipo_confirmacion ?? 'Sin tipo' };
                                const pago = c.estado_pago ? ESTADO_PAGO[c.estado_pago] : null;
                                const conCobro = ['COMPLETA', 'DEVOLUCION_PARCIAL'].includes(c.tipo_confirmacion);
                                const desglose = conCobro ? comoArreglo(c.desglose_pagos) : [];
                                const devueltos = c.tipo_confirmacion === 'DEVOLUCION_PARCIAL' ? comoArreglo(c.productos_devueltos) : [];
                                const fotos: string[] = Array.isArray(c.fotos) ? c.fotos : [];
                                const evidencia = [
                                    ...fotos.map((src, i) => ({ src, etiqueta: `Foto ${i + 1}` })),
                                    ...(c.firma_digital_url ? [{ src: c.firma_digital_url as string, etiqueta: 'Firma' }] : []),
                                    ...(c.foto_comprobante ? [{ src: c.foto_comprobante as string, etiqueta: 'Comprobante' }] : []),
                                ];
                                const mostrarCobro = conCobro && (pago || c.total_dinero_recibido != null || Number(c.monto_pendiente) > 0);
                                const borrando = deletingId === c.id;

                                return (
                                    <li key={c.id} className="relative">
                                        <span
                                            className={`absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-slate-950 ${
                                                idx === 0 ? 'bg-slate-900 dark:bg-slate-100' : 'bg-slate-300 dark:bg-slate-600'
                                            }`}
                                        />
                                        {/* Encabezado */}
                                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Confirmación #{c.id}</span>
                                            <Pill tono={tipo.tono}>{tipo.nombre}</Pill>
                                            {idx === 0 && ordenadas.length > 1 && (
                                                <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400">· la más reciente</span>
                                            )}
                                            <div className="ml-auto">
                                                {!puedeEliminar ? null : confirmDeleteId === c.id ? (
                                                    <span className="inline-flex items-center gap-1.5 text-[13px]">
                                                        <span className="text-rose-700 dark:text-rose-300">¿Eliminar esta confirmación?</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDelete(c.id)}
                                                            disabled={borrando}
                                                            className="inline-flex h-7 items-center gap-1 rounded-md bg-rose-600 px-2.5 text-[12px] font-medium text-white hover:bg-rose-700 disabled:opacity-60"
                                                        >
                                                            {borrando && <Loader2 className="h-3 w-3 animate-spin" />} Eliminar
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setConfirmDeleteId(null)}
                                                            disabled={borrando}
                                                            className="inline-flex h-7 items-center rounded-md border border-slate-200 px-2.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                                        >
                                                            No
                                                        </button>
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => setConfirmDeleteId(c.id)}
                                                        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/30 dark:hover:text-rose-400"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" /> Eliminar
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                        <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
                                            {c.confirmado_en
                                                ? new Date(c.confirmado_en).toLocaleString('es-BO', {
                                                      day: 'numeric',
                                                      month: 'long',
                                                      year: 'numeric',
                                                      hour: '2-digit',
                                                      minute: '2-digit',
                                                  })
                                                : 'Sin fecha'}
                                            {c.confirmado_por?.name && (
                                                <>
                                                    {' · '}
                                                    <span className="font-medium text-slate-700 dark:text-slate-300">{c.confirmado_por.name}</span>
                                                </>
                                            )}
                                        </p>

                                        {/* Cuerpo */}
                                        {(mostrarCobro || desglose.length > 0 || devueltos.length > 0 || c.observaciones_logistica || evidencia.length > 0) && (
                                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                                {mostrarCobro && (
                                                    <Bloque titulo="Cobro">
                                                        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                                                            {c.total_dinero_recibido != null && (
                                                                <div>
                                                                    <p className="text-[12px] text-slate-500 dark:text-slate-400">Recibido</p>
                                                                    <p className="text-base font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                                                        {bs(c.total_dinero_recibido)}
                                                                    </p>
                                                                </div>
                                                            )}
                                                            {Number(c.monto_pendiente) > 0 && (
                                                                <div>
                                                                    <p className="text-[12px] text-slate-500 dark:text-slate-400">Pendiente</p>
                                                                    <p className="text-base font-semibold text-rose-600 tabular-nums dark:text-rose-400">
                                                                        {bs(c.monto_pendiente)}
                                                                    </p>
                                                                </div>
                                                            )}
                                                            {pago && <Pill tono={pago.tono}>{pago.nombre}</Pill>}
                                                        </div>
                                                    </Bloque>
                                                )}

                                                {desglose.length > 0 && (
                                                    <Bloque titulo="Pagos por tipo">
                                                        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                                            {desglose.map((p: any, i: number) => (
                                                                <li key={i} className="flex justify-between gap-3 py-1 text-sm first:pt-0 last:pb-0">
                                                                    <span className="text-slate-600 dark:text-slate-300">
                                                                        {p.tipo_pago_nombre || 'Desconocido'}
                                                                        {p.referencia && <span className="ml-1 text-[12px] text-slate-400">({p.referencia})</span>}
                                                                    </span>
                                                                    <span className="font-medium text-slate-900 tabular-nums dark:text-slate-100">{bs(p.monto)}</span>
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </Bloque>
                                                )}

                                                {devueltos.length > 0 && (
                                                    <Bloque titulo={`Productos devueltos (${devueltos.length})`} className="sm:col-span-2">
                                                        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                                            {devueltos.map((p: any, i: number) => (
                                                                <li key={i} className="flex items-baseline justify-between gap-3 py-1 text-sm first:pt-0 last:pb-0">
                                                                    <span className="min-w-0 text-slate-800 dark:text-slate-200">
                                                                        {p.producto_nombre || 'Producto'}
                                                                        <span className="ml-1.5 font-medium text-amber-700 tabular-nums dark:text-amber-400">
                                                                            -{p.cantidad}
                                                                        </span>
                                                                    </span>
                                                                    <span className="text-slate-700 tabular-nums dark:text-slate-300">{bs(p.subtotal)}</span>
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </Bloque>
                                                )}

                                                {c.observaciones_logistica && (
                                                    <Bloque titulo="Observaciones" className="sm:col-span-2">
                                                        <p className="text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-300">{c.observaciones_logistica}</p>
                                                    </Bloque>
                                                )}

                                                {evidencia.length > 0 && (
                                                    <Bloque titulo={`Evidencia (${evidencia.length})`} className="sm:col-span-2">
                                                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                                                            {evidencia.map((e, i) => (
                                                                <a
                                                                    key={i}
                                                                    href={e.src}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="group relative aspect-square overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
                                                                    title={`Abrir ${e.etiqueta.toLowerCase()}`}
                                                                >
                                                                    <img src={e.src} alt={e.etiqueta} className="h-full w-full object-cover transition-transform group-hover:scale-105" />
                                                                    <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-medium text-white">
                                                                        {e.etiqueta}
                                                                    </span>
                                                                </a>
                                                            ))}
                                                        </div>
                                                    </Bloque>
                                                )}
                                            </div>
                                        )}
                                    </li>
                                );
                            })}
                        </ol>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
