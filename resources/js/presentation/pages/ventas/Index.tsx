import { useAuth } from '@/application/hooks/use-auth';
import { useCajaWarning } from '@/application/hooks/use-caja-warning';
import AppLayout from '@/layouts/app-layout';
import { AlertSinCaja } from '@/presentation/components/cajas/alert-sin-caja';
import { ImprimirVentasButton } from '@/presentation/components/impresion/ImprimirVentasButton';
import EstadisticasVentasComponent from '@/presentation/components/ventas/estadisticas-ventas';
import FiltrosVentasComponent from '@/presentation/components/ventas/filtros-ventas';
import TablaVentas from '@/presentation/components/ventas/tabla-ventas';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { Plus, ShoppingCart } from 'lucide-react';

// Importar tipos del domain
import type { Pagination } from '@/domain/entities/shared';
import type { DatosParaFiltrosVentas, EstadisticasVentas, FiltrosVentas, Venta } from '@/domain/entities/ventas';

interface PageProps extends InertiaPageProps {
    ventas: Pagination<Venta>;
    filtros: FiltrosVentas;
    estadisticas: EstadisticasVentas;
    datosParaFiltros?: DatosParaFiltrosVentas;
    miCaja?: { apertura_id: number; nombre: string | null; desde: string } | null;
}

export default function VentasIndex() {
    const { props } = usePage<PageProps>();
    const { can } = useAuth();
    const { shouldShowBanner } = useCajaWarning();

    const ventas = props.ventas;
    const filtros = props.filtros || {};
    const estadisticas = props.estadisticas;
    const datosParaFiltros = props.datosParaFiltros || {
        clientes: [],
        estados_documento: [],
        monedas: [],
        usuarios: [],
    };

    // 🔍 Handler para cambios en filtros
    const handleFiltrosChange = (nuevosFiltros: FiltrosVentas) => {
        const params = new URLSearchParams();

        // Búsqueda principal (folio, número de venta o datos del cliente)
        if (nuevosFiltros.search) params.append('search', nuevosFiltros.search);
        if (nuevosFiltros.id) params.append('id', nuevosFiltros.id.toString());
        if (nuevosFiltros.numero) params.append('numero', nuevosFiltros.numero);

        // Agregar solo filtros que tienen valor
        if (nuevosFiltros.cliente_id) params.append('cliente_id', nuevosFiltros.cliente_id.toString());
        if (nuevosFiltros.estado_documento_id) params.append('estado_documento_id', nuevosFiltros.estado_documento_id.toString());
        if (nuevosFiltros.usuario_id) params.append('usuario_id', nuevosFiltros.usuario_id.toString());
        if (nuevosFiltros.fecha_desde) params.append('fecha_desde', nuevosFiltros.fecha_desde);
        if (nuevosFiltros.fecha_hasta) params.append('fecha_hasta', nuevosFiltros.fecha_hasta);
        if (nuevosFiltros.monto_min) params.append('monto_min', nuevosFiltros.monto_min.toString());
        if (nuevosFiltros.monto_max) params.append('monto_max', nuevosFiltros.monto_max.toString());
        if (nuevosFiltros.moneda_id) params.append('moneda_id', nuevosFiltros.moneda_id.toString());
        if (nuevosFiltros.id_desde) params.append('id_desde', nuevosFiltros.id_desde.toString());
        if (nuevosFiltros.id_hasta) params.append('id_hasta', nuevosFiltros.id_hasta.toString());
        if (nuevosFiltros.tipo_pago_id) params.append('tipo_pago_id', nuevosFiltros.tipo_pago_id.toString());
        if (nuevosFiltros.todas_fechas) params.append('todas_fechas', '1');
        if (nuevosFiltros.excluir_tipo_pago_id) params.append('excluir_tipo_pago_id', nuevosFiltros.excluir_tipo_pago_id.toString());
        if (nuevosFiltros.por_cobrar) params.append('por_cobrar', nuevosFiltros.por_cobrar);
        if (nuevosFiltros.preventista_id) params.append('preventista_id', nuevosFiltros.preventista_id.toString());
        if (nuevosFiltros.tipo_venta) params.append('tipo_venta', nuevosFiltros.tipo_venta);
        if (nuevosFiltros.mis_ventas) params.append('mis_ventas', nuevosFiltros.mis_ventas);

        // ✅ NUEVO: Agregar parámetros de ordenamiento
        if (nuevosFiltros.sort_by) params.append('sort_by', nuevosFiltros.sort_by);
        if (nuevosFiltros.sort_order) params.append('sort_order', nuevosFiltros.sort_order);
        if (nuevosFiltros.per_page) params.append('per_page', nuevosFiltros.per_page.toString());

        const queryString = params.toString();
        const url = queryString ? `/ventas?${queryString}` : '/ventas';

        router.visit(url);
    };

    return (
        <AppLayout breadcrumbs={[{ title: 'Ventas', href: '/ventas' }]}>
            <Head title="Ventas" />

            <div className="flex flex-col gap-4 bg-gradient-to-b from-slate-50 via-white to-sky-50/70 p-4 md:p-6 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
                {shouldShowBanner && <AlertSinCaja onAbrir={() => router.visit('/cajas')} onVerCajas={() => router.visit('/cajas')} />}

                {/* Encabezado */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm ring-1 shadow-blue-600/30 ring-blue-500/20 ring-inset dark:from-blue-500 dark:to-indigo-500">
                            <ShoppingCart className="h-5 w-5" />
                        </div>
                        <div>
                            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                                Comercial
                            </p>
                            <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-900 dark:text-white">Ventas</h1>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Busca, revisa y gestiona las ventas registradas.</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                        {ventas.data && ventas.data.length > 0 && (
                            <ImprimirVentasButton ventas={ventas.data} filtros={filtros} className="h-8 px-2.5 text-xs" />
                        )}
                        {can('ventas.create') && (
                            <Link
                                href="/ventas/create"
                                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 px-3 text-xs font-medium text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-700 hover:to-indigo-700 dark:from-blue-500 dark:to-indigo-500 dark:hover:from-blue-400 dark:hover:to-indigo-400"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Nueva venta
                            </Link>
                        )}
                    </div>
                </div>

                {estadisticas && estadisticas.total_ventas !== undefined && <EstadisticasVentasComponent estadisticas={estadisticas} />}

                <FiltrosVentasComponent
                    filtros={filtros}
                    datosParaFiltros={datosParaFiltros}
                    onFiltrosChange={handleFiltrosChange}
                    miCaja={props.miCaja ?? null}
                />

                <TablaVentas ventas={ventas} filtros={filtros} />
            </div>
        </AppLayout>
    );
}
