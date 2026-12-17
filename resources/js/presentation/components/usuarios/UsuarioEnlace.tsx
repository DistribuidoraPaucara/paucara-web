// Id del usuario vinculado a un cliente o empleado, con acceso a su edición en otra pestaña
import { useAuth } from '@/application/hooks/use-auth';
import type { Id } from '@/domain/entities/shared';
import { ExternalLink } from 'lucide-react';

export default function UsuarioEnlace({ userId }: { userId: Id }) {
    const { can } = useAuth();

    return (
        <div className="flex min-h-9 items-center justify-between gap-2 rounded-md bg-violet-50 px-3 py-1.5 text-sm dark:bg-violet-500/10">
            <span className="text-slate-600 dark:text-slate-300">
                ID de usuario <span className="font-mono font-semibold text-violet-700 dark:text-violet-300">#{userId}</span>
            </span>
            {can('usuarios.edit') && (
                <a
                    href={`/usuarios/${userId}/edit`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Se abre en otra pestaña"
                    className="inline-flex shrink-0 items-center gap-1 font-medium text-violet-700 hover:underline dark:text-violet-300"
                >
                    Abrir usuario
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="sr-only">(en otra pestaña)</span>
                </a>
            )}
        </div>
    );
}
