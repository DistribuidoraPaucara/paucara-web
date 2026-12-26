import { useAuth } from '@/application/hooks/use-auth';
import type { Role } from '@/domain/entities/admin-permisos';
import { NotificationService } from '@/infrastructure/services/notification.service';
import { rolesService } from '@/infrastructure/services/roles.service';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import RolBadge from '@/presentation/components/usuarios/RolBadge';
import type { BreadcrumbItem } from '@/types';
import { Head, Link, router } from '@inertiajs/react';
import { Eye, History, Loader2, Pencil, Plus, Search, ShieldCheck, Trash2, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import Paginacion, { type Paginado } from '../components/Paginacion';

interface Props {
    roles: Paginado<Role>;
    totalPermisos: number;
    filters: { search: string };
}

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Roles', href: '/roles' }];

const TH = 'px-3 py-2 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400';
const ACCION = 'flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition dark:text-slate-400';

export default function RolesIndexPage({ roles, totalPermisos, filters }: Props) {
    const { can } = useAuth();
    const [busqueda, setBusqueda] = useState(filters.search);
    const [cargando, setCargando] = useState(false);
    const [eliminando, setEliminando] = useState<Role['id'] | null>(null);

    const cargar = (cambios: { search?: string; page?: number } = {}) => {
        const { search, page } = { search: busqueda.trim(), page: 1, ...cambios };
        router.get(
            rolesService.indexUrl(),
            { ...(search && { search }), ...(page > 1 && { page }) },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setCargando(true),
                onFinish: () => setCargando(false),
            },
        );
    };

    // Busca sola al dejar de escribir
    useEffect(() => {
        if (busqueda.trim() === filters.search) return;
        const timer = setTimeout(() => cargar(), 500);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [busqueda, filters.search]);

    const eliminar = async (rol: Role) => {
        const confirmado = await NotificationService.confirm(`Se eliminará el rol "${rol.name}". Esta acción no se puede deshacer.`, {
            title: 'Eliminar rol',
            confirmText: 'Sí, eliminar',
        });
        if (!confirmado) return;

        router.delete(rolesService.destroyUrl(rol.id), {
            preserveScroll: true,
            onStart: () => setEliminando(rol.id),
            onFinish: () => setEliminando(null),
            onSuccess: (page) => {
                // Si mientras tanto le asignaron usuarios, el servidor no lo elimina y vuelve al listado
                if ((page.props as unknown as Props).roles.data.some((r) => r.id === rol.id)) {
                    NotificationService.error('No se puede eliminar: el rol tiene usuarios asignados.');
                    return;
                }
                NotificationService.success(`Rol ${rol.name} eliminado.`);
            },
            onError: () => NotificationService.error('No se pudo eliminar el rol.'),
        });
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Roles" />

            <div className="space-y-3 p-3 sm:p-4">
                <header className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
                            <ShieldCheck className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                            <h1 className="truncate text-lg font-semibold text-slate-900 dark:text-white">Roles</h1>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">Grupos de permisos que se asignan a los usuarios</p>
                        </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                        {can('roles.show') && (
                            <Button asChild variant="outline" className="h-9">
                                <Link href={rolesService.historialUrl()}>
                                    <History className="h-4 w-4 sm:mr-1.5" />
                                    <span className="sr-only sm:not-sr-only">Historial</span>
                                </Link>
                            </Button>
                        )}
                        {can('roles.create') && (
                            <Button asChild className="h-9 shrink-0 bg-blue-600 text-white hover:bg-blue-700">
                                <Link href={rolesService.createUrl()}>
                                    <Plus className="mr-1.5 h-4 w-4" />
                                    Nuevo rol
                                </Link>
                            </Button>
                        )}
                    </div>
                </header>

                <div className="relative rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
                    {cargando ? (
                        <Loader2 className="pointer-events-none absolute top-1/2 left-5 -mt-2 h-4 w-4 animate-spin text-blue-500" />
                    ) : (
                        <Search className="pointer-events-none absolute top-1/2 left-5 -mt-2 h-4 w-4 text-slate-400" />
                    )}
                    <Input
                        type="search"
                        aria-label="Buscar roles"
                        placeholder="Nombre del rol"
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && cargar()}
                        className="h-9 pl-9"
                    />
                </div>

                <div
                    aria-busy={cargando}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                >
                    {roles.data.length === 0 ? (
                        <div className="py-12 text-center">
                            <ShieldCheck className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                            <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                                {busqueda ? 'No se encontraron roles' : 'No hay roles registrados'}
                            </p>
                        </div>
                    ) : (
                        <table className={cn('w-full text-sm transition-opacity', cargando && 'opacity-60')}>
                            <thead className="border-b border-slate-200 dark:border-slate-800">
                                <tr>
                                    <th className={TH}>Rol</th>
                                    <th className={`${TH} text-right`}>Usuarios</th>
                                    <th className={TH}>Permisos</th>
                                    <th className={`${TH} hidden lg:table-cell`}>Guard</th>
                                    <th className={`${TH} hidden md:table-cell`}>Creado</th>
                                    <th className={`${TH} w-28`}>
                                        <span className="sr-only">Acciones</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {roles.data.map((rol) => {
                                    const usuarios = rol.users_count ?? 0;
                                    const permisos = rol.permissions_count ?? 0;
                                    const porcentaje = totalPermisos ? Math.round((permisos / totalPermisos) * 100) : 0;
                                    return (
                                        <tr
                                            key={rol.id}
                                            className={cn('hover:bg-slate-50 dark:hover:bg-slate-800/40', eliminando === rol.id && 'opacity-50')}
                                        >
                                            <td className="px-3 py-1.5">
                                                <RolBadge nombre={rol.name} />
                                            </td>
                                            <td className="px-3 py-1.5 text-right tabular-nums">
                                                <span
                                                    className={cn(
                                                        'inline-flex items-center gap-1.5',
                                                        usuarios
                                                            ? 'font-semibold text-blue-700 dark:text-blue-300'
                                                            : 'text-slate-500 dark:text-slate-400',
                                                    )}
                                                >
                                                    <Users className="h-3.5 w-3.5" />
                                                    {usuarios}
                                                </span>
                                            </td>
                                            <td className="px-3 py-1.5" title={`${permisos} de ${totalPermisos} permisos (${porcentaje}%)`}>
                                                <span className="flex items-center gap-2.5">
                                                    <span className="w-8 text-right font-semibold text-violet-700 tabular-nums dark:text-violet-300">
                                                        {permisos}
                                                    </span>
                                                    <span className="hidden h-1.5 w-28 overflow-hidden rounded-full bg-slate-100 sm:block dark:bg-slate-800">
                                                        <span
                                                            className="block h-full rounded-full bg-violet-500"
                                                            style={{ width: `${porcentaje}%` }}
                                                        />
                                                    </span>
                                                </span>
                                            </td>
                                            <td className="hidden px-3 py-1.5 font-mono text-xs text-slate-500 lg:table-cell dark:text-slate-400">
                                                {rol.guard_name}
                                            </td>
                                            <td className="hidden px-3 py-1.5 text-xs text-slate-500 tabular-nums md:table-cell dark:text-slate-400">
                                                {new Date(rol.created_at).toLocaleDateString('es-BO')}
                                            </td>
                                            <td className="py-1 pr-2">
                                                <div className="flex justify-end">
                                                    {can('roles.show') && (
                                                        <Link
                                                            href={rolesService.showUrl(rol.id)}
                                                            title="Ver"
                                                            aria-label={`Ver ${rol.name}`}
                                                            className={`${ACCION} hover:bg-sky-50 hover:text-sky-700 dark:hover:bg-sky-500/10 dark:hover:text-sky-300`}
                                                        >
                                                            <Eye className="h-4 w-4" />
                                                        </Link>
                                                    )}
                                                    {can('roles.edit') && (
                                                        <Link
                                                            href={rolesService.editUrl(rol.id)}
                                                            title="Editar"
                                                            aria-label={`Editar ${rol.name}`}
                                                            className={`${ACCION} hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-500/10 dark:hover:text-amber-300`}
                                                        >
                                                            <Pencil className="h-4 w-4" />
                                                        </Link>
                                                    )}
                                                    {can('roles.delete') && (
                                                        <button
                                                            type="button"
                                                            onClick={() => eliminar(rol)}
                                                            disabled={usuarios > 0 || eliminando !== null}
                                                            title={usuarios > 0 ? 'No se puede eliminar: tiene usuarios asignados' : 'Eliminar'}
                                                            aria-label={`Eliminar ${rol.name}`}
                                                            className={`${ACCION} enabled:hover:bg-red-50 enabled:hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40 dark:enabled:hover:bg-red-500/10 dark:enabled:hover:text-red-300`}
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                    <Paginacion pagina={roles} nombre="roles" cargando={cargando} onIr={(page) => cargar({ page })} />
                </div>
            </div>
        </AppLayout>
    );
}
