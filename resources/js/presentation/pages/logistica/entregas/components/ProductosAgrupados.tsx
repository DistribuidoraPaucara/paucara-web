import { AlertCircle, Boxes, CheckCircle2, ChevronRight, Loader2, Package, Wallet } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';

interface ProductoAgrupado {
    producto_id: number;
    producto_nombre: string;
    sku: string;
    codigo_producto: string;
    cantidad_total: number;
    cantidad_entregada: number;
    cantidad_no_entregada: number;
    cantidad_pendiente: number;
    precio_unitario: number;
    subtotal: string;
    unidad_medida: string;
    ventas: Array<{
        venta_id: number;
        venta_numero: string;
        cantidad: number;
        cantidad_entregada: number;
        estado_entrega: EstadoEntregaVenta;
        cliente_id: number;
        cliente_nombre: string;
    }>;
}

type EstadoEntregaVenta = 'ENTREGADO' | 'PARCIAL' | 'NO_ENTREGADO' | 'PENDIENTE' | 'POR_REVISAR';

const ESTADO_ENTREGA_VENTA: Record<EstadoEntregaVenta, { nombre: string; clase: string }> = {
    ENTREGADO: {
        nombre: 'Entregado',
        clase: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    },
    PARCIAL: {
        nombre: 'Devolución parcial',
        clase: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    },
    NO_ENTREGADO: {
        nombre: 'No entregado',
        clase: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
    },
    PENDIENTE: {
        nombre: 'Sin confirmar',
        clase: 'bg-slate-50 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300 dark:ring-slate-400/30',
    },
    POR_REVISAR: {
        nombre: 'Por revisar',
        clase: 'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/30',
    },
};

interface ProductosAgrupadsResponse {
    entrega_id: number;
    numero_entrega: string;
    productos: ProductoAgrupado[];
    total_items: number;
    cantidad_total: number;
    cantidad_entregada: number;
    cantidad_no_entregada: number;
    cantidad_pendiente: number;
    ventas_por_revisar: number;
}

interface ProductosAgrupadsProps {
    entregaId: number;
    mostrarDetalleVentas?: boolean;
}

const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const TH = 'px-3 py-2.5 text-left text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

const NUM = 'font-mono tracking-tight tabular-nums';

