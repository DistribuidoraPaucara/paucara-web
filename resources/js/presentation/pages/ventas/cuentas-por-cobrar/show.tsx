import { useAuth } from '@/application/hooks/use-auth';
import AppLayout from '@/layouts/app-layout';
import RegistrarPagoModal from '@/presentation/components/clientes/RegistrarPagoModal';
import { Head, Link, router } from '@inertiajs/react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, CreditCard, FileText, Package, Phone, Printer, Receipt, User, XCircle } from 'lucide-react';
import { useState } from 'react';

// Detalle de una cuenta por cobrar (crédito): datos, saldo, cobros realizados y productos de la venta.

interface PagoDetalle {
    id: number;
    monto: number | string;
    fecha_pago: string;
    estado?: string | null;
    observaciones?: string | null;
    tipo_pago?: { nombre?: string | null } | null;
    usuario?: { name?: string | null } | null;
}

interface DetalleVenta {
    id: number;
    cantidad: number | string;
    precio_unitario: number | string;
    descuento?: number | string | null;
    subtotal: number | string;
    producto?: { nombre?: string | null; sku?: string | null } | null;
}

interface CuentaDetalle {
    id: number;
    estado: string;
    monto_original: number | string;
    monto_pagado?: number | string | null;
    saldo_pendiente: number | string;
    fecha_vencimiento: string;
    created_at?: string | null;
    referencia_documento?: string | null;
    observaciones?: string | null;
    dias_vencido?: number | null;
    cliente?: { id: number; nombre: string; codigo_cliente?: string | null; telefono?: string | null } | null;
    venta?: {
        id: number;
        numero?: string | null;
        cliente?: { id: number; nombre: string } | null;
        detalles?: DetalleVenta[];
    } | null;
    pagos?: PagoDetalle[];
}

interface TipoPagoOpcion {
    id: number;
    nombre: string;
    codigo: string;
}

interface Props {
    cuenta: CuentaDetalle;
    tipos_pago?: TipoPagoOpcion[];
}

const numero = (valor: number | string | null | undefined) => Number(valor ?? 0);

const formatoMoneda = (valor: number | string | null | undefined) =>
    new Intl.NumberFormat('es-BO', { style: 'currency', currency: 'BOB', minimumFractionDigits: 2 }).format(numero(valor));

const formatoFecha = (fecha?: string | null) => (fecha ? new Date(fecha).toLocaleDateString('es-BO') : '—');

const NUM = 'font-mono tracking-tight tabular-nums';
const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CARD = 'overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900';
const THEAD =
    'border-b border-blue-100 bg-blue-50/80 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:border-slate-800 dark:bg-[#0e1620] dark:text-slate-400';

// Estado de la cuenta: pendiente azul, parcial ámbar, pagado verde, anulado rojo
const ESTADO_PILL: Record<string, string> = {
    PENDIENTE: 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/30',
    PARCIAL: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    PAGADO: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    ANULADO: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
};
const ESTADO_PUNTO: Record<string, string> = {
    PENDIENTE: 'bg-blue-500',
    PARCIAL: 'bg-amber-500',
    PAGADO: 'bg-emerald-500',
    ANULADO: 'bg-rose-500',
};
const ACENTO_ESTADO: Record<string, string> = {
    PENDIENTE: 'border-t-blue-500 dark:border-t-blue-500',
    PARCIAL: 'border-t-amber-500 dark:border-t-amber-500',
    PAGADO: 'border-t-emerald-500 dark:border-t-emerald-500',
    ANULADO: 'border-t-slate-400 dark:border-t-slate-600',
    VENCIDA: 'border-t-rose-500 dark:border-t-rose-500',
};

/** Color del medio de pago: efectivo verde, QR/transferencia azul, cheque índigo, tarjeta violeta */
const puntoPago = (nombre?: string | null) => {
    const n = (nombre || '').toUpperCase();
    if (n.includes('EFECTIVO')) return 'bg-emerald-500';
    if (n.includes('QR') || n.includes('TRANSF')) return 'bg-blue-500';
    if (n.includes('CHEQUE')) return 'bg-indigo-500';
    if (n.includes('TARJETA')) return 'bg-violet-500';
    return 'bg-slate-400';
};

