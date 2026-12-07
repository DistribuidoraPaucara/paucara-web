/**
 * Componente: Filtros de Stock
 *
 * Barra de filtros de la tabla de stock: búsqueda (con Enter), almacén, rango y "solo con stock".
 * El orden se elige desde las cabeceras de la tabla (StockYProductos).
 */

import { Search, X } from 'lucide-react';
import { useState } from 'react';

interface Almacen {
    id: number;
    nombre: string;
}

interface FiltrosStockProps {
    almacenes: Almacen[];
    onFiltrosChange: (filtros: FiltrosState) => void;
}

export interface FiltrosState {
    busqueda: string;
    almacenId: string;
    rangoStock: string; // 'todos', 'cero', 'bajo', 'normal', 'alto'
    ordenamiento: string; // 'cantidad-asc', 'cantidad-desc', 'producto', 'almacen'
    soloConStock: boolean; // Mostrar solo productos con stock >= 1
}

const RANGOS_STOCK = {
    todos: { label: 'Todo el stock', min: 0, max: Infinity },
    cero: { label: 'Sin stock (0)', min: 0, max: 0 },
    bajo: { label: 'Bajo (< 10)', min: 0, max: 10 },
    normal: { label: 'Normal (10-100)', min: 10, max: 100 },
    alto: { label: 'Alto (> 100)', min: 100, max: Infinity },
};

// El backend devuelve por producto (A-Z); el orden visible lo aplica la tabla al hacer clic en las cabeceras
export const FILTROS_INICIALES: FiltrosState = {
    busqueda: '',
    almacenId: '',
    rangoStock: 'todos',
    ordenamiento: 'producto',
    soloConStock: false,
};

const SELECT =
    'h-9 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-slate-800';

export default function FiltrosStock({ almacenes, onFiltrosChange }: FiltrosStockProps) {
    // Texto que se está escribiendo (se aplica con Enter o con el botón)
    const [busquedaLocal, setBusquedaLocal] = useState('');
    const [filtros, setFiltros] = useState<FiltrosState>(FILTROS_INICIALES);

    const aplicar = (nuevos: Partial<FiltrosState>) => {
        const actualizados = { ...filtros, ...nuevos };
        setFiltros(actualizados);
        onFiltrosChange(actualizados);
    };

    const hayFiltros =
        filtros.busqueda !== '' ||
        filtros.almacenId !== '' ||
        filtros.rangoStock !== 'todos' ||
        filtros.soloConStock;

    const limpiar = () => {
        setBusquedaLocal('');
        setFiltros(FILTROS_INICIALES);
        onFiltrosChange(FILTROS_INICIALES);
    };

    return (
        <div className="flex flex-wrap items-center gap-2">
            <form
                className="relative w-full sm:w-72"
                onSubmit={(e) => {
                    e.preventDefault();
                    aplicar({ busqueda: busquedaLocal.trim() });
                }}
            >
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                    type="text"
                    placeholder="Buscar por ID, SKU o nombre… (Enter)"
                    value={busquedaLocal}
                    onChange={(e) => setBusquedaLocal(e.target.value)}
                    aria-label="Buscar producto"
                    className="h-9 w-full rounded-md border border-slate-200 bg-white pr-8 pl-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-slate-800"
                />
                {(busquedaLocal || filtros.busqueda) && (
                    <button
                        type="button"
                        title="Limpiar búsqueda"
                        onClick={() => {
                            setBusquedaLocal('');
                            if (filtros.busqueda) aplicar({ busqueda: '' });
                        }}
                        className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                )}
            </form>

            <select value={filtros.almacenId} onChange={(e) => aplicar({ almacenId: e.target.value })} aria-label="Almacén" className={SELECT}>
                <option value="">Todos los almacenes</option>
                {almacenes.map((almacen) => (
                    <option key={almacen.id} value={String(almacen.id)}>
                        {almacen.nombre}
                    </option>
                ))}
            </select>

            <select value={filtros.rangoStock} onChange={(e) => aplicar({ rangoStock: e.target.value })} aria-label="Rango de stock" className={SELECT}>
                {Object.entries(RANGOS_STOCK).map(([key, value]) => (
                    <option key={key} value={key}>
                        {value.label}
                    </option>
                ))}
            </select>

            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
                <input
                    type="checkbox"
                    checked={filtros.soloConStock}
                    onChange={(e) => aplicar({ soloConStock: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400 dark:border-slate-600"
                />
                Solo con stock
            </label>

            {hayFiltros && (
                <button
                    type="button"
                    onClick={limpiar}
                    className="inline-flex h-9 items-center rounded-md px-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                    Limpiar filtros
                </button>
            )}
        </div>
    );
}

export { RANGOS_STOCK };
