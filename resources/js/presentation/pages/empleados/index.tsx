import { useAuth } from '@/application/hooks/use-auth';
import type { Empleado } from '@/domain/entities/empleados';
import { NotificationService } from '@/infrastructure/services/notification.service';
import AppLayout from '@/layouts/app-layout';
import Can from '@/presentation/components/auth/Can';
import { ESTADOS, formatoFecha, fotoDe } from '@/presentation/components/empleados/empleado.utils';
import { AccesoSistema, EstadoBadge } from '@/presentation/components/empleados/EstadoEmpleado';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import RolBadge from '@/presentation/components/usuarios/RolBadge';
import UsuarioAvatar from '@/presentation/components/usuarios/UsuarioAvatar';
import Paginacion, { type Paginado } from '@/presentation/pages/admin/permisos/components/Paginacion';
import { Head, Link, router } from '@inertiajs/react';
import { ArrowDown, ArrowUp, Eye, IdCard, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface Filtros {
    q?: string;
    search?: string;
    estado?: string;
    puede_acceder_sistema?: string;
    acceso_sistema?: string;
    order_by?: string;
    order_dir?: string;
}

const TH = 'px-3 py-2 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400';
const ACCION = 'flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition dark:text-slate-400';
const SELECT =
    'h-9 min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 sm:w-44 sm:flex-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

export default function EmpleadosIndex({ empleados, filters }: { empleados: Paginado<Empleado>; filters: Filtros }) {
    const { user: usuarioActual } = useAuth();
    const [busqueda, setBusqueda] = useState(filters.q ?? filters.search ?? '');
    const [cargando, setCargando] = useState(false);

    const estado = filters.estado ?? '';
    const acceso = filters.puede_acceder_sistema ?? filters.acceso_sistema ?? '';
    const orden = filters.order_by ?? 'nombre';
    const direccion = filters.order_dir ?? 'asc';

    const ir = (cambios: Record<string, string | number> = {}) => {
        const params = {
            q: busqueda.trim(),
            estado,
            puede_acceder_sistema: acceso,
            order_by: filters.order_by,
            order_dir: filters.order_dir,
            ...cambios,
        };
        router.get('/empleados', Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null)), {
            preserveState: true,
            preserveScroll: true,
            onStart: () => setCargando(true),
            onFinish: () => setCargando(false),
        });
    };

    const limpiar = () => {
        setBusqueda('');
        ir({ q: '', estado: '', puede_acceder_sistema: '' });
    };

    const eliminar = async (empleado: Empleado) => {
        const confirmado = await NotificationService.confirm(
            empleado.user?.id
                ? `Se eliminará a ${empleado.nombre} y también su usuario @${empleado.usernick}. No se puede deshacer.`
                : `Se eliminará a ${empleado.nombre}. No se puede deshacer.`,
            { title: 'Eliminar empleado', confirmText: 'Sí, eliminar' },
        );
        if (!confirmado) return;

        router.delete(`/empleados/${empleado.id}`, {
            preserveScroll: true,
            onSuccess: () => NotificationService.success('Empleado eliminado.'),
            onError: () => NotificationService.error('No se pudo eliminar el empleado.'),
        });
    };

    const hayFiltros = !!(busqueda || filters.q || filters.search || estado || acceso);

    const columna = (campo: string, texto: string, clase = '') => {
        const activa = orden === campo;
        const Flecha = direccion === 'desc' ? ArrowDown : ArrowUp;
        return (
            <th className={`${TH} ${clase}`} aria-sort={activa ? (direccion === 'desc' ? 'descending' : 'ascending') : undefined}>
                <button
                    type="button"
                    onClick={() => ir({ order_by: campo, order_dir: activa && direccion === 'asc' ? 'desc' : 'asc' })}
                    className="inline-flex items-center gap-1 uppercase hover:text-slate-900 dark:hover:text-white"
                >
                    {texto}
                    {activa && <Flecha className="h-3 w-3 text-blue-600 dark:text-blue-400" />}
                </button>
            </th>
        );
    };

    return (
        <AppLayout breadcrumbs={[{ title: 'Empleados', href: '/empleados' }]}>
            <Head title="Empleados" />

            <div className="space-y-3 p-3 sm:p-4">
                <header className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm">
                            <IdCard className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                            <h1 className="truncate text-lg font-semibold text-slate-900 dark:text-white">Empleados</h1>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">Personal, roles y acceso al sistema</p>
                        </div>
                    </div>
                    <Can permission="empleados.create">
                        <Button asChild className="h-9 shrink-0 bg-blue-600 text-white hover:bg-blue-700">
                            <Link href="/empleados/create">
                                <Plus className="mr-1.5 h-4 w-4" />
                                Nuevo empleado
                            </Link>
                        </Button>
                    </Can>
                </header>

                <form
                    onSubmit={(e: FormEvent) => {
                        e.preventDefault();
                        ir();
                    }}
                    className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900"
                >
                    <div className="relative min-w-0 basis-full sm:flex-1 sm:basis-0">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                            type="search"
                            aria-label="Buscar empleados"
                            placeholder="Nombre, usuario, código, CI o teléfono"
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            className="h-9 pl-9"
                        />
                    </div>
                    <select aria-label="Filtrar por estado" value={estado} onChange={(e) => ir({ estado: e.target.value })} className={SELECT}>
                        <option value="">Todos los estados</option>
                        {Object.entries(ESTADOS).map(([valor, { texto }]) => (
                            <option key={valor} value={valor}>
                                {texto}
                            </option>
                        ))}
                    </select>
                    <select
                        aria-label="Filtrar por acceso al sistema"
                        value={acceso}
                        onChange={(e) => ir({ puede_acceder_sistema: e.target.value })}
                        className={SELECT}
                    >
                        <option value="">Con y sin acceso</option>
                        <option value="1">Con acceso</option>
                        <option value="0">Sin acceso</option>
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

                <div
                    aria-busy={cargando}
                    className={`overflow-hidden rounded-xl border border-slate-200 bg-white transition-opacity dark:border-slate-800 dark:bg-slate-900 ${
                        cargando ? 'pointer-events-none opacity-60' : ''
                    }`}
                >
                    {empleados.data.length === 0 ? (
                        <div className="py-12 text-center">
                            <IdCard className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                            <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">No se encontraron empleados</p>
                            {hayFiltros && <p className="text-xs text-slate-500 dark:text-slate-400">Prueba con otro texto o quita los filtros.</p>}
                        </div>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40">
                                <tr>
                                    {columna('nombre', 'Empleado')}
                                    {columna('codigo_empleado', 'Código', 'hidden md:table-cell')}
                                    {columna('ci', 'CI', 'hidden lg:table-cell')}
                                    <th className={`${TH} hidden lg:table-cell`}>Teléfono</th>
                                    <th className={`${TH} hidden sm:table-cell`}>Roles</th>
                                    {columna('fecha_ingreso', 'Ingreso', 'hidden xl:table-cell')}
                                    <th className={`${TH} hidden sm:table-cell`}>Estado</th>
                                    <th className={TH}>
                                        <span className="sr-only">Acciones</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {empleados.data.map((empleado) => {
                                    const esPropio = !!empleado.user?.id && empleado.user.id === usuarioActual?.id;
                                    const roles = empleado.roles ?? [];
                                    const listaRoles = (
                                        <div className="flex flex-wrap gap-1">
                                            {roles.map((r) => (
                                                <RolBadge key={r} nombre={r} />
                                            ))}
                                            {roles.length === 0 && <span className="text-xs text-slate-500 dark:text-slate-400">Sin roles</span>}
                                        </div>
                                    );
                                    const situacion = (
                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                            <EstadoBadge estado={empleado.estado} />
                                            <AccesoSistema empleado={empleado} />
                                        </div>
                                    );

                                    return (
                                        <tr key={empleado.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                            <td className="px-3 py-1.5">
                                                <div className="flex items-center gap-2.5">
                                                    <UsuarioAvatar nombre={empleado.nombre} avatar={fotoDe(empleado)} />
                                                    <div className="min-w-0">
                                                        <p className="leading-tight font-medium break-words text-slate-900 dark:text-white">
                                                            {empleado.nombre}
                                                        </p>
                                                        <p className="text-xs break-all text-slate-500 dark:text-slate-400">
                                                            {empleado.usernick ? `@${empleado.usernick}` : 'Sin usuario'}
                                                        </p>
                                                        <div className="mt-1 space-y-1 sm:hidden">
                                                            {listaRoles}
                                                            {situacion}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="hidden px-3 py-1.5 font-mono text-xs text-slate-600 md:table-cell dark:text-slate-300">
                                                {empleado.codigo_empleado}
                                            </td>
                                            <td className="hidden px-3 py-1.5 text-slate-600 tabular-nums lg:table-cell dark:text-slate-300">
                                                {empleado.ci || '—'}
                                            </td>
                                            <td className="hidden px-3 py-1.5 text-slate-600 tabular-nums lg:table-cell dark:text-slate-300">
                                                {empleado.telefono || '—'}
                                            </td>
                                            <td className="hidden px-3 py-1.5 sm:table-cell">{listaRoles}</td>
                                            <td className="hidden px-3 py-1.5 text-xs whitespace-nowrap text-slate-500 tabular-nums xl:table-cell dark:text-slate-400">
                                                {formatoFecha(empleado.fecha_ingreso)}
                                            </td>
                                            <td className="hidden px-3 py-1.5 sm:table-cell">{situacion}</td>
                                            <td className="px-2 py-1.5">
                                                <div className="flex justify-end">
                                                    <Link
                                                        href={`/empleados/${empleado.id}`}
                                                        title="Ver"
                                                        aria-label={`Ver a ${empleado.nombre}`}
                                                        className={`${ACCION} hover:bg-sky-50 hover:text-sky-700 dark:hover:bg-sky-500/10 dark:hover:text-sky-300`}
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </Link>
                                                    <Can permission="empleados.edit">
                                                        <Link
                                                            href={`/empleados/${empleado.id}/edit`}
                                                            title="Editar"
                                                            aria-label={`Editar a ${empleado.nombre}`}
                                                            className={`${ACCION} hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-500/10 dark:hover:text-amber-300`}
                                                        >
                                                            <Pencil className="h-4 w-4" />
                                                        </Link>
                                                    </Can>
                                                    {/* Eliminar al empleado también elimina su usuario */}
                                                    <Can permission="empleados.destroy">
                                                        <button
                                                            type="button"
                                                            onClick={() => eliminar(empleado)}
                                                            disabled={esPropio}
                                                            title={esPropio ? 'No puedes eliminar tu propia cuenta' : 'Eliminar'}
                                                            aria-label={`Eliminar a ${empleado.nombre}`}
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
                    <Paginacion pagina={empleados} nombre="empleados" cargando={cargando} onIr={(page) => ir({ page })} />
                </div>
            </div>
        </AppLayout>
    );
}
