import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/presentation/components/ui/dialog';
import { Button } from '@/presentation/components/ui/button';
import { AlertCircle, CheckCircle2, RefreshCw, ShoppingCart } from 'lucide-react';

interface ProformaConvertirModalProps {
    isOpen: boolean;
    onClose: () => void;
    proforma: {
        id: number | string;
        numero?: string;
        total?: number | string;
        fecha_entrega_solicitada?: string;
        cliente?: { nombre?: string } | null;
    } | null;
    onConvertir: () => void;
    isProcessing: boolean;
    onRenovarReservas?: () => void;
    isRenovando?: boolean;
    errorState?: {
        code?: string;
        message?: string;
        reservasExpiradas?: number;
    } | null;
}

const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';

const fmtFecha = (f?: string) => {
    if (!f) return 'Sin fecha';
    const [y, m, d] = f.split('T')[0].split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('es-BO', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};

const hoyLocal = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Confirmación para convertir una proforma aprobada en venta (o renovar reservas expiradas). */
export function ProformaConvertirModal({
    isOpen,
    onClose,
    proforma,
    onConvertir,
    isProcessing,
    onRenovarReservas,
    isRenovando = false,
    errorState = null,
}: ProformaConvertirModalProps) {
    if (!proforma) return null;

    const expiradas = errorState?.code === 'RESERVAS_EXPIRADAS';
    const total = Number(proforma.total ?? 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    return (
        <Dialog open={isOpen} onOpenChange={(v) => !v && !isProcessing && !isRenovando && onClose()}>
            <DialogContent className="w-[95vw] max-w-lg gap-0 overflow-hidden rounded-xl border-slate-200 p-0 sm:max-w-lg dark:border-slate-800 dark:bg-slate-950">
                {/* Encabezado */}
                <div className="flex items-start gap-3 border-b border-slate-200 px-5 py-4 pr-12 dark:border-slate-800">
                    <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                            expiradas
                                ? 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        }`}
                    >
                        {expiradas ? <AlertCircle className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className={EYEBROW}>{expiradas ? 'Reservas expiradas' : 'Convertir a venta'}</p>
                        <DialogTitle className="font-mono text-base font-semibold text-slate-900 dark:text-slate-100">
                            {proforma.numero || `#${proforma.id}`}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
                            {proforma.cliente?.nombre ? `${proforma.cliente.nombre} · ` : ''}Bs {total}
                        </DialogDescription>
                    </div>
                </div>

                {/* Cuerpo */}
                {expiradas ? (
                    <div className="space-y-3 px-5 py-4 text-xs text-slate-700 dark:text-slate-300">
                        <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                            <span className="font-semibold">{errorState?.reservasExpiradas ?? 0} reserva(s)</span> de esta proforma expiraron. Renuévalas
                            para poder convertirla a venta.
                        </p>
                        <p>Renovar extiende las reservas por <strong>7 días</strong> con los mismos productos y cantidades.</p>
                    </div>
                ) : (
                    <div className="space-y-4 px-5 py-4">
                        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800">
                            <div className="bg-white p-3 dark:bg-slate-950">
                                <p className={EYEBROW}>Entrega solicitada</p>
                                <p className="mt-0.5 text-xs font-medium text-slate-900 dark:text-slate-100">{fmtFecha(proforma.fecha_entrega_solicitada)}</p>
                            </div>
                            <div className="bg-white p-3 dark:bg-slate-950">
                                <p className={EYEBROW}>Fecha de venta</p>
                                <p className="mt-0.5 text-xs font-medium text-slate-900 dark:text-slate-100">{fmtFecha(hoyLocal())}</p>
                            </div>
                        </div>

                        <div>
                            <p className={EYEBROW}>Al convertir se hará lo siguiente</p>
                            <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                                {[
                                    'Se crea una venta con los productos de esta proforma',
                                    'Se consume el stock reservado',
                                    'Se generan los números de serie correspondientes',
                                    'La proforma queda marcada como convertida',
                                ].map((t) => (
                                    <li key={t} className="flex items-start gap-2">
                                        <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                        {t}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                )}

                {/* Pie */}
                <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/40">
                    <Button variant="outline" size="sm" onClick={onClose} disabled={isProcessing || isRenovando}>
                        Cancelar
                    </Button>
                    {expiradas ? (
                        <Button
                            size="sm"
                            onClick={() => onRenovarReservas?.()}
                            disabled={isRenovando || isProcessing}
                            className="min-w-[150px] bg-slate-900 text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isRenovando ? 'animate-spin' : ''}`} />
                            {isRenovando ? 'Renovando…' : 'Renovar reservas'}
                        </Button>
                    ) : (
                        <Button
                            size="sm"
                            onClick={onConvertir}
                            disabled={isProcessing}
                            className="min-w-[150px] bg-slate-900 text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <ShoppingCart className="mr-1.5 h-3.5 w-3.5" />
                            {isProcessing ? 'Convirtiendo…' : 'Convertir a venta'}
                        </Button>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
