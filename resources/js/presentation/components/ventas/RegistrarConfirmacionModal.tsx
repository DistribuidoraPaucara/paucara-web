import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { AlertCircle, Loader2, PackageCheck, PackageMinus, Store, XCircle } from 'lucide-react';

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

const RESULTADOS: Array<{ valor: Resultado; titulo: string; ayuda: string; icon: typeof PackageCheck }> = [
    { valor: 'COMPLETA', titulo: 'Entregada completa', ayuda: 'El cliente recibió todo', icon: PackageCheck },
    { valor: 'DEVOLUCION_PARCIAL', titulo: 'Devolución parcial', ayuda: 'Devolvió algunos productos', icon: PackageMinus },
    { valor: 'RECHAZADO', titulo: 'Rechazada', ayuda: 'No aceptó el pedido', icon: XCircle },
    { valor: 'CLIENTE_CERRADO', titulo: 'Tienda cerrada', ayuda: 'No se pudo entregar', icon: Store },
];

// Ids de tipos de pago usados por el backend para el desglose
const TIPO_PAGO_EFECTIVO = 1;
const TIPO_PAGO_TRANSFERENCIA = 2;

const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const INPUT =
    'h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-sm! text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
const BTN_SEC =
    'inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const BTN_PRI =
    'inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-sm font-medium text-white transition hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300';