export default function CuentaPorCobrarShow({ cuenta, tipos_pago = [] }: Props) {
    const { can } = useAuth();
    const [mostrarModalPago, setMostrarModalPago] = useState(false);

    const estado = (cuenta.estado || '').toUpperCase();
    const saldo = numero(cuenta.saldo_pendiente);
    const puedeAbonar = estado !== 'PAGADO' && estado !== 'ANULADO' && saldo > 0;

    // Formato que espera el modal de pago (mismo que usa la lista)
    const cuentaParaPago = {
        id: cuenta.id,
        venta_id: cuenta.venta?.id,
        numero_venta: cuenta.venta?.numero ?? undefined,
        referencia_documento: cuenta.referencia_documento ?? undefined,
        monto_original: numero(cuenta.monto_original),
        saldo_pendiente: saldo,
        fecha_vencimiento: cuenta.fecha_vencimiento,
        dias_vencido: cuenta.dias_vencido ?? 0,
        estado: cuenta.estado,
    };
    const montoOriginal = numero(cuenta.monto_original);
    const pagado = cuenta.monto_pagado !== undefined && cuenta.monto_pagado !== null ? numero(cuenta.monto_pagado) : montoOriginal - saldo;
    const progreso = montoOriginal > 0 ? Math.min(100, Math.max(0, (pagado / montoOriginal) * 100)) : 0;

    const diasVencido = cuenta.dias_vencido ?? 0;
    const vencida = estado !== 'PAGADO' && estado !== 'ANULADO' && saldo > 0 && diasVencido > 0;
    const clienteNombre = cuenta.cliente?.nombre ?? cuenta.venta?.cliente?.nombre ?? 'Sin cliente';
    const clienteTelefono = cuenta.cliente?.telefono ?? null;
    const detalles = cuenta.venta?.detalles ?? [];
    const pagos = cuenta.pagos ?? [];

    const vencimientoDias = (() => {
        if (!cuenta.fecha_vencimiento) return null;
        const v = new Date(cuenta.fecha_vencimiento);
        const hoy = new Date();
        v.setHours(0, 0, 0, 0);
        hoy.setHours(0, 0, 0, 0);
        return Math.round((v.getTime() - hoy.getTime()) / 86400000);
    })();
    const abierta = estado !== 'PAGADO' && estado !== 'ANULADO' && saldo > 0;
    // Semáforo del vencimiento: vencida rojo, hoy ámbar, ≤7 días celeste, resto gris
    const tonoVence = !abierta
        ? 'text-slate-500 dark:text-slate-400'
        : vencimientoDias === null
          ? 'text-slate-700 dark:text-slate-200'
          : vencimientoDias < 0
            ? 'text-rose-700 dark:text-rose-300'
            : vencimientoDias === 0
              ? 'text-amber-700 dark:text-amber-300'
              : vencimientoDias <= 7
                ? 'text-sky-700 dark:text-sky-300'
                : 'text-slate-700 dark:text-slate-200';
    const textoVence = !abierta
        ? null
        : vencimientoDias === null
          ? null
          : vencimientoDias < 0
            ? `hace ${Math.abs(vencimientoDias)} ${Math.abs(vencimientoDias) === 1 ? 'día' : 'días'}`
            : vencimientoDias === 0
              ? 'hoy'
              : `en ${vencimientoDias} ${vencimientoDias === 1 ? 'día' : 'días'}`;
    const acentoEstado = ACENTO_ESTADO[vencida ? 'VENCIDA' : estado] ?? ACENTO_ESTADO.PENDIENTE;

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Ventas', href: '/ventas' },
                { title: 'Cuentas por Cobrar', href: '/ventas/cuentas-por-cobrar' },
                { title: `Cuenta #${cuenta.id}`, href: `/ventas/cuentas-por-cobrar/${cuenta.id}/show` },
            ]}
        >
            <Head title={`Cuenta #${cuenta.id}`} />

            <div className="flex flex-col gap-3 p-4 md:p-6 [&>*]:shrink-0">
                {/* Cabecera compacta */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => router.visit('/ventas/cuentas-por-cobrar')}
                            title="Volver a Cuentas por cobrar"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </button>
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/30 dark:from-blue-500 dark:to-indigo-500">
                            <Receipt className="h-4 w-4" />
                        </span>
                        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                            Cuenta <span className="font-mono">#{cuenta.id}</span>
                        </h1>
                        <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${ESTADO_PILL[estado] ?? ESTADO_PILL.PENDIENTE}`}
                        >
                            <span className={`h-1.5 w-1.5 rounded-full ${ESTADO_PUNTO[estado] ?? ESTADO_PUNTO.PENDIENTE}`} />
                            {estado ? estado.charAt(0) + estado.slice(1).toLowerCase() : 'Pendiente'}
                        </span>
                        {vencida && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-rose-600/20 ring-inset dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                Vencida hace {diasVencido} {diasVencido === 1 ? 'día' : 'días'}
                            </span>
                        )}
                        <span className="hidden text-[13px] text-slate-500 md:inline dark:text-slate-400">
                            · {clienteNombre}
                            {cuenta.venta && (
                                <>
                                    {' · '}
                                    <Link
                                        href={`/ventas/${cuenta.venta.id}`}
                                        className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                                    >
                                        Venta {cuenta.venta.numero ?? `#${cuenta.venta.id}`}
                                    </Link>
                                </>
                            )}
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => window.open(`/ventas/cuentas-por-cobrar/${cuenta.id}/imprimir`, '_blank')}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-blue-200 bg-white px-3 text-[13px] font-medium text-blue-700 transition hover:bg-blue-50 dark:border-blue-500/30 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-blue-500/10"
                        >
                            <Printer className="h-4 w-4" />
                            Imprimir
                        </button>
                        {puedeAbonar && can('ventas.pagos.registrar') && (
                            <button
                                type="button"
                                onClick={() => setMostrarModalPago(true)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-[13px] font-medium text-white shadow-sm shadow-emerald-600/25 transition hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400"
                            >
                                <CreditCard className="h-4 w-4" />
                                Abonar
                            </button>
                        )}
                    </div>
                </div>

                {/* Resumen (bento) */}
                <div
                    className={`overflow-hidden rounded-xl border border-t-4 border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 ${acentoEstado}`}
                >
                    <div className="grid grid-cols-2 gap-px bg-slate-200 lg:grid-cols-4 dark:bg-slate-800">
                        <div className="bg-white px-4 py-3 dark:bg-slate-900">
                            <p className={EYEBROW}>Monto original</p>
                            <p className={`mt-1 text-[20px] font-semibold text-blue-700 dark:text-blue-300 ${NUM}`}>{formatoMoneda(montoOriginal)}</p>
                            <p className="text-[12px] text-slate-500 dark:text-slate-400">Creada {formatoFecha(cuenta.created_at)}</p>
                        </div>
                        <div className="bg-white px-4 py-3 dark:bg-slate-900">
                            <p className={EYEBROW}>Cobrado</p>
                            <p className={`mt-1 text-[20px] font-semibold text-emerald-700 dark:text-emerald-300 ${NUM}`}>{formatoMoneda(pagado)}</p>
                            <div className="mt-1.5 flex items-center gap-2">
                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                    <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progreso}%` }} />
                                </div>
                                <span className={`text-[12px] font-semibold text-emerald-700 dark:text-emerald-300 ${NUM}`}>
                                    {progreso.toFixed(0)}%
                                </span>
                            </div>
                        </div>
                        <div className="bg-white px-4 py-3 dark:bg-slate-900">
                            <p className={EYEBROW}>Saldo pendiente</p>
                            <p
                                className={`mt-1 text-[20px] font-semibold ${NUM} ${
                                    saldo <= 0
                                        ? 'text-emerald-700 dark:text-emerald-300'
                                        : vencida
                                          ? 'text-rose-700 dark:text-rose-300'
                                          : 'text-amber-700 dark:text-amber-300'
                                }`}
                            >
                                {saldo <= 0 ? '✓ ' : ''}
                                {formatoMoneda(saldo)}
                            </p>
                            <p className="text-[12px] text-slate-500 dark:text-slate-400">
                                {saldo <= 0
                                    ? 'Cuenta saldada'
                                    : `${pagos.filter((p) => (p.estado || '').toUpperCase() !== 'ANULADO').length} cobro(s) registrados`}
                            </p>
                        </div>
                        <div className="bg-white px-4 py-3 dark:bg-slate-900">
                            <p className={EYEBROW}>Vencimiento</p>
                            <p className={`mt-1 text-[20px] font-semibold ${NUM} ${tonoVence}`}>{formatoFecha(cuenta.fecha_vencimiento)}</p>
                            {textoVence && (
                                <p className={`text-[12px] font-medium ${tonoVence}`}>
                                    {vencimientoDias! < 0 ? 'Venció ' : 'Vence '}
                                    {textoVence}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Datos del cliente */}
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-slate-200 px-4 py-2.5 text-[13px] dark:border-slate-800">
                        <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                            <User className="h-3.5 w-3.5 text-violet-500" />
                            <span className="font-medium text-slate-900 dark:text-slate-100">{clienteNombre}</span>
                            {cuenta.cliente?.codigo_cliente && (
                                <span className="font-mono text-[12px] text-slate-400">{cuenta.cliente.codigo_cliente}</span>
                            )}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                            <Phone className="h-3.5 w-3.5 text-emerald-500" />
                            {clienteTelefono ? (
                                <a
                                    href={`tel:${clienteTelefono}`}
                                    className="font-medium text-slate-900 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-300"
                                >
                                    {clienteTelefono}
                                </a>
                            ) : (
                                '—'
                            )}
                        </span>
                        {cuenta.venta && (
                            <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                                <FileText className="h-3.5 w-3.5 text-blue-500" />
                                <Link href={`/ventas/${cuenta.venta.id}`} className="font-medium text-blue-600 hover:underline dark:text-blue-400">
                                    Venta {cuenta.venta.numero ?? `#${cuenta.venta.id}`}
                                </Link>
                            </span>
                        )}
                        {cuenta.referencia_documento && (
                            <span className="text-slate-500 dark:text-slate-400">
                                Ref. <span className="font-mono text-slate-700 dark:text-slate-300">{cuenta.referencia_documento}</span>
                            </span>
                        )}
                    </div>
                    {cuenta.observaciones && (
                        <p className="border-t border-amber-200 bg-amber-50/60 px-4 py-2 text-[13px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200">
                            {cuenta.observaciones}
                        </p>
                    )}
                </div>

                {/* Cobros */}
                <div className={`${CARD} border-t-2 border-t-emerald-500 dark:border-t-emerald-500`}>
                    <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Cobros</h2>
                        <span className="rounded-full bg-emerald-50 px-1.5 text-[12px] font-semibold text-emerald-700 tabular-nums dark:bg-emerald-500/10 dark:text-emerald-300">
                            {pagos.length}
                        </span>
                    </div>
                    {pagos.length === 0 ? (
                        <p className="flex items-center gap-2 px-4 py-6 text-sm text-slate-500 dark:text-slate-400">
                            <Clock className="h-4 w-4 text-amber-500" />
                            Aún no hay cobros registrados.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="min-w-full text-sm">
                                <thead className={THEAD}>
                                    <tr>
                                        <th className="px-3 py-2 text-left">Fecha</th>
                                        <th className="px-3 py-2 text-left">Tipo de pago</th>
                                        <th className="px-3 py-2 text-left">Registró</th>
                                        <th className="px-3 py-2 text-right">Monto</th>
                                        <th className="px-3 py-2 text-center">Estado</th>
                                        <th className="px-3 py-2 text-left">Observaciones</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {pagos.map((pago) => {
                                        const anulado = (pago.estado || '').toUpperCase() === 'ANULADO';
                                        return (
                                            <tr
                                                key={pago.id}
                                                className={`${anulado ? 'opacity-60 shadow-[inset_3px_0_0_0_#f43f5e]' : 'shadow-[inset_3px_0_0_0_#10b981]'} hover:bg-blue-50/40 dark:hover:bg-slate-800/40`}
                                            >
                                                <td className={`px-3 py-2 whitespace-nowrap text-slate-700 dark:text-slate-300 ${NUM}`}>
                                                    {formatoFecha(pago.fecha_pago)}
                                                </td>
                                                <td className="px-3 py-2">
                                                    <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                                                        <span className={`h-2 w-2 rounded-full ${puntoPago(pago.tipo_pago?.nombre)}`} />
                                                        {pago.tipo_pago?.nombre || 'Sin tipo'}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{pago.usuario?.name || '—'}</td>
                                                <td
                                                    className={`px-3 py-2 text-right font-semibold whitespace-nowrap ${NUM} ${
                                                        anulado ? 'text-slate-400 line-through' : 'text-emerald-700 dark:text-emerald-300'
                                                    }`}
                                                >
                                                    {formatoMoneda(pago.monto)}
                                                </td>
                                                <td className="px-3 py-2 text-center">
                                                    <span
                                                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                                                            anulado
                                                                ? 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30'
                                                                : 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30'
                                                        }`}
                                                    >
                                                        {pago.estado || 'CONFIRMADO'}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2 text-slate-500 dark:text-slate-400">{pago.observaciones || '—'}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* Productos de la venta */}
                {cuenta.venta && (
                    <div className={`${CARD} border-t-2 border-t-indigo-500 dark:border-t-indigo-500`}>
                        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
                            <Package className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Productos de la venta</h2>
                            <span className="rounded-full bg-indigo-50 px-1.5 text-[12px] font-semibold text-indigo-700 tabular-nums dark:bg-indigo-500/10 dark:text-indigo-300">
                                {detalles.length}
                            </span>
                        </div>
                        {detalles.length === 0 ? (
                            <p className="flex items-center gap-2 px-4 py-6 text-sm text-slate-500 dark:text-slate-400">
                                <XCircle className="h-4 w-4" />
                                La venta no tiene productos registrados.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="min-w-full text-sm">
                                    <thead className={THEAD}>
                                        <tr>
                                            <th className="px-3 py-2 text-right">Cant.</th>
                                            <th className="px-3 py-2 text-left">SKU</th>
                                            <th className="px-3 py-2 text-left">Producto</th>
                                            <th className="px-3 py-2 text-right">P. unitario</th>
                                            <th className="px-3 py-2 text-right">Descuento</th>
                                            <th className="px-3 py-2 text-right">Subtotal</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {detalles.map((d) => (
                                            <tr key={d.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/40">
                                                <td className={`px-3 py-2 text-right font-semibold text-violet-700 dark:text-violet-300 ${NUM}`}>
                                                    {numero(d.cantidad)}
                                                </td>
                                                <td className="px-3 py-2 font-mono text-[12px] text-indigo-600 dark:text-indigo-400">
                                                    {d.producto?.sku ?? '—'}
                                                </td>
                                                <td className="px-3 py-2 text-slate-800 dark:text-slate-200">
                                                    {d.producto?.nombre ?? 'Producto eliminado'}
                                                </td>
                                                <td className={`px-3 py-2 text-right text-slate-600 dark:text-slate-300 ${NUM}`}>
                                                    {formatoMoneda(d.precio_unitario)}
                                                </td>
                                                <td
                                                    className={`px-3 py-2 text-right ${NUM} ${numero(d.descuento) > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-400'}`}
                                                >
                                                    {numero(d.descuento) > 0 ? formatoMoneda(d.descuento) : '—'}
                                                </td>
                                                <td className={`px-3 py-2 text-right font-semibold text-slate-900 dark:text-slate-100 ${NUM}`}>
                                                    {formatoMoneda(d.subtotal)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot className="border-t border-blue-100 bg-blue-50/60 dark:border-slate-800 dark:bg-slate-800/40">
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="px-3 py-2 text-right text-[12px] font-medium text-slate-600 uppercase dark:text-slate-400"
                                            >
                                                Total venta
                                            </td>
                                            <td className={`px-3 py-2 text-right font-bold text-blue-700 dark:text-blue-300 ${NUM}`}>
                                                {formatoMoneda(detalles.reduce((s, d) => s + numero(d.subtotal), 0))}
                                            </td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        )}
                    </div>
                )}
            </div>
            <RegistrarPagoModal
                show={mostrarModalPago}
                onHide={() => setMostrarModalPago(false)}
                clienteId={cuenta.cliente?.id ?? cuenta.venta?.cliente?.id ?? 0}
                cuentaPorCobrar={cuentaParaPago}
                onPagoRegistrado={() => router.reload({ only: ['cuenta'] })}
                tipo="ventas"
                tipos_pago={tipos_pago}
            />
        </AppLayout>
    );
}
