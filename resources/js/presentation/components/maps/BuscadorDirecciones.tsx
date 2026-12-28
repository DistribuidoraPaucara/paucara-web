// Buscador de direcciones con sugerencias de Google mientras se escribe.
// Usa Places API (New); si no está habilitada, busca con Geocoding al presionar Enter.
// Los resultados de Google solo se pueden mostrar sobre un mapa de Google.
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { Loader2, MapPin, Search } from 'lucide-react';

export interface DireccionEncontrada {
    lat: number;
    lng: number;
    address: string;
}

interface Opcion {
    id: string;
    titulo: string;
    detalle: string;
    resolver: () => Promise<DireccionEncontrada | null>;
}

interface BuscadorDireccionesProps {
    id?: string;
    /** true cuando el script de Google Maps ya cargó */
    listo: boolean;
    onSelect: (direccion: DireccionEncontrada) => void;
    disabled?: boolean;
    placeholder?: string;
}

const PAIS = 'BO';
const MIN_CARACTERES = 3;
const ESPERA_MS = 350;
// Zona de trabajo: Roboré, Puerto Suárez, Puerto Quijarro, Arroyo Concepción y Corumbá (Brasil).
// Al escribir se busca solo aquí; con Enter se agrega el resto de Bolivia.
const ZONA_TRABAJO = { south: -19.25, west: -60.0, north: -18.1, east: -57.55 };
const PAISES_ZONA = ['bo', 'br'];
const SIN_RESULTADOS = 'No se encontró la dirección. Prueba con otra calle o zona, o marca el punto en el mapa.';

async function buscarConGeocoding(texto: string): Promise<Opcion[]> {
    try {
        const { results } = await new google.maps.Geocoder().geocode({
            address: texto,
            region: PAIS,
            bounds: ZONA_TRABAJO,
            componentRestrictions: { country: PAIS },
        });

        return results
            // Si no reconoce el texto, Google devuelve el país entero
            .filter((r) => !r.types.includes('country'))
            .slice(0, 5)
            .map((r) => ({
                id: r.place_id,
                titulo: r.formatted_address,
                detalle: '',
                resolver: async () => ({
                    lat: r.geometry.location.lat(),
                    lng: r.geometry.location.lng(),
                    address: r.formatted_address,
                }),
            }));
    } catch (error) {
        // Google lanza un error cuando no hay resultados
        if ((error as { code?: string })?.code === 'ZERO_RESULTS') return [];
        throw error;
    }
}

