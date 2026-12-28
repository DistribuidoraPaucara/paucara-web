import { CENTRO_MAPA } from '@/config/mapa';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import BuscadorDirecciones, { DireccionEncontrada } from '@/presentation/components/maps/BuscadorDirecciones';
import { centrarEnPunto, iconoPin, Punto, redondear } from '@/presentation/components/maps/MapaPunto';
import { GoogleMap, InfoWindow, Marker, useLoadScript } from '@react-google-maps/api';
import { Loader2, MapIcon, MapPin, Satellite, Trash2, Edit2, Plus, Maximize2, Minimize2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import React from 'react';

interface ClienteDireccion {
    id?: number;
    cliente_id?: number;
    localidad_id?: number | null;
    direccion?: string;
    observaciones?: string;
    latitud?: number;
    longitud?: number;
    es_principal?: boolean;
    localidad?: { id: number; nombre: string; codigo: string } | null;
}

/** Punto elegido en el buscador, todavía sin agregar al cliente */
interface PuntoBuscado extends Punto {
    direccion: string;
}

const MAX_DIRECCION = 255;
const CONTENEDOR_MAPA = { width: '100%', height: '100%' };

interface Localidad {
    id: number;
    nombre: string;
    codigo: string;
}

interface ClienteDireccionesMapProps {
    direcciones: ClienteDireccion[];
    onDireccionesChange: (direcciones: ClienteDireccion[]) => void;
    disabled?: boolean;
    localidades?: Localidad[];
}

export function ClienteDireccionesMap({
    direcciones: initialDirecciones,
    onDireccionesChange,
    disabled = false,
    localidades = []
}: ClienteDireccionesMapProps) {
    const [direcciones, setDirecciones] = useState<ClienteDireccion[]>(initialDirecciones);
    const [tipoMapa, setTipoMapa] = useState<'mapa' | 'satelite'>('mapa');
    const [showFormModal, setShowFormModal] = useState(false);
    const [editingIndex, setEditingIndex] = useState<number | null>(null);
    const [formData, setFormData] = useState<ClienteDireccion>({});
    const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [mapa, setMapa] = useState<google.maps.Map | null>(null);
    const [buscado, setBuscado] = useState<PuntoBuscado | null>(null);
    const [abierta, setAbierta] = useState<number | null>(null);
    // Cambia para vaciar el buscador
    const [buscadorKey, setBuscadorKey] = useState(0);

    const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    const { isLoaded, loadError } = useLoadScript({ googleMapsApiKey: apiKey || '' });

    // Obtener ubicación actual del usuario
    useEffect(() => {
        if ('geolocation' in navigator) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    setUserLocation({
                        lat: position.coords.latitude,
                        lng: position.coords.longitude,
                    });
                    console.log('📍 Ubicación obtenida:', position.coords.latitude, position.coords.longitude);
                },
                (error) => {
                    console.log('❌ Error obteniendo ubicación:', error.message);
                    // Fallback a coordenadas por defecto
                }
            );
        }
    }, []);

    const puntos = direcciones.flatMap((d, idx) =>
        d.latitud && d.longitud ? [{ d, idx, lat: Number(d.latitud), lng: Number(d.longitud) }] : [],
    );

    // Al cargar el mapa: mostrar todas las direcciones o acercarse a la única que hay
    const alCargarMapa = useCallback(
        (m: google.maps.Map) => {
            setMapa(m);
            if (puntos.length > 1) {
                const limites = new google.maps.LatLngBounds();
                puntos.forEach((p) => limites.extend({ lat: p.lat, lng: p.lng }));
                m.fitBounds(limites, 50);
            } else {
                m.setCenter(puntos[0] ? { lat: puntos[0].lat, lng: puntos[0].lng } : CENTRO_MAPA);
                m.setZoom(14);
            }
        },
        // Solo importa el estado al cargar: después no se mueve la vista de la persona
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [],
    );
    const alDesmontarMapa = useCallback(() => setMapa(null), []);

    // Sin direcciones, empezar en la ubicación actual si el navegador la da
    useEffect(() => {
        if (mapa && userLocation && puntos.length === 0 && !buscado) mapa.setCenter(userLocation);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mapa, userLocation]);

    const abrirNueva = (punto: Punto, direccion?: string) => {
        setEditingIndex(null);
        setFormData({ latitud: punto.lat, longitud: punto.lng, direccion, es_principal: false, localidad_id: null });
        setShowFormModal(true);
    };

    const alHacerClic = (e: google.maps.MapMouseEvent) => {
        if (disabled || !e.latLng) return;
        const punto = { lat: redondear(e.latLng.lat()), lng: redondear(e.latLng.lng()) };
        setAbierta(null);
        // Con un resultado del buscador en pantalla, el clic ajusta ese punto
        if (buscado) setBuscado({ ...buscado, ...punto });
        else abrirNueva(punto);
    };

    const alEncontrar = ({ lat, lng, address }: DireccionEncontrada) => {
        const punto = { lat: redondear(lat), lng: redondear(lng) };
        setAbierta(null);
        setBuscado({ ...punto, direccion: address.slice(0, MAX_DIRECCION) });
        centrarEnPunto(mapa, punto);
    };

    const quitarBuscado = () => {
        setBuscado(null);
        setBuscadorKey((k) => k + 1);
    };

    // Cerrar fullscreen con ESC
    React.useEffect(() => {
        const handleKeyPress = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && isFullscreen) {
                setIsFullscreen(false);
            }
        };
        window.addEventListener('keydown', handleKeyPress);
        return () => window.removeEventListener('keydown', handleKeyPress);
    }, [isFullscreen]);

    const handleSaveDireccion = () => {
        if (!formData.latitud || !formData.longitud) {
            alert('Falta seleccionar ubicación en el mapa');
            return;
        }

        // ✅ Reconstruir la relación localidad basada en localidad_id
        const direccionConLocalidad = {
            ...formData,
            localidad: formData.localidad_id
                ? localidades.find((loc) => loc.id === formData.localidad_id) || null
                : null,
        };

        let newDirecciones: ClienteDireccion[];
        if (editingIndex !== null) {
            // ✅ EDITAR: Preservar ID y otros campos, actualizar solo los que cambiaron
            const direccionOriginal = direcciones[editingIndex];
            newDirecciones = [...direcciones];
            newDirecciones[editingIndex] = {
                ...direccionOriginal,
                ...direccionConLocalidad,
                id: direccionOriginal.id, // Siempre preservar el ID original
            };

            console.log('📝 Editando dirección:', {
                index: editingIndex,
                id: direccionOriginal.id,
                formData,
                localidadAsociada: direccionConLocalidad.localidad,
                resultado: newDirecciones[editingIndex],
            });
        } else {
            // ✅ CREAR: Nueva dirección con ID temporal
            const nuevaDireccion = { id: Date.now(), ...direccionConLocalidad };
            newDirecciones = [...direcciones, nuevaDireccion];

            console.log('➕ Creando nueva dirección:', {
                id: nuevaDireccion.id,
                localidadAsociada: direccionConLocalidad.localidad,
                formData,
            });
        }

        setDirecciones(newDirecciones);
        onDireccionesChange(newDirecciones);

        console.log('📤 Direcciones enviadas al formulario:', newDirecciones);

        setShowFormModal(false);
        setFormData({});
        if (editingIndex === null && buscado) quitarBuscado();
    };

    const handleEditDireccion = (index: number) => {
        setEditingIndex(index);
        setFormData(direcciones[index]);
        setShowFormModal(true);
    };

    const handleDeleteDireccion = (index: number) => {
        if (confirm('¿Eliminar esta dirección?')) {
            const newDirecciones = direcciones.filter((_, i) => i !== index);
            setDirecciones(newDirecciones);
            onDireccionesChange(newDirecciones);
        }
    };

    const handleCentrarMapa = (index: number) => {
        const p = puntos.find((x) => x.idx === index);
        if (!p) return;
        centrarEnPunto(mapa, { lat: p.lat, lng: p.lng });
        setAbierta(index);
    };

    const puntoAbierto = puntos.find((p) => p.idx === abierta);

    return (
        <div className={`flex flex-col md:flex-row rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 transition-all ${
            isFullscreen ? 'fixed inset-0 h-screen w-screen z-50' : 'h-[640px] md:h-[500px]'
        }`}>
            {/* Buscador y mapa */}
            <div className="flex-1 min-h-0 min-w-0 flex flex-col">
                {!disabled && (
                    <div className="shrink-0 border-b border-slate-200 px-3 py-2 dark:border-slate-700">
                        <label htmlFor="cliente-buscar-direccion" className="sr-only">
                            Buscar dirección
                        </label>
                        <BuscadorDirecciones
                            key={buscadorKey}
                            id="cliente-buscar-direccion"
                            listo={mapa !== null}
                            onSelect={alEncontrar}
                        />
                    </div>
                )}
                <div className="relative min-h-0 flex-1">
                <div className="absolute top-3 left-3 z-10 flex gap-2">
                    <button
                        type="button"
                        onClick={() => setTipoMapa('mapa')}
                        className={`px-3 py-1 rounded text-sm flex items-center gap-1 ${
                            tipoMapa === 'mapa'
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200'
                        }`}
                    >
                        <MapIcon className="h-4 w-4" /> Mapa
                    </button>
                    <button
                        type="button"
                        onClick={() => setTipoMapa('satelite')}
                        className={`px-3 py-1 rounded text-sm flex items-center gap-1 ${
                            tipoMapa === 'satelite'
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200'
                        }`}
                    >
                        <Satellite className="h-4 w-4" /> Satélite
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsFullscreen(!isFullscreen)}
                        className={`p-2 rounded text-sm flex items-center gap-1 transition-all ${
                            isFullscreen
                                ? 'bg-red-600 text-white hover:bg-red-700 shadow-lg'
                                : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-gray-600'
                        }`}
                        title={isFullscreen ? 'Contraer mapa' : 'Expandir a pantalla completa'}
                    >
                        {isFullscreen ? (
                            <>
                                <Minimize2 className="h-5 w-5" />
                                <span className="text-xs font-semibold">ESC</span>
                            </>
                        ) : (
                            <Maximize2 className="h-4 w-4" />
                        )}
                    </button>
                </div>
                {!apiKey || loadError ? (
                    <div className="flex h-full items-center justify-center p-6 text-center text-sm text-red-600 dark:text-red-400">
                        {apiKey ? 'No se pudo cargar el mapa. Revisa tu conexión a internet y recarga la página.' : 'Falta configurar la clave de Google Maps.'}
                    </div>
                ) : !isLoaded ? (
                    <div className="flex h-full items-center justify-center">
                        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
                    </div>
                ) : (
                    <GoogleMap
                        mapContainerStyle={CONTENEDOR_MAPA}
                        onLoad={alCargarMapa}
                        onUnmount={alDesmontarMapa}
                        onClick={alHacerClic}
                        options={{
                            mapTypeId: tipoMapa === 'satelite' ? 'hybrid' : 'roadmap',
                            clickableIcons: false,
                            mapTypeControl: false,
                            fullscreenControl: false,
                            streetViewControl: false,
                        }}
                    >
                        {puntos.map((p) => (
                            <Marker
                                key={p.d.id ?? `nueva-${p.idx}`}
                                position={{ lat: p.lat, lng: p.lng }}
                                label={{ text: String(p.idx + 1), color: '#ffffff', fontWeight: 'bold', fontSize: '14px' }}
                                icon={{
                                    path: google.maps.SymbolPath.CIRCLE,
                                    scale: 16,
                                    fillColor: p.d.es_principal ? '#3b82f6' : '#22c55e',
                                    fillOpacity: 1,
                                    strokeColor: '#ffffff',
                                    strokeWeight: 3,
                                }}
                                onClick={() => setAbierta(p.idx)}
                            />
                        ))}
                        {puntoAbierto && (
                            <InfoWindow
                                key={puntoAbierto.idx}
                                position={{ lat: puntoAbierto.lat, lng: puntoAbierto.lng }}
                                onCloseClick={() => setAbierta(null)}
                                options={{ pixelOffset: new google.maps.Size(0, -16) }}
                            >
                                <div className="text-xs text-slate-800">
                                    <b>{puntoAbierto.d.direccion || 'Sin descripción'}</b>
                                    {puntoAbierto.d.es_principal && <div>⭐ Principal</div>}
                                    {puntoAbierto.d.observaciones && <div>{puntoAbierto.d.observaciones}</div>}
                                </div>
                            </InfoWindow>
                        )}
                        {buscado && (
                            <Marker
                                position={{ lat: buscado.lat, lng: buscado.lng }}
                                draggable
                                icon={iconoPin()}
                                zIndex={1000}
                                onDragEnd={alHacerClic}
                            />
                        )}
                    </GoogleMap>
                )}
                {buscado && (
                    <div className="absolute inset-x-3 bottom-8 z-10 mx-auto flex max-w-md flex-col gap-2 rounded-lg border border-blue-200 bg-white p-3 shadow-lg dark:border-blue-800 dark:bg-slate-900">
                        <div className="text-sm">
                            <div className="font-medium">{buscado.direccion}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                                Arrastra el punto o haz clic en el mapa para ajustarlo.
                            </div>
                        </div>
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={quitarBuscado}
                                className="rounded-md border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50 dark:border-gray-600 dark:hover:bg-gray-800"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={() => abrirNueva(buscado, buscado.direccion)}
                                className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
                            >
                                Agregar esta dirección
                            </button>
                        </div>
                    </div>
                )}
                </div>
            </div>

            {/* Lista de direcciones - Ocultar en pantalla completa */}
            {!isFullscreen && (
            <div className="h-52 md:h-auto md:w-64 flex flex-col border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
                <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                    <span className="text-sm font-semibold">Direcciones ({direcciones.length})</span>
                    <button
                        type="button"
                        onClick={() => {
                            setEditingIndex(null);
                            setFormData({ es_principal: false, localidad_id: null });
                            setShowFormModal(true);
                        }}
                        disabled={disabled}
                        className="p-1 hover:bg-blue-100 dark:hover:bg-blue-900 rounded text-blue-600 dark:text-blue-400"
                        title="Agregar nueva dirección"
                    >
                        <Plus className="h-4 w-4" />
                    </button>
                </div>
                <div className="flex-1 overflow-y-auto">
                    {direcciones.length === 0 ? (
                        <div className="p-4 text-center text-gray-500 text-sm">
                            Busca una dirección o haz clic en el mapa para agregarla
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-200 dark:divide-slate-700">
                            {direcciones.map((d, idx) => (
                                <div
                                    key={idx}
                                    className="px-3 py-2 hover:bg-white dark:hover:bg-slate-800 transition-colors"
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <div className="flex items-center gap-2">
                                            <div
                                                className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white ${
                                                    d.es_principal ? 'bg-blue-600' : 'bg-green-600'
                                                }`}
                                                title={`ID: ${d.id}`}
                                            >
                                                {d.id ? String(d.id).slice(-3) : idx + 1}
                                            </div>
                                            {d.es_principal && <span className="text-xs text-blue-600 dark:text-blue-400 font-semibold">⭐ Principal</span>}
                                        </div>
                                        <div className="flex gap-1">
                                            <button
                                                type="button"
                                                onClick={() => handleCentrarMapa(idx)}
                                                className="p-1 hover:bg-blue-100 dark:hover:bg-blue-900 rounded"
                                                title="Centrar mapa en esta ubicación"
                                            >
                                                <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleEditDireccion(idx)}
                                                disabled={disabled}
                                                className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded"
                                                title="Editar"
                                            >
                                                <Edit2 className="h-3.5 w-3.5 text-gray-600 dark:text-gray-400" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteDireccion(idx)}
                                                disabled={disabled}
                                                className="p-1 hover:bg-red-100 dark:hover:bg-red-900 rounded"
                                                title="Eliminar"
                                            >
                                                <Trash2 className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                                            </button>
                                        </div>
                                    </div>
                                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
                                        {/* <div className="font-medium">{d.direccion || 'Sin descripción'}</div> */}
                                        {d.localidad && <div className="text-blue-600 dark:text-blue-400 font-medium">📍 {d.localidad.nombre}</div>}
                                        {d.observaciones && <div className="text-gray-500 italic">{d.observaciones}</div>}
                                        {d.latitud && d.longitud && (
                                            <div className="text-gray-400 text-xs">
                                                {d.latitud.toFixed(4)}, {d.longitud.toFixed(4)}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
            )}

            {/* Modal para crear/editar dirección */}
            {showFormModal && (
                <Dialog open={showFormModal} onOpenChange={setShowFormModal}>
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle>
                                {editingIndex !== null ? 'Editar Dirección' : 'Nueva Dirección'}
                            </DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4">
                            {formData.latitud && formData.longitud && (
                                <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded text-sm text-blue-700 dark:text-blue-300">
                                    {formData.direccion && <div className="font-medium">{formData.direccion}</div>}
                                    📍 {formData.latitud.toFixed(4)}, {formData.longitud.toFixed(4)}
                                </div>
                            )}
                            <div>
                                <label className="text-sm font-medium">Localidad</label>
                                <select
                                    value={formData.localidad_id ? String(formData.localidad_id) : ''}
                                    onChange={(e) => setFormData({ ...formData, localidad_id: e.target.value ? Number(e.target.value) : null })}
                                    className="w-full mt-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-sm"
                                >
                                    <option value="">Seleccionar localidad</option>
                                    {localidades.map((loc) => (
                                        <option key={loc.id} value={String(loc.id)}>
                                            {loc.nombre}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {/* <div>
                                <label className="text-sm font-medium">Descripción</label>
                                <input
                                    type="text"
                                    value={formData.direccion || ''}
                                    onChange={(e) => setFormData({ ...formData, direccion: e.target.value })}
                                    placeholder="Ej: Calle Principal #123"
                                    className="w-full mt-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700"
                                />
                            </div> */}
                            <div>
                                <label className="text-sm font-medium">Observaciones</label>
                                <textarea
                                    value={formData.observaciones || ''}
                                    onChange={(e) => setFormData({ ...formData, observaciones: e.target.value })}
                                    placeholder="Ej: Casa roja, junto a la tienda"
                                    className="w-full mt-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-sm"
                                    rows={3}
                                />
                            </div>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={formData.es_principal || false}
                                    onChange={(e) => setFormData({ ...formData, es_principal: e.target.checked })}
                                    className="w-4 h-4 rounded"
                                />
                                <span className="text-sm font-medium">Marcar como principal</span>
                            </label>
                            <div className="flex gap-2 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setShowFormModal(false)}
                                    className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md hover:bg-gray-50 dark:hover:bg-gray-800 text-sm font-medium"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveDireccion}
                                    className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium"
                                >
                                    Guardar
                                </button>
                            </div>
                        </div>
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
}
