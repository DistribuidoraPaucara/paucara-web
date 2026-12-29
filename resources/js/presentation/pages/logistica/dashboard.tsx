import AppLayout from '@/layouts/app-layout';
import { Head, router } from '@inertiajs/react';
import { useEffect, useState } from 'react';

// Hooks
import { useNotifications } from '@/application/contexts/notifications-context';
import { useProformaFilters } from '@/application/hooks/use-proforma-filters';
import { useProformaModals } from '@/application/hooks/use-proforma-modals';

// Componentes
import { ProformasSection, type Panorama, type RecorridosGrupos } from './components/ProformasSection';
import { ProformaRechazoModal } from './components/modals/ProformaRechazoModal';

// Domain entities (centralized type definitions)
import type { DashboardLogisticaProps, ProformaAppExterna } from '@/domain/entities/logistica';

// Utilidades centralizadas
import { MOTIVOS_RECHAZO_PROFORMA } from '@/lib/proformas.utils';

interface DashboardProps extends DashboardLogisticaProps {
    localidades: Array<{ id: number; nombre: string }>;
    usuariosAprobadores: Array<{ id: number; name: string }>;
    estadosLogistica: Array<{ id: number; nombre: string; codigo: string }>;
    // ✅ NUEVO (2026-06-11): Datos dinámicos de estadísticas
    dashboardStats?: {
        estadisticas_por_estado: Array<{
            estado_id: number;
            estado_codigo: string;
            estado_nombre: string;
            estado_color: string;
            estado_icono: string;
            cantidad: number;
        }>;
        total_entregas: number;
        estados_disponibles: Array<{ id: number; nombre: string; codigo: string }>;
    } | null;
    /** Panorama de proformas abiertas (KPIs, gráfico de 14 días, alertas) */
    panorama?: Panorama | null;
}

