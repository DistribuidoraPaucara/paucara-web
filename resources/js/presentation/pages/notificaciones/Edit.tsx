import notificacionesService, { type NotificacionRecurrente } from '@/infrastructure/services/notificaciones.service';
import AppLayout from '@/layouts/app-layout';
import { NotificacionForm, valoresDesdeNotificacion, type NotificacionFormContexto } from '@/presentation/components/notificaciones/NotificacionForm';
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
import { Button } from '@/presentation/components/ui/button';
import { Head, router } from '@inertiajs/react';
import { Pencil, Send } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-toastify';

interface Props {
    notificacion: NotificacionRecurrente;
}

/** Botón "Enviar ahora" con confirmación. El backend envía la versión guardada, así que guarda antes si hay cambios. */
function EnviarAhora({ id, ctx }: { id: number; ctx: NotificacionFormContexto }) {
    const [abierto, setAbierto] = useState(false);
    const [enviando, setEnviando] = useState(false);

    const enviar = async () => {
        if (ctx.hayCambios && !(await ctx.guardar())) return;

        setEnviando(true);
        try {
            await notificacionesService.enviar(id);
            toast.success('Enviando la notificación. Puede tardar unos segundos.');
        } catch (error) {
            toast.error('No se pudo iniciar el envío');
            console.error(error);
        } finally {
            setEnviando(false);
        }
    };

    return (
        <>
            <Button type="button" variant="outline" onClick={() => setAbierto(true)} disabled={enviando || ctx.ocupado} className="gap-2">
                <Send className="h-4 w-4" />
                {enviando ? 'Enviando...' : ctx.hayCambios ? 'Guardar y Enviar' : 'Enviar Ahora'}
            </Button>

            <AlertDialog open={abierto} onOpenChange={setAbierto}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Enviar notificación ahora?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Se enviará <strong>"{ctx.values.titulo}"</strong> de inmediato a <strong>{ctx.destinatarios}</strong>. Este envío no
                            reemplaza a los horarios programados.
                            {ctx.hayCambios && (
                                <span className="mt-2 block font-medium text-amber-700 dark:text-amber-400">
                                    Tienes cambios sin guardar: se guardarán antes de enviar.
                                </span>
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={enviar}>{ctx.hayCambios ? 'Guardar y enviar' : 'Enviar ahora'}</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

export default function NotificacionesEdit({ notificacion }: Props) {
    const [valoresIniciales] = useState(() => valoresDesdeNotificacion(notificacion));

    return (
        <AppLayout>
            <Head title={`Editar: ${notificacion.titulo}`} />

            <div className="space-y-4 p-2">
                <div className="flex items-center gap-2.5">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-sm">
                        <Pencil className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="truncate text-lg font-semibold text-slate-900 dark:text-white">{notificacion.titulo}</h1>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Editar notificación <span className="font-mono">#{notificacion.id}</span>
                        </p>
                    </div>
                </div>

                <NotificacionForm
                    valoresIniciales={valoresIniciales}
                    textoGuardar="Guardar Cambios"
                    guardarEnServidor={(payload) => notificacionesService.actualizar(notificacion.id, payload)}
                    alGuardar={() => {
                        toast.success('Notificación actualizada exitosamente');
                        router.visit('/notificaciones');
                    }}
                    accionesExtra={(ctx) => <EnviarAhora id={notificacion.id} ctx={ctx} />}
                />
            </div>
        </AppLayout>
    );
}
