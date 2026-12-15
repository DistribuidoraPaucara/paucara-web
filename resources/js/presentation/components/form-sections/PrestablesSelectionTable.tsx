import type { Prestable } from '@/domain/entities/prestamos';
import { CornerDownRight, PackageOpen, Plus, Search, Trash2 } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';

interface PrestamoItem {
    prestable_id: number;
    cantidad: number;
    almacenes_ids: number[];
    almacenes?: Array<{
        almacenes_prestables_id: number;
        cantidad: number;
    }>;
    prestable?: Prestable;
    isAutomaticEmbase?: boolean;
}

interface PrestablesSelectionTableProps {
    label?: string;
    placeholder?: string;
    prestables: Prestable[];
    items: PrestamoItem[];
    almacenes?: Array<{ id: number; nombre: string; es_proveedor?: boolean }>;
    onSelectItem: (prestable: Prestable) => void;
    onDeleteItem: (prestableId: number) => void;
    onUpdateCantidad?: (itemIndex: number, cantidad: number) => void;
    onEditAlmacenes?: (item: PrestamoItem, index: number) => void;
    getStockDisponibleTotal: (prestable: Prestable) => number;
    loading?: boolean;
    emptyMessage?: string;
    almacen_prestable_id?: number;
    esPrestamoProveedor?: boolean;
    canastillasUsadasEnVenta?: Map<number, number>;
}

type Variante = 'canastilla' | 'embase-vinculado' | 'embase-suelto' | 'otro';

