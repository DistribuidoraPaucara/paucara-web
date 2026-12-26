// Permisos por módulo: los heredados de los roles se muestran bloqueados y el resto se marca aquí
import { Button } from '@/presentation/components/ui/button';
import { Checkbox } from '@/presentation/components/ui/checkbox';
import { Input } from '@/presentation/components/ui/input';
import { ChevronDown, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { coincidePermiso, nombreModulo, normalizar } from './permisos.utils';

export interface PermisoOpcion {
    id: number;
    name: string;
    description?: string | null;
}

type Vista = 'all' | 'selected' | 'unselected';

const VISTAS: [Vista, string][] = [
    ['all', 'Todos'],
    ['selected', 'Asignados'],
    ['unselected', 'Sin asignar'],
];

// Módulo marcado solo en parte: raya en lugar de visto bueno
const PARCIAL =
    'relative border-slate-300 dark:border-slate-500 data-[state=indeterminate]:border-emerald-600 data-[state=indeterminate]:bg-emerald-600 data-[state=indeterminate]:before:absolute data-[state=indeterminate]:before:inset-x-[3px] data-[state=indeterminate]:before:top-1/2 data-[state=indeterminate]:before:h-0.5 data-[state=indeterminate]:before:-translate-y-1/2 data-[state=indeterminate]:before:rounded data-[state=indeterminate]:before:bg-white data-[state=indeterminate]:[&_svg]:hidden';

const SIN_HEREDADOS = new Set<number>();

interface PermisosSelectorProps {
    permisos: Record<string, PermisoOpcion[]>;
    directos: number[];
    /** Permisos que ya dan los roles. Se omite al editar un rol, donde todos son propios */
    heredados?: Set<number>;
    onChange: (ids: number[]) => void;
    disabled?: boolean;
}

export default function PermisosSelector({ permisos, directos, heredados: porRoles, onChange, disabled = false }: PermisosSelectorProps) {
    const heredados = porRoles ?? SIN_HEREDADOS;
    const [busqueda, setBusqueda] = useState('');
    const [vista, setVista] = useState<Vista>('all');
    const [abiertos, setAbiertos] = useState<Set<string>>(new Set());

    const marcados = useMemo(() => new Set(directos), [directos]);
    const efectivo = (id: number) => heredados.has(id) || marcados.has(id);

    const termino = normalizar(busqueda.trim());
    const grupos = Object.entries(permisos)
        .map(([modulo, lista]) => {
            const items = lista.filter((p) => {
                if (vista === 'selected' && !efectivo(p.id)) return false;
                if (vista === 'unselected' && efectivo(p.id)) return false;
                return coincidePermiso(p, termino);
            });
            return { modulo, lista, items };
        })
        .filter((g) => g.items.length > 0)
        .sort((a, b) => a.modulo.localeCompare(b.modulo));

    const todos = Object.values(permisos).flat();
    const totalEfectivos = todos.filter((p) => efectivo(p.id)).length;
    const visibles = grupos.flatMap((g) => g.items);
    const filtrando = termino !== '' || vista !== 'all';
    const todoAbierto = grupos.length > 0 && grupos.every((g) => abiertos.has(g.modulo));

    // Solo cambia permisos editables: los heredados dependen del rol
    const marcar = (lista: PermisoOpcion[], marcado: boolean) => {
        const ids = lista.filter((p) => !heredados.has(p.id)).map((p) => p.id);
        if (marcado) {
            onChange([...new Set([...directos, ...ids])]);
        } else {
            const quitar = new Set(ids);
            onChange(directos.filter((id) => !quitar.has(id)));
        }
    };

    const alternarGrupo = (modulo: string) =>
        setAbiertos((prev) => {
            const next = new Set(prev);
            if (!next.delete(modulo)) next.add(modulo);
            return next;
        });

    return (
        <div className="space-y-2.5">
            {/* Resumen */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                    {totalEfectivos} de {todos.length} activos
                </span>
                {porRoles && (
                    <>
                        <span className="rounded-full bg-violet-50 px-2 py-0.5 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
                            {heredados.size} por sus roles
                        </span>
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                            {directos.length} directos
                        </span>
                    </>
                )}
            </div>

            {/* Búsqueda, vista y acciones masivas */}
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') e.preventDefault();
                            if (e.key === 'Escape') setBusqueda('');
                        }}
                        placeholder="Buscar módulo, permiso o descripción"
                        aria-label="Buscar permisos"
                        className="h-9 pr-8 pl-8"
                    />
                    {busqueda && (
                        <button
                            type="button"
                            onClick={() => setBusqueda('')}
                            className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                            aria-label="Limpiar búsqueda"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex h-9 items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800" role="group" aria-label="Mostrar">
                        {VISTAS.map(([valor, texto]) => (
                            <button
                                key={valor}
                                type="button"
                                onClick={() => setVista(valor)}
                                aria-pressed={vista === valor}
                                className={`h-full rounded-md px-2.5 text-xs font-medium transition ${
                                    vista === valor
                                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                                }`}
                            >
                                {texto}
                            </button>
                        ))}
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9"
                        onClick={() => marcar(visibles, true)}
                        disabled={disabled || visibles.length === 0}
                    >
                        {filtrando ? 'Marcar visibles' : 'Marcar todos'}
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9"
                        onClick={() => marcar(visibles, false)}
                        disabled={disabled || visibles.length === 0}
                    >
                        {filtrando ? 'Desmarcar visibles' : 'Desmarcar todos'}
                    </Button>
                    {termino === '' && (
                        <button
                            type="button"
                            className="px-1 text-xs font-medium text-blue-700 hover:underline dark:text-blue-300"
                            onClick={() => setAbiertos(todoAbierto ? new Set() : new Set(Object.keys(permisos)))}
                        >
                            {todoAbierto ? 'Contraer todo' : 'Expandir todo'}
                        </button>
                    )}
                </div>
            </div>

            {grupos.length === 0 && (
                <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    No hay permisos con estos filtros.
                </p>
            )}

            {/* Un módulo abierto ocupa toda la fila; los cerrados rellenan el resto */}
            <div className="grid grid-flow-row-dense grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {grupos.map(({ modulo, lista, items }) => {
                    // Al buscar, los resultados se muestran siempre abiertos
                    const abierto = termino !== '' || abiertos.has(modulo);
                    const activos = lista.filter((p) => efectivo(p.id)).length;
                    const activosVisibles = items.filter((p) => efectivo(p.id)).length;
                    const estado = activosVisibles === 0 ? false : activosVisibles === items.length ? true : 'indeterminate';
                    const nombre = nombreModulo(modulo);

                    return (
                        <div
                            key={modulo}
                            className={`min-w-0 rounded-lg border ${
                                abierto
                                    ? 'col-span-full border-emerald-200 dark:border-emerald-500/30'
                                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                            }`}
                        >
                            <div className="flex items-center gap-2 px-2.5">
                                <Checkbox
                                    checked={estado}
                                    disabled={disabled || items.every((p) => heredados.has(p.id))}
                                    onCheckedChange={() => marcar(items, estado !== true)}
                                    aria-label={`Marcar todos los permisos de ${nombre}`}
                                    className={PARCIAL}
                                />
                                <button
                                    type="button"
                                    onClick={() => alternarGrupo(modulo)}
                                    aria-expanded={abierto}
                                    title={modulo}
                                    className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left"
                                >
                                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800 dark:text-slate-100">{nombre}</span>
                                    <span
                                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                                            activos === 0
                                                ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                                        }`}
                                    >
                                        {activos}/{lista.length}
                                    </span>
                                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${abierto ? 'rotate-180' : ''}`} />
                                </button>
                            </div>

                            {abierto && (
                                <div className="grid gap-x-4 gap-y-1 border-t border-slate-100 p-2.5 sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-800">
                                    {items.map((p) => {
                                        const heredado = heredados.has(p.id);
                                        return (
                                            <label
                                                key={p.id}
                                                className={`flex items-start gap-2 rounded-md px-1.5 py-1 ${
                                                    heredado ? '' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60'
                                                }`}
                                            >
                                                <Checkbox
                                                    className="mt-0.5 border-slate-300 dark:border-slate-500"
                                                    checked={efectivo(p.id)}
                                                    disabled={disabled || heredado}
                                                    onCheckedChange={() => marcar([p], !marcados.has(p.id))}
                                                />
                                                <span className="min-w-0 flex-1">
                                                    <span className="flex flex-wrap items-center gap-x-1.5 text-sm leading-5 text-slate-800 dark:text-slate-200">
                                                        {p.description || p.name}
                                                        {heredado && (
                                                            <span className="rounded-full bg-violet-50 px-1.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
                                                                por rol
                                                            </span>
                                                        )}
                                                    </span>
                                                    {p.description && (
                                                        <span className="block font-mono text-[11px] break-all text-slate-500 dark:text-slate-400">
                                                            {p.name}
                                                        </span>
                                                    )}
                                                </span>
                                            </label>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
