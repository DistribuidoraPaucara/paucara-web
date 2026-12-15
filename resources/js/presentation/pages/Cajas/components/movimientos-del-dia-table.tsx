/**
 * Component: MovimientosDelDiaTable
 *
 * Responsabilidades:
 * ✅ Renderizar tabla de movimientos de caja del día
 * ✅ Mostrar columnas: Hora, Tipo, Descripción, Documento, Monto
 * ✅ Indicadores visuales de ingresos/egresos
 * ✅ Agrupar movimientos por tipo
 * ✅ Resumen de totales por tipo
 */

import type { AperturaCaja, MovimientoCaja } from '@/domain/entities/cajas';
import { formatCurrency, formatDateTime, getMovimientoColor, toNumber } from '@/lib/cajas.utils';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import {
    AlertTriangle,
    ArrowDown,
    ArrowDownRight,
    ArrowUp,
    ArrowUpDown,
    ArrowUpRight,
    ClipboardList,
    Download,
    Printer,
    Search,
    SlidersHorizontal,
    User,
    Wallet,
    X,
} from 'lucide-react';
import React, { useState } from 'react';

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/presentation/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/presentation/components/ui/dropdown-menu';
import { Eye, Loader2, MoreHorizontal, Trash2 } from 'lucide-react';

interface Props {
    cajaAbiertaHoy: AperturaCaja | null;
    movimientosHoy: MovimientoCaja[];
    efectivoEsperado?: {
        apertura: number;
        ventas_efectivo: number;
        pagos_credito: number;
        gastos: number;
        pagos_sueldo?: number; // ✅ NUEVO
        anticipos?: number; // ✅ NUEVO
        anulaciones?: number; // ✅ NUEVO
        total_egresos?: number; // ✅ NUEVO: Total de todos los egresos
        total: number;
    };
    ventasPorTipoPago?: Array<{ tipo: string; total: number; count: number }>; // ✅ Viene del backend
    ventasPorEstado?: Array<{ estado: string; total: number; count: number }>; // ✅ Viene del backend
    pagosPorTipoPago?: Array<{ tipo: string; total: number; count: number }>; // ✅ Viene del backend
    gastosPorTipoPago?: Array<{ tipo: string; total: number; count: number }>; // ✅ Viene del backend
    ventasTotales?: number; // ✅ NUEVO: Total de ventas de CierreCajaService
    ventasAnuladas?: number; // ✅ NUEVO: Ventas anuladas de CierreCajaService
    ventasCredito?: number; // ✅ NUEVO: Ventas a crédito de CierreCajaService
    sumatorialCompras?: number; // ✅ NUEVO: Sumatoria de compras de CierreCajaService
    sumatorialDevoluciones?: number; // ✅ NUEVO (2026-03-09): Sumatoria de devoluciones
    sumatorialServicio?: number; // ✅ NUEVO (2026-03-09): Sumatoria de servicios
    detallesPagoDesglosado?: Array<{ tipo_pago_id: number; tipo: string; total: number; cantidad: number }>; // ✅ NUEVO: Desglose de pagos desde detalles_pago_venta
    totalDetallesPago?: number; // ✅ NUEVO: Dinero real pagado por ventas (desde detalles_pago_venta)
    cargandoDatos?: boolean; // ✅ NUEVO: Indicador si se están cargando datos del servidor
}

// ✅ NUEVO: Función para detectar discrepancias en ventas
const tieneDiscrepancia = (movimiento: MovimientoCaja): boolean => {
    if (!movimiento.venta) return false;

    const montoMovimiento = Number(movimiento.monto);
    const totalVenta = Number(movimiento.venta.total ?? 0);
    const montoPagado = Number(movimiento.venta.monto_pagado ?? 0);

    // Discrepancia 1: El monto del movimiento no coincide con el total de la venta
    if (Math.abs(montoMovimiento - totalVenta) > 0.01) {
        return true;
    }

    // Discrepancia 2: El monto del movimiento no coincide con el monto pagado
    if (Math.abs(montoMovimiento - montoPagado) > 0.01) {
        return true;
    }

    return false;
};

const NUM = 'font-mono tabular-nums tracking-tight';
const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
const LABEL = 'block text-[10px] font-medium tracking-wide text-slate-400 uppercase dark:text-slate-500';
const CAMPO =
    'h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-white/[0.08] dark:bg-[#10151c] dark:text-slate-100 dark:[color-scheme:dark]';
const BTN_GHOST =
    'inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-white/[0.08] dark:bg-transparent dark:text-slate-200 dark:hover:bg-white/[0.04]';
