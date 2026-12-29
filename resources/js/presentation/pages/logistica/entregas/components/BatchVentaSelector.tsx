import type { VentaConDetalles } from '@/domain/entities/entregas';
import type { Id } from '@/domain/entities/shared';
import { ChevronRight, Loader2, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { localidadDe } from '../utils-localidad';
import VentaIdLink from './VentaIdLink';

interface BatchVentaSelectorProps {
    ventas: VentaConDetalles[];
    /** `ventas` trae solo las de hoy: el filtro empieza en "Hoy" */
    soloHoy?: boolean;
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
    atrasadas: boolean;
}

const FILTROS_VACIOS: Filtros = { q: '', fechaDesde: '', fechaHasta: '', tipoFecha: 'fecha_entrega_comprometida', hora: '', atrasadas: false };

const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const INPUT =
    'h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-sm! text-slate-900 placeholder:text-slate-400 focus:border-blue-300 focus:ring-2 focus:ring-blue-500/20 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
const BTN_SEC =
    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/30 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const CHIP = (activo: boolean) =>
    `inline-flex h-7 items-center rounded-md px-2.5 text-[13px] font-medium transition ${
        activo
            ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25 dark:from-blue-500 dark:to-indigo-500'
            : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-500/30 dark:hover:bg-blue-500/10 dark:hover:text-blue-300'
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
// Semáforo de la entrega comprometida: rojo = atrasada, ámbar = hoy, cielo = mañana, gris = después
const tonoComprometida = (v?: string | null) => {
    const f = fechaDia(v);
    if (!f) return '';
    const hoy = new Date();
    const dias = Math.round((f.getTime() - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime()) / 86400000);
    if (dias < 0) return 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30';
    if (dias === 0) return 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30';
    if (dias === 1) return 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30';
    return 'bg-slate-100 text-slate-600 ring-slate-500/15 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40';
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
                    : 'border-blue-600 bg-blue-600 text-white dark:border-blue-400 dark:bg-blue-500 dark:text-white'
            }`}
            aria-hidden
        >
            {estado === 'on' ? '✓' : estado === 'mixto' ? '–' : ''}
        </span>
    );
}

