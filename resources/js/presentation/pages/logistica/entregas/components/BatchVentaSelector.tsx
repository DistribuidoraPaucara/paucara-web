import type { VentaConDetalles } from '@/domain/entities/entregas';
import type { Id } from '@/domain/entities/shared';
import { ChevronRight, Loader2, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface BatchVentaSelectorProps {
    ventas: VentaConDetalles[];
    selectedIds: Id[];
    ventasAsignadas?: Id[]; // Edición: ventas que ya pertenecen a la entrega
    onToggleVenta: (ventaId: Id) => void;
    onSelectAll: (ventaIds: Id[]) => void;
    onClearSelection: () => void;
    onSearchResultsChange?: (resultados: VentaConDetalles[]) => void;
}

type TipoFecha = 'created_at' | 'fecha_entrega_comprometida';
interface Filtros {
    q: string;
    fechaDesde: string;
    fechaHasta: string;
    tipoFecha: TipoFecha;
    hora: string;
}

const FILTROS_VACIOS: Filtros = { q: '', fechaDesde: '', fechaHasta: '', tipoFecha: 'fecha_entrega_comprometida', hora: '' };

const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const INPUT =
    'h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-sm! text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
const BTN_SEC =
    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const CHIP = (activo: boolean) =>
    `inline-flex h-7 items-center rounded-md px-2.5 text-[13px] font-medium transition ${
        activo
            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

/** YYYY-MM-DD local (sin corrimiento UTC). */
const ymd = (offset = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fechaDia = (v?: string | null) => {
    if (!v) return null;
    const [y, m, d] = v.slice(0, 10).split('-').map(Number);
    return y && m && d ? new Date(y, m - 1, d) : null;
};
const fechaCorta = (v?: string | null) => fechaDia(v)?.toLocaleDateString('es-BO', { weekday: 'short', day: 'numeric', month: 'short' }) ?? '—';
const bs = (n: number) => `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pesoDe = (v: VentaConDetalles) => Number(v.peso_total_estimado) || Number(v.peso_estimado) || 0;

const HORAS = { manana: [8, 9, 10, 11], tarde: [14, 15, 16, 17] };

function Casilla({ estado }: { estado: 'on' | 'off' | 'mixto' }) {
    return (
        <span
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] leading-none ${
                estado === 'off'
                    ? 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'
                    : 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
            }`}
            aria-hidden
        >
            {estado === 'on' ? '✓' : estado === 'mixto' ? '–' : ''}
        </span>
    );
}

export default function BatchVentaSelector({
    ventas,
    selectedIds,
    ventasAsignadas = [],
    onToggleVenta,
    onSelectAll,
    onClearSelection,
    onSearchResultsChange,
}: BatchVentaSelectorProps) {
    const [filtros, setFiltros] = useState<Filtros>(FILTROS_VACIOS);
    const [panelAbierto, setPanelAbierto] = useState(false);
    const [isSearching, setIsSearching] = useState(false);
    const [searchError, setSearchError] = useState<string | null>(null);
    const [searchResults, setSearchResults] = useState<VentaConDetalles[]>([]);
    const [hasSearched, setHasSearched] = useState(false);
    const [colapsadas, setColapsadas] = useState<Set<string>>(new Set());
    const filtrosRef = useRef(filtros);
    filtrosRef.current = filtros;

    const hayFiltros = (f: Filtros) => !!(f.q.trim() || f.fechaDesde || f.fechaHasta || f.hora);

    /** Busca con los filtros actuales más los cambios indicados (evita leer estado viejo). */
    const buscar = useCallback(async (cambios: Partial<Filtros> = {}) => {
        const f = { ...filtrosRef.current, ...cambios };
        setFiltros(f);
        if (!hayFiltros(f)) {
            setSearchResults([]);
            setHasSearched(false);
            return;
        }
        setIsSearching(true);
        setSearchError(null);
        try {
            const params = new URLSearchParams();
            if (f.q.trim()) params.append('q', f.q.trim());
            if (f.fechaDesde) params.append('fecha_desde', f.fechaDesde);
            if (f.fechaHasta) params.append('fecha_hasta', f.fechaHasta);
            if (f.tipoFecha === 'created_at') params.append('tipo_fecha', 'created_at');
            if (f.hora) params.append('hora', f.hora);
            params.append('page', '1');
            const response = await fetch(`/logistica/entregas/ventas/search?${params.toString()}`, { headers: { Accept: 'application/json' } });
            if (!response.ok) throw new Error('No se pudo buscar ventas');
            const data = await response.json();
            setSearchResults(Array.isArray(data.data) ? data.data : []);
            setHasSearched(true);
        } catch (error) {
            setSearchError(error instanceof Error ? error.message : 'Error desconocido');
            setSearchResults([]);
        } finally {
            setIsSearching(false);
        }
    }, []);

    const limpiar = () => {
        setFiltros(FILTROS_VACIOS);
        setSearchResults([]);
        setHasSearched(false);
        setSearchError(null);
    };

    useEffect(() => {
        if (hasSearched && searchResults.length > 0) onSearchResultsChange?.(searchResults);
    }, [searchResults, hasSearched, onSearchResultsChange]);

    const lista = hasSearched ? searchResults : ventas;

    const grupos = useMemo(() => {
        const mapa = new Map<string, VentaConDetalles[]>();
        lista.forEach((v) => {
            const k = v.cliente?.localidad?.nombre || 'Sin localidad';
            if (!mapa.has(k)) mapa.set(k, []);
            mapa.get(k)!.push(v);
        });
        return Array.from(mapa.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([nombre, items]) => ({ nombre, items }));
    }, [lista]);

    const seleccion = useMemo(() => new Set(selectedIds), [selectedIds]);
    const asignadas = useMemo(() => new Set(ventasAsignadas), [ventasAsignadas]);

    const alternarGrupo = (items: VentaConDetalles[]) => {
        const todas = items.every((v) => seleccion.has(v.id));
        items.forEach((v) => {
            if (todas ? seleccion.has(v.id) : !seleccion.has(v.id)) onToggleVenta(v.id);
        });
    };

    const alternarColapso = (nombre: string) =>
        setColapsadas((prev) => {
            const n = new Set(prev);
            if (n.has(nombre)) n.delete(nombre);
            else n.add(nombre);
            return n;
        });

    const diaActivo = (offset: number) => filtros.fechaDesde === ymd(offset) && filtros.fechaHasta === ymd(offset);
    const nFiltrosPanel = (filtros.fechaDesde || filtros.fechaHasta ? 1 : 0) + (filtros.hora ? 1 : 0);
    const enLista = lista.filter((v) => seleccion.has(v.id)).length;

    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            {/* Encabezado + búsqueda */}
            <div className="space-y-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Ventas disponibles</p>
                    <span className="text-[13px] text-slate-500 dark:text-slate-400">
                        {lista.length} {hasSearched ? 'encontradas' : 'pendientes de entrega'}
                        {enLista > 0 && ` · ${enLista} marcadas`}
                    </span>
                </div>
                <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        buscar();
                    }}
                >
                    <div className="relative min-w-0 flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            value={filtros.q}
                            onChange={(e) => setFiltros((f) => ({ ...f, q: e.target.value }))}
                            placeholder="ID, número, cliente, teléfono, NIT o localidad…"
                            disabled={isSearching}
                            className={`${INPUT} pl-8`}
                        />
                    </div>
                    <button type="submit" className={BTN_SEC} disabled={isSearching || !hayFiltros(filtros)}>
                        {isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                        Buscar
                    </button>
                    <button
                        type="button"
                        className={`${BTN_SEC} ${panelAbierto ? 'bg-slate-100 dark:bg-slate-800' : ''}`}
                        onClick={() => setPanelAbierto((v) => !v)}
                        aria-expanded={panelAbierto}
                    >
                        <SlidersHorizontal className="h-4 w-4" />
                        <span className="hidden sm:inline">Fecha y hora</span>
                        {nFiltrosPanel > 0 && (
                            <span className="rounded-full bg-slate-900 px-1.5 text-[11px] text-white dark:bg-slate-100 dark:text-slate-900">
                                {nFiltrosPanel}
                            </span>
                        )}
                    </button>
                </form>

                {/* Fechas rápidas siempre visibles */}
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[13px] text-slate-500 dark:text-slate-400">
                        {filtros.tipoFecha === 'created_at' ? 'Creadas:' : 'Entrega comprometida:'}
                    </span>
                    {[
                        { label: 'Ayer', offset: -1 },
                        { label: 'Hoy', offset: 0 },
                        { label: 'Mañana', offset: 1 },
                    ].map(({ label, offset }) => (
                        <button
                            key={label}
                            type="button"
                            className={CHIP(diaActivo(offset))}
                            onClick={() =>
                                diaActivo(offset) ? buscar({ fechaDesde: '', fechaHasta: '' }) : buscar({ fechaDesde: ymd(offset), fechaHasta: ymd(offset) })
                            }
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {panelAbierto && (
                    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-800/40">
                        <div className="flex flex-wrap items-end gap-3">
                            <div>
                                <p className={`${EYEBROW} mb-1`}>Tipo de fecha</p>
                                <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                                    {(
                                        [
                                            ['fecha_entrega_comprometida', 'Entrega comprometida'],
                                            ['created_at', 'Creación'],
                                        ] as const
                                    ).map(([valor, label]) => (
                                        <button
                                            key={valor}
                                            type="button"
                                            onClick={() => (hayFiltros(filtros) ? buscar({ tipoFecha: valor }) : setFiltros((f) => ({ ...f, tipoFecha: valor })))}
                                            className={`rounded px-2.5 py-1 text-[13px] font-medium transition ${
                                                filtros.tipoFecha === valor
                                                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <label className="block">
                                <span className={`${EYEBROW} mb-1 block`}>Desde</span>
                                <input
                                    type="date"
                                    value={filtros.fechaDesde}
                                    onChange={(e) => setFiltros((f) => ({ ...f, fechaDesde: e.target.value }))}
                                    className={`${INPUT} w-40`}
                                />
                            </label>
                            <label className="block">
                                <span className={`${EYEBROW} mb-1 block`}>Hasta</span>
                                <input
                                    type="date"
                                    value={filtros.fechaHasta}
                                    onChange={(e) => setFiltros((f) => ({ ...f, fechaHasta: e.target.value }))}
                                    className={`${INPUT} w-40`}
                                />
                            </label>
                            <button type="button" className={BTN_SEC} onClick={() => buscar()} disabled={isSearching || !hayFiltros(filtros)}>
                                Aplicar
                            </button>
                        </div>
                        <div>
                            <p className={`${EYEBROW} mb-1`}>Hora comprometida</p>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[12px] text-slate-500">Mañana</span>
                                {HORAS.manana.map((h) => {
                                    const v = `${String(h).padStart(2, '0')}:00`;
                                    return (
                                        <button key={v} type="button" className={CHIP(filtros.hora === v)} onClick={() => buscar({ hora: filtros.hora === v ? '' : v })}>
                                            {v}
                                        </button>
                                    );
                                })}
                                <span className="ml-2 text-[12px] text-slate-500">Tarde</span>
                                {HORAS.tarde.map((h) => {
                                    const v = `${String(h).padStart(2, '0')}:00`;
                                    return (
                                        <button key={v} type="button" className={CHIP(filtros.hora === v)} onClick={() => buscar({ hora: filtros.hora === v ? '' : v })}>
                                            {v}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                )}

                {(hasSearched || searchError) && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
                        {searchError ? (
                            <span className="text-rose-600 dark:text-rose-400">{searchError}</span>
                        ) : (
                            <span className="text-slate-600 dark:text-slate-300">
                                {searchResults.length} resultado{searchResults.length === 1 ? '' : 's'}
                            </span>
                        )}
                        {filtros.q.trim() && <FiltroChip texto={`“${filtros.q.trim()}”`} onQuitar={() => buscar({ q: '' })} />}
                        {(filtros.fechaDesde || filtros.fechaHasta) && (
                            <FiltroChip
                                texto={`${filtros.tipoFecha === 'created_at' ? 'Creación' : 'Entrega'}: ${filtros.fechaDesde ? fechaCorta(filtros.fechaDesde) : '…'}${
                                    filtros.fechaHasta && filtros.fechaHasta !== filtros.fechaDesde ? ` → ${fechaCorta(filtros.fechaHasta)}` : ''
                                }`}
                                onQuitar={() => buscar({ fechaDesde: '', fechaHasta: '' })}
                            />
                        )}
                        {filtros.hora && <FiltroChip texto={`Hora ${filtros.hora}`} onQuitar={() => buscar({ hora: '' })} />}
                        <button type="button" onClick={limpiar} className="ml-1 font-medium text-slate-600 hover:text-slate-900 hover:underline dark:text-slate-300">
                            Ver todas
                        </button>
                    </div>
                )}
            </div>

            {/* Tabla agrupada por localidad */}
            {grupos.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    {hasSearched ? 'Ninguna venta coincide con la búsqueda.' : 'No hay ventas pendientes de entrega.'}
                </p>
            ) : (
                <div className="max-h-[60vh] overflow-auto">
                    <table className="w-full text-sm">
                        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800">
                            <tr className="text-[12px] tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                <th className="w-9 px-3 py-2" />
                                <th className="px-3 py-2 text-left font-medium">Venta</th>
                                <th className="px-3 py-2 text-left font-medium">Cliente</th>
                                <th className="px-3 py-2 text-left font-medium">Entrega comprometida</th>
                                <th className="px-3 py-2 text-right font-medium">Peso</th>
                                <th className="px-3 py-2 text-right font-medium">Monto</th>
                            </tr>
                        </thead>
                        <tbody>
                            {grupos.map(({ nombre, items }) => {
                                const marcadas = items.filter((v) => seleccion.has(v.id)).length;
                                const colapsada = colapsadas.has(nombre);
                                return (
                                    <React.Fragment key={nombre}>
                                        <tr className="border-y border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40">
                                            <td className="px-3 py-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => alternarGrupo(items)}
                                                    title={marcadas === items.length ? 'Quitar todas las de esta localidad' : 'Marcar todas las de esta localidad'}
                                                    className="flex"
                                                >
                                                    <Casilla estado={marcadas === 0 ? 'off' : marcadas === items.length ? 'on' : 'mixto'} />
                                                </button>
                                            </td>
                                            <td colSpan={5} className="px-3 py-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => alternarColapso(nombre)}
                                                    className="flex w-full items-center gap-1.5 text-left text-[13px] font-medium text-slate-700 dark:text-slate-200"
                                                >
                                                    <ChevronRight className={`h-3.5 w-3.5 text-slate-400 transition-transform ${colapsada ? '' : 'rotate-90'}`} />
                                                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                                    {nombre}
                                                    <span className="font-normal text-slate-500">
                                                        · {items.length} venta{items.length === 1 ? '' : 's'}
                                                        {marcadas > 0 && ` · ${marcadas} marcada${marcadas === 1 ? '' : 's'}`}
                                                    </span>
                                                </button>
                                            </td>
                                        </tr>
                                        {!colapsada &&
                                            items.map((v) => {
                                                const sel = seleccion.has(v.id);
                                                const yaAsignada = asignadas.has(v.id);
                                                return (
                                                    <tr
                                                        key={v.id}
                                                        onClick={() => onToggleVenta(v.id)}
                                                        className={`cursor-pointer border-b border-slate-100 transition-colors last:border-0 dark:border-slate-800 ${
                                                            sel ? 'bg-slate-100/80 dark:bg-slate-800/70' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                                        }`}
                                                    >
                                                        <td className="px-3 py-2 align-top">
                                                            <Casilla estado={sel ? 'on' : 'off'} />
                                                        </td>
                                                        <td className="px-3 py-2 align-top whitespace-nowrap">
                                                            <span className="font-medium text-slate-900 dark:text-slate-100">#{v.id}</span>
                                                            {yaAsignada && <span className="ml-1.5 text-[11px] font-medium text-slate-500">en la entrega</span>}
                                                            {v.numero_venta && <p className="font-mono text-[12px] text-slate-500 dark:text-slate-400">{v.numero_venta}</p>}
                                                        </td>
                                                        <td className="max-w-[240px] px-3 py-2 align-top">
                                                            <p className="truncate text-slate-800 dark:text-slate-200" title={v.cliente?.nombre}>
                                                                {v.cliente?.nombre}
                                                            </p>
                                                            {v.estado_logistico?.nombre && (
                                                                <p className="flex items-center gap-1 text-[12px] text-slate-500 dark:text-slate-400">
                                                                    <span
                                                                        className="h-1.5 w-1.5 rounded-full"
                                                                        style={{ backgroundColor: v.estado_logistico.color || '#94a3b8' }}
                                                                    />
                                                                    {v.estado_logistico.nombre}
                                                                </p>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2 align-top text-[13px] whitespace-nowrap text-slate-700 dark:text-slate-300">
                                                            {v.fecha_entrega_comprometida ? fechaCorta(v.fecha_entrega_comprometida) : <span className="text-slate-400">—</span>}
                                                            {v.hora_entrega_comprometida && (
                                                                <span className="ml-1 text-slate-500">{String(v.hora_entrega_comprometida).slice(0, 5)}</span>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2 text-right align-top whitespace-nowrap text-slate-600 tabular-nums dark:text-slate-300">
                                                            {pesoDe(v).toLocaleString('es-BO', { maximumFractionDigits: 1 })} kg
                                                            {v.cantidad_items != null && <p className="text-[12px] text-slate-400">{v.cantidad_items} ítems</p>}
                                                        </td>
                                                        <td className="px-3 py-2 text-right align-top font-medium whitespace-nowrap text-slate-900 tabular-nums dark:text-slate-100">
                                                            {bs(Number(v.subtotal) || 0)}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                    </React.Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            <div className="flex items-center gap-3 border-t border-slate-200 px-4 py-2 text-[13px] dark:border-slate-800">
                <button
                    type="button"
                    onClick={() => onSelectAll(lista.map((v) => v.id))}
                    disabled={lista.length === 0}
                    className="font-medium text-slate-700 hover:text-slate-900 hover:underline disabled:opacity-40 dark:text-slate-300"
                >
                    Marcar todas
                </button>
                <button
                    type="button"
                    onClick={onClearSelection}
                    disabled={selectedIds.length === 0}
                    className="font-medium text-slate-500 hover:text-slate-900 hover:underline disabled:opacity-40 dark:text-slate-400"
                >
                    Quitar selección
                </button>
            </div>
        </div>
    );
}

function FiltroChip({ texto, onQuitar }: { texto: string; onQuitar: () => void }) {
    return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pr-1 pl-2.5 text-[12px] text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {texto}
            <button type="button" onClick={onQuitar} className="rounded-full p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700" title="Quitar filtro">
                <X className="h-3 w-3" />
            </button>
        </span>
    );
}
