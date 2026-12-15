/**
 * DesglosePageosCard Component
 *
 * Responsabilidades:
 * ✅ Mostrar desglose de pagos por tipo desde detalles_pago_venta
 * ✅ Mostrar cantidad y monto total por tipo de pago
 * ✅ Mostrar sumatoria total de pagos desglosados
 */

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/presentation/components/ui/card';
import { Loader2 } from 'lucide-react';

interface DetallePagoDesglosado {
    tipo_pago_id: number;
    tipo: string;
    codigo: string;
    total: number;
    cantidad: number;
}

interface DesglosePageosCardProps {
    detallesPagoDesglosado: DetallePagoDesglosado[] | null;
    totalDetallesPago: number;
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

export function DesglosePageosCard({ detallesPagoDesglosado, totalDetallesPago = 0, cargando = false }: DesglosePageosCardProps) {
    if (cargando) {
        return (
            <Card className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]">
                <CardHeader>
                    <CardTitle className="text-slate-900 dark:text-white">💳 Desglose de Pagos por Tipo</CardTitle>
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

    if (!detallesPagoDesglosado || detallesPagoDesglosado.length === 0) {
        return (
            <Card className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]">
                <CardHeader>
                    <CardTitle className="text-slate-900 dark:text-white">💳 Desglose de Pagos por Tipo</CardTitle>
                    <CardDescription>Sumatoria de pagos registrados en detalles_pago_venta</CardDescription>
                </CardHeader>
                <CardContent>
                    <p className="py-8 text-center text-slate-500 dark:text-slate-400">No hay pagos desglosados registrados</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]">
            <CardHeader>
                <CardTitle className="text-slate-900 dark:text-white">💳 Desglose de Pagos por Tipo</CardTitle>
                <CardDescription>Sumatoria de pagos registrados en detalles_pago_venta</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    {/* Tabla de desglose */}
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-slate-100 bg-blue-50/60 dark:border-white/[0.06] dark:bg-white/[0.02]">
                                    <th className="px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-300">Tipo de Pago</th>
                                    <th className="px-4 py-3 text-right font-semibold text-slate-700 dark:text-slate-300">Cantidad</th>
                                    <th className="px-4 py-3 text-right font-semibold text-slate-700 dark:text-slate-300">Monto Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {detallesPagoDesglosado.map((detalle, index) => (
                                    <tr
                                        key={`${detalle.tipo_pago_id}-${index}`}
                                        className="border-b border-slate-100 transition-colors hover:bg-blue-50/50 dark:border-white/[0.06] dark:hover:bg-white/[0.03]"
                                    >
                                        <td className="px-4 py-3">
                                            <div>
                                                <p className="font-medium text-slate-900 dark:text-white">{detalle.tipo}</p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">({detalle.codigo})</p>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">{detalle.cantidad}</td>
                                        <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-white">
                                            {formatCurrency(detalle.total)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Sumatoria Total */}
                    <div className="border-t border-slate-100 pt-4 dark:border-white/[0.06]">
                        <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50/80 to-indigo-50/40 p-4 dark:border-blue-500/25 dark:from-blue-500/[0.08] dark:to-indigo-500/[0.04]">
                            <span className="text-lg font-semibold text-slate-900 dark:text-white">Total Pagos Desglosados:</span>
                            <span className="text-2xl font-bold text-blue-600 dark:text-blue-400">{formatCurrency(totalDetallesPago)}</span>
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
