import { Loader, Search, X } from 'lucide-react';
import { useState } from 'react';

interface Entrega {
    id: number;
    numero_entrega: string;
    estado: string;
    chofer?: { name: string };
    vehiculo?: { placa: string };
}

interface EntregaSearchSelectorProps {
    value: string | number | null;
    onValueChange: (value: string | number | null) => void;
    placeholder?: string;
}

export default function EntregaSearchSelector({
    value,
    onValueChange,
    placeholder = 'Busca por ID, chofer, vehículo, estado...',
}: EntregaSearchSelectorProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [entregas, setEntregas] = useState<Entrega[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const [selectedEntrega, setSelectedEntrega] = useState<Entrega | null>(null);

    const buscarEntregas = async () => {
        if (!searchTerm.trim()) {
            setEntregas([]);
            return;
        }

        setIsLoading(true);
        try {
            const response = await fetch(`/logistica/entregas/search?q=${encodeURIComponent(searchTerm)}`, {
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
            });

            if (!response.ok) {
                throw new Error('Error en búsqueda de entregas');
            }

            const data = await response.json();
            const resultados = data.data || [];
            setEntregas(resultados);

            // ✅ NUEVO (2026-08-26): Auto-seleccionar si hay un único resultado
            if (resultados.length === 1) {
                setSelectedEntrega(resultados[0]);
                onValueChange(resultados[0].id);
                setSearchTerm('');
                setEntregas([]);
                setIsOpen(false);
            } else {
                // Varios resultados: lista para elegir; ninguno: aviso "sin resultados"
                setIsOpen(true);
            }
        } catch (error) {
            console.error('Error buscando entregas:', error);
            setEntregas([]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSelectEntrega = (entrega: Entrega) => {
        setSelectedEntrega(entrega);
        onValueChange(entrega.id);
        setIsOpen(false);
        setSearchTerm('');
        setEntregas([]);
    };

    const handleClear = () => {
        setSelectedEntrega(null);
        onValueChange(null);
        setSearchTerm('');
        setEntregas([]);
    };

    return (
        <div className="space-y-2">
            {/* Buscador (botones type="button": dentro de un formulario no deben enviarlo) */}
            <div className="flex gap-1">
                <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            buscarEntregas();
                        }
                    }}
                    placeholder={placeholder}
                    className="h-9 min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400"
                />
                <button
                    type="button"
                    onClick={buscarEntregas}
                    disabled={isLoading}
                    title="Buscar entrega"
                    aria-label="Buscar entrega"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white transition-colors hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-400"
                >
                    {isLoading ? <Loader className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                </button>
            </div>

            {/* Entrega seleccionada */}
            {selectedEntrega && (
                <div className="flex items-center justify-between gap-2 rounded-md bg-blue-50 px-2.5 py-1.5 ring-1 ring-blue-200 ring-inset dark:bg-blue-950/40 dark:ring-blue-900">
                    <div className="min-w-0 text-xs">
                        <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">#{selectedEntrega.id}</span>
                        <span className="ml-1.5 text-slate-600 dark:text-slate-300">{selectedEntrega.estado || 'N/A'}</span>
                        <span className="block truncate text-slate-500 dark:text-slate-400">
                            {selectedEntrega.chofer?.name || 'Sin chofer'} · {selectedEntrega.vehiculo?.placa || 'Sin vehículo'}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={handleClear}
                        title="Quitar entrega"
                        aria-label="Quitar entrega"
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-blue-600 hover:bg-blue-100 dark:text-blue-300 dark:hover:bg-blue-900/50"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            )}

            {/* Resultados de búsqueda */}
            {isOpen && entregas.length > 0 && (
                <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-md border border-blue-200 bg-white dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900">
                    {entregas.map((entrega) => (
                        <button
                            type="button"
                            key={entrega.id}
                            onClick={() => handleSelectEntrega(entrega)}
                            className="flex w-full items-center gap-2 px-2.5 py-2 text-left text-xs transition-colors hover:bg-blue-50/70 dark:hover:bg-blue-950/30"
                        >
                            <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">#{entrega.id}</span>
                            <span className="text-slate-700 dark:text-slate-200">{entrega.estado || 'N/A'}</span>
                            <span className="ml-auto truncate text-slate-500 dark:text-slate-400">
                                {entrega.chofer?.name || 'Sin chofer'} · {entrega.vehiculo?.placa || 'Sin vehículo'}
                            </span>
                        </button>
                    ))}
                </div>
            )}

            {/* Sin resultados */}
            {isOpen && entregas.length === 0 && searchTerm && !isLoading && (
                <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
                    No se encontraron entregas con esa búsqueda
                </p>
            )}
        </div>
    );
}
