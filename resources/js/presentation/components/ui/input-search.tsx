import React, { useState, useEffect, useRef } from 'react';
import { AlertCircle, Search, Camera, X, Plus, ScanBarcode } from 'lucide-react';
import { Kbd } from '@/presentation/components/ui/kbd';

interface SearchOption {
    value: string | number;
    label: string;
    description?: string;
    codigos_barras?: string;
    precio_base?: number;
    stock_total?: number;
}

interface InputSearchProps {
    id?: string;
    label?: string;
    value: string | number | null;
    onChange: (value: string | number | null, option?: SearchOption) => void;
    onSearch: (query: string) => Promise<SearchOption[]>;
    placeholder?: string;
    emptyText?: string;
    error?: string;
    disabled?: boolean;
    required?: boolean;
    className?: string;
    allowScanner?: boolean;
    scannerLabel?: string;
    showCreateButton?: boolean;
    onCreateClick?: (searchQuery: string) => void;
    createButtonText?: string;
    showCreateIconButton?: boolean;
    createIconButtonTitle?: string;
    displayValue?: string; // Texto a mostrar cuando el valor cambia desde el exterior
    showSearchButton?: boolean; // Mostrar botón de búsqueda manual
    onSearchButtonClick?: (query: string) => void; // Callback cuando se hace click en el botón de búsqueda
    isSelected?: boolean; // Indicar si hay una selección válida (para cambiar color del input a verde)
    compact?: boolean; // Versión compacta del estado "sin resultados" (mensaje y botón más pequeños)
    openOnFocus?: boolean; // Al enfocar con el campo vacío, llama a onSearch('') y muestra las sugerencias iniciales
    atajo?: string; // Tecla que lleva a este campo (solo se muestra)
    // Uso con teclado: resalta el primer resultado para elegirlo con Enter, y se llama al confirmar (para pasar al siguiente campo)
    onConfirmar?: () => void;
}

