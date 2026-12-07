import { CalendarClock, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';

/**
 * Estado de filtros avanzados
 */
export interface FiltrosEntregas {
    estado: string;
    busqueda_entrega?: string;
    busqueda_ventas?: string;
    chofer_id?: string;
    vehiculo_id?: string;
    entregador_id?: string;
    localidad_id?: string;
    estado_logistica_id?: string;
    fecha_desde?: string;
    fecha_hasta?: string;
    tipo_fecha?: 'created_at' | 'fecha_programada';
    turno?: 'manana' | 'tarde' | '';
    /** '1' = pedir todas las fechas (sin el filtro por defecto de "creadas hoy") */
    todas_fechas?: string;
}

interface Props {
    filtros: FiltrosEntregas;
    onFilterChange: (key: keyof FiltrosEntregas, value: string) => void;
    onReset: () => void;
    onApply?: (filtrosDirectos?: Partial<FiltrosEntregas>) => void;
    estadosAPI: Array<{ codigo: string; nombre: string }>;
    vehiculos: Array<{ id: number; placa: string; marca: string; modelo: string }>;
    choferes: Array<{ id: number; nombre: string }>;
    entregadores?: Array<{ id: number; nombre: string }>;
    localidades: Array<{ id: number; nombre: string; codigo: string }>;
    estadosLogisticos: Array<{ id: number; codigo: string; nombre: string; color?: string; icono?: string }>;
    isLoading?: boolean;
    /** El backend está aplicando su vista por defecto: entregas creadas hoy */
    porDefectoCreadasHoy?: boolean;
}

// ─── Tokens de estilo ────────────────────────────────────────────────────────
const LABEL = 'mb-1 block text-[13px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400';
const INPUT =
    'h-8 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2.5 text-[14px]! text-slate-800 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-slate-800';
const BTN_SEC =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[14px] font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const BTN_PRI =
    'inline-flex h-8 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-[14px] font-medium text-white transition-colors hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300';

// Fechas en hora local (evita el corrimiento de toISOString, que usa UTC)
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (offset = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const fmtDia = (v: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
    if (!m) return v;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const conAnio = d.getFullYear() !== new Date().getFullYear();
    return d
        .toLocaleDateString('es-BO', conAnio ? { day: '2-digit', month: 'short', year: 'numeric' } : { day: '2-digit', month: 'short' })
        .replace('.', '');
};

function Chip({ activo, onClick, children, disabled }: { activo: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            aria-pressed={activo}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[14px] font-medium whitespace-nowrap transition-colors disabled:opacity-50 ${
                activo
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
        >
            {children}
        </button>
    );
}

function FiltroActivo({ children, onQuitar }: { children: ReactNode; onQuitar: () => void }) {
    return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pr-1 pl-2.5 text-[13px] font-medium text-slate-700 ring-1 ring-slate-200 ring-inset dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700">
            {children}
            <button
                type="button"
                onClick={onQuitar}
                className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                aria-label="Quitar filtro"
            >
                <X className="h-3 w-3" />
            </button>
        </span>
    );
}

/**
 * Barra de filtros de entregas.
 * - Búsquedas: se aplican con Enter o con "Buscar".
 * - Atajos (fecha rápida, turno, todas las fechas) y quitar una etiqueta: se aplican al instante.
 * - Panel de filtros: se aplica con "Aplicar filtros".
 */
export function EntregasFilters({
    filtros,
    onFilterChange,
    onReset,
    onApply,
    vehiculos,
    choferes,
    entregadores = [],
    localidades,
    estadosLogisticos,
    isLoading = false,
    porDefectoCreadasHoy = false,
}: Props) {
    const [panelAbierto, setPanelAbierto] = useState(false);
    // Fechas del panel: se confirman al aplicar
    const [fechaDesdeLocal, setFechaDesdeLocal] = useState(filtros.fecha_desde || '');
    const [fechaHastaLocal, setFechaHastaLocal] = useState(filtros.fecha_hasta || '');
    useEffect(() => setFechaDesdeLocal(filtros.fecha_desde || ''), [filtros.fecha_desde]);
    useEffect(() => setFechaHastaLocal(filtros.fecha_hasta || ''), [filtros.fecha_hasta]);

    /** Cambia uno o varios filtros y aplica de inmediato */
    const aplicarYa = (cambios: Partial<FiltrosEntregas>) => {
        (Object.keys(cambios) as Array<keyof FiltrosEntregas>).forEach((k) => onFilterChange(k, String(cambios[k] ?? '')));
        onApply?.({ ...filtros, ...cambios });
    };

    const hoy = ymd(0);
    const ayer = ymd(-1);
    const manana = ymd(1);
    // En la vista por defecto el backend filtra "creadas hoy": se refleja como Creación + Hoy
    const tipoFecha: 'created_at' | 'fecha_programada' =
        porDefectoCreadasHoy || filtros.tipo_fecha === 'created_at' ? 'created_at' : 'fecha_programada';
    const diaActivo = (dia: string) => (porDefectoCreadasHoy ? dia === hoy : filtros.fecha_desde === dia && filtros.fecha_hasta === dia);
    const ponerDia = (dia: string) => {
        if (diaActivo(dia)) {
            // Quitar el día: en la vista por defecto equivale a ver todas las fechas
            aplicarYa(porDefectoCreadasHoy ? { todas_fechas: '1' } : { fecha_desde: '', fecha_hasta: '' });
        } else {
            aplicarYa({ fecha_desde: dia, fecha_hasta: dia, tipo_fecha: tipoFecha });
        }
    };
    const cambiarTipoFecha = (valor: 'created_at' | 'fecha_programada') => {
        if (valor === tipoFecha) return;
        if (porDefectoCreadasHoy) {
            // Desde la vista por defecto: el mismo día (hoy) con el otro tipo de fecha
            aplicarYa({ tipo_fecha: valor, fecha_desde: hoy, fecha_hasta: hoy });
        } else if (filtros.fecha_desde || filtros.fecha_hasta) {
            aplicarYa({ tipo_fecha: valor });
        } else {
            onFilterChange('tipo_fecha', valor);
        }
    };

    // Cantidad de filtros del panel (para el contador del botón)
    const filtrosPanel = [
        filtros.estado_logistica_id,
        filtros.chofer_id,
        filtros.vehiculo_id,
        filtros.entregador_id,
        filtros.localidad_id,
        filtros.fecha_desde || filtros.fecha_hasta,
    ].filter(Boolean).length;

    const nombre = useMemo(
        () => ({
            estadoLog: estadosLogisticos.find((e) => e.id.toString() === filtros.estado_logistica_id)?.nombre,
            chofer: choferes.find((c) => c.id.toString() === filtros.chofer_id)?.nombre,
            vehiculo: vehiculos.find((v) => v.id.toString() === filtros.vehiculo_id)?.placa,
            entregador: entregadores.find((e) => e.id.toString() === filtros.entregador_id)?.nombre,
            localidad: localidades.find((l) => l.id.toString() === filtros.localidad_id)?.nombre,
        }),
        [filtros, estadosLogisticos, choferes, vehiculos, entregadores, localidades],
    );

    const rango = (desde?: string, hasta?: string) =>
        desde && hasta && desde === hasta ? fmtDia(desde) : `${desde ? fmtDia(desde) : '…'} – ${hasta ? fmtDia(hasta) : '…'}`;

    const hayActivos =
        (filtros.estado && filtros.estado !== 'TODOS') ||
        !!filtros.busqueda_entrega ||
        !!filtros.busqueda_ventas ||
        filtrosPanel > 0 ||
        !!filtros.turno ||
        filtros.todas_fechas === '1' ||
        (!porDefectoCreadasHoy && tipoFecha === 'created_at');

    return (
        <div className="space-y-3">
            {/* Búsquedas */}
            <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={(e) => {
                    e.preventDefault();
                    onApply?.();
                }}
            >
                <div className="relative min-w-[200px] flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                        value={filtros.busqueda_entrega || ''}
                        onChange={(e) => onFilterChange('busqueda_entrega', e.target.value)}
                        placeholder="Entrega: N°, placa o chofer"
                        className={`${INPUT} pl-8`}
                        disabled={isLoading}
                    />
                </div>
                <div className="relative min-w-[200px] flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                        value={filtros.busqueda_ventas || ''}
                        onChange={(e) => onFilterChange('busqueda_ventas', e.target.value)}
                        placeholder="Venta: N°, cliente, teléfono o NIT"
                        className={`${INPUT} pl-8`}
                        disabled={isLoading}
                    />
                </div>
                <button type="submit" className={BTN_PRI} disabled={isLoading}>
                    <Search className="h-3.5 w-3.5" />
                    Buscar
                </button>
                <button
                    type="button"
                    onClick={() => setPanelAbierto((v) => !v)}
                    className={`${BTN_SEC} ${panelAbierto ? 'bg-slate-100 dark:bg-slate-800' : ''}`}
                    aria-expanded={panelAbierto}
                >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Filtros
                    {filtrosPanel > 0 && (
                        <span className="rounded-full bg-slate-900 px-1.5 text-[12px] font-semibold text-white tabular-nums dark:bg-slate-100 dark:text-slate-900">
                            {filtrosPanel}
                        </span>
                    )}
                </button>
            </form>

            {/* Atajos */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="inline-flex rounded-md border border-slate-200 p-0.5 dark:border-slate-700" role="group" aria-label="Tipo de fecha">
                    {(
                        [
                            ['fecha_programada', 'Programada'],
                            ['created_at', 'Creación'],
                        ] as const
                    ).map(([valor, texto]) => (
                        <button
                            key={valor}
                            type="button"
                            onClick={() => cambiarTipoFecha(valor)}
                            className={`h-7 rounded px-2.5 text-[14px] font-medium transition-colors ${
                                tipoFecha === valor
                                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                            }`}
                        >
                            {texto}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-1.5">
                    <Chip activo={diaActivo(ayer)} onClick={() => ponerDia(ayer)} disabled={isLoading}>
                        Ayer <span className="opacity-60">{fmtDia(ayer)}</span>
                    </Chip>
                    <Chip activo={diaActivo(hoy)} onClick={() => ponerDia(hoy)} disabled={isLoading}>
                        Hoy <span className="opacity-60">{fmtDia(hoy)}</span>
                    </Chip>
                    <Chip activo={diaActivo(manana)} onClick={() => ponerDia(manana)} disabled={isLoading}>
                        Mañana <span className="opacity-60">{fmtDia(manana)}</span>
                    </Chip>
                </div>

                <span className="hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-700" />

                <div className="flex items-center gap-1.5">
                    <span className="text-[14px] text-slate-500 dark:text-slate-400">Turno</span>
                    <Chip
                        activo={filtros.turno === 'manana'}
                        onClick={() => aplicarYa({ turno: filtros.turno === 'manana' ? '' : 'manana' })}
                        disabled={isLoading}
                    >
                        Mañana <span className="opacity-60">08–12</span>
                    </Chip>
                    <Chip
                        activo={filtros.turno === 'tarde'}
                        onClick={() => aplicarYa({ turno: filtros.turno === 'tarde' ? '' : 'tarde' })}
                        disabled={isLoading}
                    >
                        Tarde <span className="opacity-60">14–18</span>
                    </Chip>
                </div>
            </div>

            {/* Panel de filtros */}
            {panelAbierto && (
                <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-950/40">
                    <div className="lg:col-span-2">
                        <label className={LABEL}>Estado de la entrega</label>
                        <select
                            value={filtros.estado_logistica_id || ''}
                            onChange={(e) => onFilterChange('estado_logistica_id', e.target.value)}
                            className={INPUT}
                        >
                            <option value="">Todos</option>
                            {estadosLogisticos.map((e) => (
                                <option key={e.id} value={e.id.toString()}>
                                    {e.nombre}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="lg:col-span-2">
                        <label className={LABEL}>Chofer</label>
                        <select value={filtros.chofer_id || ''} onChange={(e) => onFilterChange('chofer_id', e.target.value)} className={INPUT}>
                            <option value="">Todos</option>
                            {choferes.map((c) => (
                                <option key={c.id} value={c.id.toString()}>
                                    {c.nombre}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="lg:col-span-2">
                        <label className={LABEL}>Vehículo</label>
                        <select value={filtros.vehiculo_id || ''} onChange={(e) => onFilterChange('vehiculo_id', e.target.value)} className={INPUT}>
                            <option value="">Todos</option>
                            {vehiculos.map((v) => (
                                <option key={v.id} value={v.id.toString()}>
                                    {v.placa} · {v.marca} {v.modelo}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="lg:col-span-2">
                        <label className={LABEL}>Entregador</label>
                        <select
                            value={filtros.entregador_id || ''}
                            onChange={(e) => onFilterChange('entregador_id', e.target.value)}
                            className={INPUT}
                        >
                            <option value="">Todos</option>
                            {entregadores.map((e) => (
                                <option key={e.id} value={e.id.toString()}>
                                    {e.nombre}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="lg:col-span-2">
                        <label className={LABEL}>Localidad</label>
                        <select
                            value={filtros.localidad_id || ''}
                            onChange={(e) => onFilterChange('localidad_id', e.target.value)}
                            className={INPUT}
                        >
                            <option value="">Todas</option>
                            {localidades.map((l) => (
                                <option key={l.id} value={l.id.toString()}>
                                    {l.nombre}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="lg:col-span-2">
                        <label className={LABEL}>Fecha {tipoFecha === 'created_at' ? 'de creación' : 'programada'}</label>
                        <div className="flex items-center gap-1">
                            <input
                                type="date"
                                value={fechaDesdeLocal}
                                onChange={(e) => setFechaDesdeLocal(e.target.value)}
                                className={INPUT}
                                aria-label="Desde"
                            />
                            <span className="text-slate-400">–</span>
                            <input
                                type="date"
                                value={fechaHastaLocal}
                                onChange={(e) => setFechaHastaLocal(e.target.value)}
                                className={INPUT}
                                aria-label="Hasta"
                            />
                        </div>
                    </div>
                    <div className="flex items-center justify-end gap-2 sm:col-span-2 lg:col-span-6">
                        <button type="button" onClick={onReset} className={BTN_SEC}>
                            Limpiar todo
                        </button>
                        <button
                            type="button"
                            className={BTN_PRI}
                            disabled={isLoading}
                            onClick={() => aplicarYa({ fecha_desde: fechaDesdeLocal, fecha_hasta: fechaHastaLocal, tipo_fecha: tipoFecha })}
                        >
                            Aplicar filtros
                        </button>
                    </div>
                </div>
            )}

            {/* Filtros activos (quitar uno recarga al instante) */}
            {hayActivos && (
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] text-slate-500 dark:text-slate-400">Filtrando por:</span>
                    {(filtros.fecha_desde || filtros.fecha_hasta) && (
                        <FiltroActivo onQuitar={() => aplicarYa({ fecha_desde: '', fecha_hasta: '' })}>
                            {tipoFecha === 'created_at' ? 'Creada' : 'Programada'}: {rango(filtros.fecha_desde, filtros.fecha_hasta)}
                        </FiltroActivo>
                    )}
                    {!filtros.fecha_desde && !filtros.fecha_hasta && filtros.todas_fechas === '1' && (
                        <FiltroActivo onQuitar={() => aplicarYa({ todas_fechas: '' })}>
                            <CalendarClock className="h-3 w-3" />
                            Todas las fechas
                        </FiltroActivo>
                    )}
                    {!porDefectoCreadasHoy && tipoFecha === 'created_at' && !filtros.fecha_desde && !filtros.fecha_hasta && (
                        <FiltroActivo onQuitar={() => onFilterChange('tipo_fecha', 'fecha_programada')}>Fechas por creación</FiltroActivo>
                    )}
                    {filtros.turno && (
                        <FiltroActivo onQuitar={() => aplicarYa({ turno: '' })}>Turno {filtros.turno === 'manana' ? 'mañana' : 'tarde'}</FiltroActivo>
                    )}
                    {filtros.busqueda_entrega && (
                        <FiltroActivo onQuitar={() => aplicarYa({ busqueda_entrega: '' })}>Entrega: “{filtros.busqueda_entrega}”</FiltroActivo>
                    )}
                    {filtros.busqueda_ventas && (
                        <FiltroActivo onQuitar={() => aplicarYa({ busqueda_ventas: '' })}>Venta: “{filtros.busqueda_ventas}”</FiltroActivo>
                    )}
                    {filtros.estado && filtros.estado !== 'TODOS' && (
                        <FiltroActivo onQuitar={() => aplicarYa({ estado: 'TODOS' })}>Estado: {filtros.estado.replace(/_/g, ' ').toLowerCase()}</FiltroActivo>
                    )}
                    {filtros.estado_logistica_id && (
                        <FiltroActivo onQuitar={() => aplicarYa({ estado_logistica_id: '' })}>
                            Estado: {nombre.estadoLog ?? filtros.estado_logistica_id}
                        </FiltroActivo>
                    )}
                    {filtros.chofer_id && (
                        <FiltroActivo onQuitar={() => aplicarYa({ chofer_id: '' })}>Chofer: {nombre.chofer ?? filtros.chofer_id}</FiltroActivo>
                    )}
                    {filtros.vehiculo_id && (
                        <FiltroActivo onQuitar={() => aplicarYa({ vehiculo_id: '' })}>Vehículo: {nombre.vehiculo ?? filtros.vehiculo_id}</FiltroActivo>
                    )}
                    {filtros.entregador_id && (
                        <FiltroActivo onQuitar={() => aplicarYa({ entregador_id: '' })}>
                            Entregador: {nombre.entregador ?? filtros.entregador_id}
                        </FiltroActivo>
                    )}
                    {filtros.localidad_id && (
                        <FiltroActivo onQuitar={() => aplicarYa({ localidad_id: '' })}>Localidad: {nombre.localidad ?? filtros.localidad_id}</FiltroActivo>
                    )}
                    <button type="button" onClick={onReset} className="ml-1 text-[13px] font-medium text-rose-600 hover:underline dark:text-rose-400">
                        Limpiar todo
                    </button>
                </div>
            )}
        </div>
    );
}
