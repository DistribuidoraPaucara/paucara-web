import { useDebouncedValue } from '@/application/hooks/use-debounce';
import AppLayout from '@/layouts/app-layout';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogTitle,
} from '@/presentation/components/ui/alert-dialog';
import { Button } from '@/presentation/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/presentation/components/ui/dropdown-menu';
import * as routes from '@/routes/combos';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowUpDown,
    Boxes,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Eye,
    Layers,
    MoreVertical,
    Package,
    Pencil,
    Plus,
    Power,
    Search,
    Trash2,
    X,
    XCircle,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';

interface Componente {
    nombre: string;
    cantidad: number;
    stock: number;
    obligatorio: boolean;
    limita: boolean;
}

interface ComboItem {
    id: number;
    nombre: string;
    sku: string;
    precio_venta: number;
    cantidad_items: number;
    capacidad: number;
    activo: boolean;
    imagen?: string | null;
    componentes?: Componente[];
}

interface FiltrosCombos {
    q: string;
    estado: string;
    stock: string;
    orden: string;
}

interface Resumen {
    total: number;
    activos: number;
    armables: number;
    sin_stock: number;
    unidades: number;
}

interface CombosIndexProps {
    filtros: FiltrosCombos;
    resumen?: Resumen;
    combos: { data: ComboItem[]; current_page: number; last_page: number; total: number; from?: number; to?: number };
}

const ORDENES = [
    { id: '', label: 'Más recientes' },
    { id: 'nombre', label: 'Nombre (A–Z)' },
    { id: 'capacidad_asc', label: 'Menos armables primero' },
    { id: 'capacidad_desc', label: 'Más armables primero' },
    { id: 'precio_desc', label: 'Precio: mayor a menor' },
    { id: 'precio_asc', label: 'Precio: menor a mayor' },
];

const bs = (v: number) => `Bs ${Number(v || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (v: number) => Number(v || 0).toLocaleString('es-BO', { maximumFractionDigits: 2 });

/** Color según cuántos combos se pueden armar */
const tonoCapacidad = (c: number) =>
    c <= 0
        ? { chip: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300', borde: 'border-l-red-500' }
        : c < 5
          ? { chip: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', borde: 'border-l-amber-400' }
          : { chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300', borde: 'border-l-emerald-500' };

function Kpi({
    etiqueta,
    valor,
    icono: Icono,
    tono,
    activo,
    onClick,
}: {
    etiqueta: string;
    valor: number;
    icono: LucideIcon;
    tono: string;
    activo?: boolean;
    onClick?: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={!onClick}
            className={`flex items-center gap-3 rounded-xl border bg-white p-3 text-left transition dark:bg-slate-900 ${
                activo
                    ? 'border-blue-400 ring-2 ring-blue-500/20'
                    : 'border-slate-200 enabled:hover:border-slate-300 dark:border-slate-800 dark:enabled:hover:border-slate-700'
            }`}
        >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tono}`}>
                <Icono className="h-4.5 w-4.5" />
            </span>
            <span>
                <span className="block text-xl leading-tight font-semibold text-slate-900 tabular-nums dark:text-white">{num(valor)}</span>
                <span className="block text-[11px] text-slate-500">{etiqueta}</span>
            </span>
        </button>
    );
}