const bs = (n: number | string) => `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cant = (n: number) => Number(n || 0).toLocaleString('es-BO', { maximumFractionDigits: 2 });

function Desglose({ noEntregadas, pendientes }: { noEntregadas: number; pendientes: number }) {
    if (noEntregadas <= 0 && pendientes <= 0) return null;
    return (
        <p className="text-[12px] text-slate-500 dark:text-slate-400">
            {noEntregadas > 0 && <span className="text-rose-600 dark:text-rose-400">{cant(noEntregadas)} no entregadas</span>}
            {noEntregadas > 0 && pendientes > 0 && ' · '}
            {pendientes > 0 && `${cant(pendientes)} sin confirmar`}
        </p>
    );
}

export default function ProductosAgrupados({ entregaId, mostrarDetalleVentas = true }: ProductosAgrupadsProps) {
    const [productos, setProductos] = useState<ProductosAgrupadsResponse | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
    const [busqueda, setBusqueda] = useState('');
    const [soloPendientes, setSoloPendientes] = useState(false);

    useEffect(() => {
        let cancelado = false;
        const cargarProductos = async () => {
            try {
                setIsLoading(true);
                setError(null);
                const response = await fetch(`/api/entregas/${entregaId}/productos-agrupados`, { headers: { Accept: 'application/json' } });
                if (!response.ok) throw new Error(`Error al cargar productos: ${response.status}`);
                const data = await response.json();
                if (!data.success) throw new Error(data.message || 'Error al cargar productos');
                if (!cancelado) setProductos(data.data);
            } catch (err) {
                if (!cancelado) setError(err instanceof Error ? err.message : 'Error desconocido');
            } finally {
                if (!cancelado) setIsLoading(false);
            }
        };
        cargarProductos();
        return () => {
            cancelado = true;
        };
    }, [entregaId]);

    const filtrados = useMemo(() => {
        let lista = productos?.productos ?? [];
        if (soloPendientes) lista = lista.filter((p) => p.cantidad_entregada < p.cantidad_total);
        const q = busqueda.trim().toLowerCase();
        if (!q) return lista;
        return lista.filter((p) => `${p.producto_nombre} ${p.sku ?? ''} ${p.codigo_producto ?? ''}`.toLowerCase().includes(q));
    }, [productos, busqueda, soloPendientes]);

    const toggleExpanded = (productoId: number) =>
        setExpandedRows((prev) => {
            const next = new Set(prev);
            if (next.has(productoId)) next.delete(productoId);
            else next.add(productoId);
            return next;
        });

    if (isLoading) {
        return (
            <div className={`${CARD} flex items-center justify-center gap-2 px-4 py-10 text-sm text-slate-500 dark:text-slate-400`}>
                <Loader2 className="h-4 w-4 animate-spin" /> Cargando productos…
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0" /> {error}
            </div>
        );
    }

    if (!productos || productos.productos.length === 0) {
        return <div className={`${CARD} px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400`}>No hay productos en esta entrega.</div>;
    }

    const totalGeneral = productos.productos.reduce((sum, p) => sum + (parseFloat(p.subtotal) || 0), 0);
    const totalFiltrado = filtrados.reduce((sum, p) => sum + (parseFloat(p.subtotal) || 0), 0);
    const porcentajeEntregado = productos.cantidad_total > 0 ? Math.round((productos.cantidad_entregada / productos.cantidad_total) * 100) : 0;
    const completo = porcentajeEntregado >= 100;
    const columnas = mostrarDetalleVentas ? 7 : 6;
    const filtrando = !!(busqueda || soloPendientes);

    return (
        <div className="space-y-4">
            {/* Resumen */}
            <div className={`${CARD} overflow-hidden`}>
                <div className="grid grid-cols-2 gap-px bg-slate-200 lg:grid-cols-4 dark:bg-slate-800">
                    <div className="bg-gradient-to-b from-white to-blue-50/50 px-4 py-3 dark:from-slate-900 dark:to-slate-900">
                        <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600 ring-1 ring-blue-600/15 ring-inset dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25">
                                <Package className="h-3.5 w-3.5" />
                            </span>
                            <p className={EYEBROW}>Productos distintos</p>
                        </div>
                        <p className={`mt-1.5 text-[22px] font-semibold text-blue-700 dark:text-blue-300 ${NUM}`}>{productos.total_items}</p>
                    </div>
                    <div className="bg-gradient-to-b from-white to-violet-50/50 px-4 py-3 dark:from-slate-900 dark:to-slate-900">
                        <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-violet-50 text-violet-600 ring-1 ring-violet-600/15 ring-inset dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25">
                                <Boxes className="h-3.5 w-3.5" />
                            </span>
                            <p className={EYEBROW}>Unidades vendidas</p>
                        </div>
                        <p className={`mt-1.5 text-[22px] font-semibold text-violet-700 dark:text-violet-300 ${NUM}`}>
                            {cant(productos.cantidad_total)}
                        </p>
                    </div>
                    <div className="bg-gradient-to-b from-white to-emerald-50/60 px-4 py-3 dark:from-slate-900 dark:to-slate-900">
                        <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-600 ring-1 ring-emerald-600/15 ring-inset dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                            </span>
                            <p className={EYEBROW}>Unidades entregadas</p>
                        </div>
                        <p
                            className={`mt-1.5 text-[22px] font-semibold ${NUM} ${completo ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}
                        >
                            {cant(productos.cantidad_entregada)}
                            <span className="ml-1.5 font-sans text-sm font-normal text-slate-500">{porcentajeEntregado}%</span>
                        </p>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                                className={`h-full rounded-full transition-all ${completo ? 'bg-emerald-500' : 'bg-amber-500'}`}
                                style={{ width: `${porcentajeEntregado}%` }}
                            />
                        </div>
                        <Desglose noEntregadas={productos.cantidad_no_entregada} pendientes={productos.cantidad_pendiente} />
                    </div>
                    <div className="bg-gradient-to-b from-white to-emerald-50/50 px-4 py-3 dark:from-slate-900 dark:to-slate-900">
                        <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-600 ring-1 ring-emerald-600/15 ring-inset dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25">
                                <Wallet className="h-3.5 w-3.5" />
                            </span>
                            <p className={EYEBROW}>Total general</p>
                        </div>
                        <p className={`mt-1.5 text-[22px] font-semibold text-emerald-700 dark:text-emerald-300 ${NUM}`}>{bs(totalGeneral)}</p>
                    </div>
                </div>
            </div>

            {productos.ventas_por_revisar > 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-[13px] text-violet-800 dark:border-violet-900/60 dark:bg-violet-950/30 dark:text-violet-200">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {productos.ventas_por_revisar} venta{productos.ventas_por_revisar === 1 ? '' : 's'} con devoluciones que no cuadran con lo
                    vendido. Revisa los productos marcados "Por revisar".
                </div>
            )}

            {/* Tabla */}
            <div className={`${CARD} overflow-hidden border-t-2 border-t-indigo-500 dark:border-t-indigo-500`}>
                <div className="flex flex-wrap items-center gap-3 border-b border-blue-100 bg-blue-50/40 px-4 py-2.5 dark:border-slate-800 dark:bg-white/[0.02]">
                    <input
                        type="search"
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                        placeholder="Buscar producto o SKU…"
                        className="h-8 w-full max-w-xs min-w-0 rounded-md border border-slate-200 bg-white px-2.5 text-[13px]! text-slate-900 placeholder:text-slate-400 focus:border-blue-300 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <button
                        type="button"
                        onClick={() => setSoloPendientes((v) => !v)}
                        aria-pressed={soloPendientes}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium ring-1 transition ring-inset ${
                            soloPendientes
                                ? 'bg-amber-50 text-amber-700 ring-amber-600/30 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30'
                                : 'bg-white text-slate-600 ring-slate-200 hover:bg-blue-50 hover:text-blue-700 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-blue-500/10 dark:hover:text-blue-300'
                        }`}
                    >
                        Solo con pendientes
                    </button>
                    {(busqueda || soloPendientes) && (
                        <span className="text-[13px] text-slate-500 dark:text-slate-400">
                            {filtrados.length} de {productos.productos.length}
                        </span>
                    )}
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="border-b border-blue-100 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                            <tr>
                                {mostrarDetalleVentas && <th className="w-8 px-2 py-2.5" />}
                                <th className={TH}>Producto</th>
                                <th className={TH}>SKU</th>
                                <th className={`${TH} text-right`}>Vendido</th>
                                <th className={`${TH} text-right`}>Entregado</th>
                                <th className={`${TH} text-right`}>P. unit.</th>
                                <th className={`${TH} text-right`}>Subtotal</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filtrados.length === 0 && (
                                <tr>
                                    <td colSpan={columnas} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                                        Ningún producto coincide con {busqueda ? 'la búsqueda' : 'el filtro'}.
                                    </td>
                                </tr>
                            )}
                            {filtrados.map((producto) => {
                                const abierto = expandedRows.has(producto.producto_id);
                                const tieneVentas = mostrarDetalleVentas && producto.ventas.length > 0;
                                const incompleto = producto.cantidad_entregada < producto.cantidad_total;
                                const franja =
                                    producto.cantidad_no_entregada > 0
                                        ? 'shadow-[inset_3px_0_0_0_#f43f5e]'
                                        : producto.cantidad_pendiente > 0
                                          ? 'shadow-[inset_3px_0_0_0_#f59e0b]'
                                          : '';
                                const pctEntregado =
                                    producto.cantidad_total > 0 ? Math.round((producto.cantidad_entregada / producto.cantidad_total) * 100) : 0;
                                return (
                                    <React.Fragment key={`producto-${producto.producto_id}`}>
                                        <tr
                                            className={`transition-colors ${franja} ${tieneVentas ? 'cursor-pointer' : ''} hover:bg-blue-50/50 dark:hover:bg-slate-800/40 ${abierto ? 'bg-blue-50/60 dark:bg-slate-800/40' : ''}`}
                                            onClick={() => tieneVentas && toggleExpanded(producto.producto_id)}
                                        >
                                            {mostrarDetalleVentas && (
                                                <td className="px-2 py-2.5 align-top">
                                                    {tieneVentas && (
                                                        <ChevronRight
                                                            className={`h-4 w-4 transition-transform ${abierto ? 'rotate-90 text-blue-600 dark:text-blue-400' : 'text-slate-400'}`}
                                                        />
                                                    )}
                                                </td>
                                            )}
                                            <td className="px-3 py-2.5 align-top">
                                                <p className="font-medium text-slate-900 dark:text-slate-100">{producto.producto_nombre}</p>
                                                {tieneVentas && (
                                                    <p className="text-[12px] text-slate-500 dark:text-slate-400">
                                                        en {producto.ventas.length} venta{producto.ventas.length === 1 ? '' : 's'}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 align-top font-mono text-[12px] text-slate-500 dark:text-slate-400">
                                                {producto.sku || '—'}
                                            </td>
                                            <td className="px-3 py-2.5 text-right align-top whitespace-nowrap">
                                                <span className={`font-medium text-slate-900 dark:text-slate-100 ${NUM}`}>
                                                    {cant(producto.cantidad_total)}
                                                </span>
                                                <span className="ml-1 text-[12px] text-slate-500">{producto.unidad_medida}</span>
                                            </td>
                                            <td className="px-3 py-2.5 text-right align-top whitespace-nowrap">
                                                <span
                                                    className={`font-medium ${NUM} ${incompleto ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}
                                                >
                                                    {cant(producto.cantidad_entregada)}
                                                </span>
                                                <div className="mt-1 ml-auto h-1 w-16 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                    <div
                                                        className={`h-full rounded-full ${incompleto ? 'bg-amber-500' : 'bg-emerald-500'}`}
                                                        style={{ width: `${pctEntregado}%` }}
                                                    />
                                                </div>
                                                <Desglose noEntregadas={producto.cantidad_no_entregada} pendientes={producto.cantidad_pendiente} />
                                            </td>
                                            <td
                                                className={`px-3 py-2.5 text-right align-top whitespace-nowrap text-slate-600 dark:text-slate-300 ${NUM}`}
                                            >
                                                {bs(producto.precio_unitario)}
                                            </td>
                                            <td
                                                className={`px-3 py-2.5 text-right align-top font-medium whitespace-nowrap text-slate-900 dark:text-slate-100 ${NUM}`}
                                            >
                                                {bs(producto.subtotal)}
                                            </td>
                                        </tr>

                                        {tieneVentas && abierto && (
                                            <tr className="bg-blue-50/40 dark:bg-slate-800/30">
                                                <td colSpan={columnas} className="px-4 pt-0 pb-3 pl-10">
                                                    <table className="w-full overflow-hidden rounded-lg border border-slate-200 bg-white text-[13px] dark:border-slate-700 dark:bg-slate-900">
                                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                            {producto.ventas.map((venta, idx) => {
                                                                const est =
                                                                    ESTADO_ENTREGA_VENTA[venta.estado_entrega] ?? ESTADO_ENTREGA_VENTA.PENDIENTE;
                                                                return (
                                                                    <tr key={`${venta.venta_id}-${idx}`}>
                                                                        <td className="px-3 py-1.5 whitespace-nowrap">
                                                                            <a
                                                                                href={`/ventas/${venta.venta_id}`}
                                                                                onClick={(e) => e.stopPropagation()}
                                                                                className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                                                                            >
                                                                                #{venta.venta_id}
                                                                            </a>
                                                                            <span className="ml-2 font-mono text-[12px] text-slate-500">
                                                                                {venta.venta_numero}
                                                                            </span>
                                                                        </td>
                                                                        <td className="px-3 py-1.5 text-slate-700 dark:text-slate-300">
                                                                            {venta.cliente_nombre}
                                                                        </td>
                                                                        <td className="px-3 py-1.5 text-right whitespace-nowrap text-slate-700 dark:text-slate-300">
                                                                            <span
                                                                                className={`${NUM} font-medium ${venta.cantidad_entregada >= venta.cantidad ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}
                                                                            >
                                                                                {cant(venta.cantidad_entregada)}
                                                                            </span>{' '}
                                                                            de <span className={NUM}>{cant(venta.cantidad)}</span>{' '}
                                                                            <span className="text-slate-500">{producto.unidad_medida}</span>
                                                                        </td>
                                                                        <td className="px-3 py-1.5 text-right">
                                                                            <span
                                                                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap ring-1 ring-inset ${est.clase}`}
                                                                            >
                                                                                {est.nombre}
                                                                            </span>
                                                                        </td>
                                                                    </tr>
                                                                );
                                                            })}
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                );
                            })}
                        </tbody>
                        <tfoot className="border-t border-blue-100 bg-blue-50/60 dark:border-slate-800 dark:bg-slate-800/40">
                            <tr className="font-medium">
                                {mostrarDetalleVentas && <td />}
                                <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300" colSpan={2}>
                                    {filtrando ? `Total (${filtrados.length} filtrados)` : 'Total'}
                                </td>
                                <td className={`px-3 py-2.5 text-right text-violet-700 dark:text-violet-300 ${NUM}`}>
                                    {filtrando ? cant(filtrados.reduce((s, p) => s + p.cantidad_total, 0)) : cant(productos.cantidad_total)}
                                </td>
                                <td
                                    className={`px-3 py-2.5 text-right ${NUM} ${completo ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}
                                >
                                    {filtrando ? cant(filtrados.reduce((s, p) => s + p.cantidad_entregada, 0)) : cant(productos.cantidad_entregada)}
                                </td>
                                <td />
                                <td className={`px-3 py-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-300 ${NUM}`}>
                                    {bs(filtrando ? totalFiltrado : totalGeneral)}
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>
        </div>
    );
}
