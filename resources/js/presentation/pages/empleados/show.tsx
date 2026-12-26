import type { Empleado } from '@/domain/entities/empleados';
import AppLayout from '@/layouts/app-layout';
import Can from '@/presentation/components/auth/Can';
import { antiguedad, fechaLocal, formatoFecha, fotoDe } from '@/presentation/components/empleados/empleado.utils';
import { AccesoSistema, EstadoBadge } from '@/presentation/components/empleados/EstadoEmpleado';
import { Button } from '@/presentation/components/ui/button';
import RolBadge from '@/presentation/components/usuarios/RolBadge';
import UsuarioAvatar from '@/presentation/components/usuarios/UsuarioAvatar';
import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Briefcase, History, Lock, Pencil, User, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

const COLORES = {
    blue: { borde: 'border-t-blue-500 dark:border-t-blue-500', icono: 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300' },
    emerald: {
        borde: 'border-t-emerald-500 dark:border-t-emerald-500',
        icono: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300',
    },
    violet: {
        borde: 'border-t-violet-500 dark:border-t-violet-500',
        icono: 'bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300',
    },
};

function Tarjeta({ titulo, icono: Icono, color, children }: { titulo: string; icono: LucideIcon; color: keyof typeof COLORES; children: ReactNode }) {
    return (
        <section
            className={`rounded-xl border border-t-2 border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 ${COLORES[color].borde}`}
        >
            <h2 className="mb-1.5 flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${COLORES[color].icono}`}>
                    <Icono className="h-4 w-4" />
                </span>
                {titulo}
            </h2>
            <dl className="grid grid-cols-2 gap-x-4">{children}</dl>
        </section>
    );
}

function Dato({ etiqueta, ancho = false, children }: { etiqueta: string; ancho?: boolean; children: ReactNode }) {
    return (
        <div className={`min-w-0 py-2 ${ancho ? 'col-span-2' : ''}`}>
            <dt className="text-xs text-slate-500 dark:text-slate-400">{etiqueta}</dt>
            <dd className="mt-0.5 text-sm font-medium break-words text-slate-900 dark:text-slate-100">{children}</dd>
        </div>
    );
}

const siNo = (valor?: boolean) => (
    <span className={valor ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400'}>
        {valor ? 'Permitido' : 'No permitido'}
    </span>
);

export default function EmpleadoShow({ empleado }: { empleado: Empleado }) {
    const usuario = empleado.user?.id ? empleado.user : null;
    const roles = empleado.roles ?? [];
    const vence = empleado.fecha_vencimiento_licencia;
    const licenciaVencida = !!vence && fechaLocal(vence) < new Date(new Date().setHours(0, 0, 0, 0));

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Empleados', href: '/empleados' },
                { title: empleado.nombre, href: '' },
            ]}
        >
            <Head title={`Empleado: ${empleado.nombre}`} />

            <div className="space-y-3 p-3 sm:p-4">
                <header className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <Link
                            href="/empleados"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                            title="Volver a empleados"
                            aria-label="Volver a empleados"
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Link>
                        <UsuarioAvatar nombre={empleado.nombre} avatar={fotoDe(empleado)} className="h-10 w-10" />
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h1 className="truncate text-lg leading-tight font-semibold text-slate-900 dark:text-white">{empleado.nombre}</h1>
                                <EstadoBadge estado={empleado.estado} />
                            </div>
                            <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">{empleado.codigo_empleado}</p>
                        </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                        {usuario && (
                            <Can permission="usuarios.show">
                                <Button asChild variant="outline" className="h-9">
                                    <Link href={`/usuarios/historial?usuario=${usuario.id}`} title="Cambios de roles y permisos">
                                        <History className="h-4 w-4 sm:mr-1.5" />
                                        <span className="sr-only sm:not-sr-only">Historial</span>
                                    </Link>
                                </Button>
                            </Can>
                        )}
                        <Can permission="empleados.edit">
                            <Button asChild className="h-9 bg-blue-600 text-white hover:bg-blue-700">
                                <Link href={`/empleados/${empleado.id}/edit`}>
                                    <Pencil className="mr-1.5 h-4 w-4" />
                                    Editar
                                </Link>
                            </Button>
                        </Can>
                    </div>
                </header>

                <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
                    <Tarjeta titulo="Datos personales" icono={User} color="blue">
                        <Dato etiqueta="Cédula de identidad">{empleado.ci || '—'}</Dato>
                        <Dato etiqueta="Teléfono">
                            {empleado.telefono ? (
                                <a href={`tel:${empleado.telefono}`} className="text-blue-700 hover:underline dark:text-blue-300">
                                    {empleado.telefono}
                                </a>
                            ) : (
                                '—'
                            )}
                        </Dato>
                        <Dato etiqueta="Correo electrónico" ancho>
                            {empleado.email || '—'}
                        </Dato>
                        <Dato etiqueta="Dirección" ancho>
                            {empleado.direccion || '—'}
                        </Dato>
                    </Tarjeta>

                    <Tarjeta titulo="Datos laborales" icono={Briefcase} color="emerald">
                        <Dato etiqueta="Fecha de ingreso">{formatoFecha(empleado.fecha_ingreso)}</Dato>
                        <Dato etiqueta="Antigüedad">{antiguedad(empleado.fecha_ingreso, empleado.fecha_salida)}</Dato>
                        {empleado.fecha_salida && <Dato etiqueta="Fecha de salida">{formatoFecha(empleado.fecha_salida)}</Dato>}
                        {empleado.licencia && <Dato etiqueta="Licencia de conducir">{empleado.licencia}</Dato>}
                        {vence && (
                            <Dato etiqueta="Vencimiento de licencia">
                                <span className={licenciaVencida ? 'text-red-700 dark:text-red-300' : ''}>
                                    {formatoFecha(vence)}
                                    {licenciaVencida && ' (vencida)'}
                                </span>
                            </Dato>
                        )}
                        {empleado.observaciones && (
                            <Dato etiqueta="Observaciones" ancho>
                                {empleado.observaciones}
                            </Dato>
                        )}
                    </Tarjeta>

                    <Tarjeta titulo="Acceso al sistema" icono={Lock} color="violet">
                        <Dato etiqueta="Situación">
                            <AccesoSistema empleado={empleado} />
                        </Dato>
                        <Dato etiqueta="Usuario">
                            {usuario ? (
                                <Can permission="usuarios.show" fallback={<>@{usuario.usernick}</>}>
                                    <Link href={`/usuarios/${usuario.id}`} className="text-violet-700 hover:underline dark:text-violet-300">
                                        @{usuario.usernick}
                                    </Link>
                                </Can>
                            ) : (
                                'Sin usuario'
                            )}
                        </Dato>
                        {usuario && (
                            <>
                                <Dato etiqueta="Desde la web">{siNo(usuario.can_access_web)}</Dato>
                                <Dato etiqueta="Desde la app móvil">{siNo(usuario.can_access_mobile)}</Dato>
                                <Dato etiqueta="Roles" ancho>
                                    <span className="flex flex-wrap gap-1">
                                        {roles.length ? roles.map((r) => <RolBadge key={r} nombre={r} />) : 'Sin roles'}
                                    </span>
                                </Dato>
                            </>
                        )}
                    </Tarjeta>
                </div>
            </div>
        </AppLayout>
    );
}
