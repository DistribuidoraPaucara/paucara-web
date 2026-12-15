import { CalendarClock, Search, SlidersHorizontal, Sun, Sunset, UserRound, Wallet, X } from 'lucide-react';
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
    /** 'caja' = ventas de mi caja abierta · 'usuario' = creadas por mí o con mis ventas */
    mis_ventas?: 'caja' | 'usuario' | '';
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
    /** Caja abierta del usuario (null si no tiene) */
    miCaja?: { apertura_id: number; nombre: string | null; desde: string } | null;
}

// ─── Tokens de estilo ────────────────────────────────────────────────────────
const LABEL = 'mb-1 block text-[13px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400';
const INPUT =
    'h-8 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2.5 text-[14px]! text-slate-800 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/20';
const BTN_SEC =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[14px] font-medium text-slate-700 transition-colors hover:border-blue-200 hover:bg-blue-50/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const BTN_PRI =
    'inline-flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-[14px] font-medium text-white shadow-sm shadow-blue-600/20 transition-colors hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-400';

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

/**
 * Colores de los atajos (mismo semáforo de fechas que el resto de entregas):
 * ayer = rosa (ya pasó), hoy = ámbar, mañana = celeste; turno mañana = cian, tarde = índigo.
 */
const TONO_CHIP = {
    rose: {
        punto: 'bg-rose-500',
        activo: 'border-rose-600 bg-rose-600 text-white shadow-rose-600/25 dark:border-rose-500 dark:bg-rose-500',
        hover: 'hover:border-rose-200 hover:bg-rose-50/60 dark:hover:bg-rose-500/10',
    },
    amber: {
        punto: 'bg-amber-500',
        activo: 'border-amber-500 bg-amber-400 text-amber-950 shadow-amber-500/25 dark:border-amber-400 dark:bg-amber-400',
        hover: 'hover:border-amber-200 hover:bg-amber-50/60 dark:hover:bg-amber-500/10',
    },
    sky: {
        punto: 'bg-sky-500',
        activo: 'border-sky-600 bg-sky-600 text-white shadow-sky-600/25 dark:border-sky-500 dark:bg-sky-500',
        hover: 'hover:border-sky-200 hover:bg-sky-50/60 dark:hover:bg-sky-500/10',
    },
    cyan: {
        punto: 'text-cyan-500',
        activo: 'border-cyan-600 bg-cyan-600 text-white shadow-cyan-600/25 dark:border-cyan-500 dark:bg-cyan-500 dark:text-slate-950',
        hover: 'hover:border-cyan-200 hover:bg-cyan-50/60 dark:hover:bg-cyan-500/10',
    },
    emerald: {
        punto: 'text-emerald-500',
        activo: 'border-emerald-600 bg-emerald-600 text-white shadow-emerald-600/25 dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950',
        hover: 'hover:border-emerald-200 hover:bg-emerald-50/60 dark:hover:bg-emerald-500/10',
    },
    violet: {
        punto: 'text-violet-500',
        activo: 'border-violet-600 bg-violet-600 text-white shadow-violet-600/25 dark:border-violet-500 dark:bg-violet-500',
        hover: 'hover:border-violet-200 hover:bg-violet-50/60 dark:hover:bg-violet-500/10',
    },
    indigo: {
        punto: 'text-indigo-500',
        activo: 'border-indigo-600 bg-indigo-600 text-white shadow-indigo-600/25 dark:border-indigo-500 dark:bg-indigo-500',
        hover: 'hover:border-indigo-200 hover:bg-indigo-50/60 dark:hover:bg-indigo-500/10',
    },
} as const;