export default function BatchVentaSelector({
    ventas,
    soloHoy = false,
    selectedIds,
    ventasAsignadas = [],
    onToggleVenta,
    onSelectAll,
    onClearSelection,
    onSearchResultsChange,
}: BatchVentaSelectorProps) {
    // Filtros con los que el servidor ya envió `ventas`
    const [iniciales] = useState<Filtros>(() => (soloHoy ? { ...FILTROS_VACIOS, fechaDesde: ymd(), fechaHasta: ymd() } : FILTROS_VACIOS));
    const [filtros, setFiltros] = useState<Filtros>(iniciales);
    const [panelAbierto, setPanelAbierto] = useState(false);
    const [isSearching, setIsSearching] = useState(false);
    const [searchError, setSearchError] = useState<string | null>(null);
    const [searchResults, setSearchResults] = useState<VentaConDetalles[]>([]);
    const [hasSearched, setHasSearched] = useState(false);
    const [totalServidor, setTotalServidor] = useState(0);
    const [localidades, setLocalidades] = useState<string[]>([]);
    const [colapsadas, setColapsadas] = useState<Set<string>>(new Set());
    const filtrosRef = useRef(filtros);
    filtrosRef.current = filtros;
    const consultaRef = useRef(0);

    const sonIniciales = useCallback((f: Filtros) => JSON.stringify({ ...iniciales, ...f, q: f.q.trim() }) === JSON.stringify(iniciales), [iniciales]);
    const hayFiltros = (f: Filtros) => !!(f.q.trim() || f.fechaDesde || f.fechaHasta || f.hora || f.atrasadas);

    /** Busca con los filtros actuales más los cambios indicados (evita leer estado viejo). */
    const buscar = useCallback(async (cambios: Partial<Filtros> = {}) => {
        const f = { ...filtrosRef.current, ...cambios };
        const consulta = ++consultaRef.current;
        setFiltros(f);
        setSearchError(null);
        if (sonIniciales(f)) {
            setSearchResults([]);
            setHasSearched(false);
            setIsSearching(false);
            return;
        }
        setIsSearching(true);
        try {
            const params = new URLSearchParams();
            if (f.q.trim()) params.append('q', f.q.trim());
            if (f.fechaDesde) params.append('fecha_desde', f.fechaDesde);
            if (f.fechaHasta) params.append('fecha_hasta', f.fechaHasta);
            if (f.tipoFecha === 'created_at') params.append('tipo_fecha', 'created_at');
            if (f.hora) params.append('hora', f.hora);
            if (f.atrasadas) params.append('atrasadas', '1');
            params.append('page', '1');
            const response = await fetch(`/logistica/entregas/ventas/search?${params.toString()}`, { headers: { Accept: 'application/json' } });
            if (!response.ok) throw new Error('No se pudo buscar ventas');
            const data = await response.json();
            if (consulta !== consultaRef.current) return; // Llegó tarde: ya hay otra búsqueda
            setSearchResults(Array.isArray(data.data) ? data.data : []);
            setTotalServidor(Number(data.pagination?.total) || 0);
            setHasSearched(true);
        } catch (error) {
            if (consulta !== consultaRef.current) return;
            setSearchError(error instanceof Error ? error.message : 'Error desconocido');
            setSearchResults([]);
        } finally {
            if (consulta === consultaRef.current) setIsSearching(false);
        }
    }, [sonIniciales]);

    // Al escribir se busca en todos los días, salvo que se haya elegido otra fecha
    const buscarTexto = () => {
        const { q, ...resto } = filtrosRef.current;
        buscar(q.trim() && sonIniciales({ ...resto, q: '' }) ? { fechaDesde: '', fechaHasta: '' } : {});
    };

    const limpiar = () => {
        setLocalidades([]);
        buscar(iniciales);
    };

    useEffect(() => {
        if (hasSearched && searchResults.length > 0) onSearchResultsChange?.(searchResults);
    }, [searchResults, hasSearched, onSearchResultsChange]);

    const cargadas = hasSearched ? searchResults : ventas;

    // Localidades presentes en lo cargado, con su cantidad de ventas
    const opcionesLocalidad = useMemo(() => {
        const conteo = new Map<string, number>();
        cargadas.forEach((v) => conteo.set(localidadDe(v), (conteo.get(localidadDe(v)) ?? 0) + 1));
        return [...conteo.entries()].sort(([a], [b]) => a.localeCompare(b, 'es'));
    }, [cargadas]);

    // Si una búsqueda nueva no trae ninguna de las elegidas, no se filtra
    const lista = useMemo(() => {
        const elegidas = cargadas.filter((v) => localidades.includes(localidadDe(v)));
        return elegidas.length > 0 ? elegidas : cargadas;
    }, [cargadas, localidades]);
    const localidadesActivas = lista.length < cargadas.length ? localidades : [];
    const alternarLocalidad = (nombre: string) =>
        setLocalidades(localidadesActivas.includes(nombre) ? localidadesActivas.filter((l) => l !== nombre) : [...localidadesActivas, nombre]);

    const grupos = useMemo(() => {
        const mapa = new Map<string, VentaConDetalles[]>();
        lista.forEach((v) => {
            const k = localidadDe(v);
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
    const nFiltrosPanel = sonIniciales(filtros) ? 0 : (filtros.fechaDesde || filtros.fechaHasta ? 1 : 0) + (filtros.hora ? 1 : 0);
    const enLista = lista.filter((v) => seleccion.has(v.id)).length;

    return (
        <div className="overflow-hidden rounded-xl border border-t-2 border-slate-200 border-t-blue-500 bg-white dark:border-slate-800 dark:border-t-blue-500 dark:bg-slate-900">
            {/* Encabezado + búsqueda */}
            <div className="space-y-3 border-b border-blue-100 bg-blue-50/40 px-4 py-3 dark:border-slate-800 dark:bg-white/[0.02]">
                <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Ventas disponibles</p>
                    <span className="text-[13px] text-slate-500 dark:text-slate-400">
                        {lista.length} {hasSearched ? 'encontradas' : soloHoy ? 'para hoy' : 'pendientes de entrega'}
                        {enLista > 0 && ` · ${enLista} marcadas`}
                    </span>
                </div>
                <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        buscarTexto();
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
                    <button type="submit" className={BTN_SEC} disabled={isSearching || !filtros.q.trim()}>
                        {isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                        Buscar
                    </button>
                    <button
                        type="button"
                        className={`${BTN_SEC} ${panelAbierto ? 'bg-blue-50 dark:bg-blue-500/10' : ''}`}
                        onClick={() => setPanelAbierto((v) => !v)}
                        aria-expanded={panelAbierto}
                    >
                        <SlidersHorizontal className="h-4 w-4" />
                        <span className="hidden sm:inline">Fecha y hora</span>
                        {nFiltrosPanel > 0 && (
                            <span className="rounded-full bg-blue-600 px-1.5 text-[11px] text-white dark:bg-blue-500 dark:text-white">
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
                                diaActivo(offset)
                                    ? buscar({ fechaDesde: '', fechaHasta: '' })
                                    : buscar({ fechaDesde: ymd(offset), fechaHasta: ymd(offset), atrasadas: false })
                            }
                        >
                            {label}
                        </button>
                    ))}
                    <button
                        type="button"
                        className={CHIP(filtros.atrasadas)}
                        title="Debían entregarse antes de hoy, o no tienen fecha y son de días anteriores"
                        onClick={() => buscar({ fechaDesde: '', fechaHasta: '', atrasadas: !filtros.atrasadas })}
                    >
                        Atrasadas
                    </button>
                    <button
                        type="button"
                        className={CHIP(!filtros.fechaDesde && !filtros.fechaHasta && !filtros.atrasadas)}
                        title="Todas las pendientes, de cualquier día"
                        onClick={() => buscar({ fechaDesde: '', fechaHasta: '', atrasadas: false })}
                    >
                        Todas
                    </button>
                </div>

                {opcionesLocalidad.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por localidad">
                        <span className="mr-1 text-[13px] text-slate-500 dark:text-slate-400">Localidad:</span>
                        <button
                            type="button"
                            className={CHIP(localidadesActivas.length === 0)}
                            aria-pressed={localidadesActivas.length === 0}
                            onClick={() => setLocalidades([])}
                        >
                            Todas
                        </button>
                        {opcionesLocalidad.map(([nombre, n]) => (
                            <button
                                key={nombre}
                                type="button"
                                className={CHIP(localidadesActivas.includes(nombre))}
                                aria-pressed={localidadesActivas.includes(nombre)}
                                onClick={() => alternarLocalidad(nombre)}
                            >
                                {nombre} <span className="ml-1.5 tabular-nums opacity-70">{n}</span>
                            </button>
                        ))}
                    </div>
                )}

                {panelAbierto && (
                    <div className="space-y-3 rounded-lg border border-blue-100 bg-blue-50/40 p-3 dark:border-slate-800 dark:bg-white/[0.02]">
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
                                            onClick={() =>
                                                hayFiltros(filtros) ? buscar({ tipoFecha: valor }) : setFiltros((f) => ({ ...f, tipoFecha: valor }))
                                            }
                                            className={`rounded px-2.5 py-1 text-[13px] font-medium transition ${
                                                filtros.tipoFecha === valor
                                                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25 dark:from-blue-500 dark:to-indigo-500'
                                                    : 'text-slate-600 hover:text-blue-700 dark:text-slate-300'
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
                                        <button
                                            key={v}
                                            type="button"
                                            className={CHIP(filtros.hora === v)}
                                            onClick={() => buscar({ hora: filtros.hora === v ? '' : v })}
                                        >
                                            {v}
                                        </button>
                                    );
                                })}
                                <span className="ml-2 text-[12px] text-slate-500">Tarde</span>
                                {HORAS.tarde.map((h) => {
                                    const v = `${String(h).padStart(2, '0')}:00`;
                                    return (
                                        <button
                                            key={v}
                                            type="button"
                                            className={CHIP(filtros.hora === v)}
                                            onClick={() => buscar({ hora: filtros.hora === v ? '' : v })}
                                        >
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
                                {totalServidor > searchResults.length && ` de ${totalServidor}: usa más filtros para ver el resto`}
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
                        {filtros.atrasadas && <FiltroChip texto="Atrasadas" onQuitar={() => buscar({ atrasadas: false })} />}
                        {filtros.hora && <FiltroChip texto={`Hora ${filtros.hora}`} onQuitar={() => buscar({ hora: '' })} />}
                        {(soloHoy || hayFiltros(filtros)) && (
                            <button
                                type="button"
                                onClick={limpiar}
                                className="ml-1 font-medium text-slate-600 hover:text-slate-900 hover:underline dark:text-slate-300"
                            >
                                {soloHoy ? 'Volver a hoy' : 'Ver todas'}
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* Tabla agrupada por localidad */}
            {grupos.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    {hasSearched ? 'Ninguna venta coincide con la búsqueda.' : soloHoy ? 'No hay ventas para entregar hoy.' : 'No hay ventas pendientes de entrega.'}
                </p>
            ) : (
                <div className="max-h-[60vh] overflow-auto">
                    <table className="w-full text-sm">
                        <thead className="sticky top-0 z-10 border-b border-blue-100 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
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
                                        <tr className="border-y border-slate-100 bg-blue-50/60 dark:border-slate-800 dark:bg-slate-800/30">
                                            <td className="px-3 py-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => alternarGrupo(items)}
                                                    title={
                                                        marcadas === items.length
                                                            ? 'Quitar todas las de esta localidad'
                                                            : 'Marcar todas las de esta localidad'
                                                    }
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
                                                    <ChevronRight
                                                        className={`h-3.5 w-3.5 text-slate-400 transition-transform ${colapsada ? '' : 'rotate-90'}`}
                                                    />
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
                                                            sel
                                                                ? 'bg-blue-50/70 shadow-[inset_3px_0_0_0_#3b82f6] dark:bg-blue-500/10'
                                                                : 'hover:bg-blue-50/50 dark:hover:bg-slate-800/40'
                                                        }`}
                                                    >
                                                        <td className="px-3 py-2 align-top">
                                                            <Casilla estado={sel ? 'on' : 'off'} />
                                                        </td>
                                                        <td className="px-3 py-2 align-top whitespace-nowrap">
                                                            <VentaIdLink id={v.id} />
                                                            {yaAsignada && (
                                                                <span className="ml-1.5 inline-flex items-center rounded-full bg-violet-50 px-1.5 text-[11px] font-medium text-violet-700 ring-1 ring-violet-600/20 ring-inset dark:bg-violet-500/10 dark:text-violet-300">
                                                                    en la entrega
                                                                </span>
                                                            )}
                                                            {v.numero_venta && (
                                                                <p className="font-mono text-[12px] text-slate-500 dark:text-slate-400">
                                                                    {v.numero_venta}
                                                                </p>
                                                            )}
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
                                                            {v.fecha_entrega_comprometida ? (
                                                                <span
                                                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium ring-1 ring-inset ${tonoComprometida(v.fecha_entrega_comprometida)}`}
                                                                >
                                                                    {fechaCorta(v.fecha_entrega_comprometida)}
                                                                    {v.hora_entrega_comprometida && (
                                                                        <span className="font-mono opacity-80">
                                                                            {String(v.hora_entrega_comprometida).slice(0, 5)}
                                                                        </span>
                                                                    )}
                                                                </span>
                                                            ) : (
                                                                <span className="text-slate-400">—</span>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2 text-right align-top whitespace-nowrap text-slate-600 tabular-nums dark:text-slate-300">
                                                            {pesoDe(v).toLocaleString('es-BO', { maximumFractionDigits: 1 })} kg
                                                            {v.cantidad_items != null && (
                                                                <p className="text-[12px] text-slate-400">{v.cantidad_items} ítems</p>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2 text-right align-top font-mono font-medium tracking-tight whitespace-nowrap text-slate-900 tabular-nums dark:text-slate-100">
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
                    className="font-medium text-blue-700 hover:text-blue-800 hover:underline disabled:opacity-40 dark:text-blue-300"
                >
                    {localidadesActivas.length > 0 ? 'Marcar las de esta vista' : 'Marcar todas'}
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
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 py-0.5 pr-1 pl-2.5 text-[12px] text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
            {texto}
            <button type="button" onClick={onQuitar} className="rounded-full p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700" title="Quitar filtro">
                <X className="h-3 w-3" />
            </button>
        </span>
    );
}
