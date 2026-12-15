/**
 * Componente: Stock de productos por almacén
 *
 * Tabla de stock con filtros (consulta /api/inventario/stock-filtrado), detalle por lote
 * y conversiones de unidades para productos fraccionados.
 */

import type { StockPorAlmacen } from '@/domain/entities/dashboard-inventario';
import { AlertTriangle, ArrowDown, ArrowUp, ChevronRight, ChevronsUpDown, Loader2, PackageSearch, Trash2 } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { ImprimirStockButton } from '../impresion/ImprimirStockButton';
import FiltrosStock, { FILTROS_INICIALES, RANGOS_STOCK, type FiltrosState } from './FiltrosStock';

interface StockYProductosProps {
    stockPorAlmacen: StockPorAlmacen[];
}

const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

const fmt = (valor: number | string | null | undefined): string => {
    const num = typeof valor === 'string' ? parseFloat(valor) : (valor ?? 0);
    return isNaN(num) ? '0' : num.toLocaleString('es-BO', { maximumFractionDigits: 2 });
};

// Fechas llegan como dd/mm/aaaa (o ISO): días que faltan para vencer
const diasParaVencer = (fecha?: string | null): number | null => {
    if (!fecha) return null;
    const m = fecha.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    const d = m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : new Date(fecha);
    if (isNaN(d.getTime())) return null;
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    return Math.round((d.getTime() - hoy.getTime()) / 86400000);
};

const claseVencimiento = (fecha?: string | null): string => {
    const dias = diasParaVencer(fecha);
    if (dias === null) return 'text-slate-400 dark:text-slate-500';
    if (dias < 0) return 'font-medium text-rose-600 dark:text-rose-400';
    if (dias <= 30) return 'font-medium text-amber-600 dark:text-amber-400';
    return 'text-slate-700 dark:text-slate-300';
};

// Orden de la tabla (en el navegador, sobre lo que devolvió el backend)
type CampoOrden = 'producto' | 'almacen' | 'cantidad' | 'disponible' | 'reservado' | 'lote' | 'vence';
interface Orden {
    campo: CampoOrden;
    dir: 'asc' | 'desc';
}
const NOMBRE_CAMPO: Record<CampoOrden, string> = {
    producto: 'Producto',
    almacen: 'Almacén',
    cantidad: 'Stock',
    disponible: 'Disponible',
    reservado: 'Reservado',
    lote: 'Lote',
    vence: 'Vencimiento',
};
// Al elegir una columna numérica conviene empezar de mayor a menor; en texto y fechas, ascendente
const DIR_INICIAL: Record<CampoOrden, 'asc' | 'desc'> = {
    producto: 'asc',
    almacen: 'asc',
    cantidad: 'desc',
    disponible: 'desc',
    reservado: 'desc',
    lote: 'asc',
    vence: 'asc',
};

const valorOrden = (s: StockPorAlmacen, campo: CampoOrden): string | number | null => {
    switch (campo) {
        case 'producto':
            return s.producto_nombre ?? '';
        case 'almacen':
            return s.almacen_nombre ?? '';
        case 'cantidad':
            return Number(s.cantidad || 0);
        case 'disponible':
            return Number(s.cantidad_disponible || 0);
        case 'reservado':
            return Number(s.cantidad_reservada || 0);
        case 'lote': {
            const lotes = s.detalles_lotes ?? [];
            return lotes.length > 1 ? `~${String(lotes.length).padStart(4, '0')}` : (lotes[0]?.lote ?? '');
        }
        case 'vence':
            return diasParaVencer(s.fecha_vencimiento_proximo); // sin fecha → null (siempre al final)
    }
};

const ordenar = (lista: StockPorAlmacen[], { campo, dir }: Orden): StockPorAlmacen[] => {
    const signo = dir === 'asc' ? 1 : -1;
    return [...lista].sort((a, b) => {
        const va = valorOrden(a, campo);
        const vb = valorOrden(b, campo);
        if (va === null || va === '') return vb === null || vb === '' ? 0 : 1;
        if (vb === null || vb === '') return -1;
        const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'es', { numeric: true });
        // Desempate estable por producto y almacén
        return r !== 0 ? r * signo : `${a.producto_nombre}${a.almacen_nombre}`.localeCompare(`${b.producto_nombre}${b.almacen_nombre}`, 'es');
    });
};