const PILL: Record<Variante, { texto?: string; clase: string }> = {
    canastilla: { texto: 'Canastilla', clase: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30' },
    'embase-vinculado': {
        texto: 'Embase',
        clase: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    },
    'embase-suelto': {
        texto: 'Embase suelto',
        clase: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    },
    otro: { clase: 'bg-slate-50 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300 dark:ring-slate-400/30' },
};

const n = (v: number) => v.toLocaleString('es-BO');

export default function PrestablesSelectionTable({
    label = 'Prestables',
    placeholder = 'Buscar por nombre o código…',
    prestables,
    items,
    almacenes = [],
    onSelectItem,
    onDeleteItem,
    onUpdateCantidad,
    onEditAlmacenes,
    getStockDisponibleTotal,
    loading = false,
    emptyMessage = 'Busca arriba para agregar prestables',
    almacen_prestable_id,
    esPrestamoProveedor = false,
    canastillasUsadasEnVenta,
}: PrestablesSelectionTableProps) {
    const [busqueda, setBusqueda] = useState('');
    const [abierto, setAbierto] = useState(false);
    const [activo, setActivo] = useState(0);
    const contenedorRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const fuera = (e: MouseEvent) => {
            if (contenedorRef.current && !contenedorRef.current.contains(e.target as Node)) setAbierto(false);
        };
        document.addEventListener('mousedown', fuera);
        return () => document.removeEventListener('mousedown', fuera);
    }, []);

    // En préstamos de proveedor se recibe mercadería: no hace falta tener stock previo
    const disponibles = useMemo(
        () => prestables.filter((p) => p.activo && (esPrestamoProveedor || getStockDisponibleTotal(p) > 0)),
        [prestables, getStockDisponibleTotal, esPrestamoProveedor],
    );

    const resultados = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        if (!q) return disponibles;
        return disponibles.filter((p) => p.nombre.toLowerCase().includes(q) || (p.codigo || '').toLowerCase().includes(q));
    }, [busqueda, disponibles]);

    useEffect(() => setActivo(0), [busqueda]);

    const elegir = (p: Prestable) => {
        onSelectItem(p);
        setBusqueda('');
        setAbierto(false);
    };

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setAbierto(true);
            setActivo((i) => Math.min(i + 1, resultados.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActivo((i) => Math.max(i - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (abierto && resultados[activo]) elegir(resultados[activo]);
        } else if (e.key === 'Escape') {
            setAbierto(false);
        }
    };

    /** Stock de los almacenes del ítem (o del almacén de cabecera), descontando canastillas ya usadas en la venta. */
    const stockDelItem = (prestable: Prestable, item: PrestamoItem) => {
        let total = 0;
        if (item.almacenes && item.almacenes.length > 0) {
            item.almacenes.forEach((a) => {
                const s = prestable.stocks?.find((st) => Number(st.almacenes_prestables_id) === a.almacenes_prestables_id);
                total += s ? Number(s.cantidad_disponible || 0) : 0;
            });
        } else if (almacen_prestable_id) {
            const s = prestable.stocks?.find((st) => Number(st.almacenes_prestables_id) === almacen_prestable_id);
            total = s ? Number(s.cantidad_disponible || 0) : 0;
        }
        if (canastillasUsadasEnVenta && prestable.tipo === 'CANASTILLA') {
            total = Math.max(0, total - (canastillasUsadasEnVenta.get(Number(prestable.id)) || 0));
        }
        return total;
    };

    const nombreAlmacen = (id: number) => almacenes.find((a) => a.id === id)?.nombre || `Almacén #${id}`;

    const mostrarAlmacen = !!onEditAlmacenes && !esPrestamoProveedor;
    const mostrarStock = !!almacen_prestable_id;
    const columnas = 4 + (mostrarAlmacen ? 1 : 0) + (mostrarStock ? 1 : 0);

    // Filas: cada canastilla seguida de sus embases automáticos; luego embases sueltos y otros
    const filas = useMemo(() => {
        const vistas = new Set<string>();
        const out: { item: PrestamoItem; prestable: Prestable; variante: Variante; vinculados?: number }[] = [];
        items.forEach((item) => {
            const clave = `${item.prestable_id}-${item.isAutomaticEmbase === true ? 'auto' : 'manual'}`;
            if (vistas.has(clave)) return;
            const prestable = prestables.find((p) => Number(p.id) === item.prestable_id);
            if (!prestable) return;

            if (prestable.tipo === 'CANASTILLA') {
                const embases = items.filter((e) => {
                    const ep = prestables.find((p) => Number(p.id) === e.prestable_id);
                    return ep?.tipo === 'EMBASES' && e.isAutomaticEmbase === true && (ep as any).prestable_relacionado_id === prestable.id;
                });
                out.push({ item, prestable, variante: 'canastilla', vinculados: embases.length });
                vistas.add(`${item.prestable_id}-auto`);
                embases.forEach((e) => {
                    const ep = prestables.find((p) => Number(p.id) === e.prestable_id);
                    if (!ep) return;
                    out.push({ item: e, prestable: ep, variante: 'embase-vinculado' });
                    vistas.add(`${e.prestable_id}-auto`);
                });
            } else if (prestable.tipo === 'EMBASES' && !item.isAutomaticEmbase) {
                out.push({ item, prestable, variante: 'embase-suelto' });
                vistas.add(`${item.prestable_id}-manual`);
            } else if (prestable.tipo !== 'EMBASES') {
                out.push({ item, prestable, variante: 'otro' });
                vistas.add(`${item.prestable_id}-manual`);
            }
        });
        return out;
    }, [items, prestables]);

    const celdaAlmacen = (item: PrestamoItem, variante: Variante) => {
        const lista =
            item.almacenes && item.almacenes.length > 0
                ? item.almacenes
                : (item.almacenes_ids || []).map((id) => ({ almacenes_prestables_id: id, cantidad: item.cantidad }));
        const contenido =
            lista.length > 0 ? (
                <span className="flex flex-col gap-0.5">
                    {lista.map((a, i) => (
                        <span key={i} className="whitespace-nowrap">
                            {nombreAlmacen(a.almacenes_prestables_id)} <span className="text-slate-400 tabular-nums">· {n(a.cantidad)}</span>
                        </span>
                    ))}
                </span>
            ) : almacen_prestable_id ? (
                <span className="text-slate-500 dark:text-slate-400">{nombreAlmacen(almacen_prestable_id)}</span>
            ) : (
                <span className="text-rose-600 dark:text-rose-400">Sin almacén</span>
            );

        // El embase vinculado se reparte desde el modal de su canastilla
        if (variante === 'embase-vinculado') return <span className="text-[13px] text-slate-600 dark:text-slate-300">{contenido}</span>;

        return (
            <button
                type="button"
                onClick={() => onEditAlmacenes?.(item, items.indexOf(item))}
                title="Repartir entre almacenes"
                className="rounded-md border border-dashed border-slate-300 px-2 py-1 text-left text-[13px] text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
            >
                {contenido}
            </button>
        );
    };

    const celdaStock = (prestable: Prestable, item: PrestamoItem) => {
        const stock = stockDelItem(prestable, item);
        if (esPrestamoProveedor) {
            return (
                <>
                    <p className="text-slate-900 tabular-nums dark:text-slate-100">{n(stock)}</p>
                    <p className="text-[12px] text-slate-500 tabular-nums">Tras recibir {n(stock + item.cantidad)}</p>
                </>
            );
        }
        const resto = stock - item.cantidad;
        return (
            <>
                <p className="text-slate-900 tabular-nums dark:text-slate-100">{n(stock)}</p>
                <p className={`text-[12px] tabular-nums ${resto < 0 ? 'font-medium text-rose-600 dark:text-rose-400' : 'text-slate-500'}`}>
                    {resto < 0 ? `Faltan ${n(-resto)}` : `Quedan ${n(resto)}`}
                </p>
            </>
        );
    };

    return (
        <div className="flex flex-col gap-3">
            {/* Buscador */}
            <div className="relative" ref={contenedorRef}>
                {label && <label className="mb-1 block text-[13px] font-medium text-slate-600 dark:text-slate-300">{label}</label>}
                <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        placeholder={loading ? 'Cargando prestables…' : placeholder}
                        value={busqueda}
                        disabled={loading}
                        onChange={(e) => {
                            setBusqueda(e.target.value);
                            setAbierto(true);
                        }}
                        onFocus={() => setAbierto(true)}
                        onKeyDown={onKeyDown}
                        className="h-9 w-full rounded-md border border-slate-200 bg-white pr-3 pl-8 text-sm! text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                </div>

                {abierto && (
                    <div className="absolute top-full right-0 left-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                        {resultados.length === 0 ? (
                            <p className="px-3 py-2.5 text-[13px] text-slate-500 dark:text-slate-400">
                                {busqueda
                                    ? `Sin prestables${esPrestamoProveedor ? '' : ' con stock'} para “${busqueda}”`
                                    : esPrestamoProveedor
                                      ? 'No hay prestables activos'
                                      : 'No hay prestables con stock disponible'}
                            </p>
                        ) : (
                            resultados.map((p, i) => {
                                const v: Variante = p.tipo === 'CANASTILLA' ? 'canastilla' : p.tipo === 'EMBASES' ? 'embase-vinculado' : 'otro';
                                return (
                                    <button
                                        type="button"
                                        key={p.id}
                                        onMouseDown={(e) => e.preventDefault()}
                                        onMouseEnter={() => setActivo(i)}
                                        onClick={() => elegir(p)}
                                        className={`flex w-full items-center gap-3 px-3 py-2 text-left ${i === activo ? 'bg-slate-100 dark:bg-slate-800' : ''}`}
                                    >
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{p.nombre}</span>
                                            <span className="font-mono text-[12px] text-slate-500 dark:text-slate-400">{p.codigo}</span>
                                        </span>
                                        <span className={`shrink-0 rounded-full px-1.5 py-px text-[11px] font-medium ring-1 ring-inset ${PILL[v].clase}`}>
                                            {PILL[v].texto ?? p.tipo}
                                        </span>
                                        <span className="w-20 shrink-0 text-right text-[12px] text-slate-500 tabular-nums dark:text-slate-400">
                                            {n(getStockDisponibleTotal(p))} disp.
                                        </span>
                                        <Plus className="h-4 w-4 shrink-0 text-slate-400" />
                                    </button>
                                );
                            })
                        )}
                    </div>
                )}
            </div>

            {/* Tabla */}
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60">
                        <tr className="text-[12px] tracking-wider text-slate-500 uppercase dark:text-slate-400">
                            <th className="px-3 py-2 text-left font-medium">Prestable</th>
                            <th className="px-3 py-2 text-left font-medium">Tipo</th>
                            <th className="px-3 py-2 text-center font-medium">Cantidad</th>
                            {mostrarAlmacen && <th className="px-3 py-2 text-left font-medium">Almacén</th>}
                            {mostrarStock && <th className="px-3 py-2 text-right font-medium">Disponible</th>}
                            <th className="w-10 px-2 py-2" />
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filas.length === 0 ? (
                            <tr>
                                <td colSpan={columnas} className="px-3 py-10 text-center">
                                    <div className="flex flex-col items-center gap-2 text-[13px] text-slate-500 dark:text-slate-400">
                                        <PackageOpen className="h-5 w-5 text-slate-400" />
                                        {emptyMessage}
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            filas.map(({ item, prestable, variante, vinculados }) => {
                                const sub = variante === 'embase-vinculado';
                                return (
                                    <tr
                                        key={`${variante}-${item.prestable_id}-${items.indexOf(item)}`}
                                        className={sub ? 'bg-slate-50/60 dark:bg-slate-800/20' : ''}
                                    >
                                        <td className="px-3 py-2">
                                            <div className={`flex items-start gap-1.5 ${sub ? 'pl-4' : ''}`}>
                                                {sub && <CornerDownRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />}
                                                <div className="min-w-0">
                                                    <p className="font-medium text-slate-900 dark:text-slate-100">{prestable.nombre}</p>
                                                    <p className="font-mono text-[12px] text-slate-500 dark:text-slate-400">
                                                        {prestable.codigo}
                                                        {variante === 'canastilla' && !!vinculados && (
                                                            <span className="ml-2 font-sans">
                                                                + {vinculados} embase{vinculados === 1 ? '' : 's'}
                                                            </span>
                                                        )}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-3 py-2">
                                            <span
                                                className={`inline-flex rounded-full px-1.5 py-px text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${PILL[variante].clase}`}
                                            >
                                                {PILL[variante].texto ?? prestable.tipo}
                                            </span>
                                        </td>
                                        <td className="px-3 py-2 text-center">
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                value={item.cantidad}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    if (val === '' || /^\d+$/.test(val)) onUpdateCantidad?.(items.indexOf(item), val === '' ? 0 : parseInt(val));
                                                }}
                                                onFocus={(e) => e.target.select()}
                                                className="h-8 w-20 rounded-md border border-slate-200 bg-white px-2 text-center text-sm! font-medium text-slate-900 tabular-nums focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                            />
                                        </td>
                                        {mostrarAlmacen && <td className="px-3 py-2">{celdaAlmacen(item, variante)}</td>}
                                        {mostrarStock && <td className="px-3 py-2 text-right whitespace-nowrap">{celdaStock(prestable, item)}</td>}
                                        <td className="px-2 py-2 text-right">
                                            <button
                                                type="button"
                                                onClick={() => onDeleteItem(item.prestable_id)}
                                                title={variante === 'canastilla' && vinculados ? 'Quitar (incluye sus embases)' : 'Quitar'}
                                                className="rounded-md p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
