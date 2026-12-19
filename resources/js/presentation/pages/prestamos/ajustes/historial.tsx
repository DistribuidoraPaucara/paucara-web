import { Head } from '@inertiajs/react';
import { Fragment, useEffect, useState } from 'react';
import AppLayout from '@/layouts/app-layout';
import { ChevronDown, ChevronLeft, ChevronRight, FileDown, History, Loader2, Search } from 'lucide-react';

// ── Estilos (mismo lenguaje visual que los ajustes) ─────────────────────────

const NUM = 'font-mono tabular-nums tracking-tight';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TH = 'px-3 py-2 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CAMPO =
    'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:ring-sky-500/20';

const DOTS: Record<string, string> = {
    cantidad_disponible: 'bg-emerald-500',
    cantidad_sin_liquido: 'bg-slate-400',
    cantidad_cliente_deudor: 'bg-blue-500',
    cantidad_evento_deudor: 'bg-purple-500',
    cantidad_proveedor_acreedor: 'bg-orange-500',
    cantidad_cliente_devuelto: 'bg-teal-500',
    cantidad_evento_devuelto: 'bg-teal-500',
    cantidad_proveedor_devuelto: 'bg-teal-500',
    cantidad_cliente_dañada: 'bg-red-500',
    cantidad_evento_dañada: 'bg-red-500',
    cantidad_proveedor_dañada: 'bg-red-500',
};

interface FilaDetalle {
    campo: string;
    grupo: string;
    etiqueta: string;
    antes: number;
    despues: number;
    cambio: number;
}

interface Ajuste {
    id: number;
    prestable: { id: number; nombre: string; codigo: string; tipo?: string } | null;
    almacen_prestable: { id: number; nombre: string } | null;
    usuario: { id: number; name: string } | null;
    motivo: string | null;
    comentarios: string | null;
    created_at: string;
    filas: FilaDetalle[];
    detalle_completo: boolean;
}

