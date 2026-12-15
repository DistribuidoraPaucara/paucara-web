/**
 * Component: HistorialAperturasTable
 *
 * Responsabilidades:
 * ✅ Mostrar historial de cajas abiertas y cerradas
 * ✅ Filtrar por rango de fechas
 * ✅ Mostrar estado de cada caja (Abierta/Cerrada)
 * ✅ Mostrar diferencia entre monto esperado y real
 * ✅ Indicadores visuales de discrepancias
 * ✅ Acordeón expandible para ver movimientos de cada período
 */

import type { AperturaHistorico, MovimientoCaja } from '@/domain/entities/cajas';
import { formatCurrency, formatDateTime, toNumber } from '@/lib/cajas.utils';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { Calendar, ChevronDown, ChevronRight, History, Inbox, Loader, Printer } from 'lucide-react';
import React, { useMemo, useState } from 'react';

interface Props {
    historicoAperturas: AperturaHistorico[];
}

interface MovimientosData {
    movimientos: MovimientoCaja[];
    total: number;
    count: number;
}

const TH = 'px-3 py-2 text-left text-[10px] font-medium tracking-wider text-slate-500 uppercase whitespace-nowrap dark:text-slate-400';
const NUM = 'font-mono tabular-nums tracking-tight';
const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
const CAMPO =
    'h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 focus:outline-none dark:border-white/[0.08] dark:bg-[#10151c] dark:text-slate-100 dark:focus:border-blue-400';
const LABEL = 'mb-1 block text-[10px] font-medium tracking-wide text-slate-400 uppercase dark:text-slate-500';
const BTN_GHOST =
    'inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 dark:border-white/[0.08] dark:bg-transparent dark:text-slate-200 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';

