import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { centrarEnPunto } from '@/presentation/components/maps/MapaPunto';
import MapaUbicaciones, { verTodos } from '@/presentation/components/maps/MapaUbicaciones';
import Recorrido from '@/presentation/components/maps/Recorrido';
import { ExternalLink, Maximize2, MapPinOff } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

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
    /** El chofer ya pasó: no entra en el recorrido */
    visitada?: boolean;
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
    // La entrega todavía no existe: no hay estados que mostrar
    planificando?: boolean;
    // Calcula el recorrido al abrir
    recorridoAutomatico?: boolean;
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

export function UbicacionesMultiplesModal({ isOpen, onClose, ubicaciones, titulo = 'Ubicaciones de entrega', tituloComoTooltip = false, planificando = false, recorridoAutomatico = false }: UbicacionesMultiplesModalProps) {
    const [tipoMapa, setTipoMapa] = useState<'mapa' | 'satelite'>('mapa');
    const [seleccion, setSeleccion] = useState<number | null>(null);
    const [mapa, setMapa] = useState<google.maps.Map | null>(null);
    const filaRefs = useRef<Record<number, HTMLLIElement | null>>({});

    // Solo hay "estado de entrega" cuando el modal muestra una entrega (varias ventas o alguna confirmada)
    const modoEntrega = !planificando && (ubicaciones.length > 1 || ubicaciones.some((u) => u.confirmacion_entrega));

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

    const puntos = conUbicacion.map((i) => ({
        n: i.n,
        lat: i.lat!,
        lng: i.lng!,
        color: COLOR[i.estado],
        titulo: i.u.cliente_nombre || 'Cliente',
        detalles: [i.u.venta_numero && `Folio ${i.u.venta_numero}`, i.u.direccion].filter((d): d is string => !!d),
    }));

    // Recorrido: solo lo que falta visitar, y una sola parada por lugar (menos paradas, consulta más barata)
    const porVisitar = conUbicacion.filter((i) => !i.u.visitada);
    const paradas = new Map<string, { lat: number; lng: number; numeros: number[] }>();
    porVisitar.forEach((i) => {
        const clave = `${i.lat},${i.lng}`;
        const parada = paradas.get(clave) ?? { lat: i.lat!, lng: i.lng!, numeros: [] };
        parada.numeros.push(i.n);
        paradas.set(clave, parada);
    });
    const destinos = [...paradas.values()].map((p) => ({ lat: p.lat, lng: p.lng, etiqueta: p.numeros.join('+') }));
    const omitidas = conUbicacion.length - porVisitar.length;

    useEffect(() => {
        if (!isOpen) setSeleccion(null);
    }, [isOpen]);

    // Clic en un marcador → resaltar la fila
    const alElegirEnMapa = (n: number | null) => {
        setSeleccion(n);
        if (n !== null) filaRefs.current[n]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };

    const enfocar = (n: number) => {
        setSeleccion(n);
        const punto = puntos.find((p) => p.n === n);
        if (punto) centrarEnPunto(mapa, { lat: punto.lat, lng: punto.lng });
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
                                    verTodos(mapa, puntos);
                                }}
                                title="Ver todos los puntos"
                                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <Maximize2 className="h-3.5 w-3.5" /> Ver todos
                            </button>
                        )}
                        <div className="inline-flex rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
                            <button type="button" className={segBtn(tipoMapa === 'mapa')} onClick={() => setTipoMapa('mapa')}>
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
                            <div className="absolute inset-0">
                                <MapaUbicaciones
                                    puntos={puntos}
                                    tipo={tipoMapa}
                                    seleccion={seleccion}
                                    onSeleccion={alElegirEnMapa}
                                    onMapa={setMapa}
                                />
                                <Recorrido
                                    mapa={mapa}
                                    destinos={destinos}
                                    automatico={recorridoAutomatico}
                                    nota={omitidas > 0 ? `Solo lo pendiente: sin ${omitidas} ya ${omitidas === 1 ? 'visitada' : 'visitadas'}` : undefined}
                                />
                            </div>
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
