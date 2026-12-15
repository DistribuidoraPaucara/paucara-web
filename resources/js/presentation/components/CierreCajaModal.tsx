import { OutputSelectionModal, type TipoDocumento } from '@/presentation/components/impresion/OutputSelectionModal';
import { Button } from '@/presentation/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { Textarea } from '@/presentation/components/ui/textarea';
import { useForm } from '@inertiajs/react';
import { ArrowLeftRight, Banknote, CheckCircle2, Clock, Info, Loader2, Lock, Minus, Plus, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import React, { Fragment, useState } from 'react';
import toast from 'react-hot-toast';

// Fecha local YYYY-MM-DD (toISOString usa UTC y en Bolivia adelanta un día después de las 20:00)
const hoyLocal = () => new Date().toLocaleDateString('en-CA');

interface LineaTipo {
    codigo: string;
    nombre: string;
    total: number;
    cantidad: number;
}

interface SeparacionEfectivo {
    apertura: number;
    ingresos: number;
    egresos: number;
    total: number;
    ingresos_por_tipo: LineaTipo[];
    egresos_por_tipo: LineaTipo[];
}

interface SeparacionNoEfectivo {
    ingresos: number;
    egresos: number;
    neto: number;
    cantidad: number;
    por_medio: Array<{ codigo: string; nombre: string; ingresos: number; egresos: number; cantidad: number }>;
    ingresos_por_tipo: LineaTipo[];
    egresos_por_tipo: LineaTipo[];
}

interface AperturaCaja {
    id: number;
    caja_id: number;
    user_id: number;
    fecha: string;
    monto_apertura: number;
    observaciones?: string;
    caja: {
        id: number;
        nombre: string;
        ubicacion: string;
    };
}

interface DatosCierre {
    apertura_id: number;
    caja_nombre: string;
    fecha_apertura: string;
    fecha_cierre: string;
    sumatoria_ventas_total: number;
    sumatoria_ventas_efectivo: number;
    sumatoria_ventas_credito: number;
    sumatoria_ventas_anuladas: number;
    sumatoria_gastos: number;
    monto_pagos_creditos: number;
    movimientos_agrupados: Array<{ tipo: string; total: number; cantidad: number }>; // ← ACTUALIZADO
    movimientos_por_tipo_pago: Record<string, { cantidad: number; total: number }>;
    detalles_pagos_venta_por_tipo?: Record<string, { codigo: string; cantidad: number; total: number }>; // ✅ NUEVO: Pagos desde detalles_pago_venta
    ventas_por_tipo_pago: Record<string, { cantidad: number; total: number }>;
    ventas_por_estado: Array<{ estado: string; count: number; total: number }>;
    pagos_credito_por_tipo_pago: Array<{ tipo: string; cantidad: number; total: number }>;
    gastos_por_tipo_pago: Array<{ tipo: string; cantidad: number; total: number }>;
    efectivo_esperado: {
        apertura: number;
        ventas_efectivo: number;
        pagos_credito: number;
        gastos: number;
        total: number; // ✅ 2026-12-09: SOLO efectivo (lo que se cuenta)
        total_general?: number; // apertura + ingresos - egresos de todos los medios
        efectivo?: SeparacionEfectivo;
        no_efectivo?: SeparacionNoEfectivo;
    };
    rango_ventas_ids: { minId: number | null; maxId: number | null; totalVentas: number };
    rango_creditos: { minId: number | null; maxId: number | null; totalCreditos: number; montoCreditos: number };
    rango_pagos: { minId: number | null; maxId: number | null; totalPagos: number; montoPagos: number };
    total_ingresos: number;
    total_egresos: number;
}

interface Props {
    show: boolean;
    onClose: () => void;
    cajaAbierta: AperturaCaja | null;
    montoEsperado: number;
}

export default function CierreCajaModal({ show, onClose, cajaAbierta, montoEsperado }: Props) {
    const { data, setData, errors, reset } = useForm({
        monto_real: '',
        observaciones: '',
        fecha_cierre: hoyLocal(),
    });

    const [outputModal, setOutputModal] = useState<{ isOpen: boolean; aperturaId?: number }>({ isOpen: false });
    const [datosCierre, setDatosCierre] = useState<DatosCierre | null>(null);
    const [cargandoDatos, setCargandoDatos] = useState(false);
    const [enviando, setEnviando] = useState(false); // evita doble envío (el POST usa fetch, no useForm)

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (enviando) return;
        setEnviando(true);

        try {
            console.log('📤 [CierreCajaModal] Enviando petición POST /cajas/cerrar');

            // ✅ Usar fetch directamente (no Inertia) para evitar redirección
            const response = await fetch('/cajas/cerrar', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({
                    monto_real: data.monto_real,
                    observaciones: data.observaciones,
                    fecha_cierre: data.fecha_cierre,
                }),
            });

            const result = await response.json();

            if (result.success) {
                console.log('✅ [CierreCajaModal] Éxito en cerrar caja');
                toast.success('Caja cerrada exitosamente');

                // ✅ Abrir OutputSelectionModal INMEDIATAMENTE
                if (cajaAbierta?.id) {
                    console.log('🔓 [CierreCajaModal] Abriendo OutputSelectionModal con apertura_id:', cajaAbierta.id);
                    setOutputModal({ isOpen: true, aperturaId: cajaAbierta.id });
                    reset();
                } else {
                    console.warn('⚠️ No hay cajaAbierta.id');
                    reset();
                    onClose();
                }
            } else {
                console.error('❌ Error en respuesta:', result);
                toast.error(result.message || 'Error al cerrar la caja');
            }
        } catch (error) {
            console.error('❌ [CierreCajaModal] Error en petición:', error);
            toast.error('Error al cerrar la caja. Intenta nuevamente.');
        } finally {
            setEnviando(false);
        }
    };

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('es-BO', {
            style: 'currency',
            currency: 'BOB',
            minimumFractionDigits: 2,
        }).format(amount);
    };

    // Nota: Los cálculos ahora vienen del servidor (CierreCajaService)
    // Los métodos locales han sido eliminados para evitar duplicación de lógica

    // ✅ NUEVO: Cargar datos desde el servidor (CierreCajaService)
    React.useEffect(() => {
        if (show && cajaAbierta?.id) {
            setCargandoDatos(true);
            console.log('🔵 [CierreCajaModal] Iniciando petición a /cajas/' + cajaAbierta.id + '/datos-cierre');

            fetch(`/cajas/${cajaAbierta.id}/datos-cierre`)
                .then((res) => {
                    console.log('🟦 [CierreCajaModal] Response status:', res.status);
                    return res.json();
                })
                .then((result) => {
                    console.log('🟩 [CierreCajaModal] Respuesta completa del backend:', result);
                    console.log('📊 [CierreCajaModal] Datos desglosados:', {
                        apertura_id: result.data?.apertura_id,
                        caja_nombre: result.data?.caja_nombre,
                        sumatoria_ventas_total: result.data?.sumatoria_ventas_total,
                        sumatoria_ventas_efectivo: result.data?.sumatoria_ventas_efectivo,
                        sumatoria_gastos: result.data?.sumatoria_gastos,
                        monto_pagos_creditos: result.data?.monto_pagos_creditos,
                        total_ingresos: result.data?.total_ingresos,
                        total_egresos: result.data?.total_egresos,
                        efectivo_esperado: result.data?.efectivo_esperado,
                        movimientos_agrupados: result.data?.movimientos_agrupados,
                    });
                    console.log('🔢 [CierreCajaModal] Efectivo esperado calculadosssss:', result);

                    if (result.success && result.data) {
                        console.log('✅ [CierreCajaModal] Datos cargados exitosamente');
                        setDatosCierre(result.data);
                    }
                })
                .catch((err) => {
                    console.error('❌ [CierreCajaModal] Error cargando datos de cierre:', err);
                })
                .finally(() => {
                    console.log('🔴 [CierreCajaModal] Petición finalizada');
                    setCargandoDatos(false);
                });
        }
    }, [show, cajaAbierta?.id]);

    // Usar datos del servidor si están disponibles, si no usar valores por defecto
    const efectivoEsperado = datosCierre?.efectivo_esperado || {
        apertura: cajaAbierta?.monto_apertura || 0,
        ventas_efectivo: 0,
        pagos_credito: 0,
        gastos: 0,
        total: cajaAbierta?.monto_apertura || 0,
    };

    // ✅ REFACTORIZADO (2026-06-20): Usar desgloses dinámicos en lugar de valores hardcodeados
    // Esto permite que nuevos tipos como DEVOLUCION-INGRESO se incluyan automáticamente
    const desgloseIngresos = datosCierre?.desglose_ingresos || [];
    const desgloseEgresos = datosCierre?.desglose_egresos || [];

    // Calcular dinámicamente sumando todos los tipos desde los desgloses
    const ingresos = desgloseIngresos.reduce((sum: number, ingreso: any) => sum + (ingreso.total || 0), 0);
    const egresos = desgloseEgresos.reduce((sum: number, egreso: any) => sum + (egreso.total || 0), 0);
    const apertura = datosCierre?.apertura || cajaAbierta?.monto_apertura || 0;

    // ✅ ACTUALIZADO (2026-12-09): el monto a contar es SOLO EFECTIVO (calculado en CierreCajaService).
    // Las transferencias/QR no están en el cajón: se muestran aparte para verificarlas en el banco.
    const sepEfectivo = datosCierre?.efectivo_esperado?.efectivo;
    const sepNoEfectivo = datosCierre?.efectivo_esperado?.no_efectivo;
    const totalEsperadoMejorado = sepEfectivo ? sepEfectivo.total : apertura + ingresos - egresos;

    // Mantener referencias a valores individuales para compatibilidad con templates
    const ventasTotales = datosCierre?.sumatoria_ventas_total || 0;
    const ventasEnEfectivo = datosCierre?.sumatoria_ventas_efectivo || 0;
    const ventasCredito = datosCierre?.sumatoria_ventas_credito || 0;
    const pagosDeCredito = datosCierre?.monto_pagos_creditos || 0;
    const gastosTotales = datosCierre?.sumatoria_gastos || 0;
    const serviciosTotales = datosCierre?.sumatoria_servicio || 0;
    const devolucionesTotales = datosCierre?.sumatoria_devoluciones || 0;

    // ✅ DEBUG: Log de cómo se calcula Total Esperado (ACTUALIZADO 2026-03-09)
    console.log('💰 [CierreCajaModal] TOTAL ESPERADO CORRECTO:', {
        apertura: apertura,
        ventasEfectivo: ventasEnEfectivo,
        pagosCredito: pagosDeCredito,
        servicios: serviciosTotales,
        totalEgresos: egresos,
        devoluciones: devolucionesTotales,
        formula: `${apertura} + ${ventasEnEfectivo} + ${pagosDeCredito} + ${serviciosTotales} - ${egresos}`,
        total: totalEsperadoMejorado,
    });

    const efectivoReal = ventasEnEfectivo + pagosDeCredito - gastosTotales;
    const ventasAnuladas = datosCierre?.sumatoria_ventas_anuladas || 0;

    const diferencia = data.monto_real ? parseFloat(data.monto_real) - totalEsperadoMejorado : 0;

    const rangoVentas = datosCierre?.rango_ventas_ids
        ? {
              minId: datosCierre.rango_ventas_ids.minId,
              maxId: datosCierre.rango_ventas_ids.maxId,
              totalVentas: datosCierre.rango_ventas_ids.totalVentas,
          }
        : null;

    // 🔍 DEBUG: Logs en consola para verificar los datos
    React.useEffect(() => {
        if (datosCierre) {
            console.log('📊 CierreCajaModal - Datos del Servidor (CierreCajaService):', {
                efectivo_esperado: datosCierre.efectivo_esperado,
                sumatoria_ventas_total: datosCierre.sumatoria_ventas_total,
                sumatoria_ventas_efectivo: datosCierre.sumatoria_ventas_efectivo,
                sumatoria_gastos: datosCierre.sumatoria_gastos,
                monto_pagos_creditos: datosCierre.monto_pagos_creditos,
            });
        }
    }, [datosCierre]);

    // Guard check: only render if cajaAbierta exists (after hooks are declared)
    if (!cajaAbierta) return null;

    const NUM = 'font-mono tabular-nums tracking-tight';
    const lineasIngresoEf: LineaTipo[] = sepEfectivo ? sepEfectivo.ingresos_por_tipo : desgloseIngresos;
    const lineasEgresoEf: LineaTipo[] = sepEfectivo ? sepEfectivo.egresos_por_tipo : desgloseEgresos;
    const qrNeto = sepNoEfectivo?.neto ?? 0;
    const hayNoEfectivo = !!sepNoEfectivo && sepNoEfectivo.cantidad > 0;
    const hayMonto = data.monto_real !== '';
    const cuadra = hayMonto && Math.abs(diferencia) < 0.005;
    // Observación sugerida según el resultado del conteo
    const generarObservacion = (): string => {
        const contado = parseFloat(data.monto_real) || 0;
        const lineas: string[] = [];
        if (!hayMonto) {
            lineas.push('Cierre sin conteo registrado.');
        } else if (cuadra) {
            lineas.push('Cierre cuadrado: el efectivo contado coincide con el esperado.');
        } else if (diferencia > 0 && hayNoEfectivo && Math.abs(diferencia - qrNeto) < 0.01) {
            lineas.push(
                `Sobrante de ${formatCurrency(diferencia)}, igual a lo cobrado por Transf./QR: el conteo parece incluir el QR. Revisar el conteo de efectivo.`,
            );
        } else if (diferencia > 0) {
            lineas.push(`Sobrante de efectivo de ${formatCurrency(diferencia)}. Motivo: `);
        } else {
            lineas.push(`Faltante de efectivo de ${formatCurrency(Math.abs(diferencia))}. Motivo: `);
        }
        const resumen = [`Efectivo esperado ${formatCurrency(totalEsperadoMejorado)}`];
        if (hayMonto) resumen.push(`contado ${formatCurrency(contado)}`);
        if (hayNoEfectivo) {
            resumen.push(`Transf./QR (banco) ${formatCurrency(qrNeto)}`);
            resumen.push(`total esperado ${formatCurrency(totalEsperadoMejorado + qrNeto)}`);
        }
        lineas.push(resumen.join(' · ') + '.');
        return lineas.join('\n');
    };
    const aplicarObservacion = () => {
        const sugerida = generarObservacion();
        const actual = (data.observaciones || '').trim();
        setData('observaciones', actual ? `${actual}\n${sugerida}` : sugerida);
    };

    const estadoDif = !hayMonto
        ? null
        : cuadra
          ? {
                label: 'Cuadra',
                nota: 'No hay diferencias.',
                caja: 'border-green-200 bg-green-50 dark:border-green-500/25 dark:bg-green-500/10',
                texto: 'text-green-700 dark:text-green-300',
                Icon: CheckCircle2,
                signo: '',
            }
          : diferencia > 0
            ? {
                  label: 'Sobrante',
                  nota:
                      hayNoEfectivo && Math.abs(diferencia - qrNeto) < 0.01
                          ? 'Es justo lo cobrado por transferencia/QR: no lo sumes al efectivo.'
                          : 'Hay más efectivo del esperado.',
                  caja: 'border-blue-200 bg-blue-50 dark:border-blue-500/25 dark:bg-blue-500/10',
                  texto: 'text-blue-700 dark:text-blue-300',
                  Icon: TrendingUp,
                  signo: '+',
              }
            : {
                  label: 'Faltante',
                  nota: 'Hay menos efectivo del esperado.',
                  caja: 'border-red-200 bg-red-50 dark:border-red-500/25 dark:bg-red-500/10',
                  texto: 'text-red-700 dark:text-red-300',
                  Icon: TrendingDown,
                  signo: '−',
              };

    const filaLedger = 'flex items-center justify-between gap-3 py-1.5 text-sm';
    const seccion = 'text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400';

    return (
        <Fragment>
            <Dialog open={show && !outputModal.isOpen} onOpenChange={(o) => !o && !enviando && onClose()}>
                <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[920px] dark:border-white/[0.07] dark:bg-[#10151c]">
                    <DialogHeader className="border-b border-slate-200 px-6 py-4 dark:border-white/[0.07]">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white dark:bg-rose-500">
                                <Lock className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 text-left">
                                <DialogTitle className="text-base font-semibold tracking-tight">Cerrar caja · {cajaAbierta.caja.nombre}</DialogTitle>
                                <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
                                    <span className="inline-flex items-center gap-1">
                                        <Clock className="h-3.5 w-3.5" />
                                        Abierta el{' '}
                                        {new Date(cajaAbierta.fecha).toLocaleDateString('es-BO', {
                                            weekday: 'short',
                                            day: 'numeric',
                                            month: 'short',
                                        })}{' '}
                                        ·{' '}
                                        <span className="tabular-nums">
                                            {new Date(cajaAbierta.fecha).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                    </span>
                                    {rangoVentas?.minId && (
                                        <span className="text-slate-400">
                                            · Ventas{' '}
                                            <span className="tabular-nums">
                                                #{rangoVentas.minId}–#{rangoVentas.maxId}
                                            </span>{' '}
                                            ({rangoVentas.totalVentas})
                                        </span>
                                    )}
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>

                    {cargandoDatos ? (
                        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500 dark:text-slate-400">
                            <Loader2 className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400" />
                            Calculando datos de cierre…
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
                            <div className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-5">
                                {/* ── Resumen (estado de cuenta) ── */}
                                <div className="space-y-4 bg-slate-50/70 px-6 py-5 md:col-span-3 dark:bg-white/[0.02]">
                                    {/* KPIs */}
                                    <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-white/[0.07] dark:bg-white/[0.07]">
                                        {[
                                            {
                                                label: 'Ingresos',
                                                valor: ingresos,
                                                acento: 'border-t-green-500',
                                                texto: 'text-green-700 dark:text-green-300',
                                            },
                                            { label: 'Egresos', valor: egresos, acento: 'border-t-red-500', texto: 'text-red-700 dark:text-red-300' },
                                            {
                                                label: 'Transf. / QR',
                                                valor: qrNeto,
                                                acento: 'border-t-blue-500',
                                                texto: 'text-blue-700 dark:text-blue-300',
                                            },
                                        ].map(({ label, valor, acento, texto }) => (
                                            <div
                                                key={label}
                                                className={`border-t-2 bg-white p-3 dark:bg-[#10151c] ${valor ? acento : 'border-t-transparent'}`}
                                            >
                                                <p className={seccion}>{label}</p>
                                                <p
                                                    className={`mt-1 truncate text-lg font-semibold ${NUM} ${valor ? texto : 'text-slate-300 dark:text-slate-600'}`}
                                                >
                                                    {formatCurrency(valor)}
                                                </p>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Cálculo del efectivo */}
                                    <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 dark:border-white/[0.07] dark:bg-[#10151c]">
                                        <p className={`${seccion} flex items-center gap-1.5 py-1 text-green-700 dark:text-green-400`}>
                                            <Banknote className="h-3.5 w-3.5" /> Efectivo en caja
                                        </p>
                                        <div className={filaLedger}>
                                            <span className="text-slate-600 dark:text-slate-300">Monto inicial</span>
                                            <span className={`text-slate-800 dark:text-slate-100 ${NUM}`}>{formatCurrency(apertura)}</span>
                                        </div>

                                        <p className={`${seccion} mt-2 flex items-center gap-1.5 text-green-700 dark:text-green-400`}>
                                            <Plus className="h-3 w-3" /> Ingresos
                                        </p>
                                        <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                            {lineasIngresoEf.length > 0 ? (
                                                lineasIngresoEf.map((ing: LineaTipo, i: number) => (
                                                    <div key={i} className={filaLedger}>
                                                        <span className="pl-4 text-slate-600 dark:text-slate-300">
                                                            {ing.nombre}
                                                            {ing.cantidad ? (
                                                                <span className="ml-1 text-xs text-slate-400 tabular-nums">({ing.cantidad})</span>
                                                            ) : null}
                                                        </span>
                                                        <span className={`text-green-700 dark:text-green-400 ${NUM}`}>
                                                            {formatCurrency(ing.total || 0)}
                                                        </span>
                                                    </div>
                                                ))
                                            ) : (
                                                <p className="py-1.5 pl-4 text-sm text-slate-400">Sin ingresos</p>
                                            )}
                                        </div>

                                        <p className={`${seccion} mt-2 flex items-center gap-1.5 text-red-700 dark:text-red-400`}>
                                            <Minus className="h-3 w-3" /> Egresos
                                        </p>
                                        <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                            {lineasEgresoEf.length > 0 ? (
                                                lineasEgresoEf.map((eg: LineaTipo, i: number) => (
                                                    <div key={i} className={filaLedger}>
                                                        <span className="pl-4 text-slate-600 dark:text-slate-300">
                                                            {eg.nombre}
                                                            {eg.cantidad ? (
                                                                <span className="ml-1 text-xs text-slate-400 tabular-nums">({eg.cantidad})</span>
                                                            ) : null}
                                                        </span>
                                                        <span className={`text-red-700 dark:text-red-400 ${NUM}`}>
                                                            −{formatCurrency(eg.total || 0)}
                                                        </span>
                                                    </div>
                                                ))
                                            ) : (
                                                <p className="py-1.5 pl-4 text-sm text-slate-400">Sin egresos</p>
                                            )}
                                        </div>

                                        <div className="mt-2 flex items-center justify-between border-t-2 border-slate-800 py-2.5 dark:border-slate-300">
                                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Efectivo esperado</span>
                                            <span className={`text-xl font-semibold text-amber-700 dark:text-amber-300 ${NUM}`}>
                                                {formatCurrency(totalEsperadoMejorado)}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Transferencias / QR: no se cuentan, se verifican en el banco */}
                                    {hayNoEfectivo && sepNoEfectivo && (
                                        <div className="rounded-xl border border-blue-200 bg-blue-50/50 px-4 py-2 dark:border-blue-500/25 dark:bg-blue-500/[0.06]">
                                            <div className="flex items-center justify-between py-1">
                                                <p className={`${seccion} flex items-center gap-1.5 text-blue-700 dark:text-blue-300`}>
                                                    <ArrowLeftRight className="h-3.5 w-3.5" /> Transferencias / QR
                                                </p>
                                                <span className="text-[11px] text-blue-700/80 dark:text-blue-300/80">
                                                    verificar en el banco · no se cuenta
                                                </span>
                                            </div>
                                            <div className="divide-y divide-blue-100 dark:divide-white/[0.05]">
                                                {sepNoEfectivo.ingresos_por_tipo.map((l, i) => (
                                                    <div key={`i${i}`} className={filaLedger}>
                                                        <span className="text-slate-600 dark:text-slate-300">
                                                            {l.nombre} <span className="text-xs text-slate-400 tabular-nums">({l.cantidad})</span>
                                                        </span>
                                                        <span className={`text-green-700 dark:text-green-400 ${NUM}`}>{formatCurrency(l.total)}</span>
                                                    </div>
                                                ))}
                                                {sepNoEfectivo.egresos_por_tipo.map((l, i) => (
                                                    <div key={`e${i}`} className={filaLedger}>
                                                        <span className="text-slate-600 dark:text-slate-300">
                                                            {l.nombre} <span className="text-xs text-slate-400 tabular-nums">({l.cantidad})</span>
                                                        </span>
                                                        <span className={`text-red-700 dark:text-red-400 ${NUM}`}>−{formatCurrency(l.total)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                            <div className="mt-1 flex items-center justify-between border-t border-blue-200 py-2 dark:border-blue-500/25">
                                                <span className="text-sm font-semibold text-blue-900 dark:text-blue-200">Neto en banco</span>
                                                <span className={`text-lg font-semibold text-blue-700 dark:text-blue-300 ${NUM}`}>
                                                    {formatCurrency(qrNeto)}
                                                </span>
                                            </div>
                                        </div>
                                    )}

                                    {/* Total esperado: efectivo en caja + transferencias/QR en el banco */}
                                    {hayNoEfectivo && (
                                        <div
                                            className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-500/25 dark:bg-amber-500/10"
                                            title="Referencia: lo que debería haber entre caja y banco. Al cerrar solo se cuenta el efectivo."
                                        >
                                            <div>
                                                <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">Total esperado</p>
                                                <p className={`text-[11px] text-amber-700/80 dark:text-amber-300/80 ${NUM}`}>
                                                    {formatCurrency(totalEsperadoMejorado)} efectivo + {formatCurrency(qrNeto)} transf./QR
                                                </p>
                                            </div>
                                            <span className={`text-xl font-semibold text-amber-700 dark:text-amber-300 ${NUM}`}>
                                                {formatCurrency(totalEsperadoMejorado + qrNeto)}
                                            </span>
                                        </div>
                                    )}

                                    {/* Referencia (no afecta al cálculo) */}
                                    <div className="rounded-xl border border-dashed border-slate-300 px-4 py-2 dark:border-white/[0.1]">
                                        <p className={`${seccion} flex items-center gap-1.5 py-1`}>
                                            <Info className="h-3 w-3" /> Referencia · no entra en el cálculo
                                        </p>
                                        <div className={filaLedger}>
                                            <span className="text-slate-500 dark:text-slate-400">Ventas a crédito</span>
                                            <span className={`text-blue-700 dark:text-blue-300 ${NUM}`}>{formatCurrency(ventasCredito)}</span>
                                        </div>
                                        <div className={filaLedger}>
                                            <span className="text-slate-500 dark:text-slate-400">Anulaciones de ventas</span>
                                            <span className={`text-slate-600 dark:text-slate-300 ${NUM}`}>{formatCurrency(ventasAnuladas)}</span>
                                        </div>
                                        <div className={`${filaLedger} font-medium`}>
                                            <span className="text-slate-600 dark:text-slate-300">Ventas totales (contado + crédito)</span>
                                            <span className={`text-violet-700 dark:text-violet-300 ${NUM}`}>
                                                {formatCurrency(ventasEnEfectivo + ventasCredito)}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* ── Conteo ── */}
                                <div className="flex flex-col gap-4 border-t border-slate-200 px-6 py-5 md:col-span-2 md:border-t-0 md:border-l dark:border-white/[0.07]">
                                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-center dark:border-amber-500/25 dark:bg-amber-500/10">
                                        <p className="text-[11px] font-semibold tracking-wider text-amber-800/80 uppercase dark:text-amber-300/80">
                                            Total esperado{hayNoEfectivo ? ' (efectivo + transf./QR)' : ''}
                                        </p>
                                        <p className={`mt-1 text-3xl font-semibold text-amber-700 dark:text-amber-300 ${NUM}`}>
                                            {formatCurrency(totalEsperadoMejorado + qrNeto)}
                                        </p>
                                        <div className="mt-3 space-y-0.5 border-t border-amber-200/80 pt-2 text-xs dark:border-amber-500/20">
                                            <div className="flex items-center justify-between font-medium text-emerald-700 dark:text-emerald-300">
                                                <span className="flex items-center gap-1">
                                                    <Banknote className="h-3 w-3" /> Efectivo en caja
                                                </span>
                                                <span className={`text-sm font-semibold ${NUM}`}>{formatCurrency(totalEsperadoMejorado)}</span>
                                            </div>
                                            <div className="flex items-center justify-between text-blue-700 dark:text-blue-300">
                                                <span className="flex items-center gap-1">
                                                    <ArrowLeftRight className="h-3 w-3" /> Transf. / QR (banco)
                                                </span>
                                                <span className={NUM}>{formatCurrency(qrNeto)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label htmlFor="monto_real" className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                            Efectivo contado (Bs) <span className="text-rose-600">*</span>
                                        </Label>
                                        <div className="relative">
                                            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-slate-400">
                                                Bs
                                            </span>
                                            <Input
                                                id="monto_real"
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                autoFocus
                                                value={data.monto_real}
                                                onChange={(e) => setData('monto_real', e.target.value)}
                                                placeholder="0.00"
                                                className={`h-12 pl-10 text-right text-2xl font-semibold md:text-2xl ${NUM} dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100`}
                                            />
                                        </div>
                                        {errors.monto_real && <p className="text-sm text-red-600 dark:text-red-400">{errors.monto_real}</p>}
                                        {hayMonto && hayNoEfectivo && (
                                            <div
                                                className={`flex items-center justify-between rounded-md bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-white/[0.04] ${NUM}`}
                                            >
                                                <span className="text-slate-500 dark:text-slate-400">
                                                    Total: {formatCurrency(parseFloat(data.monto_real) || 0)} efectivo + {formatCurrency(qrNeto)} QR
                                                </span>
                                                <span className="font-semibold text-amber-700 dark:text-amber-300">
                                                    {formatCurrency((parseFloat(data.monto_real) || 0) + qrNeto)}
                                                </span>
                                            </div>
                                        )}
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Cuenta solo los billetes y monedas.{' '}
                                            {hayNoEfectivo && (
                                                <strong className="text-blue-700 dark:text-blue-300">No sumes las transferencias ni los QR.</strong>
                                            )}
                                        </p>
                                    </div>

                                    {/* Diferencia en vivo */}
                                    {estadoDif ? (
                                        <div className={`rounded-xl border p-3 ${estadoDif.caja}`}>
                                            <div className="flex items-center justify-between">
                                                <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${estadoDif.texto}`}>
                                                    <estadoDif.Icon className="h-4 w-4" />
                                                    {estadoDif.label}
                                                </span>
                                                <span className={`text-lg font-semibold ${NUM} ${estadoDif.texto}`}>
                                                    {estadoDif.signo}
                                                    {formatCurrency(Math.abs(diferencia))}
                                                </span>
                                            </div>
                                            <p className={`mt-0.5 text-xs ${estadoDif.texto} opacity-80`}>{estadoDif.nota}</p>
                                        </div>
                                    ) : (
                                        <div className="rounded-xl border border-dashed border-slate-200 p-3 text-center text-xs text-slate-400 dark:border-white/[0.08]">
                                            La diferencia aparecerá al ingresar el monto contado
                                        </div>
                                    )}

                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <Label htmlFor="observaciones" className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                                Observaciones{' '}
                                                {hayMonto && !cuadra && (
                                                    <span className="font-normal text-rose-600 dark:text-rose-400">· explica la diferencia</span>
                                                )}
                                            </Label>
                                            <button
                                                type="button"
                                                onClick={aplicarObservacion}
                                                title="Escribe una observación con el resultado del conteo (se agrega a lo que ya escribiste)"
                                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-[11px] font-medium text-violet-700 hover:bg-violet-100 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300 dark:hover:bg-violet-500/20"
                                            >
                                                <Sparkles className="h-3 w-3" /> Generar
                                            </button>
                                        </div>
                                        <Textarea
                                            id="observaciones"
                                            value={data.observaciones}
                                            onChange={(e) => setData('observaciones', e.target.value)}
                                            placeholder={
                                                hayMonto && !cuadra ? 'Motivo del sobrante o faltante…' : 'Notas adicionales sobre el cierre…'
                                            }
                                            rows={3}
                                            className="dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100"
                                        />
                                        {errors.observaciones && <p className="text-sm text-red-600 dark:text-red-400">{errors.observaciones}</p>}
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label htmlFor="fecha_cierre" className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                            Fecha de cierre
                                        </Label>
                                        <Input
                                            id="fecha_cierre"
                                            type="date"
                                            value={data.fecha_cierre}
                                            onChange={(e) => setData('fecha_cierre', e.target.value)}
                                            max={hoyLocal()}
                                            className="dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 bg-white px-6 py-3 dark:border-white/[0.07] dark:bg-[#10151c]">
                                <p className="hidden text-xs text-slate-500 sm:block dark:text-slate-400">
                                    El cierre queda <strong>pendiente</strong> hasta que el administrador lo consolide.
                                </p>
                                <div className="ml-auto flex gap-2">
                                    <Button type="button" variant="outline" onClick={onClose} disabled={enviando}>
                                        Cancelar
                                    </Button>
                                    <Button
                                        type="submit"
                                        disabled={enviando || !hayMonto}
                                        className="bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400"
                                    >
                                        {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                                        {enviando ? 'Cerrando…' : 'Cerrar caja'}
                                    </Button>
                                </div>
                            </div>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            {/* Modal de selección de salida (impresión/PDF) */}
            {outputModal.isOpen && outputModal.aperturaId && (
                <OutputSelectionModal
                    isOpen={outputModal.isOpen}
                    onClose={() => {
                        console.log('🔴 [OutputSelectionModal] Cerrando y recargando página');
                        setOutputModal({ isOpen: false });
                        // Pequeño delay para permitir que se complete la descarga antes de recargar
                        setTimeout(() => {
                            window.location.href = '/cajas';
                        }, 500);
                    }}
                    documentoId={outputModal.aperturaId}
                    tipoDocumento={'caja' as TipoDocumento}
                    printType="cierre"
                />
            )}
        </Fragment>
    );
}
