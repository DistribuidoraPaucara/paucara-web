import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { Check, Copy, Crosshair, ExternalLink, Loader2, LocateFixed, MapPin, Navigation } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface UbicacionSeleccionada {
    latitud: number;
    longitud: number;
    localidad_id?: number;
    direccion?: string;
    es_ubicacion_manual?: boolean;
}

interface Localidad {
    id: number;
    nombre: string;
}

interface UbicacionMapModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (ubicacion: UbicacionSeleccionada) => void;
    localidades: Localidad[];
    ubicacionInicial?: { latitud: number; longitud: number; observaciones?: string };
    localidadPreseleccionada?: number;
    mostrarSelectLocalidad?: boolean;
    /** Solo muestra el punto (sin elegir ni guardar). */
    soloLectura?: boolean;
    /** Texto que identifica el lugar en modo lectura (cliente, evento…). */
    etiqueta?: string;
    /** Nombre de la localidad, para mostrar en modo lectura. */
    localidadNombre?: string;
}

const TILES = {
    osm: { url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', attr: '© OpenStreetMap', max: 19 },
    satelite: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attr: '© Esri, DigitalGlobe, Earthstar Geographics',
        max: 18,
    },
};

/** Mapa Leaflet en un iframe, controlado por postMessage: no se recarga al mover el punto ni al cambiar la capa. */
const documentoMapa = (editable: boolean) => `<!DOCTYPE html>
<html><head>
<meta charset="utf-8" />
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css" />
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
<style>
  html,body{margin:0;padding:0;height:100%}
  #map{position:absolute;inset:0;${editable ? 'cursor:crosshair;' : ''}}
  .pin{width:24px;height:24px;border-radius:50% 50% 50% 0;background:#2563eb;border:3px solid #fff;transform:rotate(-45deg);box-shadow:0 2px 8px rgba(37,99,235,.55)}
  .pin::after{content:'';position:absolute;top:50%;left:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#fff}
</style>
</head><body>
<div id="map"></div>
<script>
window.addEventListener('load', function () {
  var TILES = ${JSON.stringify(TILES)};
  var EDITABLE = ${editable ? 'true' : 'false'};
  var map = L.map('map').setView([-17.4, -63.5], 6);
  var capa = null;
  function ponerCapa(tipo) {
    var t = TILES[tipo] || TILES.osm;
    if (capa) map.removeLayer(capa);
    capa = L.tileLayer(t.url, { attribution: t.attr, maxZoom: t.max }).addTo(map);
  }
  ponerCapa('osm');
  var icono = L.divIcon({ className: '', html: '<div class="pin"></div>', iconSize: [24, 24], iconAnchor: [12, 24] });
  var marcador = null;
  function avisar(ll) {
    window.parent.postMessage({ fuente: 'mapa-selector', tipo: 'seleccion', lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6) }, '*');
  }
  function marcar(lat, lng) {
    if (!marcador) {
      marcador = L.marker([lat, lng], { icon: icono, draggable: EDITABLE }).addTo(map);
      marcador.on('dragend', function () { avisar(marcador.getLatLng()); });
    } else {
      marcador.setLatLng([lat, lng]);
    }
  }
  if (EDITABLE) map.on('click', function (e) { marcar(e.latlng.lat, e.latlng.lng); avisar(e.latlng); });
  window.addEventListener('message', function (ev) {
    var m = ev.data || {};
    if (m.fuente !== 'modal-selector') return;
    if (m.tipo === 'capa') ponerCapa(m.capa);
    if (m.tipo === 'marcar') { marcar(m.lat, m.lng); if (m.centrar) map.setView([m.lat, m.lng], Math.max(map.getZoom(), 16)); }
    if (m.tipo === 'centrar' && marcador) map.setView(marcador.getLatLng(), Math.max(map.getZoom(), 16));
  });
});
</script>
</body></html>`;

