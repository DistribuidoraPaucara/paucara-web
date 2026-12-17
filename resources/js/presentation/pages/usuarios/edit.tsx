import AppLayout from '@/layouts/app-layout';
import type { PermisoOpcion } from '@/presentation/components/usuarios/PermisosSelector';
import UsuarioForm, { type RolOpcion } from '@/presentation/components/usuarios/UsuarioForm';
import { type BreadcrumbItem } from '@/types';
import { Head } from '@inertiajs/react';

interface PageProps {
    user: { id: number; name: string; usernick: string; email: string | null };
    roles: RolOpcion[];
    userRoles: number[];
    permissions: Record<string, PermisoOpcion[]>;
    userPermissions: number[];
    [key: string]: unknown;
}

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Gestión de Usuarios', href: '/usuarios' },
    { title: 'Editar Usuario', href: '' },
];

export default function Edit({ user, roles, userRoles, permissions, userPermissions }: PageProps) {
    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`Editar Usuario: ${user.name}`} />
            <UsuarioForm user={user} roles={roles} permissions={permissions} userRoles={userRoles} userPermissions={userPermissions} />
        </AppLayout>
    );
}
