import EmpleadosForm, { type EmpleadoFormExtra } from './form';

export default function EmpleadosCreate({ rolesDisponibles, permissions, permisosAsignados }: EmpleadoFormExtra) {
    return <EmpleadosForm rolesDisponibles={rolesDisponibles} permissions={permissions} permisosAsignados={permisosAsignados} />;
}