const descripcionOrden = ({ campo, dir }: Orden): string => {
    const numerico = ['cantidad', 'disponible', 'reservado'].includes(campo);
    const sentido =
        campo === 'vence'
            ? dir === 'asc'
                ? 'más próximo primero'
                : 'más lejano primero'
            : numerico
              ? dir === 'asc'
                  ? 'menor a mayor'
                  : 'mayor a menor'
              : dir === 'asc'
                ? 'A-Z'
                : 'Z-A';
    return `${NOMBRE_CAMPO[campo]} (${sentido})`;
};

const consultaStock = (filtros: FiltrosState): string => {
    const params = new URLSearchParams();
    if (filtros.busqueda) params.append('busqueda', filtros.busqueda);
    if (filtros.almacenId) params.append('almacen_id', filtros.almacenId);
    params.append('rango_stock', filtros.rangoStock);
    params.append('ordenamiento', filtros.ordenamiento);
    if (filtros.soloConStock) params.append('solo_con_stock', 'true');
    return `/api/inventario/stock-filtrado?${params.toString()}`;
};

export default function StockYProductos({ stockPorAlmacen }: StockYProductosProps) {
    const [filtros, setFiltros] = useState<FiltrosState>(FILTROS_INICIALES);
    const [stockFiltrado, setStockFiltrado] = useState<StockPorAlmacen[]>(stockPorAlmacen);
    const [cargando, setCargando] = useState(false);
    const [expandidas, setExpandidas] = useState<Set<string>>(new Set());
    const [loteParaEliminar, setLoteParaEliminar] = useState<{ stockProductoId: number; lote: string; productoNombre: string } | null>(null);
    const [eliminando, setEliminando] = useState(false);
    const [orden, setOrden] = useState<Orden>({ campo: 'producto', dir: 'asc' });

    const stockOrdenado = useMemo(() => ordenar(stockFiltrado, orden), [stockFiltrado, orden]);

    const alternarOrden = (campo: CampoOrden) =>
        setOrden((prev) => (prev.campo === campo ? { campo, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { campo, dir: DIR_INICIAL[campo] }));

    // Cabecera ordenable
    const Th = ({
        campo,
        children,
        alinear = 'left',
        className = '',
    }: {
        campo: CampoOrden;
        children: string;
        alinear?: 'left' | 'right';
        className?: string;
    }) => {
        const activo = orden.campo === campo;
        const Icono = !activo ? ChevronsUpDown : orden.dir === 'asc' ? ArrowUp : ArrowDown;
        return (
            <th
                scope="col"
                aria-sort={activo ? (orden.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                className={`px-3 py-2 font-medium ${alinear === 'right' ? 'text-right' : 'text-left'} ${className}`}
            >
                <button
                    type="button"
                    onClick={() => alternarOrden(campo)}
                    title={`Ordenar por ${NOMBRE_CAMPO[campo].toLowerCase()}`}
                    className={`group inline-flex items-center gap-1 uppercase transition hover:text-blue-700 dark:hover:text-blue-300 ${alinear === 'right' ? 'flex-row-reverse' : ''} ${activo ? 'text-blue-700 dark:text-blue-300' : ''}`}
                >
                    {children}
                    <Icono className={`h-3 w-3 ${activo ? '' : 'opacity-0 transition group-hover:opacity-60'}`} />
                </button>
            </th>
        );
    };

    const almacenes = useMemo(() => {
        const mapa = new Map<number, { id: number; nombre: string }>();
        stockPorAlmacen.forEach((s) => {
            if (!mapa.has(s.almacen_id)) mapa.set(s.almacen_id, { id: s.almacen_id, nombre: s.almacen_nombre });
        });
        return Array.from(mapa.values()).sort((a, b) => a.nombre.localeCompare(b.nombre));
    }, [stockPorAlmacen]);

    const cargarStock = async (f: FiltrosState) => {
        const response = await fetch(consultaStock(f));
        if (!response.ok) throw new Error(`Error ${response.status}: ${response.statusText}`);
        const json = await response.json();
        if (!json.success) throw new Error(json.message || 'Error en respuesta API');
        return json.data as StockPorAlmacen[];
    };

    // Consultar al backend cada vez que cambian los filtros
    useEffect(() => {
        let vigente = true;
        setCargando(true);
        cargarStock(filtros)
            .then((data) => vigente && setStockFiltrado(data))
            .catch((error) => {
                console.error('Error al obtener stock filtrado:', error);
                if (vigente) setStockFiltrado([]);
            })
            .finally(() => vigente && setCargando(false));
        return () => {
            vigente = false;
        };
    }, [filtros]);

    const eliminarLote = async (stockProductoId: number) => {
        try {
            setEliminando(true);
            const response = await fetch(`/api/stock/productos/${stockProductoId}`, {
                method: 'DELETE',
                headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
            });
            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.message || `Error ${response.status}`);
            }
            setStockFiltrado(await cargarStock(filtros));
            window.dispatchEvent(
                new CustomEvent('notification', {
                    detail: { type: 'success', message: `Lote "${loteParaEliminar?.lote}" eliminado correctamente` },
                }),
            );
        } catch (error) {
            console.error('Error eliminando lote:', error);
            window.dispatchEvent(
                new CustomEvent('notification', {
                    detail: { type: 'error', message: error instanceof Error ? error.message : 'Error al eliminar lote' },
                }),
            );
        } finally {
            setEliminando(false);
            setLoteParaEliminar(null);
        }
    };

    const alternarFila = (clave: string) => {
        setExpandidas((prev) => {
            const nuevo = new Set(prev);
            if (nuevo.has(clave)) nuevo.delete(clave);
            else nuevo.add(clave);
            return nuevo;
        });
    };

    return (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]">
            {/* Encabezado + filtros */}
            <div className="space-y-3 border-b border-slate-200 bg-gradient-to-r from-blue-50/50 to-transparent px-4 py-3 dark:border-white/[0.07] dark:from-blue-500/[0.04] dark:to-transparent">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600/10 text-blue-700 ring-1 ring-blue-600/20 ring-inset dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25">
                            <PackageSearch className="h-4 w-4" />
                        </span>
                        <div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Stock por almacén</h3>
                            <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                {cargando ? 'Filtrando…' : `${stockFiltrado.length.toLocaleString('es-BO')} registros`}
                            </p>
                        </div>
                    </div>
                    <ImprimirStockButton
                        stock={stockOrdenado}
                        almacenFiltro={filtros.almacenId ? almacenes.find((a) => a.id === parseInt(filtros.almacenId))?.nombre : undefined}
                        busquedaFiltro={filtros.busqueda || undefined}
                        rangoStockFiltro={
                            filtros.rangoStock !== 'todos' ? RANGOS_STOCK[filtros.rangoStock as keyof typeof RANGOS_STOCK]?.label : undefined
                        }
                        ordenamientoFiltro={descripcionOrden(orden)}
                        soloConStockFiltro={filtros.soloConStock}
                        filtrosCompletos={filtros}
                    />
                </div>
                <FiltrosStock almacenes={almacenes} onFiltrosChange={setFiltros} />
            </div>

            {stockPorAlmacen.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">No hay información de stock disponible.</p>
            ) : cargando && stockFiltrado.length === 0 ? (
                <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-slate-500 dark:text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" /> Filtrando datos…
                </div>
            ) : stockFiltrado.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">Ningún registro coincide con los filtros.</p>
            ) : (
                <div className={`overflow-x-auto transition-opacity ${cargando ? 'opacity-50' : ''}`}>
                    <table className="w-full min-w-[900px] text-sm">
                        <thead className="border-b border-slate-200 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                            <tr className={EYEBROW}>
                                <th className="w-10 px-2 py-2" />
                                <Th campo="producto">Producto</Th>
                                <Th campo="almacen">Almacén</Th>
                                <Th campo="cantidad" alinear="right">
                                    Stock
                                </Th>
                                <Th campo="disponible" alinear="right">
                                    Disponible
                                </Th>
                                <Th campo="reservado" alinear="right">
                                    Reservado
                                </Th>
                                <Th campo="lote">Lote</Th>
                                <Th campo="vence" className="pr-4">
                                    Vence
                                </Th>
                            </tr>
                        </thead>
                        <tbody>
                            {stockOrdenado.map((stock, i) => {
                                const clave = `${stock.producto_id}-${stock.almacen_id}`;
                                const total = Number(stock.cantidad || 0);
                                const disponible = Number(stock.cantidad_disponible || 0);
                                const reservado = Number(stock.cantidad_reservada || 0);
                                const lotes = stock.detalles_lotes ?? [];
                                const variosLotes = lotes.length > 1;
                                const conversiones = lotes[0]?.conversiones ?? [];
                                const tieneConversiones = stock.es_fraccionado && conversiones.length > 0;
                                const expandible = variosLotes || tieneConversiones;
                                const abierta = expandidas.has(clave);
                                const fondo = i % 2 === 1 ? 'bg-slate-50/70 dark:bg-white/[0.02]' : '';

                                return (
                                    <Fragment key={clave}>
                                        <tr
                                            className={`${fondo} border-t border-slate-100 transition-colors first:border-t-0 hover:bg-blue-50/40 dark:border-white/[0.06] dark:hover:bg-white/[0.03] ${expandible ? 'cursor-pointer' : ''}`}
                                            onClick={expandible ? () => alternarFila(clave) : undefined}
                                        >
                                            <td className="px-2 py-2 text-center">
                                                {expandible && (
                                                    <ChevronRight
                                                        className={`mx-auto h-4 w-4 text-slate-400 transition-transform ${abierta ? 'rotate-90' : ''}`}
                                                        aria-label={abierta ? 'Ocultar detalle' : 'Ver detalle'}
                                                    />
                                                )}
                                            </td>
                                            <td className="px-3 py-2">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="font-medium text-slate-900 dark:text-slate-100">{stock.producto_nombre}</span>
                                                    {stock.es_fraccionado && (
                                                        <span className="inline-flex items-center rounded-full bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-violet-600/20 ring-inset dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/30">
                                                            Fraccionado
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                                    #{stock.producto_id}
                                                    {stock.producto_sku ? ` · ${stock.producto_sku}` : ''}
                                                    {stock.producto_codigo_barra ? ` · ${stock.producto_codigo_barra}` : ''}
                                                    {stock.unidad_medida_nombre ? (
                                                        <span className="font-sans"> · {stock.unidad_medida_nombre}</span>
                                                    ) : null}
                                                </p>
                                            </td>
                                            <td className="px-3 py-2 whitespace-nowrap text-slate-600 dark:text-slate-300">{stock.almacen_nombre}</td>
                                            <td className="px-3 py-2 text-right font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                                {fmt(total)}
                                            </td>
                                            <td
                                                className={`px-3 py-2 text-right tabular-nums ${disponible > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`}
                                            >
                                                {fmt(disponible)}
                                            </td>
                                            <td
                                                className={`px-3 py-2 text-right tabular-nums ${reservado > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-slate-400'}`}
                                            >
                                                {fmt(reservado)}
                                            </td>
                                            <td className="px-3 py-2 whitespace-nowrap">
                                                {variosLotes ? (
                                                    <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 ring-1 ring-blue-200 ring-inset dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/20">
                                                        {lotes.length} lotes
                                                    </span>
                                                ) : (
                                                    <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                                                        {lotes[0]?.lote || '—'}
                                                    </span>
                                                )}
                                            </td>
                                            <td
                                                className={`px-4 py-2 text-xs whitespace-nowrap tabular-nums ${claseVencimiento(stock.fecha_vencimiento_proximo)}`}
                                            >
                                                {stock.fecha_vencimiento_proximo || '—'}
                                            </td>
                                        </tr>

                                        {/* Detalle: lotes y conversiones */}
                                        {abierta && expandible && (
                                            <tr className="border-t border-slate-100 dark:border-white/[0.07]">
                                                <td colSpan={8} className="bg-blue-50/40 px-4 py-3 dark:bg-white/[0.02]">
                                                    <div className="space-y-4 pl-6">
                                                        {variosLotes && (
                                                            <div>
                                                                <p className={`${EYEBROW} mb-1.5`}>Lotes</p>
                                                                <table className="w-full max-w-3xl text-xs">
                                                                    <thead className="text-[11px] tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                                                        <tr>
                                                                            <th className="px-2 py-1 text-left font-medium">Lote</th>
                                                                            <th className="px-2 py-1 text-left font-medium">Vence</th>
                                                                            <th className="px-2 py-1 text-right font-medium">Cantidad</th>
                                                                            <th className="px-2 py-1 text-right font-medium">Disponible</th>
                                                                            <th className="px-2 py-1 text-right font-medium">Reservado</th>
                                                                            <th className="w-10 px-2 py-1" />
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                                                                        {lotes.map((lote) => (
                                                                            <tr key={lote.id}>
                                                                                <td className="px-2 py-1.5 font-mono text-slate-900 dark:text-slate-100">
                                                                                    {lote.lote || 'Sin lote'}
                                                                                </td>
                                                                                <td
                                                                                    className={`px-2 py-1.5 tabular-nums ${claseVencimiento(lote.fecha_vencimiento)}`}
                                                                                >
                                                                                    {lote.fecha_vencimiento || '—'}
                                                                                </td>
                                                                                <td className="px-2 py-1.5 text-right font-medium text-slate-900 tabular-nums dark:text-slate-100">
                                                                                    {fmt(lote.cantidad)}
                                                                                </td>
                                                                                <td className="px-2 py-1.5 text-right text-emerald-700 tabular-nums dark:text-emerald-400">
                                                                                    {fmt(lote.cantidad_disponible)}
                                                                                </td>
                                                                                <td className="px-2 py-1.5 text-right text-amber-700 tabular-nums dark:text-amber-400">
                                                                                    {fmt(lote.cantidad_reservada)}
                                                                                </td>
                                                                                <td className="px-2 py-1.5 text-right">
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() =>
                                                                                            setLoteParaEliminar({
                                                                                                stockProductoId: lote.id,
                                                                                                lote: lote.lote,
                                                                                                productoNombre: stock.producto_nombre,
                                                                                            })
                                                                                        }
                                                                                        title="Eliminar lote"
                                                                                        className="rounded-md p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                                                                                    >
                                                                                        <Trash2 className="h-3.5 w-3.5" />
                                                                                    </button>
                                                                                </td>
                                                                            </tr>
                                                                        ))}
                                                                    </tbody>
                                                                </table>
                                                            </div>
                                                        )}

                                                        {tieneConversiones && (
                                                            <div>
                                                                <p className={`${EYEBROW} mb-1.5`}>Conversiones de unidades</p>
                                                                <div className="flex flex-wrap gap-2">
                                                                    <div className="min-w-40 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-white/[0.07] dark:bg-[#0f141b]">
                                                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                                            {stock.unidad_medida_nombre || 'Unidad base'}{' '}
                                                                            <span className="text-slate-400">(base)</span>
                                                                        </p>
                                                                        <p className="text-base font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                                                            {fmt(total)}
                                                                        </p>
                                                                        <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                                                            Disponible {fmt(disponible)}
                                                                        </p>
                                                                    </div>
                                                                    {conversiones.map((conv) => (
                                                                        <div
                                                                            key={conv.id}
                                                                            className="min-w-40 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-white/[0.07] dark:bg-[#0f141b]"
                                                                        >
                                                                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                                                {conv.unidad_destino_nombre}{' '}
                                                                                <span className="text-slate-400">
                                                                                    (× {fmt(conv.factor_conversion)})
                                                                                </span>
                                                                            </p>
                                                                            <p className="text-base font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                                                                {fmt(conv.cantidad_en_conversion)}
                                                                            </p>
                                                                            <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                                                                Disponible {fmt(disponible * conv.factor_conversion)}
                                                                            </p>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Confirmación para eliminar lote */}
            {loteParaEliminar && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 dark:bg-rose-950/40">
                                <Trash2 className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                            </div>
                            <div>
                                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">¿Eliminar lote?</h3>
                                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                                    Se eliminará el lote <strong className="font-mono">{loteParaEliminar.lote || 'Sin lote'}</strong> de{' '}
                                    <strong>{loteParaEliminar.productoNombre}</strong>.
                                </p>
                            </div>
                        </div>
                        <p className="mt-3 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            Se eliminará aunque el lote tenga movimientos asociados.
                        </p>
                        <div className="mt-4 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setLoteParaEliminar(null)}
                                disabled={eliminando}
                                className="inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={() => eliminarLote(loteParaEliminar.stockProductoId)}
                                disabled={eliminando}
                                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-rose-600 px-4 text-sm font-medium text-white transition hover:bg-rose-700 disabled:opacity-50"
                            >
                                {eliminando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                                {eliminando ? 'Eliminando…' : 'Eliminar'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
