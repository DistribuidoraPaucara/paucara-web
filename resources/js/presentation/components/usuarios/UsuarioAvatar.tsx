// Foto del usuario o, si no tiene, sus iniciales
import { Avatar, AvatarFallback, AvatarImage } from '@/presentation/components/ui/avatar';
import { useInitials } from '@/presentation/hooks/use-initials';

export default function UsuarioAvatar({ nombre, avatar, className = 'h-8 w-8' }: { nombre: string; avatar?: string | null; className?: string }) {
    const iniciales = useInitials();

    return (
        <Avatar className={`shrink-0 overflow-hidden rounded-full ${className}`}>
            <AvatarImage src={avatar ?? undefined} alt="" className="object-cover" />
            <AvatarFallback className="bg-blue-50 text-xs font-semibold text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                {iniciales(nombre)}
            </AvatarFallback>
        </Avatar>
    );
}
