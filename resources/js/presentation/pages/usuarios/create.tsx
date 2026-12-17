import AppLayout from '@/layouts/app-layout';
import type { PermisoOpcion } from '@/presentation/components/usuarios/PermisosSelector';
import UsuarioForm, { type RolOpcion } from '@/presentation/components/usuarios/UsuarioForm';
import { type BreadcrumbItem } from '@/types';
import { Head } from '@inertiajs/react';

interface PageProps {
    roles: RolOpcion[];
    permissions: Record<string, PermisoOpcion[]>;
    [key: string]: unknown;
}

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Gestión de Usuarios', href: '/usuarios' },
    { title: 'Crear Usuario', href: '/usuarios/create' },
];

export default function Create({ roles, permissions }: PageProps) {
    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Crear Usuario" />
            <UsuarioForm roles={roles} permissions={permissions} />
        </AppLayout>
    );
}