interface PaginationData {
    data: Ajuste[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
}

const fecha = (iso: string) =>
    new Date(iso).toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const signo = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const colorCambio = (n: number) =>
    n > 0 ? 'text-emerald-600 dark:text-emerald-400' : n < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-300 dark:text-slate-600';

export default function HistorialAjustes() {
    const [ajustes, setAjustes] = useState<PaginationData | null>(null);
    const [loading, setLoading] = useState(false);
    const [buscar, setBuscar] = useState('');
    const [busqueda, setBusqueda] = useState('');
    const [page, setPage] = useState(1);
    const [abiertos, setAbiertos] = useState<Set<number>>(new Set());

    // Búsqueda con retardo (300 ms)
    useEffect(() => {
        const t = setTimeout(() => {
            setBusqueda(buscar.trim());
            setPage(1);
        }, 300);
        return () => clearTimeout(t);
    }, [buscar]);

    useEffect(() => {
        let vigente = true;
        (async () => {
            setLoading(true);
            try {
                const params = new URLSearchParams({ page: String(page) });
                if (busqueda) params.append('buscar', busqueda);
                const response = await fetch(`/api/prestables/ajustes/historial?${params}`, { headers: { Accept: 'application/json' } });
                const result = await response.json();
                if (vigente && result.success) setAjustes(result.data);
            } catch (error) {
                console.error('Error cargando historial:', error);
            } finally {
                if (vigente) setLoading(false);
            }
        })();
        return () => {
            vigente = false;
        };
    }, [page, busqueda]);

    const toggle = (id: number) =>
        setAbiertos((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const reimprimir = (a: Ajuste) => {
        if (!a.prestable?.id) return;
        window.open(`/api/prestables/${a.prestable.id}/ajuste-documento?ajuste_id=${a.id}`, '_blank');
    };

    const filas = ajustes?.data ?? [];

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Préstamos', href: '/prestamos' },
                { title: 'Historial de Ajustes', href: '/prestamos/ajustes/historial' },
            ]}
        >
            <Head title="Historial de Ajustes de Stock" />

            <div className="flex flex-col gap-3 p-3 md:p-4">
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                        <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                                <History className="h-4.5 w-4.5" />
                            </span>
                            <div>
                                <h1 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">Historial de ajustes de stock</h1>
                                <p className="text-xs text-slate-500 dark:text-slate-400">Cada ajuste con todas las columnas de stock que cambió</p>
                            </div>
                        </div>
                        {ajustes && (
                            <span className={`${EYEBROW}`}>
                                <span className={`text-slate-900 dark:text-slate-100 ${NUM}`}>{ajustes.total}</span> ajustes
                            </span>
                        )}
                    </div>
                    <div className="px-3 py-2.5">
                        <div className="relative">
                            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <input
                                value={buscar}
                                onChange={(e) => setBuscar(e.target.value)}
                                placeholder="Buscar por nombre o código de prestable…"
                                className={`${CAMPO} w-full pr-9 pl-9`}
                                aria-label="Buscar prestable"
                            />
                            {loading && <Loader2 className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-sky-500" />}
                        </div>
                    </div>
                </section>

                <section className={`${CARD} overflow-hidden`}>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b border-slate-200 bg-slate-50 dark:border-white/[0.07] dark:bg-white/[0.02]">
                                <tr>
                                    <th className={`${TH} w-8`} />
                                    <th className={`${TH} text-left`}>Fecha</th>
                                    <th className={`${TH} text-left`}>Prestable</th>
                                    <th className={`${TH} text-left`}>Almacén</th>
                                    <th className={`${TH} text-left`}>Columnas ajustadas</th>
                                    <th className={`${TH} text-left`}>Motivo</th>
                                    <th className={`${TH} text-left`}>Usuario</th>
                                    <th className={`${TH} w-12`} />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                {!ajustes && loading ? (
                                    <tr>
                                        <td colSpan={8} className="px-3 py-10 text-center text-sm text-slate-500">
                                            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-sky-500" /> Cargando…
                                        </td>
                                    </tr>
                                ) : filas.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="px-3 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                                            {busqueda ? `No hay ajustes para «${busqueda}»` : 'No hay ajustes registrados'}
                                        </td>
                                    </tr>
                                ) : (
                                    filas.map((a) => {
                                        const cambios = a.filas.filter((f) => f.cambio !== 0);
                                        const abierto = abiertos.has(a.id);
                                        return (
                                            <Fragment key={a.id}>
                                                <tr
                                                    onClick={() => toggle(a.id)}
                                                    className={`cursor-pointer align-top ${abierto ? 'bg-slate-50/80 dark:bg-white/[0.02]' : 'hover:bg-slate-50/60 dark:hover:bg-white/[0.02]'}`}
                                                >
                                                    <td className="px-3 py-2.5 text-slate-400">
                                                        {abierto ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                                    </td>
                                                    <td className={`px-3 py-2.5 whitespace-nowrap text-slate-600 dark:text-slate-300 ${NUM} text-xs`}>
                                                        {fecha(a.created_at)}
                                                        <div className="text-[10px] text-slate-400">AJUSTE-{a.id}</div>
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <div className="font-medium text-slate-900 dark:text-slate-100">{a.prestable?.nombre ?? 'Sin prestable'}</div>
                                                        <div className={`text-[11px] text-slate-400 ${NUM}`}>{a.prestable?.codigo ?? '—'}</div>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{a.almacen_prestable?.nombre ?? '—'}</td>
                                                    <td className="px-3 py-2.5">
                                                        {cambios.length === 0 ? (
                                                            <span className="text-xs text-slate-400">Sin cambios</span>
                                                        ) : (
                                                            <div className="flex flex-wrap gap-1">
                                                                {cambios.slice(0, 3).map((f) => (
                                                                    <span
                                                                        key={f.campo}
                                                                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] dark:border-white/[0.1]"
                                                                    >
                                                                        <span className={`h-1.5 w-1.5 rounded-full ${DOTS[f.campo] ?? 'bg-slate-400'}`} />
                                                                        <span className="text-slate-600 dark:text-slate-300">
                                                                            {f.grupo === 'En almacén' ? '' : `${f.grupo} · `}
                                                                            {f.etiqueta}
                                                                        </span>
                                                                        <span className={`font-semibold ${NUM} ${colorCambio(f.cambio)}`}>{signo(f.cambio)}</span>
                                                                    </span>
                                                                ))}
                                                                {cambios.length > 3 && <span className="px-1 text-[11px] text-slate-400">+{cambios.length - 3} más</span>}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="max-w-[220px] px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                                                        <div className="truncate">{a.motivo || <span className="text-slate-400">—</span>}</div>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-xs whitespace-nowrap text-slate-600 dark:text-slate-300">{a.usuario?.name ?? '—'}</td>
                                                    <td className="px-2 py-2 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                reimprimir(a);
                                                            }}
                                                            title="Descargar PDF"
                                                            className="rounded-md p-1.5 text-slate-400 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-500/10 dark:hover:text-sky-300"
                                                        >
                                                            <FileDown className="h-4 w-4" />
                                                        </button>
                                                    </td>
                                                </tr>
                                                {abierto && (
                                                    <tr className="bg-slate-50/60 dark:bg-white/[0.015]">
                                                        <td />
                                                        <td colSpan={7} className="px-3 pt-1 pb-3">
                                                            <Detalle ajuste={a} />
                                                        </td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {ajustes && ajustes.last_page > 1 && (
                        <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 dark:border-white/[0.07]">
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                                Página <span className={NUM}>{ajustes.current_page}</span> de <span className={NUM}>{ajustes.last_page}</span>
                            </span>
                            <div className="flex gap-1">
                                <button
                                    type="button"
                                    onClick={() => setPage((p) => p - 1)}
                                    disabled={page <= 1 || loading}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.04]"
                                >
                                    <ChevronLeft className="h-3.5 w-3.5" /> Anterior
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPage((p) => p + 1)}
                                    disabled={page >= ajustes.last_page || loading}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.04]"
                                >
                                    Siguiente <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    )}
                </section>
            </div>
        </AppLayout>
    );
}

/** Todas las columnas del ajuste, agrupadas */
function Detalle({ ajuste }: { ajuste: Ajuste }) {
    const grupos = ajuste.filas.reduce<Record<string, FilaDetalle[]>>((acc, f) => {
        (acc[f.grupo] ??= []).push(f);
        return acc;
    }, {});

    return (
        <div className="space-y-2">
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {Object.entries(grupos).map(([grupo, filas]) => (
                    <div key={grupo} className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]">
                        <div className={`border-b border-slate-100 px-2.5 py-1.5 dark:border-white/[0.05] ${EYEBROW}`}>{grupo}</div>
                        <table className="w-full text-xs">
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                {filas.map((f) => (
                                    <tr key={f.campo} className={f.cambio !== 0 ? 'bg-amber-50/60 dark:bg-amber-500/[0.06]' : ''}>
                                        <td className="px-2.5 py-1">
                                            <span className="inline-flex items-center gap-1.5">
                                                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOTS[f.campo] ?? 'bg-slate-400'}`} />
                                                <span className={f.cambio !== 0 ? 'font-medium text-slate-900 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}>
                                                    {f.etiqueta}
                                                </span>
                                            </span>
                                        </td>
                                        <td className={`px-2.5 py-1 text-right whitespace-nowrap ${NUM}`}>
                                            <span className="text-slate-400">{f.antes}</span>
                                            <span className="mx-1 text-slate-300 dark:text-slate-600">»</span>
                                            <span className={f.cambio !== 0 ? 'font-semibold text-slate-900 dark:text-slate-100' : 'text-slate-500'}>{f.despues}</span>
                                        </td>
                                        <td className={`w-10 py-1 pr-2.5 text-right font-semibold ${NUM} ${colorCambio(f.cambio)}`}>{f.cambio !== 0 ? signo(f.cambio) : ''}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ))}
            </div>
            {ajuste.comentarios && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-medium text-slate-500 dark:text-slate-400">Comentarios:</span> {ajuste.comentarios}
                </p>
            )}
            {!ajuste.detalle_completo && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                    Ajuste anterior al detalle completo: solo se guardaron disponible, préstamo a clientes y deuda con proveedores.
                </p>
            )}
        </div>
    );
}
