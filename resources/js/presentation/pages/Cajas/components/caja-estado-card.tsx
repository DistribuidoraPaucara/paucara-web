/**
 * Component: CajaEstadoCard
 *
 * Responsabilidades:
 * ✅ Renderizar estado actual de la caja del usuario
 * ✅ Mostrar información de apertura/cierre
 * ✅ Mostrar montos y movimientos
 * ✅ Proveer botones de acción (Abrir/Cerrar)
 * ✅ Mostrar estado del cierre (PENDIENTE/CONSOLIDADA/RECHAZADA)
 * ✅ Permitir corrección si está rechazado
 */

import type { AperturaCaja } from '@/domain/entities/cajas';
import { formatCurrency, formatTime } from '@/lib/cajas.utils';
import EstadoCierreBadge from '@/presentation/components/cajas/EstadoCierreBadge';
import {
    AlertTriangle,
    ArrowLeftRight,
    Banknote,
    CheckCircle2,
    ChevronDown,
    Clock,
    Hourglass,
    Lock,
    TrendingDown,
    TrendingUp,
    Wallet,
    Wrench,
} from 'lucide-react';
import { useAuth } from '@/application/hooks/use-auth';
import { Link } from '@inertiajs/react';
import { useState, type ReactNode } from 'react';

const NUM = 'font-mono tabular-nums tracking-tight';
const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const BTN_PRIMARY =
    'inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 text-xs font-medium whitespace-nowrap text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white';
const BTN_SOLID =
    'inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap text-white shadow-sm transition';
const TH = 'px-2 text-left text-[11px] font-medium tracking-wider uppercase whitespace-nowrap dark:text-slate-400';

interface Cierre {
    id: number;
    estado?: string;
    observaciones_rechazo?: string;
    requiere_reapertura?: boolean;
    diferencia: number;
    monto_esperado: number;
    monto_real: number;
}

interface DesgloseIngreso {
    codigo: string;
    nombre: string;
    total: number;
    cantidad: number;
}

interface DesgloseEgreso {
    codigo: string;
    nombre: string;
    total: number;
    cantidad: number;
}

interface VentaPorTipoPago {
    tipo: string;
    codigo: string;
    total: number;
    cantidad: number;
}

interface DesgloseMovimientos {
    entradas: {
        efectivo: number;
        transferencia: number;
        total: number;
    };
    salidas: {
        efectivo: number;
        transferencia: number;
        total: number;
    };
    totales: {
        efectivo: number;
        transferencia: number;
        general: number;
    };
}

interface Props {
    cajaAbiertaHoy: AperturaCaja | null;
    totalMovimientos: number;
    efectivoEsperado?: {
        apertura: number;
        ventas_efectivo: number;
        pagos_credito: number;
        gastos: number;
        pagos_sueldo?: number;
        anticipos?: number;
        anulaciones?: number;
        total_egresos?: number;
        total: number;
    }; // ✅ Efectivo real esperado
    datosActualizados?: any; // ✅ NUEVO: Datos frescos del servidor
    cargandoDatos?: boolean; // ✅ NUEVO: Indicador de carga
    ventasCreditoTotales?: number; // ✅ NUEVO: Sumatoria de ventas a crédito de esta caja
    desgloseIngresos?: DesgloseIngreso[]; // ✅ NUEVO (2026-06-20): Desglose dinámico de ingresos
    desgloseEgresos?: DesgloseEgreso[]; // ✅ NUEVO (2026-06-20): Desglose dinámico de egresos
    ventasPorTipoPago?: VentaPorTipoPago[]; // ✅ NUEVO: Resumen de ventas por tipo de pago
    desgloseMovimientos?: DesgloseMovimientos | null; // ✅ NUEVO (2026-07-24): Desglose de movimientos por tipo de pago
    onAbrirClick: () => void;
    onCerrarClick: () => void;
    onCorregirClick?: () => void;
    onConsolidarClick?: () => void; // ✅ NUEVO: Para consolidar cajas
    cierreDatos?: Cierre | null;
    esVistaAdmin?: boolean; // ✅ NUEVO
    cierresPendientes?: number; // ✅ NUEVO: Cantidad de cierres pendientes
    isConsolidating?: boolean; // ✅ NUEVO: Estado de consolidación
    encabezado?: ReactNode; // Fecha / usuario que antes iba en la cabecera de la página
}

