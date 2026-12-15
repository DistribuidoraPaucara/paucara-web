import { useAuth } from '@/application/hooks/use-auth';
import AppLayout from '@/layouts/app-layout';
import EstadisticasComprasComponent from '@/presentation/components/compras/estadisticas-compras';
import FiltrosComprasComponent from '@/presentation/components/compras/filtros-compras';
import TablaCompras from '@/presentation/components/compras/tabla-compras';
import { ImprimirComprasButton } from '@/presentation/components/impresion/ImprimirComprasButton';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, usePage } from '@inertiajs/react';
import { Plus, ShoppingCart } from 'lucide-react';

import type { Compra, DatosParaFiltrosCompras, EstadisticasCompras, FiltrosCompras } from '@/domain/entities/compras';
import type { Pagination } from '@/domain/entities/shared';

interface PageProps extends InertiaPageProps {
    compras: Pagination<Compra>;
    filtros: FiltrosCompras;
    estadisticas: EstadisticasCompras;
    datosParaFiltros: DatosParaFiltrosCompras;
}

export default function ComprasIndex() {
    const { props } = usePage<PageProps>();
    const { can } = useAuth();

    const compras = props.compras;
    const filtros = props.filtros || {};

    return (
        <AppLayout breadcrumbs={[{ title: 'Compras', href: '/compras' }]}>
            <Head title="Compras" />

            <div className="flex flex-col gap-4 bg-gradient-to-b from-slate-50 via-white to-sky-50/70 p-4 md:p-6 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
                {/* Encabezado */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm ring-1 shadow-blue-600/30 ring-blue-500/20 ring-inset dark:from-blue-500 dark:to-indigo-500">
                            <ShoppingCart className="h-5 w-5" />
                        </div>
                        <div>
                            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                                Abastecimiento
                            </p>
                            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">Compras</h1>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                Registro de compras a proveedores, con su estado, forma de pago y factura.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {compras.data && compras.data.length > 0 && (
                            <ImprimirComprasButton compras={compras.data} filtros={filtros} className="h-8 px-2.5 text-xs" />
                        )}
                        {can('compras.create') && (
                            <Link
                                href="/compras/create"
                                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 px-3 text-xs font-medium text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-700 hover:to-indigo-700 dark:from-blue-500 dark:to-indigo-500 dark:hover:from-blue-400 dark:hover:to-indigo-400"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Nueva compra
                            </Link>
                        )}
                    </div>
                </div>

                {props.estadisticas && <EstadisticasComprasComponent estadisticas={props.estadisticas} />}

                <FiltrosComprasComponent filtros={filtros} datosParaFiltros={props.datosParaFiltros} />

                <TablaCompras paginacion={compras} sortBy={filtros.sort_by} sortDir={filtros.sort_dir} />
            </div>
        </AppLayout>
    );
}
