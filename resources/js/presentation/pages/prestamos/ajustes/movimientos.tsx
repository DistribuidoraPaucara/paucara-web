import { Head } from '@inertiajs/react';
import React, { useCallback, useEffect, useState } from 'react';
import AppLayout from '@/layouts/app-layout';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';

interface Movimiento {
    id: number;
    prestable_stock: {
        prestable_id: number;
        prestable: { nombre: string; codigo: string };
        almacen_prestable: { id: number; nombre: string };
    };
    usuario: { id: number; name: string };
    tipo: string;
    cantidad: number;
    cantidad_dañada_registrada: number;
    disponible_anterior: number;
    prestamo_cliente_anterior: number;
    prestamo_proveedor_anterior: number;
    prestamo_evento_anterior?: number;
    compra_anterior?: number;
    vendida_anterior: number;
    disponible_posterior: number;
    prestamo_cliente_posterior: number;
    prestamo_proveedor_posterior: number;
    prestamo_evento_posterior?: number;
    compra_posterior?: number;
    vendida_posterior: number;
    cantidad_cliente_dañada_anterior: number;
    cantidad_cliente_dañada_posterior: number;
    cantidad_proveedor_dañada_anterior: number;
    cantidad_proveedor_dañada_posterior: number;
    cantidad_evento_dañada_anterior?: number;
    cantidad_evento_dañada_posterior?: number;
    cantidad_sin_liquido_anterior?: number;
    cantidad_sin_liquido_posterior?: number;
    categoria_afectada: string | null;
    motivo: string | null;
    observaciones: string | null;
    numero_referencia: string | null;
    referencia_tipo: string | null;
    referencia_id?: number | null;
    anulado: boolean;
    created_at: string;
}

