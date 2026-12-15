import React, { useEffect, useRef, useState } from 'react';
import { useForm } from '@inertiajs/react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { Textarea } from '@/presentation/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/presentation/components/ui/select';
import toast from 'react-hot-toast';
import { CATEGORIAS_GASTO, CATEGORIAS_PAGO_SUELDO, CATEGORIAS_ANTICIPO } from '@/constants/categorias-gasto';
import { AlertTriangle, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, FileText, ImageIcon, Loader2, Paperclip, Wallet, X } from 'lucide-react';

interface TipoOperacion {
    id: number;
    codigo: string;
    nombre: string;
}

interface TipoPago {
    id: number;
    codigo: string;
    nombre: string;
}

interface MovimientoRegistrado {
    ids: number[];
    tipo_operacion: unknown;
    monto_total: number;
    movimientos_count: number;
    observaciones: string;
}

interface Props {
    show: boolean;
    onClose: () => void;
    tiposOperacion?: TipoOperacion[];
    tiposOperacionClasificados?: Record<string, TipoOperacion[]>;
    tiposPago?: TipoPago[];
    onSuccessWithMovement?: (movimiento: MovimientoRegistrado) => void;
    efectivoEnCaja?: number | null; // efectivo esperado actual, para mostrar el efecto del movimiento
}

/**
 * Modal dedicado a INGRESOS y EGRESOS manuales de caja.
 * (Apertura, cierre y ajustes tienen sus propios flujos.)
 */
type Direccion = 'ENTRADA' | 'SALIDA';

const NUM = 'font-mono tabular-nums tracking-tight';

const DIR: Record<
    Direccion,
    { titulo: string; singular: string; Icon: typeof ArrowUpRight; tile: string; selector: string; chipActivo: string; chipHover: string; boton: string; texto: string; caja: string }
> = {
    ENTRADA: {
        titulo: 'Ingreso',
        singular: 'ingreso',
        Icon: ArrowDownLeft,
        tile: 'bg-emerald-600 dark:bg-emerald-500',
        selector: 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500/20 dark:border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-200',
        chipActivo: 'border-emerald-500 bg-emerald-50 font-medium text-emerald-800 dark:border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-200',
        chipHover: 'hover:border-emerald-300 hover:bg-emerald-50/60 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/10',
        boton: 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400',
        texto: 'text-emerald-700 dark:text-emerald-300',
        caja: 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/25 dark:bg-emerald-500/10',
    },
    SALIDA: {
        titulo: 'Egreso',
        singular: 'egreso',
        Icon: ArrowUpRight,
        tile: 'bg-rose-600 dark:bg-rose-500',
        selector: 'border-rose-500 bg-rose-50 text-rose-800 ring-2 ring-rose-500/20 dark:border-rose-400 dark:bg-rose-500/15 dark:text-rose-200',
        chipActivo: 'border-rose-500 bg-rose-50 font-medium text-rose-800 dark:border-rose-400 dark:bg-rose-500/15 dark:text-rose-200',
        chipHover: 'hover:border-rose-300 hover:bg-rose-50/60 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/10',
        boton: 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400',
        texto: 'text-rose-700 dark:text-rose-300',
        caja: 'border-rose-200 bg-rose-50/70 dark:border-rose-500/25 dark:bg-rose-500/10',
    },
};

