import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/presentation/components/ui/select';
import { Textarea } from '@/presentation/components/ui/textarea';
import { useForm } from '@inertiajs/react';
import { AlertTriangle, ArrowLeftRight, Banknote, Check, Loader2, MapPin, Plus, Unlock, Wallet, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';

interface Caja {
    id: number;
    nombre: string;
    ubicacion: string;
    monto_inicial_dia: number;
    activa: boolean;
}

interface Props {
    show: boolean;
    onClose: () => void;
    cajas: Caja[];
    cajaUsuarioId?: number;
}

const NUM = 'font-mono tabular-nums tracking-tight';
const EYEBROW = 'text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400';

const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('es-BO', { style: 'currency', currency: 'BOB', minimumFractionDigits: 2 }).format(amount || 0);

export default function AperturaCajaModal({ show, onClose, cajas, cajaUsuarioId }: Props) {
    const { data, setData, post, processing, errors, reset, clearErrors } = useForm({
        caja_id: cajaUsuarioId?.toString() || '',
        monto_apertura_efectivo: '',
        monto_apertura_transferencia: '',
        observaciones: '',
    });
    const [conTransferencia, setConTransferencia] = useState(false);

    const cajasActivas = cajas.filter((c) => c.activa !== false);
    const cajaSel = cajas.find((c) => c.id.toString() === data.caja_id);
    const sugerido = Number(cajaSel?.monto_inicial_dia || 0);
    const efectivo = parseFloat(data.monto_apertura_efectivo) || 0;
    const transferencia = conTransferencia ? parseFloat(data.monto_apertura_transferencia) || 0 : 0;
    const total = efectivo + transferencia;
    const difiereDelSugerido = sugerido > 0 && data.monto_apertura_efectivo !== '' && Math.abs(efectivo - sugerido) >= 0.01;
    const errorGeneral = (errors as Record<string, string | undefined>).caja;

    // Al abrir: preseleccionar la caja del usuario (o la única activa) y limpiar
    useEffect(() => {
        if (!show) return;
        const porDefecto = cajaUsuarioId ?? (cajasActivas.length === 1 ? cajasActivas[0].id : undefined);
        setData((d) => ({ ...d, caja_id: d.caja_id || porDefecto?.toString() || '' }));
        clearErrors();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show, cajaUsuarioId]);

    const cerrar = () => {
        if (processing) return;
        reset();
        setConTransferencia(false);
        onClose();
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        post('/cajas/abrir', {
            onSuccess: () => {
                toast.success('Caja abierta');
                reset();
                setConTransferencia(false);
                onClose();
            },
            onError: (errs) => {
                Object.values(errs).forEach((error) => toast.error(error as string));
            },
        });
    };

    return (
        <Dialog open={show} onOpenChange={(abierto) => !abierto && cerrar()}>
            <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[480px] dark:border-white/[0.07] dark:bg-[#10151c]">
                <DialogHeader className="border-b border-slate-200 px-6 py-4 text-left dark:border-white/[0.07]">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white dark:bg-emerald-500">
                            <Unlock className="h-5 w-5" />
                        </div>
                        <div>
                            <DialogTitle className="text-base font-semibold tracking-tight">Abrir caja</DialogTitle>
                            <DialogDescription className="mt-0.5 text-xs">Elige la caja y cuenta el efectivo con el que empiezas.</DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                    <div className="space-y-5 overflow-y-auto px-6 py-5">
                        {errorGeneral && (
                            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                {errorGeneral}
                            </div>
                        )}

                        {/* Caja */}
                        <div className="space-y-2">
                            <p className={EYEBROW}>Caja</p>
                            {cajasActivas.length > 0 && cajasActivas.length <= 4 ? (
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {cajasActivas.map((caja) => {
                                        const activa = data.caja_id === caja.id.toString();
                                        return (
                                            <button
                                                key={caja.id}
                                                type="button"
                                                onClick={() => setData('caja_id', caja.id.toString())}
                                                aria-pressed={activa}
                                                className={`relative flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                                                    activa
                                                        ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500 dark:border-emerald-400 dark:bg-emerald-500/10 dark:ring-emerald-400'
                                                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-white/[0.08] dark:hover:bg-white/[0.04]'
                                                }`}
                                            >
                                                <Wallet
                                                    className={`mt-0.5 h-4 w-4 shrink-0 ${activa ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}
                                                />
                                                <span className="min-w-0">
                                                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                                                        {caja.nombre}
                                                    </span>
                                                    {caja.ubicacion && (
                                                        <span className="flex items-center gap-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                                            <MapPin className="h-3 w-3 shrink-0" /> {caja.ubicacion}
                                                        </span>
                                                    )}
                                                </span>
                                                {activa && (
                                                    <Check className="absolute top-2 right-2 h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            ) : (
                                <Select value={data.caja_id} onValueChange={(value) => setData('caja_id', value)}>
                                    <SelectTrigger className="dark:border-white/[0.1] dark:bg-white/[0.03]">
                                        <SelectValue placeholder={cajasActivas.length ? 'Selecciona una caja' : 'No hay cajas activas'} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {cajasActivas.map((caja) => (
                                            <SelectItem key={caja.id} value={caja.id.toString()}>
                                                {caja.nombre}
                                                {caja.ubicacion ? ` · ${caja.ubicacion}` : ''}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                            {errors.caja_id && <p className="text-sm text-rose-600 dark:text-rose-400">{errors.caja_id}</p>}
                        </div>

                        {/* Efectivo inicial */}
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <Label htmlFor="monto_apertura_efectivo" className="flex items-center gap-1.5 text-sm font-medium">
                                    <Banknote className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Efectivo inicial (Bs)
                                </Label>
                                {sugerido > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setData('monto_apertura_efectivo', sugerido.toFixed(2))}
                                        className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                                    >
                                        Usar sugerido {formatCurrency(sugerido)}
                                    </button>
                                )}
                            </div>
                            <div className="relative">
                                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-slate-400">Bs</span>
                                <Input
                                    id="monto_apertura_efectivo"
                                    type="number"
                                    inputMode="decimal"
                                    step="0.01"
                                    min="0"
                                    autoFocus
                                    value={data.monto_apertura_efectivo}
                                    onChange={(e) => setData('monto_apertura_efectivo', e.target.value)}
                                    placeholder="0.00"
                                    className={`h-12 pl-10 text-right text-2xl font-semibold md:text-2xl ${NUM} dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100`}
                                />
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Cuenta los billetes y monedas que hay en la caja ahora. Déjalo vacío si empiezas sin efectivo.
                            </p>
                            {difiereDelSugerido && (
                                <p className="text-xs text-amber-700 dark:text-amber-300">
                                    Es distinto al sugerido ({formatCurrency(sugerido)}). Si es correcto, anota el motivo en observaciones.
                                </p>
                            )}
                            {errors.monto_apertura_efectivo && (
                                <p className="text-sm text-rose-600 dark:text-rose-400">{errors.monto_apertura_efectivo}</p>
                            )}
                        </div>

                        {/* Transferencia / QR (opcional, poco frecuente) */}
                        {conTransferencia ? (
                            <div className="space-y-1.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3 dark:border-blue-500/25 dark:bg-blue-500/[0.06]">
                                <div className="flex items-center justify-between">
                                    <Label
                                        htmlFor="monto_apertura_transferencia"
                                        className="flex items-center gap-1.5 text-sm font-medium text-blue-800 dark:text-blue-200"
                                    >
                                        <ArrowLeftRight className="h-4 w-4" /> Saldo inicial Transf./QR (Bs)
                                    </Label>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setConTransferencia(false);
                                            setData('monto_apertura_transferencia', '');
                                        }}
                                        aria-label="Quitar saldo por transferencia"
                                        className="rounded p-0.5 text-blue-500 hover:bg-blue-100 dark:hover:bg-blue-500/20"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                                <Input
                                    id="monto_apertura_transferencia"
                                    type="number"
                                    inputMode="decimal"
                                    step="0.01"
                                    min="0"
                                    value={data.monto_apertura_transferencia}
                                    onChange={(e) => setData('monto_apertura_transferencia', e.target.value)}
                                    placeholder="0.00"
                                    className={`text-right ${NUM} dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100`}
                                />
                                <p className="text-[11px] text-blue-700/80 dark:text-blue-300/80">No es dinero físico: no se cuenta en el cajón.</p>
                                {errors.monto_apertura_transferencia && (
                                    <p className="text-sm text-rose-600 dark:text-rose-400">{errors.monto_apertura_transferencia}</p>
                                )}
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setConTransferencia(true)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline dark:text-blue-300"
                            >
                                <Plus className="h-3.5 w-3.5" /> Agregar saldo inicial por Transf./QR
                            </button>
                        )}

                        {/* Resumen */}
                        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-500/25 dark:bg-amber-500/10">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold tracking-wider text-amber-800/80 uppercase dark:text-amber-300/80">
                                    Monto de apertura
                                </span>
                                <span className={`text-xl font-semibold text-amber-700 dark:text-amber-300 ${NUM}`}>{formatCurrency(total)}</span>
                            </div>
                            {conTransferencia && (
                                <div className={`mt-1.5 space-y-0.5 border-t border-amber-200/80 pt-1.5 text-xs dark:border-amber-500/20 ${NUM}`}>
                                    <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                                        <span>Efectivo</span>
                                        <span>{formatCurrency(efectivo)}</span>
                                    </div>
                                    <div className="flex justify-between text-blue-700 dark:text-blue-300">
                                        <span>Transf./QR</span>
                                        <span>{formatCurrency(transferencia)}</span>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Observaciones */}
                        <div className="space-y-1.5">
                            <Label htmlFor="observaciones" className="text-sm font-medium">
                                Observaciones <span className="font-normal text-slate-400">(opcional)</span>
                            </Label>
                            <Textarea
                                id="observaciones"
                                value={data.observaciones}
                                onChange={(e) => setData('observaciones', e.target.value)}
                                placeholder="Notas sobre la apertura…"
                                rows={2}
                                maxLength={500}
                                className="dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100"
                            />
                            {errors.observaciones && <p className="text-sm text-rose-600 dark:text-rose-400">{errors.observaciones}</p>}
                        </div>
                    </div>

                    {/* Pie */}
                    <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-6 py-3 dark:border-white/[0.07] dark:bg-white/[0.02]">
                        <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {cajaSel ? (
                                <>
                                    Abrirás <strong className="text-slate-700 dark:text-slate-200">{cajaSel.nombre}</strong>
                                </>
                            ) : (
                                'Selecciona una caja'
                            )}
                        </span>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={cerrar}
                                disabled={processing}
                                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={processing || !data.caja_id}
                                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlock className="h-4 w-4" />}
                                {processing ? 'Abriendo…' : 'Abrir caja'}
                            </button>
                        </div>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
