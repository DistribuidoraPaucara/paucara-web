// Mapa de Google con un solo punto: se marca con un clic y se ajusta arrastrándolo.
import { CENTRO_MAPA } from '@/config/mapa';
import { GoogleMap, Marker } from '@react-google-maps/api';
import { useCallback, useState } from 'react';
import CargarGoogleMaps from './CargarGoogleMaps';

export interface Punto {
    lat: number;
    lng: number;
}

interface MapaPuntoProps {
    punto: Punto | null;
    tipo: 'mapa' | 'satelite';
    editable: boolean;
    onMarcar?: (punto: Punto) => void;
    /** Entrega el mapa al cargar, y null al desmontarse */
    onMapa: (mapa: google.maps.Map | null) => void;
}

const ZOOM_CIUDAD = 13;
const ZOOM_PUNTO = 16;
const CONTENEDOR = { width: '100%', height: '100%' };
const PIN = 'M12 2C7.6 2 4 5.6 4 10c0 6 8 12 8 12s8-6 8-12c0-4.4-3.6-8-8-8z';

/** Pin azul para el punto que se está eligiendo. Usar solo con el mapa ya cargado. */
export const iconoPin = (): google.maps.Symbol => ({
    path: PIN,
    fillColor: '#2563eb',
    fillOpacity: 1,
    strokeColor: '#ffffff',
    strokeWeight: 2,
    scale: 1.8,
    anchor: new google.maps.Point(12, 22),
});

export const redondear = (n: number) => +n.toFixed(6);

export function centrarEnPunto(mapa: google.maps.Map | null, punto: Punto) {
    if (!mapa) return;
    mapa.panTo(punto);
    mapa.setZoom(Math.max(mapa.getZoom() ?? 0, ZOOM_PUNTO));
}

export default function MapaPunto({ punto, tipo, editable, onMarcar, onMapa }: MapaPuntoProps) {
    // Solo el centro inicial: si siguiera al punto, el mapa saltaría en cada clic
    const [inicio] = useState({ centro: punto ?? CENTRO_MAPA, zoom: punto ? ZOOM_PUNTO : ZOOM_CIUDAD });

    const alMarcar = useCallback(
        (e: google.maps.MapMouseEvent) => {
            if (editable && e.latLng) onMarcar?.({ lat: redondear(e.latLng.lat()), lng: redondear(e.latLng.lng()) });
        },
        [editable, onMarcar],
    );
    const alDesmontar = useCallback(() => onMapa(null), [onMapa]);

    return (
        <CargarGoogleMaps>
            {() => (
                <GoogleMap
                    mapContainerStyle={CONTENEDOR}
                    center={inicio.centro}
                    zoom={inicio.zoom}
                    onLoad={onMapa}
                    onUnmount={alDesmontar}
                    onClick={alMarcar}
                    options={{
                        mapTypeId: tipo === 'satelite' ? 'hybrid' : 'roadmap',
                        clickableIcons: false,
                        gestureHandling: 'greedy',
                        mapTypeControl: false,
                        fullscreenControl: false,
                        streetViewControl: false,
                        draggableCursor: editable ? 'crosshair' : undefined,
                    }}
                >
                    {punto && (
                        <Marker
                            position={punto}
                            draggable={editable}
                            onDragEnd={alMarcar}
                            icon={iconoPin()}
                        />
                    )}
                </GoogleMap>
            )}
        </CargarGoogleMaps>
    );
}
