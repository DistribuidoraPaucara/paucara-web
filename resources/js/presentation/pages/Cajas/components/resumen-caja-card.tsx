/**
 * ResumenCajaCard Component - Tabla Format
 *
 * Responsabilidades:
 * ✅ Mostrar resumen de datos de cierre de caja en tabla
 * ✅ Mostrar ventas por tipo de pago
 * ✅ Mostrar ingresos, egresos y efectivo esperado
 * ✅ Manejo de estados de carga
 */

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/presentation/components/ui/card';
import { ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { useState } from 'react';

interface VentaPorTipoPago {
    tipo: string;
    total: number;
    cantidad: number;
}

interface DatosResumen {
    apertura: number;
    totalVentas: number;
    ventasAnuladas: number;
    pagosCredito: number;
    totalSalidas: number;
    totalIngresos: number;
    totalEgresos: number;
    efectivoEsperado: number;
    ventasPorTipoPago: VentaPorTipoPago[];
    sumatorialGastos?: number; // ✅ NUEVO: Desglose de gastos
    sumatorialPagosSueldo?: number; // ✅ NUEVO: Desglose de sueldos
    sumatorialAnticipos?: number; // ✅ NUEVO: Desglose de anticipos
    sumatorialCompras?: number; // ✅ NUEVO: Desglose de compras
    sumatorialAnulaciones?: number; // ✅ NUEVO: Desglose de anulaciones
    totalDetallesPago?: number; // ✅ NUEVO: Dinero real de ventas (desde detalles_pago_venta)
}

interface ResumenCajaCardProps {
    datosResumen: DatosResumen | null;
    cargando?: boolean;
}

const formatCurrency = (value: number): string => {
    return new Intl.NumberFormat('es-BO', {
        style: 'currency',
        currency: 'BOB',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(value);
};

export function ResumenCajaCard({ datosResumen, cargando = false }: ResumenCajaCardProps) {
    const [isExpanded, setIsExpanded] = useState(false);

    if (cargando) {
        return (
            <Card className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]">
                <CardHeader>
                    <CardTitle className="text-slate-900 dark:text-white">📊 Resumen de Caja</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center justify-center py-12">
                        <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                        <span className="ml-2 text-slate-600 dark:text-slate-400">Cargando datos...</span>
                    </div>
                </CardContent>
            </Card>
        );
    }

    if (!datosResumen) {
        return (
            <Card className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]">
                <CardHeader>
                    <CardTitle className="text-slate-900 dark:text-white">📊 Resumen de Caja</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="py-8 text-center text-slate-500 dark:text-slate-400">No hay datos disponibles</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]">
            <CardHeader>
                <div className="flex items-center justify-between">
                    <div>
                        <CardTitle className="text-slate-900 dark:text-white">📊 Resumen de Caja</CardTitle>
                        <CardDescription>Detalles financieros de la apertura actual</CardDescription>
                    </div>
                    <button
                        onClick={() => setIsExpanded(!isExpanded)}
                        className="rounded-lg p-2 text-slate-500 transition hover:bg-blue-50 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                    >
                        {isExpanded ? (
                            <ChevronUp className="h-5 w-5 text-slate-700 dark:text-slate-300" />
                        ) : (
                            <ChevronDown className="h-5 w-5 text-slate-700 dark:text-slate-300" />
                        )}
                    </button>
                </div>
            </CardHeader>

            {isExpanded && (
                <CardContent>
                    <div className="space-y-6">
                        {/* Tabla simple de resumen */}
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-slate-100 bg-blue-50/60 dark:border-white/[0.06] dark:bg-white/[0.02]">
                                        <th className="px-4 py-2 text-left font-semibold text-slate-900 dark:text-white">Concepto</th>
                                        <th className="px-4 py-2 text-right font-semibold text-slate-900 dark:text-white">Monto</th>
                                    </tr>
                                </thead>
                                <tbody className="space-y-1">
                                    <tr className="border-b border-slate-100 transition-colors hover:bg-blue-50/40 dark:border-white/[0.06] dark:hover:bg-white/[0.03]">
                                        <td className="px-4 py-2 text-slate-700 dark:text-slate-300">Apertura</td>
                                        <td className="px-4 py-2 text-right font-semibold text-blue-600 dark:text-blue-400">
                                            {formatCurrency(datosResumen.apertura)}
                                        </td>
                                    </tr>
                                    <tr className="border-b border-slate-100 transition-colors hover:bg-blue-50/40 dark:border-white/[0.06] dark:hover:bg-white/[0.03]">
                                        <td className="px-4 py-2 text-slate-700 dark:text-slate-300">Dinero Pagado (Ventas)</td>
                                        <td className="px-4 py-2 text-right font-semibold text-green-600 dark:text-green-400">
                                            {formatCurrency(datosResumen.totalDetallesPago ?? 0)}
                                        </td>
                                    </tr>
                                    {datosResumen.ventasAnuladas > 0 && (
                                        <tr className="border-b border-slate-100 transition-colors hover:bg-blue-50/40 dark:border-white/[0.06] dark:hover:bg-white/[0.03]">
                                            <td className="px-4 py-2 text-slate-700 dark:text-slate-300">Ventas Anuladas</td>
                                            <td className="px-4 py-2 text-right font-semibold text-red-600 dark:text-red-400">
                                                {formatCurrency(datosResumen.ventasAnuladas)}
                                            </td>
                                        </tr>
                                    )}
                                    {datosResumen.pagosCredito > 0 && (
                                        <tr className="border-b border-slate-100 transition-colors hover:bg-blue-50/40 dark:border-white/[0.06] dark:hover:bg-white/[0.03]">
                                            <td className="px-4 py-2 text-slate-700 dark:text-slate-300">Pagos Crédito</td>
                                            <td className="px-4 py-2 text-right font-semibold text-green-600 dark:text-green-400">
                                                {formatCurrency(datosResumen.pagosCredito)}
                                            </td>
                                        </tr>
                                    )}
                                    <tr className="border-y-2 border-emerald-200 bg-emerald-50/70 font-bold dark:border-emerald-500/25 dark:bg-emerald-500/[0.08]">
                                        <td className="px-4 py-2 text-slate-900 dark:text-white">Total Ingresos</td>
                                        <td className="px-4 py-2 text-right text-green-700 dark:text-green-300">
                                            {formatCurrency(datosResumen.totalIngresos)}
                                        </td>
                                    </tr>

                                    {datosResumen.sumatorialGastos > 0 && (
                                        <tr className="border-b border-slate-100 transition-colors hover:bg-blue-50/40 dark:border-white/[0.06] dark:hover:bg-white/[0.03]">
                                            <td className="px-4 py-2 text-slate-700 dark:text-slate-300">Gastos</td>
                                            <td className="px-4 py-2 text-right font-semibold text-red-600 dark:text-red-400">
                                                {formatCurrency(datosResumen.sumatorialGastos)}
                                            </td>
                                        </tr>
                                    )}
                                    {datosResumen.sumatorialPagosSueldo > 0 && (
                                        <tr className="border-b border-slate-100 transition-colors hover:bg-blue-50/40 dark:border-white/[0.06] dark:hover:bg-white/[0.03]">
                                            <td className="px-4 py-2 text-slate-700 dark:text-slate-300">Sueldos</td>
                                            <td className="px-4 py-2 text-right font-semibold text-red-600 dark:text-red-400">
                                                {formatCurrency(datosResumen.sumatorialPagosSueldo)}
                                            </td>
                                        </tr>
                                    )}
                                    {datosResumen.sumatorialAnticipos > 0 && (
                                        <tr className="border-b border-slate-100 transition-colors hover:bg-blue-50/40 dark:border-white/[0.06] dark:hover:bg-white/[0.03]">
                                            <td className="px-4 py-2 text-slate-700 dark:text-slate-300">Anticipos</td>
                                            <td className="px-4 py-2 text-right font-semibold text-red-600 dark:text-red-400">
                                                {formatCurrency(datosResumen.sumatorialAnticipos)}
                                            </td>
                                        </tr>
                                    )}
                                    {datosResumen.sumatorialCompras > 0 && (
                                        <tr className="border-b border-slate-100 transition-colors hover:bg-blue-50/40 dark:border-white/[0.06] dark:hover:bg-white/[0.03]">
                                            <td className="px-4 py-2 text-slate-700 dark:text-slate-300">Compras</td>
                                            <td className="px-4 py-2 text-right font-semibold text-red-600 dark:text-red-400">
                                                {formatCurrency(datosResumen.sumatorialCompras)}
                                            </td>
                                        </tr>
                                    )}
                                    {datosResumen.sumatorialAnulaciones > 0 && (
                                        <tr className="border-b border-slate-100 transition-colors hover:bg-blue-50/40 dark:border-white/[0.06] dark:hover:bg-white/[0.03]">
                                            <td className="px-4 py-2 text-slate-700 dark:text-slate-300">Anulaciones</td>
                                            <td className="px-4 py-2 text-right font-semibold text-red-600 dark:text-red-400">
                                                {formatCurrency(datosResumen.sumatorialAnulaciones)}
                                            </td>
                                        </tr>
                                    )}
                                    <tr className="border-y-2 border-rose-200 bg-rose-50/70 font-bold dark:border-rose-500/25 dark:bg-rose-500/[0.08]">
                                        <td className="px-4 py-2 text-slate-900 dark:text-white">Total Egresos</td>
                                        <td className="px-4 py-2 text-right text-red-700 dark:text-red-300">
                                            {formatCurrency(datosResumen.totalEgresos)}
                                        </td>
                                    </tr>

                                    <tr className="border-t-2 border-blue-200 bg-gradient-to-r from-blue-50/80 to-indigo-50/40 text-base font-bold dark:border-blue-500/25 dark:from-blue-500/[0.08] dark:to-indigo-500/[0.04]">
                                        <td className="px-4 py-3 text-blue-900 dark:text-blue-100">Efectivo Esperado</td>
                                        <td className="px-4 py-3 text-right text-blue-900 dark:text-blue-100">
                                            {formatCurrency(datosResumen.efectivoEsperado)}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        {/* Desglose de Ventas por Tipo */}
                        {datosResumen.ventasPorTipoPago.length > 0 && (
                            <div>
                                <h5 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Ventas por Tipo de Pago</h5>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b border-slate-100 bg-blue-50/60 dark:border-white/[0.06] dark:bg-white/[0.02]">
                                                <th className="px-4 py-2 text-left font-semibold text-slate-900 dark:text-white">Tipo</th>
                                                <th className="px-4 py-2 text-center font-semibold text-slate-900 dark:text-white">Cant.</th>
                                                <th className="px-4 py-2 text-right font-semibold text-slate-900 dark:text-white">Monto</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {datosResumen.ventasPorTipoPago.map((venta, index) => (
                                                <tr
                                                    key={index}
                                                    className="border-b border-slate-100 transition-colors hover:bg-blue-50/40 dark:border-white/[0.06] dark:hover:bg-white/[0.03]"
                                                >
                                                    <td className="px-4 py-2 text-slate-700 dark:text-slate-300">{venta.tipo}</td>
                                                    <td className="px-4 py-2 text-center text-slate-600 dark:text-slate-400">{venta.cantidad}</td>
                                                    <td className="px-4 py-2 text-right font-semibold text-green-600 dark:text-green-400">
                                                        {formatCurrency(venta.total)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                </CardContent>
            )}
        </Card>
    );
}
