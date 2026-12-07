import { useAuth } from '@/application/hooks/use-auth';
import AppLayout from '@/layouts/app-layout';
import EstadisticasComprasComponent from '@/presentation/components/compras/estadisticas-compras';
import FiltrosComprasComponent from '@/presentation/components/compras/filtros-compras';
import TablaCompras from '@/presentation/components/compras/tabla-compras';
import { ImprimirComprasButton } from '@/presentation/components/impresion/ImprimirComprasButton';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, usePage } from '@inertiajs/react';
import { Plus } from 'lucide-react';

import type { Compra, DatosParaFiltrosCompras, EstadisticasCompras, FiltrosCompras } from '@/domain/entities/compras';
import type { Pagination } from '@/domain/entities/shared';

interface PageProps extends InertiaPageProps {
    compras: Pagination<Compra>;
    filtros: FiltrosCompras;
    estadisticas: EstadisticasCompras;
    datosParaFiltros: DatosParaFiltrosCompras;
}

const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

export default function ComprasIndex() {
    const { props } = usePage<PageProps>();
    const { can } = useAuth();

    const compras = props.compras;
    const filtros = props.filtros || {};

    return (
        <AppLayout breadcrumbs={[{ title: 'Compras', href: '/compras' }]}>
            <Head title="Compras" />

            <div className="flex flex-col gap-4 p-4 md:p-6">
                {/* Encabezado */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <p className={EYEBROW}>Abastecimiento</p>
                        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">Compras</h1>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Registro de compras a proveedores, con su estado, forma de pago y factura.</p>
                    </div>
                    <div className="flex items-center gap-2">
                        {compras.data && compras.data.length > 0 && <ImprimirComprasButton compras={compras.data} filtros={filtros} className="h-8 px-2.5 text-xs" />}
                        {can('compras.create') && (
                            <Link
                                href="/compras/create"
                                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-sm font-medium text-white transition hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                            >
                                <Plus className="h-4 w-4" />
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