export default function InputSearch({
    id,
    label,
    value,
    onChange,
    onSearch,
    placeholder = "Escribir para buscar...",
    emptyText = "No se encontraron resultados",
    error,
    disabled = false,
    required = false,
    className = "",
    allowScanner = false,
    scannerLabel = "Escanear código",
    showCreateButton = false,
    onCreateClick,
    createButtonText = "Crear nuevo",
    showCreateIconButton = false,
    createIconButtonTitle = "Crear nuevo elemento",
    displayValue,
    showSearchButton = false,
    onSearchButtonClick,
    isSelected = false,
    compact = false,
    openOnFocus = false,
    atajo,
    onConfirmar,
}: InputSearchProps) {
    const [query, setQuery] = useState('');
    const [options, setOptions] = useState<SearchOption[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [selectedOption, setSelectedOption] = useState<SearchOption | null>(null);
    const [selectedIndex, setSelectedIndex] = useState(-1);
    const [showScanner, setShowScanner] = useState(false);
    const [scannerError, setScannerError] = useState<string | null>(null);

    // Ref para controlar si el usuario está escribiendo activamente
    const isUserTypingRef = useRef(false);
    const lastValueRef = useRef(value);
    // Texto actual y texto al que pertenecen los resultados mostrados: Enter no debe elegir de una lista anterior
    const queryRef = useRef(query);
    const resultadosDeRef = useRef<string | null>(null);
    // Enter pulsado antes de que lleguen los resultados
    const enterPendienteRef = useRef(false);
    useEffect(() => {
        queryRef.current = query;
    }, [query]);

    const dropdownRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);

    // Debounce de búsqueda - Versión simplificada para evitar bucles infinitos
    useEffect(() => {
        // ✅ CORREGIDO (2026-03-03): No buscar si ya hay una opción seleccionada y el query coincide
        // Esto evita que se muestren sugerencias cuando el usuario ya seleccionó algo
        if (selectedOption && selectedOption.label === query) {
            setOptions([]);
            setIsOpen(false);
            return;
        }

        // Solo buscar si query tiene al menos 2 caracteres
        if (!query || query.length < 2) {
            setOptions([]);
            setIsOpen(false);
            return;
        }

        const timeout = setTimeout(async () => {
            setLoading(true);
            try {
                const results = await onSearch(query);
                if (queryRef.current !== query) return; // Respuesta de un texto anterior
                resultadosDeRef.current = query;
                setOptions(results);
                // Enter ya pulsado y un solo resultado: se elige sin más
                const elegirUnico = enterPendienteRef.current && results.length === 1;
                enterPendienteRef.current = false;
                if (elegirUnico) {
                    handleSelectOption(results[0]);
                    onConfirmar?.();
                    return;
                }
                setIsOpen(results.length > 0 || (query.length >= 2 && showCreateButton && !!onCreateClick));
                setSelectedIndex(onConfirmar ? 0 : -1); // Con teclado, el primero queda listo para Enter
            } catch (error) {
                console.error('Error en búsqueda:', error);
                setOptions([]);
                setIsOpen(false);
            } finally {
                setLoading(false);
            }
        }, 300);

        return () => clearTimeout(timeout);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [query, selectedOption?.label]); // Agregado selectedOption para verificar si hay selección

    // Mantener a la vista el resultado resaltado
    useEffect(() => {
        if (isOpen && selectedIndex >= 0) dropdownRef.current?.querySelector(`[data-indice="${selectedIndex}"]`)?.scrollIntoView({ block: 'nearest' });
    }, [selectedIndex, isOpen]);

    // Cerrar dropdown al hacer click fuera
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Actualizar valor seleccionado cuando cambia el value (solo desde el exterior)
    useEffect(() => {
        /* console.log('🔄 InputSearch useEffect - value:', value, 'displayValue:', displayValue, 'isUserTyping:', isUserTypingRef.current);
        console.log('📊 selectedOption actual:', selectedOption); */

        // Si hay displayValue y el query actual no coincide, forzar actualización
        if (displayValue && query !== displayValue && !isUserTypingRef.current) {
            // console.log('✅ Actualizando con displayValue:', displayValue);
            setQuery(displayValue);
            setSelectedOption({
                value: value || '',
                label: displayValue,
                description: ''
            });
            lastValueRef.current = value;
            return;
        }

        // Solo actualizar si el valor cambió desde el exterior (no por la escritura del usuario)
        if (value !== lastValueRef.current && !isUserTypingRef.current) {
            lastValueRef.current = value;

            if (value && value !== selectedOption?.value) {
                // Si se proporciona displayValue, usarlo directamente
                if (displayValue) {
                    // console.log('✅ Usando displayValue:', displayValue);
                    setQuery(displayValue);
                    setSelectedOption({
                        value: value,
                        label: displayValue,
                        description: ''
                    });
                } else {
                    // Buscar la opción correspondiente en las opciones actuales
                    const found = options.find(opt => opt.value === value);
                    if (found) {
                        setSelectedOption(found);
                        setQuery(found.label);
                    } else {
                        // Si no se encuentra, limpiar la selección pero mantener el query
                        setSelectedOption(null);
                    }
                }
            } else if (!value) {
                setSelectedOption(null);
                setQuery('');
            }
        } else {
            lastValueRef.current = value;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, selectedOption?.value, displayValue, query]); // Agregar query a las dependencias

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newQuery = e.target.value;
        isUserTypingRef.current = true;
        enterPendienteRef.current = false;
        setQuery(newQuery);

        // Si se borra el input, limpiar la selección
        if (!newQuery) {
            setSelectedOption(null);
            onChange(null);
        } else {
            // Si el usuario está escribiendo pero no hay selección válida, mostrar que debe seleccionar de la lista
            if (!selectedOption || selectedOption.label !== newQuery) {
                setSelectedOption(null);
            }
            // ✅ IMPORTANTE: Llamar onChange con el texto que el usuario está escribiendo
            // Esto asegura que el valor se guarde en el form state incluso si no selecciona de la lista
            onChange(newQuery);
        }

        // Resetear el flag después de un pequeño delay
        setTimeout(() => {
            isUserTypingRef.current = false;
        }, 100);
    };

    // Al enfocar: si hay texto (≥2) reabre los resultados actuales; si está vacío y openOnFocus,
    // carga las sugerencias iniciales y las muestra
    const handleFocus = async () => {
        if (selectedOption && selectedOption.label === query) return; // Ya hay uno elegido: no hay nada que sugerir
        if (query.length >= 2) {
            if (options.length > 0 || (showCreateButton && !!onCreateClick)) setIsOpen(true);
            return;
        }
        if (!openOnFocus || disabled || selectedOption) return;

        setLoading(true);
        try {
            const results = await onSearch('');
            if (queryRef.current !== '') return; // Se escribió (o se cargó un valor) mientras tanto
            resultadosDeRef.current = '';
            setOptions(results);
            setIsOpen(results.length > 0);
            setSelectedIndex(-1);
        } catch (error) {
            console.error('Error cargando sugerencias iniciales:', error);
            setOptions([]);
            setIsOpen(false);
        } finally {
            setLoading(false);
        }
    };

    const handleSelectOption = (option: SearchOption) => {
        isUserTypingRef.current = false; // No es escritura del usuario
        setSelectedOption(option);
        setQuery(option.label);
        setIsOpen(false);
        setSelectedIndex(-1);
        onChange(option.value, option);
    };

    const handleClear = () => {
        isUserTypingRef.current = false; // No es escritura del usuario
        setQuery('');
        setSelectedOption(null);
        setIsOpen(false);
        onChange(null);
        inputRef.current?.focus();
    };

    // Funcionalidad del scanner
    const startScanner = async () => {
        try {
            setScannerError(null);
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: 'environment',
                    width: { ideal: 1280 },
                    height: { ideal: 720 }
                }
            });

            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                videoRef.current.play();
            }
            setShowScanner(true);

            // Aquí podrías integrar una librería de detección de códigos de barras
            // Por ejemplo, @zxing/library o similar

        } catch (error) {
            console.error('Error accediendo a la cámara:', error);
            setScannerError('No se puede acceder a la cámara');
        }
    };

    const stopScanner = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        setShowScanner(false);
        setScannerError(null);
    };

    const handleScanResult = (code: string) => {
        isUserTypingRef.current = false; // No es escritura del usuario
        setQuery(code);
        stopScanner();
        // El useEffect se encargará de la búsqueda cuando query cambie
    };

    const handleSearchButtonClick = async () => {
        if (!query || query.length < 2) {
            console.warn('La búsqueda requiere al menos 2 caracteres');
            return;
        }

        // Si hay un callback personalizado, usarlo
        if (onSearchButtonClick) {
            onSearchButtonClick(query);
            return;
        }

        // Sino, dispara la búsqueda directa
        setLoading(true);
        try {
            const results = await onSearch(query);
            resultadosDeRef.current = query;
            setOptions(results);
            setIsOpen(results.length > 0 || (query.length >= 2 && showCreateButton && !!onCreateClick));
            setSelectedIndex(onConfirmar ? 0 : -1);
        } catch (error) {
            console.error('Error en búsqueda:', error);
            setOptions([]);
            setIsOpen(false);
        } finally {
            setLoading(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.ctrlKey || e.metaKey) return; // Ctrl+Enter es "guardar", no elegir

        if (onConfirmar && e.key === 'Enter') {
            e.preventDefault();
            if (e.repeat) return;
            if (selectedOption && selectedOption.label === query) {
                onConfirmar(); // Ya estaba elegido: seguir
            } else if (resultadosDeRef.current !== query) {
                enterPendienteRef.current = query.length >= 2; // Los resultados de este texto aún no llegan
            } else if (!isOpen) {
                setIsOpen(options.length > 0 || (query.length >= 2 && showCreateButton && !!onCreateClick));
            } else if (options[selectedIndex]) {
                handleSelectOption(options[selectedIndex]);
                onConfirmar();
            } else if (options.length === 0 && showCreateButton && onCreateClick && query.length >= 2) {
                setIsOpen(false);
                onCreateClick(query);
            }
            return;
        }
        if (e.key === 'Escape' && isOpen) {
            e.stopPropagation();
            setIsOpen(false);
            return;
        }
        if (!isOpen || options.length === 0) return;

        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setSelectedIndex(prev => prev < options.length - 1 ? prev + 1 : 0);
                break;
            case 'ArrowUp':
                e.preventDefault();
                setSelectedIndex(prev => prev > 0 ? prev - 1 : options.length - 1);
                break;
            case 'Enter':
                e.preventDefault();
                if (selectedIndex >= 0 && selectedIndex < options.length) {
                    handleSelectOption(options[selectedIndex]);
                }
                break;
        }
    };

    return (
        <div className={`relative ${className}`}>
            <div className="relative" ref={dropdownRef}>
                <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <Search className="h-4 w-4 text-muted-foreground" />
                    </div>

                    {label && (
                        <label
                            htmlFor={id}
                            className={`absolute left-9 transition-all duration-200 pointer-events-none ${query || isOpen
                                ? 'top-[-6px] text-xs font-medium text-blue-600 dark:text-blue-400'
                                : 'top-1/2 -translate-y-1/2 text-base text-muted-foreground'
                                }`}
                        >
                            {label} {required && <span className="text-destructive">*</span>}
                            {atajo && <Kbd className="ml-1">{atajo}</Kbd>}
                        </label>
                    )}

                    <input
                        ref={inputRef}
                        id={id}
                        type="text"
                        value={query}
                        onChange={handleInputChange}
                        onKeyDown={handleKeyDown}
                        onFocus={handleFocus}
                        placeholder={!label ? placeholder : ''}
                        disabled={disabled}
                        autoComplete="off" // ✅ Desabilita autocompletado del navegador
                        aria-invalid={!!error}
                        className={`
                            border-input placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground
                            flex h-9 w-full min-w-0 rounded-md border bg-transparent pl-9 pr-9 text-base shadow-xs
                            transition-[color,box-shadow] outline-none
                            focus-visible:border-blue-500 focus-visible:ring-blue-500/20 focus-visible:ring-[3px] dark:focus-visible:border-blue-400
                            disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50
                            md:text-sm
                            aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive
                            ${label ? 'pt-2' : ''}
                            ${isSelected ? 'border-emerald-500 dark:border-emerald-500/70' : ''}
                        `}
                    />

                    <div className="absolute inset-y-0 right-0 pr-3 flex items-center space-x-1">
                        {showSearchButton && query && query.length >= 2 && (
                            <button
                                type="button"
                                onClick={handleSearchButtonClick}
                                disabled={disabled || loading}
                                className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-accent rounded transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                                title="Buscar"
                            >
                                <Search className="h-4 w-4" />
                            </button>
                        )}

                        {showCreateIconButton && onCreateClick && (
                            <button
                                type="button"
                                onClick={() => onCreateClick(query)}
                                disabled={disabled}
                                className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-accent rounded transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                                title={createIconButtonTitle}
                            >
                                <Plus className="h-4 w-4" />
                            </button>
                        )}

                        {allowScanner && (
                            <button
                                type="button"
                                onClick={startScanner}
                                disabled={disabled}
                                className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-accent rounded transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                                title={scannerLabel}
                            >
                                <Camera className="h-4 w-4" />
                            </button>
                        )}

                        {query && (
                            <button
                                type="button"
                                onClick={handleClear}
                                disabled={disabled}
                                className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        )}

                        {loading && (
                            <div className="animate-spin rounded-full h-4 w-4 border-2 border-blue-600 border-t-transparent dark:border-blue-400"></div>
                        )}
                    </div>
                </div>

                {/* Dropdown de opciones mejorado */}
                {isOpen && (
                    <div className="absolute z-[2147483647] mt-1 w-full bg-background shadow-lg border border-blue-200 dark:border-slate-700 rounded-lg overflow-hidden transform transition-all duration-200 ease-out">
                        {/* Header del dropdown */}
                        <div className="px-3 py-1.5 bg-blue-50/80 border-b border-blue-100 dark:bg-[#0e1620] dark:border-slate-800">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center space-x-1.5">
                                    <Search className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                                    <span className="text-xs font-medium text-foreground">
                                        Resultados
                                    </span>
                                </div>
                                <span className="text-xs font-mono font-semibold tabular-nums text-blue-700 bg-white ring-1 ring-blue-200 px-1.5 py-0.5 rounded dark:bg-slate-900 dark:text-blue-300 dark:ring-blue-900">
                                    {options.length}
                                </span>
                            </div>
                        </div>

                        {/* Contenedor de resultados con scroll mejorado */}
                        <div className="max-h-80 overflow-y-auto">
                            {options.length === 0 && !loading ? (
                                <div className={compact ? 'px-3 py-2 text-center' : 'px-4 py-4 text-center'}>
                                    {/* Banner de advertencia si hay búsqueda pero sin resultados */}
                                    {query.length >= 2 && showCreateButton && onCreateClick && (
                                        <div
                                            className={
                                                compact
                                                    ? 'mb-2 px-2 py-1.5 bg-amber-50 border-l-2 border-amber-500 rounded-r dark:bg-amber-950/30'
                                                    : 'mb-3 p-2.5 bg-amber-50 border-l-4 border-amber-500 rounded-r dark:bg-amber-950/30'
                                            }
                                        >
                                            <div className="flex items-start space-x-2">
                                                {!compact && <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />}
                                                <div className="flex-1 text-left">
                                                    <p className={`${compact ? 'text-[11px]' : 'text-xs'} font-semibold text-foreground truncate`}>
                                                        No encontramos "{query}"
                                                    </p>
                                                    <p className={`${compact ? 'text-[10px]' : 'text-xs'} text-muted-foreground mt-0.5`}>
                                                        {onConfirmar ? 'Presiona Enter o usa el botón para crearlo.' : 'Puedes crearlo con el botón de abajo.'}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                    {!compact && (
                                        <div className="w-10 h-10 mx-auto mb-2 bg-blue-50 rounded-lg flex items-center justify-center dark:bg-blue-950/40">
                                            <Search className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                                        </div>
                                    )}
                                    {/* En modo compacto, el banner ya dice que no hubo resultados: no repetir el texto genérico */}
                                    {!(compact && query.length >= 2 && showCreateButton && onCreateClick) && (
                                        <>
                                            <p className={`${compact ? 'text-[11px]' : 'text-xs'} text-foreground font-medium`}>
                                                {emptyText}
                                            </p>
                                            <p className={`${compact ? 'text-[10px]' : 'text-xs'} text-muted-foreground mt-0.5`}>
                                                Intenta con otros términos
                                            </p>
                                        </>
                                    )}

                                    {/* Botón para crear nuevo elemento */}
                                    {showCreateButton && query.length >= 2 && onCreateClick && (
                                        <div className={compact ? 'mt-2 pt-2 border-t border-border' : 'mt-3 pt-3 border-t border-border'}>
                                            <button
                                                type="button"
                                                onClick={() => onCreateClick(query)}
                                                className={`w-full inline-flex items-center justify-center gap-1 font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 rounded-md transition-colors duration-150 ${compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'}`}
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                {createButtonText}
                                            </button>
                                            {!compact && (
                                                <p className="text-xs text-muted-foreground mt-2 text-center">
                                                    Crear elemento con este nombre
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="divide-y divide-border">
                                    {options.map((option, index) => (
                                        <button
                                            key={`${option.value}-${index}`}
                                            type="button"
                                            data-indice={index}
                                            onClick={() => handleSelectOption(option)}
                                            className={`w-full text-left px-3 py-2 transition-colors duration-150 group ${selectedIndex === index
                                                ? 'bg-blue-50 border-l-2 border-blue-500 dark:bg-blue-950/40'
                                                : 'hover:bg-blue-50/60 dark:hover:bg-blue-950/20'
                                                }`}
                                        >
                                            <div className="flex items-start justify-between space-x-2">
                                                {/* Información principal del producto */}
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center space-x-1.5">
                                                        <h4 className="text-xs font-semibold text-foreground truncate group-hover:text-blue-700 dark:group-hover:text-blue-300 transition-colors">
                                                            {option.label}
                                                        </h4>
                                                        {option.codigos_barras && (
                                                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs font-mono font-medium bg-blue-50 text-blue-700 ring-1 ring-blue-200 whitespace-nowrap dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-900">
                                                                <ScanBarcode className="h-3 w-3" />
                                                                {option.codigos_barras}
                                                            </span>
                                                        )}
                                                    </div>

                                                    {option.description && (
                                                        <p className="text-xs text-muted-foreground leading-tight line-clamp-1">
                                                            {option.description}
                                                        </p>
                                                    )}

                                                    {/* Información adicional en fila */}
                                                    <div className="flex items-center space-x-3 text-xs mt-0.5">
                                                        {option.precio_base !== undefined && option.precio_base > 0 && (
                                                            <div className="flex items-center space-x-1">
                                                                <span className="text-muted-foreground">Precio:</span>
                                                                <span className="font-semibold text-foreground">
                                                                    Bs. {option.precio_base.toLocaleString('es-BO', { minimumFractionDigits: 2 })}
                                                                </span>
                                                            </div>
                                                        )}

                                                        {option.stock_total !== undefined && (
                                                            <div className="flex items-center space-x-1">
                                                                <span className="text-muted-foreground">Stock:</span>
                                                                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-mono font-medium tabular-nums ring-1 ring-inset ${option.stock_total > 10
                                                                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/40 dark:text-emerald-300'
                                                                    : option.stock_total > 0
                                                                        ? 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/40 dark:text-amber-300'
                                                                        : 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/40 dark:text-rose-300'
                                                                    }`}>
                                                                    <span className={`h-1.5 w-1.5 rounded-full ${option.stock_total > 10 ? 'bg-emerald-500' : option.stock_total > 0 ? 'bg-amber-500' : 'bg-rose-500'}`} />
                                                                    {option.stock_total}
                                                                </span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Indicador de selección */}
                                                <div className={`flex-shrink-0 transition-opacity ${selectedIndex === index ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                                                    }`}>
                                                    <div className={`w-5 h-5 rounded-full flex items-center justify-center ${selectedIndex === index
                                                        ? 'bg-blue-600 dark:bg-blue-500'
                                                        : 'bg-muted'
                                                        }`}>
                                                        {selectedIndex === index && (
                                                            <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                                            </svg>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Footer con información adicional */}
                        {options.length > 0 && (
                            <div className="px-3 py-1 bg-slate-50 border-t border-border dark:bg-slate-900/60">
                                <div className="flex items-center justify-between text-xs text-muted-foreground">
                                    <span>Enter o click para seleccionar</span>
                                    <span>↑↓ navegar</span>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {error && (
                <p className="mt-0.5 text-xs text-destructive">{error}</p>
            )}

            {/* Modal del scanner */}
            {showScanner && (
                <div className="fixed inset-0 z-[2147483646] flex items-center justify-center bg-black/75">
                    <div className="bg-background rounded-lg p-6 w-full max-w-md mx-4 border border-border">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-semibold text-foreground">
                                {scannerLabel}
                            </h3>
                            <button
                                onClick={stopScanner}
                                className="text-muted-foreground hover:text-foreground transition-colors"
                            >
                                <X className="h-6 w-6" />
                            </button>
                        </div>

                        {scannerError ? (
                            <div className="text-center py-8">
                                <p className="text-destructive mb-4">{scannerError}</p>
                                <button
                                    onClick={stopScanner}
                                    className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
                                >
                                    Cerrar
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <div className="aspect-video bg-black rounded-lg overflow-hidden">
                                    <video
                                        ref={videoRef}
                                        className="w-full h-full object-cover"
                                        autoPlay
                                        muted
                                        playsInline
                                    />
                                </div>

                                <div className="text-center">
                                    <p className="text-sm text-muted-foreground mb-4">
                                        Apunta la cámara hacia el código de barras
                                    </p>

                                    {/* Input manual para código */}
                                    <div className="space-y-2">
                                        <input
                                            type="text"
                                            placeholder="O ingresa el código manualmente"
                                            className="w-full px-3 py-2 border border-border rounded-md bg-background text-foreground"
                                            autoComplete="off" // ✅ Desabilita autocompletado del navegador
                                            onKeyPress={(e) => {
                                                if (e.key === 'Enter') {
                                                    const target = e.target as HTMLInputElement;
                                                    if (target.value.trim()) {
                                                        handleScanResult(target.value.trim());
                                                    }
                                                }
                                            }}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            Presiona Enter después de escribir el código
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
