// Components: SearchSelect - Componente de select con búsqueda reutilizable
import { useState, useRef, useEffect, useId, useMemo } from 'react';
import { Input } from '@/presentation/components/ui/input';
import { Button } from '@/presentation/components/ui/button';
import { Kbd } from '@/presentation/components/ui/kbd';

export interface SelectOption {
  value: string | number;
  label: string;
  description?: string;
  disabled?: boolean;
}

// Comparar sin distinguir mayúsculas ni acentos
const normalizar = (texto?: string) => (texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

interface SearchSelectProps {
  id?: string;
  label?: string;
  placeholder?: string;
  value: string | number | '';
  options: SelectOption[];
  onChange: (value: string | number | '') => void;
  onSearch?: (query: string) => void;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  emptyText?: string;
  searchPlaceholder?: string;
  className?: string;
  renderOption?: (option: SelectOption, isSelected: boolean) => React.ReactNode;
  allowClear?: boolean;
  loading?: boolean;
  maxHeight?: number;
  atajo?: string; // Tecla que lleva a este campo (solo se muestra)
}

export default function SearchSelect({
  id,
  label,
  placeholder = "Seleccione una opción",
  value,
  options = [],
  onChange,
  onSearch,
  disabled = false,
  required = false,
  error,
  emptyText = "No se encontraron opciones",
  searchPlaceholder = "Buscar...",
  className = "",
  renderOption,
  allowClear = true,
  loading = false,
  maxHeight = 200,
  atajo
}: SearchSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const listaId = useId();
  // Opción resaltada con el teclado (-1 = ninguna)
  const [activo, setActivo] = useState(-1);

  // Filtrar opciones basado en la búsqueda
  // IMPORTANTE: Si onSearch está presente, el servidor ya filtra las opciones
  // No hacer filtrado local para evitar duplicar la lógica
  const filteredOptions = useMemo(() => {
    // Si hay búsqueda en servidor, NO filtrar localmente
    if (onSearch) {
      return options;
    }

    // Filtrado local solo si NO hay búsqueda en servidor
    if (!searchQuery.trim()) {
      return options;
    }

    const query = normalizar(searchQuery.trim());
    return options.filter(option =>
      normalizar(option.label).includes(query) ||
      normalizar(option.description).includes(query)
    );
  }, [options, searchQuery, onSearch]);

  // Encontrar la opción seleccionada
  const selectedOption = useMemo(() => {
    const found = options.find(option => String(option.value) === String(value));
    return found;
  }, [options, value]);

  // Cerrar dropdown al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setSearchQuery('');
      }
    };

    // Usar mousedown para detectar clicks más rápidamente
    document.addEventListener('mousedown', handleClickOutside);
    // También agregar touchstart para dispositivos móviles
    document.addEventListener('touchstart', handleClickOutside as EventListener);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside as EventListener);
    };
  }, []);

  // Manejar búsqueda externa (para casos de búsqueda en servidor)
  useEffect(() => {
    if (onSearch && searchQuery) {
      const timeoutId = setTimeout(() => {
        onSearch(searchQuery);
      }, 300); // Debounce de 300ms

      return () => clearTimeout(timeoutId);
    }
  }, [searchQuery, onSearch]);

  // Enfocar input cuando se abre el dropdown (cursor al final: puede abrirse ya con una letra escrita)
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.setSelectionRange(inputRef.current.value.length, inputRef.current.value.length);
    }
  }, [isOpen]);

  // Mantener a la vista la opción resaltada
  useEffect(() => {
    if (isOpen) listaRef.current?.querySelector('[data-activo="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [activo, isOpen]);

  const abrir = (textoInicial = '') => {
    if (disabled) return;
    setSearchQuery(textoInicial);
    const seleccionada = options.findIndex(option => String(option.value) === String(value));
    // Con búsqueda en servidor la lista aún es la anterior al escribir: no se resalta nada
    if (textoInicial) setActivo(onSearch ? -1 : 0);
    else setActivo(seleccionada >= 0 ? seleccionada : options.findIndex(option => !option.disabled));
    setIsOpen(true);
  };

  // Cerrar y dejar el cursor en el campo, para seguir con el teclado
  const cerrar = () => {
    setIsOpen(false);
    setSearchQuery('');
    triggerRef.current?.focus();
  };

  const handleToggle = () => {
    if (isOpen) cerrar();
    else abrir();
  };

  const mover = (paso: 1 | -1) => {
    const total = filteredOptions.length;
    const inicio = activo < 0 ? (paso > 0 ? -1 : 0) : activo;
    for (let i = 1; i <= total; i++) {
      const siguiente = (inicio + paso * i + total) % total;
      if (!filteredOptions[siguiente].disabled) {
        setActivo(siguiente);
        return;
      }
    }
  };

  const handleSelect = (option: SelectOption) => {
    if (!option.disabled) {
      onChange(option.value);
      cerrar();
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setIsOpen(false);
    setSearchQuery('');
  };

  // Con la lista abierta
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey) return; // Ctrl+Enter es "guardar", no elegir
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cerrar();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      mover(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const elegida = filteredOptions[activo] ?? (filteredOptions.length === 1 ? filteredOptions[0] : undefined);
      if (elegida && !loading && !e.repeat) handleSelect(elegida);
    } else if (e.key === 'Tab') {
      // El foco vuelve al campo y Tab sigue desde ahí
      cerrar();
    }
  };

  // Con la lista cerrada: Enter, espacio, flechas o escribir la abren; Supr quita la selección
  const handleTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget || disabled || isOpen || e.ctrlKey || e.metaKey || e.altKey) return;
    if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      if (!e.repeat) abrir();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && allowClear && selectedOption) {
      e.preventDefault();
      onChange('');
    } else if (e.key.length === 1) {
      e.preventDefault();
      abrir(e.key);
    }
  };

  const defaultRenderOption = (option: SelectOption, isSelected: boolean) => (
    <div className={`flex flex-col py-1.5 px-3 ${isSelected ? 'bg-blue-50 dark:bg-blue-900/20 border-l-2 border-blue-500' : ''}`}>
      <span className="font-medium text-xs text-foreground">{option.label}</span>
      {option.description && (
        <span className="text-xs text-muted-foreground">{option.description}</span>
      )}
    </div>
  );

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      {/* Trigger Button */}
      <div
        ref={triggerRef}
        id={id}
        role="combobox"
        tabIndex={disabled ? -1 : 0}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={isOpen ? listaId : undefined}
        aria-disabled={disabled || undefined}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-label={[label || placeholder, selectedOption?.label].filter(Boolean).join(': ')}
        onKeyDown={handleTriggerKeyDown}
        className={`
          relative flex items-center justify-between w-full px-3 py-2 text-sm border rounded-md cursor-pointer
          transition-colors duration-200 min-h-[36px] outline-none
          focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/20 dark:focus-visible:border-blue-400
          ${disabled
            ? 'bg-muted text-muted-foreground/70 cursor-not-allowed border-border'
            : isOpen
              ? 'border-blue-500 ring-2 ring-blue-500/20 dark:border-blue-400'
              : error
                ? 'border-destructive hover:border-destructive'
                : 'border-input hover:border-blue-300 bg-background dark:hover:border-blue-800'
          }
          ${label ? 'pt-3' : ''}
        `}
        onClick={handleToggle}
      >
        {label && (
          <label
            htmlFor={id}
            className={`absolute left-3 transition-all duration-200 pointer-events-none ${selectedOption || isOpen
                ? 'top-[-6px] text-xs font-medium text-blue-600 dark:text-blue-400'
                : 'top-1/2 -translate-y-1/2 text-sm text-muted-foreground'
              }`}
          >
            {label} {required && <span className="text-destructive">*</span>}
            {atajo && <Kbd className="ml-1">{atajo}</Kbd>}
          </label>
        )}

        <span className={`${label ? 'w-full' : ''} ${selectedOption ? 'text-foreground' : 'text-muted-foreground'}`}>
          {selectedOption ? selectedOption.label : label ? '' : placeholder}
        </span>

        <div className="flex items-center gap-0.5">
          {allowClear && selectedOption && !disabled && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              tabIndex={-1}
              aria-label="Quitar selección"
              className="h-5 w-5 p-0 hover:bg-muted rounded-full"
              onClick={handleClear}
            >
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </Button>
          )}

          <svg
            className={`h-3.5 w-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>

      {/* Dropdown */}
      {isOpen && (
        <>
          <div className="absolute z-50 w-full mt-0.5 bg-popover text-popover-foreground border border-blue-200 rounded-lg shadow-lg dark:border-slate-700">
            {/* Search Input with Close Button */}
            <div className="p-1.5 border-b border-border flex gap-1.5 items-center">
              <Input
                ref={inputRef}
                type="text"
                placeholder={searchPlaceholder}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setActivo(onSearch ? -1 : 0);
                }}
                autoComplete="off"
                aria-controls={listaId}
                aria-activedescendant={activo >= 0 ? `${listaId}-${activo}` : undefined}
                onKeyDown={handleKeyDown}
                className="h-7 text-xs flex-1"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 hover:bg-muted rounded-md flex-shrink-0"
                onClick={cerrar}
                title="Cerrar"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </Button>
            </div>

            {/* Options List */}
            <div
              ref={listaRef}
              id={listaId}
              role="listbox"
              className="overflow-y-auto"
              style={{ maxHeight: `${maxHeight}px` }}
            >
              {loading ? (
                <div className="flex items-center justify-center py-2">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <svg className="animate-spin h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span className="text-xs">Cargando...</span>
                  </div>
                </div>
              ) : filteredOptions.length === 0 ? (
                <div className="py-2 text-center text-muted-foreground text-xs">
                  {emptyText}
                </div>
              ) : (
                filteredOptions.map((option, index) => (
                  <div
                    key={`${option.value}-${index}`}
                    id={`${listaId}-${index}`}
                    role="option"
                    aria-selected={String(option.value) === String(value)}
                    data-activo={index === activo}
                    className={`
                    cursor-pointer transition-colors duration-150
                    ${index === activo ? 'bg-blue-100 dark:bg-blue-700/50' : ''}
                    ${option.disabled
                        ? 'opacity-50 cursor-not-allowed'
                        : 'hover:bg-blue-50/70 dark:hover:bg-blue-950/30'
                      }
                  `}
                    onClick={() => handleSelect(option)}
                  >
                    {renderOption
                      ? renderOption(option, option.value === value)
                      : defaultRenderOption(option, option.value === value)
                    }
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}

      {/* Error Message */}
      {error && (
        <p className="mt-0.5 text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