function Chip({
    activo,
    onClick,
    children,
    disabled,
    tono,
    icono: Icono,
    title,
}: {
    activo: boolean;
    onClick: () => void;
    children: ReactNode;
    disabled?: boolean;
    title?: string;
    tono: keyof typeof TONO_CHIP;
    icono?: typeof Sun;
}) {
    const t = TONO_CHIP[tono];
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            aria-pressed={activo}
            title={title}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[14px] font-medium whitespace-nowrap transition-colors disabled:opacity-50 ${
                activo
                    ? `shadow-sm ${t.activo}`
                    : `border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 ${t.hover}`
            }`}
        >
            {Icono ? (
                <Icono className={`h-3.5 w-3.5 ${activo ? '' : t.punto}`} />
            ) : (
                <span className={`h-1.5 w-1.5 rounded-full ${activo ? 'bg-current' : t.punto}`} />
            )}
            {children}
        </button>
    );
}

/** Color de cada filtro activo según su tipo */
const TONO_FILTRO = {
    blue: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/20',
    violet: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/20',
    indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-500/20',
    amber: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20',
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/20',
    slate: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700',
} as const;

function FiltroActivo({ children, onQuitar, tono = 'blue' }: { children: ReactNode; onQuitar: () => void; tono?: keyof typeof TONO_FILTRO }) {
    return (
        <span
            className={`inline-flex items-center gap-1 rounded-full py-0.5 pr-1 pl-2.5 text-[13px] font-medium ring-1 ring-inset ${TONO_FILTRO[tono]}`}
        >
            {children}
            <button
                type="button"
                onClick={onQuitar}
                className="rounded-full p-0.5 opacity-60 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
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
    miCaja = null,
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
        !!filtros.mis_ventas ||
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
                    className={`${BTN_SEC} ${panelAbierto ? 'border-blue-200 bg-blue-50/80 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300' : ''}`}
                    aria-expanded={panelAbierto}
                >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Filtros
                    {filtrosPanel > 0 && (
                        <span className="rounded-full bg-blue-600 px-1.5 text-[12px] font-semibold text-white tabular-nums dark:bg-blue-500">
                            {filtrosPanel}
                        </span>
                    )}
                </button>
            </form>

            {/* Atajos */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="flex items-center gap-1.5">
                    <Chip
                        activo={filtros.mis_ventas === 'caja'}
                        onClick={() => aplicarYa({ mis_ventas: filtros.mis_ventas === 'caja' ? '' : 'caja' })}
                        disabled={isLoading || (!miCaja && filtros.mis_ventas !== 'caja')}
                        tono="emerald"
                        icono={Wallet}
                        title={
                            miCaja
                                ? `Entregas con ventas registradas en tu caja abierta (${miCaja.nombre ?? 'caja'}, desde ${miCaja.desde})`
                                : 'No tienes una caja abierta'
                        }
                    >
                        Mi caja
                    </Chip>
                    <Chip
                        activo={filtros.mis_ventas === 'usuario'}
                        onClick={() => aplicarYa({ mis_ventas: filtros.mis_ventas === 'usuario' ? '' : 'usuario' })}
                        disabled={isLoading}
                        tono="violet"
                        icono={UserRound}
                        title="Entregas que creaste o que tienen ventas hechas por ti"
                    >
                        Mis ventas
                    </Chip>
                </div>

                <span className="hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-700" />

                <div
                    className="inline-flex rounded-md border border-slate-200 bg-slate-50/60 p-0.5 dark:border-slate-700 dark:bg-slate-900"
                    role="group"
                    aria-label="Tipo de fecha"
                >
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
                                    ? valor === 'fecha_programada'
                                        ? 'bg-white text-violet-700 shadow-sm ring-1 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30'
                                        : 'bg-white text-blue-700 shadow-sm ring-1 ring-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/30'
                                    : 'text-slate-600 hover:bg-white/70 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-300'
                            }`}
                        >
                            {texto}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-1.5">
                    <Chip activo={diaActivo(ayer)} onClick={() => ponerDia(ayer)} disabled={isLoading} tono="rose">
                        Ayer <span className="opacity-70">{fmtDia(ayer)}</span>
                    </Chip>
                    <Chip activo={diaActivo(hoy)} onClick={() => ponerDia(hoy)} disabled={isLoading} tono="amber">
                        Hoy <span className="opacity-70">{fmtDia(hoy)}</span>
                    </Chip>
                    <Chip activo={diaActivo(manana)} onClick={() => ponerDia(manana)} disabled={isLoading} tono="sky">
                        Mañana <span className="opacity-70">{fmtDia(manana)}</span>
                    </Chip>
                </div>

                <span className="hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-700" />

                <div className="flex items-center gap-1.5">
                    <span className="text-[14px] text-slate-500 dark:text-slate-400">Turno</span>
                    <Chip
                        activo={filtros.turno === 'manana'}
                        onClick={() => aplicarYa({ turno: filtros.turno === 'manana' ? '' : 'manana' })}
                        disabled={isLoading}
                        tono="cyan"
                        icono={Sun}
                    >
                        Mañana <span className="opacity-70">08–12</span>
                    </Chip>
                    <Chip
                        activo={filtros.turno === 'tarde'}
                        onClick={() => aplicarYa({ turno: filtros.turno === 'tarde' ? '' : 'tarde' })}
                        disabled={isLoading}
                        tono="indigo"
                        icono={Sunset}
                    >
                        Tarde <span className="opacity-70">14–18</span>
                    </Chip>
                </div>
            </div>

            {/* Panel de filtros */}
            {panelAbierto && (
                <div className="grid gap-3 rounded-lg border border-blue-100 bg-blue-50/40 p-3 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-950/40">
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
                        <select value={filtros.localidad_id || ''} onChange={(e) => onFilterChange('localidad_id', e.target.value)} className={INPUT}>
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
                        <FiltroActivo tono="violet" onQuitar={() => aplicarYa({ fecha_desde: '', fecha_hasta: '' })}>
                            {tipoFecha === 'created_at' ? 'Creada' : 'Programada'}: {rango(filtros.fecha_desde, filtros.fecha_hasta)}
                        </FiltroActivo>
                    )}
                    {!filtros.fecha_desde && !filtros.fecha_hasta && filtros.todas_fechas === '1' && (
                        <FiltroActivo tono="violet" onQuitar={() => aplicarYa({ todas_fechas: '' })}>
                            <CalendarClock className="h-3 w-3" />
                            Todas las fechas
                        </FiltroActivo>
                    )}
                    {!porDefectoCreadasHoy && tipoFecha === 'created_at' && !filtros.fecha_desde && !filtros.fecha_hasta && (
                        <FiltroActivo tono="violet" onQuitar={() => onFilterChange('tipo_fecha', 'fecha_programada')}>
                            Fechas por creación
                        </FiltroActivo>
                    )}
                    {filtros.mis_ventas === 'caja' && (
                        <FiltroActivo tono="emerald" onQuitar={() => aplicarYa({ mis_ventas: '' })}>
                            <Wallet className="h-3 w-3" />
                            {miCaja ? `Mi caja: ${miCaja.nombre ?? ''} · desde ${miCaja.desde}` : 'Mi caja (sin caja abierta)'}
                        </FiltroActivo>
                    )}
                    {filtros.mis_ventas === 'usuario' && (
                        <FiltroActivo tono="violet" onQuitar={() => aplicarYa({ mis_ventas: '' })}>
                            <UserRound className="h-3 w-3" />
                            Mis ventas
                        </FiltroActivo>
                    )}
                    {filtros.turno && (
                        <FiltroActivo tono="indigo" onQuitar={() => aplicarYa({ turno: '' })}>
                            Turno {filtros.turno === 'manana' ? 'mañana' : 'tarde'}
                        </FiltroActivo>
                    )}
                    {filtros.busqueda_entrega && (
                        <FiltroActivo onQuitar={() => aplicarYa({ busqueda_entrega: '' })}>Entrega: “{filtros.busqueda_entrega}”</FiltroActivo>
                    )}
                    {filtros.busqueda_ventas && (
                        <FiltroActivo onQuitar={() => aplicarYa({ busqueda_ventas: '' })}>Venta: “{filtros.busqueda_ventas}”</FiltroActivo>
                    )}
                    {filtros.estado && filtros.estado !== 'TODOS' && (
                        <FiltroActivo tono="amber" onQuitar={() => aplicarYa({ estado: 'TODOS' })}>
                            Estado: {filtros.estado.replace(/_/g, ' ').toLowerCase()}
                        </FiltroActivo>
                    )}
                    {filtros.estado_logistica_id && (
                        <FiltroActivo tono="amber" onQuitar={() => aplicarYa({ estado_logistica_id: '' })}>
                            Estado: {nombre.estadoLog ?? filtros.estado_logistica_id}
                        </FiltroActivo>
                    )}
                    {filtros.chofer_id && (
                        <FiltroActivo tono="slate" onQuitar={() => aplicarYa({ chofer_id: '' })}>
                            Chofer: {nombre.chofer ?? filtros.chofer_id}
                        </FiltroActivo>
                    )}
                    {filtros.vehiculo_id && (
                        <FiltroActivo tono="slate" onQuitar={() => aplicarYa({ vehiculo_id: '' })}>
                            Vehículo: {nombre.vehiculo ?? filtros.vehiculo_id}
                        </FiltroActivo>
                    )}
                    {filtros.entregador_id && (
                        <FiltroActivo tono="slate" onQuitar={() => aplicarYa({ entregador_id: '' })}>
                            Entregador: {nombre.entregador ?? filtros.entregador_id}
                        </FiltroActivo>
                    )}
                    {filtros.localidad_id && (
                        <FiltroActivo tono="slate" onQuitar={() => aplicarYa({ localidad_id: '' })}>
                            Localidad: {nombre.localidad ?? filtros.localidad_id}
                        </FiltroActivo>
                    )}
                    <button type="button" onClick={onReset} className="ml-1 text-[13px] font-medium text-rose-600 hover:underline dark:text-rose-400">
                        Limpiar todo
                    </button>
                </div>
            )}
        </div>
    );
}
