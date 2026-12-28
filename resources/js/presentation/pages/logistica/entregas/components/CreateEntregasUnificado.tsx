import { useEntregaBatch } from '@/application/hooks/use-entrega-batch';
import { useVehiculoRecomendado } from '@/application/hooks/use-vehiculo-recomendado';
import type { ChoferEntrega, VehiculoCompleto, VentaConDetalles } from '@/domain/entities/entregas';
import type { Id } from '@/domain/entities/shared';
import { VehicleRecommendationCard } from '@/presentation/components/entrega/VehicleRecommendationCard';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/presentation/components/ui/alert-dialog';
import { Link } from '@inertiajs/react';
import { AlertCircle, AlertTriangle, ArrowLeft, CalendarClock, CheckCircle2, Loader2, Package, Route, ShoppingCart, Trash2, Truck, Wallet, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { localidadDe } from '../utils-localidad';
import BatchVentaSelector from './BatchVentaSelector';
import ConsolidacionAutomaticaModal from './ConsolidacionAutomaticaModal';
import { UbicacionesMultiplesModal } from './UbicacionesMultiplesModal';
import VentaIdLink from './VentaIdLink';

interface Entrega {
    id: number;
    numero_entrega: string;
    estado: string;
    fecha_programada: string;
    vehiculo_id?: number;
    chofer_id?: number;
    entregador_id?: number;
    peso_kg?: number;
    volumen_m3?: number;
}

interface CreateEntregasUnificadoProps {
    modo?: 'crear' | 'editar';
    entrega?: Entrega;
    ventas: VentaConDetalles[];
    ventasAsignadas?: VentaConDetalles[];
    vehiculos: VehiculoCompleto[];
    choferes: ChoferEntrega[];
    ventaPreseleccionada?: number;
    /** Ventas sin entrega cuya fecha comprometida ya pasó */
    paginacion?: {
        current_page: number;
        per_page: number;
        total: number;
        last_page: number;
        has_more: boolean;
    };
    onCancel?: () => void;
}

/* ── Tokens ─────────────────────────────────────────────────────── */
const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const BTN_SEC =
    'inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/30 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const BTN_PRI =
    'inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 px-4 text-sm font-semibold text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-700 hover:to-indigo-700 disabled:cursor-not-allowed disabled:opacity-40 dark:from-blue-500 dark:to-indigo-500 dark:hover:from-blue-400 dark:hover:to-indigo-400';

const pesoDe = (v: VentaConDetalles) => parseFloat(v.peso_total_estimado as any) || parseFloat(v.peso_estimado as any) || 0;
const montoDe = (v: VentaConDetalles) => parseFloat(v.subtotal as any) || 0;
const bs = (n: number) => `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Fecha/hora local en formato de <input type="datetime-local"> (YYYY-MM-DDTHH:MM). */
const aDatetimeLocal = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(
        2,
        '0',
    )}:${String(d.getMinutes()).padStart(2, '0')}`;

const convertToDatetimeLocalFormat = (dateString?: string) => {
    if (!dateString) return aDatetimeLocal(new Date());
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(dateString)) return dateString.slice(0, 16);
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(dateString)) return dateString.slice(0, 16).replace(' ', 'T');
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) return `${dateString}T08:00`;
    return aDatetimeLocal(new Date());
};

