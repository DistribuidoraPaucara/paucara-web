import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowLeft, Info, PackageX, Printer, Warehouse } from 'lucide-react';
import { useState } from 'react';

interface Detalle {
    id: number;
    producto: { id: number | null; nombre: string; sku: string | null; unidad: string | null };
    cantidad: number;
    costo_unitario: number;
    costo_total: number;
    costo_historico: boolean;
    stock_anterior: number;
    stock_posterior: number;
    lotes: { lote: string; cantidad: number }[];
}

interface Merma {
    id: number;
    numero: string;
    fecha: string | null;
    tipo_merma: string;
    tipo_label: string;
    estado: string;
    motivo: string;
    observaciones: string | null;
    costo_total: number;
    total_unidades: number;
    almacen: { id: number; nombre: string } | null;
    usuario: { id: number; name: string } | null;
    detalles: Detalle[];
}

interface PageProps extends InertiaPageProps {
    merma: Merma;
}

const NUM = 'font-mono tabular-nums tracking-tight';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TH = 'px-3 py-2 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

const bs = (n: number) => `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cant = (n: number) => Number(n || 0).toLocaleString('es-BO', { maximumFractionDigits: 2 });
const fechaHora = (iso: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
        ? iso
        : d.toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export default function VerMerma() {
    const { merma } = usePage<PageProps>().props;
    const [imprimir, setImprimir] = useState(false);
    const sinHistorico = merma.detalles.some((d) => !d.costo_historico);

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Inventario', href: '/inventario' },
                { title: 'Mermas', href: '/inventario/mermas' },
                { title: merma.numero, href: `/inventario/mermas/${merma.id}` },
            ]}
        >
            <Head title={`Merma ${merma.numero}`} />

            <div className="mx-auto w-full max-w-5xl space-y-3 p-3 sm:p-4">
                {/* Cabecera */}
                <div className={`${CARD} flex flex-wrap items-center gap-3 p-4`}>
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400">
                        <PackageX className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className={`${NUM} text-lg font-semibold text-slate-900 dark:text-slate-100`}>{merma.numero}</h1>
                            <span className="rounded-full bg-orange-50 px-2 py-0.5 text-xs font-medium text-orange-700 ring-1 ring-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:ring-orange-500/25">
                                {merma.tipo_label}
                            </span>
                            {merma.estado && merma.estado !== 'procesado' && (
                                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/25">
                                    {merma.estado}
                                </span>
                            )}
                        </div>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            {fechaHora(merma.fecha)}
                            {merma.usuario?.name && <> · registró {merma.usuario.name}</>}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link
                            href="/inventario/mermas"
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.04]"
                        >
                            <ArrowLeft className="h-4 w-4" /> Volver
                        </Link>
                        <button
                            type="button"
                            onClick={() => setImprimir(true)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.04]"
                        >
                            <Printer className="h-4 w-4" /> Imprimir
                        </button>
                    </div>
                </div>

                {/* KPIs */}
                <div
                    className={`${CARD} grid grid-cols-2 divide-slate-100 sm:grid-cols-4 sm:divide-x dark:divide-white/[0.06] [&>div]:border-slate-100 dark:[&>div]:border-white/[0.06]`}
                >
                    <div className="p-4">
                        <p className={EYEBROW}>Costo de la merma</p>
                        <p className={`${NUM} mt-1 text-2xl font-semibold text-orange-600 dark:text-orange-400`}>{bs(merma.costo_total)}</p>
                    </div>
                    <div className="p-4">
                        <p className={EYEBROW}>Unidades</p>
                        <p className={`${NUM} mt-1 text-xl font-semibold text-rose-600 dark:text-rose-400`}>{cant(merma.total_unidades)}</p>
                    </div>
                    <div className="border-t p-4 sm:border-t-0">
                        <p className={EYEBROW}>Productos</p>
                        <p className={`${NUM} mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100`}>{merma.detalles.length}</p>
                    </div>
                    <div className="border-t p-4 sm:border-t-0">
                        <p className={`${EYEBROW} flex items-center gap-1.5`}>
                            <Warehouse className="h-3.5 w-3.5" /> Almacén
                        </p>
                        <p className="mt-1 truncate text-base font-semibold text-slate-900 dark:text-slate-100">{merma.almacen?.nombre ?? '—'}</p>
                    </div>
                </div>

                {/* Motivo */}
                {(merma.motivo || merma.observaciones) && (
                    <div className={`${CARD} space-y-2 px-4 py-3`}>
                        {merma.motivo && (
                            <div>
                                <p className={EYEBROW}>Motivo</p>
                                <p className="mt-0.5 text-sm whitespace-pre-line text-slate-800 dark:text-slate-100">{merma.motivo}</p>
                            </div>
                        )}
                        {merma.observaciones && (
                            <div>
                                <p className={EYEBROW}>Observaciones</p>
                                <p className="mt-0.5 text-sm whitespace-pre-line text-slate-600 dark:text-slate-300">{merma.observaciones}</p>
                            </div>
                        )}
                    </div>
                )}

                {/* Detalle */}
                <div className={`${CARD} overflow-hidden`}>
                    <div className="px-4 pt-3 pb-2">
                        <span className={EYEBROW}>Productos dados de baja</span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-y border-slate-100 bg-slate-50/60 dark:border-white/[0.06] dark:bg-white/[0.02]">
                                <tr>
                                    <th className={`${TH} w-10 text-left`}>#</th>
                                    <th className={`${TH} text-left`}>Producto</th>
                                    <th className={`${TH} text-right`}>Cantidad</th>
                                    <th className={`${TH} hidden text-right md:table-cell`}>Stock</th>
                                    <th className={`${TH} text-right`}>Costo unit.</th>
                                    <th className={`${TH} text-right`}>Subtotal</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                {merma.detalles.map((d, i) => (
                                    <tr key={d.id} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                                        <td className="px-3 py-2 align-top text-xs text-slate-400">{i + 1}</td>
                                        <td className="px-3 py-2 align-top">
                                            <div className="text-slate-800 dark:text-slate-100">{d.producto.nombre}</div>
                                            <div className="text-[11px] text-slate-400">
                                                {d.producto.sku ?? 'sin SKU'}
                                                {d.lotes.length > 0 && (
                                                    <> · lote {d.lotes.map((l) => `${l.lote} (${cant(l.cantidad)})`).join(', ')}</>
                                                )}
                                            </div>
                                        </td>
                                        <td className={`${NUM} px-3 py-2 text-right align-top font-medium text-rose-600 dark:text-rose-400`}>
                                            −{cant(d.cantidad)}
                                            {d.producto.unidad && (
                                                <span className="ml-1 text-[11px] font-normal text-slate-400">{d.producto.unidad}</span>
                                            )}
                                        </td>
                                        <td
                                            className={`${NUM} hidden px-3 py-2 text-right align-top text-xs whitespace-nowrap text-slate-500 md:table-cell`}
                                        >
                                            {cant(d.stock_anterior)} → {cant(d.stock_posterior)}
                                        </td>
                                        <td className={`${NUM} px-3 py-2 text-right align-top text-slate-600 dark:text-slate-300`}>
                                            {bs(d.costo_unitario)}
                                            {!d.costo_historico && <span className="ml-0.5 text-amber-500">*</span>}
                                        </td>
                                        <td className={`${NUM} px-3 py-2 text-right align-top font-semibold text-slate-900 dark:text-slate-100`}>
                                            {bs(d.costo_total)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="border-t border-slate-200 bg-slate-50/60 dark:border-white/[0.08] dark:bg-white/[0.02]">
                                <tr>
                                    <td className="px-3 py-2" />
                                    <td className="px-3 py-2 text-xs font-medium text-slate-500 uppercase">Total</td>
                                    <td className={`${NUM} px-3 py-2 text-right font-medium text-rose-600 dark:text-rose-400`}>
                                        −{cant(merma.total_unidades)}
                                    </td>
                                    <td className="hidden md:table-cell" />
                                    <td />
                                    <td className={`${NUM} px-3 py-2 text-right font-semibold text-orange-600 dark:text-orange-400`}>
                                        {bs(merma.costo_total)}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>

                {sinHistorico && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/[0.07] dark:text-amber-300">
                        <Info className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                            * Esta merma es antigua y no guardó el costo por producto: se muestra el precio de costo actual. El total de arriba sí es
                            el registrado en su momento.
                        </span>
                    </div>
                )}
            </div>

            <OutputSelectionModal
                isOpen={imprimir}
                onClose={() => setImprimir(false)}
                documentoId={merma.id}
                tipoDocumento="merma"
                documentoInfo={{ numero: merma.numero, fecha: fechaHora(merma.fecha), monto: merma.costo_total }}
            />
        </AppLayout>
    );
}
