/**
 * Página: Dashboard de Inventario
 *
 * Resumen general del inventario. El procesamiento de datos vive en useDashboardInventario.
 */

import { useAuth } from '@/application/hooks/use-auth';
import { useDashboardInventario } from '@/application/hooks/use-dashboard-inventario';
import type { DashboardPageProps } from '@/domain/entities/dashboard-inventario';
import AppLayout from '@/layouts/app-layout';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, usePage } from '@inertiajs/react';
import { Boxes, Lock } from 'lucide-react';

import EnlacesRapidos from '@/presentation/components/dashboard/EnlacesRapidos';
import EstadisticasCards from '@/presentation/components/dashboard/EstadisticasCards';
import MovimientosRecientes from '@/presentation/components/dashboard/MovimientosRecientes';
import ProductosMasMovidos from '@/presentation/components/dashboard/ProductosMasMovidos';
import StockYProductos from '@/presentation/components/dashboard/StockYProductos';

interface PageProps extends InertiaPageProps {
    estadisticas: DashboardPageProps['estadisticas'];
    stock_por_almacen: DashboardPageProps['stock_por_almacen'];
    movimientos_recientes: DashboardPageProps['movimientos_recientes'];
    productos_mas_movidos: DashboardPageProps['productos_mas_movidos'];
}

const breadcrumbs = [{ title: 'Inventario', href: '/inventario' }];

export default function Dashboard() {
    const { props } = usePage<PageProps>();
    const { can } = useAuth();

    // Debe ir antes de cualquier return temprano (regla de hooks)
    const { data, movimientosRecientes, productosMasMovidos } = useDashboardInventario({
        estadisticas: props.estadisticas,
        stock_por_almacen: props.stock_por_almacen,
        movimientos_recientes: props.movimientos_recientes,
        productos_mas_movidos: props.productos_mas_movidos,
    });

    if (!can('inventario.dashboard')) {
        return (
            <AppLayout breadcrumbs={breadcrumbs}>
                <Head title="Acceso denegado" />
                <div className="flex min-h-[50vh] items-center justify-center p-6">
                    <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
                        <Lock className="mx-auto h-5 w-5 text-slate-400" />
                        <p className="mt-2 text-sm font-medium text-slate-900 dark:text-slate-100">No tienes permiso para ver esta página</p>
                    </div>
                </div>
            </AppLayout>
        );
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Inventario" />

            <div className="flex flex-col gap-4 bg-gradient-to-b from-slate-50 via-white to-sky-50/70 p-4 md:p-6 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
                {/* Encabezado */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm ring-1 shadow-blue-600/30 ring-blue-500/20 ring-inset dark:from-blue-500 dark:to-indigo-500">
                            <Boxes className="h-5 w-5" />
                        </div>
                        <div>
                            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                                Inventario
                            </p>
                            <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Resumen de inventario</h1>
                        </div>
                    </div>
                    <EnlacesRapidos
                        canViewStockBajo={can('inventario.stock-bajo')}
                        canViewMovimientos={can('inventario.movimientos')}
                        canAdjust={can('inventario.ajuste.form')}
                        canViewReportes={can('inventario.reportes')}
                    />
                </div>

                <EstadisticasCards
                    estadisticas={data.estadisticas}
                    canViewStockBajo={can('inventario.stock-bajo')}
                    canViewProximosVencer={can('inventario.proximos-vencer')}
                    canViewVencidos={can('inventario.vencidos')}
                />

                <StockYProductos stockPorAlmacen={props.stock_por_almacen} />

                <div className="grid gap-4 lg:grid-cols-3">
                    <div className="lg:col-span-2">
                        <MovimientosRecientes movimientos={movimientosRecientes} canViewAll={can('inventario.movimientos')} />
                    </div>
                    <ProductosMasMovidos productos={productosMasMovidos} />
                </div>
            </div>
        </AppLayout>
    );
}
