import React, { useMemo, useState } from 'react';
import { Button } from '@/presentation/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface PrestamoParaCalendario {
    id: string | number;
    cliente?: { nombre: string };
    evento?: { nombre_evento: string };
    proveedor?: { nombre: string };
    fecha_esperada_devolucion: string | null;
    estado: string;
    monto_garantia: number;
    detalles?: any[];
    deleted_at?: string | null;  // Para mostrar lotes dados de baja
}

interface CalendarioVencimientosProps {
    prestamos: PrestamoParaCalendario[];
    onFechaChange?: (desde: string, hasta: string) => void;
    tipo?: 'cliente' | 'evento' | 'proveedor';
    titulo?: string;
}

// Segmento de ruta de cada tipo de préstamo (no todos se forman sumando "s")
const RUTA_POR_TIPO: Record<'cliente' | 'evento' | 'proveedor', string> = {
    cliente: 'clientes',
    evento: 'eventos',
    proveedor: 'proveedores',
};

// Tono de urgencia de un día: punto de color y estilo del chip de cada préstamo
const TONOS_DIA: Record<string, { dot: string; chip: string }> = {
    vencido: { dot: 'bg-rose-500', chip: 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300' },
    critico: { dot: 'bg-orange-500', chip: 'bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300' },
    proximo: { dot: 'bg-amber-400', chip: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' },
    vigente: { dot: 'bg-sky-500', chip: 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300' },
    devuelto: { dot: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' },
};

const CalendarioVencimientos: React.FC<CalendarioVencimientosProps> = ({
    prestamos,
    onFechaChange,
    tipo = 'cliente',
    titulo = 'Calendario de Vencimientos',
}) => {
    const [mesActual, setMesActual] = useState<Date>(new Date());
    const [diaSeleccionado, setDiaSeleccionado] = useState<number | null>(null);
    const [prestamosSeleccionadosPorDia, setPrestamosSeleccionadosPorDia] = useState<PrestamoParaCalendario[]>([]);

    // ✅ Función para parsear fecha en zona horaria local
    const parsearFechaLocal = (dateString: string): Date => {
        const [year, month, day] = dateString.split('-').map(Number);
        return new Date(year, month - 1, day);
    };

    const obtenerRangoMes = (fecha: Date) => {
        const primerDia = new Date(fecha.getFullYear(), fecha.getMonth(), 1);
        const ultimoDia = new Date(fecha.getFullYear(), fecha.getMonth() + 1, 0);
        return {
            desde: primerDia.toISOString().split('T')[0],
            hasta: ultimoDia.toISOString().split('T')[0],
        };
    };

    const obtenerNombreEntidad = (prestamo: PrestamoParaCalendario): string => {
        if (tipo === 'cliente' && prestamo.cliente) return prestamo.cliente.nombre;
        if (tipo === 'evento' && prestamo.evento) return prestamo.evento.nombre_evento;
        if (tipo === 'proveedor' && prestamo.proveedor) return prestamo.proveedor.nombre;
        return 'Préstamo #' + prestamo.id;
    };

    // ✅ Calcular días para vencer
    const calcularDiasParaVencer = (fechaVencimiento: string | null): number | null => {
        if (!fechaVencimiento) return null;
        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const fecha = new Date(fechaVencimiento);
        fecha.setHours(0, 0, 0, 0);
        const diferencia = fecha.getTime() - hoy.getTime();
        return Math.ceil(diferencia / (1000 * 60 * 60 * 24));
    };

    // ✅ Determinar estado de vencimiento basado en fecha
    const getEstadoVencimiento = (fechaVencimiento: string | null): string => {
        const dias = calcularDiasParaVencer(fechaVencimiento);
        if (dias === null) return 'SIN_FECHA';
        if (dias < 0) return 'VENCIDO';
        if (dias <= 7) return 'CRITICO';
        if (dias <= 30) return 'PROXIMO_VENCER';
        return 'VIGENTE';
    };

    const getEstadoColor = (estado: string) => {
        switch (estado) {
            case 'ACTIVO':
                return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
            case 'PARCIALMENTE_DEVUELTO':
                return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
            case 'COMPLETAMENTE_DEVUELTO':
                return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
            case 'ANULADO':
                return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
            default:
                return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
        }
    };

    const getColorPorVencimiento = (estado: string, fechaVencimiento: string | null, deletedAt?: string | null) => {
        // Si está dado de baja (soft delete), mostrar gris oscuro
        if (deletedAt) {
            return 'bg-gray-300 dark:bg-gray-700 border-2 border-gray-500 dark:border-gray-600 opacity-50';
        }

        const estadoVencimiento = getEstadoVencimiento(fechaVencimiento);

        // Si ya está devuelto, mostrar verde
        if (estado === 'COMPLETAMENTE_DEVUELTO') {
            return 'bg-green-50 dark:bg-green-900/30 border-2 border-green-400 dark:border-green-600';
        }

        // Si está anulado, mostrar gris
        if (estado === 'ANULADO') {
            return 'bg-gray-100 dark:bg-gray-800 border-2 border-gray-400 dark:border-gray-600';
        }

        // Colores basados en vencimiento
        switch (estadoVencimiento) {
            case 'VENCIDO':
                return 'bg-red-50 dark:bg-red-900/30 border-2 border-red-400 dark:border-red-600';
            case 'CRITICO':
                return 'bg-orange-50 dark:bg-orange-900/30 border-2 border-orange-400 dark:border-orange-600';
            case 'PROXIMO_VENCER':
                return 'bg-yellow-50 dark:bg-yellow-900/30 border-2 border-yellow-400 dark:border-yellow-600';
            case 'VIGENTE':
                return 'bg-blue-50 dark:bg-blue-900/30 border-2 border-blue-400 dark:border-blue-600';
            default:
                return 'bg-gray-50 dark:bg-gray-800 border-2 border-gray-300 dark:border-gray-700';
        }
    };

    const obtenerPrestamosDelMes = () => {
        const prestamosMap = new Map<number, PrestamoParaCalendario[]>();

        prestamos.forEach((prestamo) => {
            if (prestamo.fecha_esperada_devolucion) {
                const fecha = new Date(prestamo.fecha_esperada_devolucion);
                const mes = fecha.getMonth();
                const año = fecha.getFullYear();
                const mesActualNum = mesActual.getMonth();
                const añoActual = mesActual.getFullYear();

                if (mes === mesActualNum && año === añoActual) {
                    const dia = fecha.getDate();
                    if (!prestamosMap.has(dia)) {
                        prestamosMap.set(dia, []);
                    }
                    prestamosMap.get(dia)!.push(prestamo);
                }
            }
        });

        return prestamosMap;
    };

    const diasDelMes = useMemo(() => {
        const año = mesActual.getFullYear();
        const mes = mesActual.getMonth();
        const primerDia = new Date(año, mes, 1);
        const ultimoDia = new Date(año, mes + 1, 0);
        const diasEnMes = ultimoDia.getDate();
        const diaInicio = primerDia.getDay();

        return { diasEnMes, diaInicio };
    }, [mesActual]);

    const prestamosDelMes = useMemo(() => obtenerPrestamosDelMes(), [prestamos, mesActual]);

    const handleDiaClick = (dia: number) => {
        const prestamosDelDia = prestamosDelMes.get(dia) || [];
        setPrestamosSeleccionadosPorDia(prestamosDelDia);
        setDiaSeleccionado(dia);
    };

    // Tono de un día según su préstamo más urgente (devueltos no cuentan como urgentes)
    const tonoDeDia = (lista: PrestamoParaCalendario[]): string => {
        if (lista.length === 0) return 'vigente';
        const pendientes = lista.filter((p) => p.estado !== 'COMPLETAMENTE_DEVUELTO');
        if (pendientes.length === 0) return 'devuelto';
        const estados = pendientes.map((p) => getEstadoVencimiento(p.fecha_esperada_devolucion));
        if (estados.includes('VENCIDO')) return 'vencido';
        if (estados.includes('CRITICO')) return 'critico';
        if (estados.includes('PROXIMO_VENCER')) return 'proximo';
        return 'vigente';
    };

    // Resumen del mes para el bento
    const delMes = Array.from(prestamosDelMes.values()).flat();
    const resumenMes = {
        total: delMes.length,
        vencidos: delMes.filter((p) => p.estado !== 'COMPLETAMENTE_DEVUELTO' && getEstadoVencimiento(p.fecha_esperada_devolucion) === 'VENCIDO').length,
        proximos: delMes.filter((p) => p.estado !== 'COMPLETAMENTE_DEVUELTO' && ['CRITICO', 'PROXIMO_VENCER'].includes(getEstadoVencimiento(p.fecha_esperada_devolucion))).length,
        garantia: delMes.reduce((s, p) => s + (Number(p.monto_garantia) || 0), 0),
    };

    const mesAnterior = () => {
        const nuevoMes = new Date(mesActual.getFullYear(), mesActual.getMonth() - 1);
        setMesActual(nuevoMes);
        const { desde, hasta } = obtenerRangoMes(nuevoMes);
        onFechaChange?.(desde, hasta);
    };

    const mesSiguiente = () => {
        const nuevoMes = new Date(mesActual.getFullYear(), mesActual.getMonth() + 1);
        setMesActual(nuevoMes);
        const { desde, hasta } = obtenerRangoMes(nuevoMes);
        onFechaChange?.(desde, hasta);
    };

    const nombreMes = mesActual.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });

    return (
        <div className="space-y-4">
            {/* Encabezado: título y navegación de mes */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{titulo}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Devoluciones esperadas por día</p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={mesAnterior} aria-label="Mes anterior" className="h-8 w-8 p-0">
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="min-w-[10rem] text-center text-sm font-semibold capitalize text-slate-900 dark:text-slate-100">{nombreMes}</span>
                    <Button variant="outline" size="sm" onClick={mesSiguiente} aria-label="Mes siguiente" className="h-8 w-8 p-0">
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            {/* Bento: resumen del mes visible */}
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 md:grid-cols-4">
                <div className="bg-white p-4 dark:bg-slate-900">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Préstamos del mes</p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">{resumenMes.total}</p>
                </div>
                <div className="bg-white p-4 dark:bg-slate-900">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Vencidos</p>
                    <p
                        className={`mt-1 text-2xl font-semibold tabular-nums ${
                            resumenMes.vencidos > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'
                        }`}
                    >
                        {resumenMes.vencidos}
                    </p>
                </div>
                <div className="bg-white p-4 dark:bg-slate-900">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Próximos 30 días</p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-300">{resumenMes.proximos}</p>
                </div>
                <div className="bg-white p-4 dark:bg-slate-900">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Garantías del mes</p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-violet-700 dark:text-violet-300">
                        Bs {resumenMes.garantia.toLocaleString('es-ES')}
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                {/* Cuadrícula del mes */}
                <div className="rounded-xl border border-slate-200 bg-white p-3 xl:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-1 grid grid-cols-7 gap-1">
                        {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map((dia) => (
                            <div key={dia} className="text-center text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                {dia}
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1">
                        {Array.from({ length: diasDelMes.diaInicio }).map((_, i) => (
                            <div key={`empty-${i}`} className="min-h-[84px]" />
                        ))}

                        {Array.from({ length: diasDelMes.diasEnMes }).map((_, i) => {
                            const dia = i + 1;
                            const lista = prestamosDelMes.get(dia) || [];
                            const tono = tonoDeDia(lista);
                            const seleccionado = diaSeleccionado === dia;
                            const hoy = new Date();
                            const esHoy =
                                hoy.getDate() === dia && hoy.getMonth() === mesActual.getMonth() && hoy.getFullYear() === mesActual.getFullYear();

                            return (
                                <button
                                    key={dia}
                                    type="button"
                                    onClick={() => handleDiaClick(dia)}
                                    aria-pressed={seleccionado}
                                    title={lista.length > 0 ? `${lista.length} préstamo(s)` : 'Sin préstamos'}
                                    className={`flex min-h-[84px] flex-col rounded-md border p-1.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                                        seleccionado
                                            ? 'border-slate-900 ring-1 ring-slate-900 dark:border-slate-100 dark:ring-slate-100'
                                            : 'border-slate-100 dark:border-slate-800'
                                    } ${lista.length === 0 ? 'opacity-60' : ''}`}
                                >
                                    <div className="flex items-center justify-between">
                                        <span
                                            className={`text-xs font-semibold tabular-nums ${
                                                esHoy
                                                    ? 'rounded bg-slate-900 px-1 text-white dark:bg-slate-100 dark:text-slate-900'
                                                    : 'text-slate-700 dark:text-slate-300'
                                            }`}
                                        >
                                            {dia}
                                        </span>
                                        {lista.length > 0 && <span className={`h-2 w-2 rounded-full ${TONOS_DIA[tono].dot}`} />}
                                    </div>

                                    {lista.length > 0 && (
                                        <div className="mt-1 flex flex-col gap-0.5">
                                            {lista.slice(0, 2).map((p) => (
                                                <span
                                                    key={p.id}
                                                    className={`truncate rounded px-1 text-[10px] font-medium tabular-nums ${TONOS_DIA[tono].chip}`}
                                                    title={obtenerNombreEntidad(p)}
                                                >
                                                    #{p.id} {obtenerNombreEntidad(p)}
                                                </span>
                                            ))}
                                            {lista.length > 2 && (
                                                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">+{lista.length - 2} más</span>
                                            )}
                                        </div>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Panel del día seleccionado */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    {diaSeleccionado === null ? (
                        <p className="text-sm text-slate-500 dark:text-slate-400">Selecciona un día para ver los préstamos que vencen.</p>
                    ) : (
                        <>
                            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Vencen el {diaSeleccionado} de {mesActual.toLocaleDateString('es-ES', { month: 'long' })}
                            </p>
                            <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                                {prestamosSeleccionadosPorDia.length} préstamo{prestamosSeleccionadosPorDia.length !== 1 ? 's' : ''}
                            </p>

                            {prestamosSeleccionadosPorDia.length === 0 ? (
                                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Sin devoluciones este día.</p>
                            ) : (
                                <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                                    {prestamosSeleccionadosPorDia.map((prestamo) => (
                                        <a
                                            key={prestamo.id}
                                            href={`/prestamos/${RUTA_POR_TIPO[tipo]}/${prestamo.id}`}
                                            className="flex items-center justify-between gap-2 py-2 transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                        >
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                                                    #{prestamo.id} · {obtenerNombreEntidad(prestamo)}
                                                </p>
                                                <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                                    Garantía Bs {prestamo.monto_garantia}
                                                </p>
                                            </div>
                                            <span
                                                className={`shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${getEstadoColor(
                                                    prestamo.estado,
                                                )}`}
                                            >
                                                {prestamo.estado.replace(/_/g, ' ')}
                                            </span>
                                        </a>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default CalendarioVencimientos;
