import { useEstadosEntregas } from '@/application/hooks';
import { useEntregas } from '@/application/hooks/use-entregas';
import { useQueryParam } from '@/application/hooks/use-query-param';
import type { Entrega } from '@/domain/entities/entregas';
import type { Pagination } from '@/domain/entities/shared';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { ModalOptimizacionRutas } from '@/presentation/components/logistica/modal-optimizacion-rutas';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/presentation/components/ui/dropdown-menu';
import { Link } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    Banknote,
    CalendarClock,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    Eye,
    FileText,
    MapPin,
    MoreHorizontal,
    Pencil,
    ShoppingCart,
    Truck,
    Weight,
    XCircle,
} from 'lucide-react';
import React, { useCallback, useMemo, useState, type ReactNode } from 'react';

import { CancelarEntregaModal } from './CancelarEntregaModal';
import { EntregasFilters, type FiltrosEntregas } from './EntregasFilters';
import { UbicacionesMultiplesModal } from './UbicacionesMultiplesModal';

interface Props {
    entregas: Pagination<Entrega>;
    vehiculos?: Array<{ id: number; placa: string; marca: string; modelo: string; capacidad_kg: number }>;
    choferes?: Array<{ id: number; nombre: string }>;
    entregadores?: Array<{ id: number; nombre: string }>;
    localidades?: Array<{ id: number; nombre: string; codigo: string }>;
    estadosLogisticos?: Array<{ id: number; codigo: string; nombre: string; color?: string; icono?: string }>;
    miCaja?: { apertura_id: number; nombre: string | null; desde: string } | null;
}

// ─── Tokens y helpers ───────────────────────────────────────────────────────
const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CARD = 'overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900';
const BTN_SEC =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[14px] font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

const ESTADOS_CANCELABLES = ['PROGRAMADO', 'PENDIENTE', 'EN_TRANSITO', 'PREPARACION_CARGA'];

const NUM = 'font-mono tracking-tight tabular-nums';
/** Columna de acciones fija a la derecha: siempre visible aunque la tabla se desplace */
const STICKY = 'sticky right-0 z-10 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.18)] dark:shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.6)]';

const fmtBs = (n: number) => Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtKg = (n: number) => Number(n || 0).toLocaleString('es-BO', { maximumFractionDigits: 1 });
const capitalizar = (s: string) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : s);

const TONOS = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    amber: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    sky: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30',
    violet: 'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/30',
    cyan: 'bg-cyan-50 text-cyan-700 ring-cyan-600/20 dark:bg-cyan-500/10 dark:text-cyan-300 dark:ring-cyan-400/30',
    indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-400/30',
    orange: 'bg-orange-50 text-orange-700 ring-orange-600/20 dark:bg-orange-500/10 dark:text-orange-300 dark:ring-orange-400/30',
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
    slate: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40',
    blue: 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/30',
};
const PUNTOS: Record<keyof typeof TONOS, string> = {
    blue: 'bg-blue-500',
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
    sky: 'bg-sky-500',
    violet: 'bg-violet-500',
    cyan: 'bg-cyan-500',
    indigo: 'bg-indigo-500',
    orange: 'bg-orange-500',
    rose: 'bg-rose-500',
    slate: 'bg-slate-400',
};

/** Franja izquierda de la fila según el estado */
const FRANJA: Record<keyof typeof TONOS, string> = {
    emerald: 'shadow-[inset_3px_0_0_0_#10b981]',
    amber: 'shadow-[inset_3px_0_0_0_#f59e0b]',
    sky: 'shadow-[inset_3px_0_0_0_#0ea5e9]',
    violet: 'shadow-[inset_3px_0_0_0_#8b5cf6]',
    cyan: 'shadow-[inset_3px_0_0_0_#06b6d4]',
    indigo: 'shadow-[inset_3px_0_0_0_#6366f1]',
    orange: 'shadow-[inset_3px_0_0_0_#f97316]',
    rose: 'shadow-[inset_3px_0_0_0_#f43f5e]',
    slate: '',
    blue: 'shadow-[inset_3px_0_0_0_#3b82f6]',
};

/** Color del tipo de pago: efectivo verde, QR/transferencia azul, crédito violeta */
const tonoPago = (codigo?: string): 'emerald' | 'blue' | 'violet' | 'indigo' | 'slate' => {
    const c = (codigo || '').toUpperCase();
    if (c.includes('CREDITO')) return 'violet';
    if (c.includes('EFECTIVO')) return 'emerald';
    if (c.includes('TRANSF') || c.includes('QR')) return 'blue';
    if (c.includes('CHEQUE') || c.includes('TARJETA')) return 'indigo';
    return 'slate';
};

/** Color según la etapa del despacho */
const tonoEstado = (codigo: string): keyof typeof TONOS => {
    const c = (codigo || '').toUpperCase();
    if (c.includes('ENTREGAD')) return 'emerald';
    if (c.includes('CANCEL') || c.includes('ANUL') || c.includes('RECHAZ') || c.includes('NOVEDAD') || c.includes('FALL')) return 'rose';
    if (c.includes('CONFIRM') || c.includes('VERIFIC')) return 'cyan';
    if (c.includes('TRANSITO') || c.includes('CAMINO') || c.includes('RUTA') || c.includes('LLEGO')) return 'violet';
    if (c.includes('ASIGN')) return 'indigo';
    if (c.includes('LISTO') || c.includes('PROGRAM')) return 'sky';
    if (c.includes('CARGA') || c.includes('PREPAR') || c.includes('PENDIENTE')) return 'amber';
    return 'slate';
};

