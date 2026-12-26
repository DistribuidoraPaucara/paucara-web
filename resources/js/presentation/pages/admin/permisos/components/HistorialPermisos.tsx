// Historial de cambios de permisos: lo comparten Roles y Usuarios
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';
import RolBadge from '@/presentation/components/usuarios/RolBadge';
import { Head, Link, router } from '@inertiajs/react';
import { ArrowLeft, History } from 'lucide-react';
import { useState } from 'react';
import Paginacion, { type Paginado } from './Paginacion';

interface Cambio {
    id: number;
    nombre: string;
    accion: 'crear' | 'editar' | 'eliminar' | 'restaurar';
    nota: string | null;
    autor: string | null;
    fecha: string;
    agregados: string[];
    quitados: string[];
    rolesAgregados: string[];
    rolesQuitados: string[];
}

/** Lo que envía el servidor */
export interface HistorialProps {
    cambios: Paginado<Cambio>;
    opciones: { id: number; name: string }[];
    seleccionado: number | null;
}

interface HistorialPermisosProps extends HistorialProps {
    tipo: 'rol' | 'usuario';
}

const TIPOS = {
    rol: {
        titulo: 'Historial de roles',
        detalle: 'Quién cambió los permisos de cada rol y cuándo',
        columna: 'Rol',
        base: '/roles',
        seccion: 'Roles',
        todos: 'Todos los roles',
        vacio: 'Aparecerán aquí cuando se cree, edite o elimine un rol.',
    },
    usuario: {
        titulo: 'Historial de accesos',
        detalle: 'Quién cambió los roles y permisos directos de cada usuario y cuándo',
        columna: 'Usuario',
        base: '/usuarios',
        seccion: 'Usuarios',
        todos: 'Todos los usuarios',
        vacio: 'Aparecerán aquí cuando cambien los roles o permisos de un usuario.',
    },
};

const TH = 'px-3 py-2 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400';

const TONO_AGREGADO = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300';
const TONO_QUITADO = 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300';

