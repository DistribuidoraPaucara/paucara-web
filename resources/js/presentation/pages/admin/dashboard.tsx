/**
 * Dashboard Administrativo
 * Resumen completo del sistema con todas las métricas
 */

import AppLayout from '@/layouts/app-layout';
import { type BreadcrumbItem } from '@/types';
import { Head, router } from '@inertiajs/react';
import { useState, useEffect } from 'react';
import {
    DollarSign,
    ShoppingCart,
    Package,
    Wallet,
    Users,
    FileText,
    Activity,
    Filter
} from 'lucide-react';

import { MetricCard } from '@/presentation/components/dashboard/metric-card';
import { ChartWrapper } from '@/presentation/components/dashboard/chart-wrapper';
import { AlertasStock } from '@/presentation/components/dashboard/alertas-stock';
import { ProductosMasVendidos } from '@/presentation/components/dashboard/productos-mas-vendidos';
import { PeriodSelector } from '@/presentation/components/dashboard/period-selector';
import { AlertCircle } from 'lucide-react';
import CalendarioVencimientosGrid from '@/presentation/components/admin/calendario-vencimientos-grid';
import FiltrosVencimientos from '@/presentation/components/admin/filtros-vencimientos';

interface AdminDashboardProps {
    metricas: {
        ventas: {
            total: number;
            cantidad: number;
            promedio: number;
            cambio_porcentual: number;
        };
        compras: {
            total: number;
            cantidad: number;
            promedio: number;
            cambio_porcentual: number;
        };
        inventario: {
            total_productos: number;
            stock_total: number;
            valor_inventario: number;
            productos_sin_stock: number;
        };
        caja: {
            ingresos: number;
            egresos: number;
            saldo: number;
            total_movimientos: number;
        };
        clientes: {
            total: number;
            nuevos: number;
            activos: number;
            con_credito: number;
        };
        proformas: {
            total: number;
            aprobadas: number;
            pendientes: number;
            tasa_aprobacion: number;
        };
    };
    graficoVentas: {
        labels: string[];
        datasets: Array<{
            label: string;
            data: number[];
            backgroundColor: string;
            borderColor: string;
            tension?: number;
            yAxisID?: string;
        }>;
    };
    productosMasVendidos: Array<{
        nombre: string;
        total_vendido: number;
        ingresos_total: number;
    }>;
    alertasStock: {
        stock_bajo: number;
        stock_critico: number;
        productos_afectados: Array<{
            producto: string;
            almacen: string;
            cantidad_actual: number;
            stock_minimo: number;
        }>;
    };
    ventasPorCanal: Record<string, {
        total: number;
        monto: number;
    }>;
    cuentasVencidas?: Array<{
        id: number;
        cliente_nombre: string;
        saldo_pendiente: number;
        dias_vencido: number;
        fecha_vencimiento: string;
        referencia_documento: string;
        estado: string;
    }>;
    totalCuentasVencidas?: number;
    totalMontoVencido?: number;
    periodo: string;
    titulo: string;
    descripcion: string;
}

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Admin',
        href: '/admin/dashboard',
    },
    {
        title: 'Dashboard',
        href: '/admin/dashboard',
    },
];

