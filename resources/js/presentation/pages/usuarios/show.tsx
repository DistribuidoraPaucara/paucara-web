import type { Permission, UsersShowPageProps } from '@/domain/entities/usuarios';
import AppLayout from '@/layouts/app-layout';
import Can from '@/presentation/components/auth/Can';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { coincidePermiso, moduloDe, nombreModulo, normalizar } from '@/presentation/components/usuarios/permisos.utils';
import RolBadge from '@/presentation/components/usuarios/RolBadge';
import UsuarioAvatar from '@/presentation/components/usuarios/UsuarioAvatar';
import { type BreadcrumbItem } from '@/types';
import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, History, ListChecks, Pencil, Search, User } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Gestión de Usuarios', href: '/usuarios' },
    { title: 'Ver Usuario', href: '' },
];

interface PermisoEfectivo {
    permiso: Permission;
    roles: string[];
    directo: boolean;
}

const fecha = (valor: string) =>
    new Date(valor).toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
    return (
        <div className="min-w-0 py-2">
            <dt className="text-xs text-slate-500 dark:text-slate-400">{etiqueta}</dt>
            <dd className="mt-0.5 text-sm font-medium break-words text-slate-900 dark:text-slate-100">{children}</dd>
        </div>
    );
}

export default function Show({ user }: UsersShowPageProps) {
    const [busqueda, setBusqueda] = useState('');
    // 'todos', 'directos' o 'rol:<nombre>'
    const [origen, setOrigen] = useState('todos');

    // Un permiso puede venir de varios roles y además ser directo: se muestra una sola vez
    const permisos = useMemo(() => {
        const mapa = new Map<Permission['id'], PermisoEfectivo>();
        const obtener = (p: Permission) => {
            const previo = mapa.get(p.id) ?? { permiso: p, roles: [], directo: false };
            mapa.set(p.id, previo);
            return previo;
        };
        user.roles.forEach((rol) => rol.permissions.forEach((p) => obtener(p).roles.push(rol.name)));
        user.permissions.forEach((p) => (obtener(p).directo = true));
        return [...mapa.values()];
    }, [user]);

    const termino = normalizar(busqueda.trim());
    const delOrigen = (p: PermisoEfectivo) =>
        origen === 'todos' || (origen === 'directos' ? p.directo : p.roles.some((nombre) => `rol:${nombre}` === origen));

    const porModulo = new Map<string, PermisoEfectivo[]>();
    permisos
        .filter((p) => delOrigen(p) && coincidePermiso(p.permiso, termino))
        .forEach((p) => {
            const modulo = moduloDe(p.permiso.name);
            porModulo.set(modulo, [...(porModulo.get(modulo) ?? []), p]);
        });
    const modulos = [...porModulo].sort(([a], [b]) => a.localeCompare(b));

    const origenes = [
        { valor: 'todos', texto: 'Todos', total: permisos.length },
        ...user.roles.map((r) => ({ valor: `rol:${r.name}`, texto: r.name, total: r.permissions.length })),
        { valor: 'directos', texto: 'Directos', total: user.permissions.length },
    ];

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`Usuario: ${user.name}`} />

            <div className="space-y-3 p-3 sm:p-4">
                <header className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <Link
                            href="/usuarios"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                            title="Volver a usuarios"
                            aria-label="Volver a usuarios"
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Link>
                        <UsuarioAvatar nombre={user.name} avatar={user.avatar} className="h-10 w-10" />
                        <div className="min-w-0">
                            <h1 className="truncate text-lg leading-tight font-semibold text-slate-900 dark:text-white">{user.name}</h1>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                @{user.usernick} <span className="ml-1 font-mono">#{user.id}</span>
                            </p>
                        </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                        <Can permission="usuarios.show">
                            <Button asChild variant="outline" className="h-9">
                                <Link href={`/usuarios/historial?usuario=${user.id}`}>
                                    <History className="h-4 w-4 sm:mr-1.5" />
                                    <span className="sr-only sm:not-sr-only">Historial</span>
                                </Link>
                            </Button>
                        </Can>
                        <Can permission="usuarios.edit">
                            <Button asChild className="h-9 shrink-0 bg-blue-600 text-white hover:bg-blue-700">
                                <Link href={`/usuarios/${user.id}/edit`}>
                                    <Pencil className="mr-1.5 h-4 w-4" />
                                    Editar
                                </Link>
                            </Button>
                        </Can>
                    </div>
                </header>

                <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-12">
                    <section className="rounded-xl border border-t-2 border-slate-200 border-t-blue-500 bg-white p-3.5 lg:col-span-4 xl:col-span-3 dark:border-slate-800 dark:border-t-blue-500 dark:bg-slate-900">
                        <h2 className="mb-1.5 flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">
                                <User className="h-4 w-4" />
                            </span>
                            Datos de la cuenta
                        </h2>
                        <dl className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-4 lg:grid-cols-1">
                            <Dato etiqueta="Correo electrónico">{user.email || 'Sin correo'}</Dato>
                            <Dato etiqueta="Roles">
                                <span className="flex flex-wrap gap-1">
                                    {user.roles.length > 0 ? user.roles.map((r) => <RolBadge key={r.id} nombre={r.name} />) : 'Sin roles'}
                                </span>
                            </Dato>
                            {user.activo !== undefined && (
                                <Dato etiqueta="Estado">
                                    <span className={user.activo ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}>
                                        {user.activo ? 'Activo' : 'Inactivo'}
                                    </span>
                                </Dato>
                            )}
                            <Dato etiqueta="Registro">{fecha(user.created_at)}</Dato>
                            <Dato etiqueta="Última actualización">{fecha(user.updated_at)}</Dato>
                        </dl>
                    </section>

                    <section className="min-w-0 rounded-xl border border-t-2 border-slate-200 border-t-emerald-500 bg-white p-3.5 lg:col-span-8 xl:col-span-9 dark:border-slate-800 dark:border-t-emerald-500 dark:bg-slate-900">
                        <h2 className="mb-3 flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300">
                                <ListChecks className="h-4 w-4" />
                            </span>
                            Permisos
                        </h2>

                        {permisos.length === 0 ? (
                            <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                No tiene permisos, ni por sus roles ni directos.
                            </p>
                        ) : (
                            <>
                                <div className="mb-3 flex flex-col gap-2 xl:flex-row xl:items-center">
                                    <div className="relative min-w-0 flex-1">
                                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                        <Input
                                            type="search"
                                            value={busqueda}
                                            onChange={(e) => setBusqueda(e.target.value)}
                                            placeholder="Buscar módulo, permiso o descripción"
                                            aria-label="Buscar permisos"
                                            className="h-9 pl-8"
                                        />
                                    </div>
                                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Origen del permiso">
                                        {origenes.map((o) => (
                                            <button
                                                key={o.valor}
                                                type="button"
                                                onClick={() => setOrigen(o.valor)}
                                                aria-pressed={origen === o.valor}
                                                className={`h-8 rounded-lg px-2.5 text-xs font-medium capitalize transition ${
                                                    origen === o.valor
                                                        ? 'bg-emerald-700 text-white'
                                                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                                                }`}
                                            >
                                                {o.texto} <span className="tabular-nums">{o.total}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {modulos.length === 0 && (
                                    <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                        No hay permisos con estos filtros.
                                    </p>
                                )}

                                <div className="gap-3 sm:columns-2 xl:columns-3">
                                    {modulos.map(([modulo, lista]) => (
                                        <div
                                            key={modulo}
                                            className="mb-3 break-inside-avoid rounded-lg border border-slate-200 p-2.5 dark:border-slate-800"
                                        >
                                            <h3 className="mb-1 flex items-center justify-between gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                                                {nombreModulo(modulo)}
                                                <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[11px] text-emerald-700 tabular-nums dark:bg-emerald-500/10 dark:text-emerald-300">
                                                    {lista.length}
                                                </span>
                                            </h3>
                                            <ul className="space-y-0.5">
                                                {lista.map(({ permiso, directo, roles }) => (
                                                    <li
                                                        key={permiso.id}
                                                        title={roles.length ? `${permiso.name} · por rol: ${roles.join(', ')}` : permiso.name}
                                                        className="flex items-baseline justify-between gap-2 text-xs leading-5 text-slate-600 dark:text-slate-300"
                                                    >
                                                        <span className="min-w-0 break-words">{permiso.description || permiso.name}</span>
                                                        {directo && (
                                                            <span className="shrink-0 rounded-full bg-blue-50 px-1.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                                                                directo
                                                            </span>
                                                        )}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}
                    </section>
                </div>
            </div>
        </AppLayout>
    );
}