export default function CombosIndex({ combos, filtros, resumen }: CombosIndexProps) {
    const { errors } = usePage().props;
    const [aEliminar, setAEliminar] = useState<ComboItem | null>(null);
    const [eliminando, setEliminando] = useState(false);
    const [cambiandoEstadoId, setCambiandoEstadoId] = useState<number | null>(null);

    useEffect(() => {
        if (errors?.delete) toast.error(errors.delete as string);
    }, [errors?.delete]);

    const [busqueda, setBusqueda] = useState(filtros.q);
    const busquedaDebounced = useDebouncedValue(busqueda, 400);
    const hayFiltros = Boolean(filtros.q || filtros.estado || filtros.stock);

    // Cambiar un filtro vuelve a la página 1; page solo se envía al paginar
    const aplicar = (cambios: Partial<FiltrosCombos> & { page?: number }) => {
        const parametros = Object.fromEntries(Object.entries({ ...filtros, ...cambios }).filter(([, valor]) => valor));
        router.get(routes.index().url, parametros, { preserveState: true, preserveScroll: true, replace: true });
    };

    useEffect(() => {
        if (busquedaDebounced.trim() !== filtros.q) aplicar({ q: busquedaDebounced.trim() });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [busquedaDebounced]);

    const limpiarFiltros = () => {
        setBusqueda('');
        router.get(routes.index().url, filtros.orden ? { orden: filtros.orden } : {}, { preserveState: true, preserveScroll: true, replace: true });
    };

    const cambiarEstado = (combo: ComboItem) => {
        setCambiandoEstadoId(combo.id);
        router.patch(
            `/combos/${combo.id}/estado`,
            { activo: !combo.activo },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => toast.success(`${combo.nombre}: ${combo.activo ? 'desactivado' : 'activado'}`),
                onError: () => toast.error('No se pudo cambiar el estado del combo'),
                onFinish: () => setCambiandoEstadoId(null),
            },
        );
    };

    const eliminar = () => {
        if (!aEliminar) return;
        setEliminando(true);
        router.delete(routes.destroy(aEliminar.id).url, {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(`Combo "${aEliminar.nombre}" eliminado`);
                setAEliminar(null);
            },
            // Con historial el servidor lo rechaza: el motivo llega en errors.delete (toast)
            onError: () => setAEliminar(null),
            onFinish: () => setEliminando(false),
        });
    };

    const segmento = (opciones: { id: string; label: string }[], valor: string, alCambiar: (v: string) => void, etiqueta: string) => (
        <div className="inline-flex h-9 items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800" role="group" aria-label={etiqueta}>
            {opciones.map((o) => (
                <button
                    key={o.id || 'todos'}
                    type="button"
                    onClick={() => alCambiar(o.id)}
                    aria-pressed={valor === o.id}
                    className={`h-full rounded-md px-2.5 text-xs font-medium transition ${
                        valor === o.id
                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                            : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                    }`}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Productos', href: '/productos' },
                { title: 'Combos', href: routes.index().url },
            ]}
        >
            <Head title="Combos" />
            <div className="space-y-3 p-3 sm:p-4">
                {/* Encabezado */}
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-sm">
                            <Layers className="h-5 w-5" />
                        </span>
                        <div>
                            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Combos</h1>
                            <p className="text-xs text-slate-500">Productos que agrupan otros; se arman con el stock de sus componentes</p>
                        </div>
                    </div>
                    <Button asChild className="h-9 bg-blue-600 text-white hover:bg-blue-700">
                        <Link href={routes.create().url}>
                            <Plus className="mr-1.5 h-4 w-4" /> Nuevo combo
                        </Link>
                    </Button>
                </header>

                {/* Indicadores (clic = filtro) */}
                {resumen && (
                    <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                        <Kpi
                            etiqueta="Combos"
                            valor={resumen.total}
                            icono={Layers}
                            tono="bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"
                            activo={!filtros.stock && !filtros.estado}
                            onClick={hayFiltros ? limpiarFiltros : undefined}
                        />
                        <Kpi
                            etiqueta="Se pueden armar"
                            valor={resumen.armables}
                            icono={CheckCircle2}
                            tono="bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"
                            activo={filtros.stock === 'con'}
                            onClick={() => aplicar({ stock: filtros.stock === 'con' ? '' : 'con' })}
                        />
                        <Kpi
                            etiqueta="Sin stock para armar"
                            valor={resumen.sin_stock}
                            icono={XCircle}
                            tono="bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300"
                            activo={filtros.stock === 'sin'}
                            onClick={() => aplicar({ stock: filtros.stock === 'sin' ? '' : 'sin' })}
                        />
                        <Kpi
                            etiqueta="Combos armables en total"
                            valor={resumen.unidades}
                            icono={Boxes}
                            tono="bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300"
                        />
                    </div>
                )}

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    {/* Barra de filtros */}
                    <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3 dark:border-slate-800">
                        <div className="relative min-w-[14rem] flex-1">
                            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <input
                                type="search"
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                placeholder="Buscar por nombre, SKU o ID…"
                                aria-label="Buscar combo"
                                className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            />
                        </div>
                        {segmento(
                            [
                                { id: '', label: 'Todos' },
                                { id: 'activo', label: 'Activos' },
                                { id: 'inactivo', label: 'Inactivos' },
                            ],
                            filtros.estado,
                            (v) => aplicar({ estado: v }),
                            'Estado',
                        )}
                        {segmento(
                            [
                                { id: '', label: 'Todo stock' },
                                { id: 'con', label: 'Armables' },
                                { id: 'sin', label: 'Sin stock' },
                            ],
                            filtros.stock,
                            (v) => aplicar({ stock: v }),
                            'Stock',
                        )}
                        <label className="relative inline-flex h-9 items-center">
                            <ArrowUpDown className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                            <select
                                value={filtros.orden}
                                onChange={(e) => aplicar({ orden: e.target.value })}
                                aria-label="Ordenar"
                                className="h-9 rounded-lg border border-slate-200 bg-white pr-7 pl-8 text-xs text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                                {ORDENES.map((o) => (
                                    <option key={o.id} value={o.id}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        {hayFiltros && (
                            <button
                                type="button"
                                onClick={limpiarFiltros}
                                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-blue-600 hover:underline"
                            >
                                <X className="h-3.5 w-3.5" /> Limpiar
                            </button>
                        )}
                    </div>

                    {combos.data.length > 0 ? (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[900px] text-sm">
                                <thead className="border-b border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40">
                                    <tr className="text-left text-[11px] tracking-wide text-slate-500 uppercase">
                                        <th className="py-2 pr-3 pl-4 font-medium">Combo</th>
                                        <th className="px-3 py-2 font-medium">Componentes · stock</th>
                                        <th className="px-3 py-2 text-center font-medium">Se pueden armar</th>
                                        <th className="px-3 py-2 text-right font-medium">Precio</th>
                                        <th className="px-3 py-2 text-center font-medium">Estado</th>
                                        <th className="w-24 px-3 py-2" />
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {combos.data.map((combo) => {
                                        const tono = tonoCapacidad(combo.capacidad);
                                        const limitante = combo.componentes?.find((c) => c.limita);
                                        return (
                                            <tr
                                                key={combo.id}
                                                className={`border-l-[3px] transition hover:bg-slate-50 dark:hover:bg-slate-800/40 ${tono.borde} ${
                                                    combo.activo ? '' : 'opacity-60'
                                                }`}
                                            >
                                                <td className="py-2 pr-3 pl-4">
                                                    <div className="flex items-center gap-3">
                                                        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                                                            {combo.imagen ? (
                                                                <img
                                                                    src={combo.imagen}
                                                                    alt=""
                                                                    loading="lazy"
                                                                    className="h-full w-full object-cover"
                                                                />
                                                            ) : (
                                                                <Layers className="h-5 w-5 text-slate-300" />
                                                            )}
                                                        </span>
                                                        <div className="min-w-0">
                                                            <Link
                                                                href={`/productos/${combo.id}`}
                                                                className="block max-w-[280px] truncate font-medium text-slate-900 hover:text-blue-600 hover:underline dark:text-white"
                                                                title={combo.nombre}
                                                            >
                                                                {combo.nombre}
                                                            </Link>
                                                            <span className="font-mono text-[11px] text-slate-400">
                                                                {combo.sku} · #{combo.id}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2">
                                                    <ul className="space-y-0.5">
                                                        {(combo.componentes ?? []).slice(0, 4).map((c) => (
                                                            <li key={c.nombre} className="flex items-center gap-1.5 text-xs">
                                                                <span className="w-9 shrink-0 text-right font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                                                                    {num(c.cantidad)}×
                                                                </span>
                                                                <span
                                                                    className={`max-w-[220px] truncate ${c.limita ? 'font-medium text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
                                                                    title={c.nombre}
                                                                >
                                                                    {c.nombre}
                                                                </span>
                                                                {!c.obligatorio && (
                                                                    <span className="rounded bg-slate-100 px-1 text-[10px] text-slate-500 dark:bg-slate-800">
                                                                        opcional
                                                                    </span>
                                                                )}
                                                                <span
                                                                    className={`ml-auto shrink-0 rounded px-1.5 text-[11px] tabular-nums ${
                                                                        c.stock < c.cantidad
                                                                            ? 'bg-red-50 font-semibold text-red-600 dark:bg-red-500/10 dark:text-red-400'
                                                                            : c.limita
                                                                              ? 'bg-amber-50 font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
                                                                              : 'text-slate-400'
                                                                    }`}
                                                                    title={`Stock disponible: ${num(c.stock)}`}
                                                                >
                                                                    {num(c.stock)}
                                                                </span>
                                                            </li>
                                                        ))}
                                                        {(combo.componentes?.length ?? 0) > 4 && (
                                                            <li className="pl-11 text-[11px] text-slate-400">+{combo.componentes!.length - 4} más</li>
                                                        )}
                                                    </ul>
                                                </td>
                                                <td className="px-3 py-2 text-center">
                                                    <span
                                                        className={`inline-flex min-w-12 justify-center rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums ${tono.chip}`}
                                                    >
                                                        {num(combo.capacidad)}
                                                    </span>
                                                    {limitante && (
                                                        <p
                                                            className="mx-auto mt-1 flex max-w-[170px] items-center justify-center gap-1 truncate text-[11px] text-slate-500"
                                                            title={`Lo limita ${limitante.nombre}: hay ${num(limitante.stock)} y cada combo usa ${num(limitante.cantidad)}`}
                                                        >
                                                            <AlertTriangle className="h-3 w-3 shrink-0 text-amber-500" />
                                                            <span className="truncate">{limitante.nombre}</span>
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums dark:text-white">
                                                    {bs(combo.precio_venta)}
                                                </td>
                                                <td className="px-3 py-2 text-center">
                                                    <button
                                                        type="button"
                                                        role="switch"
                                                        aria-checked={combo.activo}
                                                        aria-label={`${combo.activo ? 'Desactivar' : 'Activar'} ${combo.nombre}`}
                                                        title={combo.activo ? 'Activo: clic para desactivar' : 'Inactivo: clic para activar'}
                                                        disabled={cambiandoEstadoId === combo.id}
                                                        onClick={() => cambiarEstado(combo)}
                                                        className="inline-flex items-center gap-2 disabled:opacity-50"
                                                    >
                                                        <span
                                                            className={`relative h-5 w-9 rounded-full transition-colors ${combo.activo ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                                                        >
                                                            <span
                                                                className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${combo.activo ? 'translate-x-4' : ''}`}
                                                            />
                                                        </span>
                                                        <span className="w-12 text-left text-xs text-slate-600 dark:text-slate-300">
                                                            {combo.activo ? 'Activo' : 'Inactivo'}
                                                        </span>
                                                    </button>
                                                </td>
                                                <td className="px-3 py-2">
                                                    <div className="flex items-center justify-end gap-0.5">
                                                        <Button
                                                            asChild
                                                            size="sm"
                                                            variant="ghost"
                                                            className="h-8 w-8 p-0 text-slate-500 hover:text-blue-600"
                                                        >
                                                            <Link href={routes.edit(combo.id).url} title="Editar combo" aria-label="Editar combo">
                                                                <Pencil className="h-4 w-4" />
                                                            </Link>
                                                        </Button>
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button size="sm" variant="ghost" className="h-8 w-8 p-0" aria-label="Más acciones">
                                                                    <MoreVertical className="h-4 w-4" />
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end" className="w-52">
                                                                <DropdownMenuItem asChild className="gap-2">
                                                                    <Link href={`/productos/${combo.id}`}>
                                                                        <Eye className="h-4 w-4" /> Ver ficha
                                                                    </Link>
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem asChild className="gap-2">
                                                                    <Link href={`/productos/${combo.id}/edit`}>
                                                                        <Package className="h-4 w-4" /> Editar como producto
                                                                    </Link>
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem onClick={() => cambiarEstado(combo)} className="gap-2">
                                                                    <Power className="h-4 w-4" /> {combo.activo ? 'Desactivar' : 'Activar'}
                                                                </DropdownMenuItem>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    onClick={() => setAEliminar(combo)}
                                                                    className="gap-2 text-red-600 focus:text-red-700 dark:text-red-400"
                                                                >
                                                                    <Trash2 className="h-4 w-4" /> Eliminar
                                                                </DropdownMenuItem>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center gap-2 py-14 text-center">
                            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                                <Layers className="h-6 w-6 text-slate-400" />
                            </span>
                            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                {hayFiltros ? 'Ningún combo coincide con los filtros' : 'Todavía no hay combos'}
                            </p>
                            {hayFiltros ? (
                                <Button type="button" variant="outline" size="sm" onClick={limpiarFiltros}>
                                    Limpiar filtros
                                </Button>
                            ) : (
                                <Button asChild size="sm">
                                    <Link href={routes.create().url}>Crear el primer combo</Link>
                                </Button>
                            )}
                        </div>
                    )}

                    {/* Paginación */}
                    {combos.total > 0 && (
                        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5 dark:border-slate-800">
                            <span className="text-xs text-slate-500">
                                {combos.from ?? 1}–{combos.to ?? combos.data.length} de {num(combos.total)} combos
                            </span>
                            {combos.last_page > 1 && (
                                <div className="flex items-center gap-1">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="h-7 w-7 p-0"
                                        disabled={combos.current_page <= 1}
                                        onClick={() => aplicar({ page: combos.current_page - 1 })}
                                        aria-label="Página anterior"
                                    >
                                        <ChevronLeft className="h-4 w-4" />
                                    </Button>
                                    <span className="px-2 text-xs text-slate-500">
                                        {combos.current_page} / {combos.last_page}
                                    </span>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="h-7 w-7 p-0"
                                        disabled={combos.current_page >= combos.last_page}
                                        onClick={() => aplicar({ page: combos.current_page + 1 })}
                                        aria-label="Página siguiente"
                                    >
                                        <ChevronRight className="h-4 w-4" />
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Confirmar eliminación */}
                <AlertDialog open={aEliminar !== null} onOpenChange={(o) => !o && setAEliminar(null)}>
                    <AlertDialogContent>
                        <AlertDialogTitle>¿Eliminar el combo?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Se eliminará <b>{aEliminar?.nombre}</b> ({aEliminar?.sku}). Sus componentes no se tocan. Esta acción no se puede deshacer;
                            si solo quieres dejar de venderlo, desactívalo.
                        </AlertDialogDescription>
                        <div className="mt-4 flex justify-end gap-3">
                            <AlertDialogCancel disabled={eliminando}>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                                onClick={(e) => {
                                    e.preventDefault();
                                    eliminar();
                                }}
                                disabled={eliminando}
                                className="bg-red-600 hover:bg-red-700"
                            >
                                {eliminando ? 'Eliminando…' : 'Eliminar'}
                            </AlertDialogAction>
                        </div>
                    </AlertDialogContent>
                </AlertDialog>
            </div>
        </AppLayout>
    );
}