const bs = (n: number) => `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (v: string) => {
    const n = parseFloat(v.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
};
const redondear = (n: number) => Math.round(n * 100) / 100;

function Seccion({ titulo, children, extra }: { titulo: string; children: React.ReactNode; extra?: React.ReactNode }) {
    return (
        <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
                <p className={EYEBROW}>{titulo}</p>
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

    return (
        <Dialog open={isOpen} onOpenChange={(abierto) => !abierto && !isSubmitting && onClose()}>
            <DialogContent className="flex max-h-[92vh] flex-col gap-0 p-0 sm:max-w-2xl">
                <DialogHeader className="shrink-0 border-b border-slate-200 px-5 py-4 text-left dark:border-slate-800">
                    <p className={EYEBROW}>
                        Venta #{ventaId}
                        {ventaNumero && <span className="ml-1.5 font-mono tracking-normal normal-case">{ventaNumero}</span>}
                    </p>
                    <DialogTitle className="text-lg font-semibold text-slate-900 dark:text-slate-100">Nueva confirmación de entrega</DialogTitle>
                    <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">
                        Total de la venta <span className="font-medium text-slate-700 tabular-nums dark:text-slate-300">{bs(totalVenta)}</span>
                        {esCredito && ' · a crédito'}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
                        {/* Resultado */}
                        <Seccion titulo="Resultado de la entrega">
                            <div role="radiogroup" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                {RESULTADOS.map(({ valor, titulo, ayuda, icon: Icon }) => {
                                    const activo = resultado === valor;
                                    return (
                                        <button
                                            key={valor}
                                            type="button"
                                            role="radio"
                                            aria-checked={activo}
                                            onClick={() => setResultado(valor)}
                                            disabled={isSubmitting}
                                            className={`flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition ${
                                                activo
                                                    ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900 dark:border-slate-100 dark:bg-slate-800 dark:ring-slate-100'
                                                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50'
                                            }`}
                                        >
                                            <Icon className={`h-4 w-4 ${activo ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400'}`} />
                                            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{titulo}</span>
                                            <span className="text-[12px] leading-tight text-slate-500 dark:text-slate-400">{ayuda}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </Seccion>

                        {/* Productos devueltos */}
                        {esDevolucion && (
                            <Seccion
                                titulo="Cantidades devueltas"
                                extra={
                                    totalDevuelto > 0 && (
                                        <span className="text-[13px] text-slate-500">
                                            Devuelto: <span className="font-medium text-amber-700 tabular-nums dark:text-amber-400">{bs(totalDevuelto)}</span>
                                        </span>
                                    )
                                }
                            >
                                {detalles.length === 0 ? (
                                    <p className="rounded-lg border border-slate-200 px-3 py-4 text-center text-sm text-slate-500 dark:border-slate-700">
                                        Esta venta no tiene productos cargados.
                                    </p>
                                ) : (
                                    <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                                        <table className="w-full text-sm">
                                            <thead className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-800/40">
                                                <tr className="text-[12px] tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                                    <th className="px-3 py-2 text-left font-medium">Producto</th>
                                                    <th className="px-3 py-2 text-right font-medium">Vendido</th>
                                                    <th className="w-28 px-3 py-2 text-right font-medium">Devuelto</th>
                                                    <th className="px-3 py-2 text-right font-medium">Subtotal</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {detalles.map((d) => {
                                                    const valor = devueltas[d.id] ?? '';
                                                    const cant = num(valor);
                                                    const excede = cant > d.cantidad;
                                                    const sub = Math.min(cant, d.cantidad) * d.precio_unitario;
                                                    return (
                                                        <tr key={d.id} className={cant > 0 ? 'bg-amber-50/50 dark:bg-amber-500/5' : ''}>
                                                            <td className="px-3 py-1.5">
                                                                <p className="text-slate-800 dark:text-slate-200">{d.producto.nombre}</p>
                                                                <p className="text-[12px] text-slate-500 tabular-nums">{bs(d.precio_unitario)} c/u</p>
                                                            </td>
                                                            <td className="px-3 py-1.5 text-right text-slate-600 tabular-nums dark:text-slate-300">{d.cantidad}</td>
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
                                                                    disabled={isSubmitting}
                                                                    aria-label={`Cantidad devuelta de ${d.producto.nombre}`}
                                                                    className={`h-8 w-20 rounded-md border bg-white px-2 text-right text-sm! tabular-nums focus:outline-none dark:bg-slate-900 dark:text-slate-100 ${
                                                                        excede
                                                                            ? 'border-rose-400 focus:border-rose-500'
                                                                            : 'border-slate-200 focus:border-slate-400 dark:border-slate-700'
                                                                    }`}
                                                                />
                                                                {excede && <p className="mt-0.5 text-[11px] text-rose-600">máx. {d.cantidad}</p>}
                                                            </td>
                                                            <td className="px-3 py-1.5 text-right text-slate-700 tabular-nums dark:text-slate-300">
                                                                {cant > 0 ? bs(sub) : <span className="text-slate-300 dark:text-slate-600">—</span>}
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

                        {/* Cobro */}
                        {esCredito && (resultado === 'COMPLETA' || esDevolucion) && (
                            <p className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-[13px] text-violet-800 dark:border-violet-900/60 dark:bg-violet-950/30 dark:text-violet-200">
                                Venta a crédito: no se registra cobro en este momento.
                            </p>
                        )}

                        {mostrarCamposPago && (
                            <Seccion
                                titulo="Cobro"
                                extra={
                                    <span className="flex gap-1">
                                        <button
                                            type="button"
                                            onClick={() => ponerTodo('efectivo')}
                                            className="rounded px-1.5 py-0.5 text-[12px] font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                        >
                                            Todo en efectivo
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => ponerTodo('transferencia')}
                                            className="rounded px-1.5 py-0.5 text-[12px] font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                        >
                                            Todo por transferencia
                                        </button>
                                    </span>
                                }
                            >
                                <div className="grid grid-cols-2 gap-3">
                                    <label className="block">
                                        <span className="mb-1 block text-[13px] text-slate-600 dark:text-slate-300">Efectivo</span>
                                        <input
                                            type="number"
                                            inputMode="decimal"
                                            step="0.01"
                                            min="0"
                                            value={montoEfectivo}
                                            onChange={(e) => setMontoEfectivo(e.target.value)}
                                            placeholder="0.00"
                                            disabled={isSubmitting}
                                            className={`${INPUT} text-right tabular-nums`}
                                        />
                                    </label>
                                    <label className="block">
                                        <span className="mb-1 block text-[13px] text-slate-600 dark:text-slate-300">Transferencia / QR</span>
                                        <input
                                            type="number"
                                            inputMode="decimal"
                                            step="0.01"
                                            min="0"
                                            value={montoTransferencia}
                                            onChange={(e) => setMontoTransferencia(e.target.value)}
                                            placeholder="0.00"
                                            disabled={isSubmitting}
                                            className={`${INPUT} text-right tabular-nums`}
                                        />
                                    </label>
                                </div>

                                <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm dark:divide-slate-800 dark:border-slate-700">
                                    {esDevolucion && totalDevuelto > 0 && (
                                        <div className="flex justify-between px-3 py-1.5 text-slate-600 dark:text-slate-300">
                                            <dt>Total venta − devuelto</dt>
                                            <dd className="tabular-nums">
                                                {bs(totalVenta)} − {bs(totalDevuelto)}
                                            </dd>
                                        </div>
                                    )}
                                    <div className="flex justify-between px-3 py-1.5 text-slate-600 dark:text-slate-300">
                                        <dt>A cobrar</dt>
                                        <dd className="font-medium text-slate-900 tabular-nums dark:text-slate-100">{bs(totalACobrar)}</dd>
                                    </div>
                                    <div className="flex justify-between px-3 py-1.5 text-slate-600 dark:text-slate-300">
                                        <dt>Cobrado</dt>
                                        <dd className="font-medium text-slate-900 tabular-nums dark:text-slate-100">{bs(totalPagado)}</dd>
                                    </div>
                                    <div className="flex justify-between px-3 py-2 font-medium">
                                        <dt
                                            className={
                                                diferencia > 0
                                                    ? 'text-rose-600 dark:text-rose-400'
                                                    : diferencia < 0
                                                      ? 'text-amber-700 dark:text-amber-400'
                                                      : 'text-emerald-700 dark:text-emerald-400'
                                            }
                                        >
                                            {diferencia > 0 ? 'Falta cobrar' : diferencia < 0 ? 'Cobrado de más' : 'Cobro completo'}
                                        </dt>
                                        <dd className="tabular-nums">{diferencia !== 0 ? bs(Math.abs(diferencia)) : '✓'}</dd>
                                    </div>
                                </dl>
                            </Seccion>
                        )}

                        {/* Chofer + observaciones */}
                        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
                            <Seccion titulo="Confirmado por">
                                <select
                                    value={usuarioSeleccionado ?? ''}
                                    onChange={(e) => setUsuarioSeleccionado(e.target.value ? parseInt(e.target.value) : null)}
                                    disabled={loadingUsuarios || usuarios.length === 0 || isSubmitting}
                                    className={INPUT}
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
                            </Seccion>
                            <Seccion
                                titulo="Observaciones"
                                extra={<span className="text-[12px] text-slate-400 tabular-nums">{observacionesLogistica.length}/1000</span>}
                            >
                                <textarea
                                    value={observacionesLogistica}
                                    onChange={(e) => setObservacionesLogistica(e.target.value)}
                                    placeholder={
                                        resultado === 'COMPLETA' ? 'Opcional' : 'Explica qué pasó (motivo del rechazo, horario de la tienda…)'
                                    }
                                    maxLength={1000}
                                    rows={2}
                                    disabled={isSubmitting}
                                    className="w-full resize-none rounded-md border border-slate-200 bg-white px-3 py-2 text-sm! text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                />
                            </Seccion>
                        </div>

                        {error && (
                            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                            </div>
                        )}
                    </div>

                    <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                        <button type="button" className={BTN_SEC} onClick={onClose} disabled={isSubmitting}>
                            Cancelar
                        </button>
                        <button type="submit" className={BTN_PRI} disabled={isSubmitting}>
                            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                            {isSubmitting ? 'Registrando…' : 'Registrar confirmación'}
                        </button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