export default function CreateEntregasUnificado({
    modo = 'crear',
    entrega,
    ventas,
    ventasAsignadas = [],
    vehiculos,
    choferes,
    ventaPreseleccionada,
    onCancel,
}: CreateEntregasUnificadoProps) {
    const isEditMode = modo === 'editar';

    const [selectedVentaIds, setSelectedVentaIds] = useState<Id[]>(ventaPreseleccionada ? [ventaPreseleccionada] : []);
    const [isConsolidacionModalOpen, setIsConsolidacionModalOpen] = useState(false);
    const [verRecorrido, setVerRecorrido] = useState(false);
    const [showOutputSelection, setShowOutputSelection] = useState(false);
    const [entregaParaImprimir, setEntregaParaImprimir] = useState<any>(null);
    const [searchResults, setSearchResults] = useState<VentaConDetalles[]>([]);

    const {
        formData,
        isSubmitting,
        submitError,
        successMessage,
        updateFormData,
        handleSubmit: handleSubmitBatch,
    } = useEntregaBatch(modo, entrega?.id);

    // Acumula: si una búsqueda nueva reemplazara a la anterior, las ventas ya marcadas perderían peso y monto
    const agregarResultados = useCallback(
        (nuevas: VentaConDetalles[]) =>
            setSearchResults((prev) => {
                const mapa = new Map(prev.map((v) => [v.id, v]));
                nuevas.forEach((v) => mapa.set(v.id, v));
                return [...mapa.values()];
            }),
        [],
    );

    const handleSelectVehiculo = useCallback((vehiculoId: Id) => updateFormData({ vehiculo_id: vehiculoId }), [updateFormData]);
    const handleSelectChofer = useCallback((choferId: Id) => updateFormData({ chofer_id: choferId }), [updateFormData]);
    const handleSelectEntregador = useCallback((entregadorId: Id) => updateFormData({ entregador_id: entregadorId }), [updateFormData]);

    /** Todas las ventas conocidas (iniciales, búsquedas y asignadas), sin duplicados. */
    const ventasConocidas = useMemo(() => {
        const mapa = new Map<Id, VentaConDetalles>();
        [...ventasAsignadas, ...ventas, ...searchResults].forEach((v) => mapa.set(v.id, v));
        return mapa;
    }, [ventas, searchResults, ventasAsignadas]);

    const allVentasForHook = useMemo(() => Array.from(ventasConocidas.values()), [ventasConocidas]);

    // En edición no se pide recomendación: el backend ya trae vehículo y peso.
    // `isEditMode` no cambia durante la vida del componente, así que el orden de hooks es estable.
    const hookResult = isEditMode
        ? { recomendado: null, disponibles: [], pesoTotal: 0, isLoading: false, error: null, alerta: null }
        : // eslint-disable-next-line react-hooks/rules-of-hooks
          useVehiculoRecomendado(selectedVentaIds, allVentasForHook, true, handleSelectVehiculo);

    const { recomendado, disponibles, isLoading: loadingRecomendacion, error: errorRecomendacion, alerta: alertaRecomendacion } = hookResult;

    // Auto-seleccionar vehículo y chofer recomendados
    useEffect(() => {
        if (recomendado && !formData.vehiculo_id) handleSelectVehiculo(recomendado.id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [recomendado?.id, formData.vehiculo_id]);

    useEffect(() => {
        if (recomendado?.choferAsignado && !formData.chofer_id) handleSelectChofer(recomendado.choferAsignado.id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [recomendado?.choferAsignado?.id, formData.chofer_id]);

    // Mantener formData.venta_ids sincronizado con la selección
    useEffect(() => {
        updateFormData({ venta_ids: selectedVentaIds });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedVentaIds]);

    // Edición: precargar datos de la entrega
    useEffect(() => {
        if (!isEditMode || !entrega) return;
        updateFormData({
            vehiculo_id: entrega.vehiculo_id,
            chofer_id: entrega.chofer_id,
            entregador_id: entrega.entregador_id,
            fecha_programada: convertToDatetimeLocalFormat(entrega.fecha_programada),
        });
        if (ventasAsignadas.length > 0) setSelectedVentaIds(ventasAsignadas.map((v) => v.id));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isEditMode, entrega?.id, ventasAsignadas]);

    const ventasSeleccionadas = useMemo(
        () => selectedVentaIds.map((id) => ventasConocidas.get(id)).filter((v): v is VentaConDetalles => !!v),
        [selectedVentaIds, ventasConocidas],
    );
    const selectedCount = selectedVentaIds.length;

    // Una sola venta: proponer su fecha comprometida y dirección
    useEffect(() => {
        if (selectedCount !== 1 || isEditMode) return;
        const v = ventasSeleccionadas[0];
        if (!v) return;
        if (v.fecha_entrega_comprometida) {
            const hora = (v.hora_entrega_comprometida as string | undefined)?.slice(0, 5) || '08:00';
            updateFormData({ fecha_programada: `${String(v.fecha_entrega_comprometida).slice(0, 10)}T${hora}` });
        }
        if (!formData.direccion_entrega && v.direccionCliente?.direccion) {
            updateFormData({ direccion_entrega: v.direccionCliente.direccion });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedCount, ventasSeleccionadas[0]?.id, isEditMode]);

    const totals = useMemo(
        () => ({
            count: ventasSeleccionadas.length,
            pesoTotal: ventasSeleccionadas.reduce((s, v) => s + pesoDe(v), 0),
            montoTotal: ventasSeleccionadas.reduce((s, v) => s + montoDe(v), 0),
        }),
        [ventasSeleccionadas],
    );

    const selectedVehiculo = vehiculos.find((v) => v.id === formData.vehiculo_id);
    const capacidadInsuficiente = !!selectedVehiculo && totals.pesoTotal > Number(selectedVehiculo.capacidad_kg ?? 0);
    // Uso de la capacidad del vehículo: verde < 80 %, ámbar 80–100 %, rojo si se pasa
    const capacidadKg = Number(selectedVehiculo?.capacidad_kg ?? 0);
    const usoCapacidad = capacidadKg > 0 ? (totals.pesoTotal / capacidadKg) * 100 : null;
    const tonoCapacidad =
        usoCapacidad === null
            ? null
            : usoCapacidad > 100
              ? { barra: 'bg-rose-500', texto: 'text-rose-600 dark:text-rose-400' }
              : usoCapacidad >= 80
                ? { barra: 'bg-amber-500', texto: 'text-amber-600 dark:text-amber-400' }
                : { barra: 'bg-emerald-500', texto: 'text-emerald-600 dark:text-emerald-400' };

    /* ── Eliminar venta ya asignada (solo edición) ── */
    const [ventasEliminando, setVentasEliminando] = useState<Set<Id>>(new Set());
    const [errorEliminar, setErrorEliminar] = useState<string | null>(null);
    const [eliminarConfirmModal, setEliminarConfirmModal] = useState<{ isOpen: boolean; ventaId: Id | null; ventaNumero: string | null }>({
        isOpen: false,
        ventaId: null,
        ventaNumero: null,
    });

    const handleEliminarVenta = (ventaId: Id) => {
        if (!isEditMode || !entrega) return;
        const venta = ventasConocidas.get(ventaId);
        setErrorEliminar(null);
        setEliminarConfirmModal({ isOpen: true, ventaId, ventaNumero: venta?.numero_venta || `#${ventaId}` });
    };

    const handleConfirmarEliminar = async (ventaId: Id) => {
        if (!isEditMode || !entrega) return;
        setVentasEliminando((prev) => new Set([...prev, ventaId]));
        setErrorEliminar(null);
        try {
            const response = await fetch(`/logistica/entregas/${entrega.id}/ventas/${ventaId}`, {
                method: 'DELETE',
                headers: {
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                setErrorEliminar(data.message || 'No se pudo quitar la venta');
                return;
            }
            setSelectedVentaIds((prev) => prev.filter((id) => id !== ventaId));
            setEliminarConfirmModal({ isOpen: false, ventaId: null, ventaNumero: null });
            setTimeout(() => window.location.reload(), 500);
        } catch (error) {
            setErrorEliminar(error instanceof Error ? error.message : 'Error desconocido');
        } finally {
            setVentasEliminando((prev) => {
                const next = new Set(prev);
                next.delete(ventaId);
                return next;
            });
        }
    };

    /* ── Selección ── */
    const idsAsignadas = useMemo(() => new Set(ventasAsignadas.map((v) => v.id)), [ventasAsignadas]);

    const handleToggleVenta = (ventaId: Id) => {
        // En edición, las ya asignadas se quitan con el botón de eliminar (requiere confirmación)
        if (isEditMode && idsAsignadas.has(ventaId)) return;
        setSelectedVentaIds((prev) => (prev.includes(ventaId) ? prev.filter((id) => id !== ventaId) : [...prev, ventaId]));
    };

    const handleSelectAll = (ids: Id[]) => setSelectedVentaIds((prev) => Array.from(new Set([...prev, ...ids])));

    const handleClearSelection = () => setSelectedVentaIds(isEditMode ? ventasAsignadas.map((v) => v.id) : []);

    const enviar = () =>
        handleSubmitBatch((creada) => {
            setEntregaParaImprimir(creada);
            setShowOutputSelection(true);
        });

    const faltaVehiculo = !formData.vehiculo_id;
    const faltaChofer = !formData.chofer_id;
    const puedeEnviar = selectedCount > 0 && !faltaVehiculo && !faltaChofer && !capacidadInsuficiente && !isSubmitting;
    const motivoBloqueo =
        selectedCount === 0
            ? 'Marca al menos una venta.'
            : faltaVehiculo
              ? 'Falta elegir el vehículo.'
              : faltaChofer
                ? 'Falta elegir el chofer.'
                : capacidadInsuficiente
                  ? 'La carga supera la capacidad del vehículo.'
                  : null;

    const mostrarVehiculo = isEditMode
        ? selectedCount > 0
        : Boolean(recomendado || alertaRecomendacion || errorRecomendacion || loadingRecomendacion || formData.vehiculo_id);

    const nuevas = ventasSeleccionadas.filter((v) => !idsAsignadas.has(v.id));

    return (
        <div className="flex flex-1 flex-col gap-3 [&>*]:shrink-0 bg-gradient-to-b from-slate-50 via-white to-sky-50/70 p-4 md:p-6 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
            {/* Encabezado compacto: una sola línea (volver · título · estado) */}
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                <Link
                    href={isEditMode && entrega ? `/logistica/entregas/${entrega.id}` : '/logistica/entregas'}
                    title={isEditMode && entrega ? `Volver a la entrega #${entrega.id}` : 'Volver a entregas'}
                    className="inline-flex items-center gap-1 text-slate-500 transition hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300"
                >
                    <ArrowLeft className="h-3.5 w-3.5" /> Entregas
                </Link>
                <span className="text-slate-300 dark:text-slate-600">/</span>
                <Truck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h1 className="font-semibold text-slate-900 dark:text-slate-100">{isEditMode ? `Editar entrega #${entrega?.id}` : 'Nueva entrega'}</h1>
                {isEditMode && entrega?.numero_entrega && (
                    <span className="font-mono text-[12px] text-slate-500 dark:text-slate-400">{entrega.numero_entrega}</span>
                )}
                <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-px text-[11px] font-medium text-blue-700 ring-1 ring-blue-600/20 ring-inset dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/30">
                    {isEditMode ? 'Edición' : 'Borrador'}
                </span>
            </div>

            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
                {/* ── Columna izquierda ── */}
                <div className="min-w-0 space-y-4">
                    <BatchVentaSelector
                        ventas={ventas}
                        soloHoy
                        selectedIds={selectedVentaIds}
                        ventasAsignadas={ventasAsignadas.map((v) => v.id)}
                        onToggleVenta={handleToggleVenta}
                        onSelectAll={handleSelectAll}
                        onClearSelection={handleClearSelection}
                        onSearchResultsChange={agregarResultados}
                    />

                    {ventasSeleccionadas.length > 0 && (
                        <div className={`${CARD} overflow-hidden`}>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-blue-100 bg-blue-50/40 px-4 py-3 dark:border-slate-800 dark:bg-white/[0.02]">
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                    Ventas en la entrega
                                    <span className="ml-1.5 rounded-full bg-blue-100 px-1.5 text-[12px] font-medium text-blue-700 tabular-nums dark:bg-blue-500/15 dark:text-blue-300">
                                        {ventasSeleccionadas.length}
                                    </span>
                                </p>
                                {isEditMode && (
                                    <span className="text-[13px] text-slate-500 dark:text-slate-400">
                                        {ventasAsignadas.length} existentes · {nuevas.length} nuevas
                                    </span>
                                )}
                                <button type="button" className={`${BTN_SEC} ml-auto h-8`} onClick={() => setVerRecorrido(true)}>
                                    <Route className="h-4 w-4 text-blue-600 dark:text-blue-400" /> Ver recorrido
                                </button>
                            </div>
                            {errorEliminar && (
                                <p className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-[13px] text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                                    {errorEliminar}
                                </p>
                            )}
                            <div className="max-h-80 overflow-auto">
                                <table className="w-full text-sm">
                                    <thead className="sticky top-0 border-b border-blue-100 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                                        <tr className="text-[12px] tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                            <th className="px-4 py-2 text-left font-medium">Venta</th>
                                            <th className="px-3 py-2 text-left font-medium">Cliente</th>
                                            <th className="px-3 py-2 text-right font-medium">Peso</th>
                                            <th className="px-3 py-2 text-right font-medium">Monto</th>
                                            <th className="w-10 px-2 py-2" />
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {ventasSeleccionadas.map((v) => {
                                            const existente = isEditMode && idsAsignadas.has(v.id);
                                            const eliminando = ventasEliminando.has(v.id);
                                            return (
                                                <tr key={v.id} className="transition-colors hover:bg-blue-50/40 dark:hover:bg-slate-800/40">
                                                    <td className="px-4 py-2 whitespace-nowrap">
                                                        <VentaIdLink id={v.id} />
                                                        {isEditMode && !existente && (
                                                            <span className="ml-1.5 inline-flex items-center rounded-full bg-sky-50 px-1.5 text-[11px] font-medium text-sky-700 ring-1 ring-sky-600/20 ring-inset dark:bg-sky-500/10 dark:text-sky-300">
                                                                nueva
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="max-w-[260px] px-3 py-2">
                                                        <p className="truncate text-slate-800 dark:text-slate-200">{v.cliente?.nombre}</p>
                                                        <p className="truncate text-[12px] text-slate-500">{localidadDe(v)}</p>
                                                    </td>
                                                    <td className="px-3 py-2 text-right whitespace-nowrap text-slate-600 tabular-nums dark:text-slate-300">
                                                        {pesoDe(v).toLocaleString('es-BO', { maximumFractionDigits: 1 })} kg
                                                    </td>
                                                    <td className="px-3 py-2 text-right font-mono font-medium tracking-tight whitespace-nowrap text-slate-900 tabular-nums dark:text-slate-100">
                                                        {bs(montoDe(v))}
                                                    </td>
                                                    <td className="px-2 py-2 text-right">
                                                        {existente ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleEliminarVenta(v.id)}
                                                                disabled={eliminando}
                                                                title="Quitar de la entrega"
                                                                className="rounded-md p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-950/30"
                                                            >
                                                                {eliminando ? (
                                                                    <Loader2 className="h-4 w-4 animate-spin" />
                                                                ) : (
                                                                    <Trash2 className="h-4 w-4" />
                                                                )}
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleToggleVenta(v.id)}
                                                                title="Quitar"
                                                                className="rounded-md p-1.5 text-slate-400 transition hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                                                            >
                                                                <X className="h-4 w-4" />
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>

                {/* ── Columna derecha (fija) ── */}
                <aside className="space-y-4 lg:sticky lg:top-4">
                    {/* Resumen */}
                    <div className={`${CARD} overflow-hidden`}>
                        <div className="grid grid-cols-3 gap-px bg-slate-200 dark:bg-slate-800">
                            <div className="min-w-0 bg-gradient-to-b from-white to-blue-50/50 px-3 py-2.5 dark:from-slate-900 dark:to-slate-900">
                                <div className="flex items-center gap-1.5">
                                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-blue-50 text-blue-600 ring-1 ring-blue-600/15 ring-inset dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25">
                                        <ShoppingCart className="h-3 w-3" />
                                    </span>
                                    <p className={EYEBROW}>Ventas</p>
                                </div>
                                <p
                                    className={`mt-1 truncate font-mono text-[15px] font-semibold tabular-nums ${totals.count ? 'text-blue-700 dark:text-blue-300' : 'text-slate-300 dark:text-slate-600'}`}
                                >
                                    {totals.count}
                                </p>
                            </div>
                            <div className="min-w-0 bg-gradient-to-b from-white to-violet-50/50 px-3 py-2.5 dark:from-slate-900 dark:to-slate-900">
                                <div className="flex items-center gap-1.5">
                                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-violet-50 text-violet-600 ring-1 ring-violet-600/15 ring-inset dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25">
                                        <Package className="h-3 w-3" />
                                    </span>
                                    <p className={EYEBROW}>Peso</p>
                                </div>
                                <p
                                    className={`mt-1 truncate font-mono text-[15px] font-semibold tabular-nums ${
                                        tonoCapacidad ? tonoCapacidad.texto : totals.pesoTotal ? 'text-violet-700 dark:text-violet-300' : 'text-slate-300 dark:text-slate-600'
                                    }`}
                                >
                                    {totals.pesoTotal.toLocaleString('es-BO', { maximumFractionDigits: 1 })} kg
                                </p>
                                {tonoCapacidad && usoCapacidad !== null && (
                                    <div className="mt-1" title={`${usoCapacidad.toFixed(0)} % de ${capacidadKg.toLocaleString('es-BO')} kg`}>
                                        <div className="h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                            <div className={`h-full rounded-full ${tonoCapacidad.barra}`} style={{ width: `${Math.min(usoCapacidad, 100)}%` }} />
                                        </div>
                                        <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                            {usoCapacidad.toFixed(0)} % de {capacidadKg.toLocaleString('es-BO')} kg
                                        </p>
                                    </div>
                                )}
                            </div>
                            <div className="min-w-0 bg-gradient-to-b from-white to-emerald-50/50 px-3 py-2.5 dark:from-slate-900 dark:to-slate-900">
                                <div className="flex items-center gap-1.5">
                                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-50 text-emerald-600 ring-1 ring-emerald-600/15 ring-inset dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25">
                                        <Wallet className="h-3 w-3" />
                                    </span>
                                    <p className={EYEBROW}>Monto</p>
                                </div>
                                <p
                                    className={`mt-1 truncate font-mono text-[15px] font-semibold tabular-nums ${totals.montoTotal ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-300 dark:text-slate-600'}`}
                                >
                                    {bs(totals.montoTotal)}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Vehículo y personal */}
                    {mostrarVehiculo ? (
                        <VehicleRecommendationCard
                            recomendado={recomendado}
                            disponibles={disponibles}
                            todosVehiculos={vehiculos as any}
                            pesoTotal={totals.pesoTotal}
                            montoTotal={totals.montoTotal}
                            isLoading={loadingRecomendacion}
                            error={errorRecomendacion}
                            alerta={alertaRecomendacion}
                            selectedVehiculoId={formData.vehiculo_id ?? undefined}
                            selectedChoferId={formData.chofer_id ?? null}
                            selectedEntregadorId={formData.entregador_id ?? null}
                            choferes={choferes}
                            entregadores={choferes}
                            onSelectVehiculo={handleSelectVehiculo}
                            onSelectChofer={handleSelectChofer}
                            onSelectEntregador={handleSelectEntregador}
                        />
                    ) : (
                        <div className="flex items-start gap-3 rounded-xl border border-dashed border-blue-200 bg-blue-50/30 px-4 py-4 dark:border-slate-700 dark:bg-transparent">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600 ring-1 ring-blue-600/15 ring-inset dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25">
                                <Truck className="h-4 w-4" />
                            </span>
                            <p className="text-[13px] text-slate-500 dark:text-slate-400">
                                Marca una o más ventas para ver el vehículo recomendado según el peso total.
                            </p>
                        </div>
                    )}

                    {/* Programación */}
                    {selectedCount > 0 && (
                        <div className={`${CARD} border-t-2 border-t-violet-500 px-4 py-3 dark:border-t-violet-500`}>
                            <label htmlFor="fecha-programada" className={`${EYEBROW} mb-1.5 flex items-center gap-1.5`}>
                                <span className="flex h-5 w-5 items-center justify-center rounded bg-violet-50 text-violet-600 ring-1 ring-violet-600/15 ring-inset dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25">
                                    <CalendarClock className="h-3 w-3" />
                                </span>
                                Fecha programada
                            </label>
                            <input
                                id="fecha-programada"
                                type="datetime-local"
                                value={formData.fecha_programada ?? ''}
                                onChange={(e) => updateFormData({ fecha_programada: e.target.value })}
                                className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm! text-slate-900 focus:border-blue-300 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:[color-scheme:dark]"
                            />
                        </div>
                    )}

                    {/* Mensajes */}
                    {submitError && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm dark:border-rose-900/60 dark:bg-rose-950/30">
                            <p className="flex items-start gap-2 font-medium text-rose-800 dark:text-rose-200">
                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                {isEditMode ? 'No se pudo guardar la entrega' : 'No se pudo crear la entrega'}
                            </p>
                            <p className="mt-1 pl-6 text-[13px] text-rose-700 dark:text-rose-300">{submitError}</p>
                            {submitError.includes('no está disponible') && (
                                <button
                                    type="button"
                                    onClick={() => updateFormData({ vehiculo_id: null, chofer_id: null })}
                                    className="mt-2 ml-6 text-[13px] font-medium text-rose-700 underline dark:text-rose-300"
                                >
                                    Pedir otra recomendación
                                </button>
                            )}
                        </div>
                    )}
                    {successMessage && (
                        <p className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {successMessage}
                        </p>
                    )}

                    {/* Acciones */}
                    <div className={`${CARD} space-y-2 px-4 py-3`}>
                        {capacidadInsuficiente && selectedVehiculo && (
                            <p className="flex items-start gap-1.5 rounded-md bg-rose-50 px-2.5 py-1.5 text-[13px] text-rose-700 ring-1 ring-rose-600/15 ring-inset dark:bg-rose-500/10 dark:text-rose-300">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                Carga de {totals.pesoTotal.toFixed(1)} kg sobre una capacidad de{' '}
                                {Number(selectedVehiculo.capacidad_kg ?? 0).toFixed(0)} kg.
                            </p>
                        )}
                        {motivoBloqueo && !capacidadInsuficiente && <p className="text-[13px] text-slate-500 dark:text-slate-400">{motivoBloqueo}</p>}
                        {!motivoBloqueo && selectedCount > 0 && (
                            <p className="text-[13px] text-slate-500 dark:text-slate-400">
                                {selectedCount === 1
                                    ? 'Se generará un reporte individual.'
                                    : `Se generará un reporte consolidado de ${selectedCount} ventas.`}
                            </p>
                        )}
                        <button type="button" className={BTN_PRI} onClick={enviar} disabled={!puedeEnviar}>
                            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                            {isSubmitting
                                ? isEditMode
                                    ? 'Guardando…'
                                    : 'Creando…'
                                : isEditMode
                                  ? 'Guardar cambios'
                                  : `Crear entrega${selectedCount > 0 ? ` (${selectedCount} venta${selectedCount === 1 ? '' : 's'})` : ''}`}
                        </button>
                        <div className="grid grid-cols-2 gap-2">
                            <button type="button" className={BTN_SEC} onClick={onCancel} disabled={isSubmitting}>
                                Cancelar
                            </button>
                            <button
                                type="button"
                                className={BTN_SEC}
                                onClick={handleClearSelection}
                                disabled={isSubmitting || (isEditMode ? nuevas.length === 0 : selectedCount === 0)}
                                title={isEditMode ? 'Quita solo las ventas nuevas' : 'Quita todas las ventas marcadas'}
                            >
                                {isEditMode ? 'Quitar nuevas' : 'Limpiar'}
                            </button>
                        </div>
                    </div>
                </aside>
            </div>

            <UbicacionesMultiplesModal
                isOpen={verRecorrido}
                onClose={() => setVerRecorrido(false)}
                planificando
                recorridoAutomatico
                titulo="Recorrido de las ventas seleccionadas"
                ubicaciones={ventasSeleccionadas.filter((v) => v.es_vigente !== false).map((v) => ({
                    id: Number(v.direccionCliente?.id ?? v.id),
                    venta_id: Number(v.id),
                    venta_numero: v.numero_venta,
                    cliente_nombre: v.cliente?.nombre || 'Cliente desconocido',
                    cliente_telefono: v.cliente?.telefono,
                    direccion: v.direccionCliente?.direccion || 'Sin dirección',
                    latitud: v.direccionCliente?.latitud,
                    longitud: v.direccionCliente?.longitud,
                    visitada: v.visitada,
                }))}
            />

            <ConsolidacionAutomaticaModal isOpen={isConsolidacionModalOpen} onClose={() => setIsConsolidacionModalOpen(false)} />

            {entregaParaImprimir && (
                <OutputSelectionModal
                    isOpen={showOutputSelection}
                    onClose={() => {
                        setShowOutputSelection(false);
                        setEntregaParaImprimir(null);
                        setTimeout(() => window.location.reload(), 500);
                    }}
                    documentoId={entregaParaImprimir.id}
                    tipoDocumento="entrega"
                    documentoInfo={{
                        numero: entregaParaImprimir.numero_entrega,
                        fecha: entregaParaImprimir.fecha_asignacion,
                    }}
                />
            )}

            <AlertDialog
                open={eliminarConfirmModal.isOpen}
                onOpenChange={(open) => !open && setEliminarConfirmModal({ isOpen: false, ventaId: null, ventaNumero: null })}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Quitar venta de la entrega</AlertDialogTitle>
                        <AlertDialogDescription>
                            La venta <strong>{eliminarConfirmModal.ventaNumero}</strong> dejará de pertenecer a esta entrega y volverá a quedar
                            disponible para asignarse a otra.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    {errorEliminar && <p className="text-sm text-rose-600 dark:text-rose-400">{errorEliminar}</p>}
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={ventasEliminando.has(eliminarConfirmModal.ventaId || 0)}>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => {
                                e.preventDefault();
                                if (eliminarConfirmModal.ventaId) handleConfirmarEliminar(eliminarConfirmModal.ventaId);
                            }}
                            disabled={ventasEliminando.has(eliminarConfirmModal.ventaId || 0)}
                            className="bg-rose-600 text-white hover:bg-rose-700"
                        >
                            {ventasEliminando.has(eliminarConfirmModal.ventaId || 0) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Quitar venta
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
