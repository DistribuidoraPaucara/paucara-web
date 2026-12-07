import { useState } from 'react';
import { Search, X } from 'lucide-react';

interface Filtros {
    tipo: string[];
    estado: string[];
    busqueda: string;
}

interface FiltrosVencimientosProps {
    filtros: Filtros;
    onFiltrosChange: (filtros: Filtros) => void;
}

const tiposDisponibles = [
    { value: 'prestamos', label: 'Préstamos' },
    { value: 'cuentas', label: 'Cuentas por cobrar' },
    { value: 'lotes', label: 'Lotes' },
    { value: 'proformas', label: 'Proformas' },
    { value: 'entregas', label: 'Entregas' },
];

/** Todos los tipos activos: valor por defecto del calendario. */
export const TIPOS_VENCIMIENTO_POR_DEFECTO = tiposDisponibles.map((t) => t.value);

const estadosDisponibles = [
    { value: 'activo', label: 'Activo' },
    { value: 'pendiente', label: 'Pendiente' },
    { value: 'aprobada', label: 'Aprobada' },
    { value: 'vencido', label: 'Vencido' },
    { value: 'pagado', label: 'Pagado' },
    { value: 'devuelto', label: 'Devuelto' },
    { value: 'entregado', label: 'Entregado' },
];

export default function FiltrosVencimientos({ filtros, onFiltrosChange }: FiltrosVencimientosProps) {
    const [busqueda, setBusqueda] = useState(filtros.busqueda);

    const toggleTipo = (tipo: string) => {
        const nuevosTipos = filtros.tipo.includes(tipo)
            ? filtros.tipo.filter((t) => t !== tipo)
            : [...filtros.tipo, tipo];
        onFiltrosChange({ ...filtros, tipo: nuevosTipos });
    };

    const toggleEstado = (estado: string) => {
        const nuevosEstados = filtros.estado.includes(estado)
            ? filtros.estado.filter((e) => e !== estado)
            : [...filtros.estado, estado];
        onFiltrosChange({ ...filtros, estado: nuevosEstados });
    };

    const handleBusqueda = (valor: string) => {
        setBusqueda(valor);
        onFiltrosChange({ ...filtros, busqueda: valor });
    };

    const limpiarFiltros = () => {
        setBusqueda('');
        onFiltrosChange({
            tipo: TIPOS_VENCIMIENTO_POR_DEFECTO,
            estado: [],
            busqueda: '',
        });
    };

    // Cuántos filtros se apartan del valor por defecto
    const activos = (busqueda ? 1 : 0) + (filtros.tipo.length < tiposDisponibles.length ? 1 : 0) + (filtros.estado.length > 0 ? 1 : 0);

    const chipClase = (activo: boolean) =>
        `inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition ${
            activo
                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
        }`;

    return (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            {/* Fila 1: búsqueda y limpiar */}
            <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        value={busqueda}
                        onChange={(e) => handleBusqueda(e.target.value)}
                        placeholder="Cliente, proveedor, referencia..."
                        className="h-8 w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-slate-100 dark:focus:ring-slate-100"
                    />
                </div>

                {activos > 0 && (
                    <button
                        type="button"
                        onClick={limpiarFiltros}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-900/20"
                    >
                        <X className="h-3.5 w-3.5" />
                        Limpiar
                        <span className="rounded bg-rose-100 px-1.5 text-[10px] font-semibold tabular-nums text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                            {activos}
                        </span>
                    </button>
                )}
            </div>

            {/* Fila 2: tipo y estado como chips */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Tipo</span>
                    {tiposDisponibles.map((tipo) => (
                        <button
                            key={tipo.value}
                            type="button"
                            onClick={() => toggleTipo(tipo.value)}
                            aria-pressed={filtros.tipo.includes(tipo.value)}
                            className={chipClase(filtros.tipo.includes(tipo.value))}
                        >
                            {tipo.label}
                        </button>
                    ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Estado</span>
                    {estadosDisponibles.map((estado) => (
                        <button
                            key={estado.value}
                            type="button"
                            onClick={() => toggleEstado(estado.value)}
                            aria-pressed={filtros.estado.includes(estado.value)}
                            className={chipClase(filtros.estado.includes(estado.value))}
                        >
                            {estado.label}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}
