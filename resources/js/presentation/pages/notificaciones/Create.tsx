import notificacionesService from '@/infrastructure/services/notificaciones.service';
import AppLayout from '@/layouts/app-layout';
import { NotificacionForm, valoresNuevaNotificacion } from '@/presentation/components/notificaciones/NotificacionForm';
import { Head, router } from '@inertiajs/react';
import { Megaphone } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-toastify';

export default function NotificacionesCreate() {
    const [valoresIniciales] = useState(valoresNuevaNotificacion);

    return (
        <AppLayout>
            <Head title="Crear Notificación" />

            <div className="space-y-4 p-2">
                <div className="flex items-center gap-2.5">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-sm">
                        <Megaphone className="h-4 w-4" />
                    </div>
                    <div>
                        <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Nueva notificación</h1>
                        <p className="hidden text-xs text-slate-500 md:inline dark:text-slate-400">
                            La app la enviará automáticamente según el horario que programes
                        </p>
                    </div>
                </div>

                <NotificacionForm
                    valoresIniciales={valoresIniciales}
                    textoGuardar="Crear Notificación"
                    guardarEnServidor={(payload) => notificacionesService.crear(payload)}
                    alGuardar={() => {
                        toast.success('Notificación creada exitosamente');
                        router.visit('/notificaciones');
                    }}
                />
            </div>
        </AppLayout>
    );
}
