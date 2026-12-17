import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { AlertTriangle, ArrowLeft, Banknote, Loader2, Plus, QrCode, Trash2, TrendingUp, Wallet } from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';

interface TipoOperacion {
    id: number;
    codigo?: string;
    nombre: string;
}

interface CajaAbierta {
    apertura_id: number;
    caja: string | null;
    desde: string;
}

interface PageProps extends InertiaPageProps {
    tipos_operacion: TipoOperacion[];
    caja_abierta?: CajaAbierta | null;
}

interface Linea {
    key: number;
    tipo_operacion_caja_id: string;
    concepto: string;
    efectivo: string;
    transferencia: string;
}

type ErroresLinea = Partial<Record<'tipo' | 'concepto' | 'monto', string>>;

const NUM = 'font-mono tabular-nums tracking-tight';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CAMPO =
    'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:ring-white/10';
const CAMPO_ERROR = 'border-rose-400 dark:border-rose-500/60';

/** Ruta de regreso opcional (?volver=/cajas): solo rutas internas */
const rutaVolver = () => {
    if (typeof window === 'undefined') return null;
    const v = new URLSearchParams(window.location.search).get('volver');
    return v && v.startsWith('/') && !v.startsWith('//') ? v : null;
};

const bs = (n: number) => `Bs ${n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (v: string) => {
    const n = parseFloat(v.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
};

let siguienteKey = 1;
const nuevaLinea = (tipo = ''): Linea => ({
    key: siguienteKey++,
    tipo_operacion_caja_id: tipo,
    concepto: '',
    efectivo: '',
    transferencia: '',
});

export default function CreateIngreso() {
    const { tipos_operacion: tipos = [], caja_abierta: caja } = usePage<PageProps>().props;

    const fechaHoy = new Date().toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const tipoPorDefecto = tipos.length === 1 ? String(tipos[0].id) : '';

    const [descripcion, setDescripcion] = useState(`Salida diaria - ${fechaHoy}`);
    const [lineas, setLineas] = useState<Linea[]>(() => [nuevaLinea(tipoPorDefecto)]);
    const [intentado, setIntentado] = useState(false);
    const [erroresServidor, setErroresServidor] = useState<Record<string, string[]>>({});
    const [errorGeneral, setErrorGeneral] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [guardado, setGuardado] = useState<{ id: number; numero: string } | null>(null);
    const conceptoRefs = useRef<Record<number, HTMLInputElement | null>>({});

    const [volver] = useState(rutaVolver);

    const tipoDe = (id: string) => tipos.find((t) => String(t.id) === id);

    /** Concepto que se enviará: lo escrito, o el nombre del tipo si quedó vacío (el backend lo exige). */
    const conceptoFinal = (l: Linea) => l.concepto.trim() || tipoDe(l.tipo_operacion_caja_id)?.nombre || '';

    const erroresDe = (l: Linea, i: number): ErroresLinea => {
        const e: ErroresLinea = {};
        const srv = (campo: string) => erroresServidor[`detalles.${i}.${campo}`]?.[0];
        if (intentado && !l.tipo_operacion_caja_id) e.tipo = 'Elige el tipo';
        if (intentado && !conceptoFinal(l)) e.concepto = 'Escribe un concepto';
        if (intentado && num(l.efectivo) + num(l.transferencia) <= 0) e.monto = 'Ingresa un monto';
        e.tipo ??= srv('tipo_operacion_caja_id');
        e.concepto ??= srv('concepto');
        e.monto ??= srv('monto_efectivo') ?? srv('monto_transferencia');
        return e;
    };

    const totales = useMemo(() => {
        const efectivo = lineas.reduce((s, l) => s + num(l.efectivo), 0);
        const qr = lineas.reduce((s, l) => s + num(l.transferencia), 0);
        return { efectivo, qr, total: efectivo + qr };
    }, [lineas]);

    const lineasValidas = lineas.every((l) => l.tipo_operacion_caja_id && conceptoFinal(l) && num(l.efectivo) + num(l.transferencia) > 0);

    const actualizar = (key: number, cambios: Partial<Linea>) => {
        setLineas((prev) => prev.map((l) => (l.key === key ? { ...l, ...cambios } : l)));
        setErroresServidor({});
    };

    const agregar = () => {
        const ultima = lineas[lineas.length - 1];
        const nueva = nuevaLinea(ultima?.tipo_operacion_caja_id || tipoPorDefecto);
        setLineas((prev) => [...prev, nueva]);
        setTimeout(() => conceptoRefs.current[nueva.key]?.focus(), 0);
    };

    const quitar = (key: number) => {
        setLineas((prev) => prev.filter((l) => l.key !== key));
        setErroresServidor({});
    };

    const guardar = async (ev: FormEvent) => {
        ev.preventDefault();
        setIntentado(true);
        setErrorGeneral('');
        if (!lineasValidas || guardando) {
            toast.error('Revisa las líneas marcadas');
            return;
        }
        setGuardando(true);
        try {
            const { data } = await axios.post('/ingresos', {
                descripcion: descripcion.trim() || null,
                detalles: lineas.map((l) => ({
                    tipo_operacion_caja_id: Number(l.tipo_operacion_caja_id),
                    concepto: conceptoFinal(l),
                    monto_efectivo: num(l.efectivo),
                    monto_transferencia: num(l.transferencia),
                })),
            });
            if (data?.success) {
                toast.success(`Ingreso ${data.numero ?? ''} registrado`);
                setGuardado({ id: data.ingreso_id, numero: data.numero ?? `Ingreso #${data.ingreso_id}` });
            } else {
                setErrorGeneral(data?.message || 'No se pudo registrar el ingreso');
            }
        } catch (err: unknown) {
            const resp = axios.isAxiosError(err) ? err.response : undefined;
            if (resp?.status === 422 && resp.data?.errors) setErroresServidor(resp.data.errors);
            const msg = resp?.data?.message || 'Error al registrar el ingreso';
            setErrorGeneral(msg);
            toast.error(msg);
        } finally {
            setGuardando(false);
        }
    };

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Ingresos', href: '/ingresos' },
                { title: 'Nuevo', href: '/ingresos/create' },
            ]}
        >
            <Head title="Nuevo ingreso" />

            <form onSubmit={guardar} className="mx-auto w-full space-y-3 p-3 sm:p-4 lg:w-[min(100%,80vw_+_2rem)]">
                {/* Cabecera */}
                <div className={`${CARD} flex flex-wrap items-center gap-3 p-4`}>
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                        <TrendingUp className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Nuevo ingreso</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Aportes, cobros, devoluciones y otras entradas de dinero</p>
                    </div>
                    <Link
                        href={volver ?? '/ingresos'}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.04]"
                    >
                        <ArrowLeft className="h-4 w-4" /> Volver
                    </Link>
                </div>

                {/* Impacto en caja */}
                {caja ? (
                    <div className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm text-teal-800 dark:border-teal-500/20 dark:bg-teal-500/[0.07] dark:text-teal-300">
                        <Wallet className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                            Se sumará a tu caja <b>{caja.caja ?? `#${caja.apertura_id}`}</b> (abierta desde {caja.desde}). El efectivo entra al cajón
                            y lo de Transf./QR se registra como ingreso bancario.
                        </span>
                    </div>
                ) : (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/[0.07] dark:text-amber-300">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                            No tienes una caja abierta: el ingreso se registrará, pero <b>no se sumará a ninguna caja</b>.
                        </span>
                    </div>
                )}

                {errorGeneral && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/[0.07] dark:text-rose-300">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{errorGeneral}</span>
                    </div>
                )}

                <div className="grid gap-3 lg:grid-cols-[1fr_300px]">
                    {/* Líneas */}
                    <div className={`${CARD} overflow-hidden`}>
                        <div className="border-b border-slate-100 p-4 dark:border-white/[0.06]">
                            <label htmlFor="descripcion" className={EYEBROW}>
                                Descripción
                            </label>
                            <input
                                id="descripcion"
                                value={descripcion}
                                onChange={(e) => setDescripcion(e.target.value)}
                                placeholder="Ej.: Salida diaria, pago de quincena…"
                                maxLength={255}
                                className={`${CAMPO} mt-1.5`}
                            />
                        </div>

                        <div className="flex items-center justify-between px-4 pt-3 pb-2">
                            <span className={EYEBROW}>
                                Detalle · {lineas.length} {lineas.length === 1 ? 'línea' : 'líneas'}
                            </span>
                        </div>

                        <div className="hidden grid-cols-[1.2fr_2fr_120px_120px_110px_36px] gap-2 px-4 pb-1.5 text-[11px] font-medium tracking-wider text-slate-500 uppercase lg:grid dark:text-slate-400">
                            <span>Tipo</span>
                            <span>Concepto</span>
                            <span className="text-right">Efectivo</span>
                            <span className="text-right">Transf./QR</span>
                            <span className="text-right">Total</span>
                            <span />
                        </div>

                        <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                            {lineas.map((l, i) => {
                                const err = erroresDe(l, i);
                                const subtotal = num(l.efectivo) + num(l.transferencia);
                                const placeholder = conceptoFinal(l) || 'Concepto del ingreso';
                                return (
                                    <div
                                        key={l.key}
                                        className="grid grid-cols-2 gap-2 px-4 py-2.5 lg:grid-cols-[1.2fr_2fr_120px_120px_110px_36px] lg:items-start"
                                    >
                                        <div className="col-span-2 lg:col-span-1">
                                            <select
                                                aria-label="Tipo"
                                                value={l.tipo_operacion_caja_id}
                                                onChange={(e) => actualizar(l.key, { tipo_operacion_caja_id: e.target.value })}
                                                className={`${CAMPO} ${err.tipo ? CAMPO_ERROR : ''}`}
                                            >
                                                <option value="">Tipo…</option>
                                                {tipos.map((t) => (
                                                    <option key={t.id} value={t.id}>
                                                        {t.nombre}
                                                    </option>
                                                ))}
                                            </select>
                                            {err.tipo && <p className="mt-0.5 text-xs text-rose-600 dark:text-rose-400">{err.tipo}</p>}
                                        </div>

                                        <div className="col-span-2 lg:col-span-1">
                                            <input
                                                ref={(el) => {
                                                    conceptoRefs.current[l.key] = el;
                                                }}
                                                aria-label="Concepto"
                                                value={l.concepto}
                                                onChange={(e) => actualizar(l.key, { concepto: e.target.value })}
                                                placeholder={placeholder}
                                                maxLength={255}
                                                className={`${CAMPO} ${err.concepto ? CAMPO_ERROR : ''}`}
                                            />
                                            {err.concepto && <p className="mt-0.5 text-xs text-rose-600 dark:text-rose-400">{err.concepto}</p>}
                                        </div>

                                        <div>
                                            <div className="relative">
                                                <Banknote className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-teal-500" />
                                                <input
                                                    aria-label="Efectivo"
                                                    inputMode="decimal"
                                                    value={l.efectivo}
                                                    onChange={(e) => actualizar(l.key, { efectivo: e.target.value })}
                                                    onFocus={(e) => e.target.select()}
                                                    placeholder="0.00"
                                                    className={`${CAMPO} ${NUM} pl-7 text-right ${err.monto ? CAMPO_ERROR : ''}`}
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <div className="relative">
                                                <QrCode className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-blue-500" />
                                                <input
                                                    aria-label="Transferencia o QR"
                                                    inputMode="decimal"
                                                    value={l.transferencia}
                                                    onChange={(e) => actualizar(l.key, { transferencia: e.target.value })}
                                                    onFocus={(e) => e.target.select()}
                                                    placeholder="0.00"
                                                    className={`${CAMPO} ${NUM} pl-7 text-right ${err.monto ? CAMPO_ERROR : ''}`}
                                                />
                                            </div>
                                        </div>

                                        <div className="flex h-9 items-center justify-between lg:justify-end">
                                            <span className="text-xs text-slate-500 lg:hidden">Total línea</span>
                                            <span
                                                className={`${NUM} text-sm font-semibold ${subtotal > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}
                                            >
                                                {bs(subtotal)}
                                            </span>
                                        </div>

                                        <div className="flex h-9 items-center justify-end">
                                            {lineas.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => quitar(l.key)}
                                                    title="Quitar línea"
                                                    className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            )}
                                        </div>

                                        {err.monto && (
                                            <p className="col-span-2 -mt-1 text-xs text-rose-600 lg:col-span-6 dark:text-rose-400">{err.monto}</p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        <div className="border-t border-slate-100 p-3 dark:border-white/[0.06]">
                            <button
                                type="button"
                                onClick={agregar}
                                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 text-sm text-slate-600 hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-700 dark:border-white/[0.12] dark:text-slate-300 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/[0.06] dark:hover:text-emerald-300"
                            >
                                <Plus className="h-4 w-4" /> Agregar línea
                            </button>
                        </div>
                    </div>

                    {/* Resumen */}
                    <aside className={`${CARD} h-fit p-4 lg:sticky lg:top-4`}>
                        <p className={EYEBROW}>Total del ingreso</p>
                        <p className={`${NUM} mt-1 text-3xl font-semibold text-emerald-600 dark:text-emerald-400`}>{bs(totales.total)}</p>

                        <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm dark:border-white/[0.06]">
                            <div className="flex items-center justify-between">
                                <dt className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                    <Banknote className="h-3.5 w-3.5 text-teal-500" /> Efectivo (cajón)
                                </dt>
                                <dd className={`${NUM} font-medium text-teal-700 dark:text-teal-400`}>{bs(totales.efectivo)}</dd>
                            </div>
                            <div className="flex items-center justify-between">
                                <dt className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                    <QrCode className="h-3.5 w-3.5 text-blue-500" /> Transf./QR (banco)
                                </dt>
                                <dd className={`${NUM} font-medium text-blue-700 dark:text-blue-400`}>{bs(totales.qr)}</dd>
                            </div>
                        </dl>

                        <button
                            type="submit"
                            disabled={guardando || !!guardado}
                            className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <TrendingUp className="h-4 w-4" />}
                            {guardando ? 'Guardando…' : 'Registrar ingreso'}
                        </button>
                        <button
                            type="button"
                            onClick={() => router.visit(volver ?? '/ingresos')}
                            className="mt-2 h-9 w-full rounded-lg text-sm text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/[0.04]"
                        >
                            Cancelar
                        </button>
                        <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">
                            Si dejas el concepto vacío se usa el nombre del tipo.
                        </p>
                    </aside>
                </div>
            </form>

            {guardado && (
                <OutputSelectionModal
                    isOpen
                    onClose={() => router.visit(volver ?? `/ingresos/${guardado.id}`)}
                    documentoId={guardado.id}
                    tipoDocumento="ingreso"
                    documentoInfo={{
                        numero: guardado.numero,
                        fecha: new Date().toLocaleDateString('es-BO'),
                        monto: totales.total,
                    }}
                />
            )}
        </AppLayout>
    );
}
