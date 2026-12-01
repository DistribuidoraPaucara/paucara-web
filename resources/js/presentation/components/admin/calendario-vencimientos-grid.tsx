import { useMemo } from 'react';
import { parse, eachDayOfInterval, startOfMonth, endOfMonth, format, isSameMonth, isToday } from 'date-fns';
import VencimientoCard from './vencimiento-card';

interface Vencimiento {
    id: number;
    tipo: 'prestamo_cliente' | 'prestamo_evento' | 'prestamo_proveedor' | 'cuenta_por_cobrar';
    categoria: string;
    fecha: string;
    nombre: string;
    estado: string;
    monto: number;
    cantidad_items: number;
    referencia: string;
    observaciones?: string;
    link: string;
}

interface CalendarioVencimientosGridProps {
    vencimientos: Vencimiento[];
    mes: string;
}

export default function CalendarioVencimientosGrid({ vencimientos, mes }: CalendarioVencimientosGridProps) {
    const mesActualObj = parse(mes, 'yyyy-MM', new Date());
    const inicio = startOfMonth(mesActualObj);
    const fin = endOfMonth(mesActualObj);
    const diasDelMes = eachDayOfInterval({ start: inicio, end: fin });

    const vencimientosPorFecha = useMemo(() => {
        const map = new Map<string, Vencimiento[]>();
        vencimientos.forEach((v) => {
            const fecha = v.fecha;
            if (!map.has(fecha)) {
                map.set(fecha, []);
            }
            map.get(fecha)!.push(v);
        });
        return map;
    }, [vencimientos]);

    const primerDia = inicio;
    const diasAnteriores = primerDia.getDay();

    const diasPadre = [];
    for (let i = diasAnteriores - 1; i >= 0; i--) {
        const fecha = new Date(inicio);
        fecha.setDate(fecha.getDate() - (i + 1));
        diasPadre.push(fecha);
    }

    const diasCompletos = [...diasPadre, ...diasDelMes];
    const ultimoDia = diasCompletos[diasCompletos.length - 1];
    const diasDesdeUltimo = ultimoDia.getDay();
    const diasFaltantes = diasDesdeUltimo === 0 ? 0 : 7 - diasDesdeUltimo - 1;

    for (let i = 1; i <= diasFaltantes; i++) {
        const fecha = new Date(ultimoDia);
        fecha.setDate(fecha.getDate() + i);
        diasCompletos.push(fecha);
    }

    const diasSemana = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

    // Total de vencimientos del mes visible (para el encabezado de la cuadrícula)
    const totalDelMes = diasDelMes.reduce((s, d) => s + (vencimientosPorFecha.get(format(d, 'yyyy-MM-dd'))?.length || 0), 0);

    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2 dark:border-slate-800">
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {totalDelMes} vencimiento{totalDelMes !== 1 ? 's' : ''} este mes
                </span>
            </div>

            {/* Encabezado de días */}
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                {diasSemana.map((dia) => (
                    <div key={dia} className="py-1.5 text-center text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {dia}
                    </div>
                ))}
            </div>

            {/* Días */}
            <div className="grid grid-cols-7">
                {diasCompletos.map((dia) => {
                    const esDelMes = isSameMonth(dia, mesActualObj);
                    const esHoy = isToday(dia);
                    const fechaStr = format(dia, 'yyyy-MM-dd');
                    const vencimientosDelDia = vencimientosPorFecha.get(fechaStr) || [];

                    return (
                        <div
                            key={fechaStr}
                            className={`min-h-[120px] overflow-y-auto border-b border-r border-slate-100 p-1.5 dark:border-slate-800 ${
                                esDelMes ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/60 dark:bg-slate-950/40'
                            } ${esHoy ? 'ring-1 ring-inset ring-slate-900 dark:ring-slate-100' : ''}`}
                        >
                            <div className="mb-1 flex items-center justify-between">
                                <span
                                    className={`text-xs font-semibold tabular-nums ${
                                        esHoy
                                            ? 'rounded bg-slate-900 px-1.5 text-white dark:bg-slate-100 dark:text-slate-900'
                                            : esDelMes
                                              ? 'text-slate-700 dark:text-slate-300'
                                              : 'text-slate-300 dark:text-slate-700'
                                    }`}
                                >
                                    {format(dia, 'd')}
                                </span>
                                {vencimientosDelDia.length > 0 && (
                                    <span className="text-[10px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                                        {vencimientosDelDia.length}
                                    </span>
                                )}
                            </div>

                            <div className="space-y-1">
                                {vencimientosDelDia.map((vencimiento) => (
                                    <VencimientoCard key={`${vencimiento.tipo}-${vencimiento.id}`} vencimiento={vencimiento} compact />
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