export default function LogisticaDashboard({ proformasRecientes, localidades, usuariosAprobadores, estadosLogistica, panorama }: DashboardProps) {
    const [proformas, setProformas] = useState<ProformaAppExterna[]>(proformasRecientes.data);

    // Hooks de filtros
    const proformaFilters = useProformaFilters(proformasRecientes);

    // Las notificaciones en tiempo real las gestiona el NotificationsProvider global
    // (app.tsx). Aquí solo pedimos permiso del navegador; registrar listeners propios
    // duplicaba los toasts de proformas en esta página.
    const { requestNotificationPermission } = useNotifications();

    // Solicitar permisos de notificación al cargar
    useEffect(() => {
        requestNotificationPermission();
    }, [requestNotificationPermission]);

    // El backend aplica el rango por defecto de hoy cuando no hay filtros explícitos.
    // El frontend solo debe conservar los filtros que el usuario haya elegido manualmente.
    /* const {
        stats: proformaStats,
        loading: loadingProformaStats,
        error: proformaError,
    } = useProformaStats({
        // ✅ ACTUALIZADO 2026-03-06: DESACTIVAR polling completamente
        autoRefresh: false,
        refreshInterval: 30,
    }); */

    // Hook de modal de rechazo
    const {
        mostrarModalRechazo,
        proformaSeleccionada,
        motivoRechazo,
        motivoRechazoSeleccionado,
        procesandoId,
        setMotivoRechazo,
        setMotivoRechazoSeleccionado,
        abrirModalRechazo,
        cerrarModalRechazo,
        rechazarProforma,
    } = useProformaModals();

    // Actualizar proformas cuando cambian las props
    useEffect(() => {
        setProformas(proformasRecientes.data);
        proformaFilters.setPaginationInfo({
            current_page: proformasRecientes.current_page,
            last_page: proformasRecientes.last_page,
            per_page: proformasRecientes.per_page,
            total: proformasRecientes.total,
            from: proformasRecientes.from,
            to: proformasRecientes.to,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [proformasRecientes]);

    // Nota: el backend aplica un rango de entrega por defecto (ayer–hoy) cuando no
    // llegan parámetros de fecha_entrega_solicitada.

    // Verificar si proforma está vencida
    const estaVencida = (proforma: ProformaAppExterna): boolean => {
        if (!proforma.fecha_vencimiento) return false;
        const fechaVenc = new Date(proforma.fecha_vencimiento);
        return fechaVenc < new Date() && !['RECHAZADA', 'CONVERTIDA'].includes(proforma.estado);
    };

    // Ver proforma
    const handleVerProforma = (proforma: ProformaAppExterna) => {
        // ✅ ACTUALIZADO: Usar router.visit() para navegar en la misma página (no abre nueva pestaña)
        router.visit(`/proformas/${proforma.id}`);
    };

    // ✅ NUEVO: Editar proforma
    const handleEditarProforma = (proforma: ProformaAppExterna) => {
        router.visit(`/proformas/${proforma.id}/edit`);
    };

    // Rechazar proforma - Abre el modal de rechazo específico
    const handleRechazarProforma = (proforma: ProformaAppExterna) => {
        abrirModalRechazo(proforma);
    };

    return (
        <AppLayout breadcrumbs={[{ title: 'Pedidos', href: '/logistica/dashboard' }]}>
            <Head title="Pedidos" />

            <div className="flex min-h-full flex-1 flex-col bg-gradient-to-b from-slate-100/80 via-slate-50 to-sky-50/70 p-4 md:p-6 dark:from-[#0a0d12] dark:via-[#0a0d12] dark:to-[#0c1522]">
                {/* Sección de Proformas */}
                <ProformasSection
                    proformas={proformas}
                    paginationInfo={proformaFilters.paginationInfo}
                    searchProforma={proformaFilters.searchProforma}
                    setSearchProforma={proformaFilters.setSearchProforma}
                    filtroEstadoProforma={proformaFilters.filtroEstadoProforma}
                    setFiltroEstadoProforma={proformaFilters.setFiltroEstadoProforma}
                    soloVencidas={proformaFilters.soloVencidas}
                    setSoloVencidas={proformaFilters.setSoloVencidas}
                    filtroLocalidad={proformaFilters.filtroLocalidad}
                    setFiltroLocalidad={proformaFilters.setFiltroLocalidad}
                    localidades={localidades}
                    // ✅ Nuevos filtros
                    filtroTipoEntrega={proformaFilters.filtroTipoEntrega}
                    setFiltroTipoEntrega={proformaFilters.setFiltroTipoEntrega}
                    filtroPoliticaPago={proformaFilters.filtroPoliticaPago}
                    setFiltroPoliticaPago={proformaFilters.setFiltroPoliticaPago}
                    filtroEstadoLogistica={proformaFilters.filtroEstadoLogistica}
                    setFiltroEstadoLogistica={proformaFilters.setFiltroEstadoLogistica}
                    filtroCoordinacionCompletada={proformaFilters.filtroCoordinacionCompletada}
                    setFiltroCoordinacionCompletada={proformaFilters.setFiltroCoordinacionCompletada}
                    filtroUsuarioAprobador={proformaFilters.filtroUsuarioAprobador}
                    setFiltroUsuarioAprobador={proformaFilters.setFiltroUsuarioAprobador}
                    usuariosAprobadores={usuariosAprobadores}
                    estadosLogistica={estadosLogistica}
                    // ✅ Filtros de fechas y horas
                    filtroFechaVencimientoDesde={proformaFilters.filtroFechaVencimientoDesde}
                    setFiltroFechaVencimientoDesde={proformaFilters.setFiltroFechaVencimientoDesde}
                    filtroFechaVencimientoHasta={proformaFilters.filtroFechaVencimientoHasta}
                    setFiltroFechaVencimientoHasta={proformaFilters.setFiltroFechaVencimientoHasta}
                    filtroFechaCreacionDesde={proformaFilters.filtroFechaCreacionDesde}
                    setFiltroFechaCreacionDesde={proformaFilters.setFiltroFechaCreacionDesde}
                    filtroFechaCreacionHasta={proformaFilters.filtroFechaCreacionHasta}
                    setFiltroFechaCreacionHasta={proformaFilters.setFiltroFechaCreacionHasta}
                    filtroFechaEntregaSolicitadaDesde={proformaFilters.filtroFechaEntregaSolicitadaDesde}
                    setFiltroFechaEntregaSolicitadaDesde={proformaFilters.setFiltroFechaEntregaSolicitadaDesde}
                    filtroFechaEntregaSolicitadaHasta={proformaFilters.filtroFechaEntregaSolicitadaHasta}
                    setFiltroFechaEntregaSolicitadaHasta={proformaFilters.setFiltroFechaEntregaSolicitadaHasta}
                    filtroHoraEntregaSolicitadaDesde={proformaFilters.filtroHoraEntregaSolicitadaDesde}
                    setFiltroHoraEntregaSolicitadaDesde={proformaFilters.setFiltroHoraEntregaSolicitadaDesde}
                    filtroHoraEntregaSolicitadaHasta={proformaFilters.filtroHoraEntregaSolicitadaHasta}
                    setFiltroHoraEntregaSolicitadaHasta={proformaFilters.setFiltroHoraEntregaSolicitadaHasta}
                    todasLasFechas={proformaFilters.todasLasFechas}
                    setTodasLasFechas={proformaFilters.setTodasLasFechas}
                    orden={proformaFilters.orden}
                    setOrden={proformaFilters.setOrden}
                    recorridos={(proformasRecientes as { recorridos?: RecorridosGrupos }).recorridos}
                    cambiarPagina={proformaFilters.cambiarPagina}
                    onVerProforma={handleVerProforma}
                    onEditarProforma={handleEditarProforma}
                    onRechazarProforma={handleRechazarProforma}
                    estaVencida={estaVencida}
                    panorama={panorama}
                />

                {/* Modal de Rechazo */}
                <ProformaRechazoModal
                    isOpen={mostrarModalRechazo}
                    onClose={cerrarModalRechazo}
                    proforma={proformaSeleccionada}
                    motivoRechazoSeleccionado={motivoRechazoSeleccionado}
                    setMotivoRechazoSeleccionado={setMotivoRechazoSeleccionado}
                    motivoRechazo={motivoRechazo}
                    setMotivoRechazo={setMotivoRechazo}
                    onRechazar={() => rechazarProforma(MOTIVOS_RECHAZO_PROFORMA)}
                    isProcessing={procesandoId !== null}
                />
            </div>
        </AppLayout>
    );
}
