import type { VentaEntrega } from '@/domain/entities/entregas';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/presentation/components/ui/alert-dialog';

interface FinalizarEntregaDialogProps {
    abierto: boolean;
    onCerrar: () => void;
    onFinalizar: () => void;
    /** Ventas que siguen en tránsito: el servidor las pasará a "Sin reporte" */
    sinReporte: VentaEntrega[];
}

export default function FinalizarEntregaDialog({ abierto, onCerrar, onFinalizar, sinReporte }: FinalizarEntregaDialogProps) {
    const n = sinReporte.length;
    return (
        <AlertDialog open={abierto} onOpenChange={(o) => !o && onCerrar()}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>¿Finalizar la entrega?</AlertDialogTitle>
                    <AlertDialogDescription>
                        {n === 0
                            ? 'La entrega quedará como entregada.'
                            : `${n === 1 ? 'Falta confirmar 1 venta. Quedará' : `Falta confirmar ${n} ventas. Quedarán`} como «Sin reporte».`}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                {n > 0 && (
                    <ul className="max-h-60 divide-y divide-amber-100 overflow-y-auto rounded-md border border-amber-200 bg-amber-50/60 px-3 text-sm dark:divide-amber-500/10 dark:border-amber-500/30 dark:bg-amber-500/10">
                        {sinReporte.map((v) => (
                            <li key={v.id} className="flex justify-between gap-3 py-2">
                                <span className="min-w-0 truncate text-slate-800 dark:text-slate-200">{v.cliente?.nombre ?? 'Sin cliente'}</span>
                                <span className="shrink-0 text-slate-500 tabular-nums dark:text-slate-400">#{v.id}</span>
                            </li>
                        ))}
                    </ul>
                )}
                <AlertDialogFooter>
                    <AlertDialogCancel>Volver</AlertDialogCancel>
                    <AlertDialogAction onClick={onFinalizar} className="bg-emerald-600 text-white hover:bg-emerald-700">
                        {n > 0 ? 'Finalizar de todos modos' : 'Finalizar entrega'}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
