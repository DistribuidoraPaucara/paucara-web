// Formulario de empleado, el mismo para crear y editar
import { empleadosConfig } from '@/config/modules/empleados.config';
import type { Empleado, EmpleadoFormData } from '@/domain/entities/empleados';
import { empleadosService } from '@/infrastructure/services/empleados.service';
import AppLayout from '@/layouts/app-layout';
import GenericFormContainer from '@/presentation/components/generic/generic-form-container';
import type { PermisoOpcion } from '@/presentation/components/usuarios/PermisosSelector';

export interface EmpleadoFormExtra {
    rolesDisponibles: { id: number; name: string; permissions: string[] }[];
    permissions: Record<string, PermisoOpcion[]>;
    /** Permisos directos, sin los que dan los roles */
    permisosAsignados: string[];
}

interface EmpleadosFormProps extends EmpleadoFormExtra {
    empleado?: Empleado;
}

export default function EmpleadosForm({ empleado, rolesDisponibles, permissions, permisosAsignados }: EmpleadosFormProps) {
    const initialData: EmpleadoFormData = {
        nombre: '',
        ci: '',
        codigo_empleado: '',
        fecha_ingreso: new Date().toLocaleDateString('en-CA'), // AAAA-MM-DD en hora local
        telefono: '',
        email: '',
        direccion: '',
        estado: 'activo',
        observaciones: '',
        puede_acceder_sistema: false,
        usernick: '',
        roles: [],
        password: '',
        password_confirmation: '',
        ...(empleado && {
            usernick: empleado.user?.usernick ?? '',
            roles: empleado.user?.roles?.map((rol) => rol.name) ?? [],
            ...(permisosAsignados.length > 0 && { permissions: permisosAsignados }),
            activo: empleado.activo ?? true,
            can_access_web: empleado.can_access_web ?? true,
            can_access_mobile: empleado.can_access_mobile ?? false,
        }),
    };

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Empleados', href: empleadosService.indexUrl() },
                { title: empleado ? 'Editar Empleado' : 'Nuevo Empleado', href: '#' },
            ]}
        >
            <GenericFormContainer<Empleado, EmpleadoFormData>
                entity={empleado}
                config={empleadosConfig}
                service={empleadosService}
                initialData={initialData}
                extraData={{ rolesDisponibles, permissions }}
            />
        </AppLayout>
    );
}
