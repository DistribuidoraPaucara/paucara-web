import type { Empleado } from '@/domain/entities/empleados';
import { accesoDe, ESTADOS } from './empleado.utils';

export function EstadoBadge({ estado }: { estado: string }) {
    const { texto, clase } = ESTADOS[estado] ?? { texto: estado, clase: ESTADOS.inactivo.clase };
    return (
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ring-1 ring-inset ${clase}`}>
            {texto}
        </span>
    );
}

export function AccesoSistema({ empleado }: { empleado: Empleado }) {
    const { texto, punto, clase } = accesoDe(empleado);
    return (
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${clase}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${punto}`} />
            {texto}
        </span>
    );
}
