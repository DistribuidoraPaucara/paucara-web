import { useAuth } from '@/application/hooks/use-auth';
import type { Permission, Role } from '@/domain/entities/admin-permisos';
import { rolesService } from '@/infrastructure/services/roles.service';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { coincidePermiso, moduloDe, nombreModulo, normalizar } from '@/presentation/components/usuarios/permisos.utils';
import RolBadge from '@/presentation/components/usuarios/RolBadge';
import UsuarioAvatar from '@/presentation/components/usuarios/UsuarioAvatar';
import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, History, KeyRound, Pencil, Search, ShieldCheck, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { tonoDe } from '../components/tonos';

const TARJETA = 'min-w-0 rounded-xl border border-t-2 border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900';
const VACIO = 'py-8 text-center text-sm text-slate-500 dark:text-slate-400';

function Buscador({ valor, onChange, etiqueta }: { valor: string; onChange: (valor: string) => void; etiqueta: string }) {
    return (
        <div className="relative mb-2.5">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
                type="search"
                aria-label={etiqueta}
                placeholder={etiqueta}
                value={valor}
                onChange={(e) => onChange(e.target.value)}
                className="h-9 pl-8"
            />
        </div>
    );
}

export default function RolesShowPage({ role }: { role: Role }) {
    const { can } = useAuth();
    const [buscarPermiso, setBuscarPermiso] = useState('');
    const [buscarUsuario, setBuscarUsuario] = useState('');

    const permisos = useMemo(() => role.permissions ?? [], [role.permissions]);
    const usuarios = role.users ?? [];

    const grupos = useMemo(() => {
        const termino = normalizar(buscarPermiso.trim());
        const porModulo = new Map<string, Permission[]>();
        permisos
            .filter((p) => coincidePermiso(p, termino))
            .sort((a, b) => a.name.localeCompare(b.name))
            .forEach((p) => {
                const clave = moduloDe(p.name);
                porModulo.set(clave, [...(porModulo.get(clave) ?? []), p]);
            });
        return [...porModulo];
    }, [permisos, buscarPermiso]);

    const terminoUsuario = normalizar(buscarUsuario.trim());
    const usuariosVisibles = usuarios.filter((u) => normalizar(`${u.name} ${u.email ?? ''}`).includes(terminoUsuario));

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Roles', href: rolesService.indexUrl() },
                { title: role.name, href: rolesService.showUrl(role.id) },
            ]}
        >
            <Head title={`Rol: ${role.name}`} />

            <div className="space-y-3 p-3 sm:p-4">
                <header className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <Link
                            href={rolesService.indexUrl()}
                            title="Volver a roles"
                            aria-label="Volver a roles"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Link>
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
                            <ShieldCheck className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                            <h1 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
                                Rol <RolBadge nombre={role.name} />
                            </h1>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                Creado el {new Date(role.created_at).toLocaleDateString('es-BO')} · guard {role.guard_name}
                            </p>
                        </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                        <Button asChild variant="outline" className="h-9">
                            <Link href={rolesService.historialUrl(role.id)}>
                                <History className="h-4 w-4 sm:mr-1.5" />
                                <span className="sr-only sm:not-sr-only">Historial</span>
                            </Link>
                        </Button>
                        {can('roles.edit') && (
                            <Button asChild className="h-9 shrink-0 bg-blue-600 text-white hover:bg-blue-700">
                                <Link href={rolesService.editUrl(role.id)}>
                                    <Pencil className="mr-1.5 h-4 w-4" />
                                    Editar
                                </Link>
                            </Button>
                        )}
                    </div>
                </header>

                <div className="grid items-start gap-3 lg:grid-cols-3">
                    <section className={cn(TARJETA, 'border-t-violet-500 lg:col-span-2 dark:border-t-violet-500')}>
                        <h2 className="mb-3 flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300">
                                <KeyRound className="h-4 w-4" />
                            </span>
                            Permisos
                            <span className="text-violet-700 tabular-nums dark:text-violet-300">{permisos.length}</span>
                        </h2>
                        {permisos.length === 0 ? (
                            <p className={VACIO}>Este rol no tiene permisos.</p>
                        ) : (
                            <>
                                <Buscador valor={buscarPermiso} onChange={setBuscarPermiso} etiqueta="Buscar módulo o permiso" />
                                {grupos.length === 0 && <p className={VACIO}>No hay permisos con ese texto.</p>}
                                <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {grupos.map(([clave, lista]) => (
                                        <div key={clave} className="grid gap-x-3 gap-y-1 py-1.5 sm:grid-cols-[11rem_1fr]">
                                            <dt className="text-[13px] font-medium text-slate-800 dark:text-slate-100">
                                                {nombreModulo(clave)}{' '}
                                                <span className="text-xs font-normal text-slate-500 tabular-nums dark:text-slate-400">
                                                    {lista.length}
                                                </span>
                                            </dt>
                                            <dd className="flex flex-wrap gap-1">
                                                {lista.map((p) => {
                                                    const accion = p.name.slice(clave.length + 1) || p.name;
                                                    return (
                                                        <span
                                                            key={p.id}
                                                            title={p.description || p.name}
                                                            className={cn('rounded px-1.5 py-0.5 font-mono text-[11px] font-medium', tonoDe(accion))}
                                                        >
                                                            {accion}
                                                        </span>
                                                    );
                                                })}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                            </>
                        )}
                    </section>

                    <section className={cn(TARJETA, 'border-t-blue-500 dark:border-t-blue-500')}>
                        <h2 className="mb-3 flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">
                                <Users className="h-4 w-4" />
                            </span>
                            Usuarios
                            <span className="text-blue-700 tabular-nums dark:text-blue-300">{usuarios.length}</span>
                        </h2>
                        {usuarios.length === 0 ? (
                            <p className={VACIO}>Nadie tiene este rol.</p>
                        ) : (
                            <>
                                {usuarios.length > 8 && <Buscador valor={buscarUsuario} onChange={setBuscarUsuario} etiqueta="Buscar usuario" />}
                                {usuariosVisibles.length === 0 && <p className={VACIO}>No hay usuarios con ese texto.</p>}
                                <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                                    {usuariosVisibles.map((u) => (
                                        <li key={u.id} className="flex items-center gap-2.5 py-1.5">
                                            <UsuarioAvatar nombre={u.name} avatar={u.avatar} className="h-7 w-7" />
                                            <div className="min-w-0">
                                                <p className="truncate text-[13px] font-medium text-slate-800 dark:text-slate-100">{u.name}</p>
                                                {u.email && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{u.email}</p>}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </>
                        )}
                    </section>
                </div>
            </div>
        </AppLayout>
    );
}
