import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal'; // ✅ NUEVO (2026-06-27)
import { Button } from '@/presentation/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { Textarea } from '@/presentation/components/ui/textarea';
import axios from 'axios';
import { AlertTriangle, Banknote, Check, CheckCircle2, Clock, Info, Loader2, Minus, QrCode, Wallet } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';

interface CuentaPendiente {
    id: number;
    venta_id?: number;
    numero_venta?: string;
    referencia_documento?: string;
    fecha_venta?: string;
    monto_original: number;
    saldo_pendiente: number;
    fecha_vencimiento: string;
    dias_vencido: number;
    estado: string;
}

interface TipoPago {
    id: number;
    nombre: string;
    codigo: string;
}

interface RegistrarPagoModalProps {
    show: boolean;
    onHide: () => void;
    clienteId: number;
    cuentaPorCobrar?: CuentaPendiente; // ✅ NUEVO: Cambiar de cuentasPendientes a cuentaPorCobrar
    onPagoRegistrado: () => void;
    tipo?: 'compras' | 'ventas';
    verificarCaja?: boolean;
    tipos_pago?: TipoPago[];
}

export default function RegistrarPagoModal({
    show,
    onHide,
    clienteId,
    cuentaPorCobrar,
    onPagoRegistrado,
    tipo = 'compras',
    verificarCaja = true,
    tipos_pago = [],
}: RegistrarPagoModalProps) {
    const [formData, setFormData] = useState({
        cuenta_id: '',
        fecha_pago: new Date().toISOString().split('T')[0],
        observaciones: '',
        // ✅ NUEVO: Pagos desglosados por tipo
        montoEfectivo: '',
        montoTransferencia: '',
        numeroReciboEfectivo: '',
        numeroTransferenciaTransferencia: '',
        numero_recibo: '',
    });

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    // ✅ NUEVO (2026-06-27): Estados para modal de impresión
    const [mostrarModalImpresion, setMostrarModalImpresion] = useState(false);
    const [pagoRegistrado, setPagoRegistrado] = useState<any>(null);
    const [cuentaIdParaImpresion, setCuentaIdParaImpresion] = useState<number>(0);

    // Estados para validación de caja abierta
    interface CajaInfo {
        tiene_caja_abierta: boolean;
        es_de_hoy?: boolean;
        dias_atras?: number;
        caja_nombre?: string;
        usuario_caja?: string;
        mensaje?: string;
    }

    const [cajaInfo, setCajaInfo] = useState<CajaInfo | null>(null);
    const [cargandoCaja, setCargandoCaja] = useState(false);

    // ✅ Resetear formulario cuando se abre el modal
    useEffect(() => {
        if (show) {
            setFormData({
                cuenta_id: cuentaPorCobrar?.id ? String(cuentaPorCobrar.id) : '',
                fecha_pago: new Date().toISOString().split('T')[0],
                observaciones: '',
                montoEfectivo: '',
                montoTransferencia: '',
                numeroReciboEfectivo: '',
                numeroTransferenciaTransferencia: '',
                numero_recibo: '',
            });
            setError('');
        }
    }, [show, cuentaPorCobrar?.id]);

    // ✅ NUEVO: Verificar si hay caja abierta cuando se abre el modal (solo si verificarCaja es true)
    useEffect(() => {
        if (show && verificarCaja) {
            verificarCajaAbierta();
        }
    }, [show, verificarCaja]);

    const verificarCajaAbierta = async () => {
        try {
            setCargandoCaja(true);
            const ruta = tipo === 'ventas' ? '/ventas/cuentas-por-cobrar/check-caja-abierta' : '/compras/pagos/check-caja-abierta';
            const response = await fetch(ruta);
            const data = await response.json();
            setCajaInfo(data);
            console.log('✅ Estado de caja (Modal Pagos):', data);
        } catch (error) {
            console.error('❌ Error verificando caja (Modal Pagos):', error);
            // Si hay error, permitir acceso (mejor UX que bloquear)
            setCajaInfo({ tiene_caja_abierta: true });
        } finally {
            setCargandoCaja(false);
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData({
            ...formData,
            [name]: value,
        });
        setError('');
    };

    const validateForm = (): boolean => {
        if (!cuentaPorCobrar) {
            setError('No hay cuenta seleccionada');
            return false;
        }

        const montoEfectivo = parseFloat(formData.montoEfectivo || '0');
        const montoTransferencia = parseFloat(formData.montoTransferencia || '0');
        const montoTotal = montoEfectivo + montoTransferencia;

        if (montoTotal <= 0) {
            setError('Ingrese al menos un monto (Efectivo o Transferencia)');
            return false;
        }

        if (montoTotal > cuentaPorCobrar.saldo_pendiente) {
            setError(`El monto total no puede exceder el saldo pendiente de ${cuentaPorCobrar.saldo_pendiente.toFixed(2)}`);
            return false;
        }

        return true;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!validateForm()) {
            return;
        }

        try {
            setLoading(true);
            setError('');

            const montoEfectivo = parseFloat(formData.montoEfectivo || '0');
            const montoTransferencia = parseFloat(formData.montoTransferencia || '0');

            // ✅ NUEVO: Construir array de pagos a registrar
            const pagosARegistrar: any[] = [];

            if (montoEfectivo > 0) {
                pagosARegistrar.push({
                    tipo_pago_id: 1, // Efectivo
                    monto: montoEfectivo,
                    fecha_pago: formData.fecha_pago,
                    numero_recibo: formData.numero_recibo || formData.numeroReciboEfectivo || null,
                    numero_transferencia: null,
                    numero_cheque: null,
                    observaciones: formData.observaciones || null,
                });
            }

            if (montoTransferencia > 0) {
                pagosARegistrar.push({
                    tipo_pago_id: 2, // Transferencia/QR
                    monto: montoTransferencia,
                    fecha_pago: formData.fecha_pago,
                    numero_recibo: formData.numero_recibo || null,
                    numero_transferencia: formData.numeroTransferenciaTransferencia || null,
                    numero_cheque: null,
                    observaciones: formData.observaciones || null,
                });
            }

            // ✅ Usar ID de la cuenta directamente
            if (!cuentaPorCobrar) {
                setError('No hay cuenta seleccionada');
                setLoading(false);
                return;
            }

            // Usar endpoint diferente según tipo
            const url =
                tipo === 'ventas'
                    ? `/ventas/cuentas-por-cobrar/${cuentaPorCobrar.id}/registrar-pagos`
                    : `/compras/cuentas-por-pagar/${cuentaPorCobrar.id}/registrar-pagos`;

            const response = await axios.post(url, { pagos: pagosARegistrar });

            // ✅ NUEVO: Mostrar información del pago registrado en toast
            if (response.data.success && response.data.data?.pagos && response.data.data.pagos.length > 0) {
                // El backend devuelve los montos como texto ("50.00"): convertir antes de sumar
                const pagos: { monto: number | string; tipo_pago_id: number | string; numero_pago?: string }[] = response.data.data.pagos;
                const sumar = (filtro?: number) =>
                    pagos.filter((p) => !filtro || Number(p.tipo_pago_id) === filtro).reduce((s, p) => s + (Number(p.monto) || 0), 0);
                const montoTotal = sumar();
                const montoEf = sumar(1);
                const montoQr = sumar(2);
                const nuevoSaldo = Number(response.data.data.cuenta?.saldo_pendiente ?? 0) || 0;
                const saldada = nuevoSaldo <= 0.001;
                const recibo = formData.numero_recibo || pagos[0]?.numero_pago;

                toast.success(
                    <div className="space-y-1 text-sm">
                        <p className="font-semibold">
                            {esVenta ? 'Cobro' : 'Pago'} de {formatCurrency(montoTotal)} registrado
                        </p>
                        {montoEf > 0 && montoQr > 0 && (
                            <p className="text-xs text-slate-600">
                                Efectivo {formatCurrency(montoEf)} · QR {formatCurrency(montoQr)}
                            </p>
                        )}
                        <p className={`text-xs font-medium ${saldada ? 'text-green-700' : 'text-amber-700'}`}>
                            {saldada ? 'Cuenta saldada' : `Saldo pendiente: ${formatCurrency(nuevoSaldo)}`}
                        </p>
                        {recibo && <p className="font-mono text-xs text-slate-500">Recibo {recibo}</p>}
                    </div>,
                    {
                        position: 'top-right',
                        autoClose: 5000,
                        hideProgressBar: false,
                        closeOnClick: true,
                        pauseOnHover: true,
                        draggable: true,
                    },
                );
            }

            // ✅ NUEVO (2026-06-27): Abrir modal de impresión en lugar de cerrar directamente
            setTimeout(() => {
                // La impresión es de cuentas por cobrar: en compras solo se cierra y refresca
                if (tipo === 'ventas' && response.data.success && response.data.data?.pagos && response.data.data.pagos.length > 0) {
                    // Usar el primer pago registrado para el modal de impresión
                    setPagoRegistrado(response.data.data.pagos[0]);
                    // Guardar el ID de la cuenta para el modal de impresión (ANTES de cerrar)
                    if (cuentaPorCobrar?.id) {
                        setCuentaIdParaImpresion(cuentaPorCobrar.id);
                    }
                    // Cerrar el modal de pago primero para que no bloquee el modal de impresión
                    onHide();
                    // Abrir el modal de impresión después de cerrar el anterior
                    setTimeout(() => {
                        setMostrarModalImpresion(true);
                    }, 300);
                } else {
                    onPagoRegistrado();
                    onHide();
                }
            }, 1500);
        } catch (err: any) {
            const message = err.response?.data?.message || 'Error al registrar el pago';
            setError(message);

            // ✅ NUEVO: También mostrar error en toast
            toast.error(message.split('\n')[0], {
                position: 'top-right',
                autoClose: 5000,
                hideProgressBar: false,
                closeOnClick: true,
                pauseOnHover: true,
                draggable: true,
            });

            console.error('Error:', err);
        } finally {
            setLoading(false);
        }
    };

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat('es-BO', {
            style: 'currency',
            currency: 'BOB',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(value);
    };

    // ── Cálculos en vivo ─────────────────────────────
    const efectivo = parseFloat(formData.montoEfectivo || '0') || 0;
    const transferencia = parseFloat(formData.montoTransferencia || '0') || 0;
    const totalPago = efectivo + transferencia;
    const saldo = Number(cuentaPorCobrar?.saldo_pendiente ?? 0);
    const saldoDespues = Math.max(0, saldo - totalPago);
    const excede = totalPago > saldo + 0.001;
    const liquida = totalPago > 0 && !excede && saldoDespues <= 0.001;
    const sinCaja = verificarCaja && !cargandoCaja && cajaInfo !== null && !cajaInfo.tiene_caja_abierta;
    const esVenta = tipo === 'ventas';

    const completar = (campo: 'montoEfectivo' | 'montoTransferencia') => {
        const otro = campo === 'montoEfectivo' ? transferencia : efectivo;
        const resto = Math.max(0, saldo - otro);
        setFormData({ ...formData, [campo]: resto > 0 ? resto.toFixed(2) : '' });
        setError('');
    };

    const NUM = 'font-mono tabular-nums tracking-tight';
    const seccion = 'text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400';
    const filaLedger = 'flex items-center justify-between gap-3 py-1.5 text-sm';
    const CAMPO = 'dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100';
    const INPUT_MONTO = `h-12 pl-10 pr-24 text-right text-2xl font-semibold md:text-2xl ${NUM} ${CAMPO} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`;

    const original = Number(cuentaPorCobrar?.monto_original ?? 0);
    const cobradoPrevio = Math.max(0, original - saldo);
    const vencida = (cuentaPorCobrar?.dias_vencido ?? 0) > 0;
    const diasVencida = Math.floor(cuentaPorCobrar?.dias_vencido ?? 0);
    const verbo = esVenta ? 'Cobrar' : 'Pagar';

    const estadoPago =
        totalPago <= 0
            ? null
            : excede
              ? {
                    label: 'Excede el saldo',
                    nota: `Sobra ${formatCurrency(totalPago - saldo)}: ajusta los montos.`,
                    caja: 'border-red-200 bg-red-50 dark:border-red-500/25 dark:bg-red-500/10',
                    texto: 'text-red-700 dark:text-red-300',
                    Icon: AlertTriangle,
                    valor: totalPago - saldo,
                }
              : liquida
                ? {
                      label: 'Cuenta saldada',
                      nota: 'Con este pago la cuenta queda en cero.',
                      caja: 'border-green-200 bg-green-50 dark:border-green-500/25 dark:bg-green-500/10',
                      texto: 'text-green-700 dark:text-green-300',
                      Icon: CheckCircle2,
                      valor: 0,
                  }
                : {
                      label: 'Abono parcial',
                      nota: 'Saldo que quedará pendiente.',
                      caja: 'border-amber-200 bg-amber-50 dark:border-amber-500/25 dark:bg-amber-500/10',
                      texto: 'text-amber-700 dark:text-amber-300',
                      Icon: Clock,
                      valor: saldoDespues,
                  };

    const campoMonto = (campo: 'montoEfectivo' | 'montoTransferencia') => {
        const ef = campo === 'montoEfectivo';
        const tono = ef ? 'text-green-700 dark:text-green-400' : 'text-blue-700 dark:text-blue-300';
        return (
            <div className="space-y-1.5">
                <Label htmlFor={campo} className={`flex items-center gap-1.5 text-sm font-medium ${tono}`}>
                    {ef ? <Banknote className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
                    {ef ? 'Efectivo (Bs)' : 'Transferencia / QR (Bs)'}
                </Label>
                <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-slate-400">Bs</span>
                    <Input
                        id={campo}
                        name={campo}
                        type="number"
                        step="0.01"
                        min="0"
                        autoFocus={ef}
                        value={formData[campo]}
                        onChange={handleChange}
                        onWheel={(e) => e.currentTarget.blur()}
                        disabled={loading}
                        placeholder="0.00"
                        className={INPUT_MONTO}
                    />
                    {saldo > 0 && (
                        <button
                            type="button"
                            onClick={() => completar(campo)}
                            disabled={loading}
                            className={`absolute top-1/2 right-2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${
                                ef
                                    ? 'text-green-700 ring-green-600/20 hover:bg-green-50 dark:text-green-300 dark:ring-green-400/30 dark:hover:bg-green-500/10'
                                    : 'text-blue-700 ring-blue-600/20 hover:bg-blue-50 dark:text-blue-300 dark:ring-blue-400/30 dark:hover:bg-blue-500/10'
                            }`}
                        >
                            Completar
                        </button>
                    )}
                </div>
            </div>
        );
    };

    return (
        <>
            <Dialog open={show} onOpenChange={(abierto) => !abierto && !loading && onHide()}>
                <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[860px] dark:border-white/[0.07] dark:bg-[#10151c]">
                    <DialogHeader className="border-b border-slate-200 px-6 py-4 dark:border-white/[0.07]">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white dark:bg-emerald-500">
                                <Wallet className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 text-left">
                                <DialogTitle className="text-base font-semibold tracking-tight">
                                    {esVenta ? 'Registrar cobro' : 'Registrar pago'} · {esVenta ? 'Cuenta por cobrar' : 'Cuenta por pagar'}
                                    {cuentaPorCobrar && <span className="tabular-nums"> #{cuentaPorCobrar.id}</span>}
                                </DialogTitle>
                                <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
                                    {cuentaPorCobrar?.venta_id ? (
                                        <span>
                                            {esVenta ? 'Venta' : 'Compra'}{' '}
                                            <span className="text-blue-600 tabular-nums dark:text-blue-400">
                                                {cuentaPorCobrar.numero_venta || `#${cuentaPorCobrar.venta_id}`}
                                            </span>
                                        </span>
                                    ) : null}
                                    {cuentaPorCobrar && (
                                        <span className={`inline-flex items-center gap-1 ${vencida ? 'text-red-600 dark:text-red-400' : ''}`}>
                                            <Clock className="h-3.5 w-3.5" />
                                            Vence el{' '}
                                            {new Date(cuentaPorCobrar.fecha_vencimiento).toLocaleDateString('es-BO', {
                                                weekday: 'short',
                                                day: 'numeric',
                                                month: 'short',
                                            })}
                                            {vencida && ` · vencida hace ${diasVencida} ${diasVencida === 1 ? 'día' : 'días'}`}
                                        </span>
                                    )}
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>

                    <form id="form-registrar-pago" onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
                        <div className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-5">
                            {/* ── Estado de cuenta ── */}
                            <div className="space-y-4 bg-slate-50/70 px-6 py-5 md:col-span-3 dark:bg-white/[0.02]">
                                {/* KPIs */}
                                <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-white/[0.07] dark:bg-white/[0.07]">
                                    {[
                                        { label: 'Original', valor: original, acento: 'border-t-blue-500', texto: 'text-blue-700 dark:text-blue-300' },
                                        {
                                            label: esVenta ? 'Ya cobrado' : 'Ya pagado',
                                            valor: cobradoPrevio,
                                            acento: 'border-t-green-500',
                                            texto: 'text-green-700 dark:text-green-300',
                                        },
                                        {
                                            label: 'Saldo',
                                            valor: saldo,
                                            acento: vencida ? 'border-t-red-500' : 'border-t-amber-500',
                                            texto: vencida ? 'text-red-700 dark:text-red-300' : 'text-amber-700 dark:text-amber-300',
                                        },
                                    ].map(({ label, valor, acento, texto }) => (
                                        <div key={label} className={`border-t-2 bg-white p-3 dark:bg-[#10151c] ${valor ? acento : 'border-t-transparent'}`}>
                                            <p className={seccion}>{label}</p>
                                            <p className={`mt-1 truncate text-lg font-semibold ${NUM} ${valor ? texto : 'text-slate-300 dark:text-slate-600'}`}>
                                                {formatCurrency(valor)}
                                            </p>
                                        </div>
                                    ))}
                                </div>

                                {/* Cálculo del saldo */}
                                <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 dark:border-white/[0.07] dark:bg-[#10151c]">
                                    <p className={`${seccion} flex items-center gap-1.5 py-1 text-amber-700 dark:text-amber-400`}>
                                        <Wallet className="h-3.5 w-3.5" /> Saldo de la cuenta
                                    </p>
                                    <div className={filaLedger}>
                                        <span className="text-slate-600 dark:text-slate-300">Monto original</span>
                                        <span className={`text-slate-800 dark:text-slate-100 ${NUM}`}>{formatCurrency(original)}</span>
                                    </div>
                                    <div className={filaLedger}>
                                        <span className="text-slate-600 dark:text-slate-300">{esVenta ? 'Cobros anteriores' : 'Pagos anteriores'}</span>
                                        <span className={`text-green-700 dark:text-green-400 ${NUM}`}>−{formatCurrency(cobradoPrevio)}</span>
                                    </div>
                                    <div className="flex items-center justify-between border-t border-slate-200 py-2 dark:border-white/[0.07]">
                                        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Saldo pendiente</span>
                                        <span className={`font-semibold ${NUM} ${vencida ? 'text-red-700 dark:text-red-300' : 'text-amber-700 dark:text-amber-300'}`}>
                                            {formatCurrency(saldo)}
                                        </span>
                                    </div>

                                    <p className={`${seccion} mt-1 flex items-center gap-1.5 text-green-700 dark:text-green-400`}>
                                        <Minus className="h-3 w-3" /> {esVenta ? 'Este cobro' : 'Este pago'}
                                    </p>
                                    <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                        <div className={filaLedger}>
                                            <span className="flex items-center gap-1.5 pl-4 text-slate-600 dark:text-slate-300">
                                                <Banknote className="h-3.5 w-3.5 text-green-600 dark:text-green-400" /> Efectivo
                                            </span>
                                            <span className={`${NUM} ${efectivo ? 'text-green-700 dark:text-green-400' : 'text-slate-300 dark:text-slate-600'}`}>
                                                −{formatCurrency(efectivo)}
                                            </span>
                                        </div>
                                        <div className={filaLedger}>
                                            <span className="flex items-center gap-1.5 pl-4 text-slate-600 dark:text-slate-300">
                                                <QrCode className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" /> Transferencia / QR
                                            </span>
                                            <span className={`${NUM} ${transferencia ? 'text-blue-700 dark:text-blue-300' : 'text-slate-300 dark:text-slate-600'}`}>
                                                −{formatCurrency(transferencia)}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="mt-2 flex items-center justify-between border-t-2 border-slate-800 py-2.5 dark:border-slate-300">
                                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Saldo después</span>
                                        <span
                                            className={`text-xl font-semibold ${NUM} ${
                                                excede
                                                    ? 'text-red-700 dark:text-red-300'
                                                    : liquida
                                                      ? 'text-green-700 dark:text-green-300'
                                                      : 'text-amber-700 dark:text-amber-300'
                                            }`}
                                        >
                                            {excede ? `−${formatCurrency(totalPago - saldo)}` : formatCurrency(saldoDespues)}
                                        </span>
                                    </div>
                                </div>

                                {/* Caja */}
                                {verificarCaja && (
                                    <div
                                        className={`rounded-xl border px-4 py-2.5 text-xs ${
                                            sinCaja
                                                ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300'
                                                : 'border-dashed border-slate-300 text-slate-500 dark:border-white/[0.1] dark:text-slate-400'
                                        }`}
                                    >
                                        {cargandoCaja ? (
                                            <span className="flex items-center gap-1.5">
                                                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 dark:text-blue-400" /> Verificando caja…
                                            </span>
                                        ) : sinCaja ? (
                                            <span className="flex items-center gap-1.5 font-medium">
                                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> No hay caja abierta. Abre una caja antes de registrar{' '}
                                                {esVenta ? 'cobros' : 'pagos'}.
                                            </span>
                                        ) : (
                                            <span className="flex items-center gap-1.5">
                                                <Info className="h-3.5 w-3.5 shrink-0" />
                                                El efectivo entra a tu caja abierta{cajaInfo?.caja_nombre ? ` (${cajaInfo.caja_nombre})` : ''}; la
                                                transferencia/QR se verifica en el banco.
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* ── Cobro ── */}
                            <div className="flex flex-col gap-4 border-t border-slate-200 px-6 py-5 md:col-span-2 md:border-t-0 md:border-l dark:border-white/[0.07]">
                                <div
                                    className={`rounded-xl border p-4 text-center ${
                                        vencida
                                            ? 'border-red-200 bg-red-50/70 dark:border-red-500/25 dark:bg-red-500/10'
                                            : 'border-amber-200 bg-amber-50/70 dark:border-amber-500/25 dark:bg-amber-500/10'
                                    }`}
                                >
                                    <p
                                        className={`text-[11px] font-semibold tracking-wider uppercase ${
                                            vencida ? 'text-red-800/80 dark:text-red-300/80' : 'text-amber-800/80 dark:text-amber-300/80'
                                        }`}
                                    >
                                        {esVenta ? 'Saldo por cobrar' : 'Saldo por pagar'}
                                    </p>
                                    <p
                                        className={`mt-1 text-3xl font-semibold ${NUM} ${
                                            vencida ? 'text-red-700 dark:text-red-300' : 'text-amber-700 dark:text-amber-300'
                                        }`}
                                    >
                                        {formatCurrency(saldo)}
                                    </p>
                                </div>

                                {campoMonto('montoEfectivo')}
                                {campoMonto('montoTransferencia')}

                                {/* Resultado en vivo */}
                                {estadoPago ? (
                                    <div className={`rounded-xl border p-3 ${estadoPago.caja}`}>
                                        <div className="flex items-center justify-between">
                                            <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${estadoPago.texto}`}>
                                                <estadoPago.Icon className="h-4 w-4" />
                                                {estadoPago.label}
                                            </span>
                                            <span className={`text-lg font-semibold ${NUM} ${estadoPago.texto}`}>{formatCurrency(estadoPago.valor)}</span>
                                        </div>
                                        <p className={`mt-0.5 text-xs ${estadoPago.texto} opacity-80`}>{estadoPago.nota}</p>
                                    </div>
                                ) : (
                                    <div className="rounded-xl border border-dashed border-slate-200 p-3 text-center text-xs text-slate-400 dark:border-white/[0.08]">
                                        El resultado aparecerá al ingresar un monto
                                    </div>
                                )}

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="fecha_pago" className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                            Fecha
                                        </Label>
                                        <Input
                                            id="fecha_pago"
                                            type="date"
                                            name="fecha_pago"
                                            value={formData.fecha_pago}
                                            onChange={handleChange}
                                            disabled={loading}
                                            className={CAMPO}
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="numero_recibo" className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                            N° recibo
                                        </Label>
                                        <Input
                                            id="numero_recibo"
                                            name="numero_recibo"
                                            value={formData.numero_recibo}
                                            onChange={handleChange}
                                            disabled={loading}
                                            placeholder="Opcional"
                                            className={`font-mono ${CAMPO}`}
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="observaciones" className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                        Observaciones
                                    </Label>
                                    <Textarea
                                        id="observaciones"
                                        name="observaciones"
                                        value={formData.observaciones}
                                        onChange={handleChange}
                                        disabled={loading}
                                        rows={2}
                                        placeholder={esVenta ? 'Notas del cobro…' : 'Notas del pago…'}
                                        className={CAMPO}
                                    />
                                </div>

                                {error && (
                                    <p className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300">
                                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                        {error.split('\n')[0]}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 bg-white px-6 py-3 dark:border-white/[0.07] dark:bg-[#10151c]">
                            <p className="hidden text-xs text-slate-500 sm:block dark:text-slate-400">
                                Al registrar podrás <strong>imprimir el comprobante</strong>.
                            </p>
                            <div className="ml-auto flex gap-2">
                                <Button type="button" variant="outline" onClick={onHide} disabled={loading}>
                                    Cancelar
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={
                                        loading ||
                                        !formData.cuenta_id ||
                                        cargandoCaja ||
                                        (verificarCaja && !cajaInfo?.tiene_caja_abierta) ||
                                        totalPago <= 0 ||
                                        excede
                                    }
                                    title={verificarCaja && !cajaInfo?.tiene_caja_abierta ? `Abre una caja para registrar ${esVenta ? 'cobros' : 'pagos'}` : ''}
                                    className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400"
                                >
                                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                                    {loading ? 'Registrando…' : totalPago > 0 ? `${verbo} ${formatCurrency(totalPago)}` : verbo}
                                </Button>
                            </div>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            {/* ✅ NUEVO (2026-06-27): Modal de impresión del pago registrado */}
            <OutputSelectionModal
                isOpen={mostrarModalImpresion}
                onClose={() => {
                    setMostrarModalImpresion(false);
                    setPagoRegistrado(null);
                    setCuentaIdParaImpresion(0);
                    onPagoRegistrado();
                    onHide();
                }}
                documentoId={cuentaIdParaImpresion}
                tipoDocumento="cuenta-por-cobrar"
                documentoInfo={{
                    numero: cuentaIdParaImpresion ? `Pago CxC #${cuentaIdParaImpresion}` : 'Pago',
                    monto: pagoRegistrado?.monto,
                }}
                // ✅ NUEVO: Pasar montos desglosados para mostrar en impresión
                printParams={{
                    efectivo: parseFloat(formData.montoEfectivo) || 0,
                    transferencia: parseFloat(formData.montoTransferencia) || 0,
                }}
            />
        </>
    );
}
