import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import {
    AlertCircle,
    Banknote,
    CheckCircle2,
    CreditCard,
    Loader2,
    Minus,
    PackageCheck,
    PackageMinus,
    QrCode,
    Receipt,
    Store,
    Truck,
    XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';

interface Producto {
    id: number;
    nombre: string;
    sku?: string;
    precio_unitario: number;
}

interface Detalle {
    id: number;
    producto: Producto;
    cantidad: number;
    precio_unitario: number;
}

interface RegistrarConfirmacionModalProps {
    isOpen: boolean;
    ventaId: number;
    ventaNumero: string;
    entregaId?: number;
    politicaPago?: string; // CREDITO, CONTRA_ENTREGA, etc.
    detalles?: Detalle[];
    onClose: () => void;
    onSuccess?: () => void;
}

type Resultado = 'COMPLETA' | 'DEVOLUCION_PARCIAL' | 'RECHAZADO' | 'CLIENTE_CERRADO';

/** Cada resultado tiene su color: completa verde, devolución violeta, rechazo rosa, cerrada ámbar */
const RESULTADOS: Array<{
    valor: Resultado;
    titulo: string;
    ayuda: string;
    icon: typeof PackageCheck;
    activo: string;
    icono: string;
    solido: string;
    boton: string;
}> = [
    {
        valor: 'COMPLETA',
        titulo: 'Entregada completa',
        ayuda: 'El cliente recibió todo',
        icon: PackageCheck,
        activo: 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/20 dark:border-emerald-400 dark:bg-emerald-500/10',
        icono: 'text-emerald-600 dark:text-emerald-400',
        solido: 'bg-emerald-600',
        boton: 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400',
    },
    {
        valor: 'DEVOLUCION_PARCIAL',
        titulo: 'Devolución parcial',
        ayuda: 'Devolvió algunos productos',
        icon: PackageMinus,
        activo: 'border-violet-500 bg-violet-50 ring-2 ring-violet-500/20 dark:border-violet-400 dark:bg-violet-500/10',
        icono: 'text-violet-600 dark:text-violet-400',
        solido: 'bg-violet-600',
        boton: 'bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400',
    },
    {
        valor: 'RECHAZADO',
        titulo: 'Rechazada',
        ayuda: 'No aceptó el pedido',
        icon: XCircle,
        activo: 'border-rose-500 bg-rose-50 ring-2 ring-rose-500/20 dark:border-rose-400 dark:bg-rose-500/10',
        icono: 'text-rose-600 dark:text-rose-400',
        solido: 'bg-rose-600',
        boton: 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400',
    },
    {
        valor: 'CLIENTE_CERRADO',
        titulo: 'Tienda cerrada',
        ayuda: 'No se pudo entregar',
        icon: Store,
        activo: 'border-amber-500 bg-amber-50 ring-2 ring-amber-500/20 dark:border-amber-400 dark:bg-amber-500/10',
        icono: 'text-amber-600 dark:text-amber-400',
        solido: 'bg-amber-500',
        boton: 'bg-amber-500 hover:bg-amber-600 dark:bg-amber-500 dark:hover:bg-amber-400',
    },
];

// Ids de tipos de pago usados por el backend para el desglose
const TIPO_PAGO_EFECTIVO = 1;
const TIPO_PAGO_TRANSFERENCIA = 2;

const EYEBROW = 'text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400';
const NUM = 'font-mono tabular-nums tracking-tight';
const INPUT =
    'h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-sm! text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:border-blue-400';
const SIN_FLECHAS = '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none';
const BTN_SEC =
    'inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.1] dark:bg-transparent dark:text-slate-200 dark:hover:bg-white/[0.05]';
const BTN_PRI = 'inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-sm font-medium text-white shadow-sm transition disabled:opacity-50';

const bs = (n: number) => `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (v: string) => {
    const n = parseFloat(v.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
};
const redondear = (n: number) => Math.round(n * 100) / 100;

function Seccion({ titulo, children, extra, tono = '' }: { titulo: string; children: React.ReactNode; extra?: React.ReactNode; tono?: string }) {
    return (
        <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
                <p className={`${EYEBROW} ${tono}`}>{titulo}</p>
                {extra}
            </div>
            {children}
        </section>
    );
}

export default function RegistrarConfirmacionModal({
    isOpen,
    ventaId,
    ventaNumero,
    entregaId,
    politicaPago = '',
    detalles = [],
    onClose,
    onSuccess,
}: RegistrarConfirmacionModalProps) {
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [resultado, setResultado] = useState<Resultado>('COMPLETA');
    const [montoEfectivo, setMontoEfectivo] = useState('');
    const [montoTransferencia, setMontoTransferencia] = useState('');
    const [observacionesLogistica, setObservacionesLogistica] = useState('');
    /** Cantidad devuelta por línea de detalle (clave: detalle.id) */
    const [devueltas, setDevueltas] = useState<Record<number, string>>({});
    const [usuarios, setUsuarios] = useState<Array<{ id: number; name: string }>>([]);
    const [usuarioSeleccionado, setUsuarioSeleccionado] = useState<number | null>(null);
    const [loadingUsuarios, setLoadingUsuarios] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const esCredito = politicaPago?.toUpperCase() === 'CREDITO';

    // Reiniciar el formulario y cargar choferes al abrir
    useEffect(() => {
        if (!isOpen) return;
        setResultado('COMPLETA');
        setMontoEfectivo('');
        setMontoTransferencia('');
        setObservacionesLogistica('');
        setDevueltas({});
        setError(null);
        setLoadingUsuarios(true);
        fetch('/ventas/api/choferes', { headers: { Accept: 'application/json' } })
            .then((r) => r.json())
            .then((data) => {
                if (data.success && Array.isArray(data.data)) {
                    setUsuarios(data.data);
                    setUsuarioSeleccionado((actual) => actual ?? data.data[0]?.id ?? null);
                }
            })
            .catch(() => setUsuarios([]))
            .finally(() => setLoadingUsuarios(false));
    }, [isOpen, ventaId]);

    const tipoEntrega: 'COMPLETA' | 'CON_NOVEDAD' = resultado === 'COMPLETA' ? 'COMPLETA' : 'CON_NOVEDAD';
    const esDevolucion = resultado === 'DEVOLUCION_PARCIAL';
    const mostrarCamposPago = !esCredito && (resultado === 'COMPLETA' || esDevolucion);

    const totalVenta = useMemo(() => detalles.reduce((s, d) => s + d.cantidad * d.precio_unitario, 0), [detalles]);

    const lineasDevueltas = useMemo(
        () =>
            detalles
                .map((d) => {
                    const cantidad = Math.min(num(devueltas[d.id] ?? ''), d.cantidad);
                    return {
                        detalle: d,
                        cantidad,
                        subtotal: redondear(cantidad * d.precio_unitario),
                    };
                })
                .filter((l) => l.cantidad > 0),
        [detalles, devueltas],
    );

    const totalDevuelto = esDevolucion ? lineasDevueltas.reduce((s, l) => s + l.subtotal, 0) : 0;
    const totalACobrar = redondear(totalVenta - totalDevuelto);
    const totalPagado = redondear(num(montoEfectivo) + num(montoTransferencia));
    const diferencia = redondear(totalACobrar - totalPagado);

    const ponerTodo = (tipo: 'efectivo' | 'transferencia') => {
        const valor = totalACobrar > 0 ? totalACobrar.toFixed(2) : '';
        if (tipo === 'efectivo') {
            setMontoEfectivo(valor);
            setMontoTransferencia('');
        } else {
            setMontoTransferencia(valor);
            setMontoEfectivo('');
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (resultado === 'COMPLETA' && !esCredito && totalPagado <= 0) {
            setError('Ingresa al menos un monto cobrado.');
            return;
        }
        if (esDevolucion && lineasDevueltas.length === 0) {
            setError('Indica la cantidad devuelta de al menos un producto.');
            return;
        }

        const body: Record<string, any> = {
            tipo_confirmacion: resultado,
            tipo_entrega: tipoEntrega,
        };
        if (entregaId) body.entrega_id = entregaId;
        if (usuarioSeleccionado) body.confirmado_por = usuarioSeleccionado;

        if (mostrarCamposPago) {
            body.monto_recibido = totalPagado;
            body.pagos = [
                ...(num(montoEfectivo) > 0 ? [{ tipo_pago_id: TIPO_PAGO_EFECTIVO, monto: num(montoEfectivo) }] : []),
                ...(num(montoTransferencia) > 0 ? [{ tipo_pago_id: TIPO_PAGO_TRANSFERENCIA, monto: num(montoTransferencia) }] : []),
            ];
        }
        if (observacionesLogistica.trim()) body.observaciones_logistica = observacionesLogistica.trim();
        if (esDevolucion) {
            body.productos_devueltos = lineasDevueltas.map((l) => ({
                producto_id: l.detalle.producto.id,
                producto_nombre: l.detalle.producto.nombre,
                cantidad: l.cantidad,
                precio_unitario: l.detalle.precio_unitario,
                subtotal: l.subtotal,
            }));
        }

        setIsSubmitting(true);
        try {
            const response = await fetch(`/ventas/${ventaId}/confirmaciones`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify(body),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                setError(data.message || 'No se pudo registrar la confirmación.');
                return;
            }
            toast.success('Confirmación registrada');
            onClose();
            if (onSuccess) setTimeout(() => onSuccess(), 300);
        } catch {
            setError('Error de conexión al registrar la confirmación.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const actual = RESULTADOS.find((r) => r.valor === resultado) ?? RESULTADOS[0];
    const IconoActual = actual.icon;
    const efectivo = num(montoEfectivo);
    const transferencia = num(montoTransferencia);
    const fila = 'flex items-center justify-between gap-3 py-1.5 text-sm';

    // Estado del cobro en vivo (como Cuadra / Faltante / Sobrante del cierre de caja)
    const estadoCobro =
        totalPagado <= 0
            ? null
            : diferencia > 0.005
              ? {
                    label: 'Falta cobrar',
                    nota: 'Quedará saldo pendiente en la venta.',
                    caja: 'border-amber-200 bg-amber-50 dark:border-amber-500/25 dark:bg-amber-500/10',
                    texto: 'text-amber-700 dark:text-amber-300',
                    Icon: AlertCircle,
                    valor: diferencia,
                }
              : diferencia < -0.005
                ? {
                      label: 'Cobrado de más',
                      nota: 'Lo cobrado supera lo que debe pagar.',
                      caja: 'border-rose-200 bg-rose-50 dark:border-rose-500/25 dark:bg-rose-500/10',
                      texto: 'text-rose-700 dark:text-rose-300',
                      Icon: AlertCircle,
                      valor: -diferencia,
                  }
                : {
                      label: 'Cobro completo',
                      nota: 'La venta queda pagada.',
                      caja: 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/25 dark:bg-emerald-500/10',
                      texto: 'text-emerald-700 dark:text-emerald-300',
                      Icon: CheckCircle2,
                      valor: 0,
                  };

    const campoMonto = (tipo: 'efectivo' | 'transferencia') => {
        const ef = tipo === 'efectivo';
        const valor = ef ? montoEfectivo : montoTransferencia;
        const setValor = ef ? setMontoEfectivo : setMontoTransferencia;
        const otro = ef ? transferencia : efectivo;
        return (
            <div className="space-y-1.5">
                <label
                    className={`flex items-center gap-1.5 text-sm font-medium ${ef ? 'text-emerald-700 dark:text-emerald-400' : 'text-blue-700 dark:text-blue-300'}`}
                >
                    {ef ? <Banknote className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
                    {ef ? 'Efectivo (Bs)' : 'Transferencia / QR (Bs)'}
                </label>
                <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-slate-400">Bs</span>
                    <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        autoFocus={ef}
                        value={valor}
                        onChange={(e) => setValor(e.target.value)}
                        onWheel={(e) => e.currentTarget.blur()}
                        placeholder="0.00"
                        disabled={isSubmitting}
                        className={`${INPUT} h-12 pr-24 pl-10 text-right text-2xl! font-semibold ${NUM} ${SIN_FLECHAS} ${
                            num(valor) > 0 ? (ef ? 'border-emerald-300 dark:border-emerald-500/40' : 'border-blue-300 dark:border-blue-500/40') : ''
                        }`}
                    />
                    <button
                        type="button"
                        onClick={() => {
                            const resto = redondear(Math.max(0, totalACobrar - otro));
                            setValor(resto > 0 ? resto.toFixed(2) : '');
                        }}
                        disabled={isSubmitting}
                        className={`absolute top-1/2 right-2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${
                            ef
                                ? 'text-emerald-700 ring-emerald-600/20 hover:bg-emerald-50 dark:text-emerald-300 dark:ring-emerald-400/30 dark:hover:bg-emerald-500/10'
                                : 'text-blue-700 ring-blue-600/20 hover:bg-blue-50 dark:text-blue-300 dark:ring-blue-400/30 dark:hover:bg-blue-500/10'
                        }`}
                        title="Completar con lo que falta"
                    >
                        Completar
                    </button>
                </div>
            </div>
        );
    };

    return (
        <Dialog open={isOpen} onOpenChange={(abierto) => !abierto && !isSubmitting && onClose()}>
            <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[920px] dark:border-white/[0.07] dark:bg-[#10151c]">
                {/* ── Encabezado ── */}
                <DialogHeader className="shrink-0 border-b border-slate-200 px-6 py-4 text-left dark:border-white/[0.07]">
                    <div className="flex items-center gap-3">
                        <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition-colors ${actual.solido}`}
                        >
                            <IconoActual className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <DialogTitle className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                                Confirmar entrega · <span className={`text-blue-600 dark:text-blue-400 ${NUM}`}>{ventaNumero || `#${ventaId}`}</span>
                            </DialogTitle>
                            <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                                <span>Venta #{ventaId}</span>
                                <span>·</span>
                                <span className={NUM}>{bs(totalVenta)}</span>
                                {esCredito ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 font-medium text-violet-700 ring-1 ring-violet-600/20 ring-inset dark:bg-violet-500/10 dark:text-violet-300">
                                        <CreditCard className="h-3 w-3" /> A crédito
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 ring-1 ring-emerald-600/20 ring-inset dark:bg-emerald-500/10 dark:text-emerald-300">
                                        <Banknote className="h-3 w-3" /> Contado
                                    </span>
                                )}
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-5">
                        {/* ── Izquierda: resultado y cálculo ── */}
                        <div className="space-y-4 bg-slate-50/70 px-6 py-5 md:col-span-3 dark:bg-white/[0.02]">
                            {/* Resultado */}
                            <Seccion titulo="Resultado de la entrega">
                                <div role="radiogroup" className="grid grid-cols-2 gap-2">
                                    {RESULTADOS.map(({ valor, titulo, ayuda, icon: Icon, activo: claseActivo, icono }) => {
                                        const activo = resultado === valor;
                                        return (
                                            <button
                                                key={valor}
                                                type="button"
                                                role="radio"
                                                aria-checked={activo}
                                                onClick={() => setResultado(valor)}
                                                disabled={isSubmitting}
                                                className={`flex items-center gap-2.5 rounded-xl border bg-white px-3 py-2.5 text-left transition dark:bg-[#10151c] ${
                                                    activo
                                                        ? claseActivo
                                                        : 'border-slate-200 hover:border-slate-300 dark:border-white/[0.08] dark:hover:border-white/[0.15]'
                                                }`}
                                            >
                                                <Icon className={`h-5 w-5 shrink-0 ${activo ? icono : 'text-slate-300 dark:text-slate-600'}`} />
                                                <span className="min-w-0">
                                                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{titulo}</span>
                                                    <span className="block text-[12px] leading-tight text-slate-500 dark:text-slate-400">
                                                        {ayuda}
                                                    </span>
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </Seccion>

                            {/* Productos devueltos */}
                            {esDevolucion && (
                                <Seccion
                                    titulo="Cantidades devueltas"
                                    tono="text-violet-700! dark:text-violet-400!"
                                    extra={
                                        totalDevuelto > 0 && (
                                            <span className="text-[13px] text-slate-500">
                                                Devuelto{' '}
                                                <span className={`font-semibold text-violet-700 dark:text-violet-300 ${NUM}`}>
                                                    −{bs(totalDevuelto)}
                                                </span>
                                            </span>
                                        )
                                    }
                                >
                                    {detalles.length === 0 ? (
                                        <p className="rounded-xl border border-slate-200 bg-white px-3 py-4 text-center text-sm text-slate-500 dark:border-white/[0.07] dark:bg-[#10151c]">
                                            Esta venta no tiene productos cargados.
                                        </p>
                                    ) : (
                                        <div className="overflow-hidden rounded-xl border border-t-2 border-slate-200 border-t-violet-500 bg-white dark:border-white/[0.07] dark:border-t-violet-500 dark:bg-[#10151c]">
                                            <table className="w-full text-sm">
                                                <thead className="border-b border-violet-100 bg-violet-50/70 dark:border-white/[0.05] dark:bg-violet-500/[0.06]">
                                                    <tr className="text-[11px] tracking-wider text-violet-900/70 uppercase dark:text-slate-400">
                                                        <th className="px-3 py-2 text-left font-semibold">Producto</th>
                                                        <th className="px-3 py-2 text-right font-semibold">Vendido</th>
                                                        <th className="w-24 px-3 py-2 text-right font-semibold">Devuelto</th>
                                                        <th className="px-3 py-2 text-right font-semibold">Subtotal</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                                    {detalles.map((d) => {
                                                        const valor = devueltas[d.id] ?? '';
                                                        const cant = num(valor);
                                                        const excede = cant > d.cantidad;
                                                        const sub = Math.min(cant, d.cantidad) * d.precio_unitario;
                                                        return (
                                                            <tr key={d.id} className={cant > 0 ? 'bg-violet-50/50 dark:bg-violet-500/[0.05]' : ''}>
                                                                <td className="px-3 py-1.5">
                                                                    <p className="font-medium text-slate-800 dark:text-slate-200">
                                                                        {d.producto.nombre}
                                                                    </p>
                                                                    <p className={`text-[12px] text-slate-400 ${NUM}`}>{bs(d.precio_unitario)} c/u</p>
                                                                </td>
                                                                <td className={`px-3 py-1.5 text-right text-indigo-700 dark:text-indigo-300 ${NUM}`}>
                                                                    {d.cantidad}
                                                                </td>
                                                                <td className="px-3 py-1.5 text-right">
                                                                    <input
                                                                        type="number"
                                                                        inputMode="decimal"
                                                                        min={0}
                                                                        max={d.cantidad}
                                                                        step="any"
                                                                        value={valor}
                                                                        placeholder="0"
                                                                        onChange={(e) => setDevueltas((p) => ({ ...p, [d.id]: e.target.value }))}
                                                                        onWheel={(e) => e.currentTarget.blur()}
                                                                        disabled={isSubmitting}
                                                                        aria-label={`Cantidad devuelta de ${d.producto.nombre}`}
                                                                        className={`h-8 w-20 rounded-md border bg-white px-2 text-right text-sm! font-semibold outline-none dark:bg-white/[0.03] dark:text-slate-100 ${NUM} ${SIN_FLECHAS} ${
                                                                            excede
                                                                                ? 'border-rose-400 text-rose-700 focus:ring-2 focus:ring-rose-500/20'
                                                                                : cant > 0
                                                                                  ? 'border-violet-400 text-violet-700 focus:ring-2 focus:ring-violet-500/20 dark:text-violet-300'
                                                                                  : 'border-slate-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-white/[0.1]'
                                                                        }`}
                                                                    />
                                                                    {excede && <p className="mt-0.5 text-[11px] text-rose-600">máx. {d.cantidad}</p>}
                                                                </td>
                                                                <td className={`px-3 py-1.5 text-right ${NUM}`}>
                                                                    {cant > 0 ? (
                                                                        <span className="font-medium text-violet-700 dark:text-violet-300">
                                                                            −{bs(sub)}
                                                                        </span>
                                                                    ) : (
                                                                        <span className="text-slate-300 dark:text-slate-600">—</span>
                                                                    )}
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </Seccion>
                            )}

                            {/* Cálculo del cobro (libro como en el cierre de caja) */}
                            <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 dark:border-white/[0.07] dark:bg-[#10151c]">
                                <p className={`${EYEBROW} flex items-center gap-1.5 py-1 text-blue-700! dark:text-blue-400!`}>
                                    <Receipt className="h-3.5 w-3.5" /> Cálculo del cobro
                                </p>
                                <div className={fila}>
                                    <span className="text-slate-600 dark:text-slate-300">Total de la venta</span>
                                    <span className={`text-slate-800 dark:text-slate-100 ${NUM}`}>{bs(totalVenta)}</span>
                                </div>
                                {esDevolucion && (
                                    <div className={fila}>
                                        <span className="flex items-center gap-1.5 pl-4 text-slate-600 dark:text-slate-300">
                                            <PackageMinus className="h-3.5 w-3.5 text-violet-500" /> Devuelto
                                        </span>
                                        <span
                                            className={`${NUM} ${totalDevuelto > 0 ? 'text-violet-700 dark:text-violet-300' : 'text-slate-300 dark:text-slate-600'}`}
                                        >
                                            −{bs(totalDevuelto)}
                                        </span>
                                    </div>
                                )}
                                <div className="flex items-center justify-between border-t border-slate-200 py-2 dark:border-white/[0.07]">
                                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200">A cobrar</span>
                                    <span className={`font-semibold text-blue-700 dark:text-blue-300 ${NUM}`}>{bs(totalACobrar)}</span>
                                </div>

                                {mostrarCamposPago && (
                                    <>
                                        <p className={`${EYEBROW} mt-1 flex items-center gap-1.5 text-emerald-700! dark:text-emerald-400!`}>
                                            <Minus className="h-3 w-3" /> Cobrado
                                        </p>
                                        <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                            <div className={fila}>
                                                <span className="flex items-center gap-1.5 pl-4 text-slate-600 dark:text-slate-300">
                                                    <Banknote className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> Efectivo
                                                </span>
                                                <span
                                                    className={`${NUM} ${efectivo ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-300 dark:text-slate-600'}`}
                                                >
                                                    −{bs(efectivo)}
                                                </span>
                                            </div>
                                            <div className={fila}>
                                                <span className="flex items-center gap-1.5 pl-4 text-slate-600 dark:text-slate-300">
                                                    <QrCode className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" /> Transferencia / QR
                                                </span>
                                                <span
                                                    className={`${NUM} ${transferencia ? 'text-blue-700 dark:text-blue-300' : 'text-slate-300 dark:text-slate-600'}`}
                                                >
                                                    −{bs(transferencia)}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="mt-2 flex items-center justify-between border-t-2 border-slate-800 py-2.5 dark:border-slate-300">
                                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                                {diferencia < -0.005 ? 'Cobrado de más' : 'Falta cobrar'}
                                            </span>
                                            <span
                                                className={`text-xl font-semibold ${NUM} ${
                                                    diferencia > 0.005
                                                        ? 'text-amber-700 dark:text-amber-300'
                                                        : diferencia < -0.005
                                                          ? 'text-rose-700 dark:text-rose-300'
                                                          : 'text-emerald-700 dark:text-emerald-300'
                                                }`}
                                            >
                                                {bs(Math.abs(diferencia))}
                                            </span>
                                        </div>
                                    </>
                                )}
                            </div>

                            {esCredito && (resultado === 'COMPLETA' || esDevolucion) && (
                                <p className="flex items-center gap-2 rounded-xl border border-dashed border-violet-300 px-4 py-2.5 text-xs text-violet-700 dark:border-violet-500/30 dark:text-violet-300">
                                    <CreditCard className="h-3.5 w-3.5 shrink-0" /> Venta a crédito: el saldo pasa a cuentas por cobrar, no se
                                    registra cobro ahora.
                                </p>
                            )}
                        </div>

                        {/* ── Derecha: cobro y datos ── */}
                        <div className="flex flex-col gap-4 border-t border-slate-200 px-6 py-5 md:col-span-2 md:border-t-0 md:border-l dark:border-white/[0.07]">
                            {mostrarCamposPago ? (
                                <>
                                    <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-center dark:border-blue-500/25 dark:bg-blue-500/10">
                                        <p className="text-[11px] font-semibold tracking-wider text-blue-800/80 uppercase dark:text-blue-300/80">
                                            Monto a cobrar
                                        </p>
                                        <p className={`mt-1 text-3xl font-semibold text-blue-700 dark:text-blue-300 ${NUM}`}>{bs(totalACobrar)}</p>
                                        <div className="mt-2 flex justify-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => ponerTodo('efectivo')}
                                                className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[12px] font-medium text-emerald-700 ring-1 ring-emerald-600/25 ring-inset hover:bg-emerald-50 dark:bg-transparent dark:text-emerald-300 dark:ring-emerald-400/30"
                                            >
                                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Todo efectivo
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => ponerTodo('transferencia')}
                                                className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[12px] font-medium text-blue-700 ring-1 ring-blue-600/25 ring-inset hover:bg-blue-50 dark:bg-transparent dark:text-blue-300 dark:ring-blue-400/30"
                                            >
                                                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" /> Todo QR
                                            </button>
                                        </div>
                                    </div>

                                    {campoMonto('efectivo')}
                                    {campoMonto('transferencia')}

                                    {estadoCobro ? (
                                        <div className={`rounded-xl border p-3 ${estadoCobro.caja}`}>
                                            <div className="flex items-center justify-between">
                                                <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${estadoCobro.texto}`}>
                                                    <estadoCobro.Icon className="h-4 w-4" />
                                                    {estadoCobro.label}
                                                </span>
                                                {estadoCobro.valor > 0 && (
                                                    <span className={`text-lg font-semibold ${NUM} ${estadoCobro.texto}`}>
                                                        {bs(estadoCobro.valor)}
                                                    </span>
                                                )}
                                            </div>
                                            <p className={`mt-0.5 text-xs opacity-80 ${estadoCobro.texto}`}>{estadoCobro.nota}</p>
                                        </div>
                                    ) : (
                                        <div className="rounded-xl border border-dashed border-slate-200 p-3 text-center text-xs text-slate-400 dark:border-white/[0.08]">
                                            El resultado aparecerá al ingresar lo cobrado
                                        </div>
                                    )}
                                </>
                            ) : (
                                <div
                                    className={`rounded-xl border p-4 text-center ${
                                        esCredito && (resultado === 'COMPLETA' || esDevolucion)
                                            ? 'border-violet-200 bg-violet-50/70 dark:border-violet-500/25 dark:bg-violet-500/10'
                                            : resultado === 'RECHAZADO'
                                              ? 'border-rose-200 bg-rose-50/70 dark:border-rose-500/25 dark:bg-rose-500/10'
                                              : 'border-amber-200 bg-amber-50/70 dark:border-amber-500/25 dark:bg-amber-500/10'
                                    }`}
                                >
                                    <IconoActual
                                        className={`mx-auto h-7 w-7 ${esCredito && (resultado === 'COMPLETA' || esDevolucion) ? 'text-violet-600 dark:text-violet-400' : actual.icono}`}
                                    />
                                    <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                                        {esCredito && (resultado === 'COMPLETA' || esDevolucion) ? 'Sin cobro: venta a crédito' : 'Sin cobro'}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                        {resultado === 'RECHAZADO' || resultado === 'CLIENTE_CERRADO'
                                            ? 'Explica en observaciones qué pasó.'
                                            : `Saldo a crédito ${bs(totalACobrar)}`}
                                    </p>
                                </div>
                            )}

                            <div className="space-y-1.5">
                                <label className="text-sm font-medium text-slate-900 dark:text-slate-100">Confirmado por</label>
                                <div className="relative">
                                    <Truck className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-sky-500" />
                                    <select
                                        value={usuarioSeleccionado ?? ''}
                                        onChange={(e) => setUsuarioSeleccionado(e.target.value ? parseInt(e.target.value) : null)}
                                        disabled={loadingUsuarios || usuarios.length === 0 || isSubmitting}
                                        className={`${INPUT} pl-8`}
                                    >
                                        {loadingUsuarios ? (
                                            <option>Cargando choferes…</option>
                                        ) : usuarios.length === 0 ? (
                                            <option>No hay choferes disponibles</option>
                                        ) : (
                                            <>
                                                <option value="">Selecciona un chofer</option>
                                                {usuarios.map((u) => (
                                                    <option key={u.id} value={u.id}>
                                                        {u.name}
                                                    </option>
                                                ))}
                                            </>
                                        )}
                                    </select>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="flex items-center justify-between text-sm font-medium text-slate-900 dark:text-slate-100">
                                    <span>
                                        Observaciones{' '}
                                        {resultado !== 'COMPLETA' && (
                                            <span className="font-normal text-amber-600 dark:text-amber-400">· explica qué pasó</span>
                                        )}
                                    </span>
                                    <span className={`text-[12px] font-normal text-slate-400 ${NUM}`}>{observacionesLogistica.length}/1000</span>
                                </label>
                                <textarea
                                    value={observacionesLogistica}
                                    onChange={(e) => setObservacionesLogistica(e.target.value)}
                                    placeholder={resultado === 'COMPLETA' ? 'Notas de la entrega…' : 'Motivo del rechazo, horario de la tienda…'}
                                    maxLength={1000}
                                    rows={3}
                                    disabled={isSubmitting}
                                    className={`${INPUT} h-auto resize-none py-2 ${resultado !== 'COMPLETA' && !observacionesLogistica.trim() ? 'border-amber-300 dark:border-amber-500/40' : ''}`}
                                />
                            </div>

                            {error && (
                                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300">
                                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ── Pie ── */}
                    <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 bg-white px-6 py-3 dark:border-white/[0.07] dark:bg-[#10151c]">
                        <p className="hidden text-xs text-slate-500 sm:block dark:text-slate-400">
                            Resultado: <strong className={actual.icono}>{actual.titulo}</strong>
                        </p>
                        <div className="ml-auto flex gap-2">
                            <button type="button" className={BTN_SEC} onClick={onClose} disabled={isSubmitting}>
                                Cancelar
                            </button>
                            <button type="submit" className={`${BTN_PRI} ${actual.boton}`} disabled={isSubmitting}>
                                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <IconoActual className="h-4 w-4" />}
                                {isSubmitting ? 'Registrando…' : 'Registrar confirmación'}
                            </button>
                        </div>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
