import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/presentation/components/ui/alert-dialog';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { AlertTriangle, ArrowLeft, Ban, Banknote, Info, Loader2, Printer, QrCode, TrendingDown, Wallet } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';

type Monto = number | string | null | undefined;

interface Detalle {
    id: number;
    concepto: string | null;
    tipo_operacion?: { id: number; nombre: string } | null;
    monto_efectivo?: Monto;
    monto_transferencia?: Monto;
    subtotal?: Monto;
}

interface Egreso {
    id: number;
    numero: string;
    tipo_operacion: { nombre: string } | null;
    estado_documento: { nombre: string; codigo: string } | null;
    usuario: { name: string } | null;
    fecha: string;
    descripcion: string | null;
    total: Monto;
    estado_pago?: string | null;
    detalles: Detalle[];
}

interface MovimientoCaja {
    id: number;
    monto: number;
    tipo_pago: string | null;
    caja: string | null;
    apertura_id: number | null;
}

interface PageProps extends InertiaPageProps {
    egreso: Egreso;
    movimientos_caja?: MovimientoCaja[];
}

const NUM = 'font-mono tabular-nums tracking-tight';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TH = 'px-3 py-2 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

const n = (v: Monto) => Number(v || 0);
const bs = (v: Monto) => `Bs ${n(v).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fechaHora = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export default function ShowEgreso() {
    const { egreso, movimientos_caja: movimientos = [] } = usePage<PageProps>().props;
    const [imprimir, setImprimir] = useState(false);
    const [confirmarAnular, setConfirmarAnular] = useState(false);
    const [anulando, setAnulando] = useState(false);

    const anulado = egreso.estado_documento?.codigo === 'ANULADO';
    const anulable = egreso.estado_documento?.codigo === 'APROBADO';
    const efectivo = egreso.detalles.reduce((s, d) => s + n(d.monto_efectivo), 0);
    const qr = egreso.detalles.reduce((s, d) => s + n(d.monto_transferencia), 0);
    const total = n(egreso.total) || efectivo + qr;
    const cajas = [...new Set(movimientos.map((m) => m.caja).filter(Boolean))];

    const anular = async () => {
        setAnulando(true);
        try {
            await axios.post(`/api/egresos/${egreso.id}/anular`);
            toast.success(`Egreso ${egreso.numero} anulado`);
            setConfirmarAnular(false);
            router.reload();
        } catch (err: unknown) {
            const msg = (axios.isAxiosError(err) && err.response?.data?.message) || 'No se pudo anular el egreso';
            toast.error(msg);
        } finally {
            setAnulando(false);
        }
    };

    const pill = anulado
        ? 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-white/[0.06] dark:text-slate-400 dark:ring-white/10'
        : egreso.estado_pago === 'PENDIENTE'
          ? 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20'
          : 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/20';
    const pillTexto = anulado ? 'Anulado' : egreso.estado_pago === 'PENDIENTE' ? 'Pendiente' : 'Pagada';

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Egresos', href: '/egresos' },
                { title: egreso.numero, href: `/egresos/${egreso.id}` },
            ]}
        >
            <Head title={`Egreso ${egreso.numero}`} />

            <div className="mx-auto w-full space-y-3 p-3 sm:p-4 lg:w-[min(100%,80vw_+_2rem)]">
                {/* Cabecera */}
                <div className={`${CARD} flex flex-wrap items-center gap-3 p-4`}>
                    <div
                        className={`flex h-10 w-10 items-center justify-center rounded-lg ${anulado ? 'bg-slate-100 text-slate-500 dark:bg-white/[0.06]' : 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400'}`}
                    >
                        {anulado ? <Ban className="h-5 w-5" /> : <TrendingDown className="h-5 w-5" />}
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1
                                className={`${NUM} text-lg font-semibold text-slate-900 dark:text-slate-100 ${anulado ? 'line-through decoration-slate-400' : ''}`}
                            >
                                {egreso.numero}
                            </h1>
                            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${pill}`}>{pillTexto}</span>
                            <span className="text-xs text-slate-400">#{egreso.id}</span>
                        </div>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            {fechaHora(egreso.fecha)}
                            {egreso.usuario?.name && <> · registró {egreso.usuario.name}</>}
                            {egreso.tipo_operacion?.nombre && <> · {egreso.tipo_operacion.nombre}</>}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link
                            href="/egresos"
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
                        {anulable && (
                            <button
                                type="button"
                                onClick={() => setConfirmarAnular(true)}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-sm text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10"
                            >
                                <Ban className="h-4 w-4" /> Anular
                            </button>
                        )}
                    </div>
                </div>

                {anulado && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-300">
                        <Info className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>Este egreso fue anulado: sus montos ya no se descuentan de la caja.</span>
                    </div>
                )}

                {/* Montos */}
                <div
                    className={`${CARD} grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-white/[0.06]`}
                >
                    <div className="p-4">
                        <p className={EYEBROW}>Total del egreso</p>
                        <p
                            className={`${NUM} mt-1 text-2xl font-semibold ${anulado ? 'text-slate-400 line-through' : 'text-rose-600 dark:text-rose-400'}`}
                        >
                            {bs(total)}
                        </p>
                    </div>
                    <div className="p-4">
                        <p className={`${EYEBROW} flex items-center gap-1.5`}>
                            <Banknote className="h-3.5 w-3.5 text-emerald-500" /> Efectivo (cajón)
                        </p>
                        <p className={`${NUM} mt-1 text-xl font-semibold text-emerald-700 dark:text-emerald-400`}>{bs(efectivo)}</p>
                    </div>
                    <div className="p-4">
                        <p className={`${EYEBROW} flex items-center gap-1.5`}>
                            <QrCode className="h-3.5 w-3.5 text-blue-500" /> Transf./QR (banco)
                        </p>
                        <p className={`${NUM} mt-1 text-xl font-semibold text-blue-700 dark:text-blue-400`}>{bs(qr)}</p>
                    </div>
                </div>

                {egreso.descripcion && (
                    <div className={`${CARD} px-4 py-3`}>
                        <p className={EYEBROW}>Descripción</p>
                        <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{egreso.descripcion}</p>
                    </div>
                )}

                {/* Detalle */}
                <div className={`${CARD} overflow-hidden`}>
                    <div className="flex items-center justify-between px-4 pt-3 pb-2">
                        <span className={EYEBROW}>
                            Detalle · {egreso.detalles.length} {egreso.detalles.length === 1 ? 'línea' : 'líneas'}
                        </span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-y border-slate-100 bg-slate-50/60 dark:border-white/[0.06] dark:bg-white/[0.02]">
                                <tr>
                                    <th className={`${TH} w-10 text-left`}>#</th>
                                    <th className={`${TH} text-left`}>Concepto</th>
                                    <th className={`${TH} hidden text-left md:table-cell`}>Tipo</th>
                                    <th className={`${TH} text-right`}>Efectivo</th>
                                    <th className={`${TH} text-right`}>Transf./QR</th>
                                    <th className={`${TH} text-right`}>Total</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                {egreso.detalles.map((d, i) => {
                                    const sub = n(d.monto_efectivo) + n(d.monto_transferencia);
                                    return (
                                        <tr key={d.id} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                                            <td className="px-3 py-2 text-xs text-slate-400">{i + 1}</td>
                                            <td className="px-3 py-2 text-slate-800 dark:text-slate-100">
                                                {d.concepto || <span className="text-slate-400">Sin concepto</span>}
                                                {d.tipo_operacion?.nombre && (
                                                    <span className="block text-xs text-slate-500 md:hidden">{d.tipo_operacion.nombre}</span>
                                                )}
                                            </td>
                                            <td className="hidden px-3 py-2 text-slate-600 md:table-cell dark:text-slate-300">
                                                {d.tipo_operacion?.nombre ?? '—'}
                                            </td>
                                            <td
                                                className={`${NUM} px-3 py-2 text-right ${n(d.monto_efectivo) ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`}
                                            >
                                                {bs(d.monto_efectivo)}
                                            </td>
                                            <td
                                                className={`${NUM} px-3 py-2 text-right ${n(d.monto_transferencia) ? 'text-blue-700 dark:text-blue-400' : 'text-slate-400'}`}
                                            >
                                                {bs(d.monto_transferencia)}
                                            </td>
                                            <td className={`${NUM} px-3 py-2 text-right font-semibold text-slate-900 dark:text-slate-100`}>
                                                {bs(sub)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot className="border-t border-slate-200 bg-slate-50/60 dark:border-white/[0.08] dark:bg-white/[0.02]">
                                <tr>
                                    <td className="px-3 py-2" />
                                    <td className="px-3 py-2 text-xs font-medium text-slate-500 uppercase">Total</td>
                                    <td className="hidden md:table-cell" />
                                    <td className={`${NUM} px-3 py-2 text-right font-medium text-emerald-700 dark:text-emerald-400`}>
                                        {bs(efectivo)}
                                    </td>
                                    <td className={`${NUM} px-3 py-2 text-right font-medium text-blue-700 dark:text-blue-400`}>{bs(qr)}</td>
                                    <td className={`${NUM} px-3 py-2 text-right font-semibold text-rose-600 dark:text-rose-400`}>{bs(total)}</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>

                {/* Impacto en caja */}
                {!anulado &&
                    (movimientos.length > 0 ? (
                        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/[0.07] dark:text-emerald-300">
                            <Wallet className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>
                                Descontado de la caja <b>{cajas.join(', ') || `apertura #${movimientos[0].apertura_id}`}</b> en {movimientos.length}{' '}
                                {movimientos.length === 1 ? 'movimiento' : 'movimientos'} (
                                {movimientos.map((m) => `${m.tipo_pago ?? 'Pago'} ${bs(Math.abs(m.monto))}`).join(' · ')}).
                            </span>
                        </div>
                    ) : (
                        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/[0.07] dark:text-amber-300">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>Este egreso no está descontado de ninguna caja (no había caja abierta al registrarlo).</span>
                        </div>
                    ))}
            </div>

            <AlertDialog open={confirmarAnular} onOpenChange={(o) => !anulando && setConfirmarAnular(o)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Anular el egreso {egreso.numero}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Se anulará el egreso por {bs(total)}
                            {movimientos.length > 0 && <> y se quitarán sus {movimientos.length} movimientos de la caja, devolviendo el monto</>}.
                            Esta acción no se puede deshacer.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={anulando}>Cancelar</AlertDialogCancel>
                        <button
                            type="button"
                            onClick={anular}
                            disabled={anulando}
                            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-rose-600 px-4 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                            {anulando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />}
                            {anulando ? 'Anulando…' : 'Sí, anular'}
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <OutputSelectionModal
                isOpen={imprimir}
                onClose={() => setImprimir(false)}
                documentoId={egreso.id}
                tipoDocumento="egreso"
                documentoInfo={{ numero: egreso.numero, fecha: fechaHora(egreso.fecha), monto: total }}
            />
        </AppLayout>
    );
}