const esEntregaAtrasada = (entrega: Entrega): boolean => {
    if (!entrega.fecha_programada) return false;

    const codigo = (entrega.estado_entrega?.codigo || entrega.estado || '').toUpperCase();
    if (
        codigo.includes('ENTREGAD') ||
        codigo.includes('CANCEL') ||
        codigo.includes('ANUL') ||
        codigo.includes('RECHAZ') ||
        codigo.includes('DEVUELT')
    ) {
        return false;
    }

    const fechaProgramada = new Date(entrega.fecha_programada);
    return !isNaN(fechaProgramada.getTime()) && fechaProgramada.getTime() < Date.now();
};

function Pill({ tono, children, title }: { tono: keyof typeof TONOS; children: ReactNode; title?: string }) {
    return (
        <span
            title={title}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-medium whitespace-nowrap ring-1 ring-inset ${TONOS[tono]}`}
        >
            {children}
        </span>
    );
}

const KPI_TONOS = {
    blue: {
        icono: 'bg-blue-50 text-blue-600 ring-blue-600/15 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25',
        valor: 'text-blue-700 dark:text-blue-300',
        fondo: 'to-blue-50/50',
    },
    violet: {
        icono: 'bg-violet-50 text-violet-600 ring-violet-600/15 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25',
        valor: 'text-violet-700 dark:text-violet-300',
        fondo: 'to-violet-50/50',
    },
    emerald: {
        icono: 'bg-emerald-50 text-emerald-600 ring-emerald-600/15 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25',
        valor: 'text-emerald-700 dark:text-emerald-300',
        fondo: 'to-emerald-50/50',
    },
    indigo: {
        icono: 'bg-indigo-50 text-indigo-600 ring-indigo-600/15 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-400/25',
        valor: 'text-indigo-700 dark:text-indigo-300',
        fondo: 'to-indigo-50/50',
    },
} as const;

function Kpi({
    etiqueta,
    valor,
    detalle,
    icono: Icono,
    tono,
}: {
    etiqueta: string;
    valor: ReactNode;
    detalle?: ReactNode;
    icono: LucideIcon;
    tono: keyof typeof KPI_TONOS;
}) {
    const t = KPI_TONOS[tono];
    return (
        <div className={`bg-gradient-to-b from-white px-3.5 py-2.5 dark:from-slate-900 dark:to-slate-900 ${t.fondo}`}>
            <div className="flex items-center gap-2">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${t.icono}`}>
                    <Icono className="h-3.5 w-3.5" />
                </span>
                <p className={EYEBROW}>{etiqueta}</p>
            </div>
            <p className={`mt-1 text-[20px] font-semibold ${NUM} ${t.valor}`}>{valor}</p>
            {detalle && <p className="text-[12px] text-slate-500 dark:text-slate-400">{detalle}</p>}
        </div>
    );
}

/** Dinero que el chofer registró en la confirmación de una venta y lo que falta cobrar */
function montosVenta(venta: NonNullable<Entrega['ventas']>[number]) {
    const total = typeof venta.total === 'string' ? parseFloat(venta.total) : Number(venta.total || 0);
    const c = venta.confirmacion_entrega;
    const esCredito = venta.tipo_pago?.codigo === 'CREDITO';
    const efectivo = Number(c?.montos?.efectivo ?? 0);
    const transferencia = Number(c?.montos?.transferencia ?? 0);
    const otros = Number(c?.montos?.otros ?? 0);
    const noCuenta = venta.es_vigente === false || esCredito || c?.tipo_confirmacion === 'RECHAZADO';
    const falta = noCuenta ? 0 : Math.max(0, total - efectivo - transferencia - otros);
    return { efectivo, transferencia, otros, falta, esCredito };
}

function MontoEntregado({ valor, color, borde = false, vacio = '—' }: { valor: number; color: string; borde?: boolean; vacio?: string }) {
    return (
        <td
            className={`px-3 py-2 text-right whitespace-nowrap ${NUM} ${valor ? color : 'text-slate-300 dark:text-slate-600'} ${
                borde ? 'border-l border-blue-100 dark:border-slate-700' : ''
            }`}
        >
            {valor ? `Bs ${fmtBs(valor)}` : vacio}
        </td>
    );
}

/**
 * Lista de entregas con filtros, filas expandibles (ventas) y acciones.
 */
