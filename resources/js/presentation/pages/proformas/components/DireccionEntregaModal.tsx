import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, MapPin, MessageCircle, Navigation, User } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/presentation/components/ui/dialog';
import MapaPunto, { centrarEnPunto } from '@/presentation/components/maps/MapaPunto';
import Recorrido from '@/presentation/components/maps/Recorrido';
import type { Proforma } from '@/domain/entities/proformas';

interface DireccionEntregaModalProps {
    open: boolean;
    onClose: () => void;
    proforma: Proforma;
}

type Cual = 'solicitada' | 'confirmada';

const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
const BTN =
    'inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

const fmtFecha = (f?: string) => (f ? f.split('T')[0].split('-').reverse().join('/') : null);
const fmtRango = (ini?: string, fin?: string) => [ini?.substring(0, 5), fin?.substring(0, 5)].filter(Boolean).join(' – ');

/**
 * Modal de ubicación de entrega de una proforma (90% de la pantalla).
 * Mapa grande + panel con cliente, dirección, horario y accesos a Google Maps.
 */
export function DireccionEntregaModal({ open, onClose, proforma }: DireccionEntregaModalProps) {
    const tieneConfirmada = !!proforma.direccion_confirmada;
    const [cual, setCual] = useState<Cual>(tieneConfirmada ? 'confirmada' : 'solicitada');
    const [copiado, setCopiado] = useState(false);
    const [tipoMapa, setTipoMapa] = useState<'mapa' | 'satelite'>('mapa');
    const [mapa, setMapa] = useState<google.maps.Map | null>(null);

    useEffect(() => {
        if (open) setCual(tieneConfirmada ? 'confirmada' : 'solicitada');
    }, [open, tieneConfirmada]);

    const dir = cual === 'confirmada' ? (proforma.direccion_confirmada ?? proforma.direccion_solicitada) : proforma.direccion_solicitada;
    const lat = dir?.latitud != null ? Number(dir.latitud) : null;
    const lng = dir?.longitud != null ? Number(dir.longitud) : null;
    const hayCoords = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0;
    const coords = hayCoords ? `${lat!.toFixed(6)}, ${lng!.toFixed(6)}` : null;

    // Al cambiar entre solicitada y confirmada, ir a ese punto
    useEffect(() => {
        if (hayCoords) centrarEnPunto(mapa, { lat: lat!, lng: lng! });
    }, [mapa, hayCoords, lat, lng]);

    const fecha = cual === 'confirmada' ? fmtFecha(proforma.fecha_entrega_confirmada) : fmtFecha(proforma.fecha_entrega_solicitada);
    const horario =
        cual === 'confirmada'
            ? fmtRango(proforma.hora_entrega_confirmada, proforma.hora_entrega_confirmada_fin)
            : fmtRango(proforma.hora_entrega_solicitada, proforma.hora_entrega_solicitada_fin);

    const copiarCoords = async () => {
        if (!coords) return;
        try {
            await navigator.clipboard.writeText(coords);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 1500);
        } catch {
            /* sin permisos de portapapeles */
        }
    };

    const telefono = proforma.cliente?.telefono?.replace(/\D/g, '');

    return (
        <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
            <DialogContent
                className="flex h-[90vh] w-[90vw] max-w-none flex-col gap-0 overflow-hidden rounded-xl border-slate-200 p-0 sm:max-w-none dark:border-slate-800 dark:bg-slate-950"
            >
                {/* Encabezado */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3 pr-12 dark:border-slate-800">
                    <div className="min-w-0">
                        <p className={EYEBROW}>Ubicación de entrega</p>
                        <DialogTitle className="font-mono text-base font-semibold text-slate-900 dark:text-slate-100">
                            {proforma.numero || `Proforma #${proforma.id}`}
                        </DialogTitle>
                        <DialogDescription className="sr-only">Mapa y datos de la dirección de entrega de la proforma</DialogDescription>
                    </div>

                    {tieneConfirmada && (
                        <div
                            role="radiogroup"
                            aria-label="Dirección"
                            className="inline-flex h-8 items-center gap-0.5 rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900"
                        >
                            {(['solicitada', 'confirmada'] as const).map((c) => (
                                <button
                                    key={c}
                                    type="button"
                                    role="radio"
                                    aria-checked={cual === c}
                                    onClick={() => setCual(c)}
                                    className={`h-full rounded px-2.5 text-xs font-medium capitalize transition ${
                                        cual === c
                                            ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700'
                                            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                                    }`}
                                >
                                    {c}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Cuerpo: mapa + panel */}
                <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-1">
                    {/* Mapa */}
                    <div className="relative min-h-[280px] bg-slate-100 dark:bg-slate-900">
                        {hayCoords ? (
                            <>
                                <div className="absolute inset-0">
                                    <MapaPunto punto={{ lat: lat!, lng: lng! }} tipo={tipoMapa} editable={false} onMapa={setMapa} />
                                </div>
                                <div className="absolute top-3 left-3 inline-flex rounded-md bg-white p-0.5 shadow-md dark:bg-slate-800">
                                    {(['mapa', 'satelite'] as const).map((t) => (
                                        <button
                                            key={t}
                                            type="button"
                                            aria-pressed={tipoMapa === t}
                                            onClick={() => setTipoMapa(t)}
                                            className={`h-7 rounded px-2.5 text-[13px] font-medium transition ${
                                                tipoMapa === t
                                                    ? 'bg-blue-600 text-white dark:bg-blue-500'
                                                    : 'text-slate-600 hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-300'
                                            }`}
                                        >
                                            {t === 'mapa' ? 'Mapa' : 'Satélite'}
                                        </button>
                                    ))}
                                </div>
                                <Recorrido mapa={mapa} destinos={[{ lat: lat!, lng: lng! }]} />
                            </>
                        ) : (
                            <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                                <MapPin className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">Esta dirección no tiene coordenadas</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">Se muestra solo la información escrita.</p>
                            </div>
                        )}
                    </div>

                    {/* Panel de datos */}
                    <aside className="flex min-h-0 flex-col overflow-y-auto border-t border-slate-200 bg-white lg:border-l lg:border-t-0 dark:border-slate-800 dark:bg-slate-950">
                        {/* Cliente */}
                        <div className="flex items-center gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                                {proforma.cliente?.foto_perfil ? (
                                    <img src={`/storage/${proforma.cliente.foto_perfil}`} alt="" className="h-full w-full object-cover" />
                                ) : (
                                    <User className="h-4 w-4 text-slate-400" />
                                )}
                            </span>
                            <div className="min-w-0">
                                <p className={EYEBROW}>Cliente</p>
                                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{proforma.cliente?.nombre ?? '—'}</p>
                                {proforma.cliente?.telefono && <p className="text-xs text-slate-500 dark:text-slate-400">{proforma.cliente.telefono}</p>}
                            </div>
                        </div>

                        {/* Datos de la dirección */}
                        <dl className="space-y-4 p-4 text-sm">
                            <div>
                                <dt className={EYEBROW}>Dirección {cual}</dt>
                                <dd className="mt-1 text-slate-900 dark:text-slate-100">{dir?.direccion || '—'}</dd>
                                {dir?.localidad?.nombre && <dd className="text-xs text-slate-500 dark:text-slate-400">{dir.localidad.nombre}</dd>}
                            </div>

                            {dir?.observaciones && (
                                <div>
                                    <dt className={EYEBROW}>Referencias</dt>
                                    <dd className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">{dir.observaciones}</dd>
                                </div>
                            )}

                            {(fecha || horario) && (
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <dt className={EYEBROW}>Fecha</dt>
                                        <dd className="mt-1 text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">{fecha ?? '—'}</dd>
                                    </div>
                                    <div>
                                        <dt className={EYEBROW}>Horario</dt>
                                        <dd className="mt-1 text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">{horario || '—'}</dd>
                                    </div>
                                </div>
                            )}

                            {coords && (
                                <div>
                                    <dt className={EYEBROW}>Coordenadas</dt>
                                    <dd className="mt-1 flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1.5 dark:bg-slate-900">
                                        <span className="font-mono text-xs text-slate-700 dark:text-slate-300">{coords}</span>
                                        <button
                                            type="button"
                                            onClick={copiarCoords}
                                            title="Copiar coordenadas"
                                            className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                        >
                                            {copiado ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                                        </button>
                                    </dd>
                                </div>
                            )}
                        </dl>

                        {/* Acciones */}
                        <div className="mt-auto grid gap-2 border-t border-slate-100 p-4 dark:border-slate-800">
                            {hayCoords && (
                                <>
                                    <a
                                        href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                                    >
                                        <Navigation className="h-3.5 w-3.5" />
                                        Cómo llegar
                                    </a>
                                    <a
                                        href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={BTN}
                                    >
                                        <ExternalLink className="h-3.5 w-3.5" />
                                        Abrir en Google Maps
                                    </a>
                                </>
                            )}
                            {telefono && (
                                <a
                                    href={`https://wa.me/${telefono}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={BTN}
                                >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                    WhatsApp al cliente
                                </a>
                            )}
                        </div>
                    </aside>
                </div>
            </DialogContent>
        </Dialog>
    );
}