const TONO: Record<string, { pill: string; dot: string }> = {
    green: { pill: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900', dot: 'bg-emerald-500' },
    red: { pill: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900', dot: 'bg-rose-500' },
    yellow: { pill: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900', dot: 'bg-amber-500' },
    blue: { pill: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-900', dot: 'bg-blue-500' },
    slate: { pill: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700', dot: 'bg-slate-400' },
};

function Pill({ tono = 'slate', children }: { tono?: string; children: React.ReactNode }) {
    const t = TONO[tono] ?? TONO.slate;
    return (
        <span className={`inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${t.pill}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} />
            {children}
        </span>
    );
}

/** Fecha local YYYY-MM-DD (toISOString usa UTC y corre al día siguiente después de las 20:00 en Bolivia). */
const fechaLocal = (f: string) => new Date(f).toLocaleDateString('en-CA');

type FiltroEstado = 'todas' | 'Abierta' | 'Cerrada' | 'PENDIENTE' | 'CONSOLIDADA' | 'RECHAZADA';

const tonoDif = (n: number) => (n > 0 ? 'text-emerald-700 dark:text-emerald-300' : n < 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-400 dark:text-slate-500');

export function HistorialAperturasTable({ historicoAperturas }: Props) {
    const [filtroFechaInicio, setFiltroFechaInicio] = useState<string>('');
    const [filtroFechaFin, setFiltroFechaFin] = useState<string>('');
    const [filtroCaja, setFiltroCaja] = useState<string>('');
    const [filtroVentas, setFiltroVentas] = useState<string>(''); // ✅ NUEVO: Filtro por estado de ventas
    const [filtroMontoAperturaMin, setFiltroMontoAperturaMin] = useState<string>('');
    const [filtroMontoAperturaMax, setFiltroMontoAperturaMax] = useState<string>('');
    const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('todas');
    const [filtroMovimientosVentas, setFiltroMovimientosVentas] = useState<Record<number, string>>({}); // ✅ NUEVO: Filtro de ventas en movimientos por apertura
    const [expandedAperturaId, setExpandedAperturaId] = useState<number | null>(null);
    const [movimientosLoading, setMovimientosLoading] = useState<number | null>(null);
    const [movimientosCached, setMovimientosCached] = useState<Record<number, MovimientosData>>({});
    const [movimientosError, setMovimientosError] = useState<Record<number, string>>({});
    const [outputModal, setOutputModal] = useState<{ isOpen: boolean; aperturaId?: number; printType?: 'cierre' | 'movimientos' }>({ isOpen: false });

    // Obtener cajas únicas para el filtro
    const cajasUnicas = useMemo(() => {
        return Array.from(new Set(historicoAperturas.map((a) => a.caja_nombre)));
    }, [historicoAperturas]);

    // ✅ NUEVO: Función para filtrar movimientos por estado de venta
    const getMovimientosFiltrados = (aperturaId: number, movimientos: MovimientoCaja[]) => {
        const filtro = filtroMovimientosVentas[aperturaId] || '';

        if (!filtro) return movimientos;

        return movimientos.filter((mov) => {
            if (!mov.venta || !mov.venta.estado_documento) return true;

            const codigo = mov.venta.estado_documento.codigo?.toUpperCase();

            if (filtro === 'aprobadas' && (codigo === 'APROBADO' || codigo === 'APROBADA')) {
                return true;
            }
            if (filtro === 'anuladas' && (codigo === 'ANULADO' || codigo === 'ANULADA')) {
                return true;
            }

            return !filtro;
        });
    };

    // Filtrar aperturas
    const aperturasFiltradas = useMemo(() => {
        return historicoAperturas.filter((apertura) => {
            // Filtro por fecha inicio
            if (filtroFechaInicio) {
                const fechaApertura = fechaLocal(apertura.fecha_apertura);
                if (fechaApertura < filtroFechaInicio) return false;
            }

            // Filtro por fecha fin
            if (filtroFechaFin) {
                const fechaApertura = fechaLocal(apertura.fecha_apertura);
                if (fechaApertura > filtroFechaFin) return false;
            }

            // Filtro por caja
            if (filtroCaja && apertura.caja_nombre !== filtroCaja) return false;

            // ✅ NUEVO: Filtro por estado de ventas
            if (filtroVentas === 'aprobadas' && apertura.vendidas_aprobadas === 0) return false;
            if (filtroVentas === 'anuladas' && apertura.vendidas_anuladas === 0) return false;

            // Filtro por monto de apertura (rango)
            if (filtroMontoAperturaMin || filtroMontoAperturaMax) {
                const montoApertura = toNumber(apertura.monto_apertura);
                if (filtroMontoAperturaMin && !(montoApertura >= parseFloat(filtroMontoAperturaMin))) return false;
                if (filtroMontoAperturaMax && !(montoApertura <= parseFloat(filtroMontoAperturaMax))) return false;
            }

            // Filtro por estado de la apertura
            if (filtroEstado === 'Abierta' || filtroEstado === 'Cerrada') {
                if (apertura.estado !== filtroEstado) return false;
            } else if (filtroEstado !== 'todas' && (apertura.estado_cierre || '').toUpperCase() !== filtroEstado) {
                return false;
            }

            return true;
        });
    }, [
        historicoAperturas,
        filtroFechaInicio,
        filtroFechaFin,
        filtroCaja,
        filtroVentas,
        filtroMontoAperturaMin,
        filtroMontoAperturaMax,
        filtroEstado,
    ]);

    // Calcular estadísticas del filtro
    const stats = useMemo(() => {
        return {
            total: aperturasFiltradas.length,
            abiertas: aperturasFiltradas.filter((a) => a.estado === 'Abierta').length,
            cerradas: aperturasFiltradas.filter((a) => a.estado === 'Cerrada').length,
            pendientes: aperturasFiltradas.filter((a) => (a.estado_cierre || '').toUpperCase() === 'PENDIENTE').length,
            conDiscrepancia: aperturasFiltradas.filter((a) => {
                const diff = toNumber(a.diferencia);
                return diff !== 0 && a.estado === 'Cerrada';
            }).length,
        };
    }, [aperturasFiltradas]);

    const getEstadoBadge = (estado: string) => {
        if (estado === 'Abierta') {
            return (
                <Pill tono="green">Abierta</Pill>
            );
        }
        return (
            <Pill tono="slate">Cerrada</Pill>
        );
    };

    // ✅ NUEVO: Badge para estado de venta en movimientos
    const getEstadoVentaBadge = (mov: MovimientoCaja) => {
        if (!mov.venta || !mov.venta.estado_documento) {
            return null;
        }

        const codigo = mov.venta.estado_documento.codigo?.toUpperCase();

        if (codigo === 'APROBADO' || codigo === 'APROBADA') {
            return (
                <Pill tono="green">{mov.venta.estado_documento.nombre}</Pill>
            );
        } else if (codigo === 'ANULADO' || codigo === 'ANULADA') {
            return (
                <Pill tono="red">{mov.venta.estado_documento.nombre}</Pill>
            );
        }

        return (
            <Pill tono="slate">{mov.venta.estado_documento.nombre}</Pill>
        );
    };

    // ✅ NUEVO: Badge para el estado del cierre
    const getEstadoCierreBadge = (estadoCierre: string | null) => {
        if (!estadoCierre) {
            return (
                <Pill tono="slate">Sin estado</Pill>
            );
        }

        switch (estadoCierre.toUpperCase()) {
            case 'PENDIENTE':
                return (
                    <Pill tono="yellow">Pendiente</Pill>
                );
            case 'CONSOLIDADA':
                return (
                    <Pill tono="green">Consolidada</Pill>
                );
            case 'RECHAZADA':
                return (
                    <Pill tono="red">Rechazada</Pill>
                );
            case 'CORREGIDA':
                return (
                    <Pill tono="blue">Corregida</Pill>
                );
            default:
                return (
                    <Pill tono="slate">{estadoCierre}</Pill>
                );
        }
    };

    const cargarMovimientos = async (aperturaId: number) => {
        // Si ya está cargado, solo expandir/contraer
        if (movimientosCached[aperturaId]) {
            setExpandedAperturaId(expandedAperturaId === aperturaId ? null : aperturaId);
            return;
        }

        setMovimientosLoading(aperturaId);
        try {
            const response = await fetch(`/cajas/apertura/${aperturaId}/movimientos`);

            if (!response.ok) {
                throw new Error(`Error ${response.status}: ${response.statusText}`);
            }

            const data = await response.json();

            setMovimientosCached({
                ...movimientosCached,
                [aperturaId]: data,
            });
            setMovimientosError((prev) => {
                const resto = { ...prev };
                delete resto[aperturaId];
                return resto;
            });
            setExpandedAperturaId(aperturaId);
        } catch (error) {
            console.error('Error cargando movimientos:', error);
            setMovimientosError((prev) => ({ ...prev, [aperturaId]: error instanceof Error ? error.message : 'Error desconocido' }));
            setExpandedAperturaId(aperturaId);
        } finally {
            setMovimientosLoading(null);
        }
    };

    const limpiarFiltros = () => {
        setFiltroFechaInicio('');
        setFiltroFechaFin('');
        setFiltroCaja('');
        setFiltroVentas('');
        setFiltroMontoAperturaMin('');
        setFiltroMontoAperturaMax('');
        setFiltroEstado('todas');
    };

    const encabezado = (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
            <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white dark:bg-blue-500">
                    <History className="h-4 w-4" />
                </div>
                <div>
                    <p className={EYEBROW}>Historial de cajas</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Tus últimas 50 aperturas: cierres, diferencias y estado de revisión</p>
                </div>
            </div>
        </div>
    );

    if (!historicoAperturas || historicoAperturas.length === 0) {
        return (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]">
                {encabezado}
                <div className="flex flex-col items-center justify-center gap-1 py-12 text-center">
                    <Inbox className="h-5 w-5 text-slate-300 dark:text-slate-600" />
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Aún no hay historial de aperturas</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">El historial aparecerá aquí cuando se abran cajas</p>
                </div>
            </div>
        );
    }

    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]">
            {encabezado}

            {/* Filtros */}
            <div className="grid grid-cols-2 gap-3 border-b border-slate-200 bg-blue-50/40 px-4 py-3 md:grid-cols-4 xl:grid-cols-8 dark:border-white/[0.07] dark:bg-white/[0.02]">
                <div>
                    <label className={LABEL}>
                        <Calendar className="mr-1 inline h-3 w-3" />
                        Desde
                    </label>
                    <input type="date" value={filtroFechaInicio} onChange={(e) => setFiltroFechaInicio(e.target.value)} className={CAMPO} />
                </div>
                <div>
                    <label className={LABEL}>
                        <Calendar className="mr-1 inline h-3 w-3" />
                        Hasta
                    </label>
                    <input type="date" value={filtroFechaFin} onChange={(e) => setFiltroFechaFin(e.target.value)} className={CAMPO} />
                </div>
                <div>
                    <label className={LABEL}>Caja</label>
                    <select value={filtroCaja} onChange={(e) => setFiltroCaja(e.target.value)} className={CAMPO}>
                        <option value="">Todas las cajas</option>
                        {cajasUnicas.map((caja) => (
                            <option key={caja} value={caja}>
                                {caja}
                            </option>
                        ))}
                    </select>
                </div>
                <div>
                    <label className={LABEL}>Ventas</label>
                    <select value={filtroVentas} onChange={(e) => setFiltroVentas(e.target.value)} className={CAMPO}>
                        <option value="">Todas</option>
                        <option value="aprobadas">Solo aprobadas</option>
                        <option value="anuladas">Solo anuladas</option>
                    </select>
                </div>
                <div className="col-span-2">
                    <label className={LABEL}>Monto apertura</label>
                    <div className="flex items-center gap-2">
                        <input type="number" placeholder="Mín" value={filtroMontoAperturaMin} onChange={(e) => setFiltroMontoAperturaMin(e.target.value)} className={CAMPO} />
                        <input type="number" placeholder="Máx" value={filtroMontoAperturaMax} onChange={(e) => setFiltroMontoAperturaMax(e.target.value)} className={CAMPO} />
                    </div>
                </div>
                <div>
                    <label className={LABEL}>Estado</label>
                    <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value as FiltroEstado)} className={CAMPO}>
                        <option value="todas">Todas</option>
                        <option value="Abierta">Abiertas</option>
                        <option value="Cerrada">Cerradas</option>
                        <option value="PENDIENTE">Cierre pendiente</option>
                        <option value="CONSOLIDADA">Cierre consolidado</option>
                        <option value="RECHAZADA">Cierre rechazado</option>
                    </select>
                </div>
                <div className="flex items-end">
                    <button type="button" onClick={limpiarFiltros} className={`${BTN_GHOST} h-8 w-full justify-center`}>
                        Limpiar filtros
                    </button>
                </div>
            </div>

            {/* Resumen (bento) */}
            <dl className="grid grid-cols-2 gap-px border-b border-slate-200 bg-slate-200 md:grid-cols-5 dark:border-white/[0.07] dark:bg-white/[0.07]">
                {[
                    { label: 'Total', valor: stats.total, borde: 'border-t-blue-500', texto: 'text-blue-700 dark:text-blue-300' },
                    { label: 'Abiertas', valor: stats.abiertas, borde: 'border-t-emerald-500', texto: 'text-emerald-700 dark:text-emerald-300' },
                    { label: 'Cerradas', valor: stats.cerradas, borde: 'border-t-slate-400', texto: 'text-slate-700 dark:text-slate-200' },
                    { label: 'Pendientes de revisión', valor: stats.pendientes, borde: 'border-t-amber-500', texto: 'text-amber-700 dark:text-amber-300' },
                    { label: 'Con diferencia', valor: stats.conDiscrepancia, borde: 'border-t-rose-500', texto: 'text-rose-700 dark:text-rose-300' },
                ].map(({ label, valor, borde, texto }) => (
                    <div key={label} className={`border-t-2 bg-white px-4 py-3 dark:bg-[#10151c] ${valor ? borde : 'border-t-transparent'}`}>
                        <dt className={EYEBROW}>{label}</dt>
                        <dd className={`mt-1 text-2xl font-semibold ${NUM} ${valor ? texto : 'text-slate-300 dark:text-slate-600'}`}>{valor}</dd>
                    </div>
                ))}
            </dl>

            {/* Tabla */}
            <div className="overflow-x-auto">
                <table className="min-w-full text-xs">
                    <thead className="bg-blue-50/80 dark:bg-[#0e1620]">
                        <tr>
                            <th className="w-8" />
                            <th className={TH}>Caja</th>
                            <th className={TH}>Apertura</th>
                            <th className={TH}>Cierre</th>
                            <th className={`${TH} text-right`}>Inicial</th>
                            <th className={`${TH} text-right`} title="Efectivo que debía haber en caja">
                                Esperado
                            </th>
                            <th className={`${TH} text-right`} title="Efectivo esperado + transferencias/QR (referencia)">
                                Total esp.
                            </th>
                            <th className={`${TH} text-right`}>Contado</th>
                            <th className={`${TH} text-right`}>Dif.</th>
                            <th className={`${TH} text-right`}>Ventas</th>
                            <th className={TH}>Estado</th>
                            <th className={`${TH} text-right`} />
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                        {aperturasFiltradas.map((apertura) => {
                            const abierta = expandedAperturaId === apertura.id;
                            const dif = apertura.diferencia != null ? toNumber(apertura.diferencia) : null;
                            return (
                                <React.Fragment key={apertura.id}>
                                    <tr className={`transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03] ${abierta ? 'bg-blue-50/60 dark:bg-blue-500/[0.06]' : ''}`}>
                                        <td className="w-8 cursor-pointer py-2 pl-3" onClick={() => cargarMovimientos(apertura.id)}>
                                            {movimientosLoading === apertura.id ? (
                                                <Loader className="h-3.5 w-3.5 animate-spin text-blue-600" />
                                            ) : abierta ? (
                                                <ChevronDown className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                                            ) : (
                                                <ChevronRight className="h-3.5 w-3.5 text-slate-400 hover:text-slate-700" />
                                            )}
                                        </td>
                                        <td className="px-3 py-2 whitespace-nowrap">
                                            <span className="font-medium text-slate-900 dark:text-slate-100">{apertura.caja_nombre}</span>
                                            <span className="ml-1.5 font-semibold text-blue-700 tabular-nums dark:text-blue-400">#{apertura.id}</span>
                                        </td>
                                        <td className="px-3 py-2 whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400">{formatDateTime(apertura.fecha_apertura)}</td>
                                        <td className="px-3 py-2 whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400">
                                            {apertura.fecha_cierre != null ? formatDateTime(apertura.fecha_cierre) : '—'}
                                        </td>
                                        <td className={`px-3 py-2 text-right whitespace-nowrap text-slate-500 dark:text-slate-400 ${NUM}`}>
                                            {apertura.monto_apertura != null ? formatCurrency(toNumber(apertura.monto_apertura)) : '—'}
                                        </td>
                                        <td className={`px-3 py-2 text-right whitespace-nowrap text-slate-700 dark:text-slate-300 ${NUM}`}>
                                            {apertura.monto_esperado != null ? formatCurrency(toNumber(apertura.monto_esperado)) : '—'}
                                        </td>
                                        <td
                                            className={`px-3 py-2 text-right whitespace-nowrap ${NUM} ${
                                                apertura.monto_total_esperado != null ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-300 dark:text-slate-600'
                                            }`}
                                            title={
                                                apertura.monto_total_esperado != null
                                                    ? `Efectivo ${formatCurrency(toNumber(apertura.monto_esperado))} + Transf./QR ${formatCurrency(toNumber(apertura.monto_transferencias))}`
                                                    : 'Cierre sin este dato'
                                            }
                                        >
                                            {apertura.monto_total_esperado != null ? formatCurrency(toNumber(apertura.monto_total_esperado)) : '—'}
                                        </td>
                                        <td className={`px-3 py-2 text-right whitespace-nowrap font-medium text-slate-900 dark:text-slate-100 ${NUM}`}>
                                            {apertura.monto_real != null ? formatCurrency(toNumber(apertura.monto_real)) : '—'}
                                        </td>
                                        <td className={`px-3 py-2 text-right whitespace-nowrap font-semibold ${NUM} ${dif === null ? 'text-slate-300' : tonoDif(dif)}`}>
                                            {dif === null ? '—' : `${dif > 0 ? '+' : ''}${formatCurrency(dif)}`}
                                        </td>
                                        <td className={`px-3 py-2 text-right whitespace-nowrap ${NUM}`}>
                                            <span className={apertura.vendidas_aprobadas ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'} title="Aprobadas">{apertura.vendidas_aprobadas || 0}</span>
                                            <span className="text-slate-300 dark:text-slate-600"> / </span>
                                            <span className={apertura.vendidas_anuladas ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'} title="Anuladas">
                                                {apertura.vendidas_anuladas || 0}
                                            </span>
                                        </td>
                                        <td className="px-3 py-2">
                                            <div className="flex flex-wrap gap-1">
                                                {getEstadoBadge(apertura.estado)}
                                                {apertura.estado === 'Cerrada' && apertura.estado_cierre && getEstadoCierreBadge(apertura.estado_cierre)}
                                            </div>
                                        </td>
                                        <td className="px-3 py-2 text-right whitespace-nowrap">
                                            {apertura.estado === 'Cerrada' && apertura.id ? (
                                                <button
                                                    type="button"
                                                    onClick={() => setOutputModal({ isOpen: true, aperturaId: apertura.id, printType: 'cierre' })}
                                                    className={BTN_GHOST}
                                                    title="Imprimir cierre de caja"
                                                >
                                                    <Printer className="h-3.5 w-3.5" /> Cierre
                                                </button>
                                            ) : (
                                                <span className="text-[11px] text-slate-400 dark:text-slate-500">Sin cierre</span>
                                            )}
                                        </td>
                                    </tr>

                                    {/* Fila expandible con movimientos */}
                                    {abierta && movimientosError[apertura.id] && !movimientosCached[apertura.id] && (
                                        <tr className="bg-rose-50/60 dark:bg-rose-500/[0.06]">
                                            <td colSpan={12} className="px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
                                                No se pudieron cargar los movimientos ({movimientosError[apertura.id]}).{' '}
                                                <button type="button" className="font-medium underline" onClick={() => cargarMovimientos(apertura.id)}>
                                                    Reintentar
                                                </button>
                                            </td>
                                        </tr>
                                    )}
                                    {abierta && movimientosCached[apertura.id] && (
                                        <tr className="border-l-4 border-l-blue-500 bg-blue-50/40 dark:bg-blue-500/[0.04]">
                                            <td colSpan={12} className="px-4 py-3">
                                                {(apertura.observaciones_apertura || apertura.observaciones_cierre) && (
                                                    <div className="mb-3 grid gap-2 text-xs sm:grid-cols-2">
                                                        {apertura.observaciones_apertura && (
                                                            <p className="rounded-md border border-slate-200 bg-white px-3 py-2 text-slate-600 dark:border-white/[0.07] dark:bg-[#10151c] dark:text-slate-300">
                                                                <span className={`${LABEL} !mb-0.5`}>Nota de apertura</span>
                                                                {apertura.observaciones_apertura}
                                                            </p>
                                                        )}
                                                        {apertura.observaciones_cierre && (
                                                            <p className="rounded-md border border-slate-200 bg-white px-3 py-2 text-slate-600 dark:border-white/[0.07] dark:bg-[#10151c] dark:text-slate-300">
                                                                <span className={`${LABEL} !mb-0.5`}>Nota de cierre</span>
                                                                {apertura.observaciones_cierre}
                                                            </p>
                                                        )}
                                                    </div>
                                                )}
                                                {(() => {
                                                    const filtro = filtroMovimientosVentas[apertura.id] || '';
                                                    const movimientosFiltrados = getMovimientosFiltrados(apertura.id, movimientosCached[apertura.id]?.movimientos || []);
                                                    const totalFiltrado = movimientosFiltrados.reduce((sum, mov) => sum + toNumber(mov.monto), 0);
                                                    return (
                                                        <div className="space-y-3">
                                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                                <div className="inline-flex h-7 items-center rounded-md border border-slate-200 bg-white p-0.5 dark:border-white/[0.08] dark:bg-[#10151c]">
                                                                    {[
                                                                        { v: '', l: 'Todas' },
                                                                        { v: 'aprobadas', l: 'Aprobadas' },
                                                                        { v: 'anuladas', l: 'Anuladas' },
                                                                    ].map(({ v, l }) => (
                                                                        <button
                                                                            key={l}
                                                                            type="button"
                                                                            onClick={() => setFiltroMovimientosVentas({ ...filtroMovimientosVentas, [apertura.id]: v })}
                                                                            className={`h-full rounded px-2 text-[11px] font-medium transition ${
                                                                                filtro === v
                                                                                    ? v === 'aprobadas'
                                                                                        ? 'bg-emerald-600 text-white dark:bg-emerald-500'
                                                                                        : v === 'anuladas'
                                                                                          ? 'bg-rose-600 text-white dark:bg-rose-500'
                                                                                          : 'bg-blue-600 text-white dark:bg-blue-500'
                                                                                    : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-white/[0.04]'
                                                                            }`}
                                                                        >
                                                                            {l}
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                                <div className="flex items-center gap-4">
                                                                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                                                        <span className={`font-medium text-slate-900 dark:text-slate-100 ${NUM}`}>
                                                                            {movimientosFiltrados.length}/{movimientosCached[apertura.id]?.count || 0}
                                                                        </span>{' '}
                                                                        movimientos · suma{' '}
                                                                        <span className={`font-semibold ${NUM} ${tonoDif(totalFiltrado)}`}>{formatCurrency(totalFiltrado)}</span>
                                                                    </span>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setOutputModal({ isOpen: true, aperturaId: apertura.id, printType: 'movimientos' })}
                                                                        className={BTN_GHOST}
                                                                    >
                                                                        <Printer className="h-3.5 w-3.5" /> Movimientos
                                                                    </button>
                                                                </div>
                                                            </div>

                                                            {movimientosFiltrados.length ? (
                                                                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]">
                                                                    <table className="min-w-full text-xs">
                                                                        <thead className="bg-blue-50/80 dark:bg-[#0e1620]">
                                                                            <tr>
                                                                                <th className={TH}>Fecha</th>
                                                                                <th className={TH}>Tipo</th>
                                                                                <th className={TH}>Documento</th>
                                                                                <th className={TH}>Descripción</th>
                                                                                <th className={TH}>Cliente</th>
                                                                                <th className={TH}>Pago</th>
                                                                                <th className={TH}>Estado</th>
                                                                                <th className={`${TH} text-right`}>Monto</th>
                                                                            </tr>
                                                                        </thead>
                                                                        <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                                                            {movimientosFiltrados.map((mov: MovimientoCaja) => (
                                                                                <tr key={mov.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                                                                                    <td className="px-3 py-1.5 whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400">{formatDateTime(mov.fecha)}</td>
                                                                                    <td className="px-3 py-1.5 whitespace-nowrap">
                                                                                        <Pill tono={toNumber(mov.monto) >= 0 ? 'green' : 'red'}>{mov.tipo_operacion.nombre}</Pill>
                                                                                    </td>
                                                                                    <td className="px-3 py-1.5 whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400">{mov.numero_documento}</td>
                                                                                    <td className="max-w-[260px] truncate px-3 py-1.5 text-slate-600 dark:text-slate-300" title={mov.observaciones || ''}>
                                                                                        {mov.observaciones}
                                                                                    </td>
                                                                                    <td className="px-3 py-1.5 whitespace-nowrap text-slate-600 dark:text-slate-300">{mov.venta?.cliente?.nombre || '—'}</td>
                                                                                    <td className="px-3 py-1.5">
                                                                                        {mov.venta?.detallesPagoVenta && mov.venta.detallesPagoVenta.length > 0 ? (
                                                                                            <div className="space-y-0.5">
                                                                                                {mov.venta.detallesPagoVenta.map((detalle: any, idx: number) => (
                                                                                                    <div key={idx} className="flex items-center justify-between gap-2 whitespace-nowrap">
                                                                                                        <span className="text-slate-500 dark:text-slate-400">{detalle.tipoPago?.nombre || 'Sin tipo'}</span>
                                                                                                        <span className={`text-slate-900 dark:text-slate-100 ${NUM}`}>{formatCurrency(detalle.monto)}</span>
                                                                                                    </div>
                                                                                                ))}
                                                                                            </div>
                                                                                        ) : (
                                                                                            <span className="text-slate-300 dark:text-slate-600">—</span>
                                                                                        )}
                                                                                    </td>
                                                                                    <td className="px-3 py-1.5">{getEstadoVentaBadge(mov)}</td>
                                                                                    <td className={`px-3 py-1.5 text-right font-semibold whitespace-nowrap ${NUM} ${tonoDif(toNumber(mov.monto))}`}>
                                                                                        {toNumber(mov.monto) > 0 ? '+' : '−'}
                                                                                        {formatCurrency(Math.abs(toNumber(mov.monto)))}
                                                                                    </td>
                                                                                </tr>
                                                                            ))}
                                                                        </tbody>
                                                                    </table>
                                                                </div>
                                                            ) : (
                                                                <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">No hay movimientos en este período</p>
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                            </td>
                                        </tr>
                                    )}
                                </React.Fragment>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {aperturasFiltradas.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">No hay registros que coincidan con los filtros seleccionados</p>
            )}

            {/* Modal de Exportación/Impresión */}
            <OutputSelectionModal
                isOpen={outputModal.isOpen}
                onClose={() => setOutputModal({ isOpen: false })}
                documentoId={outputModal.aperturaId?.toString() || ''}
                tipoDocumento="caja"
                documentoInfo={{}}
                printType={outputModal.printType}
            />
        </div>
    );
}