const ACCIONES: Record<Cambio['accion'], { texto: string; clase: string }> = {
    crear: { texto: 'Creado', clase: TONO_AGREGADO },
    editar: { texto: 'Editado', clase: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300' },
    eliminar: { texto: 'Eliminado', clase: TONO_QUITADO },
    restaurar: { texto: 'Restaurado', clase: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300' },
};

const MAX_VISIBLES = 8;

function Permisos({ lista, agregados = false }: { lista: string[]; agregados?: boolean }) {
    const [abierto, setAbierto] = useState(false);
    if (lista.length === 0) return null;

    const s = lista.length === 1 ? '' : 's';
    const visibles = abierto ? lista : lista.slice(0, MAX_VISIBLES);
    return (
        <div className="flex flex-wrap items-center gap-1">
            <span
                className={cn(
                    'mr-1 text-xs font-semibold tabular-nums',
                    agregados ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300',
                )}
            >
                {agregados ? `+${lista.length} agregado${s}` : `−${lista.length} quitado${s}`}
            </span>
            {visibles.map((nombre) => (
                <span key={nombre} className={cn('rounded px-1.5 py-0.5 font-mono text-[11px] break-all', agregados ? TONO_AGREGADO : TONO_QUITADO)}>
                    {nombre}
                </span>
            ))}
            {lista.length > MAX_VISIBLES && (
                <button
                    type="button"
                    aria-expanded={abierto}
                    onClick={() => setAbierto(!abierto)}
                    className="px-1 text-xs font-medium text-blue-700 hover:underline dark:text-blue-300"
                >
                    {abierto ? 'Ver menos' : `Ver ${lista.length - MAX_VISIBLES} más`}
                </button>
            )}
        </div>
    );
}

function Roles({ lista, agregados = false }: { lista: string[]; agregados?: boolean }) {
    if (lista.length === 0) return null;
    return (
        <p className="flex flex-wrap items-center gap-1">
            <span
                className={cn('mr-1 text-xs font-semibold', agregados ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300')}
            >
                {agregados ? '+ Rol' : '− Rol'}
            </span>
            {lista.map((nombre) => (
                <RolBadge key={nombre} nombre={nombre} />
            ))}
        </p>
    );
}

export default function HistorialPermisos({ tipo, cambios, opciones, seleccionado }: HistorialPermisosProps) {
    const textos = TIPOS[tipo];
    const url = `${textos.base}/historial`;
    const [cargando, setCargando] = useState(false);

    const nombre = (c: Cambio) =>
        tipo === 'rol' ? <RolBadge nombre={c.nombre} /> : <span className="text-[13px] font-medium text-slate-900 dark:text-white">{c.nombre}</span>;

    const cargar = (params: { id?: number | null; page?: number }) =>
        router.get(
            url,
            { ...(params.id && { [tipo]: params.id }), ...((params.page ?? 1) > 1 && { page: params.page }) },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setCargando(true),
                onFinish: () => setCargando(false),
            },
        );

    return (
        <AppLayout
            breadcrumbs={[
                { title: textos.seccion, href: textos.base },
                { title: 'Historial', href: url },
            ]}
        >
            <Head title={textos.titulo} />

            <div className="space-y-3 p-3 sm:p-4">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <Link
                            href={textos.base}
                            title={`Volver a ${textos.seccion.toLowerCase()}`}
                            aria-label={`Volver a ${textos.seccion.toLowerCase()}`}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Link>
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm">
                            <History className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                            <h1 className="truncate text-base font-semibold text-slate-900 dark:text-white">{textos.titulo}</h1>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{textos.detalle}</p>
                        </div>
                    </div>
                    <select
                        aria-label={`Filtrar por ${tipo}`}
                        value={seleccionado ?? ''}
                        disabled={cargando}
                        onChange={(e) => cargar({ id: Number(e.target.value) || null })}
                        className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 sm:w-56 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                        <option value="">{textos.todos}</option>
                        {opciones.map((r) => (
                            <option key={r.id} value={r.id}>
                                {r.name}
                            </option>
                        ))}
                    </select>
                </header>

                <div
                    aria-busy={cargando}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                >
                    {cambios.data.length === 0 ? (
                        <div className="py-12 text-center">
                            <History className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                            <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">Aún no hay cambios registrados</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{textos.vacio}</p>
                        </div>
                    ) : (
                        <table className={cn('w-full text-sm transition-opacity', cargando && 'opacity-60')}>
                            <thead className="border-b border-slate-200 dark:border-slate-800">
                                <tr>
                                    <th className={`${TH} w-44`}>Fecha y autor</th>
                                    <th className={`${TH} hidden w-40 sm:table-cell`}>{textos.columna}</th>
                                    <th className={TH}>Cambio</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {cambios.data.map((c) => (
                                    <tr key={c.id} className="align-top hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                        <td className="px-3 py-2">
                                            <p className="text-xs text-slate-700 tabular-nums dark:text-slate-200">
                                                {new Date(c.fecha).toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' })}
                                            </p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">{c.autor ?? 'Sistema'}</p>
                                            <p className="mt-1 sm:hidden">{nombre(c)}</p>
                                        </td>
                                        <td className="hidden px-3 py-2 sm:table-cell">{nombre(c)}</td>
                                        <td className="space-y-1.5 px-3 py-2">
                                            <p className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                                                <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', ACCIONES[c.accion].clase)}>
                                                    {ACCIONES[c.accion].texto}
                                                </span>
                                                {/* En los demás casos la nota solo repite el conteo o la acción */}
                                                {c.nota?.startsWith('Nombre cambiado') && c.nota}
                                            </p>
                                            <Roles lista={c.rolesAgregados} agregados />
                                            <Roles lista={c.rolesQuitados} />
                                            <Permisos lista={c.agregados} agregados />
                                            <Permisos lista={c.quitados} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    <Paginacion pagina={cambios} nombre="cambios" cargando={cargando} onIr={(page) => cargar({ id: seleccionado, page })} />
                </div>
            </div>
        </AppLayout>
    );
}
