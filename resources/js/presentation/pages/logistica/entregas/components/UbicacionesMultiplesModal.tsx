import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { ExternalLink, Maximize2, MapPinOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface Ubicacion {
    id: number;
    venta_id: number;
    venta_numero: string;
    cliente_nombre: string;
    cliente_telefono?: string;
    cliente_foto?: string;
    direccion: string;
    observaciones?: string;
    latitud?: number;
    longitud?: number;
    estado?: string;
    tipo_entrega?: 'COMPLETA' | 'CON_NOVEDAD';
    confirmacion_entrega?: {
        tipo_confirmacion?: string;
        total_dinero_recibido?: number;
        monto_pendiente?: number;
        confirmado_en?: string;
    };
}

interface UbicacionesMultiplesModalProps {
    isOpen: boolean;
    onClose: () => void;
    ubicaciones: Ubicacion[];
    titulo?: string;
    // Muestra el título solo como tooltip (queda accesible para lectores de pantalla)
    tituloComoTooltip?: boolean;
}

type Estado = 'completa' | 'novedad' | 'pendiente' | 'neutral';

const COLOR: Record<Estado, string> = {
    completa: '#059669',
    novedad: '#d97706',
    pendiente: '#0284c7',
    neutral: '#334155',
};

const PILL: Record<Estado, { texto: string; clase: string }> = {
    completa: {
        texto: 'Entregada',
        clase: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    },
    novedad: {
        texto: 'Con novedad',
        clase: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    },
    pendiente: {
        texto: 'Pendiente',
        clase: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30',
    },
    neutral: { texto: '', clase: '' },
};

const coord = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n !== 0 ? n : null;
};

const bs = (v: unknown) => `Bs ${Number(v || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const TILES = {
    osm: { url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', attr: '© OpenStreetMap', max: 19 },
    satelite: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attr: '© Esri, DigitalGlobe, Earthstar Geographics',
        max: 18,
    },
};

/** Documento del iframe: mapa Leaflet controlado por postMessage (capa, foco, encuadre). */
function documentoMapa(puntos: { n: number; lat: number; lng: number; color: string; cliente: string; folio: string; direccion: string }[]) {
    // Escapar "<" evita que un nombre con "</script>" rompa el documento
    const datos = JSON.stringify(puntos).replace(/</g, '\\u003c');
    const tiles = JSON.stringify(TILES);
    return `<!DOCTYPE html>
