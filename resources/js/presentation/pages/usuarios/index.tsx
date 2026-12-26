import { useAuth } from '@/application/hooks/use-auth';
import type { UsersIndexPageProps, Usuario } from '@/domain/entities/usuarios';
import { NotificationService } from '@/infrastructure/services/notification.service';
import AppLayout from '@/layouts/app-layout';
import Can from '@/presentation/components/auth/Can';
import GenericPagination from '@/presentation/components/generic/generic-pagination';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import RolBadge from '@/presentation/components/usuarios/RolBadge';
import UsuarioAvatar from '@/presentation/components/usuarios/UsuarioAvatar';
import { type BreadcrumbItem } from '@/types';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { Eye, History, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Gestión de Usuarios', href: '/usuarios' }];

const TH = 'px-3 py-2 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400';
const ACCION = 'flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition dark:text-slate-400';

export default function Index() {
    const { users, roles, filters } = usePage<UsersIndexPageProps>().props;
    const { user: usuarioActual } = useAuth();
    const [busqueda, setBusqueda] = useState(filters.search || '');
    const [rol, setRol] = useState(filters.role || '');
    const [cargando, setCargando] = useState(false);

    const buscar = (nuevoRol = rol) => {
        const texto = busqueda.trim();
        router.get(
            '/usuarios',
            { ...(texto && { search: texto }), ...(nuevoRol && { role: nuevoRol }) },
            { preserveState: true, preserveScroll: true, onStart: () => setCargando(true), onFinish: () => setCargando(false) },
        );
    };

    const limpiar = () => {
        setBusqueda('');
        setRol('');
        router.get('/usuarios');
    };

    const eliminar = async (user: Usuario) => {
        const confirmado = await NotificationService.confirm(`¿Estás seguro de que quieres eliminar al usuario ${user.name}?`, {
            title: 'Eliminar usuario',
            confirmText: 'Sí, eliminar',
        });
        if (!confirmado) return;

        router.delete(`/usuarios/${user.id}`, {
            onSuccess: () => NotificationService.success('Usuario eliminado exitosamente.'),
            onError: () => NotificationService.error('Ocurrió un error al eliminar el usuario.'),
        });
    };

    const hayFiltros = !!(busqueda || rol || filters.search || filters.role);

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Gestión de Usuarios" />

            <div className="space-y-3 p-3 sm:p-4">
                <header className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm">
                            <Users className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h1 className="truncate text-lg font-semibold text-slate-900 dark:text-white">Usuarios</h1>
                                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums dark:bg-blue-500/10 dark:text-blue-300">
                                    {users.total.toLocaleString('es-BO')}
                                </span>
                            </div>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">Cuentas, roles y acceso al sistema</p>
                        </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                        <Can permission="usuarios.show">
                            <Button asChild variant="outline" className="h-9">
                                <Link href="/usuarios/historial">
                                    <History className="h-4 w-4 sm:mr-1.5" />
                                    <span className="sr-only sm:not-sr-only">Historial</span>
                                </Link>
                            </Button>
                        </Can>
                        <Can permission="usuarios.create">
                            <Button asChild className="h-9 shrink-0 bg-blue-600 text-white hover:bg-blue-700">
                                <Link href="/usuarios/create">
                                    <Plus className="mr-1.5 h-4 w-4" />
                                    Nuevo usuario
                                </Link>
                            </Button>
                        </Can>
                    </div>
                </header>

                {/* Filtros */}
                <form
                    onSubmit={(e: FormEvent) => {
                        e.preventDefault();
                        buscar();
                    }}
                    className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900"
                >
                    <div className="relative min-w-0 basis-full sm:flex-1 sm:basis-0">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                            id="search"
                            type="search"
                            aria-label="Buscar usuarios"
                            placeholder="Nombre, usuario o correo"
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            className="h-9 pl-9"
                        />
                    </div>
                    <select
                        id="role"
                        aria-label="Filtrar por rol"
                        value={rol}
                        onChange={(e) => {
                            setRol(e.target.value);
                            buscar(e.target.value);
                        }}
                        className="h-9 min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 sm:w-48 sm:flex-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                        <option value="">Todos los roles</option>
                        {roles.map((r) => (
                            <option key={r.id} value={r.name}>
                                {r.name}
                            </option>
                        ))}
                    </select>
                    <Button type="submit" variant="outline" className="h-9" disabled={cargando}>
                        Buscar
                    </Button>
                    {hayFiltros && (
                        <Button type="button" variant="ghost" className="h-9" onClick={limpiar}>
                            Limpiar
                        </Button>
                    )}
                </form>

                {/* Listado */}
                <div
                    aria-busy={cargando}
                    className={`overflow-hidden rounded-xl border border-slate-200 bg-white transition-opacity dark:border-slate-800 dark:bg-slate-900 ${
                        cargando ? 'pointer-events-none opacity-60' : ''
                    }`}
                >
                    {users.data.length === 0 ? (
                        <div className="py-12 text-center">
                            <Users className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                            <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">No se encontraron usuarios</p>
                            {hayFiltros && <p className="text-xs text-slate-500 dark:text-slate-400">Prueba con otro nombre o quita los filtros.</p>}
                        </div>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40">
                                <tr>
                                    <th className={`${TH} hidden w-16 lg:table-cell`}>ID</th>
                                    <th className={TH}>Usuario</th>
                                    <th className={`${TH} hidden md:table-cell`}>Correo</th>
                                    <th className={`${TH} hidden sm:table-cell`}>Roles</th>
                                    <th className={`${TH} hidden lg:table-cell`}>Registro</th>
                                    <th className={TH}>
                                        <span className="sr-only">Acciones</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {users.data.map((user) => {
                                    const esPropio = user.id === usuarioActual?.id;
                                    const listaRoles = (
                                        <div className="flex flex-wrap gap-1">
                                            {user.roles.map((r) => (
                                                <RolBadge key={r.id} nombre={r.name} />
                                            ))}
                                            {user.roles.length === 0 && <span className="text-xs text-slate-500 dark:text-slate-400">Sin roles</span>}
                                        </div>
                                    );

                                    return (
                                        <tr key={user.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                            <td className="hidden px-3 py-2 font-mono text-xs text-slate-500 lg:table-cell dark:text-slate-400">
                                                #{user.id}
                                            </td>
                                            <td className="px-3 py-2">
                                                <div className="flex items-center gap-2.5">
                                                    <UsuarioAvatar nombre={user.name} avatar={user.avatar} />
                                                    <div className="min-w-0">
                                                        <p className="flex flex-wrap items-center gap-x-1.5 leading-tight font-medium text-slate-900 dark:text-white">
                                                            <span className="break-words">{user.name}</span>
                                                            {esPropio && (
                                                                <span className="rounded-full bg-blue-50 px-1.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                                                                    Tú
                                                                </span>
                                                            )}
                                                            {user.activo === false && (
                                                                <span className="rounded-full bg-red-50 px-1.5 text-[10px] font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">
                                                                    Inactivo
                                                                </span>
                                                            )}
                                                        </p>
                                                        <p className="text-xs break-all text-slate-500 dark:text-slate-400">@{user.usernick}</p>
                                                        <div className="mt-1 sm:hidden">{listaRoles}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="hidden px-3 py-2 break-all text-slate-600 md:table-cell dark:text-slate-300">
                                                {user.email || <span className="text-xs text-slate-500 dark:text-slate-400">Sin correo</span>}
                                            </td>
                                            <td className="hidden px-3 py-2 sm:table-cell">{listaRoles}</td>
                                            <td className="hidden px-3 py-2 text-xs whitespace-nowrap text-slate-500 tabular-nums lg:table-cell dark:text-slate-400">
                                                {new Date(user.created_at).toLocaleDateString('es-ES')}
                                            </td>
                                            <td className="px-2 py-2">
                                                <div className="flex justify-end">
                                                    <Can permission="usuarios.show">
                                                        <Link
                                                            href={`/usuarios/${user.id}`}
                                                            title="Ver"
                                                            aria-label={`Ver a ${user.name}`}
                                                            className={`${ACCION} hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-blue-500/10 dark:hover:text-blue-300`}
                                                        >
                                                            <Eye className="h-4 w-4" />
                                                        </Link>
                                                    </Can>
                                                    <Can permission="usuarios.edit">
                                                        <Link
                                                            href={`/usuarios/${user.id}/edit`}
                                                            title="Editar"
                                                            aria-label={`Editar a ${user.name}`}
                                                            className={`${ACCION} hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-500/10 dark:hover:text-amber-300`}
                                                        >
                                                            <Pencil className="h-4 w-4" />
                                                        </Link>
                                                    </Can>
                                                    {/* El servidor no permite eliminar la propia cuenta */}
                                                    <Can permission="usuarios.delete">
                                                        <button
                                                            type="button"
                                                            onClick={() => eliminar(user)}
                                                            disabled={esPropio}
                                                            title={esPropio ? 'No puedes eliminar tu propia cuenta' : 'Eliminar'}
                                                            aria-label={`Eliminar a ${user.name}`}
                                                            className={`${ACCION} enabled:hover:bg-red-50 enabled:hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40 dark:enabled:hover:bg-red-500/10 dark:enabled:hover:text-red-300`}
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </button>
                                                    </Can>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}

                    {users.total > 0 && (
                        <footer className="flex flex-col gap-2 border-t border-slate-200 px-3 py-2 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                            <p className="shrink-0 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                <b className="font-semibold text-slate-700 dark:text-slate-200">
                                    {users.from}–{users.to}
                                </b>{' '}
                                de <b className="font-semibold text-slate-700 dark:text-slate-200">{users.total.toLocaleString('es-BO')}</b> usuarios
                            </p>
                            {users.last_page > 1 && users.links && (
                                <div className="min-w-0 overflow-x-auto [&>div]:w-max">
                                    <GenericPagination links={users.links} isLoading={cargando} />
                                </div>
                            )}
                        </footer>
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
