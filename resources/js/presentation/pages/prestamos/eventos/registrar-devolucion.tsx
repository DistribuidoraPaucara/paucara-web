import type { PrestamoCliente } from '@/domain/entities/prestamos';
import prestamoEventoService from '@/infrastructure/services/prestamo-evento.service';
import AppLayout from '@/layouts/app-layout';
import { RegistrarDevolucionGenerico } from '@/presentation/components/prestamos/RegistrarDevolucionGenerico';
import { Head } from '@inertiajs/react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';

interface Props {
    prestamoId: number;
}

/** Registrar devolución de un préstamo a evento (también se usa desde /prestamos/eventos/{id}/devoluciones). */
export default function RegistrarDevolucionEvento({ prestamoId }: Props) {
    const [prestamo, setPrestamo] = useState<PrestamoCliente | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let vigente = true;
        setLoading(true);
        setError('');
        prestamoEventoService
            .getById(prestamoId)
            // El formulario genérico tipa el préstamo como PrestamoCliente; los campos que usa son comunes
            .then((data) => vigente && setPrestamo(data as unknown as PrestamoCliente))
            .catch((err: unknown) => vigente && setError(err instanceof Error ? err.message : 'Error cargando el préstamo'))
            .finally(() => vigente && setLoading(false));
        return () => {
            vigente = false;
        };
    }, [prestamoId]);

    if (loading) {
        return (
            <AppLayout>
                <Head title="Registrar devolución - Evento" />
                <div className="flex flex-1 items-center justify-center gap-2 bg-slate-50/60 p-10 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Cargando préstamo…
                </div>
            </AppLayout>
        );
    }

    if (!prestamo) {
        return (
            <AppLayout>
                <Head title="Registrar devolución - Evento" />
                <div className="flex flex-1 flex-col gap-4 bg-slate-50/60 p-4 md:p-6 dark:bg-slate-950">
                    <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{error || 'No se pudo cargar el préstamo.'}</span>
                    </div>
                </div>
            </AppLayout>
        );
    }

    return (
        <RegistrarDevolucionGenerico
            prestamo={prestamo}
            tipoDevolucion="evento"
            prestamoId={prestamoId}
            rutaRetorno="/prestamos/eventos"
            titulo="Registrar devolución - Evento"
            registrarDevolucionFn={(id, payload) => prestamoEventoService.registrarDevolucion(id, payload)}
        />
    );
}
