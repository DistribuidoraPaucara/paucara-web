import type { EntregaVentaConfirmacion, VentaEntrega } from '@/domain/entities/entregas';
import { Link } from '@inertiajs/react';
import { Camera, ChevronLeft, ChevronRight, Download, Flag, Maximize2, X } from 'lucide-react';
import React, { useEffect, useState, type ReactNode } from 'react';

interface ConfirmacionesEntregaSectionProps {
    confirmaciones?: EntregaVentaConfirmacion[];
    ventasEnEntrega?: VentaEntrega[];
}

interface ImageViewerModalProps {
    imagenes: string[];
    indiceInicial: number;
    onClose: () => void;
}

const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TH = 'px-3 py-2.5 text-left text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

type Tono = 'emerald' | 'amber' | 'rose' | 'violet' | 'slate';
const PILL: Record<Tono, string> = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    amber: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
    violet: 'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/30',
    slate: 'bg-slate-50 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300 dark:ring-slate-400/30',
};

const CONFIRMACION: Record<string, { tono: Tono; nombre: string }> = {
    COMPLETA: { tono: 'emerald', nombre: 'Completa' },
    DEVOLUCION_PARCIAL: { tono: 'amber', nombre: 'Devolución parcial' },
    RECHAZADO: { tono: 'rose', nombre: 'Rechazado' },
    CLIENTE_CERRADO: { tono: 'rose', nombre: 'Cliente cerrado' },
    CON_NOVEDAD: { tono: 'violet', nombre: 'Con novedad' },
};

// Franja izquierda de la fila y punto del filtro, con el color del resultado
const FRANJA: Record<Tono, string> = {
    emerald: 'shadow-[inset_3px_0_0_0_#10b981]',
    amber: 'shadow-[inset_3px_0_0_0_#f59e0b]',
    rose: 'shadow-[inset_3px_0_0_0_#f43f5e]',
    violet: 'shadow-[inset_3px_0_0_0_#8b5cf6]',
    slate: '',
};
const PUNTO: Record<Tono, string> = {
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
    rose: 'bg-rose-500',
    violet: 'bg-violet-500',
    slate: 'bg-slate-400',
};
const tonoDe = (tipo?: string | null): Tono => CONFIRMACION[tipo ?? '']?.tono ?? 'slate';
const NUM = 'font-mono tracking-tight tabular-nums';

const nombreConfirmacion = (tipo: string) =>
    tipo === 'SIN_DATOS' ? 'Sin datos' : (CONFIRMACION[tipo]?.nombre ?? tipo.replace(/_/g, ' ').toLowerCase());

const chipFiltro = (activo: boolean, tono?: Tono) =>
    `inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium ring-1 ring-inset transition ${
        activo
            ? tono
                ? PILL[tono]
                : 'bg-blue-50 text-blue-700 ring-blue-600/30 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/30'
            : 'bg-white text-slate-600 ring-slate-200 hover:bg-blue-50 hover:text-blue-700 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-blue-500/10 dark:hover:text-blue-300'
    }`;

