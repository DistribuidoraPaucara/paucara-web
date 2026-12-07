import { Loader2, Search, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';

interface DynamicSearchSelectProps<T> {
    label: string;
    placeholder: string;
    selectedItem: T | null;
    items: T[];
    isLoading: boolean;
    searchValue: string;
    onSearch: (query: string) => void;
    onSelect: (item: T) => void;
    onClear: () => void;
    renderItem: (item: T) => React.ReactNode;
    getItemId: (item: T) => string | number;
    getDisplayValue: (item: T) => string;
}

/**
 * Campo de búsqueda con lista desplegable. Todos los botones son type="button"
 * para que no envíen el formulario que lo contiene.
 */
export default function DynamicSearchSelect<T>({
    label,
    placeholder,
    selectedItem,
    items,
    isLoading,
    searchValue,
    onSearch,
    onSelect,
    onClear,
    renderItem,
    getItemId,
    getDisplayValue,
}: DynamicSearchSelectProps<T>) {
    const [abierto, setAbierto] = useState(false);
    const [activo, setActivo] = useState(0);
    const contenedorRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const fuera = (e: MouseEvent) => {
            if (contenedorRef.current && !contenedorRef.current.contains(e.target as Node)) setAbierto(false);
        };
        document.addEventListener('mousedown', fuera);
        return () => document.removeEventListener('mousedown', fuera);
    }, []);

    useEffect(() => setActivo(0), [items]);

    const elegir = (item: T) => {
        onSelect(item);
        setAbierto(false);
    };

    const limpiar = () => {
        onClear();
        setTimeout(() => inputRef.current?.focus(), 0);
    };

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setAbierto(true);
            setActivo((i) => Math.min(i + 1, items.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActivo((i) => Math.max(i - 1, 0));
        } else if (e.key === 'Enter') {
            // Enter elige la opción resaltada y nunca envía el formulario
            e.preventDefault();
            if (abierto && items[activo]) elegir(items[activo]);
        } else if (e.key === 'Escape') {
            setAbierto(false);
        }
    };

    return (
        <div className="relative" ref={contenedorRef}>
            <label className="mb-1 block text-[13px] font-medium text-slate-600 dark:text-slate-300">{label}</label>

            {selectedItem ? (
                <div className="flex h-9 items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 pr-1 pl-3 dark:border-slate-700 dark:bg-slate-800/60">
                    <span className="truncate text-sm text-slate-900 dark:text-slate-100" title={getDisplayValue(selectedItem)}>
                        {getDisplayValue(selectedItem)}
                    </span>
                    <button
                        type="button"
                        onClick={limpiar}
                        title="Quitar"
                        className="rounded p-1 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            ) : (
                <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                        ref={inputRef}
                        type="text"
                        placeholder={placeholder}
                        value={searchValue}
                        onChange={(e) => {
                            onSearch(e.target.value);
                            setAbierto(true);
                        }}
                        onFocus={() => setAbierto(true)}
                        onKeyDown={onKeyDown}
                        className="h-9 w-full rounded-md border border-slate-200 bg-white pr-8 pl-8 text-sm! text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    {isLoading ? (
                        <Loader2 className="absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />
                    ) : (
                        searchValue && (
                            <button
                                type="button"
                                onClick={() => {
                                    onSearch('');
                                    inputRef.current?.focus();
                                }}
                                title="Borrar búsqueda"
                                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )
                    )}
                </div>
            )}

            {!selectedItem && abierto && items.length > 0 && (
                <div className="absolute top-full right-0 left-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                    {items.map((item, i) => (
                        <button
                            type="button"
                            key={getItemId(item)}
                            onMouseDown={(e) => e.preventDefault()}
                            onMouseEnter={() => setActivo(i)}
                            onClick={() => elegir(item)}
                            className={`block w-full px-3 py-2 text-left text-sm text-slate-800 dark:text-slate-200 ${
                                i === activo ? 'bg-slate-100 dark:bg-slate-800' : ''
                            }`}
                        >
                            {renderItem(item)}
                        </button>
                    ))}
                </div>
            )}

            {!selectedItem && abierto && items.length === 0 && !isLoading && searchValue.trim().length > 0 && (
                <div className="absolute top-full right-0 left-0 z-30 mt-1 rounded-md border border-slate-200 bg-white px-3 py-2.5 text-[13px] text-slate-500 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                    Sin resultados para “{searchValue}”
                </div>
            )}
        </div>
    );
}