export default function BuscadorDirecciones({
    id,
    listo,
    onSelect,
    disabled = false,
    placeholder = 'Ej: Av. Bolívar, Puerto Suárez',
}: BuscadorDireccionesProps) {
    const listaId = useId();
    const [texto, setTexto] = useState('');
    const [opciones, setOpciones] = useState<Opcion[]>([]);
    const [activa, setActiva] = useState(-1);
    const [abierto, setAbierto] = useState(false);
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Agrupa lo que se escribe y la elección final en una sola sesión de cobro
    const sesion = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
    const placesDisponible = useRef(true);
    // Descarta respuestas de búsquedas anteriores
    const consulta = useRef(0);
    const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    useEffect(
        () => () => {
            clearTimeout(espera.current);
            consulta.current++;
        },
        [],
    );

    const buscarConPlaces = useCallback(
        async (valor: string, alcance: 'zona' | 'bolivia'): Promise<Opcion[]> => {
            const { AutocompleteSuggestion, AutocompleteSessionToken } = (await google.maps.importLibrary(
                'places',
            )) as google.maps.PlacesLibrary;

            sesion.current ??= new AutocompleteSessionToken();

            const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
                input: valor,
                ...(alcance === 'zona'
                    ? { includedRegionCodes: PAISES_ZONA, locationRestriction: ZONA_TRABAJO }
                    : { includedRegionCodes: [PAIS.toLowerCase()], locationBias: ZONA_TRABAJO }),
                language: 'es',
                region: PAIS.toLowerCase(),
                sessionToken: sesion.current,
            });

            const encontradas = suggestions.flatMap(({ placePrediction }) => {
                if (!placePrediction) return [];
                return [
                    {
                        id: placePrediction.placeId,
                        titulo: placePrediction.mainText?.text ?? placePrediction.text.text,
                        detalle: placePrediction.secondaryText?.text ?? '',
                        resolver: async () => {
                            const lugar = placePrediction.toPlace();
                            // Solo se pide la ubicación: más campos pueden subir el costo
                            await lugar.fetchFields({ fields: ['location'] });
                            if (!lugar.location) return null;
                            return {
                                lat: lugar.location.lat(),
                                lng: lugar.location.lng(),
                                address: placePrediction.text.text,
                            };
                        },
                    },
                ];
            });

            // Lo de Corumbá va después de lo de Bolivia
            const esBrasil = (o: Opcion) => /(Brasil|Brazil)$/.test(o.detalle || o.titulo);
            return [...encontradas.filter((o) => !esBrasil(o)), ...encontradas.filter(esBrasil)];
        },
        [],
    );

    const buscar = async (valor: string, explicita: boolean) => {
        clearTimeout(espera.current);
        const actual = ++consulta.current;
        const limpio = valor.trim();

        if (!listo) {
            if (explicita) setError('El mapa todavía se está cargando. Intenta de nuevo en un momento.');
            return;
        }

        setCargando(true);
        setError(null);

        try {
            let encontradas: Opcion[] = [];

            if (placesDisponible.current) {
                try {
                    encontradas = await buscarConPlaces(limpio, 'zona');
                    if (actual !== consulta.current) return;

                    if (explicita || encontradas.length === 0) {
                        const yaEstan = new Set(encontradas.map((o) => o.id));
                        const resto = await buscarConPlaces(limpio, 'bolivia');
                        encontradas = [...encontradas, ...resto.filter((o) => !yaEstan.has(o.id))];
                    }
                } catch (e) {
                    placesDisponible.current = false;
                    console.warn('Sugerencias no disponibles. Revisa que "Places API (New)" esté habilitada en Google Cloud.', e);
                }
            }

            if (actual !== consulta.current) return;

            if (encontradas.length === 0 && explicita) {
                encontradas = await buscarConGeocoding(limpio);
            }

            if (actual !== consulta.current) return;

            setOpciones(encontradas);
            setActiva(-1);
            setAbierto(encontradas.length > 0);
            if (encontradas.length === 0 && explicita) setError(SIN_RESULTADOS);
        } catch (e) {
            if (actual !== consulta.current) return;
            console.error('Error al buscar la dirección:', e);
            setError('No se pudo buscar la dirección. Intenta de nuevo.');
        } finally {
            if (actual === consulta.current) setCargando(false);
        }
    };

    const handleChange = (valor: string) => {
        setTexto(valor);
        setError(null);
        clearTimeout(espera.current);
        consulta.current++;
        setCargando(false);

        if (valor.trim().length < MIN_CARACTERES) {
            setOpciones([]);
            setAbierto(false);
            return;
        }
        if (placesDisponible.current) {
            espera.current = setTimeout(() => buscar(valor, false), ESPERA_MS);
        }
    };

    const elegir = async (opcion: Opcion) => {
        clearTimeout(espera.current);
        const actual = ++consulta.current;
        setAbierto(false);
        setCargando(true);
        setError(null);

        try {
            const direccion = await opcion.resolver();
            if (actual !== consulta.current) return;
            if (!direccion) {
                setError('Esa dirección no tiene ubicación en el mapa. Elige otra.');
                return;
            }
            setTexto(direccion.address);
            setOpciones([]);
            onSelect(direccion);
        } catch (e) {
            if (actual !== consulta.current) return;
            console.error('Error al obtener la ubicación:', e);
            setError('No se pudo obtener la ubicación. Intenta de nuevo.');
        } finally {
            // Cada sesión termina al elegir una dirección
            sesion.current = null;
            if (actual === consulta.current) setCargando(false);
        }
    };

    const buscarAhora = () => {
        if (!texto.trim()) {
            setError('Escribe una dirección');
            return;
        }
        buscar(texto, true);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            // Evita que se envíe el formulario que contiene el mapa
            e.preventDefault();
            if (abierto && opciones[activa]) elegir(opciones[activa]);
            else buscarAhora();
        } else if (e.key === 'Escape' && abierto) {
            e.stopPropagation();
            setAbierto(false);
        } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && opciones.length > 0) {
            e.preventDefault();
            setAbierto(true);
            const paso = e.key === 'ArrowDown' ? 1 : -1;
            setActiva((i) => (i < 0 && paso < 0 ? opciones.length - 1 : (i + paso + opciones.length) % opciones.length));
        }
    };

    return (
        <div className="space-y-2">
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <Input
                        id={id}
                        role="combobox"
                        aria-autocomplete="list"
                        aria-expanded={abierto}
                        aria-controls={listaId}
                        aria-activedescendant={abierto && activa >= 0 ? `${listaId}-${activa}` : undefined}
                        autoComplete="off"
                        placeholder={placeholder}
                        value={texto}
                        onChange={(e) => handleChange(e.target.value)}
                        onKeyDown={handleKeyDown}
                        onFocus={() => opciones.length > 0 && setAbierto(true)}
                        onBlur={() => setAbierto(false)}
                        disabled={disabled}
                    />
                    {abierto && (
                        <ul
                            id={listaId}
                            role="listbox"
                            aria-label="Direcciones encontradas"
                            className="absolute left-0 right-0 top-full z-50 mt-1 max-h-72 overflow-auto rounded-md border border-border bg-popover text-popover-foreground shadow-lg"
                        >
                            {opciones.map((opcion, i) => (
                                <li
                                    key={opcion.id}
                                    id={`${listaId}-${i}`}
                                    role="option"
                                    aria-selected={i === activa}
                                    // Mantiene el foco en el campo para que la lista no se cierre antes del clic
                                    onMouseDown={(e) => e.preventDefault()}
                                    onMouseEnter={() => setActiva(i)}
                                    onClick={() => elegir(opcion)}
                                    className={`flex cursor-pointer items-start gap-2 px-3 py-2 text-sm ${i === activa ? 'bg-accent text-accent-foreground' : ''}`}
                                >
                                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                                    <span className="min-w-0">
                                        <span className="block font-medium">{opcion.titulo}</span>
                                        {opcion.detalle && (
                                            <span className="block text-xs text-muted-foreground">{opcion.detalle}</span>
                                        )}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                <Button type="button" onClick={buscarAhora} disabled={disabled || cargando} variant="outline" aria-label="Buscar dirección">
                    {cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                </Button>
            </div>
            <p className="text-xs text-muted-foreground">
                Busca entre Roboré y Corumbá. Presiona Enter para buscar en toda Bolivia.
            </p>
            {error && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}
        </div>
    );
}
