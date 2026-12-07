import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { useToast } from '@/presentation/hooks/useToast';
import { AlertCircle, Check, Loader2 } from 'lucide-react';
import axios from 'axios';

interface EstadoLogistica {
    id: number;
    codigo: string;
    nombre: string;
    descripcion?: string;
    color?: string;
    icono?: string;
    activo: boolean;
}

interface ActualizarEstadoLogisticoModalProps {
    isOpen: boolean;
    onClose: () => void;
    venta: any;
    onSuccess?: () => void;
}

const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const BTN_SEC =
    'inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const BTN_PRI =
    'inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-sm font-medium text-white transition hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300';

function Punto({ color }: { color?: string }) {
    return <span className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10" style={{ backgroundColor: color || '#cbd5e1' }} />;
}

export default function ActualizarEstadoLogisticoModal({ isOpen, onClose, venta, onSuccess }: ActualizarEstadoLogisticoModalProps) {
    const { error: toastError, success: toastSuccess } = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [isLoadingStates, setIsLoadingStates] = useState(false);
    const [estados, setEstados] = useState<EstadoLogistica[]>([]);
    const [selectedEstadoId, setSelectedEstadoId] = useState<number | null>(null);
    const [observaciones, setObservaciones] = useState('');
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setObservaciones('');
        setSelectedEstadoId(null);
        setError(null);
        setIsLoadingStates(true);
        axios
            .get('/api/estados-logistica?categoria=venta_logistica&activo=true')
            .then((response) => setEstados(response.data?.data?.data ?? []))
            .catch(() => {
                setError('No se pudieron cargar los estados logísticos disponibles.');
                toastError('No se pudieron cargar los estados logísticos');
            })
            .finally(() => setIsLoadingStates(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const estadoActual = venta?.estado_logistica;

    const handleActualizar = async () => {
        if (!selectedEstadoId) {
            setError('Selecciona el nuevo estado logístico.');
            return;
        }
        setIsLoading(true);
        setError(null);
        try {
            const response = await axios.patch(`/api/ventas/${venta.id}/actualizar-estado-logistico`, {
                estado_logistico_id: selectedEstadoId,
                observaciones: observaciones.trim() || undefined,
            });
            if (response.data.success) {
                toastSuccess('Estado logístico actualizado');
                onClose();
                onSuccess?.();
            } else {
                setError(response.data.message || 'No se pudo actualizar el estado logístico.');
            }
        } catch (err: any) {
            const message = err.response?.data?.message || 'Error al actualizar el estado logístico';
            setError(message);
            toastError(message);
        } finally {
            setIsLoading(false);
        }
    };

    const ocupado = isLoading || isLoadingStates;

    return (
        <Dialog open={isOpen} onOpenChange={(abierto) => !abierto && !isLoading && onClose()}>
            <DialogContent className="gap-0 p-0 sm:max-w-lg">
                <DialogHeader className="border-b border-slate-200 px-5 py-4 text-left dark:border-slate-800">
                    <p className={EYEBROW}>Venta #{venta?.id}</p>
                    <DialogTitle className="text-lg font-semibold text-slate-900 dark:text-slate-100">Cambiar estado logístico</DialogTitle>
                    <DialogDescription className="truncate text-sm text-slate-500 dark:text-slate-400">
                        {venta?.cliente?.nombre ?? 'Cliente sin nombre'}
                        {venta?.numero && <span className="ml-1.5 font-mono text-[12px]">{venta.numero}</span>}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 px-5 py-4">
                    <div className="flex items-center gap-2 text-sm">
                        <span className="text-slate-500 dark:text-slate-400">Estado actual:</span>
                        {estadoActual ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                                <Punto color={estadoActual.color} /> {estadoActual.nombre}
                            </span>
                        ) : (
                            <span className="text-slate-400">sin estado</span>
                        )}
                    </div>

                    <div>
                        <p className={`${EYEBROW} mb-1.5`}>Nuevo estado</p>
                        {isLoadingStates ? (
                            <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 py-8 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                <Loader2 className="h-4 w-4 animate-spin" /> Cargando estados…
                            </div>
                        ) : estados.length === 0 ? (
                            <p className="rounded-lg border border-slate-200 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                No hay estados disponibles.
                            </p>
                        ) : (
                            <div role="radiogroup" className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                                {estados.map((estado) => {
                                    const seleccionado = selectedEstadoId === estado.id;
                                    const esActual = estadoActual?.id === estado.id;
                                    return (
                                        <button
                                            key={estado.id}
                                            type="button"
                                            role="radio"
                                            aria-checked={seleccionado}
                                            disabled={isLoading || esActual}
                                            onClick={() => setSelectedEstadoId(estado.id)}
                                            className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed ${
                                                seleccionado ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                                            } ${esActual ? 'opacity-50' : ''}`}
                                        >
                                            <Punto color={estado.color} />
                                            <span className="min-w-0 flex-1">
                                                <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                                                    {estado.nombre}
                                                    {esActual && <span className="ml-1.5 text-[12px] font-normal text-slate-500">(actual)</span>}
                                                </span>
                                                {estado.descripcion && (
                                                    <span className="block truncate text-[12px] text-slate-500 dark:text-slate-400">{estado.descripcion}</span>
                                                )}
                                            </span>
                                            <span
                                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                                                    seleccionado
                                                        ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                                                        : 'border-slate-300 dark:border-slate-600'
                                                }`}
                                            >
                                                {seleccionado && <Check className="h-3 w-3" strokeWidth={3} />}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div>
                        <label htmlFor="obs-estado-logistico" className={`${EYEBROW} mb-1.5 block`}>
                            Observaciones <span className="tracking-normal normal-case">(opcional)</span>
                        </label>
                        <textarea
                            id="obs-estado-logistico"
                            value={observaciones}
                            onChange={(e) => setObservaciones(e.target.value)}
                            placeholder="Ej.: retraso por lluvia, cliente no disponible…"
                            rows={3}
                            disabled={ocupado}
                            className="w-full resize-none rounded-md border border-slate-200 bg-white px-3 py-2 text-sm! text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">Se guarda en el historial logístico de la venta.</p>
                    </div>

                    {error && (
                        <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                        </div>
                    )}
                </div>

                <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                    <button type="button" className={BTN_SEC} onClick={onClose} disabled={isLoading}>
                        Cancelar
                    </button>
                    <button type="button" className={BTN_PRI} onClick={handleActualizar} disabled={ocupado || !selectedEstadoId}>
                        {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                        {isLoading ? 'Guardando…' : 'Cambiar estado'}
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
