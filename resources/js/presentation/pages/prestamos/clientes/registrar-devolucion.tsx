import React, { useEffect, useState } from 'react';
import AppLayout from '@/layouts/app-layout';
import { AlertCircle, Loader2 } from 'lucide-react';
import type { PrestamoCliente } from '@/domain/entities/prestamos';
import prestamoClienteService from '@/infrastructure/services/prestamo-cliente.service';
import { RegistrarDevolucionGenerico } from '@/presentation/components/prestamos/RegistrarDevolucionGenerico';

interface Props {
    prestamoId: number;
}

export default function RegistrarDevolucionCliente({ prestamoId }: Props) {
    const [prestamo, setPrestamo] = useState<PrestamoCliente | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        cargarPrestamo();
    }, [prestamoId]);

    const cargarPrestamo = async () => {
        setLoading(true);
        try {
            const data = await prestamoClienteService.getById(prestamoId);

            setPrestamo(data);
        } catch (err: any) {
            const msg = err.message || 'Error cargando préstamo';
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    const registrarDevolucionFn = async (prestamoId: number, payload: any) => {
        return await prestamoClienteService.registrarDevolucion(prestamoId, payload);
    };

    if (loading) {
        return (
            <AppLayout>
                <div className="flex flex-1 items-center justify-center gap-2 bg-slate-50/60 p-10 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Cargando préstamo…
                </div>
            </AppLayout>
        );
    }

    if (!prestamo && error) {
        return (
            <AppLayout>
                <div className="flex flex-1 flex-col gap-4 bg-slate-50/60 p-4 md:p-6 dark:bg-slate-950">
                    <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                </div>
            </AppLayout>
        );
    }

    return (
        <RegistrarDevolucionGenerico
            prestamo={prestamo}
            tipoDevolucion="cliente"
            prestamoId={prestamoId}
            rutaRetorno="/prestamos/clientes"
            titulo="Registrar devolución - Cliente"
            registrarDevolucionFn={registrarDevolucionFn}
        />
    );
}