const formatBs = (n: number) => `Bs ${n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const TIPOS_ARCHIVO = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const seccion = 'text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400';

export default function RegistrarMovimientoModal({
    show,
    onClose,
    tiposOperacionClasificados = { ENTRADA: [], SALIDA: [], AJUSTE: [] },
    onSuccessWithMovement,
    efectivoEnCaja = null,
}: Props) {
    const { data, setData, errors, reset } = useForm({
        tipo_operacion_id: '',
        monto_efectivo: '',
        monto_transferencia: '',
        numero_documento: '',
        categoria: '',
        observaciones: '',
        comprobante: null as File | null,
    });

    const [direccion, setDireccion] = useState<Direccion>('SALIDA');
    const [enviando, setEnviando] = useState(false); // el POST usa fetch, no useForm: evita doble envío
    const [previewURL, setPreviewURL] = useState<string | null>(null);
    const [arrastrando, setArrastrando] = useState(false);
    const inputArchivo = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!show) {
            setPreviewURL(null);
            setArrastrando(false);
        }
    }, [show]);

    const estilo = DIR[direccion];
    const tiposDireccion = tiposOperacionClasificados[direccion] || [];
    const tipoSeleccionado = tiposDireccion.find((t) => t.id.toString() === data.tipo_operacion_id) || null;

    const esGasto = tipoSeleccionado?.codigo === 'GASTOS';
    const esPagoSueldo = tipoSeleccionado?.codigo === 'PAGO_SUELDO';
    const esAnticipo = tipoSeleccionado?.codigo === 'ANTICIPO';
    const requiereCategoria = esGasto || esPagoSueldo || esAnticipo;
    const esSalida = direccion === 'SALIDA';

    const montoEfectivo = parseFloat(data.monto_efectivo) || 0;
    const montoTransferencia = parseFloat(data.monto_transferencia) || 0;
    const montoTotal = montoEfectivo + montoTransferencia;

    // Efecto en el efectivo del cajón (las transferencias/QR no lo tocan)
    const deltaEfectivo = esSalida ? -montoEfectivo : montoEfectivo;
    const hayEfectivo = efectivoEnCaja !== null && efectivoEnCaja !== undefined;
    const efectivoDespues = hayEfectivo ? efectivoEnCaja + deltaEfectivo : null;
    const efectivoInsuficiente = esSalida && hayEfectivo && montoEfectivo > 0 && (efectivoDespues as number) < 0;

    const faltante = !tipoSeleccionado
        ? `Elige el tipo de ${estilo.singular}`
        : requiereCategoria && !data.categoria
          ? 'Falta elegir la categoría'
          : montoTotal <= 0
            ? 'Ingresa el monto'
            : null;
    const puedeEnviar = !enviando && !faltante;

    const cambiarDireccion = (d: Direccion) => {
        if (d === direccion) return;
        setDireccion(d);
        setData((prev) => ({ ...prev, tipo_operacion_id: '', categoria: '' }));
    };

    const cerrar = () => {
        if (!enviando) onClose();
    };

    const tomarArchivo = (archivo?: File | null) => {
        if (!archivo) return;
        if (archivo.size > 10 * 1024 * 1024) return void toast.error('El archivo no debe superar 10MB');
        if (!TIPOS_ARCHIVO.includes(archivo.type)) return void toast.error('Solo se permiten JPG, PNG, WebP o PDF');
        setData('comprobante', archivo);
        if (archivo.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onloadend = () => setPreviewURL(reader.result as string);
            reader.readAsDataURL(archivo);
        } else {
            setPreviewURL(null);
        }
    };

    const limpiarArchivo = () => {
        setData('comprobante', null);
        setPreviewURL(null);
        if (inputArchivo.current) inputArchivo.current.value = '';
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!puedeEnviar) return;
        setEnviando(true);

        // multipart para que el comprobante llegue al backend
        const form = new FormData();
        form.append('tipo_operacion_id', data.tipo_operacion_id);
        form.append('monto_efectivo', String(montoEfectivo));
        form.append('monto_transferencia', String(montoTransferencia));
        if (data.numero_documento) form.append('numero_documento', data.numero_documento);
        if (data.categoria) form.append('categoria', data.categoria);
        if (data.observaciones) form.append('observaciones', data.observaciones);
        if (data.comprobante) form.append('comprobante', data.comprobante);

        try {
            const response = await fetch('/cajas/movimientos-json', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content || '',
                },
                body: form,
            });

            if (!(response.headers.get('content-type') || '').includes('application/json')) {
                throw new Error(`Error del servidor (${response.status})`);
            }
            const result = await response.json();

            if (!response.ok) {
                const primerError = result.errors ? (Object.values(result.errors).flat()[0] as string) : null;
                throw new Error(primerError || result.message || 'Error al registrar movimiento');
            }
            if (!result.movimientos_ids || result.movimientos_ids.length === 0) {
                throw new Error('No se obtuvo ID de movimiento del backend');
            }

            toast.success(result.movimientos_count > 1 ? `${result.movimientos_count} movimientos registrados` : `${estilo.titulo} registrado`);

            onSuccessWithMovement?.({
                ids: result.movimientos_ids,
                tipo_operacion: result.tipo_operacion || tipoSeleccionado,
                monto_total: montoTotal,
                movimientos_count: result.movimientos_count,
                observaciones: data.observaciones,
            });

            reset();
            setPreviewURL(null);
            onClose();
        } catch (error) {
            console.error('❌ [RegistrarMovimientoModal]', error);
            toast.error(error instanceof Error ? error.message : 'Error al registrar movimiento');
        } finally {
            setEnviando(false);
        }
    };

    const categorias = esGasto ? CATEGORIAS_GASTO : esPagoSueldo ? CATEGORIAS_PAGO_SUELDO : CATEGORIAS_ANTICIPO;
    const Icono = estilo.Icon;

    return (
        <Dialog open={show} onOpenChange={(o) => !o && cerrar()}>
            <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[920px] dark:border-white/[0.07] dark:bg-[#10151c]">
                <DialogHeader className="border-b border-slate-200 px-6 py-4 dark:border-white/[0.07]">
                    <div className="flex items-center gap-3">
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition-colors ${estilo.tile}`}>
                            <Icono className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 text-left">
                            <DialogTitle className="text-base font-semibold tracking-tight">
                                Registrar {estilo.singular}
                                {tipoSeleccionado ? ` · ${tipoSeleccionado.nombre}` : ''}
                            </DialogTitle>
                            <DialogDescription className="mt-0.5 text-xs">
                                {esSalida ? 'Dinero que sale de la caja: gastos, compras, sueldos, anticipos…' : 'Dinero que entra a la caja fuera de una venta: cobros, devoluciones…'}
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
                    <div className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-5">
                        {/* ── Qué es ── */}
                        <div className="space-y-5 bg-slate-50/70 px-6 py-5 md:col-span-3 dark:bg-white/[0.02]">
                            {/* Ingreso / Egreso */}
                            <div className="grid grid-cols-2 gap-2">
                                {(['SALIDA', 'ENTRADA'] as Direccion[]).map((d) => {
                                    const D = DIR[d];
                                    const activo = d === direccion;
                                    return (
                                        <button
                                            key={d}
                                            type="button"
                                            onClick={() => cambiarDireccion(d)}
                                            className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${
                                                activo
                                                    ? D.selector
                                                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-white/[0.08] dark:bg-white/[0.02] dark:text-slate-300'
                                            }`}
                                        >
                                            <span
                                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${activo ? `${D.tile} text-white` : 'bg-slate-100 text-slate-500 dark:bg-white/[0.06]'}`}
                                            >
                                                <D.Icon className="h-4 w-4" />
                                            </span>
                                            <span>
                                                <span className="block text-sm font-semibold">{D.titulo}</span>
                                                <span className="block text-[11px] opacity-75">{d === 'SALIDA' ? 'sale dinero' : 'entra dinero'}</span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Tipo */}
                            <div className="space-y-2">
                                <p className={seccion}>
                                    Tipo de {estilo.singular} <span className="text-rose-600">*</span>
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {tiposDireccion.map((t) => {
                                        const activo = t.id.toString() === data.tipo_operacion_id;
                                        return (
                                            <button
                                                key={t.id}
                                                type="button"
                                                onClick={() => setData((prev) => ({ ...prev, tipo_operacion_id: t.id.toString(), categoria: '' }))}
                                                className={`rounded-lg border px-3 py-1.5 text-sm transition ${
                                                    activo
                                                        ? estilo.chipActivo
                                                        : `border-slate-200 bg-white text-slate-700 dark:border-white/[0.08] dark:bg-white/[0.02] dark:text-slate-300 ${estilo.chipHover}`
                                                }`}
                                            >
                                                {t.nombre}
                                            </button>
                                        );
                                    })}
                                    {tiposDireccion.length === 0 && <p className="text-sm text-slate-400">No hay tipos configurados.</p>}
                                </div>
                                {errors.tipo_operacion_id && <p className="text-sm text-red-600 dark:text-red-400">{errors.tipo_operacion_id}</p>}
                            </div>

                            {/* Categoría */}
                            {requiereCategoria && (
                                <div className="space-y-1.5">
                                    <Label htmlFor="categoria" className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                        {esGasto ? 'Categoría del gasto' : esPagoSueldo ? 'Tipo de pago de sueldo' : 'Tipo de anticipo'} <span className="text-rose-600">*</span>
                                    </Label>
                                    <Select value={data.categoria} onValueChange={(value) => setData('categoria', value)}>
                                        <SelectTrigger id="categoria" className="bg-white dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100">
                                            <SelectValue placeholder="Selecciona una categoría" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {Object.entries(categorias).map(([codigo, nombre]) => (
                                                <SelectItem key={codigo} value={codigo}>
                                                    {nombre}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    {errors.categoria && <p className="text-sm text-red-600 dark:text-red-400">{errors.categoria}</p>}
                                </div>
                            )}

                            {/* Referencia y detalle */}
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                                <div className="space-y-1.5 sm:col-span-2">
                                    <Label htmlFor="numero_documento" className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                        N° comprobante
                                    </Label>
                                    <Input
                                        id="numero_documento"
                                        type="text"
                                        maxLength={50}
                                        value={data.numero_documento}
                                        onChange={(e) => setData('numero_documento', e.target.value)}
                                        placeholder="FAC-001, REC-123…"
                                        className="bg-white dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100"
                                    />
                                    {errors.numero_documento && <p className="text-sm text-red-600 dark:text-red-400">{errors.numero_documento}</p>}
                                </div>
                                <div className="space-y-1.5 sm:col-span-3">
                                    <Label htmlFor="observaciones" className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                        Detalle
                                    </Label>
                                    <Textarea
                                        id="observaciones"
                                        value={data.observaciones}
                                        maxLength={500}
                                        onChange={(e) => setData('observaciones', e.target.value)}
                                        placeholder={esSalida ? 'Qué se pagó y a quién…' : 'De quién se recibió y por qué…'}
                                        rows={2}
                                        className="min-h-[40px] bg-white dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100"
                                    />
                                    {errors.observaciones && <p className="text-sm text-red-600 dark:text-red-400">{errors.observaciones}</p>}
                                </div>
                            </div>

                            {/* Comprobante */}
                            <div className="space-y-1.5">
                                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                    Comprobante <span className="font-normal text-slate-400">(opcional)</span>
                                </p>
                                {data.comprobante ? (
                                    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-white/[0.08] dark:bg-white/[0.02]">
                                        {previewURL ? (
                                            <img src={previewURL} alt="Vista previa del comprobante" className="h-12 w-12 shrink-0 rounded-md object-cover" />
                                        ) : (
                                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-500 dark:bg-white/[0.06]">
                                                {data.comprobante.type.startsWith('image/') ? <ImageIcon className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                                            </div>
                                        )}
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{data.comprobante.name}</p>
                                            <p className="text-xs text-slate-500 tabular-nums">{(data.comprobante.size / 1024).toFixed(0)} KB</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={limpiarArchivo}
                                            className="rounded-md p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                                            aria-label="Quitar comprobante"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                ) : (
                                    <label
                                        htmlFor="comprobante"
                                        onDragOver={(e) => {
                                            e.preventDefault();
                                            setArrastrando(true);
                                        }}
                                        onDragLeave={() => setArrastrando(false)}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            setArrastrando(false);
                                            tomarArchivo(e.dataTransfer.files?.[0]);
                                        }}
                                        className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed bg-white px-4 py-3 transition dark:bg-transparent ${
                                            arrastrando
                                                ? 'border-blue-400 bg-blue-50/60 dark:bg-blue-500/10'
                                                : 'border-slate-200 hover:border-blue-300 dark:border-white/[0.1] dark:hover:bg-white/[0.02]'
                                        }`}
                                    >
                                        <Paperclip className="h-5 w-5 shrink-0 text-slate-400" />
                                        <span className="text-sm text-slate-600 dark:text-slate-300">
                                            Adjuntar foto o PDF <span className="text-slate-400">· clic o arrastra · máx. 10 MB</span>
                                        </span>
                                    </label>
                                )}
                                <input
                                    ref={inputArchivo}
                                    id="comprobante"
                                    type="file"
                                    onChange={(e) => tomarArchivo(e.target.files?.[0])}
                                    accept="image/jpeg,image/png,image/webp,application/pdf"
                                    className="hidden"
                                />
                                {errors.comprobante && <p className="text-sm text-red-600 dark:text-red-400">{errors.comprobante}</p>}
                            </div>
                        </div>

                        {/* ── Cuánto ── */}
                        <div className="flex flex-col gap-4 border-t border-slate-200 px-6 py-5 md:col-span-2 md:border-t-0 md:border-l dark:border-white/[0.07]">
                            {/* Total del movimiento */}
                            <div className={`rounded-xl border p-4 text-center transition-colors ${estilo.caja}`}>
                                <p className={`text-[11px] font-semibold tracking-wider uppercase opacity-80 ${estilo.texto}`}>Total del {estilo.singular}</p>
                                <p className={`mt-1 text-3xl font-semibold ${NUM} ${montoTotal > 0 ? estilo.texto : 'text-slate-300 dark:text-slate-600'}`}>
                                    {montoTotal > 0 ? (esSalida ? '− ' : '+ ') : ''}
                                    {formatBs(montoTotal)}
                                </p>
                            </div>

                            {/* Montos */}
                            {[
                                { id: 'monto_efectivo' as const, label: 'Efectivo', nota: 'del cajón', Icon: Banknote, color: 'text-green-600 dark:text-green-400', valor: data.monto_efectivo },
                                { id: 'monto_transferencia' as const, label: 'Transferencia / QR', nota: 'va al banco', Icon: ArrowLeftRight, color: 'text-blue-600 dark:text-blue-400', valor: data.monto_transferencia },
                            ].map(({ id, label, nota, Icon, color, valor }) => (
                                <div key={id} className="space-y-1">
                                    <label htmlFor={id} className="flex items-center justify-between text-sm font-medium text-slate-900 dark:text-slate-100">
                                        <span className="flex items-center gap-1.5">
                                            <Icon className={`h-4 w-4 ${color}`} />
                                            {label}
                                        </span>
                                        <span className="text-[11px] font-normal text-slate-400">{nota}</span>
                                    </label>
                                    <div className="relative">
                                        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-slate-400">Bs</span>
                                        <Input
                                            id={id}
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            inputMode="decimal"
                                            value={valor}
                                            onChange={(e) => setData(id, e.target.value)}
                                            placeholder="0.00"
                                            className={`h-12 pl-10 text-right text-xl font-semibold md:text-xl ${NUM} dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100`}
                                        />
                                    </div>
                                </div>
                            ))}

                            {/* Efectivo en caja: antes → después */}
                            {hayEfectivo && (
                                <div className="rounded-xl border border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                                    <p className={`${seccion} flex items-center gap-1.5`}>
                                        <Wallet className="h-3.5 w-3.5" /> Efectivo en caja
                                    </p>
                                    <div className="mt-1.5 flex items-baseline justify-between">
                                        <span className={`text-sm text-slate-500 dark:text-slate-400 ${NUM}`}>{formatBs(efectivoEnCaja)}</span>
                                        <span className="text-slate-300 dark:text-slate-600">→</span>
                                        <span
                                            className={`text-lg font-semibold ${NUM} ${
                                                efectivoInsuficiente ? 'text-rose-600 dark:text-rose-400' : montoEfectivo > 0 ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400'
                                            }`}
                                        >
                                            {formatBs(efectivoDespues as number)}
                                        </span>
                                    </div>
                                </div>
                            )}

                            {efectivoInsuficiente && (
                                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-200">
                                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                    <span>
                                        No hay tanto efectivo en caja. Si se pagó por transferencia o QR, pon ese monto en <strong>Transferencia / QR</strong>.
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 bg-white px-6 py-3 dark:border-white/[0.07] dark:bg-[#10151c]">
                        <p className="hidden text-xs text-slate-500 sm:block dark:text-slate-400">{faltante ?? 'Listo para registrar'}</p>
                        <div className="ml-auto flex gap-2">
                            <Button type="button" variant="outline" onClick={cerrar} disabled={enviando}>
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={!puedeEnviar} className={`text-white ${estilo.boton}`}>
                                {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icono className="h-4 w-4" />}
                                {enviando ? 'Registrando…' : montoTotal > 0 ? `Registrar ${estilo.singular} · ${formatBs(montoTotal)}` : `Registrar ${estilo.singular}`}
                            </Button>
                        </div>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