export function CajaEstadoCard({
    cajaAbiertaHoy,
    efectivoEsperado,
    datosActualizados,
    cargandoDatos = false,
    desgloseIngresos = [],
    desgloseEgresos = [],
    ventasPorTipoPago = [],
    desgloseMovimientos = null,
    onAbrirClick,
    onCerrarClick,
    onCorregirClick,
    onConsolidarClick,
    cierreDatos,
    esVistaAdmin = false,
    cierresPendientes = 0,
    isConsolidating = false,
    encabezado,
}: Props) {
    const { can } = useAuth();
    console.log('Renderizando CajaEstadoCard - cajaAbiertaHoy:', cajaAbiertaHoy);
    console.log('Efectivo esperado:', efectivoEsperado);

    // ✅ DEBUG COMPLETO: Ver TODO lo que llega en datosActualizados
    console.log('');
    console.log('═══════════════════════════════════════════════════════');
    console.log('🔍 DATOS ACTUALIZADOS COMPLETOS - ESTRUCTURA COMPLETA:');
    console.log('═══════════════════════════════════════════════════════');
    console.log(datosActualizados);
    console.log('');
    console.log('📊 VALORES PRINCIPALES:');
    console.log({
        totalEfectivo: datosActualizados?.totalEfectivo,
        totalVentas: datosActualizados?.totalVentas,
        totalEgresos: datosActualizados?.totalEgresos,
        totalIngresos: datosActualizados?.totalIngresos,
    });
    console.log('');
    console.log('💵 DETALLE EFECTIVO:');
    console.log(datosActualizados?.detalleEfectivo);
    console.log('');
    console.log('📝 SUMATORIAS DESGLOSADAS:');
    console.log({
        sumatorialVentas: datosActualizados?.sumatorialVentas,
        sumatorialVentasEfectivo: datosActualizados?.sumatorialVentasEfectivo,
        sumatorialVentasCredito: datosActualizados?.sumatorialVentasCredito,
        sumatorialGastos: datosActualizados?.sumatorialGastos,
        sumatorialPagosSueldo: datosActualizados?.sumatorialPagosSueldo,
        sumatorialAnticipos: datosActualizados?.sumatorialAnticipos,
        sumatorialCompras: datosActualizados?.sumatorialCompras,
        sumatorialAnulaciones: datosActualizados?.sumatorialAnulaciones,
        sumatorialVueltos: datosActualizados?.sumatorialVueltos, // ✅ NUEVO (2026-05-03)
    });
    console.log('');
    console.log('💳 VENTAS POR TIPO PAGO:');
    console.log(datosActualizados?.ventasPorTipoPago);
    console.log('');
    console.log('💰 DETALLES DE PAGO DESGLOSADO (detalles_pago_venta):');
    console.log({
        detallesPagoDesglosado: datosActualizados?.detallesPagoDesglosado,
        totalDetallesPago: datosActualizados?.totalDetallesPago,
    });
    console.log('');
    console.log('🎯 CÁLCULO DE INGRESOS NETOS:');
    console.log({
        'Pagos desglosados': datosActualizados?.totalDetallesPago,
        'Pagos de Crédito': datosActualizados?.pagosCredito,
        Servicios: datosActualizados?.sumatorialServicio,
        'Menos Vueltos': -datosActualizados?.sumatorialVueltos,
        'Total Ingresos (mostrado)': datosActualizados?.totalIngresos,
    });
    console.log('');
    console.log('═══════════════════════════════════════════════════════');

    // ✅ NUEVO (2026-07-24): Estado para expandir/colapsar desglose de movimientos
    const [desgloseExpanded, setDesgloseExpanded] = useState(false);

    // ✅ NUEVO: Detectar si la caja es del día anterior o anterior
    const esDiaAnterior = () => {
        if (!cajaAbiertaHoy) return false;
        const fechaCaja = new Date(cajaAbiertaHoy.fecha);
        const hoy = new Date();
        const ayer = new Date(hoy);
        ayer.setDate(ayer.getDate() - 1);

        // Comparar solo las fechas (sin hora)
        const fechaCajaDate = new Date(fechaCaja.getFullYear(), fechaCaja.getMonth(), fechaCaja.getDate());
        const hoyDate = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
        const ayerDate = new Date(ayer.getFullYear(), ayer.getMonth(), ayer.getDate());

        return fechaCajaDate < hoyDate;
    };

    const isDiaAnterior = esDiaAnterior();

    // ✅ SIMPLIFICADO (2026-03-03): Confiar en los cálculos del backend
    // No hacer lógica duplicada - el servidor ya calculó todo esto
    const totalEgresos = datosActualizados?.totalEgresos || 0;
    const totalIngresos = datosActualizados?.totalIngresos || 0;

    if (!cajaAbiertaHoy) {
        return (
            <div className={CARD}>
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                    <div>
                        <p className={EYEBROW}>Mi caja del día</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Apertura y control de efectivo</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        {encabezado}
                        <span className="inline-flex items-center gap-1.5 rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:border-white/[0.08] dark:text-slate-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            Sin abrir
                        </span>
                    </div>
                </div>
                <div className="p-4 sm:p-6">
                    <div className="py-6 text-center">
                        <Wallet className="mx-auto h-6 w-6 text-slate-300 dark:text-slate-600" />
                        <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">No tienes caja abierta hoy</h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {isDiaAnterior
                                ? 'Tienes una caja abierta de días anteriores. Verifica el historial.'
                                : 'Debes abrir una caja para comenzar a trabajar.'}
                        </p>
                        <div className="mt-4">
                            <button onClick={onAbrirClick} className={BTN_PRIMARY}>
                                <Wallet className="h-4 w-4" />
                                Abrir Caja
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    const apertura = datosActualizados?.apertura || cajaAbiertaHoy?.monto_apertura || 0;
    const efectivoEsp = datosActualizados?.efectivoEsperado || 0;
    // ✅ 2026-12-09: separación efectivo vs transferencia/QR calculada en CierreCajaService
    // (misma fuente que el modal de cierre). Fallback al desglose anterior si no viene.
    const sepEf = datosActualizados?.efectivoSeparado;
    const sepNo = datosActualizados?.noEfectivo;
    const medios =
        sepEf && sepNo
            ? {
                  entradas: { efectivo: sepEf.ingresos, transferencia: sepNo.ingresos },
                  salidas: { efectivo: sepEf.egresos, transferencia: sepNo.egresos },
                  totales: { efectivo: sepEf.total, transferencia: sepNo.neto },
              }
            : desgloseMovimientos;
    const totalVentasRef = (datosActualizados?.totalDetallesPago || 0) + (datosActualizados?.ventasCreditoTotales || 0);

    const transfNeto = medios ? Number(medios.totales.transferencia || 0) : 0;
    const cerrada = Boolean(cajaAbiertaHoy.cierre);

    const fila = 'flex items-center justify-between gap-3 py-1 text-xs';
    const col = 'flex min-w-0 flex-col gap-2 border-t-2 bg-white p-4 dark:bg-[#10151c]';
    const monto = (n: number, color: string) => `${NUM} text-2xl font-semibold ${Number(n) ? color : 'text-slate-300 dark:text-slate-600'}`;
    const acento = (n: number, borde: string) => (Number(n) ? borde : 'border-t-transparent');
    const ICONO = 'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg';

    return (
        <section className={`${CARD} overflow-hidden`}>
            {/* ── Barra: qué caja, desde cuándo, estado y acciones ── */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300">
                        <Wallet className="h-4 w-4" />
                    </span>
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{cajaAbiertaHoy.caja.nombre}</p>
                    <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            cerrada
                                ? 'bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300'
                                : isDiaAnterior
                                  ? 'bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300'
                                  : 'bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300'
                        }`}
                    >
                        <span
                            className={`h-1.5 w-1.5 rounded-full ${cerrada ? 'bg-slate-400' : isDiaAnterior ? 'bg-orange-500' : 'bg-emerald-500'}`}
                        />
                        {cerrada ? 'Cerrada' : isDiaAnterior ? 'Abierta · día anterior' : 'Abierta'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        desde{' '}
                        {new Date(cajaAbiertaHoy.fecha).toLocaleDateString('es-BO', {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                        })}{' '}
                        · <span className="tabular-nums">{formatTime(cajaAbiertaHoy.fecha)}</span>
                    </span>
                    {encabezado}
                    {cargandoDatos && <span className="text-[11px] text-slate-400">Actualizando…</span>}
                </div>

                {!esVistaAdmin && !cerrada && (
                    <div className="flex flex-wrap gap-2">
                        {can('ingresos.create') && (
                            <Link
                                href="/ingresos/create?volver=/cajas"
                                title="Registrar dinero que entra a la caja"
                                className={`${BTN_SOLID} bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400`}
                            >
                                <TrendingUp className="h-3.5 w-3.5" />
                                Ingreso
                            </Link>
                        )}
                        {can('egresos.create') && (
                            <Link
                                href="/egresos/create?volver=/cajas"
                                title="Registrar gasto, sueldo, anticipo u otra salida"
                                className={`${BTN_SOLID} bg-orange-600 hover:bg-orange-700 dark:bg-orange-500 dark:hover:bg-orange-400`}
                            >
                                <TrendingDown className="h-3.5 w-3.5" />
                                Egreso
                            </Link>
                        )}
                        <button
                            onClick={onCerrarClick}
                            className={`${BTN_SOLID} bg-rose-600 hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400`}
                        >
                            <Lock className="h-3.5 w-3.5" />
                            Cerrar caja
                        </button>
                    </div>
                )}

                {cerrada && cajaAbiertaHoy.cierre && (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                            Cerrada a las <span className="tabular-nums">{formatTime(cajaAbiertaHoy.cierre.created_at)}</span>
                        </span>
                        {cajaAbiertaHoy.cierre.diferencia !== 0 && (
                            <span
                                className={`font-semibold ${NUM} ${cajaAbiertaHoy.cierre.diferencia > 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}
                            >
                                Dif. {cajaAbiertaHoy.cierre.diferencia > 0 ? '+' : ''}
                                {formatCurrency(cajaAbiertaHoy.cierre.diferencia)}
                            </span>
                        )}
                        {cierreDatos && <EstadoCierreBadge estado={cierreDatos.estado as any} size="sm" />}
                    </div>
                )}
            </div>

            {/* Avisos del cierre (solo cuando aplica) */}
            {cerrada && cierreDatos?.estado === 'RECHAZADA' && cierreDatos.observaciones_rechazo && (
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-rose-50/60 px-4 py-2.5 text-xs dark:border-white/[0.07] dark:bg-rose-500/[0.06]">
                    <p className="flex items-start gap-1.5 text-rose-800 dark:text-rose-200">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                            <strong>Cierre rechazado:</strong> {cierreDatos.observaciones_rechazo}
                            {cierreDatos.requiere_reapertura && ' · requiere reapertura de caja'}
                        </span>
                    </p>
                    {onCorregirClick && (
                        <button onClick={onCorregirClick} className={BTN_PRIMARY}>
                            <Wrench className="h-3.5 w-3.5" />
                            Corregir cierre
                        </button>
                    )}
                </div>
            )}
            {cerrada && (cierreDatos?.estado === 'CONSOLIDADA' || cierreDatos?.estado === 'PENDIENTE') && (
                <p className="flex items-center gap-1.5 border-b border-slate-200 px-4 py-2 text-xs text-slate-500 dark:border-white/[0.07] dark:text-slate-400">
                    {cierreDatos.estado === 'CONSOLIDADA' ? (
                        <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Tu cierre fue consolidado y aprobado
                        </>
                    ) : (
                        <>
                            <Hourglass className="h-3.5 w-3.5 text-amber-500" /> Tu cierre está pendiente de verificación por el administrador
                        </>
                    )}
                </p>
            )}

            {/* ── Cuadre: apertura · entradas · salidas · efectivo esperado ── */}
            <div className="grid grid-cols-1 gap-px bg-slate-200 sm:grid-cols-2 xl:grid-cols-4 dark:bg-white/[0.07]">
                {/* Apertura */}
                <div className={`${col} ${acento(apertura, 'border-t-blue-500')}`}>
                    <div className="flex items-center justify-between">
                        <p className={EYEBROW}>Apertura</p>
                        <span className={`${ICONO} bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300`}>
                            <Wallet className="h-3.5 w-3.5" />
                        </span>
                    </div>
                    <p className={monto(apertura, 'text-blue-700 dark:text-blue-300')}>{formatCurrency(apertura)}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">monto inicial de la caja</p>
                </div>

                {/* Entradas */}
                <div className={`${col} ${acento(totalIngresos, 'border-t-emerald-500')}`}>
                    <div className="flex items-center justify-between">
                        <p className={EYEBROW}>Entradas</p>
                        <span className={`${ICONO} bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300`}>
                            <TrendingUp className="h-3.5 w-3.5" />
                        </span>
                    </div>
                    <p className={monto(totalIngresos, 'text-emerald-600 dark:text-emerald-400')}>
                        {Number(totalIngresos) ? '+' : ''}
                        {formatCurrency(totalIngresos)}
                    </p>
                    {desgloseIngresos.length > 0 ? (
                        <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/[0.05] dark:border-white/[0.05]">
                            {desgloseIngresos.map((ingreso: DesgloseIngreso, idx: number) => (
                                <div key={idx} className={fila}>
                                    <span className="truncate text-slate-600 dark:text-slate-300">{ingreso.nombre}</span>
                                    <span className={`text-slate-800 dark:text-slate-200 ${NUM}`}>{formatCurrency(ingreso.total)}</span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-[11px] text-slate-400">Sin entradas</p>
                    )}
                    {(Number(datosActualizados?.ventasCreditoTotales) > 0 || totalVentasRef > 0) && (
                        <div className="mt-auto rounded-md bg-violet-50/60 px-2.5 py-1.5 dark:bg-violet-500/[0.06]">
                            {Number(datosActualizados?.ventasCreditoTotales) > 0 && (
                                <div className={fila}>
                                    <span className="text-slate-500 dark:text-slate-400">Crédito (no entra a caja)</span>
                                    <span className={`text-slate-600 dark:text-slate-300 ${NUM}`}>
                                        {formatCurrency(datosActualizados.ventasCreditoTotales)}
                                    </span>
                                </div>
                            )}
                            {totalVentasRef > 0 && (
                                <div className={`${fila} font-medium`}>
                                    <span className="text-slate-700 dark:text-slate-200">Total ventas</span>
                                    <span className={`text-violet-600 dark:text-violet-400 ${NUM}`}>{formatCurrency(totalVentasRef)}</span>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Salidas */}
                <div className={`${col} ${acento(totalEgresos, 'border-t-rose-500')}`}>
                    <div className="flex items-center justify-between">
                        <p className={EYEBROW}>Salidas</p>
                        <span className={`${ICONO} bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300`}>
                            <TrendingDown className="h-3.5 w-3.5" />
                        </span>
                    </div>
                    <p className={monto(totalEgresos, 'text-rose-600 dark:text-rose-400')}>
                        {Number(totalEgresos) ? '−' : ''}
                        {formatCurrency(totalEgresos)}
                    </p>
                    {desgloseEgresos.length > 0 ||
                    Number(datosActualizados?.sumatorialAnulaciones) > 0 ||
                    Number(datosActualizados?.sumatorialVueltos) > 0 ? (
                        <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/[0.05] dark:border-white/[0.05]">
                            {desgloseEgresos.map((egreso: DesgloseEgreso, idx: number) => (
                                <div key={idx} className={fila}>
                                    <span className="truncate text-slate-600 dark:text-slate-300">{egreso.nombre}</span>
                                    <span className={`text-rose-600 dark:text-rose-400 ${NUM}`}>{formatCurrency(egreso.total)}</span>
                                </div>
                            ))}
                            {Number(datosActualizados?.sumatorialAnulaciones) > 0 && (
                                <div className={fila} title="Referencia: no se resta del efectivo">
                                    <span className="text-slate-400">Anulaciones (ref.)</span>
                                    <span className={`text-slate-400 ${NUM}`}>{formatCurrency(datosActualizados.sumatorialAnulaciones)}</span>
                                </div>
                            )}
                            {Number(datosActualizados?.sumatorialVueltos) > 0 && (
                                <div className={fila} title="Referencia: el cambio ya está descontado de las ventas en efectivo">
                                    <span className="text-slate-400">Cambio dado (ya descontado)</span>
                                    <span className={`text-slate-400 ${NUM}`}>{formatCurrency(datosActualizados.sumatorialVueltos)}</span>
                                </div>
                            )}
                        </div>
                    ) : (
                        <p className="text-[11px] text-slate-400">Sin salidas</p>
                    )}
                </div>

                {/* Total esperado (efectivo + transf./QR): el dato que importa al cerrar */}
                <div className={`${col} border-t-amber-500 !bg-amber-50/50 dark:!bg-amber-500/[0.06]`}>
                    <div className="flex items-center justify-between">
                        <p className={`${EYEBROW} !text-amber-700 dark:!text-amber-300`}>Total esperado</p>
                        <span className={`${ICONO} bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300`}>
                            <Banknote className="h-3.5 w-3.5" />
                        </span>
                    </div>
                    <p className={`${NUM} text-2xl font-semibold text-amber-700 dark:text-amber-300`}>
                        {formatCurrency(Number(efectivoEsp || 0) + transfNeto)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">efectivo + transferencias/QR</p>
                    <div className={`${fila} border-t border-amber-100 dark:border-amber-500/15`}>
                        <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                            <Banknote className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> Efectivo en caja
                        </span>
                        <span className={`${NUM} font-semibold text-emerald-700 dark:text-emerald-300`}>{formatCurrency(efectivoEsp)}</span>
                    </div>
                    <div className={fila}>
                        <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                            <ArrowLeftRight className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" /> Transf./QR (banco)
                        </span>
                        <span className={`${NUM} font-semibold ${transfNeto ? 'text-blue-700 dark:text-blue-300' : 'text-slate-400'}`}>
                            {formatCurrency(transfNeto)}
                        </span>
                    </div>
                    {medios && (
                        <>
                            <button
                                onClick={() => setDesgloseExpanded(!desgloseExpanded)}
                                className="flex w-full items-center justify-between text-[11px] font-semibold tracking-wider text-violet-700 uppercase hover:text-violet-800 dark:text-violet-300"
                            >
                                Entradas / salidas por medio
                                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${desgloseExpanded ? 'rotate-180' : ''}`} />
                            </button>
                            {desgloseExpanded && (
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr>
                                            <th />
                                            <th className={`${TH} text-right`}>Efectivo</th>
                                            <th className={`${TH} text-right`}>Transf.</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                        {[
                                            { l: 'Entradas', ef: medios.entradas.efectivo, tr: medios.entradas.transferencia },
                                            { l: 'Salidas', ef: medios.salidas.efectivo, tr: medios.salidas.transferencia },
                                        ].map((r) => (
                                            <tr key={r.l}>
                                                <td className="py-1 text-slate-600 dark:text-slate-300">{r.l}</td>
                                                <td className={`py-1 text-right text-slate-700 dark:text-slate-200 ${NUM}`}>
                                                    {formatCurrency(r.ef)}
                                                </td>
                                                <td className={`py-1 text-right text-slate-700 dark:text-slate-200 ${NUM}`}>
                                                    {formatCurrency(r.tr)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </>
                    )}
                </div>
            </div>
        </section>
    );
}