interface PaginationData {
    data: Movimiento[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
}

const inputClase =
    'h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-slate-100 dark:focus:ring-slate-100';

// Colores suaves por tipo de movimiento (texto + fondo tenue)
const getTipoEstilo = (tipo: string): string => {
    const estilos: Record<string, string> = {
        AJUSTE_DIRECTO: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
        AJUSTE_RELATIVO: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
        ENTRADA: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
        SALIDA: 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300',
        CONSUMO_RESERVA: 'bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
        DISTRIBUCION_RESERVA: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300',
        LIBERACION_RESERVA: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300',
        DEVOLUCION_EVENTO: 'bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300',
        DEVOLUCION_CLIENTE: 'bg-pink-50 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300',
        DEVOLUCION_PROVEEDOR: 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300',
        VENTA_PRESTABLE: 'bg-lime-50 text-lime-700 dark:bg-lime-900/30 dark:text-lime-300',
        COMPRA_PRESTABLE: 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300',
    };
    return estilos[tipo] || 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
};

const getTipoLabel = (tipo: string) => {
    const labels: Record<string, string> = {
        AJUSTE_DIRECTO: '📊 Ajuste directo',
        AJUSTE_RELATIVO: '➕➖ Ajuste relativo',
        ENTRADA: '📦 Entrada',
        SALIDA: '📤 Salida',
        CONSUMO_RESERVA: '🔴 Consumo',
        DISTRIBUCION_RESERVA: '📍 Distribución',
        LIBERACION_RESERVA: '🔵 Liberación',
        DEVOLUCION_EVENTO: '🎉 Devolución evento',
        DEVOLUCION_CLIENTE: '👥 Devolución cliente',
        DEVOLUCION_PROVEEDOR: '🚚 Devolución proveedor',
        VENTA_PRESTABLE: '💰 Venta prestable',
        COMPRA_PRESTABLE: '📥 Compra prestable',
    };
    return labels[tipo] || tipo;
};

interface DetalleValor {
    label: string;
    icon: string;
    anterior: number;
    posterior: number;
}

const obtenerDetalles = (movimiento: Movimiento): { cliente: DetalleValor[]; evento: DetalleValor[]; proveedor: DetalleValor[]; disponible: DetalleValor[] } => {
    return {
        cliente: [
            { label: 'Prestado a cliente', icon: '👥', anterior: movimiento.prestamo_cliente_anterior, posterior: movimiento.prestamo_cliente_posterior },
            { label: 'Dañadas (cliente)', icon: '❌', anterior: movimiento.cantidad_cliente_dañada_anterior, posterior: movimiento.cantidad_cliente_dañada_posterior },
        ],
        evento: [
            { label: 'Prestado a evento', icon: '🎉', anterior: movimiento.prestamo_evento_anterior ?? 0, posterior: movimiento.prestamo_evento_posterior ?? 0 },
            { label: 'Dañadas (evento)', icon: '🎉❌', anterior: movimiento.cantidad_evento_dañada_anterior ?? 0, posterior: movimiento.cantidad_evento_dañada_posterior ?? 0 },
        ],
        proveedor: [
            { label: 'Deudor a proveedor', icon: '🚚', anterior: movimiento.prestamo_proveedor_anterior, posterior: movimiento.prestamo_proveedor_posterior },
            { label: 'Dañadas (proveedor)', icon: '⚠️', anterior: movimiento.cantidad_proveedor_dañada_anterior, posterior: movimiento.cantidad_proveedor_dañada_posterior },
        ],
        disponible: [
            { label: 'Disponible', icon: '📦', anterior: movimiento.disponible_anterior, posterior: movimiento.disponible_posterior },
            { label: 'Sin líquido', icon: '🏜️', anterior: movimiento.cantidad_sin_liquido_anterior ?? 0, posterior: movimiento.cantidad_sin_liquido_posterior ?? 0 },
        ],
    };
};

const TablaDetalles = ({ titulo, icon, items }: { titulo: string; icon: string; items: DetalleValor[] }) => (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
            <span className="text-sm">{icon}</span>
            <h4 className="text-[11px] font-medium uppercase tracking-wider text-slate-600 dark:text-slate-300">{titulo}</h4>
        </div>
        <table className="w-full text-xs tabular-nums">
            <thead>
                <tr className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="px-3 py-1.5 text-left font-medium">Concepto</th>
                    <th className="px-3 py-1.5 text-right font-medium">Antes</th>
                    <th className="px-3 py-1.5 text-right font-medium">Después</th>
                    <th className="px-3 py-1.5 text-right font-medium">Δ</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => {
                    const diferencia = item.posterior - item.anterior;
                    return (
                        <tr key={item.label}>
                            <td className="px-3 py-1.5 text-slate-700 dark:text-slate-300">
                                <span className="mr-1.5">{item.icon}</span>
                                {item.label}
                            </td>
                            <td className="px-3 py-1.5 text-right text-slate-600 dark:text-slate-400">{item.anterior}</td>
                            <td className="px-3 py-1.5 text-right font-semibold text-slate-900 dark:text-slate-100">{item.posterior}</td>
                            <td
                                className={`px-3 py-1.5 text-right font-semibold ${
                                    diferencia > 0
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : diferencia < 0
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-slate-400'
                                }`}
                            >
                                {diferencia > 0 ? '+' : ''}
                                {diferencia}
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    </div>
);

export default function MovimientosPrestables() {
    const [movimientos, setMovimientos] = useState<PaginationData | null>(null);
    const [loading, setLoading] = useState(false);
    const [buscar, setBuscar] = useState('');
    const [tipoFiltro, setTipoFiltro] = useState('');
    const [page, setPage] = useState(1);
    const [soloActivos, setSoloActivos] = useState(false);
    const [expandidoId, setExpandidoId] = useState<number | null>(null);

    const cargarMovimientos = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (buscar) params.append('buscar', buscar);
            if (tipoFiltro) params.append('tipo', tipoFiltro);
            params.append('page', page.toString());
            if (soloActivos) params.append('solo_activos', 'true');

            const response = await fetch(`/api/prestables/movimientos?${params}`, {
                headers: {
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
            });

            const result = await response.json();
            console.log('📡 RESPUESTA DEL BACKEND', result);

            if (result.success) {
                console.log(`✅ Movimientos cargados: ${result.data.total}`);
                setMovimientos(result.data);
            } else {
                console.error('❌ Error en respuesta de movimientos');
            }
        } catch (error) {
            console.error('Error cargando movimientos:', error);
        } finally {
            setLoading(false);
        }
    }, [buscar, tipoFiltro, page, soloActivos]);

    useEffect(() => {
        cargarMovimientos();
    }, [cargarMovimientos]);

    const filas = movimientos?.data ?? [];
    const hayFiltros = Boolean(buscar || tipoFiltro || soloActivos);

    // Indicadores de la página visible
    const entradas = filas.filter((m) => m.cantidad > 0).length;
    const salidas = filas.filter((m) => m.cantidad < 0).length;
    const anulados = filas.filter((m) => m.anulado).length;
    const danadasPagina = filas.reduce((s, m) => s + (m.cantidad_dañada_registrada || 0), 0);

    const limpiarFiltros = () => {
        setBuscar('');
        setTipoFiltro('');
        setSoloActivos(false);
        setPage(1);
    };

    return (
        <AppLayout breadcrumbs={[{ title: 'Préstamos', href: '/prestamos' }, { title: 'Movimientos de Stock', href: '/prestamos/ajustes/movimientos' }]}>
            <Head title="Movimientos de Stock" />

            <div className="flex h-full flex-1 flex-col gap-4 p-2">
                {/* Encabezado */}
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">📈 Movimientos de stock</h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Registro detallado de todos los movimientos de prestables</p>
                </div>

                {/* Indicadores (bento) de la página visible */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 md:grid-cols-5">
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Total</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">{movimientos?.total ?? 0}</p>
                    </div>
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Entradas (página)</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{entradas}</p>
                    </div>
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Salidas (página)</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-rose-700 dark:text-rose-300">{salidas}</p>
                    </div>
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Dañadas (página)</p>
                        <p className={`mt-1 text-2xl font-semibold tabular-nums ${danadasPagina > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-400'}`}>
                            {danadasPagina}
                        </p>
                    </div>
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Anulados (página)</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">{anulados}</p>
                    </div>
                </div>

                {/* Barra de filtros compacta */}
                <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="relative min-w-[220px] flex-1">
                        <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Buscar prestable</label>
                        <Search className="pointer-events-none absolute bottom-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Nombre o código..."
                            value={buscar}
                            onChange={(e) => {
                                setBuscar(e.target.value);
                                setPage(1);
                            }}
                            className={`${inputClase} pl-8`}
                        />
                    </div>
                    <div className="w-full sm:w-56">
                        <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Tipo</label>
                        <select
                            value={tipoFiltro}
                            onChange={(e) => {
                                setTipoFiltro(e.target.value);
                                setPage(1);
                            }}
                            className={inputClase}
                        >
                            <option value="">Todos los tipos</option>
                            <option value="AJUSTE_DIRECTO">Ajuste directo</option>
                            <option value="AJUSTE_RELATIVO">Ajuste relativo</option>
                            <option value="ENTRADA">Entrada</option>
                            <option value="SALIDA">Salida</option>
                            <option value="CONSUMO_RESERVA">Consumo de reserva</option>
                            <option value="DISTRIBUCION_RESERVA">Distribución de reserva</option>
                            <option value="LIBERACION_RESERVA">Liberación de reserva</option>
                        </select>
                    </div>
                    <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                        <input
                            type="checkbox"
                            checked={soloActivos}
                            onChange={(e) => {
                                setSoloActivos(e.target.checked);
                                setPage(1);
                            }}
                            className="h-3.5 w-3.5 rounded border-slate-300"
                        />
                        Solo activos
                    </label>
                    {hayFiltros && (
                        <button
                            type="button"
                            onClick={limpiarFiltros}
                            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-900/20"
                        >
                            <X className="h-3.5 w-3.5" />
                            Limpiar
                        </button>
                    )}
                </div>

                {/* Tabla densa */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    <div className="max-h-[70vh] overflow-auto">
                        <table className="w-full border-collapse text-xs tabular-nums">
                            <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                                <tr className="border-b border-slate-200 dark:border-slate-800">
                                    <th className="px-3 py-2 text-left font-medium">ID</th>
                                    <th className="px-3 py-2 text-left font-medium">Fecha / usuario</th>
                                    <th className="px-3 py-2 text-left font-medium">Prestable</th>
                                    <th className="px-3 py-2 text-left font-medium">Almacén</th>
                                    <th className="px-3 py-2 text-left font-medium">Tipo</th>
                                    <th className="px-3 py-2 text-left font-medium">Referencia</th>
                                    <th className="px-3 py-2 text-right font-medium">Cantidad</th>
                                    <th className="px-3 py-2 text-right font-medium">Dañada</th>
                                    <th className="w-8 px-2 py-2" />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {loading ? (
                                    <tr>
                                        <td colSpan={9} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                                            Cargando...
                                        </td>
                                    </tr>
                                ) : filas.length > 0 ? (
                                    filas.map((movimiento) => {
                                        const expandido = expandidoId === movimiento.id;
                                        const detalles = obtenerDetalles(movimiento);

                                        return (
                                            <React.Fragment key={movimiento.id}>
                                                <tr
                                                    onClick={() => setExpandidoId(expandido ? null : movimiento.id)}
                                                    className={`cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                                                        expandido ? 'bg-slate-50 dark:bg-slate-800/40' : ''
                                                    } ${movimiento.anulado ? 'opacity-60' : ''}`}
                                                >
                                                    <td className="px-3 py-2 font-mono text-slate-500 dark:text-slate-400">#{movimiento.id}</td>
                                                    <td className="px-3 py-2">
                                                        <div className="text-slate-900 dark:text-slate-100">{new Date(movimiento.created_at).toLocaleString('es-ES')}</div>
                                                        <div className="text-[10px] text-slate-500">{movimiento.usuario?.name || 'Sin usuario'}</div>
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <div className="font-medium text-slate-900 dark:text-slate-100">
                                                            {movimiento.prestable_stock?.prestable?.nombre || 'Sin prestable'}
                                                        </div>
                                                        <div className="font-mono text-[10px] text-slate-500">{movimiento.prestable_stock?.prestable?.codigo || '-'}</div>
                                                    </td>
                                                    <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                                                        {movimiento.prestable_stock?.almacen_prestable?.nombre || '-'}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <span className={`inline-flex whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold ${getTipoEstilo(movimiento.tipo)}`}>
                                                            {getTipoLabel(movimiento.tipo)}
                                                        </span>
                                                        {movimiento.anulado && (
                                                            <span className="ml-1 inline-flex rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                                                                Anulado
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                                                        {movimiento.referencia_id ? (
                                                            <>
                                                                <span className="font-medium text-slate-900 dark:text-slate-100">Folio #{movimiento.referencia_id}</span>
                                                                <span className="block text-[10px] text-slate-500">{movimiento.referencia_tipo || '-'}</span>
                                                            </>
                                                        ) : (
                                                            <span className="text-slate-300 dark:text-slate-600">-</span>
                                                        )}
                                                    </td>
                                                    <td
                                                        className={`px-3 py-2 text-right text-sm font-semibold ${
                                                            movimiento.cantidad >= 0
                                                                ? 'text-emerald-700 dark:text-emerald-300'
                                                                : 'text-rose-700 dark:text-rose-300'
                                                        }`}
                                                    >
                                                        {movimiento.cantidad >= 0 ? '+' : ''}
                                                        {movimiento.cantidad}
                                                    </td>
                                                    <td
                                                        className={`px-3 py-2 text-right font-semibold ${
                                                            movimiento.cantidad_dañada_registrada > 0
                                                                ? 'text-red-600 dark:text-red-400'
                                                                : 'text-slate-300 dark:text-slate-600'
                                                        }`}
                                                    >
                                                        {movimiento.cantidad_dañada_registrada}
                                                    </td>
                                                    <td className="px-2 py-2 text-slate-400">
                                                        {expandido ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                                    </td>
                                                </tr>

                                                {expandido && (
                                                    <tr className="bg-slate-50/70 dark:bg-slate-900/40">
                                                        <td colSpan={9} className="px-4 py-4">
                                                            <div className="space-y-3">
                                                                <div className="grid gap-3 lg:grid-cols-2">
                                                                    <TablaDetalles titulo="Préstamo a cliente" icon="👥" items={detalles.cliente} />
                                                                    <TablaDetalles titulo="Préstamo a evento" icon="🎉" items={detalles.evento} />
                                                                    <TablaDetalles titulo="Adeudo a proveedor" icon="🚚" items={detalles.proveedor} />
                                                                    <TablaDetalles titulo="Disponibilidad" icon="📦" items={detalles.disponible} />
                                                                </div>

                                                                {(movimiento.motivo || movimiento.observaciones) && (
                                                                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs dark:border-amber-900/40 dark:bg-amber-900/10">
                                                                        {movimiento.motivo && (
                                                                            <p className="mb-1 text-amber-900 dark:text-amber-200">
                                                                                <span className="font-semibold">Motivo:</span> {movimiento.motivo}
                                                                            </p>
                                                                        )}
                                                                        {movimiento.observaciones && (
                                                                            <p className="text-amber-900 dark:text-amber-200">
                                                                                <span className="font-semibold">Observaciones:</span> {movimiento.observaciones}
                                                                            </p>
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </React.Fragment>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={9} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                                            No hay movimientos registrados
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Paginación */}
                {movimientos && movimientos.last_page > 1 && (
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span className="tabular-nums">
                            Página {movimientos.current_page} de {movimientos.last_page} · {movimientos.total} movimientos
                        </span>
                        <div className="flex gap-1.5">
                            <button
                                type="button"
                                onClick={() => setPage(page - 1)}
                                disabled={page === 1}
                                className="h-8 rounded-md border border-slate-200 bg-white px-3 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                ← Anterior
                            </button>
                            <button
                                type="button"
                                onClick={() => setPage(page + 1)}
                                disabled={page === movimientos.last_page}
                                className="h-8 rounded-md border border-slate-200 bg-white px-3 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Siguiente →
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </AppLayout>
    );
}