<html><head>
<meta charset="utf-8" />
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css" />
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
<style>
  html,body{margin:0;padding:0;height:100%;font-family:ui-sans-serif,system-ui,sans-serif}
  #map{position:absolute;inset:0}
  .pin{display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;color:#fff;font:600 12px ui-sans-serif,system-ui;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);transition:transform .15s}
  .pin.activo{transform:scale(1.3);box-shadow:0 0 0 3px rgba(15,23,42,.35),0 2px 6px rgba(0,0,0,.4)}
  .pop b{display:block;font-size:13px;color:#0f172a}
  .pop span{display:block;font-size:12px;color:#475569;margin-top:2px}
  .leaflet-popup-content{margin:10px 12px}
</style>
</head><body>
<div id="map"></div>
<script>
window.addEventListener('load', function () {
  var TILES = ${tiles};
  var puntos = ${datos};
  var map = L.map('map', { zoomControl: true });
  var capa = null;
  function ponerCapa(tipo) {
    var t = TILES[tipo] || TILES.osm;
    if (capa) map.removeLayer(capa);
    capa = L.tileLayer(t.url, { attribution: t.attr, maxZoom: t.max }).addTo(map);
  }
  ponerCapa('osm');

  var marcadores = {};
  var activo = null;
  var bounds = L.latLngBounds([]);
  puntos.forEach(function (p) {
    var icono = L.divIcon({ className: '', html: '<div class="pin" style="background:' + p.color + '">' + p.n + '</div>', iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14] });
    var pop = document.createElement('div');
    pop.className = 'pop';
    var b = document.createElement('b'); b.textContent = p.n + '. ' + p.cliente; pop.appendChild(b);
    if (p.folio) { var f = document.createElement('span'); f.textContent = 'Folio ' + p.folio; pop.appendChild(f); }
    if (p.direccion) { var d = document.createElement('span'); d.textContent = p.direccion; pop.appendChild(d); }
    var m = L.marker([p.lat, p.lng], { icon: icono }).bindPopup(pop).addTo(map);
    m.on('click', function () { marcar(p.n); window.parent.postMessage({ fuente: 'mapa-ubicaciones', tipo: 'seleccion', n: p.n }, '*'); });
    marcadores[p.n] = m;
    bounds.extend([p.lat, p.lng]);
  });

  function encuadrar() {
    if (puntos.length === 1) map.setView([puntos[0].lat, puntos[0].lng], 16);
    else map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
  }
  function marcar(n) {
    if (activo && marcadores[activo]) { var e = marcadores[activo].getElement(); if (e && e.firstChild) e.firstChild.classList.remove('activo'); }
    activo = n;
    var m = marcadores[n];
    if (m) { var el = m.getElement(); if (el && el.firstChild) el.firstChild.classList.add('activo'); m.setZIndexOffset(1000); }
  }
  encuadrar();

  window.addEventListener('message', function (ev) {
    var msg = ev.data || {};
    if (msg.fuente !== 'modal-ubicaciones') return;
    if (msg.tipo === 'capa') ponerCapa(msg.capa);
    if (msg.tipo === 'encuadrar') { map.closePopup(); encuadrar(); }
    if (msg.tipo === 'foco' && marcadores[msg.n]) {
      marcar(msg.n);
      map.setView(marcadores[msg.n].getLatLng(), Math.max(map.getZoom(), 16));
      marcadores[msg.n].openPopup();
    }
  });
});
</script>
</body></html>`;
}

export function UbicacionesMultiplesModal({ isOpen, onClose, ubicaciones, titulo = 'Ubicaciones de entrega', tituloComoTooltip = false }: UbicacionesMultiplesModalProps) {
    const [tipoMapa, setTipoMapa] = useState<'osm' | 'satelite'>('osm');
    const [seleccion, setSeleccion] = useState<number | null>(null);
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const filaRefs = useRef<Record<number, HTMLLIElement | null>>({});

    // Solo hay "estado de entrega" cuando el modal muestra una entrega (varias ventas o alguna confirmada)
    const modoEntrega = ubicaciones.length > 1 || ubicaciones.some((u) => u.confirmacion_entrega);

    const items = useMemo(
        () =>
            ubicaciones.map((u, i) => {
                const lat = coord(u.latitud);
                const lng = coord(u.longitud);
                const estado: Estado = !modoEntrega
                    ? 'neutral'
                    : !u.confirmacion_entrega
                      ? 'pendiente'
                      : u.tipo_entrega === 'CON_NOVEDAD'
                        ? 'novedad'
                        : 'completa';
                return { u, n: i + 1, lat, lng, conUbicacion: lat !== null && lng !== null, estado };
            }),
        [ubicaciones, modoEntrega],
    );

    const conUbicacion = items.filter((i) => i.conUbicacion);
    const sinUbicacion = items.length - conUbicacion.length;

    const conteo = useMemo(() => {
        const c = { completa: 0, novedad: 0, pendiente: 0 };
        items.forEach((i) => {
            if (i.estado !== 'neutral') c[i.estado]++;
        });
        return c;
    }, [items]);

    // El documento solo cambia si cambian los puntos; capa y foco van por postMessage
    const srcDoc = useMemo(
        () =>
            documentoMapa(
                conUbicacion.map((i) => ({
                    n: i.n,
                    lat: i.lat!,
                    lng: i.lng!,
                    color: COLOR[i.estado],
                    cliente: i.u.cliente_nombre || 'Cliente',
                    folio: i.u.venta_numero || '',
                    direccion: i.u.direccion || '',
                })),
            ),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [items],
    );

    const enviar = useCallback((msg: Record<string, unknown>) => {
        iframeRef.current?.contentWindow?.postMessage({ fuente: 'modal-ubicaciones', ...msg }, '*');
    }, []);

    useEffect(() => {
        enviar({ tipo: 'capa', capa: tipoMapa });
    }, [tipoMapa, enviar]);

    useEffect(() => {
        if (!isOpen) setSeleccion(null);
    }, [isOpen]);

    // Clic en un marcador → resaltar la fila
    useEffect(() => {
        const alRecibir = (ev: MessageEvent) => {
            if (ev.source !== iframeRef.current?.contentWindow) return;
            const msg = ev.data || {};
            if (msg.fuente === 'mapa-ubicaciones' && msg.tipo === 'seleccion') {
                setSeleccion(msg.n);
                filaRefs.current[msg.n]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
        };
        window.addEventListener('message', alRecibir);
        return () => window.removeEventListener('message', alRecibir);
    }, []);

    const enfocar = (n: number) => {
        setSeleccion(n);
        enviar({ tipo: 'foco', n });
    };

    const segBtn = (activo: boolean) =>
        `h-7 rounded px-2.5 text-[13px] font-medium transition ${
            activo
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
        }`;

    return (
        <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="flex h-[92vh] max-h-[92vh] w-[96vw] max-w-[96vw]! flex-col gap-0 overflow-hidden p-0 sm:max-w-[96vw]">
                <DialogHeader className="shrink-0 flex-row items-center justify-between gap-3 space-y-0 border-b border-slate-200 px-5 py-3 pr-14 text-left dark:border-slate-800">
                    <div className="min-w-0" title={tituloComoTooltip ? titulo : undefined}>
                        <DialogTitle className={tituloComoTooltip ? 'sr-only' : 'truncate text-base font-semibold text-slate-900 dark:text-slate-100'}>
                            {titulo}
                        </DialogTitle>
                        <DialogDescription className="text-[13px] text-slate-500 dark:text-slate-400">
                            {conUbicacion.length} de {items.length} {items.length === 1 ? 'punto' : 'puntos'} con ubicación
                            {sinUbicacion > 0 && <span className="text-amber-600 dark:text-amber-400"> · {sinUbicacion} sin coordenadas</span>}
                        </DialogDescription>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        {conUbicacion.length > 1 && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSeleccion(null);
                                    enviar({ tipo: 'encuadrar' });
                                }}
                                title="Ver todos los puntos"
                                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <Maximize2 className="h-3.5 w-3.5" /> Ver todos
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
                        {conUbicacion.length > 0 ? (
                            <iframe
                                ref={iframeRef}
                                srcDoc={srcDoc}
                                onLoad={() => enviar({ tipo: 'capa', capa: tipoMapa })}
                                className="absolute inset-0 h-full w-full border-0"
                                title="Mapa de ubicaciones"
                            />
                        ) : (
                            <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                                <MapPinOff className="h-6 w-6 text-slate-400" />
                                Ningún punto tiene coordenadas registradas.
                            </div>
                        )}
                    </div>

                    {/* Lista */}
                    <aside className="flex max-h-[40vh] w-full shrink-0 flex-col border-t border-slate-200 bg-white md:max-h-none md:w-[360px] md:border-t-0 md:border-l dark:border-slate-800 dark:bg-slate-900">
                        {modoEntrega && (
                            <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-200 px-4 py-2.5 text-[12px] text-slate-600 dark:border-slate-800 dark:text-slate-300">
                                {(['completa', 'novedad', 'pendiente'] as const).map((e) => (
                                    <span key={e} className="inline-flex items-center gap-1.5">
                                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR[e] }} />
                                        {PILL[e].texto} <span className="font-semibold tabular-nums">{conteo[e]}</span>
                                    </span>
                                ))}
                            </div>
                        )}
                        <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                            {items.map(({ u, n, lat, lng, conUbicacion: ok, estado }) => {
                                const activa = seleccion === n;
                                const conf = u.confirmacion_entrega;
                                const pendiente = Number(conf?.monto_pendiente || 0);
                                return (
                                    <li
                                        key={`${u.id}-${n}`}
                                        ref={(el) => {
                                            filaRefs.current[n] = el;
                                        }}
                                        className={`group relative px-4 py-3 transition ${
                                            activa ? 'bg-slate-100 dark:bg-slate-800' : ok ? 'hover:bg-slate-50 dark:hover:bg-slate-800/50' : ''
                                        }`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => ok && enfocar(n)}
                                            disabled={!ok}
                                            className="flex w-full items-start gap-3 text-left disabled:cursor-default"
                                        >
                                            <span
                                                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white ${
                                                    ok ? '' : 'opacity-40'
                                                }`}
                                                style={{ background: ok ? COLOR[estado] : '#94a3b8' }}
                                            >
                                                {n}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="flex items-baseline justify-between gap-2">
                                                    <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{u.cliente_nombre}</span>
                                                    {estado !== 'neutral' && (
                                                        <span
                                                            className={`shrink-0 rounded-full px-1.5 py-px text-[11px] font-medium ring-1 ring-inset ${PILL[estado].clase}`}
                                                        >
                                                            {PILL[estado].texto}
                                                        </span>
                                                    )}
                                                </span>
                                                {u.venta_numero && (
                                                    <span className="block font-mono text-[12px] text-slate-500 dark:text-slate-400">{u.venta_numero}</span>
                                                )}
                                                <span className="mt-0.5 block text-[13px] text-slate-600 dark:text-slate-300">{u.direccion || 'Sin dirección'}</span>
                                                {u.observaciones && (
                                                    <span className="mt-0.5 block text-[12px] text-slate-500 italic dark:text-slate-400">{u.observaciones}</span>
                                                )}
                                                {conf && (conf.total_dinero_recibido != null || pendiente > 0) && (
                                                    <span className="mt-1 flex flex-wrap gap-x-3 text-[12px] tabular-nums">
                                                        {conf.total_dinero_recibido != null && (
                                                            <span className="text-slate-600 dark:text-slate-300">Cobrado {bs(conf.total_dinero_recibido)}</span>
                                                        )}
                                                        {pendiente > 0 && (
                                                            <span className="font-medium text-amber-700 dark:text-amber-400">Pendiente {bs(pendiente)}</span>
                                                        )}
                                                    </span>
                                                )}
                                                {!ok && <span className="mt-1 block text-[12px] text-amber-600 dark:text-amber-400">Sin coordenadas registradas</span>}
                                            </span>
                                        </button>
                                        {ok && (
                                            <a
                                                href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                title="Abrir en Google Maps"
                                                className="absolute right-3 bottom-2.5 rounded p-1 text-slate-400 opacity-0 transition group-hover:opacity-100 hover:bg-slate-200 hover:text-slate-700 focus:opacity-100 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                                            >
                                                <ExternalLink className="h-3.5 w-3.5" />
                                            </a>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </aside>
                </div>
            </DialogContent>
        </Dialog>
    );
}
