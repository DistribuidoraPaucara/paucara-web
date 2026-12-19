import { AlertCircle, Loader2, X } from 'lucide-react';
import { useState } from 'react';

interface Props {
    prestamoId: number;
    /** /api/prestamos-cliente | /api/prestamos-evento | /api/prestamos-proveedor */
    endpoint: string;
    isOpen: boolean;
    onClose: () => void;
    onAnulado: () => void;
}

const MIN_MOTIVO = 10;

export default function AnularPrestamoModal({ prestamoId, endpoint, isOpen, onClose, onAnulado }: Props) {
    const [motivo, setMotivo] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (!isOpen) return null;

    const cerrar = () => {
        if (loading) return;
        setMotivo('');
        setError(null);
        onClose();
    };

    const anular = async () => {
        if (motivo.trim().length < MIN_MOTIVO) {
            setError(`El motivo debe tener al menos ${MIN_MOTIVO} caracteres`);
            return;
        }
        try {
            setLoading(true);
            setError(null);
            const response = await fetch(`${endpoint}/${prestamoId}/anular`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({ razon_anulacion: motivo.trim() }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok || data?.success === false) {
                throw new Error(data?.message || `Error al anular el préstamo (HTTP ${response.status})`);
            }
            setMotivo('');
            onAnulado();
            onClose();
        } catch (err: any) {
            setError(err?.message || 'Error al anular el préstamo');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={cerrar}>
            <div
                className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <AlertCircle className="h-5 w-5 text-red-600" />
                        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Anular préstamo #{prestamoId}</h2>
                    </div>
                    <button type="button" onClick={cerrar} disabled={loading} className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="space-y-4 text-sm">
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
                        Las cantidades pendientes de devolución se revertirán en el stock de prestables y el préstamo quedará
                        <b> CANCELADO</b>. Esta acción no se puede deshacer.
                    </div>

                    <div>
                        <label className="mb-1.5 block font-medium text-slate-700 dark:text-slate-300">Motivo de la anulación *</label>
                        <textarea
                            value={motivo}
                            onChange={(e) => {
                                setMotivo(e.target.value);
                                if (error) setError(null);
                            }}
                            rows={3}
                            disabled={loading}
                            autoFocus
                            placeholder="Ej.: registro duplicado, error de cantidades…"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:ring-2 focus:ring-red-500 focus:outline-none dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                        />
                        <p className="mt-1 text-xs text-slate-400">Mínimo {MIN_MOTIVO} caracteres</p>
                    </div>

                    {error && (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
                            {error}
                        </div>
                    )}

                    <div className="flex gap-3 pt-2">
                        <button
                            type="button"
                            onClick={cerrar}
                            disabled={loading}
                            className="flex-1 rounded-lg border border-slate-300 px-4 py-2 text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={anular}
                            disabled={loading || motivo.trim().length < MIN_MOTIVO}
                            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-white hover:bg-red-700 disabled:opacity-50"
                        >
                            {loading ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" /> Anulando…
                                </>
                            ) : (
                                'Anular préstamo'
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
