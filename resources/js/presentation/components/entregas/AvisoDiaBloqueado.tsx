import { useDiasBloqueadosEntrega } from '@/application/hooks/use-dias-bloqueados-entrega';
import { CalendarX } from 'lucide-react';

const largo = (iso: string) => {
    const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
    return new Date(a, m - 1, d).toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long' });
};

interface Props {
    fecha?: string | null;
    onCambiar: (fecha: string) => void;
}

/** Avisa si la fecha elegida es un día sin entregas y ofrece el siguiente disponible. */
export default function AvisoDiaBloqueado({ fecha, onCambiar }: Props) {
    const { bloqueo, siguienteLibre } = useDiasBloqueadosEntrega();
    const dia = bloqueo(fecha);
    if (!fecha || !dia) return null;
    const libre = siguienteLibre(fecha);

    return (
        <p
            role="alert"
            className="mt-1.5 flex items-start gap-1.5 rounded-md bg-rose-50 px-2.5 py-2 text-[11px] text-rose-800 dark:bg-rose-500/10 dark:text-rose-300"
        >
            <CalendarX className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>
                No hay entregas el {largo(fecha)}
                {dia.motivo ? ` (${dia.motivo})` : ''}.{' '}
                {libre && (
                    <button type="button" onClick={() => onCambiar(libre)} className="font-semibold underline underline-offset-2">
                        Pasar al {largo(libre)}
                    </button>
                )}
            </span>
        </p>
    );
}
