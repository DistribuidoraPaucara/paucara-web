import { useAuth } from '@/application/hooks/use-auth';
import { NotificationService } from '@/infrastructure/services/notification.service';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { moduloDe, nombreModulo } from '@/presentation/components/usuarios/permisos.utils';
import type { BreadcrumbItem } from '@/types';
import { Head, Link, router } from '@inertiajs/react';
import { KeyRound, Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import Paginacion, { type Paginado } from './components/Paginacion';
import { tonoDe } from './components/tonos';

interface Permission {
    id: number;
    name: string;
    description?: string | null;
    guard_name: string;
}

interface Props {
    permissions: Paginado<Permission>;
    modulos: string[];
    filters: { search: string; modulo: string };
}

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Permisos', href: '/permisos' }];

const TH = 'px-3 py-2 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400';
const ACCION = 'flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition dark:text-slate-400';
export default function PermisosIndexPage({ permissions, modulos, filters }: Props) {
    const { can } = useAuth();
    const puedeEditar = can('permissions.edit');
    const puedeEliminar = can('permissions.delete');
    const conAcciones = puedeEditar || puedeEliminar;

    const [busqueda, setBusqueda] = useState(filters.search);
    const [modulo, setModulo] = useState(filters.modulo);
    const [cargando, setCargando] = useState(false);
    const [eliminando, setEliminando] = useState<number | null>(null);

    const { data: permisos, current_page: pagina } = permissions;
    const hayFiltros = !!(busqueda || modulo);

    // Los filtros viajan siempre con la página para no perderse al paginar
    const cargar = (cambios: { search?: string; modulo?: string; page?: number } = {}) => {
        const params = { search: busqueda.trim(), modulo, page: 1, ...cambios };
        router.get(
            '/permisos',
            {
                ...(params.search && { search: params.search }),
                ...(params.modulo && { modulo: params.modulo }),
                ...(params.page > 1 && { page: params.page }),
            },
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

    const limpiar = () => {
        setBusqueda('');
        setModulo('');
        cargar({ search: '', modulo: '' });
    };

    const grupos = useMemo(() => {
        const porModulo = new Map<string, Permission[]>();
        permisos.forEach((p) => {
            const clave = moduloDe(p.name);
            porModulo.set(clave, [...(porModulo.get(clave) ?? []), p]);
        });
        return [...porModulo];
    }, [permisos]);

    const eliminar = async (permiso: Permission) => {
        const confirmado = await NotificationService.confirm(`Se eliminará el permiso "${permiso.name}". Esta acción no se puede deshacer.`, {
            title: 'Eliminar permiso',
            confirmText: 'Sí, eliminar',
        });
        if (!confirmado) return;

        router.delete(`/permisos/${permiso.id}`, {
            preserveScroll: true,
            onStart: () => setEliminando(permiso.id),
            onFinish: () => setEliminando(null),
            onSuccess: (page) => {
                // El servidor no elimina un permiso en uso: vuelve al listado con el permiso todavía en él
                const sigue = (page.props as unknown as Props).permissions.data.some((p) => p.id === permiso.id);
                if (sigue) {
                    NotificationService.error('No se puede eliminar: el permiso está asignado a uno o más roles.');
                    return;
                }
                NotificationService.success(`Permiso ${permiso.name} eliminado.`);
                cargar({ page: permisos.length === 1 ? pagina - 1 : pagina });
            },
            onError: () => NotificationService.error('No se pudo eliminar el permiso.'),
        });
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Permisos" />

            <div className="space-y-3 p-3 sm:p-4">
                <header className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-sm">
                            <KeyRound className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                            <h1 className="truncate text-lg font-semibold text-slate-900 dark:text-white">Permisos</h1>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">Acciones que se pueden asignar a roles y usuarios</p>
                        </div>
                    </div>
                    {can('permissions.create') && (
                        <Button asChild className="h-9 shrink-0 bg-blue-600 text-white hover:bg-blue-700">
                            <Link href="/permisos/create">
                                <Plus className="mr-1.5 h-4 w-4" />
                                Nuevo permiso
                            </Link>
                        </Button>
                    )}
                </header>

                {/* Filtros */}
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
                    <div className="relative min-w-0 basis-full sm:flex-1 sm:basis-0">
                        {cargando ? (
                            <Loader2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 animate-spin text-blue-500" />
                        ) : (
                            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        )}
                        <Input
                            type="search"
                            aria-label="Buscar permisos"
                            placeholder="Nombre o descripción"
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && cargar()}
                            className="h-9 pl-9"
                        />
                    </div>
                    <select
                        aria-label="Filtrar por módulo"
                        value={modulo}
                        onChange={(e) => {
                            setModulo(e.target.value);
                            cargar({ modulo: e.target.value });
                        }}
                        className="h-9 min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 sm:w-56 sm:flex-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                        <option value="">Todos los módulos ({modulos.length})</option>
                        {modulos.map((m) => (
                            <option key={m} value={m}>
                                {nombreModulo(m)}
                            </option>
                        ))}
                    </select>
                    {hayFiltros && (
                        <Button type="button" variant="ghost" className="h-9" onClick={limpiar}>
                            Limpiar
                        </Button>
                    )}
                </div>

                {/* Listado */}
                <div
                    aria-busy={cargando}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                >
                    {permisos.length === 0 ? (
                        <div className="py-12 text-center">
                            <KeyRound className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                            <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                                {hayFiltros ? 'No se encontraron permisos' : 'No hay permisos registrados'}
                            </p>
                            {hayFiltros && <p className="text-xs text-slate-500 dark:text-slate-400">Prueba con otro texto o quita los filtros.</p>}
                        </div>
                    ) : (
                        <table className={cn('w-full text-sm transition-opacity', cargando && 'opacity-60')}>
                            <thead className="border-b border-slate-200 dark:border-slate-800">
                                <tr>
                                    <th className={TH}>Permiso</th>
                                    <th className={`${TH} hidden md:table-cell`}>Descripción</th>
                                    <th className={`${TH} hidden w-24 lg:table-cell`}>Guard</th>
                                    {conAcciones && (
                                        <th className={`${TH} w-20`}>
                                            <span className="sr-only">Acciones</span>
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            {grupos.map(([clave, lista]) => (
                                <tbody key={clave} className="divide-y divide-slate-100 dark:divide-slate-800">
                                    <tr className="bg-violet-50/70 dark:bg-violet-500/10">
                                        <th scope="rowgroup" colSpan={4} className="px-3 py-1.5 text-left">
                                            <span className="flex items-center gap-2">
                                                <span className="h-3.5 w-1 rounded-full bg-violet-500" />
                                                <span className="text-xs font-semibold text-violet-800 dark:text-violet-200">
                                                    {nombreModulo(clave)}
                                                </span>
                                            </span>
                                        </th>
                                    </tr>
                                    {lista.map((p) => {
                                        const accion = p.name.slice(clave.length + 1) || p.name;
                                        return (
                                            <tr
                                                key={p.id}
                                                aria-busy={eliminando === p.id}
                                                className={cn('hover:bg-slate-50 dark:hover:bg-slate-800/40', eliminando === p.id && 'opacity-50')}
                                            >
                                                <td className="px-3 py-1.5">
                                                    <p className="font-mono text-xs break-all">
                                                        <span className="text-slate-500 dark:text-slate-400">{p.name.slice(0, -accion.length)}</span>
                                                        <span className={cn('ml-0.5 rounded px-1.5 py-0.5 font-semibold', tonoDe(accion))}>
                                                            {accion}
                                                        </span>
                                                    </p>
                                                    {p.description && (
                                                        <p className="mt-0.5 text-xs text-slate-500 md:hidden dark:text-slate-400">{p.description}</p>
                                                    )}
                                                </td>
                                                <td className="hidden px-3 py-1.5 text-[13px] text-slate-700 md:table-cell dark:text-slate-200">
                                                    {p.description || (
                                                        <span className="text-xs text-slate-500 dark:text-slate-400">Sin descripción</span>
                                                    )}
                                                </td>
                                                <td className="hidden px-3 py-1.5 font-mono text-xs text-slate-500 lg:table-cell dark:text-slate-400">
                                                    {p.guard_name}
                                                </td>
                                                {conAcciones && (
                                                    <td className="py-1 pr-2">
                                                        <div className="flex justify-end">
                                                            {puedeEditar && (
                                                                <Link
                                                                    href={`/permisos/${p.id}/edit`}
                                                                    title="Editar"
                                                                    aria-label={`Editar ${p.name}`}
                                                                    className={`${ACCION} hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-500/10 dark:hover:text-amber-300`}
                                                                >
                                                                    <Pencil className="h-4 w-4" />
                                                                </Link>
                                                            )}
                                                            {puedeEliminar && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => eliminar(p)}
                                                                    disabled={eliminando !== null}
                                                                    title="Eliminar"
                                                                    aria-label={`Eliminar ${p.name}`}
                                                                    className={`${ACCION} hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-red-500/10 dark:hover:text-red-300`}
                                                                >
                                                                    <Trash2 className="h-4 w-4" />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            ))}
                        </table>
                    )}

                    <Paginacion pagina={permissions} nombre="permisos" cargando={cargando} onIr={(page) => cargar({ page })} />
                </div>
            </div>
        </AppLayout>
    );
}