export function EntregasTableView({
    entregas,
    vehiculos = [],
    choferes = [],
    entregadores = [],
    localidades = [],
    estadosLogisticos = [],
    miCaja = null,
}: Props) {
    const { handleVerEntrega, handlePaginaAnterior, handlePaginaSiguiente, handleIrAPagina } = useEntregas();
    const { estados: estadosAPI, isLoading: estadosLoading } = useEstadosEntregas();

    // Filtros persistidos en la URL
    const [estadoURL, setEstadoURL] = useQueryParam('estado', 'TODOS');
    const [busquedaEntregaURL, setBusquedaEntregaURL] = useQueryParam('search_entrega', '');
    const [busquedaVentasURL, setBusquedaVentasURL] = useQueryParam('search_ventas', '');
    const [choferURL, setChoferURL] = useQueryParam('chofer_id', '');
    const [vehiculoURL, setVehiculoURL] = useQueryParam('vehiculo_id', '');
    const [entregadorURL, setEntregadorURL] = useQueryParam('entregador_id', '');
    const [localidadURL, setLocalidadURL] = useQueryParam('localidad_id', '');
    const [estadoLogisticaURL, setEstadoLogisticaURL] = useQueryParam('estado_logistica_id', '');
    const [fechaDesdeURL, setFechaDesdeURL] = useQueryParam('fecha_desde', '');
    const [fechaHastaURL, setFechaHastaURL] = useQueryParam('fecha_hasta', '');
    const [tipoFechaURL, setTipoFechaURL] = useQueryParam('tipo_fecha', 'fecha_programada');
    const [turnoURL, setTurnoURL] = useQueryParam('turno', '');
    const [todasFechasURL, setTodasFechasURL] = useQueryParam('todas_fechas', '');
    const [misVentasURL, setMisVentasURL] = useQueryParam('mis_ventas', '');

    const [filtros, setFiltros] = useState<FiltrosEntregas>({
        estado: estadoURL,
        busqueda_entrega: busquedaEntregaURL,
        busqueda_ventas: busquedaVentasURL,
        chofer_id: choferURL,
        vehiculo_id: vehiculoURL,
        entregador_id: entregadorURL,
        localidad_id: localidadURL,
        estado_logistica_id: estadoLogisticaURL,
        fecha_desde: fechaDesdeURL,
        fecha_hasta: fechaHastaURL,
        tipo_fecha: tipoFechaURL as 'created_at' | 'fecha_programada',
        turno: turnoURL as 'manana' | 'tarde' | '',
        todas_fechas: todasFechasURL,
        mis_ventas: misVentasURL as 'caja' | 'usuario' | '',
    });

    const [entregasSeleccionadas] = useState<number[]>([]);
    const [mostrarOptimizacion, setMostrarOptimizacion] = useState(false);
    const [mostrarCancelarModal, setMostrarCancelarModal] = useState(false);
    const [entregaSeleccionadaParaCancelar, setEntregaSeleccionadaParaCancelar] = useState<{
        id: number;
        numero_entrega: string;
        estado: string;
    } | null>(null);
    const [entregaSeleccionadaParaOutput, setEntregaSeleccionadaParaOutput] = useState<number | null>(null);
    const [entregasExpandidas, setEntregasExpandidas] = useState<Set<number>>(new Set());
    const [entregaSeleccionadaParaUbicaciones, setEntregaSeleccionadaParaUbicaciones] = useState<Entrega | null>(null);

    // Cambiar un filtro (estado local + URL, sin recargar)
    const setters = useMemo<Record<keyof FiltrosEntregas, (v: string) => void>>(
        () => ({
            estado: setEstadoURL,
            busqueda_entrega: setBusquedaEntregaURL,
            busqueda_ventas: setBusquedaVentasURL,
            chofer_id: setChoferURL,
            vehiculo_id: setVehiculoURL,
            entregador_id: setEntregadorURL,
            localidad_id: setLocalidadURL,
            estado_logistica_id: setEstadoLogisticaURL,
            fecha_desde: setFechaDesdeURL,
            fecha_hasta: setFechaHastaURL,
            tipo_fecha: setTipoFechaURL,
            turno: setTurnoURL,
            todas_fechas: setTodasFechasURL,
            mis_ventas: setMisVentasURL,
        }),
        [
            setEstadoURL,
            setBusquedaEntregaURL,
            setBusquedaVentasURL,
            setChoferURL,
            setVehiculoURL,
            setEntregadorURL,
            setLocalidadURL,
            setEstadoLogisticaURL,
            setFechaDesdeURL,
            setFechaHastaURL,
            setTipoFechaURL,
            setTurnoURL,
            setTodasFechasURL,
            setMisVentasURL,
        ],
    );

    const handleFilterChange = useCallback(
        (key: keyof FiltrosEntregas, value: string) => {
            setFiltros((prev) => ({ ...prev, [key]: value }));
            setters[key]?.(value);
        },
        [setters],
    );

    // Aplicar filtros: recarga la página con los parámetros (valores directos tienen prioridad sobre el estado)
    const handleAplicarFiltros = useCallback(
        (filtrosDirectos?: Partial<FiltrosEntregas>) => {
            const f: FiltrosEntregas = { ...filtros, ...(filtrosDirectos ?? {}) };
            const params = new URLSearchParams();
            if (f.estado && f.estado !== 'TODOS') params.append('estado', f.estado);
            if (f.busqueda_entrega) params.append('search_entrega', f.busqueda_entrega);
            if (f.busqueda_ventas) params.append('search_ventas', f.busqueda_ventas);
            if (f.chofer_id) params.append('chofer_id', f.chofer_id);
            if (f.vehiculo_id) params.append('vehiculo_id', f.vehiculo_id);
            if (f.entregador_id) params.append('entregador_id', f.entregador_id);
            if (f.localidad_id) params.append('localidad_id', f.localidad_id);
            if (f.estado_logistica_id) params.append('estado_logistica_id', f.estado_logistica_id);
            if (f.fecha_desde) params.append('fecha_desde', f.fecha_desde);
            if (f.fecha_hasta) params.append('fecha_hasta', f.fecha_hasta);
            if (f.tipo_fecha && f.tipo_fecha !== 'fecha_programada') params.append('tipo_fecha', f.tipo_fecha);
            if (f.turno) params.append('turno', f.turno);
            if (f.todas_fechas === '1') params.append('todas_fechas', '1');
            if (f.mis_ventas) params.append('mis_ventas', f.mis_ventas);

            const qs = params.toString();
            window.location.href = `/logistica/entregas${qs ? `?${qs}` : ''}`;
        },
        [filtros],
    );

    // Limpiar todo: sin filtros y con todas las fechas
    const handleResetFiltros = useCallback(() => {
        window.location.href = '/logistica/entregas?todas_fechas=1';
    }, []);

    const handleAbrirCancelarModal = useCallback((entrega: Entrega) => {
        if (!ESTADOS_CANCELABLES.includes(entrega.estado)) return;
        setEntregaSeleccionadaParaCancelar({
            id: Number(entrega.id),
            numero_entrega: entrega.numero_entrega ?? '',
            estado: entrega.estado,
        });
        setMostrarCancelarModal(true);
    }, []);

    const toggleExpandirEntrega = (entregaId: number) => {
        setEntregasExpandidas((prev) => {
            const next = new Set(prev);
            if (next.has(entregaId)) next.delete(entregaId);
            else next.add(entregaId);
            return next;
        });
    };

    // El backend muestra solo las entregas creadas hoy cuando no recibe filtros que lo eviten
    const soloHoyPorDefecto =
        !filtros.fecha_desde &&
        !filtros.fecha_hasta &&
        !filtros.busqueda_entrega &&
        !filtros.busqueda_ventas &&
        !filtros.turno &&
        !filtros.estado_logistica_id &&
        filtros.mis_ventas !== 'caja' &&
        filtros.todas_fechas !== '1';

    const resumen = useMemo(() => {
        let ventas = 0;
        let monto = 0;
        let peso = 0;
        for (const e of entregas.data) {
            ventas += e.totales?.cantidad_ventas ?? 0;
            monto += Number(e.totales?.subtotal ?? 0);
            peso += Number(e.peso_kg ?? 0);
        }
        return { ventas, monto, peso };
    }, [entregas.data]);

    const fmtFecha = (v?: string | null) => {
        if (!v) return null;
        const d = new Date(v);
        return isNaN(d.getTime()) ? null : d;
    };

    // Páginas visibles en la paginación (actual ±2)
    const paginas = useMemo(() => {
        const ini = Math.max(1, entregas.current_page - 2);
        const fin = Math.min(entregas.last_page, entregas.current_page + 2);
        return Array.from({ length: fin - ini + 1 }, (_, i) => ini + i);
    }, [entregas.current_page, entregas.last_page]);

    return (
        <div className="space-y-3">
            {/* Resumen */}
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 shadow-sm lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
                <Kpi
                    etiqueta="Entregas"
                    valor={entregas.total.toLocaleString('es-BO')}
                    detalle={soloHoyPorDefecto ? 'Creadas hoy' : 'Con los filtros actuales'}
                    icono={Truck}
                    tono="blue"
                />
                <Kpi
                    etiqueta="Ventas en esta página"
                    valor={resumen.ventas}
                    detalle={`${entregas.data.length} entregas`}
                    icono={ShoppingCart}
                    tono="violet"
                />
                <Kpi
                    etiqueta="Monto en esta página"
                    valor={`Bs ${fmtBs(resumen.monto)}`}
                    detalle="Solo ventas vigentes"
                    icono={Banknote}
                    tono="emerald"
                />
                <Kpi etiqueta="Peso en esta página" valor={`${fmtKg(resumen.peso)} kg`} detalle="Carga total estimada" icono={Weight} tono="indigo" />
            </div>

            <div className={`${CARD} border-t-2 border-t-blue-500 dark:border-t-blue-500`}>
                {/* Filtros */}
                <div className="space-y-3 border-b border-slate-200 p-3 dark:border-slate-800">
                    <EntregasFilters
                        filtros={filtros}
                        onFilterChange={handleFilterChange}
                        onReset={handleResetFiltros}
                        onApply={handleAplicarFiltros}
                        estadosAPI={estadosAPI}
                        vehiculos={vehiculos}
                        choferes={choferes}
                        entregadores={entregadores}
                        localidades={localidades}
                        estadosLogisticos={estadosLogisticos}
                        isLoading={estadosLoading}
                        porDefectoCreadasHoy={soloHoyPorDefecto}
                        miCaja={miCaja}
                    />
                    {soloHoyPorDefecto && (
                        <div className="flex flex-wrap items-center gap-2 rounded-md bg-sky-50 px-2.5 py-1.5 text-[13px] text-sky-800 ring-1 ring-sky-600/15 ring-inset dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-400/20">
                            <CalendarClock className="h-3.5 w-3.5" />
                            Mostrando solo las entregas <strong>creadas hoy</strong> (vista por defecto).
                            <button
                                type="button"
                                onClick={() => {
                                    handleFilterChange('todas_fechas', '1');
                                    handleAplicarFiltros({ todas_fechas: '1' });
                                }}
                                className="font-semibold underline-offset-2 hover:underline"
                            >
                                Ver todas las fechas
                            </button>
                        </div>
                    )}
                </div>

                {/* Tabla */}
                <div className="overflow-x-auto">
                    <table className="w-full text-[14px]">
                        <thead className="border-b border-blue-100 bg-blue-50/80 text-left dark:border-slate-800 dark:bg-[#0e1620]">
                            <tr className="text-[13px] font-medium tracking-wider whitespace-nowrap text-slate-500 uppercase dark:text-slate-400">
                                <th className="w-8 px-2 py-2" />
                                <th className="px-2.5 py-2">Entrega</th>
                                <th className="px-2.5 py-2">Estado</th>
                                <th className="px-2.5 py-2">Vehículo y chofer</th>
                                <th className="hidden px-2.5 py-2 2xl:table-cell">Entregador</th>
                                <th className="px-2.5 py-2">Ventas</th>
                                <th className="px-2.5 py-2 text-right">Peso</th>
                                <th className="px-2.5 py-2 text-right">Monto</th>
                                <th className="px-2.5 py-2">Creada</th>
                                <th className={`w-px px-2 py-2 ${STICKY} bg-blue-50 dark:bg-[#0e1620]`}>
                                    <span className="sr-only">Acciones</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {entregas.data.length === 0 && (
                                <tr>
                                    <td colSpan={10} className="px-3 py-14 text-center">
                                        <Truck className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                                        <p className="mt-2 text-base font-medium text-slate-700 dark:text-slate-200">
                                            No hay entregas con estos filtros
                                        </p>
                                        <p className="mt-0.5 text-[14px] text-slate-500 dark:text-slate-400">
                                            Prueba con otra fecha o usa “Ver todas las fechas”.
                                        </p>
                                    </td>
                                </tr>
                            )}
                            {entregas.data.map((entrega, i) => {
                                const id = Number(entrega.id);
                                const ventas = entrega.ventas ?? [];
                                const expandida = entregasExpandidas.has(id);
                                const codigo = entrega.estado_entrega?.codigo || entrega.estado;
                                const atrasada = esEntregaAtrasada(entrega);
                                const tono = atrasada ? 'orange' : tonoEstado(codigo);
                                const franja = FRANJA[tono];
                                const creada = fmtFecha(entrega.created_at);
                                const idsVentas = ventas.map((v) => Number(v.id));
                                const excluidas = entrega.totales?.cantidad_excluidas ?? 0;

                                return (
                                    <React.Fragment key={entrega.id}>
                                        <tr
                                            className={`group transition-colors ${franja} hover:bg-blue-50/50 dark:hover:bg-slate-800/60 ${
                                                expandida
                                                    ? 'bg-blue-50/50 dark:bg-slate-800/40'
                                                    : i % 2 === 1
                                                      ? 'bg-slate-50/50 dark:bg-slate-900/60'
                                                      : ''
                                            }`}
                                        >
                                            <td className="px-2 py-2.5 align-top">
                                                {ventas.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleExpandirEntrega(id)}
                                                        className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-blue-100 hover:text-blue-700 dark:hover:bg-blue-500/15 dark:hover:text-blue-300"
                                                        aria-label={expandida ? 'Ocultar ventas' : 'Ver ventas'}
                                                        aria-expanded={expandida}
                                                    >
                                                        <ChevronRight className={`h-4 w-4 transition-transform ${expandida ? 'rotate-90' : ''}`} />
                                                    </button>
                                                )}
                                            </td>
                                            <td className="px-2.5 py-2.5 align-top">
                                                <Link
                                                    href={`/logistica/entregas/${entrega.id}`}
                                                    className="font-semibold text-blue-700 tabular-nums hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                                >
                                                    #{entrega.id}
                                                </Link>
                                                {(entrega.numero_entrega || entrega.numero_envio) && (
                                                    <p className="mt-0.5 font-mono text-[12px] whitespace-nowrap text-slate-400 dark:text-slate-500">
                                                        {entrega.numero_entrega || entrega.numero_envio}
                                                    </p>
                                                )}
                                            </td>
                                            <td className={`px-2.5 py-2.5 align-top ${atrasada ? 'border-l-2 border-orange-500' : ''}`}>
                                                <Pill tono={tono}>
                                                    <span className={`h-1.5 w-1.5 rounded-full ${PUNTOS[tono]}`} />
                                                    {entrega.estado_entrega?.nombre || capitalizar(entrega.estado)}
                                                </Pill>
                                                {atrasada && (
                                                    <p className="mt-1 flex items-center gap-1 text-[12px] font-medium text-orange-700 dark:text-orange-300">
                                                        <CalendarClock className="h-3 w-3" />
                                                        Fecha vencida
                                                    </p>
                                                )}
                                            </td>
                                            <td className="px-2.5 py-2.5 align-top whitespace-nowrap">
                                                {entrega.vehiculo ? (
                                                    <p className="font-medium text-slate-800 dark:text-slate-100">
                                                        <span className="font-mono">{entrega.vehiculo.placa}</span>
                                                        <span className="ml-1.5 text-[13px] font-normal text-slate-500 dark:text-slate-400">
                                                            {entrega.vehiculo.marca} {entrega.vehiculo.modelo}
                                                        </span>
                                                    </p>
                                                ) : (
                                                    <p className="text-slate-400">Sin vehículo</p>
                                                )}
                                                <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
                                                    {entrega.chofer ? entrega.chofer.name || entrega.chofer.nombre : 'Sin chofer'}
                                                </p>
                                                {entrega.entregador && (
                                                    <p className="mt-0.5 text-[13px] text-slate-400 2xl:hidden dark:text-slate-500">
                                                        Entregador: {entrega.entregador.name || entrega.entregador.nombre}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="hidden px-2.5 py-2.5 align-top whitespace-nowrap text-slate-600 2xl:table-cell dark:text-slate-300">
                                                {entrega.entregador ? (
                                                    entrega.entregador.name || entrega.entregador.nombre
                                                ) : (
                                                    <span className="text-slate-400">—</span>
                                                )}
                                            </td>
                                            <td className="px-2.5 py-2.5 align-top whitespace-nowrap">
                                                {ventas.length > 0 ? (
                                                    <>
                                                        <p className="font-medium text-violet-700 tabular-nums dark:text-violet-300">
                                                            {entrega.totales?.cantidad_ventas ?? ventas.length} venta
                                                            {(entrega.totales?.cantidad_ventas ?? ventas.length) !== 1 ? 's' : ''}
                                                        </p>
                                                        <p className="mt-0.5 font-mono text-[12px] text-slate-400 dark:text-slate-500">
                                                            #{Math.min(...idsVentas)}
                                                            {ventas.length > 1 ? ` – #${Math.max(...idsVentas)}` : ''}
                                                        </p>
                                                        {excluidas > 0 && (
                                                            <p className="mt-0.5 text-[12px] text-amber-600 dark:text-amber-400">
                                                                +{excluidas} sin sumar
                                                            </p>
                                                        )}
                                                    </>
                                                ) : (
                                                    <span className="text-slate-400">Sin ventas</span>
                                                )}
                                            </td>
                                            <td
                                                className={`px-2.5 py-2.5 text-right align-top whitespace-nowrap text-indigo-700 dark:text-indigo-300 ${NUM}`}
                                            >
                                                {entrega.peso_kg ? `${fmtKg(entrega.peso_kg)} kg` : <span className="text-slate-400">—</span>}
                                            </td>
                                            <td className="px-2.5 py-2.5 text-right align-top whitespace-nowrap">
                                                <span className={`font-semibold text-emerald-700 dark:text-emerald-300 ${NUM}`}>
                                                    Bs {fmtBs(entrega.totales?.subtotal ?? 0)}
                                                </span>
                                            </td>
                                            <td className="px-2.5 py-2.5 align-top whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400">
                                                {creada ? (
                                                    <>
                                                        <span className="text-slate-700 dark:text-slate-200">
                                                            {creada.toLocaleDateString('es-BO', { day: '2-digit', month: 'short' }).replace('.', '')}
                                                        </span>{' '}
                                                        <span>{creada.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}</span>
                                                        <p className="mt-0.5 max-w-[140px] truncate text-[13px]" title="Creada por">
                                                            {entrega.creado_por?.name ?? 'Sin registro'}
                                                        </p>
                                                    </>
                                                ) : (
                                                    '—'
                                                )}
                                            </td>
                                            <td
                                                className={`px-2 py-2 align-top ${STICKY} group-hover:bg-[#f3f7ff] dark:group-hover:bg-[#1a2232] ${
                                                    expandida
                                                        ? 'bg-[#f3f7ff] dark:bg-[#172030]'
                                                        : i % 2 === 1
                                                          ? 'bg-[#fbfcfd] dark:bg-[#0f1729]'
                                                          : 'bg-white dark:bg-slate-900'
                                                }`}
                                            >
                                                <div className="flex items-center justify-end gap-0.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleVerEntrega(entrega.id)}
                                                        title="Ver entrega"
                                                        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[14px] font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-200 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                                                    >
                                                        <Eye className="h-3.5 w-3.5" />
                                                        <span className="hidden xl:inline">Ver</span>
                                                    </button>
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <button
                                                                type="button"
                                                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                                                                aria-label="Más acciones"
                                                            >
                                                                <MoreHorizontal className="h-4 w-4" />
                                                            </button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end" className="w-48">
                                                            {ventas.length > 0 && (
                                                                <DropdownMenuItem
                                                                    onClick={() => setEntregaSeleccionadaParaUbicaciones(entrega)}
                                                                    className="cursor-pointer text-[14px]"
                                                                >
                                                                    <MapPin className="mr-2 h-3.5 w-3.5" />
                                                                    Ver ubicaciones ({ventas.length})
                                                                </DropdownMenuItem>
                                                            )}
                                                            <DropdownMenuItem asChild className="cursor-pointer text-[14px]">
                                                                <Link href={`/logistica/entregas/${entrega.id}/edit`}>
                                                                    <Pencil className="mr-2 h-3.5 w-3.5" />
                                                                    Editar
                                                                </Link>
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem
                                                                onClick={() => setEntregaSeleccionadaParaOutput(id)}
                                                                className="cursor-pointer text-[14px]"
                                                            >
                                                                <FileText className="mr-2 h-3.5 w-3.5" />
                                                                Imprimir
                                                            </DropdownMenuItem>
                                                            {ESTADOS_CANCELABLES.includes(entrega.estado) && (
                                                                <>
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem
                                                                        onClick={() => handleAbrirCancelarModal(entrega)}
                                                                        className="cursor-pointer text-[14px] text-rose-600 focus:text-rose-700 dark:text-rose-400"
                                                                    >
                                                                        <XCircle className="mr-2 h-3.5 w-3.5" />
                                                                        Cancelar entrega
                                                                    </DropdownMenuItem>
                                                                </>
                                                            )}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </div>
                                            </td>
                                        </tr>

                                        {/* Ventas de la entrega */}
                                        {expandida && ventas.length > 0 && (
                                            <tr className="bg-blue-50/40 dark:bg-slate-800/40">
                                                <td />
                                                <td colSpan={9} className="px-2.5 pt-0 pb-3">
                                                    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                                                        <table className="w-full text-[14px]">
                                                            <thead className="border-b border-blue-100 bg-blue-50/60 text-left dark:border-slate-700 dark:bg-[#0e1620]">
                                                                <tr className="text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                                                    <th className="px-3 py-1.5">Venta</th>
                                                                    <th className="px-3 py-1.5">Cliente</th>
                                                                    <th className="px-3 py-1.5">Pago</th>
                                                                    <th className="px-3 py-1.5">Confirmación</th>
                                                                    <th className="px-3 py-1.5">Estado logístico</th>
                                                                    <th className="px-3 py-1.5 text-right">Peso</th>
                                                                    <th className="px-3 py-1.5 text-right">Monto</th>
                                                                    <th className="border-l border-blue-100 px-3 py-1.5 text-right text-emerald-700 dark:border-slate-700 dark:text-emerald-400">
                                                                        Efectivo
                                                                    </th>
                                                                    <th className="px-3 py-1.5 text-right text-blue-700 dark:text-blue-400">Transf. / QR</th>
                                                                    <th className="px-3 py-1.5 text-right text-amber-700 dark:text-amber-400">Falta</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                                {ventas.map((venta) => {
                                                                    const monto =
                                                                        typeof venta.total === 'string' ? parseFloat(venta.total) : venta.total || 0;
                                                                    const excluida = venta.es_vigente === false;
                                                                    const conf = venta.confirmacion_entrega?.tipo_confirmacion;
                                                                    const entregado = montosVenta(venta);
                                                                    return (
                                                                        <tr key={venta.id} className={excluida ? 'opacity-60' : ''}>
                                                                            <td className="px-3 py-2 whitespace-nowrap">
                                                                                <Link
                                                                                    href={`/ventas/${venta.id}`}
                                                                                    className="font-medium text-blue-600 tabular-nums hover:underline dark:text-blue-400"
                                                                                >
                                                                                    #{venta.id}
                                                                                </Link>
                                                                                {venta.numero && (
                                                                                    <span className="ml-1.5 font-mono text-[12px] text-slate-400">
                                                                                        {venta.numero}
                                                                                    </span>
                                                                                )}
                                                                            </td>
                                                                            <td className="max-w-[220px] truncate px-3 py-2 text-slate-700 dark:text-slate-200">
                                                                                {venta.cliente?.nombre || '—'}
                                                                            </td>
                                                                            <td className="px-3 py-2">
                                                                                {venta.tipo_pago ? (
                                                                                    <Pill tono={tonoPago(venta.tipo_pago.codigo)}>
                                                                                        {venta.tipo_pago.nombre}
                                                                                    </Pill>
                                                                                ) : (
                                                                                    <span className="text-slate-400">—</span>
                                                                                )}
                                                                            </td>
                                                                            <td className="px-3 py-2">
                                                                                {conf ? (
                                                                                    <Pill tono={conf === 'COMPLETA' ? 'emerald' : 'rose'}>
                                                                                        {capitalizar(conf)}
                                                                                    </Pill>
                                                                                ) : (
                                                                                    <span className="text-slate-400">Sin confirmar</span>
                                                                                )}
                                                                            </td>
                                                                            <td className="px-3 py-2">
                                                                                {venta.estado_logistica ? (
                                                                                    <Pill tono={tonoEstado(venta.estado_logistica.codigo)}>
                                                                                        {venta.estado_logistica.nombre}
                                                                                    </Pill>
                                                                                ) : (
                                                                                    <span className="text-slate-400">—</span>
                                                                                )}
                                                                            </td>
                                                                            <td
                                                                                className={`px-3 py-2 text-right whitespace-nowrap text-indigo-700 dark:text-indigo-300 ${NUM}`}
                                                                            >
                                                                                {venta.peso_total_estimado
                                                                                    ? `${fmtKg(Number(venta.peso_total_estimado))} kg`
                                                                                    : '—'}
                                                                            </td>
                                                                            <td
                                                                                className={`px-3 py-2 text-right font-semibold whitespace-nowrap ${NUM} ${
                                                                                    excluida
                                                                                        ? 'text-slate-400 line-through'
                                                                                        : 'text-emerald-700 dark:text-emerald-300'
                                                                                }`}
                                                                                title={excluida ? 'Venta no vigente: no suma al total' : undefined}
                                                                            >
                                                                                Bs {fmtBs(monto)}
                                                                            </td>
                                                                            <MontoEntregado
                                                                                valor={entregado.efectivo}
                                                                                color="text-emerald-700 dark:text-emerald-300"
                                                                                borde
                                                                            />
                                                                            <MontoEntregado valor={entregado.transferencia} color="text-blue-700 dark:text-blue-300" />
                                                                            <MontoEntregado
                                                                                valor={entregado.falta}
                                                                                color="text-amber-700 dark:text-amber-300"
                                                                                vacio={entregado.esCredito ? 'Crédito' : '—'}
                                                                            />
                                                                        </tr>
                                                                    );
                                                                })}
                                                            </tbody>
                                                            {(() => {
                                                                const tot = ventas.reduce(
                                                                    (acc, v) => {
                                                                        const m = montosVenta(v);
                                                                        acc.efectivo += m.efectivo;
                                                                        acc.transferencia += m.transferencia + m.otros;
                                                                        acc.falta += m.falta;
                                                                        return acc;
                                                                    },
                                                                    { efectivo: 0, transferencia: 0, falta: 0 },
                                                                );
                                                                return (
                                                                    <tfoot className="border-t border-blue-100 bg-blue-50/40 text-[13px] font-semibold dark:border-slate-700 dark:bg-[#0e1620]">
                                                                        <tr>
                                                                            <td colSpan={7} className="px-3 py-1.5 text-right text-slate-600 dark:text-slate-300">
                                                                                Entregado por el chofer{' '}
                                                                                <span className={`${NUM} text-slate-900 dark:text-slate-100`}>
                                                                                    Bs {fmtBs(tot.efectivo + tot.transferencia)}
                                                                                </span>
                                                                            </td>
                                                                            <MontoEntregado valor={tot.efectivo} color="text-emerald-700 dark:text-emerald-300" borde />
                                                                            <MontoEntregado valor={tot.transferencia} color="text-blue-700 dark:text-blue-300" />
                                                                            <MontoEntregado valor={tot.falta} color="text-amber-700 dark:text-amber-300" />
                                                                        </tr>
                                                                    </tfoot>
                                                                );
                                                            })()}
                                                        </table>
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* Paginación */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-[14px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <span className="tabular-nums">
                        {entregas.total > 0 ? (
                            <>
                                Mostrando <span className="font-medium text-slate-700 dark:text-slate-200">{entregas.from}</span>–
                                <span className="font-medium text-slate-700 dark:text-slate-200">{entregas.to}</span> de{' '}
                                <span className="font-medium text-slate-700 dark:text-slate-200">{entregas.total.toLocaleString('es-BO')}</span>{' '}
                                entregas
                            </>
                        ) : (
                            'Sin resultados'
                        )}
                    </span>
                    {entregas.last_page > 1 && (
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                className={`${BTN_SEC} w-8 justify-center px-0`}
                                onClick={() => handleIrAPagina(1)}
                                disabled={entregas.current_page <= 1}
                                aria-label="Primera página"
                            >
                                <ChevronsLeft className="h-3.5 w-3.5" />
                            </button>
                            <button
                                type="button"
                                className={`${BTN_SEC} w-8 justify-center px-0`}
                                onClick={() => handlePaginaAnterior(entregas.current_page)}
                                disabled={entregas.current_page <= 1}
                                aria-label="Página anterior"
                            >
                                <ChevronLeft className="h-3.5 w-3.5" />
                            </button>
                            {paginas.map((p) => (
                                <button
                                    key={p}
                                    type="button"
                                    onClick={() => handleIrAPagina(p)}
                                    aria-current={p === entregas.current_page ? 'page' : undefined}
                                    className={`inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-[14px] font-medium tabular-nums ${
                                        p === entregas.current_page
                                            ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25 dark:from-blue-500 dark:to-indigo-500'
                                            : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                                    }`}
                                >
                                    {p}
                                </button>
                            ))}
                            <button
                                type="button"
                                className={`${BTN_SEC} w-8 justify-center px-0`}
                                onClick={() => handlePaginaSiguiente(entregas.current_page)}
                                disabled={entregas.current_page >= entregas.last_page}
                                aria-label="Página siguiente"
                            >
                                <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                            <button
                                type="button"
                                className={`${BTN_SEC} w-8 justify-center px-0`}
                                onClick={() => handleIrAPagina(entregas.last_page)}
                                disabled={entregas.current_page >= entregas.last_page}
                                aria-label="Última página"
                            >
                                <ChevronsRight className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Modales */}
            <CancelarEntregaModal
                isOpen={mostrarCancelarModal}
                onClose={() => {
                    setMostrarCancelarModal(false);
                    setEntregaSeleccionadaParaCancelar(null);
                }}
                entrega={entregaSeleccionadaParaCancelar}
            />

            {entregaSeleccionadaParaOutput && (
                <OutputSelectionModal
                    isOpen
                    onClose={() => setEntregaSeleccionadaParaOutput(null)}
                    documentoId={entregaSeleccionadaParaOutput}
                    tipoDocumento="entrega"
                />
            )}

            <ModalOptimizacionRutas
                open={mostrarOptimizacion}
                onClose={() => setMostrarOptimizacion(false)}
                entregasIds={entregasSeleccionadas}
                vehiculos={vehiculos}
                choferes={choferes}
            />

            {entregaSeleccionadaParaUbicaciones && (
                <UbicacionesMultiplesModal
                    isOpen
                    onClose={() => setEntregaSeleccionadaParaUbicaciones(null)}
                    ubicaciones={
                        entregaSeleccionadaParaUbicaciones.ventas?.filter((venta) => venta.es_vigente !== false).map((venta) => ({
                            id: Number(venta.direccion_cliente?.id || venta.id),
                            venta_id: Number(venta.id),
                            venta_numero: venta.numero,
                            cliente_nombre: venta.cliente?.nombre || 'Cliente desconocido',
                            cliente_telefono: venta.cliente?.telefono,
                            cliente_foto: venta.cliente?.foto_perfil ? `/storage/${venta.cliente.foto_perfil}` : undefined,
                            direccion: venta.direccion_cliente?.direccion || 'Sin dirección',
                            observaciones: venta.direccion_cliente?.observaciones ?? undefined,
                            latitud: venta.direccion_cliente?.latitud,
                            longitud: venta.direccion_cliente?.longitud,
                            estado: entregaSeleccionadaParaUbicaciones.estado_entrega?.nombre,
                            tipo_entrega: venta.confirmacion_entrega?.tipo_entrega || 'COMPLETA',
                            visitada: venta.visitada,
                            confirmacion_entrega: venta.confirmacion_entrega
                                ? {
                                      tipo_confirmacion: venta.confirmacion_entrega.tipo_confirmacion,
                                      total_dinero_recibido: venta.confirmacion_entrega.total_dinero_recibido,
                                      monto_pendiente: venta.confirmacion_entrega.monto_pendiente,
                                      confirmado_en: venta.confirmacion_entrega.confirmado_en,
                                  }
                                : undefined,
                        })) || []
                    }
                    titulo={`Ubicaciones de la entrega ${entregaSeleccionadaParaUbicaciones.numero_entrega || `#${entregaSeleccionadaParaUbicaciones.id}`}`}
                />
            )}
        </div>
    );
}
