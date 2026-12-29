// Botón que dibuja sobre un mapa de Google el recorrido por calles desde el almacén.
// Con un destino es solo la ida; con varios pasa por todos en el orden más corto y vuelve al almacén.
import { usePage } from '@inertiajs/react';
import { Loader2, Route, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { centrarEnPunto, type Punto } from './MapaPunto';

interface RecorridoProps {
    mapa: google.maps.Map | null;
    /** `etiqueta` identifica el punto en el orden sugerido (ej. su número en el mapa) */
    destinos: Array<Punto & { etiqueta?: string | number }>;
    /** Aclaración que acompaña al resultado */
    nota?: string;
    /** Lo calcula al abrir el mapa, sin esperar el botón */
    automatico?: boolean;
}

// Límite de paradas por consulta de Google
const MAX_PARADAS = 25;

// Recorridos ya consultados: volver a ver el mismo no se paga dos veces (hasta recargar la página)
const consultadas = new Map<string, Promise<google.maps.DirectionsResult>>();

function pedirRuta(consulta: google.maps.DirectionsRequest) {
    const clave = JSON.stringify(consulta);
    let ruta = consultadas.get(clave);
    if (!ruta) {
        ruta = new google.maps.DirectionsService().route(consulta);
        ruta.catch(() => consultadas.delete(clave));
        consultadas.set(clave, ruta);
    }
    return ruta;
}

const ICONO_ALMACEN =
    'data:image/svg+xml;charset=UTF-8,' +
    encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36"><circle cx="18" cy="18" r="16" fill="#059669" stroke="#fff" stroke-width="2.5"/><path d="M10 17l8-6 8 6v9h-5v-6h-6v6h-5z" fill="#fff"/></svg>',
    );

const fmtDistancia = (m: number) =>
    m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toLocaleString('es-BO', { maximumFractionDigits: 1 })} km`;

const fmtTiempo = (s: number) => {
    const min = Math.max(1, Math.round(s / 60));
    return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
};

/** El recorrido se consulta a Google solo al presionar el botón. Se reinicia si cambian los destinos. */
export default function Recorrido({ mapa, destinos, nota, automatico }: RecorridoProps) {
    const salida = usePage<{ punto_salida?: Punto | null }>().props.punto_salida;
    if (!mapa || !salida || destinos.length === 0) return null;
    if (destinos.length > MAX_PARADAS) {
        return (
            <p className="absolute top-3 right-3 max-w-[60%] rounded-md bg-white px-3 py-2 text-xs text-amber-700 shadow-md dark:bg-slate-800 dark:text-amber-400">
                El recorrido se calcula con hasta {MAX_PARADAS} paradas; hay {destinos.length}.
            </p>
        );
    }
    return <BotonRecorrido key={destinos.map((d) => `${d.lat},${d.lng}`).join('|')} mapa={mapa} salida={salida} destinos={destinos} nota={nota} automatico={automatico} />;
}

function BotonRecorrido({ mapa, salida, destinos, nota, automatico }: { mapa: google.maps.Map; salida: Punto } & Omit<RecorridoProps, 'mapa'>) {
    const [cargando, setCargando] = useState(false);
    const [resumen, setResumen] = useState<{ distancia: string; tiempo: string; orden: string | null } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const dibujo = useRef<{ setMap: (m: google.maps.Map | null) => void }[]>([]);
    const montado = useRef(false);
    const varios = destinos.length > 1;
    const aPunto = ({ lat, lng }: Punto) => ({ lat, lng });

    const borrar = () => {
        dibujo.current.forEach((d) => d.setMap(null));
        dibujo.current = [];
    };

    useEffect(() => {
        montado.current = true;
        return () => {
            montado.current = false;
            borrar();
        };
    }, []);

    const ver = async () => {
        setCargando(true);
        setError(null);
        try {
            const ruta = await pedirRuta({
                origin: salida,
                destination: varios ? salida : aPunto(destinos[0]),
                ...(varios && {
                    waypoints: destinos.map((d) => ({ location: aPunto(d), stopover: true })),
                    optimizeWaypoints: true,
                }),
                travelMode: google.maps.TravelMode.DRIVING,
            });
            if (!montado.current) return;
            const { legs, waypoint_order } = ruta.routes[0];
            borrar();
            dibujo.current = [
                new google.maps.DirectionsRenderer({
                    map: mapa,
                    directions: ruta,
                    suppressMarkers: true,
                    suppressInfoWindows: true,
                    polylineOptions: { strokeColor: '#2563eb', strokeOpacity: 0.85, strokeWeight: 5 },
                }),
                new google.maps.Marker({
                    map: mapa,
                    position: salida,
                    title: 'Almacén',
                    icon: { url: ICONO_ALMACEN, anchor: new google.maps.Point(18, 18) },
                }),
            ];
            setResumen({
                distancia: fmtDistancia(legs.reduce((s, l) => s + (l.distance?.value ?? 0), 0)),
                tiempo: fmtTiempo(legs.reduce((s, l) => s + (l.duration?.value ?? 0), 0)),
                orden: varios ? waypoint_order.map((i) => destinos[i].etiqueta ?? i + 1).join(' → ') : null,
            });
        } catch (e) {
            if (!montado.current) return;
            const codigo = (e as { code?: string }).code;
            setError(
                codigo === 'ZERO_RESULTS' || codigo === 'NOT_FOUND'
                    ? varios
                        ? 'Google no encontró un camino que pase por todos los puntos.'
                        : 'Google no encontró un camino hasta este punto.'
                    : 'No se pudo calcular el recorrido. Intenta de nuevo.',
            );
        } finally {
            if (montado.current) setCargando(false);
        }
    };

    useEffect(() => {
        if (automatico) ver();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const ocultar = () => {
        borrar();
        setResumen(null);
        if (!varios) {
            centrarEnPunto(mapa, aPunto(destinos[0]));
            return;
        }
        const limites = new google.maps.LatLngBounds();
        destinos.forEach((d) => limites.extend(aPunto(d)));
        mapa.fitBounds(limites, 40);
    };

    return (
        <div className="absolute top-3 right-3 flex max-w-[60%] flex-col items-end gap-2">
            <button
                type="button"
                onClick={resumen ? ocultar : ver}
                disabled={cargando}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white px-3 text-[13px] font-medium text-blue-700 shadow-md transition hover:bg-blue-50 disabled:opacity-70 dark:bg-slate-800 dark:text-blue-300 dark:hover:bg-slate-700"
            >
                {cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : resumen ? <X className="h-4 w-4" /> : <Route className="h-4 w-4" />}
                {cargando ? 'Calculando…' : resumen ? 'Ocultar recorrido' : 'Ver recorrido'}
            </button>
            <div role="status">
                {resumen && (
                    <div className="rounded-md bg-white px-3 py-2 text-right shadow-md dark:bg-slate-800">
                        <p className="text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                            {resumen.distancia} · {resumen.tiempo}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {resumen.orden ? 'En vehículo, ida y vuelta al almacén, sin contar paradas' : 'Desde el almacén, en vehículo'}
                        </p>
                        {nota && <p className="text-xs text-slate-500 dark:text-slate-400">{nota}</p>}
                        {resumen.orden && (
                            <p className="mt-1 text-xs text-slate-700 dark:text-slate-200">
                                Orden sugerido: <span className="font-semibold tabular-nums">{resumen.orden}</span>
                            </p>
                        )}
                    </div>
                )}
                {error && (
                    <p className="rounded-md bg-white px-3 py-2 text-xs text-amber-700 shadow-md dark:bg-slate-800 dark:text-amber-400">{error}</p>
                )}
            </div>
        </div>
    );
}
