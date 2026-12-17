import { useAuth } from '@/application/hooks/use-auth';
import type { ModuloSidebar } from '@/domain/entities/admin-permisos';
import { modulosService } from '@/infrastructure/services/modulos.service';
import { NotificationService } from '@/infrastructure/services/notification.service';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';
import { actualizarMenu, CATEGORIAS, claveCategoria, sinAcentos, type Tono } from '@/presentation/components/menu-compartido';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import type { BreadcrumbItem } from '@/types';
import { Head, Link, router } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { ChevronRight, ChevronsDownUp, ChevronsUpDown, Globe, PanelLeft, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';

interface Props {
    modulos: ModuloSidebar[];
}

type Estado = 'todos' | 'activos' | 'inactivos';

interface Nodo {
    modulo: ModuloSidebar;
    hijos: ModuloSidebar[];
    /** Algún submenú coincide por sí mismo con los filtros: se muestra abierto */
    abrir: boolean;
}

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Centro de Permisos', href: '/permisos' },
    { title: 'Módulos del menú', href: '/modulos-sidebar' },
];

// Los íconos se guardan por nombre, igual que en el menú lateral
const iconos = LucideIcons as unknown as Record<string, LucideIcon>;

const TH = 'px-3 py-2 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400';
const ACCION = 'flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition dark:text-slate-400';

function Permisos({ permisos, padre }: { permisos?: string[] | null; padre?: ModuloSidebar }) {
    const lista = Array.isArray(permisos) ? permisos : [];
    // Un submenú sin permisos propios depende de que se pueda ver su módulo
    if (lista.length === 0 && padre?.permisos?.length) {
        return <span className="text-xs text-slate-500 dark:text-slate-400">Igual que {padre.titulo}</span>;
    }
    if (lista.length === 0) {
        return (
            <span
                title="Sin permisos asignados: aparece en el menú de todos los usuarios"
                className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
            >
                <Globe className="h-3 w-3" />
                Lo ven todos
            </span>
        );
    }
    return (
        <span title={lista.join('\n')} className="text-xs text-slate-600 dark:text-slate-300">
            <span className="font-mono break-all">{lista[0]}</span>
            {lista.length > 1 && <b className="ml-1 font-semibold">+{lista.length - 1}</b>}
        </span>
    );
}