export function UbicacionMapModal({
    isOpen,
    onClose,
    onSelect,
    localidades,
    ubicacionInicial,
    localidadPreseleccionada,
    mostrarSelectLocalidad = false,
    soloLectura = false,
    etiqueta,
    localidadNombre,
}: UbicacionMapModalProps) {
    const [tipoMapa, setTipoMapa] = useState<'osm' | 'satelite'>('osm');
    const [punto, setPunto] = useState<{ lat: number; lng: number } | null>(null);
    const [localidad, setLocalidad] = useState<number | undefined>(undefined);
    const [direccion, setDireccion] = useState('');
    const [buscandoGps, setBuscandoGps] = useState(false);
    const [aviso, setAviso] = useState<{ tono: 'info' | 'error'; texto: string } | null>(null);
    const [copiado, setCopiado] = useState(false);
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const puntoRef = useRef(punto);
    puntoRef.current = punto;

    const enviar = useCallback((msg: Record<string, unknown>) => {
        iframeRef.current?.contentWindow?.postMessage({ fuente: 'modal-selector', ...msg }, '*');
    }, []);

    const usarGps = useCallback(() => {
        if (!('geolocation' in navigator)) {
            setAviso({ tono: 'error', texto: 'Este navegador no permite obtener la ubicación. Marca el punto en el mapa.' });
            return;
        }
        setBuscandoGps(true);
        setAviso(null);
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
                const p = { lat: +coords.latitude.toFixed(6), lng: +coords.longitude.toFixed(6) };
                setPunto(p);
                enviar({ tipo: 'marcar', ...p, centrar: true });
                setBuscandoGps(false);
            },
            () => {
                setAviso({ tono: 'error', texto: 'No se pudo obtener tu ubicación (permiso denegado o sin señal). Marca el punto en el mapa.' });
                setBuscandoGps(false);
            },
            { timeout: 8000, enableHighAccuracy: true },
        );
    }, [enviar]);

    // Al abrir: partir de la ubicación inicial (o pedir la del dispositivo)
    useEffect(() => {
        if (!isOpen) return;
        const lat = Number(ubicacionInicial?.latitud);
        const lng = Number(ubicacionInicial?.longitud);
        const valida = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0;
        setPunto(valida ? { lat, lng } : null);
        setLocalidad(localidadPreseleccionada);
        setDireccion(ubicacionInicial?.observaciones || '');
        setAviso(null);
        if (!valida && !soloLectura) usarGps();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    useEffect(() => {
        enviar({ tipo: 'capa', capa: tipoMapa });
    }, [tipoMapa, enviar]);

    // Clic o arrastre en el mapa
    useEffect(() => {
        if (!isOpen) return;
        const alRecibir = (ev: MessageEvent) => {
            if (ev.source !== iframeRef.current?.contentWindow) return;
            const m = ev.data || {};
            if (m.fuente === 'mapa-selector' && m.tipo === 'seleccion') {
                setPunto({ lat: m.lat, lng: m.lng });
                setAviso(null);
            }
        };
        window.addEventListener('message', alRecibir);
        return () => window.removeEventListener('message', alRecibir);
    }, [isOpen]);

    const alCargarMapa = () => {
        enviar({ tipo: 'capa', capa: tipoMapa });
        if (puntoRef.current) enviar({ tipo: 'marcar', ...puntoRef.current, centrar: true });
    };

    const guardar = () => {
        if (!punto) return setAviso({ tono: 'error', texto: 'Marca el punto en el mapa.' });
        // El servidor rechaza una ubicación manual sin localidad ("Ubicación manual requiere localidad_id")
        if (mostrarSelectLocalidad && !localidad) return setAviso({ tono: 'error', texto: 'Elige la localidad del punto.' });
        if (!mostrarSelectLocalidad && !direccion.trim()) return setAviso({ tono: 'error', texto: 'Escribe una referencia de la dirección.' });
        onSelect({
            latitud: punto.lat,
            longitud: punto.lng,
            localidad_id: localidad,
            direccion: direccion.trim() || undefined,
            es_ubicacion_manual: true,
        });
        onClose();
    };

    const copiar = async () => {
        if (!punto) return;
        try {
            await navigator.clipboard.writeText(`${punto.lat.toFixed(6)}, ${punto.lng.toFixed(6)}`);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 1500);
        } catch {
            setAviso({ tono: 'error', texto: 'No se pudo copiar; selecciona las coordenadas a mano.' });
        }
    };

    const segBtn = (activo: boolean) =>
        `h-7 rounded px-2.5 text-[13px] font-medium transition ${
            activo
                ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                : 'text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300'
        }`;
    const BTN_SEC =
        'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[13px] font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/40 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
    const CAMPO =
        'w-full rounded-md border border-slate-200 bg-white text-sm! text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
    const localidadElegida = localidad ? localidades.find((l) => l.id === localidad)?.nombre : undefined;

    return (
        <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="flex h-[90vh] max-h-[90vh] w-[96vw] max-w-[96vw]! flex-col gap-0 overflow-hidden p-0 sm:max-w-[96vw]">
                <DialogHeader className="shrink-0 flex-row items-center justify-between gap-3 space-y-0 border-b border-slate-200 px-5 py-3 pr-14 text-left dark:border-slate-800">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm dark:bg-blue-500">
                            <MapPin className="h-4.5 w-4.5" />
                        </span>
                        <div className="min-w-0">
                            <DialogTitle className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                                {soloLectura ? etiqueta || 'Ubicación' : 'Elegir ubicación'}
                            </DialogTitle>
                            <DialogDescription className="truncate text-[13px] text-slate-500 dark:text-slate-400">
                                {soloLectura
                                    ? localidadNombre || 'Punto registrado en el préstamo.'
                                    : 'Haz clic en el mapa para marcar el punto; puedes arrastrarlo para ajustarlo.'}
                            </DialogDescription>
                        </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        {!soloLectura && (
                            <button type="button" onClick={usarGps} disabled={buscandoGps} className={BTN_SEC}>
                                {buscandoGps ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Crosshair className="h-3.5 w-3.5" />}
                                {buscandoGps ? 'Buscando…' : 'Mi ubicación'}
                            </button>
                        )}
                        {punto && (
                            <button
                                type="button"
                                onClick={() => enviar({ tipo: 'centrar' })}
                                className={BTN_SEC}
                                title="Volver a centrar el mapa en el punto"
                            >
                                <LocateFixed className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Centrar</span>
                            </button>
                        )}
                        <div className="inline-flex rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
                            <button type="button" className={segBtn(tipoMapa === 'osm')} onClick={() => setTipoMapa('osm')}>
                                Mapa
                            </button>
                            <button type="button" className={segBtn(tipoMapa === 'satelite')} onClick={() => setTipoMapa('satelite')}>
                                Satélite
                            </button>
                        </div>
                    </div>
                </DialogHeader>

                <div className="flex min-h-0 flex-1 flex-col md:flex-row">
                    {/* Mapa */}
                    <div className="relative min-h-[300px] flex-1 bg-slate-100 dark:bg-slate-950">
                        <iframe
                            ref={iframeRef}
                            srcDoc={documentoMapa(!soloLectura)}
                            onLoad={alCargarMapa}
                            className="absolute inset-0 h-full w-full border-0"
                            title="Mapa para elegir la ubicación"
                        />
                        {!punto && !soloLectura && !buscandoGps && (
                            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-blue-600/90 px-3 py-1.5 text-[13px] font-medium text-white shadow">
                                Haz clic en el mapa para marcar el punto
                            </div>
                        )}
                    </div>

                    {/* Panel */}
                    <aside className="flex w-full shrink-0 flex-col border-t border-slate-200 bg-white md:w-[340px] md:border-t-0 md:border-l dark:border-slate-800 dark:bg-slate-900">
                        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
                            <div>
                                <p className="mb-1 text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">Punto</p>
                                {punto ? (
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50/60 px-3 py-2 dark:border-blue-500/30 dark:bg-blue-500/10">
                                            <span className="font-mono text-[13px] tracking-tight text-blue-800 tabular-nums dark:text-blue-200">
                                                {punto.lat.toFixed(6)}, {punto.lng.toFixed(6)}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={copiar}
                                                title="Copiar coordenadas"
                                                className="rounded p-1 text-blue-500 hover:bg-blue-100 hover:text-blue-700 dark:text-blue-300 dark:hover:bg-blue-500/20"
                                            >
                                                {copiado ? (
                                                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                                ) : (
                                                    <Copy className="h-3.5 w-3.5" />
                                                )}
                                            </button>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            <a
                                                href={`https://www.google.com/maps/search/?api=1&query=${punto.lat},${punto.lng}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className={`${BTN_SEC} justify-center`}
                                            >
                                                <ExternalLink className="h-3.5 w-3.5" /> Google Maps
                                            </a>
                                            <a
                                                href={`https://www.google.com/maps/dir/?api=1&destination=${punto.lat},${punto.lng}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-2.5 text-[13px] font-medium text-white shadow-sm transition hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400"
                                            >
                                                <Navigation className="h-3.5 w-3.5" /> Cómo llegar
                                            </a>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="rounded-md border border-dashed border-slate-300 px-3 py-2 text-[13px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                        {buscandoGps ? 'Obteniendo tu ubicación…' : 'Sin marcar'}
                                    </p>
                                )}
                            </div>

                            {!soloLectura && mostrarSelectLocalidad && (
                                <div>
                                    <label htmlFor="ubic-localidad" className="mb-1 block text-[13px] font-medium text-slate-600 dark:text-slate-300">
                                        Localidad *
                                    </label>
                                    <select
                                        id="ubic-localidad"
                                        value={localidad ?? ''}
                                        onChange={(e) => {
                                            setLocalidad(e.target.value ? parseInt(e.target.value) : undefined);
                                            setAviso(null);
                                        }}
                                        className={`${CAMPO} h-9 px-2`}
                                    >
                                        <option value="">Elegir localidad…</option>
                                        {localidades.map((l) => (
                                            <option key={l.id} value={l.id}>
                                                {l.nombre}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {!soloLectura && (
                                <div>
                                    <label htmlFor="ubic-direccion" className="mb-1 block text-[13px] font-medium text-slate-600 dark:text-slate-300">
                                        Referencia / dirección
                                    </label>
                                    <textarea
                                        id="ubic-direccion"
                                        value={direccion}
                                        onChange={(e) => {
                                            setDireccion(e.target.value);
                                            setAviso(null);
                                        }}
                                        placeholder="Ej: Calle Bolívar 123, portón verde frente a la plaza"
                                        maxLength={255}
                                        rows={4}
                                        className={`${CAMPO} resize-none px-3 py-2`}
                                    />
                                    <p className="mt-0.5 text-right text-[12px] text-slate-400 tabular-nums">{direccion.length}/255</p>
                                </div>
                            )}

                            {soloLectura && (ubicacionInicial?.observaciones || localidadNombre) && (
                                <div className="rounded-md border border-emerald-200 bg-emerald-50/50 px-3 py-2.5 dark:border-emerald-500/30 dark:bg-emerald-500/5">
                                    <p className="mb-1 text-[11px] font-medium tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
                                        Dirección
                                    </p>
                                    {ubicacionInicial?.observaciones && (
                                        <p className="text-sm text-slate-800 dark:text-slate-100">{ubicacionInicial.observaciones}</p>
                                    )}
                                    {localidadNombre && <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">{localidadNombre}</p>}
                                </div>
                            )}

                            {!soloLectura && punto && (localidadElegida || direccion.trim()) && (
                                <div className="rounded-md border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-[13px] text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/5 dark:text-emerald-200">
                                    Listo para usar{localidadElegida ? ` · ${localidadElegida}` : ''}
                                </div>
                            )}

                            {aviso && (
                                <p
                                    className={`rounded-md px-3 py-2 text-[13px] ${
                                        aviso.tono === 'error'
                                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300'
                                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                    }`}
                                >
                                    {aviso.texto}
                                </p>
                            )}
                        </div>

                        <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                            <button type="button" onClick={onClose} className={`${BTN_SEC} h-9 px-3 text-sm`}>
                                {soloLectura ? 'Cerrar' : 'Cancelar'}
                            </button>
                            {!soloLectura && (
                                <button
                                    type="button"
                                    onClick={guardar}
                                    disabled={!punto}
                                    className="inline-flex h-9 items-center rounded-md bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-blue-500 dark:hover:bg-blue-400"
                                >
                                    Usar esta ubicación
                                </button>
                            )}
                        </div>
                    </aside>
                </div>
            </DialogContent>
        </Dialog>
    );
}