export function MovimientosDelDiaTable({
    cajaAbiertaHoy,
    movimientosHoy,
    efectivoEsperado,
    ventasPorTipoPago = [],
    ventasPorEstado = [],
    pagosPorTipoPago = [],
    gastosPorTipoPago = [],
    ventasTotales = 0,
    ventasAnuladas = 0,
    ventasCredito = 0,
    sumatorialCompras = 0,
    sumatorialDevoluciones = 0,
    sumatorialServicio = 0,
    detallesPagoDesglosado = [],
    totalDetallesPago = 0,
    cargandoDatos = false,
}: Props) {
    console.log('MovimientosDelDiaTable - Props recibidos:', {
        cajaAbiertaHoy,
        movimientosHoy,
        efectivoEsperado,
        ventasPorTipoPago,
        ventasPorEstado,
        pagosPorTipoPago,
        gastosPorTipoPago,
        ventasTotales,
        ventasAnuladas,
        ventasCredito,
        cargandoDatos,
    });
    const [filtroTipo, setFiltroTipo] = useState<string | null>(null);
    const [filtroFechaDesde, setFiltroFechaDesde] = useState<string>('');
    const [filtroFechaHasta, setFiltroFechaHasta] = useState<string>('');
    const [filtroSigno, setFiltroSigno] = useState<'todos' | 'ingresos' | 'egresos'>('todos');
    const [busquedaDescripcion, setBusquedaDescripcion] = useState<string>('');
    const [montoMin, setMontoMin] = useState<string>('');
    const [montoMax, setMontoMax] = useState<string>('');
    const [filtroUsuario, setFiltroUsuario] = useState<string>('');
    const [filtroTipoPago, setFiltroTipoPago] = useState<string>('');
    const [filtroEstadoVenta, setFiltroEstadoVenta] = useState<'todos' | 'APROBADO' | 'ANULADO'>('todos'); // ✅ NUEVO: Filtro estado venta
    const [ordenarPor, setOrdenarPor] = useState<'fecha' | 'monto' | 'tipo'>('fecha');
    const [ordenAscendente, setOrdenAscendente] = useState(false);
    const [filtrosVisibles, setFiltrosVisibles] = useState(false);
    const [mostrarModalImpresion, setMostrarModalImpresion] = useState(false);
    const [mostrarModalMovimientoIndividual, setMostrarModalMovimientoIndividual] = useState(false);
    const [movimientoSeleccionado, setMovimientoSeleccionado] = useState<MovimientoCaja | null>(null);
    const [mostrarDialogoEliminacion, setMostrarDialogoEliminacion] = useState(false);
    const [movimientoAEliminar, setMovimientoAEliminar] = useState<MovimientoCaja | null>(null);
    const [eliminandoMovimiento, setEliminandoMovimiento] = useState(false);
    const [mostrarModalVenta, setMostrarModalVenta] = useState(false);
    const [movimientoVentaSeleccionado, setMovimientoVentaSeleccionado] = useState<MovimientoCaja | null>(null);
    const [movimientosExpandidos, setMovimientosExpandidos] = useState<Set<number>>(() => {
        const expandidos = new Set<number>();
        movimientosHoy.forEach((mov) => {
            if (mov.venta) {
                expandidos.add(mov.id);
            }
        });
        return expandidos;
    });

    if (!cajaAbiertaHoy || movimientosHoy.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-12 text-center dark:border-white/[0.07] dark:bg-[#10151c]">
                <ClipboardList className="h-5 w-5 text-slate-300 dark:text-slate-600" />
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Aún no hay movimientos</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                    {!cajaAbiertaHoy ? 'Abra una caja para registrar movimientos' : 'Los movimientos aparecerán aquí cuando se registren'}
                </p>
            </div>
        );
    }

    // ✅ NUEVO: Determinar si la caja es de hoy o de otro día
    const fechaApertura = new Date(cajaAbiertaHoy.fecha);
    const hoy = new Date();
    const esHoy = fechaApertura.toDateString() === hoy.toDateString();
    const etiquetaPeriodo = esHoy ? 'del Día' : `desde ${fechaApertura.toLocaleDateString('es-BO', { month: 'short', day: 'numeric' })}`;

    const esAprobada = (codigo?: string) => codigo === 'APROBADO' || codigo === 'APROBADA';

    // ✅ MEJORADO: Agrupar movimientos por tipo, EXCLUYENDO ventas anuladas del tipo VENTA y ANULADO-VENTA
    const movimientosAgrupados = movimientosHoy.reduce((acc: Record<string, MovimientoCaja[]>, mov) => {
        const tipo = mov.tipo_operacion.nombre;

        // ✅ NUEVO: Excluir el tipo ANULADO-VENTA completamente
        if (tipo === 'Venta Anulada' || tipo === 'ANULADO-VENTA') {
            return acc; // Saltar movimientos de tipo ANULADO-VENTA
        }

        // 🔴 IMPORTANTE: Si es VENTA, solo contar si está APROBADA (excluir ANULADAS)
        if (tipo === 'Venta' || tipo === 'VENTA') {
            if (!esAprobada(mov.venta?.estado_documento?.codigo)) {
                return acc; // Saltar ventas no aprobadas
            }
        }

        if (!acc[tipo]) {
            acc[tipo] = [];
        }
        acc[tipo].push(mov);
        return acc;
    }, {});

    // ✅ NUEVO: Obtener tipos únicos y calcular totales
    const totalesPorTipo = Object.entries(movimientosAgrupados)
        .filter(([tipo]) => tipo !== 'Venta Anulada' && tipo !== 'ANULADO-VENTA') // ✅ NUEVO: Excluir ANULADO-VENTA
        .map(([tipo, movs]) => {
            // ✅ ACTUALIZADO (2026-04-29): Para VENTA, usar totalDetallesPago (dinero real pagado desde detalles_pago_venta)
            // Para otros tipos, sumar los montos localmente PERO solo si están APROBADOS
            if (tipo === 'Venta' || tipo === 'VENTA') {
                return {
                    tipo,
                    total: totalDetallesPago || 0, // Usar dinero real pagado (desde detalles_pago_venta)
                    // Ventas distintas: una venta con pago mixto puede tener más de un movimiento
                    count: new Set(movs.map((m) => m.venta_id ?? `mov-${m.id}`)).size,
                };
            }

            // ✅ CORREGIDO (2026-04-30): Filtrar solo movimientos APROBADOS antes de sumar
            const movsAprobados = movs.filter((m) => {
                // Las anulaciones siempre apuntan a una venta ANULADA: se cuentan todas
                if (m.tipo_operacion.codigo?.toUpperCase() === 'ANULACION') return true;
                // Para movimientos con venta asociada, verificar que esté aprobada
                if (m.venta?.estado_documento) {
                    return esAprobada(m.venta.estado_documento.codigo);
                }
                // Para otros movimientos sin venta (gastos, etc.), incluirlos
                return true;
            });

            return {
                tipo,
                total: movsAprobados.reduce((sum, m) => sum + m.monto, 0),
                count: movsAprobados.length,
            };
        });

    // ✅ CORREGIDO (2026-04-30): Si hay totalDetallesPago pero NO hay movimiento VENTA en movimientosHoy,
    // agregar un card de VENTA manual (puede ocurrir si los movimientos aún no se crean en backend)
    const tieneVentaEnTotales = totalesPorTipo.some((t) => t.tipo === 'Venta' || t.tipo === 'VENTA');
    if (totalDetallesPago > 0 && !tieneVentaEnTotales) {
        // Sin movimientos de venta: contar las ventas en efectivo/QR del desglose (no la cantidad de medios de pago)
        const ventasContado = detallesPagoDesglosado
            .filter((d) => ['EFECTIVO', 'TRANSFERENCIA/QR'].includes((d as { codigo?: string }).codigo ?? ''))
            .reduce((n, d) => n + (d.cantidad || 0), 0);
        totalesPorTipo.unshift({ tipo: 'Venta', total: totalDetallesPago, count: ventasContado });
    }

    // Monto de anulaciones: el del backend (CierreCajaService). La cantidad sale de los movimientos de anulación.
    const anulacionIndex = totalesPorTipo.findIndex((t) => t.tipo === 'Anulación' || t.tipo === 'ANULACION');
    if (ventasAnuladas > 0) {
        if (anulacionIndex >= 0) {
            totalesPorTipo[anulacionIndex] = { ...totalesPorTipo[anulacionIndex], total: -ventasAnuladas };
        } else {
            totalesPorTipo.push({ tipo: 'Anulación', total: -ventasAnuladas, count: 0 });
        }
    }

    // ✅ NUEVO: Agrupar movimientos por tipo de pago y calcular totales
    const movimientosAgrupadosPorTipoPago = movimientosHoy.reduce((acc: Record<string, any[]>, mov: any) => {
        const tipoPagoNombre = mov.tipo_pago?.nombre || 'Sin tipo de pago';
        if (!acc[tipoPagoNombre]) {
            acc[tipoPagoNombre] = [];
        }
        acc[tipoPagoNombre].push(mov);
        return acc;
    }, {});

    const totalesPorTipoPago = Object.entries(movimientosAgrupadosPorTipoPago).map(([tipoPago, movs]: [string, any]) => ({
        tipoPago,
        total: movs.reduce((sum, m) => sum + m.monto, 0),
        count: movs.length,
    }));

    // ✅ MEJORADO: ventasPorTipoPago ahora viene del backend (MovimientoCajaService)
    // No calcular localmente, simplemente usar lo que viene en props

    // ✅ NUEVO: Calcular rango de IDs de venta (venta_id)
    const calcularRangoVentas = () => {
        if (movimientosHoy.length === 0) return null;

        // Extraer IDs de venta válidos
        const ventaIds = movimientosHoy.map((mov) => mov.venta_id).filter((id): id is number => id !== null && id !== undefined && id > 0);

        if (ventaIds.length === 0) return null;

        const minId = Math.min(...ventaIds);
        const maxId = Math.max(...ventaIds);
        const totalVentas = ventaIds.length;

        return { minId, maxId, totalVentas };
    };

    const rangoVentas = calcularRangoVentas();

    // ✅ Obtener usuarios únicos
    const usuariosUnicos = Array.from(new Set(movimientosHoy.map((mov) => mov.usuario?.name || 'Sin Usuario')))
        .filter((u) => u !== 'Sin Usuario')
        .sort();

    // Tipos de pago presentes, con cuántos movimientos tiene cada uno
    const tiposPagoUnicos = Object.entries(
        movimientosHoy.reduce((acc: Record<string, number>, mov) => {
            const nombre = mov.tipo_pago?.nombre || 'Sin tipo de pago';
            acc[nombre] = (acc[nombre] ?? 0) + 1;
            return acc;
        }, {}),
    ).sort((x, y) => y[1] - x[1]);

    const filtrosExtra = [filtroFechaDesde || filtroFechaHasta, montoMin || montoMax, filtroEstadoVenta !== 'todos'].filter(Boolean).length;

    const chipsFiltro: { clave: string; texto: string; quitar: () => void }[] = [
        ...(filtroTipo ? [{ clave: 'tipo', texto: filtroTipo, quitar: () => setFiltroTipo(null) }] : []),
        ...(filtroSigno !== 'todos'
            ? [{ clave: 'signo', texto: filtroSigno === 'ingresos' ? 'Ingresos' : 'Egresos', quitar: () => setFiltroSigno('todos') }]
            : []),
        ...(filtroTipoPago ? [{ clave: 'pago', texto: filtroTipoPago, quitar: () => setFiltroTipoPago('') }] : []),
        ...(filtroUsuario ? [{ clave: 'usuario', texto: filtroUsuario, quitar: () => setFiltroUsuario('') }] : []),
        ...(busquedaDescripcion ? [{ clave: 'q', texto: `“${busquedaDescripcion}”`, quitar: () => setBusquedaDescripcion('') }] : []),
        ...(filtroFechaDesde || filtroFechaHasta
            ? [
                  {
                      clave: 'fecha',
                      texto: `Fecha ${filtroFechaDesde || '…'} → ${filtroFechaHasta || '…'}`,
                      quitar: () => {
                          setFiltroFechaDesde('');
                          setFiltroFechaHasta('');
                      },
                  },
              ]
            : []),
        ...(montoMin || montoMax
            ? [
                  {
                      clave: 'monto',
                      texto: `Bs ${montoMin || '0'} – ${montoMax || '∞'}`,
                      quitar: () => {
                          setMontoMin('');
                          setMontoMax('');
                      },
                  },
              ]
            : []),
        ...(filtroEstadoVenta !== 'todos'
            ? [{ clave: 'estado', texto: filtroEstadoVenta === 'ANULADO' ? 'Ventas anuladas' : 'Ventas aprobadas', quitar: () => setFiltroEstadoVenta('todos') }]
            : []),
    ];

    const limpiarFiltros = () => {
        setFiltroTipo(null);
        setFiltroSigno('todos');
        setFiltroTipoPago('');
        setFiltroUsuario('');
        setBusquedaDescripcion('');
        setFiltroFechaDesde('');
        setFiltroFechaHasta('');
        setMontoMin('');
        setMontoMax('');
        setFiltroEstadoVenta('todos');
    };

    // ✅ NUEVO: Filtrar movimientos por múltiples criterios
    let movimientosAMostrar = movimientosHoy.filter((mov) => {
        // 1️⃣ Filtro por tipo
        if (filtroTipo && mov.tipo_operacion.nombre !== filtroTipo) {
            return false;
        }

        // 2️⃣ Filtro por rango de fechas
        if (filtroFechaDesde || filtroFechaHasta) {
            const fechaMov = new Date(mov.fecha).toISOString().split('T')[0];
            const desde = filtroFechaDesde ? filtroFechaDesde : '1900-01-01';
            const hasta = filtroFechaHasta ? filtroFechaHasta : '2100-12-31';
            if (!(fechaMov >= desde && fechaMov <= hasta)) {
                return false;
            }
        }

        // 3️⃣ Filtro por signo (ingreso/egreso)
        const monto = toNumber(mov.monto);
        if (filtroSigno === 'ingresos' && monto < 0) {
            return false;
        }
        if (filtroSigno === 'egresos' && monto > 0) {
            return false;
        }

        // 4️⃣ Filtro por descripción (búsqueda)
        if (busquedaDescripcion) {
            const busqueda = busquedaDescripcion.toLowerCase();
            const coincide =
                mov.observaciones?.toLowerCase().includes(busqueda) ||
                mov.numero_documento?.toLowerCase().includes(busqueda) ||
                mov.tipo_operacion.nombre.toLowerCase().includes(busqueda);
            if (!coincide) {
                return false;
            }
        }

        // 5️⃣ Filtro por rango de monto
        if (montoMin || montoMax) {
            const montoAbsoluto = Math.abs(monto);
            const min = montoMin ? parseFloat(montoMin) : 0;
            const max = montoMax ? parseFloat(montoMax) : Infinity;
            if (!(montoAbsoluto >= min && montoAbsoluto <= max)) {
                return false;
            }
        }

        // 6️⃣ Filtro por usuario
        if (filtroUsuario) {
            const nombreUsuario = mov.usuario?.name || 'Sin Usuario';
            if (nombreUsuario !== filtroUsuario) {
                return false;
            }
        }

        // 7️⃣ Filtro por tipo de pago
        if (filtroTipoPago && (mov.tipo_pago?.nombre || 'Sin tipo de pago') !== filtroTipoPago) {
            return false;
        }

        // 8️⃣ Filtro por estado de venta (APROBADO/ANULADO) - ✅ NUEVO
        if (filtroEstadoVenta !== 'todos' && mov.venta?.estado_documento) {
            if (mov.venta.estado_documento.codigo !== filtroEstadoVenta) {
                return false;
            }
        }

        return true;
    });

    // ✅ Aplicar ordenamiento (formato tabla de ventas: clic en encabezado alterna asc/desc)
    movimientosAMostrar = [...movimientosAMostrar].sort((a, b) => {
        let comparacion = 0;
        switch (ordenarPor) {
            case 'fecha':
                comparacion = new Date(a.fecha).getTime() - new Date(b.fecha).getTime();
                break;
            case 'monto':
                comparacion = Math.abs(toNumber(a.monto)) - Math.abs(toNumber(b.monto));
                break;
            case 'tipo':
                comparacion = a.tipo_operacion.nombre.localeCompare(b.tipo_operacion.nombre);
                break;
            default:
                comparacion = 0;
        }
        return ordenAscendente ? comparacion : -comparacion;
    });

    // ✅ Formato compartido con la tabla de ventas
    const sumaNeta = movimientosAMostrar.reduce((acc, m) => acc + toNumber(m.monto), 0);
    const ingresosVista = movimientosAMostrar.reduce((acc, m) => acc + Math.max(0, toNumber(m.monto)), 0);
    const egresosVista = movimientosAMostrar.reduce((acc, m) => acc + Math.min(0, toNumber(m.monto)), 0);

    const fechaCorta = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
    const horaCorta = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' }) : '');

    const handleSort = (field: 'fecha' | 'monto' | 'tipo') => {
        if (ordenarPor === field) {
            setOrdenAscendente((prev) => !prev);
        } else {
            setOrdenarPor(field);
            setOrdenAscendente(false);
        }
    };

    const SortIcon = ({ field }: { field: 'fecha' | 'monto' | 'tipo' }) => {
        if (ordenarPor !== field) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
        return ordenAscendente ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />;
    };

    const TH = 'h-8 px-3 text-left text-[10px] font-medium tracking-wider whitespace-nowrap text-slate-500 uppercase dark:text-slate-400';
    const TH_SORT = `${TH} cursor-pointer select-none transition hover:text-blue-700 dark:hover:text-blue-300`;
    const ICON_BTN =
        'inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';

    // ✅ Función para exportar movimientos a CSV
    const exportarACSV = () => {
        const headers = ['Fecha/Hora', 'Tipo', 'Descripción', 'Documento', 'Monto', 'Usuario'];
        const rows = movimientosAMostrar.map((mov) => [
            new Date(mov.fecha).toLocaleString('es-BO'),
            mov.tipo_operacion.nombre,
            mov.observaciones || '',
            mov.numero_documento || '',
            mov.monto,
            mov.usuario?.name || 'Sin Usuario',
        ]);

        const csv = [headers.join(','), ...rows.map((row) => row.map((cell) => `"${cell}"`).join(','))].join('\n');

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `movimientos-caja-${new Date().toISOString().split('T')[0]}.csv`);
        link.click();
    };

    // ✅ NUEVO: Función para toggle expandir/contraer movimiento
    const toggleMovimientoExpandido = (movimientoId: number) => {
        const nuevoExpandidos = new Set(movimientosExpandidos);
        if (nuevoExpandidos.has(movimientoId)) {
            nuevoExpandidos.delete(movimientoId);
        } else {
            nuevoExpandidos.add(movimientoId);
        }
        setMovimientosExpandidos(nuevoExpandidos);
    };

    // ✅ NUEVO: Función para eliminar movimiento
    const handleEliminarMovimiento = async () => {
        if (!movimientoAEliminar) return;

        setEliminandoMovimiento(true);
        try {
            const response = await fetch(`/cajas/movimiento/${movimientoAEliminar.id}/eliminar`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content || '',
                },
            });

            if (!response.ok) {
                const data = await response.json();
                console.error('❌ Error al eliminar movimiento:', data);
                alert(`Error: ${data.message || 'No se pudo eliminar el movimiento'}`);
                return;
            }

            const data = await response.json();
            console.log('✅ Movimiento eliminado:', data);

            // Mostrar notificación de éxito
            alert('✅ Movimiento eliminado exitosamente');

            // Recargar la página
            window.location.reload();
        } catch (error) {
            console.error('❌ Error en solicitud de eliminación:', error);
            alert('Error al eliminar el movimiento');
        } finally {
            setEliminandoMovimiento(false);
            setMostrarDialogoEliminacion(false);
            setMovimientoAEliminar(null);
        }
    };

    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]">
            {/* Encabezado compacto */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-200 px-4 py-2 dark:border-white/[0.07]">
                <ClipboardList className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Movimientos {etiquetaPeriodo.toLowerCase()}</h3>
                <span className={`rounded-full bg-slate-100 px-2 text-[11px] font-semibold text-slate-600 dark:bg-white/[0.06] dark:text-slate-300 ${NUM}`}>
                    {movimientosHoy.length}
                </span>
                {rangoVentas && (
                    <span className="ml-auto text-[11px] text-slate-500 dark:text-slate-400" title="Rango de números de venta de esta caja">
                        Ventas <b className={`text-blue-600 dark:text-blue-400 ${NUM}`}>#{rangoVentas.minId} – #{rangoVentas.maxId}</b>
                    </span>
                )}
            </div>

            <div className="space-y-3 p-4">
                {/* Barra de filtros: el tipo de operación se elige en las tarjetas de abajo */}
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[13rem] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                            type="search"
                            placeholder="Buscar descripción, folio o tipo…"
                            value={busquedaDescripcion}
                            onChange={(e) => setBusquedaDescripcion(e.target.value)}
                            aria-label="Buscar movimientos"
                            className={`${CAMPO} w-full pl-8`}
                        />
                    </div>

                    <div className="inline-flex h-8 items-center rounded-md bg-slate-100 p-0.5 dark:bg-white/[0.05]" role="group" aria-label="Ingresos o egresos">
                        {(
                            [
                                ['todos', 'Todos', null],
                                ['ingresos', 'Ingresos', ArrowUpRight],
                                ['egresos', 'Egresos', ArrowDownRight],
                            ] as const
                        ).map(([valor, texto, Ic]) => (
                            <button
                                key={valor}
                                type="button"
                                onClick={() => setFiltroSigno(valor)}
                                aria-pressed={filtroSigno === valor}
                                className={`inline-flex h-full items-center gap-1 rounded px-2.5 text-xs font-medium transition ${
                                    filtroSigno === valor
                                        ? 'bg-white text-slate-900 shadow-sm dark:bg-[#10151c] dark:text-white'
                                        : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                                }`}
                            >
                                {Ic && <Ic className={`h-3.5 w-3.5 ${valor === 'ingresos' ? 'text-emerald-600' : 'text-rose-600'}`} />}
                                {texto}
                            </button>
                        ))}
                    </div>

                    <label className="relative inline-flex items-center">
                        <Wallet className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                        <select
                            value={filtroTipoPago}
                            onChange={(e) => setFiltroTipoPago(e.target.value)}
                            aria-label="Tipo de pago"
                            className={`${CAMPO} pr-7 pl-8 ${filtroTipoPago ? 'border-blue-400 text-blue-700 dark:text-blue-300' : ''}`}
                        >
                            <option value="">Todo tipo de pago</option>
                            {tiposPagoUnicos.map(([nombre, n]) => (
                                <option key={nombre} value={nombre}>
                                    {nombre} ({n})
                                </option>
                            ))}
                        </select>
                    </label>

                    {usuariosUnicos.length > 1 && (
                        <label className="relative inline-flex items-center">
                            <User className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                            <select
                                value={filtroUsuario}
                                onChange={(e) => setFiltroUsuario(e.target.value)}
                                aria-label="Usuario"
                                className={`${CAMPO} pr-7 pl-8 ${filtroUsuario ? 'border-blue-400 text-blue-700 dark:text-blue-300' : ''}`}
                            >
                                <option value="">Todos los usuarios</option>
                                {usuariosUnicos.map((usuario) => (
                                    <option key={usuario} value={usuario}>
                                        {usuario}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}

                    <div className="ml-auto flex items-center gap-1">
                        <button
                            type="button"
                            onClick={() => setFiltrosVisibles(!filtrosVisibles)}
                            aria-expanded={filtrosVisibles}
                            className={`${BTN_GHOST} h-8 ${filtrosVisibles || filtrosExtra > 0 ? 'border-blue-300 text-blue-700 dark:border-blue-500/40 dark:text-blue-300' : ''}`}
                        >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Más
                            {filtrosExtra > 0 && <span className="rounded-full bg-blue-600 px-1.5 text-[10px] text-white">{filtrosExtra}</span>}
                        </button>
                        <button type="button" onClick={exportarACSV} className={ICON_BTN} title="Exportar lo filtrado a CSV" aria-label="Exportar a CSV">
                            <Download className="h-4 w-4" />
                        </button>
                        {cajaAbiertaHoy && (
                            <button
                                type="button"
                                onClick={() => setMostrarModalImpresion(true)}
                                className={ICON_BTN}
                                title="Imprimir movimientos"
                                aria-label="Imprimir movimientos"
                            >
                                <Printer className="h-4 w-4" />
                            </button>
                        )}
                    </div>
                </div>

                {/* Filtros menos usados */}
                {filtrosVisibles && (
                    <div className="flex flex-wrap items-end gap-x-6 gap-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-white/[0.07] dark:bg-white/[0.02]">
                        <div>
                            <p className={`${LABEL} mb-1`}>Fecha</p>
                            <div className="flex items-center gap-1.5">
                                <input
                                    type="date"
                                    value={filtroFechaDesde}
                                    max={filtroFechaHasta || undefined}
                                    onChange={(e) => setFiltroFechaDesde(e.target.value)}
                                    className={CAMPO}
                                    aria-label="Fecha desde"
                                />
                                <span className="text-slate-400">→</span>
                                <input
                                    type="date"
                                    value={filtroFechaHasta}
                                    min={filtroFechaDesde || undefined}
                                    onChange={(e) => setFiltroFechaHasta(e.target.value)}
                                    className={CAMPO}
                                    aria-label="Fecha hasta"
                                />
                            </div>
                        </div>
                        <div>
                            <p className={`${LABEL} mb-1`}>Monto (Bs)</p>
                            <div className="flex items-center gap-1.5">
                                <input
                                    type="number"
                                    placeholder="Mín."
                                    value={montoMin}
                                    onChange={(e) => setMontoMin(e.target.value)}
                                    className={`${CAMPO} w-24`}
                                    aria-label="Monto mínimo"
                                />
                                <span className="text-slate-400">–</span>
                                <input
                                    type="number"
                                    placeholder="Máx."
                                    value={montoMax}
                                    onChange={(e) => setMontoMax(e.target.value)}
                                    className={`${CAMPO} w-24`}
                                    aria-label="Monto máximo"
                                />
                            </div>
                        </div>
                        <div>
                            <p className={`${LABEL} mb-1`}>Estado de la venta</p>
                            <div className="inline-flex h-8 items-center rounded-md bg-white p-0.5 ring-1 ring-slate-200 dark:bg-transparent dark:ring-white/[0.08]">
                                {(
                                    [
                                        ['todos', 'Todas'],
                                        ['APROBADO', 'Aprobadas'],
                                        ['ANULADO', 'Anuladas'],
                                    ] as const
                                ).map(([valor, texto]) => (
                                    <button
                                        key={valor}
                                        type="button"
                                        onClick={() => setFiltroEstadoVenta(valor)}
                                        aria-pressed={filtroEstadoVenta === valor}
                                        className={`h-full rounded px-2.5 text-xs font-medium transition ${
                                            filtroEstadoVenta === valor
                                                ? valor === 'ANULADO'
                                                    ? 'bg-rose-600 text-white'
                                                    : valor === 'APROBADO'
                                                      ? 'bg-emerald-600 text-white'
                                                      : 'bg-blue-600 text-white'
                                                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                                        }`}
                                    >
                                        {texto}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* Filtros aplicados: cada uno se quita por separado */}
                {chipsFiltro.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-slate-500">
                            <b className={`text-slate-900 dark:text-white ${NUM}`}>{movimientosAMostrar.length}</b> de {movimientosHoy.length} ·
                        </span>
                        {chipsFiltro.map((c) => (
                            <span
                                key={c.clave}
                                className="inline-flex items-center gap-1 rounded-full bg-blue-50 py-0.5 pr-1 pl-2.5 text-xs font-medium text-blue-700 dark:bg-blue-500/10 dark:text-blue-300"
                            >
                                {c.texto}
                                <button
                                    type="button"
                                    onClick={c.quitar}
                                    className="rounded-full p-0.5 hover:bg-blue-100 dark:hover:bg-blue-500/20"
                                    aria-label={`Quitar ${c.texto}`}
                                >
                                    <X className="h-3 w-3" />
                                </button>
                            </span>
                        ))}
                        <button type="button" onClick={limpiarFiltros} className="ml-1 text-xs text-slate-500 hover:text-blue-600 hover:underline">
                            Limpiar todo
                        </button>
                    </div>
                )}

                {/* Resumen por tipo de operación (bento) */}
                {totalesPorTipo.length >= 1 && (
                    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-8 dark:border-white/[0.07] dark:bg-white/[0.07]">
                        {totalesPorTipo.map(({ tipo, total, count }) => {
                            const esIngreso = total > 0;
                            const esVenta = tipo === 'Venta' || tipo === 'VENTA';
                            const mostrarDesglose = esVenta && detallesPagoDesglosado && detallesPagoDesglosado.length > 0;
                            const activo = filtroTipo === tipo;
                            const codigoTipo = (movimientosHoy.find((m) => m.tipo_operacion.nombre === tipo)?.tipo_operacion.codigo || tipo).toUpperCase();
                            const tono = ACENTO_TIPO[codigoTipo] ?? (esIngreso ? ACENTO_TIPO.VENTA : ACENTO_TIPO.GASTOS);
                            return (
                                <button
                                    key={tipo}
                                    type="button"
                                    onClick={() => setFiltroTipo(activo ? null : tipo)}
                                    className={`flex flex-col gap-0.5 border-t-2 px-3 py-2 text-left transition ${tono.borde} ${
                                        activo
                                            ? 'bg-blue-50/70 ring-2 ring-blue-500/40 ring-inset dark:bg-blue-500/[0.08]'
                                            : 'bg-white hover:bg-slate-50 dark:bg-[#10151c] dark:hover:bg-white/[0.02]'
                                    }`}
                                >
                                    <span className={`${EYEBROW} flex items-center justify-between gap-2`}>
                                        <span className="flex items-center gap-1.5 truncate">
                                            <span className={`h-1.5 w-1.5 shrink-0 rounded-sm ${tono.punto}`} />
                                            {tipo}
                                        </span>
                                        <span className="text-slate-400 tabular-nums">{count}</span>
                                    </span>
                                    <span className={`text-base font-semibold ${NUM} ${getMovimientoColor(total)}`}>
                                        {total < 0 ? '−' : ''}
                                        {formatCurrency(Math.abs(total))}
                                    </span>
                                    {mostrarDesglose && (
                                        <span className="space-y-0.5">
                                            {detallesPagoDesglosado
                                                .filter((d) => d.codigo.toUpperCase() === 'EFECTIVO' || d.codigo.toUpperCase() === 'TRANSFERENCIA/QR')
                                                .map((d, idx) => (
                                                    <span key={idx} className="flex items-center justify-between text-[11px]">
                                                        <span className="text-slate-500 dark:text-slate-400">{d.tipo}</span>
                                                        <span className={`text-slate-700 dark:text-slate-300 ${NUM}`}>{formatCurrency(d.total)}</span>
                                                    </span>
                                                ))}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}

                <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-white/[0.07]">
                    <div className="max-h-[70vh] overflow-auto">
                        <table className="w-full min-w-[860px] text-xs">
                            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#0e1620]">
                                <tr className="border-b border-slate-200 dark:border-white/[0.07]">
                                    <th className={`${TH_SORT} pl-4`} onClick={() => handleSort('fecha')}>
                                        <span className="inline-flex items-center gap-1">
                                            Hora <SortIcon field="fecha" />
                                        </span>
                                    </th>
                                    <th className={TH_SORT} onClick={() => handleSort('tipo')}>
                                        <span className="inline-flex items-center gap-1">
                                            Operación <SortIcon field="tipo" />
                                        </span>
                                    </th>
                                    <th className={TH}>Documento</th>
                                    <th className={TH}>Pago</th>
                                    <th className={TH}>Descripción</th>
                                    <th className={`${TH_SORT} text-right`} onClick={() => handleSort('monto')}>
                                        <span className="inline-flex items-center gap-1">
                                            Monto <SortIcon field="monto" />
                                        </span>
                                    </th>
                                    <th className={`${TH} w-[1%]`}>
                                        <span className="sr-only">Acciones</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                {movimientosAMostrar.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                                            Ningún movimiento coincide con los filtros.{' '}
                                            <button type="button" onClick={limpiarFiltros} className="text-blue-600 hover:underline">
                                                Limpiar filtros
                                            </button>
                                        </td>
                                    </tr>
                                )}
                                {movimientosAMostrar.map((movimiento) => {
                                    const monto = toNumber(movimiento.monto);
                                    const anulada = movimiento.venta?.estado_documento?.codigo?.toUpperCase().startsWith('ANULAD');
                                    const discrepancia = tieneDiscrepancia(movimiento);
                                    const estado = movimiento.venta?.estado_documento ?? movimiento.egreso?.estado_documento ?? null;
                                    const mismoDia = new Date(movimiento.fecha).toDateString() === new Date(cajaAbiertaHoy.fecha).toDateString();
                                    return (
                                        <tr
                                            key={movimiento.id}
                                            onClick={() => {
                                                if (movimiento.venta) {
                                                    setMovimientoVentaSeleccionado(movimiento);
                                                    setMostrarModalVenta(true);
                                                }
                                            }}
                                            className={`group border-l-[3px] transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03] ${
                                                monto >= 0 ? 'border-l-emerald-400' : 'border-l-rose-400'
                                            } ${movimiento.venta ? 'cursor-pointer' : ''} ${anulada ? 'opacity-60' : ''}`}
                                        >
                                            <td className="py-2 pr-3 pl-4 whitespace-nowrap">
                                                <span className={`font-semibold text-slate-900 dark:text-slate-100 ${NUM}`}>{horaCorta(movimiento.fecha)}</span>
                                                {!mismoDia && <span className="block text-[11px] text-slate-400">{fechaCorta(movimiento.fecha)}</span>}
                                            </td>
                                            <td className="px-3 py-2">
                                                <div className="flex flex-wrap items-center gap-1">
                                                    <TipoOperacionPill codigo={movimiento.tipo_operacion.codigo} nombre={movimiento.tipo_operacion.nombre} />
                                                    {estado && !['APROBADO', 'APROBADA'].includes(estado.codigo.toUpperCase()) && (
                                                        <EstadoPill codigo={estado.codigo} nombre={estado.nombre} />
                                                    )}
                                                    {movimiento.pago?.estado && <EstadoPagoPill estado={movimiento.pago.estado} />}
                                                </div>
                                            </td>
                                            <td className="px-3 py-2 whitespace-nowrap">
                                                {movimiento.venta_id ? (
                                                    <a
                                                        href={`/ventas/${movimiento.venta_id}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        onClick={(e) => e.stopPropagation()}
                                                        className={`font-semibold text-blue-600 hover:underline dark:text-blue-400 ${NUM}`}
                                                        title={`Abrir venta #${movimiento.venta_id} en otra pestaña`}
                                                    >
                                                        Venta #{movimiento.venta_id}
                                                    </a>
                                                ) : movimiento.pago_id ? (
                                                    <span className={`font-medium text-slate-700 dark:text-slate-200 ${NUM}`}>Pago #{movimiento.pago_id}</span>
                                                ) : movimiento.egreso_id ? (
                                                    <span className={`font-medium text-slate-700 dark:text-slate-200 ${NUM}`}>Egreso #{movimiento.egreso_id}</span>
                                                ) : (
                                                    <span className="text-slate-400">—</span>
                                                )}
                                                <span className="block text-[10px] text-slate-400 tabular-nums">
                                                    mov. #{movimiento.id}
                                                    {movimiento.numero_documento ? ` · ${movimiento.numero_documento}` : ''}
                                                </span>
                                            </td>
                                            <td className="px-3 py-2">
                                                {movimiento.tipo_pago?.nombre ? (
                                                    <PagoPill nombre={movimiento.tipo_pago.nombre} />
                                                ) : (
                                                    <span className="text-slate-400">—</span>
                                                )}
                                            </td>
                                            <td className="max-w-[280px] px-3 py-2">
                                                <div className="truncate text-slate-700 dark:text-slate-300" title={movimiento.observaciones}>
                                                    {movimiento.observaciones || <span className="text-slate-400">Sin descripción</span>}
                                                </div>
                                                {movimiento.usuario?.name && (
                                                    <div className="truncate text-[11px] text-slate-400">{movimiento.usuario.name}</div>
                                                )}
                                            </td>
                                            <td className={`px-3 py-2 text-right font-semibold whitespace-nowrap ${NUM} ${getMovimientoColor(monto)}`}>
                                                <span className="inline-flex items-center justify-end gap-1">
                                                    {discrepancia && (
                                                        <span title="El monto no coincide con el total o lo pagado de la venta">
                                                            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                                                        </span>
                                                    )}
                                                    {monto < 0 ? '−' : '+'}
                                                    {formatCurrency(Math.abs(monto))}
                                                </span>
                                            </td>
                                            <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
                                                <div className="flex items-center justify-end gap-0.5">
                                                    {movimiento.venta ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setMovimientoVentaSeleccionado(movimiento);
                                                                setMostrarModalVenta(true);
                                                            }}
                                                            className={ICON_BTN}
                                                            title={discrepancia ? 'Ver detalle (hay una diferencia de montos)' : 'Ver detalle de la venta'}
                                                            aria-label="Ver detalle de la venta"
                                                        >
                                                            <Eye className="h-4 w-4" />
                                                        </button>
                                                    ) : (
                                                        movimiento.pago_id === null && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setMovimientoSeleccionado(movimiento);
                                                                    setMostrarModalMovimientoIndividual(true);
                                                                }}
                                                                className={ICON_BTN}
                                                                title="Imprimir este movimiento"
                                                                aria-label="Imprimir este movimiento"
                                                            >
                                                                <Printer className="h-4 w-4" />
                                                            </button>
                                                        )
                                                    )}
                                                    {movimiento.tipo_operacion.codigo !== 'VENTA' && movimiento.tipo_operacion.codigo !== 'PAGO' && (
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <button type="button" className={ICON_BTN} aria-label="Más acciones">
                                                                    <MoreHorizontal className="h-4 w-4" />
                                                                </button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end" className="w-48">
                                                                <DropdownMenuItem
                                                                    onClick={() => {
                                                                        setMovimientoAEliminar(movimiento);
                                                                        setMostrarDialogoEliminacion(true);
                                                                    }}
                                                                    className="text-rose-600 focus:bg-rose-50 focus:text-rose-700 dark:text-rose-400 dark:focus:bg-rose-950/40"
                                                                >
                                                                    <Trash2 className="h-4 w-4" />
                                                                    Eliminar
                                                                </DropdownMenuItem>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Totales de lo que se ve */}
                    <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-1 border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs dark:border-white/[0.07] dark:bg-white/[0.02]">
                        <span className="mr-auto text-slate-500">
                            <b className={`text-slate-900 dark:text-white ${NUM}`}>{movimientosAMostrar.length.toLocaleString('es-BO')}</b> movimientos
                        </span>
                        <span className="text-slate-500">
                            Ingresos <b className={`text-emerald-600 dark:text-emerald-400 ${NUM}`}>{formatCurrency(ingresosVista)}</b>
                        </span>
                        <span className="text-slate-500">
                            Egresos <b className={`text-rose-600 dark:text-rose-400 ${NUM}`}>{formatCurrency(Math.abs(egresosVista))}</b>
                        </span>
                        <span className="text-slate-500">
                            Neto <b className={`text-sm ${NUM} ${getMovimientoColor(sumaNeta)}`}>{formatCurrency(sumaNeta)}</b>
                        </span>
                    </div>
                </div>

                {/* ✅ NUEVO: Modal de Impresión (Todos los movimientos) */}
                {cajaAbiertaHoy && (
                    <OutputSelectionModal
                        isOpen={mostrarModalImpresion}
                        onClose={() => setMostrarModalImpresion(false)}
                        documentoId={cajaAbiertaHoy.id}
                        tipoDocumento="caja"
                        printType="movimientos"
                        documentoInfo={{
                            numero: `Apertura #${cajaAbiertaHoy.id}`,
                            fecha: new Date(cajaAbiertaHoy.fecha).toLocaleDateString('es-ES'),
                            monto: cajaAbiertaHoy.monto_apertura,
                        }}
                    />
                )}

                {/* ✅ NUEVO: Modal de Impresión (Movimiento Individual) */}
                {movimientoSeleccionado && (
                    <OutputSelectionModal
                        isOpen={mostrarModalMovimientoIndividual}
                        onClose={() => {
                            setMostrarModalMovimientoIndividual(false);
                            setMovimientoSeleccionado(null);
                        }}
                        documentoId={movimientoSeleccionado.id}
                        tipoDocumento="movimiento"
                        documentoInfo={{
                            numero: `Movimiento #${movimientoSeleccionado.id}`,
                            fecha: new Date(movimientoSeleccionado.fecha).toLocaleDateString('es-ES'),
                            monto: movimientoSeleccionado.monto,
                        }}
                    />
                )}

                {/* ✅ NUEVO: Diálogo de Confirmación para Eliminar */}
                <AlertDialog open={mostrarDialogoEliminacion} onOpenChange={setMostrarDialogoEliminacion}>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>¿Eliminar movimiento?</AlertDialogTitle>
                            <AlertDialogDescription>
                                Se eliminará el movimiento de <strong>{movimientoAEliminar?.tipo_operacion.nombre}</strong>
                            </AlertDialogDescription>
                        </AlertDialogHeader>

                        {/* ✅ Detalles del movimiento */}
                        <div className="space-y-3 border-y border-slate-200 py-4 dark:border-slate-700">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Monto:</span>
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                    {formatCurrency(Math.abs(toNumber(movimientoAEliminar?.monto || 0)))}
                                </span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Fecha:</span>
                                <span className="text-sm text-slate-900 dark:text-slate-100">
                                    {movimientoAEliminar && formatDateTime(movimientoAEliminar.fecha)}
                                </span>
                            </div>
                            <div className="flex items-start justify-between">
                                <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Observación:</span>
                                <span className="max-w-xs text-right text-sm text-slate-900 dark:text-slate-100">
                                    {movimientoAEliminar?.observaciones || 'Sin observaciones'}
                                </span>
                            </div>
                        </div>

                        {/* ✅ Advertencia */}
                        <div className="rounded-lg border border-slate-200 p-3 dark:border-white/[0.07]">
                            <p className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" /> Esta acción no se puede deshacer.
                            </p>
                        </div>

                        {/* ✅ Botones */}
                        <div className="flex justify-end gap-3">
                            <AlertDialogCancel disabled={eliminandoMovimiento}>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                                onClick={handleEliminarMovimiento}
                                disabled={eliminandoMovimiento}
                                className="bg-rose-600 text-white hover:bg-rose-700"
                            >
                                {eliminandoMovimiento ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Eliminando...
                                    </>
                                ) : (
                                    <>
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        Eliminar
                                    </>
                                )}
                            </AlertDialogAction>
                        </div>
                    </AlertDialogContent>
                </AlertDialog>

                {/* ✅ NUEVO: Modal de Detalles de Venta */}
                <Dialog open={mostrarModalVenta} onOpenChange={setMostrarModalVenta}>
                    <DialogContent className="max-w-2xl dark:border-white/[0.07] dark:bg-[#10151c]">
                        <DialogHeader>
                            <DialogTitle className="dark:text-white">Detalles de Venta</DialogTitle>
                        </DialogHeader>

                        {movimientoVentaSeleccionado?.venta && (
                            <div className="space-y-6 py-4">
                                {/* IDs y Monto */}
                                <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 dark:border-white/[0.07] dark:bg-white/[0.07]">
                                    <div className="bg-white p-3 dark:bg-[#10151c]">
                                        <p className={EYEBROW}>ID Venta</p>
                                        <p className={`mt-1 text-base font-semibold text-slate-900 dark:text-slate-100 ${NUM}`}>
                                            #{movimientoVentaSeleccionado.venta.id}
                                        </p>
                                    </div>
                                    <div className="bg-white p-3 dark:bg-[#10151c]">
                                        <p className={EYEBROW}>ID Movimiento</p>
                                        <p className={`mt-1 text-base font-semibold text-slate-900 dark:text-slate-100 ${NUM}`}>#{movimientoVentaSeleccionado.id}</p>
                                    </div>
                                    <div className="bg-white p-3 dark:bg-[#10151c]">
                                        <p className={EYEBROW}>Monto Movimiento</p>
                                        <p
                                            className={`mt-1 text-base font-semibold ${NUM} ${movimientoVentaSeleccionado.monto > 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}
                                        >
                                            {movimientoVentaSeleccionado.monto > 0 ? '+' : ''}Bs.{' '}
                                            {Number(movimientoVentaSeleccionado.monto).toFixed(2)}
                                        </p>
                                    </div>
                                </div>

                                {/* Información General */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Número de Venta</p>
                                        <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                                            {movimientoVentaSeleccionado.venta.numero_documento || movimientoVentaSeleccionado.venta.numero}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Estado</p>
                                        <p className="mt-1">
                                            {movimientoVentaSeleccionado.venta.estado_documento ? (
                                                <EstadoPill
                                                    codigo={movimientoVentaSeleccionado.venta.estado_documento.codigo}
                                                    nombre={movimientoVentaSeleccionado.venta.estado_documento.nombre}
                                                />
                                            ) : (
                                                '-'
                                            )}
                                        </p>
                                    </div>
                                </div>

                                {/* Montos */}
                                <div className="grid grid-cols-3 gap-4 rounded-lg border border-slate-200 p-4 dark:border-white/[0.07]">
                                    <div>
                                        <p className="text-xs font-medium text-slate-600 uppercase dark:text-slate-400">Total</p>
                                        <p className={`mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100 ${NUM}`}>
                                            Bs. {Number(movimientoVentaSeleccionado.venta.total ?? 0).toFixed(2)}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs font-medium text-slate-600 uppercase dark:text-slate-400">Pagado</p>
                                        <p className={`mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100 ${NUM}`}>
                                            Bs. {Number(movimientoVentaSeleccionado.venta.monto_pagado ?? 0).toFixed(2)}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs font-medium text-slate-600 uppercase dark:text-slate-400">Pendiente</p>
                                        <p
                                            className={`mt-1 text-lg font-semibold ${NUM} ${Number(movimientoVentaSeleccionado.venta.monto_pendiente ?? 0) > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-400'}`}
                                        >
                                            Bs. {Number(movimientoVentaSeleccionado.venta.monto_pendiente ?? 0).toFixed(2)}
                                        </p>
                                    </div>
                                </div>

                                {/* Detalles de Pago */}
                                {movimientoVentaSeleccionado.venta.detallesPagoVenta &&
                                    movimientoVentaSeleccionado.venta.detallesPagoVenta.length > 0 && (
                                        <div>
                                            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Desglose de Pagos</h3>
                                            <div className="space-y-2">
                                                {movimientoVentaSeleccionado.venta.detallesPagoVenta.map((detalle, idx) => (
                                                    <div
                                                        key={idx}
                                                        className="flex items-center justify-between rounded bg-slate-50 p-3 dark:bg-slate-900/50"
                                                    >
                                                        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                                            {detalle.tipoPago?.nombre || 'Sin tipo'}
                                                        </span>
                                                        <span className="font-semibold text-slate-900 dark:text-white">
                                                            Bs. {Number(detalle.monto).toFixed(2)}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                {/* Cliente */}
                                {movimientoVentaSeleccionado.venta.cliente && (
                                    <div>
                                        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Cliente</p>
                                        <p className="mt-1 text-slate-900 dark:text-white">{movimientoVentaSeleccionado.venta.cliente.nombre}</p>
                                    </div>
                                )}

                                {/* Acciones */}
                                <div className="flex justify-end gap-2 border-t pt-4 dark:border-slate-700">
                                    <button
                                        onClick={() => setMostrarModalVenta(false)}
                                        className={BTN_GHOST}
                                    >
                                        Cerrar
                                    </button>
                                </div>
                            </div>
                        )}
                    </DialogContent>
                </Dialog>
            </div>
        </div>
    );
}

const PILL = 'inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset';

const TONOS_ESTADO: Record<string, string> = {
    APROBADO: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900',
    PENDIENTE: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900',
    BORRADOR: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
    ANULADO: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
    REGISTRADO: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-900',
};

const ETIQUETAS_ESTADO: Record<string, string> = {
    APROBADO: 'Aprobada',
    PENDIENTE: 'Pendiente',
    BORRADOR: 'Borrador',
    ANULADO: 'Anulada',
    REGISTRADO: 'Registrado',
};

function EstadoPill({ codigo, nombre }: { codigo: string; nombre?: string }) {
    const clave = codigo.toUpperCase();
    return <span className={`${PILL} ${TONOS_ESTADO[clave] ?? TONOS_ESTADO.BORRADOR}`}>{ETIQUETAS_ESTADO[clave] ?? nombre ?? codigo}</span>;
}

function EstadoPagoPill({ estado }: { estado: string }) {
    return <span className={`${PILL} ${TONOS_ESTADO[estado.toUpperCase()] ?? TONOS_ESTADO.BORRADOR}`}>{estado}</span>;
}

const TONOS_PAGO: Record<string, string> = {
    EFECTIVO: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900',
    'TRANSFERENCIA/QR': 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-900',
    CHEQUE: 'bg-purple-50 text-purple-700 ring-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:ring-purple-900',
    CREDITO: 'bg-cyan-50 text-cyan-700 ring-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:ring-cyan-900',
};

function PagoPill({ nombre }: { nombre: string }) {
    // 'Transferencia / QR' → 'TRANSFERENCIA/QR', 'Crédito' → 'CREDITO'
    const clave = nombre
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, '')
        .toUpperCase();
    return <span className={`${PILL} ${TONOS_PAGO[clave] ?? TONOS_ESTADO.BORRADOR}`}>{nombre}</span>;
}

const TONOS_TIPO_OPERACION: Record<string, string> = {
    VENTA: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900',
    PAGO: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-900',
    GASTOS: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
    APERTURA: 'bg-purple-50 text-purple-700 ring-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:ring-purple-900',
    CIERRE: 'bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:ring-indigo-900',
    AJUSTE: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900',
    COMPRA: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:ring-orange-900',
    ANULACION: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
    CREDITO: 'bg-cyan-50 text-cyan-700 ring-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:ring-cyan-900',
    DEVOLUCION: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
    SERVICIO: 'bg-teal-50 text-teal-700 ring-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:ring-teal-900',
};

/** Color de acento (borde superior + punto) por tipo de operación, para el resumen. */
const ACENTO_TIPO: Record<string, { borde: string; punto: string }> = {
    VENTA: { borde: 'border-t-emerald-500', punto: 'bg-emerald-500' },
    PAGO: { borde: 'border-t-blue-500', punto: 'bg-blue-500' },
    GASTOS: { borde: 'border-t-rose-500', punto: 'bg-rose-500' },
    COMPRA: { borde: 'border-t-orange-500', punto: 'bg-orange-500' },
    AJUSTE: { borde: 'border-t-amber-500', punto: 'bg-amber-500' },
    CREDITO: { borde: 'border-t-cyan-500', punto: 'bg-cyan-500' },
    DEVOLUCION: { borde: 'border-t-rose-500', punto: 'bg-rose-500' },
    SERVICIO: { borde: 'border-t-teal-500', punto: 'bg-teal-500' },
    ANULACION: { borde: 'border-t-slate-400', punto: 'bg-slate-400' },
};

function TipoOperacionPill({ codigo, nombre }: { codigo: string; nombre: string }) {
    return <span className={`${PILL} ${TONOS_TIPO_OPERACION[codigo.toUpperCase()] ?? TONOS_TIPO_OPERACION.PAGO}`}>{nombre}</span>;
}
