import type { ChoferEntrega } from '@/domain/entities/entregas';
import type { Id } from '@/domain/entities/shared';
import type { VehiculoRecomendado } from '@/domain/entities/vehiculos';
import SearchSelect from '@/presentation/components/ui/search-select';
import { AlertTriangle, Check, ChevronDown, Loader2, Truck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

interface VehicleWithChofer extends VehiculoRecomendado {
    chofer_asignado_id?: Id | null;
}

interface VehicleRecommendationCardProps {
    recomendado: VehicleWithChofer | null;
    disponibles: VehicleWithChofer[];
    todosVehiculos?: VehicleWithChofer[]; // Edición: búsqueda en la lista completa
    pesoTotal: number;
    montoTotal?: number;
    isLoading: boolean;
    error: string | null;
    alerta: string | null;
    selectedVehiculoId?: Id;
    selectedChoferId?: Id | null;
    selectedEntregadorId?: Id | null;
    choferes?: ChoferEntrega[];
    entregadores?: ChoferEntrega[];
    onSelectVehiculo: (vehiculoId: Id) => void;
    onSelectChofer?: (choferId: Id) => void;
    onSelectEntregador?: (entregadorId: Id) => void;
}

const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

const nombreDe = (p?: { nombre?: string; name?: string } | null) => p?.nombre || p?.name || '';

function tonoCapacidad(pct: number) {
    if (pct > 100) return { barra: 'bg-rose-500', texto: 'text-rose-600 dark:text-rose-400' };
    if (pct > 85) return { barra: 'bg-amber-500', texto: 'text-amber-600 dark:text-amber-400' };
    return { barra: 'bg-emerald-500', texto: 'text-emerald-600 dark:text-emerald-400' };
}

export function VehicleRecommendationCard({
    recomendado,
    disponibles,
    todosVehiculos = [],
    pesoTotal,
    isLoading,
    error,
    alerta,
    selectedVehiculoId,
    selectedChoferId,
    selectedEntregadorId,
    choferes = [],
    entregadores = [],
    onSelectVehiculo,
    onSelectChofer,
    onSelectEntregador,
}: VehicleRecommendationCardProps) {
    const [mostrarOpciones, setMostrarOpciones] = useState(false);

    const opciones = disponibles.length > 0 ? disponibles : todosVehiculos;

    const vehiculoActual = useMemo<VehicleWithChofer | null>(() => {
        if (selectedVehiculoId) {
            const found = disponibles.find((v) => v.id === selectedVehiculoId) ?? todosVehiculos.find((v) => v.id === selectedVehiculoId);
            if (found) return found;
        }
        return recomendado;
    }, [selectedVehiculoId, recomendado, disponibles, todosVehiculos]);

    // Auto-seleccionar el vehículo recomendado y su chofer (solo si el chofer está en la lista válida)
    useEffect(() => {
        if (recomendado && !selectedVehiculoId) {
            onSelectVehiculo(recomendado.id);
            const chofer = recomendado.choferAsignado;
            if (chofer && onSelectChofer && choferes.some((c) => c.id === chofer.id)) {
                onSelectChofer(chofer.id);
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [recomendado?.id, selectedVehiculoId, choferes]);

    const choferesOptions = useMemo(
        () =>
            choferes.map((c) => ({
                value: c.id,
                label: nombreDe(c),
                description: c.telefono ? `Tel. ${c.telefono}` : undefined,
            })),
        [choferes],
    );
    const entregadoresOptions = useMemo(
        () =>
            entregadores.map((e) => ({
                value: e.id,
                label: nombreDe(e),
                description: e.telefono ? `Tel. ${e.telefono}` : undefined,
            })),
        [entregadores],
    );

    const elegirVehiculo = (v: VehicleWithChofer) => {
        onSelectVehiculo(v.id);
        const chofer = v.choferAsignado;
        if (chofer && onSelectChofer && choferes.some((c) => c.id === chofer.id)) {
            onSelectChofer(chofer.id);
        }
        setMostrarOpciones(false);
    };

    if (isLoading) {
        return (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Calculando el vehículo recomendado…
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </div>
        );
    }

    if (!vehiculoActual && !alerta) return null;

    const capacidad = Number(vehiculoActual?.capacidad_kg ?? 0);
    const pctReal = capacidad > 0 ? (Number(pesoTotal || 0) / capacidad) * 100 : 0;
    const tono = tonoCapacidad(pctReal);
    const esRecomendado = !!recomendado && vehiculoActual?.id === recomendado.id;
    const choferVehiculo = vehiculoActual?.choferAsignado;
    const choferVehiculoValido = choferVehiculo && choferes.some((c) => c.id === choferVehiculo.id);

    return (
        <div className="rounded-xl border border-slate-200 bg-white ring-1 ring-blue-500/5 dark:border-slate-800 dark:bg-slate-900">
            {alerta && (
                <div className="flex items-start gap-2 rounded-t-xl border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                        {alerta} · Carga total <strong className="tabular-nums">{Number(pesoTotal || 0).toFixed(1)} kg</strong>
                    </span>
                </div>
            )}

            {/* Vehículo */}
            <div className="space-y-3 px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                    <p className={EYEBROW}>Vehículo</p>
                    {vehiculoActual && (
                        <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium ring-1 ring-inset ${
                                esRecomendado
                                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30'
                                    : 'bg-slate-50 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300 dark:ring-slate-400/30'
                            }`}
                        >
                            {esRecomendado ? 'Recomendado' : 'Seleccionado'}
                        </span>
                    )}
                </div>

                {vehiculoActual ? (
                    <>
                        <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 ring-1 ring-blue-600/15 ring-inset dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25">
                                <Truck className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                                <p className="font-mono text-[15px] font-semibold text-slate-900 dark:text-slate-100">{vehiculoActual.placa}</p>
                                <p className="truncate text-[13px] text-slate-500 dark:text-slate-400">
                                    {[vehiculoActual.marca, vehiculoActual.modelo].filter(Boolean).join(' ') || 'Sin modelo'}
                                </p>
                            </div>
                        </div>
                        <div>
                            <div className="mb-1 flex items-baseline justify-between text-[13px]">
                                <span className="text-slate-500 dark:text-slate-400">Uso de capacidad</span>
                                <span className="tabular-nums">
                                    <span className={`font-semibold ${tono.texto}`}>{Math.round(pctReal)}%</span>
                                    <span className="ml-1.5 text-slate-500">
                                        {Math.round(pesoTotal)} / {capacidad.toLocaleString('es-BO')} kg
                                    </span>
                                </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div className={`h-full ${tono.barra} transition-all`} style={{ width: `${Math.min(pctReal, 100)}%` }} />
                            </div>
                        </div>
                    </>
                ) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400">Ningún vehículo alcanza la capacidad. Elige uno de la lista.</p>
                )}

                {opciones.length > 0 && (
                    <div>
                        <button
                            type="button"
                            onClick={() => setMostrarOpciones((v) => !v)}
                            className="flex w-full items-center justify-between text-[13px] font-medium text-slate-600 transition hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-300"
                            aria-expanded={mostrarOpciones || !vehiculoActual}
                        >
                            {vehiculoActual ? 'Cambiar vehículo' : 'Vehículos disponibles'} ({opciones.length})
                            <ChevronDown className={`h-4 w-4 transition-transform ${mostrarOpciones || !vehiculoActual ? 'rotate-180' : ''}`} />
                        </button>
                        {(mostrarOpciones || !vehiculoActual) && (
                            <ul className="mt-2 max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                                {opciones.map((v) => {
                                    const sel = v.id === vehiculoActual?.id;
                                    const cap = Number(v.capacidad_kg ?? 0);
                                    const excede = cap > 0 && pesoTotal > cap;
                                    return (
                                        <li key={v.id}>
                                            <button
                                                type="button"
                                                onClick={() => elegirVehiculo(v)}
                                                className={`flex w-full items-center gap-2 px-3 py-2 text-left transition-colors ${
                                                    sel ? 'bg-blue-50 dark:bg-blue-500/10' : 'hover:bg-blue-50/50 dark:hover:bg-slate-800/40'
                                                }`}
                                            >
                                                <span className="min-w-0 flex-1">
                                                    <span className="flex items-baseline gap-1.5 text-sm">
                                                        <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{v.placa}</span>
                                                        <span className="truncate text-[12px] text-slate-500">
                                                            {[v.marca, v.modelo].filter(Boolean).join(' ')}
                                                        </span>
                                                        {recomendado?.id === v.id && (
                                                            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                                                · recomendado
                                                            </span>
                                                        )}
                                                    </span>
                                                    <span className="block text-[12px] text-slate-500 tabular-nums dark:text-slate-400">
                                                        {cap.toLocaleString('es-BO')} kg
                                                        {excede && (
                                                            <span className="ml-1 font-medium text-rose-600 dark:text-rose-400">· no alcanza</span>
                                                        )}
                                                        {v.choferAsignado && ` · ${nombreDe(v.choferAsignado)}`}
                                                    </span>
                                                </span>
                                                {sel && <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-300" />}
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                )}
            </div>

            {/* Personal */}
            {vehiculoActual && (
                <div className="space-y-3 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
                    <div>
                        <div className="mb-1 flex items-baseline justify-between gap-2">
                            <p className={EYEBROW}>Chofer</p>
                            {choferVehiculoValido && choferVehiculo && selectedChoferId !== choferVehiculo.id && (
                                <button
                                    type="button"
                                    onClick={() => onSelectChofer?.(choferVehiculo.id)}
                                    className="text-[12px] font-medium text-slate-600 transition hover:text-blue-700 dark:text-slate-300"
                                >
                                    Usar chofer del vehículo ({nombreDe(choferVehiculo)})
                                </button>
                            )}
                        </div>
                        <SearchSelect
                            placeholder="Selecciona un chofer"
                            searchPlaceholder="Buscar por nombre o teléfono…"
                            value={selectedChoferId || ''}
                            options={choferesOptions}
                            onChange={(value) => value && onSelectChofer?.(parseInt(String(value)))}
                            allowClear={true}
                            emptyText="No se encontraron choferes"
                        />
                        {!selectedChoferId && <p className="mt-1 text-[12px] text-rose-600 dark:text-rose-400">Obligatorio para guardar.</p>}
                    </div>
                    <div>
                        <p className={`${EYEBROW} mb-1`}>
                            Entregador <span className="tracking-normal normal-case">(opcional)</span>
                        </p>
                        <SearchSelect
                            placeholder="Sin entregador"
                            searchPlaceholder="Buscar por nombre o teléfono…"
                            value={selectedEntregadorId || ''}
                            options={entregadoresOptions}
                            onChange={(value) => value && onSelectEntregador?.(parseInt(String(value)))}
                            allowClear={true}
                            emptyText="No se encontraron usuarios"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