function PillConfirmacion({ codigo }: { codigo?: string | null }) {
    const c = CONFIRMACION[codigo ?? ''] ?? { tono: 'slate' as Tono, nombre: codigo ? codigo.replace(/_/g, ' ').toLowerCase() : 'Sin datos' };
    return (
        <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap ring-1 ring-inset ${PILL[c.tono]}`}
        >
            {c.nombre}
        </span>
    );
}

const bs = (n: number | string | null | undefined) =>
    `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fechaHora = (v?: string | null) =>
    v ? new Date(v).toLocaleString('es-BO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

const svgFallback = (w: number, h: number, texto: string) =>
    `data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22${w}%22 height=%22${h}%22%3E%3Crect fill=%22%23e5e7eb%22 width=%22${w}%22 height=%22${h}%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 text-anchor=%22middle%22 dy=%22.3em%22 fill=%22%23999%22 font-size=%2214%22%3E${encodeURIComponent(texto)}%3C/text%3E%3C/svg%3E`;

const ACENTO_BLOQUE = {
    sky: 'border-l-sky-500',
    amber: 'border-l-amber-500',
    indigo: 'border-l-indigo-500',
};

function Bloque({
    titulo,
    children,
    className = '',
    acento = 'sky',
}: {
    titulo: string;
    children: ReactNode;
    className?: string;
    acento?: keyof typeof ACENTO_BLOQUE;
}) {
    return (
        <div
            className={`rounded-lg border border-l-2 border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900 ${ACENTO_BLOQUE[acento]} ${className}`}
        >
            <p className={`${EYEBROW} mb-2`}>{titulo}</p>
            {children}
        </div>
    );
}

function Miniatura({ src, alt, onClick, className = 'aspect-square' }: { src: string; alt: string; onClick: () => void; className?: string }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`group relative overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700 ${className}`}
        >
            <img
                src={src}
                alt={alt}
                className="h-full w-full object-cover transition-transform group-hover:scale-105"
                onError={(e) => {
                    (e.target as HTMLImageElement).src = svgFallback(200, 200, 'No disponible');
                }}
            />
            <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/30">
                <Maximize2 className="h-4 w-4 text-white opacity-0 transition-opacity group-hover:opacity-100" />
            </span>
        </button>
    );
}

const ImageViewerModal = ({ imagenes, indiceInicial, onClose }: ImageViewerModalProps) => {
    const [indiceActual, setIndiceActual] = useState(indiceInicial);
    const varias = imagenes.length > 1;
    const anterior = () => setIndiceActual((p) => (p === 0 ? imagenes.length - 1 : p - 1));
    const siguiente = () => setIndiceActual((p) => (p === imagenes.length - 1 ? 0 : p + 1));

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'ArrowLeft' && varias) anterior();
            if (e.key === 'ArrowRight' && varias) siguiente();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [varias, onClose]);

    const descargar = () => {
        const enlace = document.createElement('a');
        enlace.href = imagenes[indiceActual];
        enlace.setAttribute('download', `entrega-foto-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5)}.jpg`);
        enlace.setAttribute('target', '_blank');
        document.body.appendChild(enlace);
        enlace.click();
        setTimeout(() => document.body.removeChild(enlace), 100);
    };

    const BTN = 'rounded-md bg-white/10 p-2 text-white transition hover:bg-white/20 disabled:opacity-40';

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4" onClick={onClose}>
            <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col gap-3" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between text-sm text-white/80">
                    <span className="tabular-nums">
                        {indiceActual + 1} de {imagenes.length}
                    </span>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={descargar} className={BTN} title="Descargar">
                            <Download className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={onClose} className={BTN} title="Cerrar (Esc)">
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>
                <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-lg bg-black">
                    <img
                        src={imagenes[indiceActual]}
                        alt={`Imagen ${indiceActual + 1}`}
                        className="max-h-[80vh] max-w-full object-contain"
                        onError={(e) => {
                            (e.target as HTMLImageElement).src = svgFallback(400, 300, 'Imagen no disponible');
                        }}
                    />
                    {varias && (
                        <>
                            <button type="button" onClick={anterior} className={`${BTN} absolute top-1/2 left-3 -translate-y-1/2`} title="Anterior">
                                <ChevronLeft className="h-5 w-5" />
                            </button>
                            <button
                                type="button"
                                onClick={siguiente}
                                className={`${BTN} absolute top-1/2 right-3 -translate-y-1/2`}
                                title="Siguiente"
                            >
                                <ChevronRight className="h-5 w-5" />
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default function ConfirmacionesEntregaSection({ confirmaciones = [] }: ConfirmacionesEntregaSectionProps) {
    const [expandidas, setExpandidas] = useState<Record<number, boolean>>({});
    const [imagenSeleccionada, setImagenSeleccionada] = useState<{ imagenes: string[]; indice: number } | null>(null);
    const [filtroTipo, setFiltroTipo] = useState<string | null>(null);

    if (!confirmaciones || confirmaciones.length === 0) {
        return (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400 ring-1 ring-slate-200 ring-inset dark:bg-slate-800 dark:text-slate-500 dark:ring-slate-700">
                    <Flag className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">Sin reportes todavía</p>
                <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">El chofer reporta el estado de cada venta desde la app.</p>
            </div>
        );
    }

    const toggle = (id: number) => setExpandidas((p) => ({ ...p, [id]: !p[id] }));
    const filtradas = filtroTipo ? confirmaciones.filter((c) => (c.tipo_confirmacion ?? 'SIN_DATOS') === filtroTipo) : confirmaciones;
    const todasAbiertas = filtradas.every((c) => expandidas[c.id as number]);
    const alternarTodas = () => setExpandidas(todasAbiertas ? {} : Object.fromEntries(filtradas.map((c) => [c.id as number, true])));

    // Resumen por tipo de confirmación
    const conteo = confirmaciones.reduce<Record<string, number>>((acc, c) => {
        const k = c.tipo_confirmacion ?? 'SIN_DATOS';
        acc[k] = (acc[k] ?? 0) + 1;
        return acc;
    }, {});
    const totalRecibido = confirmaciones.reduce((s, c) => s + (Number(c.total_dinero_recibido) || 0), 0);

    return (
        <div className="overflow-hidden rounded-xl border border-t-2 border-slate-200 border-t-blue-500 bg-white dark:border-slate-800 dark:border-t-blue-500 dark:bg-slate-900">
            {/* Barra de resumen */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-blue-100 bg-blue-50/40 px-4 py-2.5 dark:border-slate-800 dark:bg-white/[0.02]">
                <span className="text-[13px] text-slate-600 dark:text-slate-300">
                    <span className="font-semibold text-blue-700 tabular-nums dark:text-blue-300">{confirmaciones.length}</span> reportes
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                    {Object.entries(conteo).map(([tipo, n]) => (
                        <span key={tipo} className="inline-flex items-center gap-1">
                            <PillConfirmacion codigo={tipo === 'SIN_DATOS' ? null : tipo} />
                            <span className="text-[13px] text-slate-600 tabular-nums dark:text-slate-300">{n}</span>
                        </span>
                    ))}
                </div>
                <span className="text-[13px] text-slate-500 dark:text-slate-400">
                    Recibido por el chofer:{' '}
                    <span className={`font-semibold text-emerald-600 dark:text-emerald-400 ${NUM}`}>{bs(totalRecibido)}</span>
                </span>
                <button
                    type="button"
                    onClick={alternarTodas}
                    className="ml-auto text-[13px] font-medium text-slate-600 transition hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-300"
                >
                    {todasAbiertas ? 'Contraer todo' : 'Expandir todo'}
                </button>
            </div>

            {/* Filtros por resultado */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-blue-100 bg-blue-50/20 px-4 py-2 dark:border-slate-800 dark:bg-white/[0.01]">
                <span className="mr-1 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">Filtrar</span>
                <button type="button" onClick={() => setFiltroTipo(null)} className={chipFiltro(filtroTipo === null)}>
                    Todos
                    <span className="tabular-nums">{confirmaciones.length}</span>
                </button>
                {Object.entries(conteo).map(([tipo, n]) => (
                    <button key={tipo} type="button" onClick={() => setFiltroTipo(tipo)} className={chipFiltro(filtroTipo === tipo, tonoDe(tipo))}>
                        <span className={`h-1.5 w-1.5 rounded-full ${PUNTO[tonoDe(tipo)]}`} />
                        {nombreConfirmacion(tipo)}
                        <span className="tabular-nums">{n}</span>
                    </button>
                ))}
            </div>

            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead className="border-b border-blue-100 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                        <tr>
                            <th className="w-8 px-2 py-2.5" />
                            <th className={TH}>Venta</th>
                            <th className={TH}>Cliente</th>
                            <th className={`${TH} text-right`}>Total venta</th>
                            <th className={`${TH} text-right`}>Recibido</th>
                            <th className={TH}>Resultado</th>
                            <th className={TH}>Evidencia</th>
                            <th className={TH}>Confirmado</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filtradas.length === 0 && (
                            <tr>
                                <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                                    No hay reportes con este resultado.
                                </td>
                            </tr>
                        )}
                        {filtradas.map((c) => {
                            const id = c.id as number;
                            const abierta = !!expandidas[id];
                            const fotos = (c.fotos ?? []) as string[];
                            const devueltos = c.tipo_confirmacion === 'DEVOLUCION_PARCIAL' ? (c.productos_devueltos ?? []) : [];
                            const nEvidencia = fotos.length + (c.firma_digital_url ? 1 : 0) + (c.foto_comprobante ? 1 : 0);
                            const recibido = c.total_dinero_recibido;
                            const pendiente = Number(c.monto_pendiente || 0);
                            const totalVenta = Number(c.venta?.total ?? 0);

                            return (
                                <React.Fragment key={id}>
                                    <tr
                                        className={`cursor-pointer transition-colors hover:bg-blue-50/50 dark:hover:bg-slate-800/40 ${FRANJA[tonoDe(c.tipo_confirmacion)]} ${abierta ? 'bg-blue-50/60 dark:bg-slate-800/40' : ''}`}
                                        onClick={() => toggle(id)}
                                    >
                                        <td className="px-2 py-2.5 align-top">
                                            <ChevronRight className={`h-4 w-4 text-slate-400 transition-transform ${abierta ? 'rotate-90' : ''}`} />
                                        </td>
                                        <td className="px-3 py-2.5 align-top whitespace-nowrap">
                                            {c.venta?.id ? (
                                                <Link
                                                    href={`/ventas/${c.venta.id}`}
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="font-medium text-blue-700 hover:underline dark:text-blue-300"
                                                >
                                                    #{c.venta.id}
                                                </Link>
                                            ) : (
                                                <span className="text-slate-400">—</span>
                                            )}
                                            {c.venta?.numero && (
                                                <p className="font-mono text-[12px] text-slate-500 dark:text-slate-400">{c.venta.numero}</p>
                                            )}
                                        </td>
                                        <td className="max-w-[240px] px-3 py-2.5 align-top">
                                            <p className="truncate text-slate-800 dark:text-slate-200">
                                                {c.venta?.cliente?.nombre || 'Cliente desconocido'}
                                            </p>
                                        </td>
                                        <td className={`px-3 py-2.5 text-right align-top whitespace-nowrap text-slate-700 dark:text-slate-300 ${NUM}`}>
                                            {c.venta?.total != null ? bs(c.venta.total) : '—'}
                                        </td>
                                        <td
                                            className={`px-3 py-2.5 text-right align-top font-medium whitespace-nowrap ${NUM} ${
                                                recibido == null
                                                    ? ''
                                                    : pendiente > 0
                                                      ? 'text-amber-600 dark:text-amber-400'
                                                      : Number(recibido) > 0 && Number(recibido) >= totalVenta - 0.01
                                                        ? 'text-emerald-600 dark:text-emerald-400'
                                                        : 'text-slate-900 dark:text-slate-100'
                                            }`}
                                        >
                                            {recibido != null ? bs(recibido) : <span className="font-normal text-slate-400">—</span>}
                                            {pendiente > 0 && (
                                                <p className="text-[12px] font-normal text-rose-600 dark:text-rose-400">
                                                    Pend. {bs(c.monto_pendiente)}
                                                </p>
                                            )}
                                        </td>
                                        <td className="px-3 py-2.5 align-top">
                                            <PillConfirmacion codigo={c.tipo_confirmacion} />
                                        </td>
                                        <td className="px-3 py-2.5 align-top text-[13px] whitespace-nowrap">
                                            {nEvidencia > 0 ? (
                                                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-1.5 py-0.5 text-[12px] font-medium text-indigo-700 ring-1 ring-indigo-600/15 ring-inset dark:bg-indigo-500/10 dark:text-indigo-300">
                                                    <Camera className="h-3 w-3" />
                                                    {nEvidencia}
                                                </span>
                                            ) : (
                                                <span className="text-slate-400 dark:text-slate-500">—</span>
                                            )}
                                        </td>
                                        <td className="px-3 py-2.5 align-top text-[13px] whitespace-nowrap">
                                            <p className="text-slate-700 dark:text-slate-300">{fechaHora(c.confirmado_en)}</p>
                                            {c.confirmado_por?.name && (
                                                <p className="text-[12px] text-slate-500 dark:text-slate-400">{c.confirmado_por.name}</p>
                                            )}
                                        </td>
                                    </tr>

                                    {abierta && (
                                        <tr className="bg-blue-50/40 dark:bg-slate-800/30">
                                            <td colSpan={8} className="px-4 pt-1 pb-4 pl-10">
                                                {devueltos.length === 0 && !c.observaciones_logistica && nEvidencia === 0 ? (
                                                    <p className="text-[13px] text-slate-500 dark:text-slate-400">
                                                        Sin observaciones, devoluciones ni imágenes adjuntas.
                                                    </p>
                                                ) : (
                                                    <div className="grid gap-3 md:grid-cols-2">
                                                        {c.observaciones_logistica && (
                                                            <Bloque titulo="Observaciones">
                                                                <p className="text-sm whitespace-pre-line text-slate-700 dark:text-slate-300">
                                                                    {c.observaciones_logistica}
                                                                </p>
                                                            </Bloque>
                                                        )}

                                                        {devueltos.length > 0 && (
                                                            <Bloque titulo={`Productos devueltos (${devueltos.length})`} acento="amber">
                                                                <table className="w-full text-sm">
                                                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                                        {devueltos.map((p, idx) => (
                                                                            <tr key={idx}>
                                                                                <td className="py-1.5 text-slate-800 dark:text-slate-200">
                                                                                    {p.producto_nombre}
                                                                                    <span className="ml-1.5 text-[12px] text-slate-500">
                                                                                        {bs(p.precio_unitario)} c/u
                                                                                    </span>
                                                                                </td>
                                                                                <td className="py-1.5 text-right font-medium text-amber-700 tabular-nums dark:text-amber-400">
                                                                                    -{p.cantidad}
                                                                                </td>
                                                                                <td className={`py-1.5 pl-3 text-right text-slate-800 dark:text-slate-200 ${NUM}`}>
                                                                                    {bs(p.subtotal)}
                                                                                </td>
                                                                            </tr>
                                                                        ))}
                                                                    </tbody>
                                                                    {Number(c.monto_devuelto || 0) > 0 && (
                                                                        <tfoot>
                                                                            <tr className="border-t border-slate-200 dark:border-slate-700">
                                                                                <td
                                                                                    colSpan={2}
                                                                                    className="pt-1.5 text-right font-medium text-slate-600 dark:text-slate-300"
                                                                                >
                                                                                    Total devuelto
                                                                                </td>
                                                                                <td className={`pt-1.5 text-right font-semibold text-amber-700 dark:text-amber-400 ${NUM}`}>
                                                                                    {bs(c.monto_devuelto)}
                                                                                </td>
                                                                            </tr>
                                                                        </tfoot>
                                                                    )}
                                                                </table>
                                                            </Bloque>
                                                        )}

                                                        {nEvidencia > 0 && (
                                                            <Bloque titulo="Evidencia" className="md:col-span-2" acento="indigo">
                                                                <div className="flex flex-wrap gap-4">
                                                                    {fotos.length > 0 && (
                                                                        <div className="min-w-0 flex-1">
                                                                            <p className="mb-1.5 text-[12px] text-slate-500 dark:text-slate-400">
                                                                                Fotos de entrega ({fotos.length})
                                                                            </p>
                                                                            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
                                                                                {fotos.map((foto, idx) => (
                                                                                    <Miniatura
                                                                                        key={idx}
                                                                                        src={foto}
                                                                                        alt={`Foto ${idx + 1}`}
                                                                                        onClick={() =>
                                                                                            setImagenSeleccionada({ imagenes: fotos, indice: idx })
                                                                                        }
                                                                                    />
                                                                                ))}
                                                                            </div>
                                                                        </div>
                                                                    )}
                                                                    {c.firma_digital_url && (
                                                                        <div>
                                                                            <p className="mb-1.5 text-[12px] text-slate-500 dark:text-slate-400">
                                                                                Firma
                                                                            </p>
                                                                            <Miniatura
                                                                                src={c.firma_digital_url}
                                                                                alt="Firma digital"
                                                                                className="h-24 w-40"
                                                                                onClick={() =>
                                                                                    setImagenSeleccionada({
                                                                                        imagenes: [c.firma_digital_url as string],
                                                                                        indice: 0,
                                                                                    })
                                                                                }
                                                                            />
                                                                        </div>
                                                                    )}
                                                                    {c.foto_comprobante && (
                                                                        <div>
                                                                            <p className="mb-1.5 text-[12px] text-slate-500 dark:text-slate-400">
                                                                                Comprobante de pago
                                                                            </p>
                                                                            <Miniatura
                                                                                src={c.foto_comprobante}
                                                                                alt="Comprobante"
                                                                                className="h-24 w-40"
                                                                                onClick={() =>
                                                                                    setImagenSeleccionada({
                                                                                        imagenes: [c.foto_comprobante as string],
                                                                                        indice: 0,
                                                                                    })
                                                                                }
                                                                            />
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </Bloque>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    )}
                                </React.Fragment>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {imagenSeleccionada && (
                <ImageViewerModal
                    imagenes={imagenSeleccionada.imagenes}
                    indiceInicial={imagenSeleccionada.indice}
                    onClose={() => setImagenSeleccionada(null)}
                />
            )}
        </div>
    );
}
