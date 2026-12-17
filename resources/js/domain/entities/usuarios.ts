// Domain: Usuarios
import type { BaseEntity } from './generic';
import type { Id, Pagination } from './shared';

export interface Permission extends BaseEntity {
    id: Id;
    name: string;
    description?: string | null;
}

export interface Role extends BaseEntity {
    id: Id;
    name: string;
    permissions: Permission[];
}

export interface Usuario extends BaseEntity {
    id: Id;
    name: string;
    usernick: string;
    email: string | null;
    avatar?: string | null;
    activo?: boolean;
    created_at: string;
    updated_at: string;
    roles: Role[];
    permissions: Permission[];
}

// =============== PAGE PROPS ===============

export interface UsersIndexPageProps {
    users: Pagination<Usuario>;
    roles: Role[];
    filters: {
        search?: string;
        role?: string;
    };
    [key: string]: unknown;
}

export interface UsersShowPageProps {
    user: Usuario;
    [key: string]: unknown;
}
