import type { PrestamoCliente } from '@/domain/entities/prestamos';
import prestamoProveedorService from '@/infrastructure/services/prestamo-proveedor.service';
import AppLayout from '@/layouts/app-layout';
import { RegistrarDevolucionGenerico } from '@/presentation/components/prestamos/RegistrarDevolucionGenerico';
import { Head } from '@inertiajs/react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';

interface Props {
    prestamoId: number;
}

/** Devolver al proveedor lo recibido en préstamo. */
export default function RegistrarDevolucionProveedor({ prestamoId }: Props) {
    const [prestamo, setPrestamo] = useState<PrestamoCliente | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let vigente = true;
        setLoading(true);
        setError('');
        prestamoProveedorService
            .getById(prestamoId)
            // El formulario genérico tipa el préstamo como PrestamoCliente; los campos que usa son comunes
            .then((data) => vigente && setPrestamo(data as unknown as PrestamoCliente))
            .catch((err: unknown) => vigente && setError(err instanceof Error ? err.message : 'Error cargando el préstamo'))
            .finally(() => vigente && setLoading(false));
        return () => {
            vigente = false;
        };
    }, [prestamoId]);

    // El backend de proveedor descuenta del almacén de cabecera: solo recibe estos campos.
    // cantidad_devuelta = buen estado; cantidad_dañada_total va aparte.
    const registrarDevolucion = (id: number, payload: any) =>
        prestamoProveedorService.registrarDevolucion(id, {
            fecha_devolucion: payload.fecha_devolucion,
            monto_cobrado_daño_total: payload.monto_cobrado_daño_total,
            observaciones: payload.observaciones,
            detalles: payload.detalles.map((d: any) => ({
                prestamo_proveedor_detalle_id: d.prestamo_proveedor_detalle_id,
                cantidad_devuelta: d.cantidad_devuelta,
                cantidad_dañada_total: d.cantidad_dañada_total,
            })),
        });

    if (loading) {
        return (
            <AppLayout>
                <Head title="Registrar devolución - Proveedor" />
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
                <Head title="Registrar devolución - Proveedor" />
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
            tipoDevolucion="proveedor"
            prestamoId={prestamoId}
            rutaRetorno="/prestamos/proveedores"
            titulo="Registrar devolución - Proveedor"
            registrarDevolucionFn={registrarDevolucion}
        />
    );
}