export default function Index({ modulos }: Props) {
    const { can } = useAuth();
    const puedeEditar = can('admin.config');

    const [busqueda, setBusqueda] = useState('');
    const [estado, setEstado] = useState<Estado>('todos');
    const [categoria, setCategoria] = useState('');
    const [todoAbierto, setTodoAbierto] = useState(false);
    // Módulos que el usuario abrió o cerró a mano, respecto a cómo se muestran por defecto
    const [invertidos, setInvertidos] = useState<Set<ModuloSidebar['id']>>(new Set());
    const [procesando, setProcesando] = useState<ModuloSidebar['id'] | null>(null);

    const activos = modulos.filter((m) => m.activo).length;
    const opcionesEstado: { valor: Estado; label: string; total: number }[] = [
        { valor: 'todos', label: 'Todos', total: modulos.length },
        { valor: 'activos', label: 'Activos', total: activos },
        { valor: 'inactivos', label: 'Inactivos', total: modulos.length - activos },
    ];

    const categoriasUsadas = useMemo(() => {
        const usadas = new Set(modulos.filter((m) => !m.padre).map((m) => claveCategoria(m.categoria)));
        return CATEGORIAS.filter((c) => usadas.has(c.clave));
    }, [modulos]);

    // Misma estructura que el menú: categoría → módulo → submenús
    const grupos = useMemo(() => {
        const q = sinAcentos(busqueda);
        const conTexto = (m: ModuloSidebar) => !q || sinAcentos(m.titulo).includes(q) || sinAcentos(m.ruta).includes(q);
        const conEstado = (m: ModuloSidebar) => estado === 'todos' || m.activo === (estado === 'activos');

        const hijosDe = new Map<ModuloSidebar['id'], ModuloSidebar[]>();
        modulos.forEach((m) => {
            if (m.padre) hijosDe.set(m.padre.id, [...(hijosDe.get(m.padre.id) ?? []), m]);
        });

        const nodos: Nodo[] = [];
        modulos.forEach((modulo) => {
            if (modulo.padre) return;
            const padreConTexto = conTexto(modulo);
            const hijos = (hijosDe.get(modulo.id) ?? []).filter((h) => conEstado(h) && (padreConTexto || conTexto(h)));
            if (!(padreConTexto && conEstado(modulo)) && hijos.length === 0) return;
            nodos.push({ modulo, hijos, abrir: (!!q && hijos.some(conTexto)) || (estado === 'inactivos' && hijos.length > 0) });
        });

        return CATEGORIAS.filter((c) => !categoria || c.clave === categoria)
            .map((c) => ({ ...c, nodos: nodos.filter((n) => claveCategoria(n.modulo.categoria) === c.clave) }))
            .filter((g) => g.nodos.length > 0);
    }, [modulos, busqueda, estado, categoria]);

    const hayFiltros = !!(busqueda || categoria || estado !== 'todos');

    const limpiar = () => {
        setBusqueda('');
        setCategoria('');
        setEstado('todos');
        setInvertidos(new Set());
    };

    const alternar = (id: ModuloSidebar['id']) =>
        setInvertidos((prev) => {
            const nuevo = new Set(prev);
            if (!nuevo.delete(id)) nuevo.add(id);
            return nuevo;
        });

    const cambiarEstado = (modulo: ModuloSidebar) => {
        router.patch(
            modulosService.toggleActivoUrl(modulo.id),
            {},
            {
                preserveScroll: true,
                onStart: () => setProcesando(modulo.id),
                onFinish: () => setProcesando(null),
                onSuccess: () => {
                    actualizarMenu();
                    NotificationService.success(`${modulo.titulo} ${modulo.activo ? 'desactivado' : 'activado'}.`);
                },
                onError: () => NotificationService.error('No se pudo cambiar el estado del módulo.'),
            },
        );
    };

    const eliminar = async (modulo: ModuloSidebar) => {
        const confirmado = await NotificationService.confirm(`Se eliminará "${modulo.titulo}" del menú. Esta acción no se puede deshacer.`, {
            title: 'Eliminar módulo',
            confirmText: 'Sí, eliminar',
        });
        if (!confirmado) return;

        router.delete(modulosService.destroyUrl(modulo.id), {
            preserveScroll: true,
            onStart: () => setProcesando(modulo.id),
            onFinish: () => setProcesando(null),
            onSuccess: () => {
                actualizarMenu();
                NotificationService.success(`${modulo.titulo} eliminado.`);
            },
            onError: () => NotificationService.error('No se pudo eliminar el módulo.'),
        });
    };

    const fila = (modulo: ModuloSidebar, tono: Tono, opciones: { padre?: ModuloSidebar; hijos?: number; abierto?: boolean } = {}) => {
        const { padre, hijos = 0, abierto = false } = opciones;
        const Icono = modulo.icono ? iconos[modulo.icono] : undefined;
        const submodulos = modulo.submodulos_count ?? 0;
        const ocultoPorPadre = !!padre && !padre.activo && modulo.activo;
        const ocupado = procesando === modulo.id;

        return (
            <tr
                key={modulo.id}
                aria-busy={ocupado}
                className={cn('hover:bg-slate-50 dark:hover:bg-slate-800/40', padre && 'bg-slate-50/60 dark:bg-slate-800/20')}
            >
                <td className={cn('py-1.5 pr-3', padre ? 'pl-10 sm:pl-14' : 'pl-2')}>
                    <div className="flex items-center gap-2">
                        {!padre &&
                            (hijos > 0 ? (
                                <button
                                    type="button"
                                    onClick={() => alternar(modulo.id)}
                                    aria-expanded={abierto}
                                    aria-label={`${abierto ? 'Ocultar' : 'Ver'} submenús de ${modulo.titulo}`}
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-700"
                                >
                                    <ChevronRight className={cn('h-4 w-4 transition-transform', abierto && 'rotate-90')} />
                                </button>
                            ) : (
                                <span className="w-7 shrink-0" />
                            ))}
                        <span
                            className={cn(
                                'flex shrink-0 items-center justify-center rounded-lg',
                                padre ? 'h-6 w-6' : 'h-8 w-8',
                                modulo.activo ? tono.icono : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500',
                            )}
                        >
                            {Icono ? (
                                <Icono className={padre ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
                            ) : (
                                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            )}
                        </span>
                        <div className="min-w-0">
                            <p className="flex flex-wrap items-center gap-x-1.5 leading-tight">
                                <span
                                    title={modulo.descripcion || undefined}
                                    className={cn(
                                        'break-words',
                                        padre ? 'text-[13px]' : 'font-medium',
                                        modulo.activo ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400',
                                    )}
                                >
                                    {modulo.titulo}
                                </span>
                                {submodulos > 0 && (
                                    <span className="rounded-full bg-slate-100 px-1.5 text-[10px] font-semibold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                                        {submodulos} {submodulos === 1 ? 'submenú' : 'submenús'}
                                    </span>
                                )}
                                {ocultoPorPadre && (
                                    <span
                                        title={`No aparece en el menú porque ${padre.titulo} está inactivo`}
                                        className="rounded-full bg-amber-50 px-1.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                                    >
                                        Oculto por {padre.titulo}
                                    </span>
                                )}
                            </p>
                            <p className="font-mono text-[11px] break-all text-slate-500 md:hidden dark:text-slate-400">{modulo.ruta}</p>
                        </div>
                    </div>
                </td>
                <td className="hidden px-3 py-1.5 font-mono text-xs break-all text-slate-500 md:table-cell dark:text-slate-400">{modulo.ruta}</td>
                <td className="hidden px-3 py-1.5 lg:table-cell">
                    <Permisos permisos={modulo.permisos} padre={padre} />
                </td>
                <td className="hidden px-3 py-1.5 text-right text-xs text-slate-500 tabular-nums sm:table-cell dark:text-slate-400">
                    {modulo.orden}
                </td>
                <td className="px-2 py-1.5">
                    {puedeEditar ? (
                        <button
                            type="button"
                            role="switch"
                            aria-checked={modulo.activo}
                            aria-label={`${modulo.titulo} activo`}
                            title={modulo.activo ? 'Activo: clic para desactivar' : 'Inactivo: clic para activar'}
                            disabled={procesando !== null}
                            onClick={() => cambiarEstado(modulo)}
                            className={cn(
                                'relative block h-5 w-9 rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-wait dark:focus-visible:ring-offset-slate-900',
                                modulo.activo ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-600',
                                ocupado && 'opacity-50',
                            )}
                        >
                            <span
                                className={cn(
                                    'absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform',
                                    modulo.activo && 'translate-x-4',
                                )}
                            />
                        </button>
                    ) : (
                        <span className="text-xs text-slate-600 dark:text-slate-300">{modulo.activo ? 'Activo' : 'Inactivo'}</span>
                    )}
                </td>
                {puedeEditar && (
                    <td className="py-1.5 pr-2">
                        <div className="flex justify-end">
                            <Link
                                href={modulosService.editUrl(modulo.id)}
                                title="Editar"
                                aria-label={`Editar ${modulo.titulo}`}
                                className={`${ACCION} hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-500/10 dark:hover:text-amber-300`}
                            >
                                <Pencil className="h-4 w-4" />
                            </Link>
                            {/* El servidor no permite eliminar un módulo con submenús */}
                            <button
                                type="button"
                                onClick={() => eliminar(modulo)}
                                disabled={submodulos > 0 || procesando !== null}
                                title={submodulos > 0 ? 'Elimina o mueve primero sus submenús' : 'Eliminar'}
                                aria-label={`Eliminar ${modulo.titulo}`}
                                className={`${ACCION} enabled:hover:bg-red-50 enabled:hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40 dark:enabled:hover:bg-red-500/10 dark:enabled:hover:text-red-300`}
                            >
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </div>
                    </td>
                )}
            </tr>
        );
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Módulos del menú" />

            <div className="space-y-3 p-3 sm:p-4">
                <header className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm">
                            <PanelLeft className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                            <h1 className="truncate text-lg font-semibold text-slate-900 dark:text-white">Módulos del menú</h1>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">Qué aparece en el menú lateral y quién puede verlo</p>
                        </div>
                    </div>
                    {puedeEditar && (
                        <Button asChild className="h-9 shrink-0 bg-blue-600 text-white hover:bg-blue-700">
                            <Link href={modulosService.createUrl()}>
                                <Plus className="mr-1.5 h-4 w-4" />
                                Nuevo módulo
                            </Link>
                        </Button>
                    )}
                </header>

                {/* Filtros */}
                <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
                    <div className="relative min-w-0 basis-full lg:flex-1 lg:basis-0">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                            type="search"
                            aria-label="Buscar módulos"
                            placeholder="Título o ruta"
                            value={busqueda}
                            onChange={(e) => {
                                setBusqueda(e.target.value);
                                setInvertidos(new Set());
                            }}
                            className="h-9 pl-9"
                        />
                    </div>
                    <div role="group" aria-label="Filtrar por estado" className="flex rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
                        {opcionesEstado.map((o) => (
                            <button
                                key={o.valor}
                                type="button"
                                aria-pressed={estado === o.valor}
                                onClick={() => {
                                    setEstado(o.valor);
                                    setInvertidos(new Set());
                                }}
                                className={cn(
                                    'h-8 rounded px-2.5 text-xs font-medium transition',
                                    estado === o.valor
                                        ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-950 dark:text-blue-300'
                                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
                                )}
                            >
                                {o.label} <span className="tabular-nums">{o.total}</span>
                            </button>
                        ))}
                    </div>
                    <select
                        aria-label="Filtrar por categoría"
                        value={categoria}
                        onChange={(e) => setCategoria(e.target.value)}
                        className="h-9 min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 sm:w-48 sm:flex-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                        <option value="">Todas las categorías</option>
                        {categoriasUsadas.map((c) => (
                            <option key={c.clave} value={c.clave}>
                                {c.label}
                            </option>
                        ))}
                    </select>
                    <Button
                        type="button"
                        variant="outline"
                        className="h-9"
                        onClick={() => {
                            setTodoAbierto(!todoAbierto);
                            setInvertidos(new Set());
                        }}
                    >
                        {todoAbierto ? <ChevronsDownUp className="mr-1.5 h-4 w-4" /> : <ChevronsUpDown className="mr-1.5 h-4 w-4" />}
                        {todoAbierto ? 'Contraer' : 'Expandir'}
                    </Button>
                    {hayFiltros && (
                        <Button type="button" variant="ghost" className="h-9" onClick={limpiar}>
                            Limpiar
                        </Button>
                    )}
                </div>

                {/* Listado */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    {grupos.length === 0 ? (
                        <div className="py-12 text-center">
                            <PanelLeft className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                            <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                                {modulos.length === 0 ? 'No hay módulos registrados' : 'No se encontraron módulos'}
                            </p>
                            {hayFiltros && <p className="text-xs text-slate-500 dark:text-slate-400">Prueba con otro texto o quita los filtros.</p>}
                        </div>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="border-b border-slate-200 dark:border-slate-800">
                                <tr>
                                    <th className={TH}>Módulo</th>
                                    <th className={`${TH} hidden md:table-cell`}>Ruta</th>
                                    <th className={`${TH} hidden lg:table-cell`}>Permiso para verlo</th>
                                    <th className={`${TH} hidden text-right sm:table-cell`}>Orden</th>
                                    <th className={`${TH} w-16 px-2`}>Activo</th>
                                    {puedeEditar && (
                                        <th className={`${TH} w-20`}>
                                            <span className="sr-only">Acciones</span>
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            {grupos.map((g) => (
                                <tbody key={g.clave} className="divide-y divide-slate-100 dark:divide-slate-800">
                                    <tr className={g.tono.fila}>
                                        <th scope="rowgroup" colSpan={6} className="px-3 py-1.5 text-left">
                                            <span className="flex items-center gap-2">
                                                <span className={cn('h-3.5 w-1 rounded-full', g.tono.barra)} />
                                                <span className={cn('text-xs font-semibold', g.tono.texto)}>{g.label}</span>
                                                <span className="text-[11px] font-medium text-slate-600 tabular-nums dark:text-slate-300">
                                                    {g.nodos.length}
                                                </span>
                                            </span>
                                        </th>
                                    </tr>
                                    {g.nodos.map(({ modulo, hijos, abrir }) => {
                                        const abierto = (todoAbierto || abrir) !== invertidos.has(modulo.id);
                                        return (
                                            <Fragment key={modulo.id}>
                                                {fila(modulo, g.tono, { hijos: hijos.length, abierto })}
                                                {abierto && hijos.map((h) => fila(h, g.tono, { padre: modulo }))}
                                            </Fragment>
                                        );
                                    })}
                                </tbody>
                            ))}
                        </table>
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
