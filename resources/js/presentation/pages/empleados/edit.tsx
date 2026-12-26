import type { Empleado } from '@/domain/entities/empleados';
import EmpleadosForm, { type EmpleadoFormExtra } from './form';

export default function EmpleadosEdit({ empleado, rolesDisponibles, permissions, permisosAsignados }: EmpleadoFormExtra & { empleado: Empleado }) {
    return <EmpleadosForm empleado={empleado} rolesDisponibles={rolesDisponibles} permissions={permissions} permisosAsignados={permisosAsignados} />;
}
