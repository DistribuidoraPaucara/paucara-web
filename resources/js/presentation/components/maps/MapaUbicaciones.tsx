// Mapa de Google de solo lectura con varios puntos numerados.
import { CENTRO_MAPA } from '@/config/mapa';
import { GoogleMap, InfoWindow, Marker } from '@react-google-maps/api';
import { useCallback, useEffect, useState } from 'react';
import CargarGoogleMaps from './CargarGoogleMaps';

export interface PuntoNumerado {
    n: number;
    lat: number;
    lng: number;
    color: string;
    titulo: string;
    detalles: string[];
}

interface MapaUbicacionesProps {
    puntos: PuntoNumerado[];
    tipo: 'mapa' | 'satelite';
    seleccion: number | null;
    onSeleccion: (n: number | null) => void;
    /** Entrega el mapa al cargar, y null al desmontarse */
    onMapa: (mapa: google.maps.Map | null) => void;
}

const ZOOM_MAXIMO = 16;
const CONTENEDOR = { width: '100%', height: '100%' };

export function verTodos(mapa: google.maps.Map | null, puntos: PuntoNumerado[]) {
    if (!mapa || puntos.length === 0) return;
    if (puntos.length === 1) {
        mapa.setCenter({ lat: puntos[0].lat, lng: puntos[0].lng });
        mapa.setZoom(ZOOM_MAXIMO);
        return;
    }
    const limites = new google.maps.LatLngBounds();
    puntos.forEach((p) => limites.extend({ lat: p.lat, lng: p.lng }));
    // Con puntos muy juntos, Google acercaría demasiado
    google.maps.event.addListenerOnce(mapa, 'idle', () => {
        if ((mapa.getZoom() ?? 0) > ZOOM_MAXIMO) mapa.setZoom(ZOOM_MAXIMO);
    });
    mapa.fitBounds(limites, 40);
}

export default function MapaUbicaciones({ puntos, tipo, seleccion, onSeleccion, onMapa }: MapaUbicacionesProps) {
    const [mapa, setMapa] = useState<google.maps.Map | null>(null);

    const alCargar = useCallback(
        (m: google.maps.Map) => {
            setMapa(m);
            onMapa(m);
        },
        [onMapa],
    );
    const alDesmontar = useCallback(() => {
        setMapa(null);
        onMapa(null);
    }, [onMapa]);

    // Encuadrar al cargar y solo si cambian los puntos, no en cada actualización de la página
    const clave = puntos.map((p) => `${p.lat},${p.lng}`).join('|');
    useEffect(() => {
        verTodos(mapa, puntos);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mapa, clave]);

    const elegido = puntos.find((p) => p.n === seleccion);

    return (
        <CargarGoogleMaps>
            {() => (
                <GoogleMap
                    mapContainerStyle={CONTENEDOR}
                    onLoad={alCargar}
                    onUnmount={alDesmontar}
                    options={{
                        center: mapa ? undefined : CENTRO_MAPA,
                        zoom: mapa ? undefined : 13,
                        mapTypeId: tipo === 'satelite' ? 'hybrid' : 'roadmap',
                        clickableIcons: false,
                        gestureHandling: 'greedy',
                        mapTypeControl: false,
                        fullscreenControl: false,
                        streetViewControl: false,
                    }}
                >
                    {puntos.map((p) => (
                        <Marker
                            key={p.n}
                            position={{ lat: p.lat, lng: p.lng }}
                            label={{ text: String(p.n), color: '#ffffff', fontWeight: '600', fontSize: '12px' }}
                            icon={{
                                path: google.maps.SymbolPath.CIRCLE,
                                scale: p.n === seleccion ? 18 : 14,
                                fillColor: p.color,
                                fillOpacity: 1,
                                strokeColor: '#ffffff',
                                strokeWeight: 2,
                            }}
                            zIndex={p.n === seleccion ? 1000 : p.n}
                            onClick={() => onSeleccion(p.n)}
                        />
                    ))}
                    {elegido && (
                        <InfoWindow
                            key={elegido.n}
                            position={{ lat: elegido.lat, lng: elegido.lng }}
                            onCloseClick={() => onSeleccion(null)}
                            options={{ pixelOffset: new google.maps.Size(0, -18) }}
                        >
                            <div className="space-y-0.5 text-xs text-slate-600">
                                <b className="block text-[13px] text-slate-900">
                                    {elegido.n}. {elegido.titulo}
                                </b>
                                {elegido.detalles.map((d) => (
                                    <span key={d} className="block">
                                        {d}
                                    </span>
                                ))}
                            </div>
                        </InfoWindow>
                    )}
                </GoogleMap>
            )}
        </CargarGoogleMaps>
    );
}