export default function AdminDashboard({
    metricas,
    graficoVentas,
    productosMasVendidos,
    alertasStock,
    ventasPorCanal,
    cuentasVencidas = [],
    totalCuentasVencidas = 0,
    totalMontoVencido = 0,
    periodo: initialPeriodo = 'mes_actual',
    titulo = 'Dashboard Administrativo',
    descripcion = 'Resumen completo del sistema',
}: AdminDashboardProps) {
    const [periodo, setPeriodo] = useState(initialPeriodo);
    const [loading, setLoading] = useState(false);
    const [vencimientos, setVencimientos] = useState<any[]>([]);
    const [mesCalendario, setMesCalendario] = useState(new Date().toISOString().slice(0, 7));
    const [filtros, setFiltros] = useState<{ tipo: string[]; estado: string[]; busqueda: string }>({
        tipo: ['prestamos', 'cuentas'],
        estado: [],
        busqueda: '',
    });
    const [loadingVencimientos, setLoadingVencimientos] = useState(true);
    const [filtrosExpandidos, setFiltrosExpandidos] = useState(false);
    const [mostrarTableVencidas, setMostrarTableVencidas] = useState(false);

    const defaultMetricas = {
        ventas: { total: 0, cantidad: 0, promedio: 0, cambio_porcentual: 0 },
        compras: { total: 0, cantidad: 0, promedio: 0, cambio_porcentual: 0 },
        inventario: { total_productos: 0, stock_total: 0, valor_inventario: 0, productos_sin_stock: 0 },
        caja: { ingresos: 0, egresos: 0, saldo: 0, total_movimientos: 0 },
        clientes: { total: 0, nuevos: 0, activos: 0, con_credito: 0 },
        proformas: { total: 0, aprobadas: 0, pendientes: 0, tasa_aprobacion: 0 },
    };

    const safeMetricas = {
        ...defaultMetricas,
        ventas: { ...defaultMetricas.ventas, ...metricas.ventas },
        compras: { ...defaultMetricas.compras, ...metricas.compras },
        inventario: { ...defaultMetricas.inventario, ...metricas.inventario },
        caja: { ...defaultMetricas.caja, ...metricas.caja },
        clientes: { ...defaultMetricas.clientes, ...metricas.clientes },
        proformas: { ...defaultMetricas.proformas, ...metricas.proformas },
    };

    const safeGraficoVentas = graficoVentas || { labels: [], datasets: [] };
    const safeProductosMasVendidos = productosMasVendidos || [];
    const safeAlertasStock = alertasStock || { stock_bajo: 0, stock_critico: 0, productos_afectados: [] };
    const safeVentasPorCanal = ventasPorCanal || {};

    const handlePeriodChange = (newPeriod: string) => {
        setPeriodo(newPeriod);
        setLoading(true);

        router.get('/admin/dashboard', { periodo: newPeriod }, {
            preserveScroll: true,
            onFinish: () => setLoading(false),
        });
    };

    useEffect(() => {
        cargarVencimientos();
    }, [mesCalendario, filtros]);

    const cargarVencimientos = async () => {
        try {
            setLoadingVencimientos(true);
            const params = new URLSearchParams();
            params.append('mes', mesCalendario);
            if (filtros.tipo.length > 0) {
                params.append('tipo', filtros.tipo.join(','));
            }
            if (filtros.estado.length > 0) {
                params.append('estado', filtros.estado.join(','));
            }
            if (filtros.busqueda) {
                params.append('busqueda', filtros.busqueda);
            }

            const response = await fetch(`/api/calendario-vencimientos?${params}`);
            const data = await response.json();

            if (data.success) {
                setVencimientos(data.data);
            }
        } catch (error) {
            console.error('Error cargando vencimientos:', error);
        } finally {
            setLoadingVencimientos(false);
        }
    };

    const handleMesChange = (nuevomes: string) => {
        setMesCalendario(nuevomes);
    };

    const handleFiltrosChange = (nuevosFiltros: { tipo: string[]; estado: string[]; busqueda: string }) => {
        setFiltros(nuevosFiltros);
    };

    const resumenVencimientos = {
        cuentasPorCobrar: vencimientos.filter(v => v.tipo === 'cuenta_por_cobrar').length,
        prestamosCliente: vencimientos.filter(v => v.tipo === 'prestamo_cliente').length,
        prestamosEvento: vencimientos.filter(v => v.tipo === 'prestamo_evento').length,
        prestamosProveedor: vencimientos.filter(v => v.tipo === 'prestamo_proveedor').length,
        total: vencimientos.length,
    };

    const ventasPorCanalConsolidado = Object.entries(safeVentasPorCanal).reduce((acc, [canal, datos]) => {
        const canalNorm = canal.toUpperCase().trim();
        if (canalNorm === 'WEB' || canalNorm === 'PRESENCIAL' || canalNorm === 'DIRECTO') {
            const clave = 'DIRECTO/PRESENCIAL';
            if (!acc[clave]) {
                acc[clave] = { total: 0, monto: 0 };
            }
            acc[clave].total += datos.total;
            acc[clave].monto += datos.monto;
        } else {
            acc[canal] = datos;
        }
        return acc;
    }, {} as Record<string, { total: number; monto: number }>);

    const ventasPorCanalData = {
        labels: Object.keys(ventasPorCanalConsolidado),
        datasets: [{
            data: Object.values(ventasPorCanalConsolidado).map((canal: { total: number; monto: number }) => canal.monto),
            backgroundColor: [
                'rgba(59, 130, 246, 0.8)',
                'rgba(16, 185, 129, 0.8)',
                'rgba(245, 158, 11, 0.8)',
                'rgba(239, 68, 68, 0.8)',
                'rgba(139, 92, 246, 0.8)',
            ],
            borderWidth: 0,
        }],
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Dashboard Administrativo" />

            <div className="flex h-full flex-1 flex-col gap-6 overflow-x-auto p-6">
                {/* Resumen de Vencimientos (bento) */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 md:grid-cols-5">
                    <div className="flex items-start justify-between bg-white p-4 dark:bg-slate-900">
                        <div>
                            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Total</p>
                            <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">{resumenVencimientos.total}</p>
                        </div>
                        <span className="text-lg opacity-70">📋</span>
                    </div>
                    <div className="flex items-start justify-between bg-white p-4 dark:bg-slate-900">
                        <div>
                            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Préstamos cliente</p>
                            <p className="mt-1 text-2xl font-semibold tabular-nums text-sky-700 dark:text-sky-300">{resumenVencimientos.prestamosCliente}</p>
                        </div>
                        <span className="text-lg opacity-70">📦</span>
                    </div>
                    <div className="flex items-start justify-between bg-white p-4 dark:bg-slate-900">
                        <div>
                            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Préstamos evento</p>
                            <p className="mt-1 text-2xl font-semibold tabular-nums text-violet-700 dark:text-violet-300">{resumenVencimientos.prestamosEvento}</p>
                        </div>
                        <span className="text-lg opacity-70">🎉</span>
                    </div>
                    <div className="flex items-start justify-between bg-white p-4 dark:bg-slate-900">
                        <div>
                            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Préstamos proveedor</p>
                            <p className="mt-1 text-2xl font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">{resumenVencimientos.prestamosProveedor}</p>
                        </div>
                        <span className="text-lg opacity-70">🏭</span>
                    </div>
                    <div className="flex items-start justify-between bg-white p-4 dark:bg-slate-900">
                        <div>
                            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Cuentas por cobrar</p>
                            <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{resumenVencimientos.cuentasPorCobrar}</p>
                        </div>
                        <span className="text-lg opacity-70">💰</span>
                    </div>
                </div>

                {/* Calendario de Vencimientos */}
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                                📅 Calendario de Vencimientos
                            </h2>
                            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                                Próximos vencimientos de Préstamos y Cuentas por Cobrar
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => {
                                    const fecha = new Date(mesCalendario);
                                    fecha.setMonth(fecha.getMonth() - 1);
                                    handleMesChange(fecha.toISOString().slice(0, 7));
                                }}
                                className="px-3 py-2 rounded-md bg-gray-200 hover:bg-gray-300 dark:bg-zinc-700 dark:hover:bg-zinc-600 text-sm font-medium"
                            >
                                ← Anterior
                            </button>
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-300 min-w-[120px] text-center">
                                {new Date(mesCalendario).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}
                            </span>
                            <button
                                onClick={() => {
                                    const fecha = new Date(mesCalendario);
                                    fecha.setMonth(fecha.getMonth() + 1);
                                    handleMesChange(fecha.toISOString().slice(0, 7));
                                }}
                                className="px-3 py-2 rounded-md bg-gray-200 hover:bg-gray-300 dark:bg-zinc-700 dark:hover:bg-zinc-600 text-sm font-medium"
                            >
                                Siguiente →
                            </button>

                            {/* Filtros Toggle Button */}
                            <button
                                type="button"
                                onClick={() => setFiltrosExpandidos(!filtrosExpandidos)}
                                aria-expanded={filtrosExpandidos}
                                className="ml-auto inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <Filter className="h-3.5 w-3.5" />
                                Filtros
                                <span className="text-[10px] text-slate-400">{filtrosExpandidos ? '▲' : '▼'}</span>
                            </button>
                        </div>
                    </div>

                    {/* Filters - Expandable Section (shown first but can be hidden) */}
                    {filtrosExpandidos && (
                        <FiltrosVencimientos filtros={filtros} onFiltrosChange={handleFiltrosChange} />
                    )}

                    {/* Calendar */}
                    {loadingVencimientos ? (
                        <div className="rounded-lg border border-gray-200 bg-white p-8 text-center dark:border-zinc-700 dark:bg-zinc-900">
                            <p className="text-gray-500 dark:text-gray-400">Cargando calendario...</p>
                        </div>
                    ) : (
                        <CalendarioVencimientosGrid vencimientos={vencimientos} mes={mesCalendario} />
                    )}

                    {/* Alertas Stock - Always visible below calendar */}
                    <AlertasStock
                        alertas={safeAlertasStock}
                        loading={loading}
                    />
                </div>

                {/* Cuentas por Cobrar Vencidas (tabla densa) */}
                {totalCuentasVencidas > 0 && (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                        <button
                            type="button"
                            onClick={() => setMostrarTableVencidas(!mostrarTableVencidas)}
                            aria-expanded={mostrarTableVencidas}
                            className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        >
                            <div className="flex min-w-0 items-center gap-3">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400">
                                    <AlertCircle className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        Cuentas por cobrar vencidas
                                    </p>
                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                        {totalCuentasVencidas} cuenta{totalCuentasVencidas !== 1 ? 's' : ''}
                                    </p>
                                </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-4">
                                <div className="text-right">
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Monto vencido</p>
                                    <p className="text-lg font-semibold tabular-nums text-rose-700 dark:text-rose-300">
                                        Bs. {totalMontoVencido.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </p>
                                </div>
                                <span className="text-[10px] text-slate-400">{mostrarTableVencidas ? '▲' : '▼'}</span>
                            </div>
                        </button>

                        {mostrarTableVencidas && (
                            <div className="border-t border-slate-200 dark:border-slate-800">
                                <div className="max-h-[360px] overflow-auto">
                                    <table className="w-full text-xs tabular-nums">
                                        <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                                            <tr>
                                                <th className="px-4 py-2 text-left font-medium">Cliente</th>
                                                <th className="px-4 py-2 text-left font-medium">Referencia</th>
                                                <th className="px-4 py-2 text-left font-medium">Vencimiento</th>
                                                <th className="px-4 py-2 text-right font-medium">Saldo</th>
                                                <th className="px-4 py-2 text-center font-medium">Días vencido</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {cuentasVencidas.map((cuenta) => (
                                                <tr key={cuenta.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                    <td className="px-4 py-2 font-medium text-slate-900 dark:text-slate-100">{cuenta.cliente_nombre}</td>
                                                    <td className="px-4 py-2 text-slate-600 dark:text-slate-400">{cuenta.referencia_documento}</td>
                                                    <td className="px-4 py-2 text-slate-600 dark:text-slate-400">{cuenta.fecha_vencimiento}</td>
                                                    <td className="px-4 py-2 text-right font-semibold text-slate-900 dark:text-slate-100">
                                                        Bs. {cuenta.saldo_pendiente.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </td>
                                                    <td className="px-4 py-2 text-center">
                                                        <span
                                                            className={`inline-flex min-w-[64px] justify-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                                                cuenta.dias_vencido > 30
                                                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                                                                    : cuenta.dias_vencido > 15
                                                                      ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300'
                                                                      : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                                            }`}
                                                        >
                                                            {cuenta.dias_vencido} días
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                {cuentasVencidas.length < totalCuentasVencidas && (
                                    <p className="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                        Mostrando {cuentasVencidas.length} de {totalCuentasVencidas} cuentas. Ver todas en módulo de Cuentas por Cobrar.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* Gráficos y datos detallados */}
                <div className="grid gap-4 lg:grid-cols-2">
                    {/* Gráfico de ventas */}
                    <ChartWrapper
                        title="Evolución de Ventas"
                        type="line"
                        data={safeGraficoVentas}
                        loading={loading}
                        className="lg:col-span-2"
                    />

                    {/* Ventas por canal */}
                    <ChartWrapper
                        title="Ventas por Canal"
                        type="doughnut"
                        data={ventasPorCanalData}
                        loading={loading}
                        height={250}
                    />

                    {/* Productos más vendidos */}
                    <ProductosMasVendidos
                        productos={safeProductosMasVendidos}
                        loading={loading}
                    />
                </div>
            </div>
        </AppLayout>
    );
}
