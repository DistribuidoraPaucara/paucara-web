import { Megaphone, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { DEFAULT_IMAGE_PATH } from './ImagenNotificacionInput';

/** La imagen por defecto es solo un ícono: no aporta nada como imagen grande. */
export const esImagenReal = (url?: string | null): url is string => !!url && !url.endsWith(DEFAULT_IMAGE_PATH);

/**
 * Aviso emergente para notificaciones con imagen (promociones, ofertas…).
 * Dura más que un toast normal porque hay una imagen que mirar.
 */
export function mostrarToastConImagen(titulo: string, mensaje: string, imagenUrl: string) {
    toast.custom(
        (t) => (
            <div
                className={`w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl transition-all dark:border-slate-700 dark:bg-[#10151c] ${
                    t.visible ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'
                }`}
            >
                <img src={imagenUrl} alt="" className="aspect-[2/1] w-full object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />
                <div className="flex items-start gap-2.5 p-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300">
                        <Megaphone className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{titulo}</p>
                        {mensaje && <p className="mt-0.5 line-clamp-3 text-xs text-slate-600 dark:text-slate-300">{mensaje}</p>}
                    </div>
                    <button
                        type="button"
                        onClick={() => toast.dismiss(t.id)}
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        title="Cerrar"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>
        ),
        { duration: 8000 },
    );
}
