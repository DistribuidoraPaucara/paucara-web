/**
 * Page: Cajas/ReportesDiariosDetalle
 *
 * Detalle de un cierre de caja: montos del cierre, estado de revisión, cómo se llega al
 * efectivo esperado, datos de referencia y todos los movimientos de la apertura con filtros.
 */

import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal, type TipoDocumento } from '@/presentation/components/impresion/OutputSelectionModal';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { type BreadcrumbItem } from '@/types';
import { Head, Link } from '@inertiajs/react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { AlertTriangle, ArrowLeft, ClipboardList, Download, Eye, Landmark, MessageSquare, Printer, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';

interface TipoOperacion {
    id: number;
    codigo: string;
    nombre: string;
    direccion?: 'ENTRADA' | 'SALIDA' | 'AJUSTE';
}

interface TipoPago {
    id: number;
    nombre: string;
}

interface Venta {
    id: number;
    numero_documento: string;
    total?: number;
    monto_pagado?: number;
    monto_pendiente?: number;
    tipo_pago_id?: number;
    estado_documento?: { id: number; codigo: string; nombre: string } | null;
    cliente?: { id: number; nombre: string } | null;
    detallesPagoVenta?: Array<{ id: number; monto: number; tipo_pago_id: number; tipoPago?: TipoPago | null }>;
}

interface Movimiento {
    id: number;
    fecha: string;
    usuario: { id: number | null; name: string };
    tipo_operacion: { codigo: string; nombre: string };
    numero_documento: string;
    monto: number;
    observaciones?: string | null;
    venta_id?: number | null;
    pago_id?: number | null;
    pago_estado?: string | null; // Estado del cobro de CxC; si es ANULADO el tipo llega como PAGO-ANULADO
    tipo_pago_id?: number | null;
    tipo_pago?: TipoPago | null;
    venta?: Venta | null;
}

interface TotalPorTipo {
    codigo: string;
    nombre: string;
    cantidad: number;
    total: number;
}

interface Cierre {
    id: number;
    apertura_caja_id: number;
    usuario_id: number;
    usuario: { id: number; name: string };
    caja: { id: number; nombre: string };
    fecha_apertura: string;
    fecha_cierre: string;
    monto_apertura: number;
    monto_esperado: number;
    monto_real: number;
    monto_transferencias?: number | null;
    monto_total_esperado?: number | null;
    diferencia: number;
    observaciones?: string | null;
    observaciones_apertura?: string | null;
    estado_cierre?: { codigo: string; nombre: string } | null;
    verificador?: string | null;
    fecha_verificacion?: string | null;
    observaciones_verificacion?: string | null;
    observaciones_rechazo?: string | null;
}

interface LineaTipo {
    codigo: string;
    nombre: string;
    total: number;
    cantidad: number;
}

interface Cuadre {
    efectivo: {
        apertura: number;
        ingresos: number;
        egresos: number;
        total: number;
        ingresos_por_tipo: LineaTipo[];
        egresos_por_tipo: LineaTipo[];
    } | null;
    no_efectivo: {
        ingresos: number;
        egresos: number;
        neto: number;
        cantidad: number;
        por_medio: Array<{ codigo: string; nombre: string; ingresos: number; egresos: number; cantidad: number }>;
    } | null;
    total_efectivo: number;
    total_general: number;
}

interface DatosResumen {
    totalVentas: number;
    ventasAnuladas: number;
    pagosCredito: number;
    totalIngresos: number;
    totalEgresos: number;
    sumatorialGastos: number;
    sumatorialPagosSueldo: number;
    sumatorialAnticipos: number;
    sumatorialCompras: number;
    sumatorialServicio: number;
    sumatorialDevoluciones: number;
    detallesPagosVentaPorTipo:
        | Record<string, { codigo: string; cantidad: number; total: number }>
        | Array<{ tipo: string; codigo: string; total: number; cantidad: number }>;
}

interface Props {
    cierre: Cierre;
    movimientos: Movimiento[];
    totales_por_tipo: TotalPorTipo[];
    tipos_operacion: TipoOperacion[];
    tipos_pago?: TipoPago[];
    datosResumen?: DatosResumen;
    cuadre?: Cuadre;
}

// ── Estilo ───────────────────────────────────────────────────────────────────
const NUM = 'font-mono tabular-nums tracking-tight';
const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const LABEL = 'mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400';
const CAMPO =
    'h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 focus:outline-none dark:border-white/[0.08] dark:bg-[#10151c] dark:text-slate-100 dark:focus:border-blue-400';
const BTN_GHOST =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 dark:border-white/[0.08] dark:bg-transparent dark:text-slate-200 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const BTN_ICONO =
    'inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const TH = 'px-3 py-2 text-left text-[11px] font-medium tracking-wider whitespace-nowrap text-slate-500 uppercase dark:text-slate-400';

const fmtBs = (n: number) => `Bs ${Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtFecha = (iso: string | null | undefined, patron = 'dd/MM/yyyy HH:mm') => (iso ? format(parseISO(iso), patron, { locale: es }) : '—');
const normalizar = (s?: string | null) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '').toUpperCase();

function duracion(desde: string, hasta: string) {
    const min = Math.max(0, Math.round((parseISO(hasta).getTime() - parseISO(desde).getTime()) / 60000));
    const d = Math.floor(min / 1440);
    const h = Math.floor((min % 1440) / 60);
    const m = min % 60;
    return d > 0 ? `${d} d ${h} h` : h > 0 ? `${h} h ${m} min` : `${m} min`;
}

const TONO = {
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900',
    red: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
    amber: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900',
    blue: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-900',
    violet: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:ring-violet-900',
    slate: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
} as const;
const DOT = {
    green: 'bg-emerald-500',
    red: 'bg-rose-500',
    amber: 'bg-amber-500',
    blue: 'bg-blue-500',
    violet: 'bg-violet-500',
    slate: 'bg-slate-400',
} as const;
type Tono = keyof typeof TONO;

function Pill({ tono, children, title }: { tono: Tono; children: React.ReactNode; title?: string }) {
    return (
        <span
            title={title}
            className={`inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${TONO[tono]}`}
        >
            <span className={`h-1.5 w-1.5 rounded-full ${DOT[tono]}`} />
            {children}
        </span>
    );
}

const ESTADOS_CIERRE: Record<string, { tono: Tono; texto: string }> = {
    PENDIENTE: { tono: 'amber', texto: 'Pendiente de revisión' },
    CONSOLIDADA: { tono: 'green', texto: 'Consolidada' },
    RECHAZADA: { tono: 'red', texto: 'Rechazada' },
    CORREGIDA: { tono: 'blue', texto: 'Corregida' },
};

const tonoPago = (nombre?: string | null): Tono => {
    const n = normalizar(nombre);
    if (n.includes('EFECTIVO')) return 'green';
    if (n.includes('CREDITO')) return 'violet';
    if (n.includes('TRANSF') || n.includes('QR') || n.includes('TARJETA')) return 'blue';
    return 'slate';
};

const estadoVenta = (v?: Venta | null): 'aprobada' | 'anulada' | 'otra' | null => {
    const c = v?.estado_documento?.codigo?.toUpperCase();
    if (!c) return null;
    if (c === 'APROBADO' || c === 'APROBADA') return 'aprobada';
    if (c === 'ANULADO' || c === 'ANULADA') return 'anulada';
    return 'otra';
};

function EstadoVentaPill({ venta }: { venta?: Venta | null }) {
    const e = estadoVenta(venta);
    if (!e || !venta?.estado_documento) return null;
    return <Pill tono={e === 'aprobada' ? 'green' : e === 'anulada' ? 'red' : 'slate'}>{venta.estado_documento.nombre}</Pill>;
}

/** Venta cuyo movimiento no coincide con el total, o con saldo pendiente sin registrar. */
const tieneDiscrepancia = (mov: Movimiento) => {
    if (mov.tipo_operacion.codigo !== 'VENTA' || !mov.venta) return false;
    const total = Number(mov.venta.total ?? 0);
    return Math.abs(Number(mov.monto) - total) > 0.01 || Math.abs(total - Number(mov.venta.monto_pagado ?? 0)) > 0.01;
};

/** Movimientos que se imprimen desde la venta, no desde aquí. */
const SIN_IMPRESION = new Set(['VENTA', 'CREDITO', 'ANULADO-VENTA', 'ANULACION', 'PAGO-ANULADO']);

const TIPO_DOCUMENTO: Record<string, TipoDocumento> = { PAGO: 'pago', COMPRA: 'compra' };

export default function ReportesDiariosDetalle({ cierre, movimientos, totales_por_tipo, tipos_pago = [], datosResumen, cuadre }: Props) {
    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Admin', href: '/admin/dashboard' },
        { title: 'Cajas', href: '/cajas' },
        { title: 'Reportes diarios', href: '/cajas/admin/reportes-diarios' },
        { title: `Cierre #${cierre.id}`, href: '#' },
    ];

    const creditoTipoPagoId = tipos_pago.find((tp) => normalizar(tp.nombre).includes('CREDIT'))?.id;

    // ── Filtros ──────────────────────────────────────────────────────────────
    const [tipoSeleccionado, setTipoSeleccionado] = useState('');
    const [tipoPagoSeleccionado, setTipoPagoSeleccionado] = useState<number | ''>('');
    const [busqueda, setBusqueda] = useState('');
    const [montoMin, setMontoMin] = useState('');
    const [montoMax, setMontoMax] = useState('');
    const [filtroEstadoVenta, setFiltroEstadoVenta] = useState('');

    const [movimientoSeleccionado, setMovimientoSeleccionado] = useState<Movimiento | null>(null);
    const [isImpresionCierreAbierto, setIsImpresionCierreAbierto] = useState(false);
    const [ventaSeleccionada, setVentaSeleccionada] = useState<Venta | null>(null);

    const variosUsuarios = useMemo(() => new Set(movimientos.map((m) => m.usuario.name)).size > 1, [movimientos]);

    // Chips por tipo de operación (con cantidad y total), en el orden en que llegan
    const tipos = useMemo(() => {
        const mapa = new Map<string, { codigo: string; nombre: string; cantidad: number; total: number }>();
        movimientos.forEach((m) => {
            const t = mapa.get(m.tipo_operacion.codigo) ?? {
                codigo: m.tipo_operacion.codigo,
                nombre: m.tipo_operacion.nombre,
                cantidad: 0,
                total: 0,
            };
            t.cantidad += 1;
            t.total += Number(m.monto);
            mapa.set(t.codigo, t);
        });
        return [...mapa.values()];
    }, [movimientos]);

    const movimientosFiltrados = useMemo(() => {
        const min = montoMin === '' ? null : Number(montoMin);
        const max = montoMax === '' ? null : Number(montoMax);
        const texto = busqueda.trim().toLowerCase();
        return movimientos.filter((mov) => {
            if (tipoSeleccionado && mov.tipo_operacion.codigo !== tipoSeleccionado) return false;
            if (tipoPagoSeleccionado !== '') {
                const coincide =
                    mov.tipo_pago_id === tipoPagoSeleccionado ||
                    mov.venta?.tipo_pago_id === tipoPagoSeleccionado ||
                    mov.venta?.detallesPagoVenta?.some((d) => d.tipo_pago_id === tipoPagoSeleccionado) ||
                    (mov.tipo_operacion.codigo === 'CREDITO' && creditoTipoPagoId === tipoPagoSeleccionado);
                if (!coincide) return false;
            }
            if (filtroEstadoVenta) {
                const e = estadoVenta(mov.venta);
                if (filtroEstadoVenta === 'aprobadas' && e !== 'aprobada') return false;
                if (filtroEstadoVenta === 'anuladas' && e !== 'anulada') return false;
            }
            if (texto && !mov.numero_documento.toLowerCase().includes(texto) && !(mov.venta?.cliente?.nombre ?? '').toLowerCase().includes(texto))
                return false;
            if (min !== null && Math.abs(mov.monto) < min) return false;
            if (max !== null && Math.abs(mov.monto) > max) return false;
            return true;
        });
    }, [movimientos, tipoSeleccionado, tipoPagoSeleccionado, busqueda, montoMin, montoMax, filtroEstadoVenta, creditoTipoPagoId]);

    const totalIngresos = movimientosFiltrados.filter((m) => m.monto > 0).reduce((s, m) => s + Number(m.monto), 0);
    const totalEgresos = movimientosFiltrados.filter((m) => m.monto < 0).reduce((s, m) => s + Number(m.monto), 0);
    const totalNeto = totalIngresos + totalEgresos;
    const conDiscrepancia = movimientos.filter(tieneDiscrepancia).length;

    const hayFiltros =
        !!tipoSeleccionado || tipoPagoSeleccionado !== '' || !!busqueda.trim() || montoMin !== '' || montoMax !== '' || !!filtroEstadoVenta;

    const limpiarFiltros = () => {
        setTipoSeleccionado('');
        setTipoPagoSeleccionado('');
        setBusqueda('');
        setMontoMin('');
        setMontoMax('');
        setFiltroEstadoVenta('');
    };

    const urlDescargaFiltrada = () => {
        const params = new URLSearchParams({ formato: 'A4' });
        if (tipoSeleccionado) params.append('tipos', tipoSeleccionado);
        if (tipoPagoSeleccionado !== '') params.append('tipos_pago', String(tipoPagoSeleccionado));
        if (busqueda.trim()) params.append('busqueda', busqueda.trim());
        if (filtroEstadoVenta) params.append('estado_venta', filtroEstadoVenta);
        if (montoMin !== '') params.append('monto_min', montoMin);
        if (montoMax !== '') params.append('monto_max', montoMax);
        return `/cajas/admin/reportes-diarios/${cierre.id}/descargar-filtrado?${params.toString()}`;
    };

    // ── Datos del encabezado ───────────────────────────────────────────────────
    const dif = Number(cierre.diferencia);
    const cuadra = Math.abs(dif) < 0.005;
    const estadoCierre = cierre.estado_cierre ? ESTADOS_CIERRE[cierre.estado_cierre.codigo] : undefined;

    // Antes del 09/12/2026 el esperado guardado incluía transferencias/QR
    const esperadoConBanco =
        !!cuadre &&
        Math.abs(cuadre.total_general - cuadre.total_efectivo) > 0.005 &&
        Math.abs(Number(cierre.monto_esperado) - cuadre.total_general) < 0.005 &&
        Math.abs(Number(cierre.monto_esperado) - cuadre.total_efectivo) > 0.005;

    // Total esperado = efectivo del cajón + transferencias/QR (banco)
    const efectivoEsperadoCajon = cuadre ? cuadre.total_efectivo : Number(cierre.monto_esperado);
    const transfEsperadas = cierre.monto_transferencias != null ? Number(cierre.monto_transferencias) : Number(cuadre?.no_efectivo?.neto ?? 0);
    const totalEsperado = cierre.monto_total_esperado != null ? Number(cierre.monto_total_esperado) : efectivoEsperadoCajon + transfEsperadas;

    const credito = totales_por_tipo.find((t) => t.codigo === 'CREDITO');
    const ventasPorMedio = datosResumen
        ? Array.isArray(datosResumen.detallesPagosVentaPorTipo)
            ? datosResumen.detallesPagosVentaPorTipo.map((d) => ({ nombre: d.tipo, total: d.total, cantidad: d.cantidad }))
            : Object.entries(datosResumen.detallesPagosVentaPorTipo ?? {}).map(([nombre, d]) => ({ nombre, total: d.total, cantidad: d.cantidad }))
        : [];

    const notas = [
        cierre.observaciones_rechazo && { titulo: 'Motivo del rechazo', texto: cierre.observaciones_rechazo, rojo: true },
        cierre.observaciones_verificacion && { titulo: 'Nota de revisión', texto: cierre.observaciones_verificacion, rojo: false },
        cierre.observaciones && { titulo: 'Nota del cierre', texto: cierre.observaciones, rojo: false },
        cierre.observaciones_apertura && { titulo: 'Nota de apertura', texto: cierre.observaciones_apertura, rojo: false },
    ].filter(Boolean) as Array<{ titulo: string; texto: string; rojo: boolean }>;

    const montos = [
        {
            label: 'Inicial',
            valor: fmtBs(cierre.monto_apertura),
            borde: 'border-t-blue-500',
            texto: 'text-blue-700 dark:text-blue-300',
            sub: `apertura #${cierre.apertura_caja_id}`,
        },
        {
            label: 'Efectivo esperado',
            valor: fmtBs(cierre.monto_esperado),
            borde: 'border-t-indigo-500',
            texto: 'text-indigo-700 dark:text-indigo-300',
            sub: esperadoConBanco ? 'incluye transferencias/QR *' : 'efectivo',
        },
        {
            label: 'Efectivo contado',
            valor: fmtBs(cierre.monto_real),
            borde: 'border-t-slate-400',
            texto: 'text-slate-900 dark:text-slate-100',
            sub: `por ${cierre.usuario.name}`,
        },
        {
            label: 'Diferencia',
            valor: cuadra ? fmtBs(0) : `${dif > 0 ? '+' : '−'}${fmtBs(Math.abs(dif))}`,
            borde: cuadra ? 'border-t-emerald-500' : dif < 0 ? 'border-t-rose-500' : 'border-t-amber-500',
            texto: cuadra
                ? 'text-emerald-700 dark:text-emerald-300'
                : dif < 0
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-amber-700 dark:text-amber-300',
            sub: cuadra ? 'cuadra' : dif < 0 ? 'faltante' : 'sobrante',
        },
    ];

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`Cierre de caja #${cierre.id}`} />

            <div className="mx-auto max-w-7xl space-y-4 p-4 sm:px-6 lg:px-8">
                {/* Encabezado */}
                <header className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <Link
                            href="/cajas/admin/reportes-diarios"
                            className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" /> Reportes diarios
                        </Link>
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Cierre #{cierre.id}</h1>
                            {estadoCierre && <Pill tono={estadoCierre.tono}>{estadoCierre.texto}</Pill>}
                            {cuadra ? (
                                <Pill tono="green">Cuadra</Pill>
                            ) : (
                                <Pill tono={dif < 0 ? 'red' : 'amber'}>{dif < 0 ? 'Faltante' : 'Sobrante'}</Pill>
                            )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {cierre.caja.nombre} · {cierre.usuario.name} · {fmtFecha(cierre.fecha_apertura)} → {fmtFecha(cierre.fecha_cierre)} (
                            {duracion(cierre.fecha_apertura, cierre.fecha_cierre)})
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <a href={`/cajas/admin/reportes-diarios/${cierre.id}/descargar?formato=A4`} className={BTN_GHOST}>
                            <Download className="h-3.5 w-3.5" /> PDF
                        </a>
                        <button
                            type="button"
                            onClick={() => setIsImpresionCierreAbierto(true)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-xs font-medium text-white transition hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600"
                        >
                            <Printer className="h-3.5 w-3.5" /> Imprimir cierre
                        </button>
                    </div>
                </header>

                {/* Montos del cierre + revisión + notas */}
                <section className={`${CARD} overflow-hidden`}>
                    {/* Total esperado (principal) */}
                    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-amber-200 bg-amber-50/70 px-4 py-3 dark:border-amber-500/20 dark:bg-amber-500/[0.08]">
                        <div>
                            <p className="text-[11px] font-semibold tracking-wider text-amber-700 uppercase dark:text-amber-300">
                                Total esperado · efectivo + transf./QR
                            </p>
                            <p className={`mt-0.5 text-3xl font-bold text-amber-700 dark:text-amber-200 ${NUM}`}>{fmtBs(totalEsperado)}</p>
                        </div>
                        <dl className={`flex flex-wrap gap-x-6 gap-y-1 text-xs ${NUM}`}>
                            <div>
                                <dt className="text-slate-500 dark:text-slate-400">Efectivo (cajón)</dt>
                                <dd className="text-sm font-semibold text-slate-900 dark:text-slate-100">{fmtBs(efectivoEsperadoCajon)}</dd>
                            </div>
                            <div>
                                <dt className="text-slate-500 dark:text-slate-400">+ Transf./QR (banco)</dt>
                                <dd className="text-sm font-semibold text-blue-700 dark:text-blue-300">{fmtBs(transfEsperadas)}</dd>
                            </div>
                        </dl>
                    </div>
                    <dl className="grid grid-cols-2 gap-px bg-slate-200 md:grid-cols-4 dark:bg-white/[0.07]">
                        {montos.map((m) => (
                            <div key={m.label} className={`border-t-2 bg-white px-4 py-3 dark:bg-[#10151c] ${m.borde}`}>
                                <dt className={EYEBROW}>{m.label}</dt>
                                <dd className={`mt-1 text-xl font-semibold ${NUM} ${m.texto}`}>{m.valor}</dd>
                                <dd className="text-[11px] text-slate-500 dark:text-slate-400">{m.sub}</dd>
                            </div>
                        ))}
                    </dl>

                    {(cierre.verificador || notas.length > 0) && (
                        <div className="grid gap-2 border-t border-slate-200 px-4 py-3 text-xs sm:grid-cols-2 lg:grid-cols-4 dark:border-white/[0.07]">
                            {cierre.verificador && (
                                <div className="rounded-md bg-slate-50 px-3 py-2 dark:bg-white/[0.03]">
                                    <span className={`${LABEL} !mb-0.5`}>Revisado por</span>
                                    <span className="text-slate-700 dark:text-slate-200">
                                        {cierre.verificador} · {fmtFecha(cierre.fecha_verificacion)}
                                    </span>
                                </div>
                            )}
                            {notas.map((n) => (
                                <div
                                    key={n.titulo}
                                    className={`rounded-md px-3 py-2 ${n.rojo ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300' : 'bg-slate-50 text-slate-700 dark:bg-white/[0.03] dark:text-slate-200'}`}
                                >
                                    <span className={`${LABEL} !mb-0.5 flex items-center gap-1`}>
                                        <MessageSquare className="h-3 w-3" /> {n.titulo}
                                    </span>
                                    {n.texto}
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                {/* Cómo se llega al esperado */}
                {cuadre?.efectivo && (
                    <section className={`${CARD} overflow-hidden`}>
                        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-white/[0.07]">
                            <p className={EYEBROW}>Cómo se llega al efectivo esperado</p>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">solo movimientos en efectivo</span>
                        </div>
                        <div className="grid gap-px bg-slate-200 md:grid-cols-3 dark:bg-white/[0.07]">
                            {/* Entradas */}
                            <div className="border-t-2 border-t-emerald-500 bg-white px-4 py-3 dark:bg-[#10151c]">
                                <p className="text-[11px] font-medium tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
                                    Entradas en efectivo
                                </p>
                                <p className={`mt-1 text-lg font-semibold text-emerald-700 dark:text-emerald-300 ${NUM}`}>
                                    +{fmtBs(cuadre.efectivo.ingresos)}
                                </p>
                                <ul className="mt-2 space-y-1 text-xs">
                                    {cuadre.efectivo.ingresos_por_tipo.map((l) => (
                                        <li key={l.codigo} className="flex justify-between gap-2 text-slate-600 dark:text-slate-300">
                                            <span>
                                                {l.nombre} <span className="text-slate-400">×{l.cantidad}</span>
                                            </span>
                                            <span className={NUM}>{fmtBs(l.total)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                            {/* Salidas */}
                            <div className="border-t-2 border-t-rose-500 bg-white px-4 py-3 dark:bg-[#10151c]">
                                <p className="text-[11px] font-medium tracking-wider text-rose-700 uppercase dark:text-rose-400">
                                    Salidas en efectivo
                                </p>
                                <p className={`mt-1 text-lg font-semibold text-rose-700 dark:text-rose-300 ${NUM}`}>
                                    −{fmtBs(cuadre.efectivo.egresos)}
                                </p>
                                <ul className="mt-2 space-y-1 text-xs">
                                    {cuadre.efectivo.egresos_por_tipo.length === 0 && <li className="text-slate-400">Sin salidas</li>}
                                    {cuadre.efectivo.egresos_por_tipo.map((l) => (
                                        <li key={l.codigo} className="flex justify-between gap-2 text-slate-600 dark:text-slate-300">
                                            <span>
                                                {l.nombre} <span className="text-slate-400">×{l.cantidad}</span>
                                            </span>
                                            <span className={NUM}>{fmtBs(l.total)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                            {/* Resultado */}
                            <div className="border-t-2 border-t-indigo-500 !bg-indigo-50/50 px-4 py-3 dark:!bg-indigo-500/[0.06]">
                                <p className="text-[11px] font-medium tracking-wider text-indigo-700 uppercase dark:text-indigo-400">
                                    Efectivo esperado
                                </p>
                                <p className={`mt-1 text-lg font-semibold text-indigo-700 dark:text-indigo-300 ${NUM}`}>
                                    {fmtBs(cuadre.total_efectivo)}
                                </p>
                                <dl className={`mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300 ${NUM}`}>
                                    <div className="flex justify-between">
                                        <dt>Inicial</dt>
                                        <dd>{fmtBs(cuadre.efectivo.apertura)}</dd>
                                    </div>
                                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                                        <dt>+ Entradas</dt>
                                        <dd>{fmtBs(cuadre.efectivo.ingresos)}</dd>
                                    </div>
                                    <div className="flex justify-between text-rose-700 dark:text-rose-400">
                                        <dt>− Salidas</dt>
                                        <dd>{fmtBs(cuadre.efectivo.egresos)}</dd>
                                    </div>
                                    <div className="flex justify-between border-t border-indigo-200 pt-1 font-semibold text-indigo-700 dark:border-indigo-500/30 dark:text-indigo-300">
                                        <dt>= Esperado</dt>
                                        <dd>{fmtBs(cuadre.total_efectivo)}</dd>
                                    </div>
                                </dl>
                            </div>
                        </div>

                        {/* Va al banco */}
                        {cuadre.no_efectivo && cuadre.no_efectivo.cantidad > 0 && (
                            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-slate-200 bg-blue-50/50 px-4 py-2.5 text-xs dark:border-white/[0.07] dark:bg-blue-500/[0.05]">
                                <span className="inline-flex items-center gap-1.5 font-medium text-blue-700 dark:text-blue-300">
                                    <Landmark className="h-3.5 w-3.5" /> Va al banco (no se cuenta en caja)
                                </span>
                                {cuadre.no_efectivo.por_medio.map((p) => (
                                    <span key={p.codigo} className={`text-slate-600 dark:text-slate-300 ${NUM}`}>
                                        {p.nombre}: <span className="text-emerald-700 dark:text-emerald-400">+{fmtBs(p.ingresos)}</span>
                                        {p.egresos > 0 && <span className="text-rose-700 dark:text-rose-400"> −{fmtBs(p.egresos)}</span>}
                                    </span>
                                ))}
                                <span className={`ml-auto font-semibold text-blue-700 dark:text-blue-300 ${NUM}`}>
                                    Neto {fmtBs(cuadre.no_efectivo.neto)}
                                </span>
                            </div>
                        )}

                        {esperadoConBanco && (
                            <div className="flex items-start gap-2 border-t border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>
                                    * Este cierre se hizo antes del 09/12/2026: el esperado guardado ({fmtBs(cierre.monto_esperado)}) incluye
                                    transferencias/QR. Contando solo efectivo serían {fmtBs(cuadre.total_efectivo)}.
                                </span>
                            </div>
                        )}

                        {/* Referencia: ventas */}
                        {datosResumen && (
                            <div className="grid grid-cols-2 gap-px border-t border-slate-200 bg-slate-200 sm:grid-cols-4 dark:border-white/[0.07] dark:bg-white/[0.07]">
                                {[
                                    {
                                        label: 'Total ventas',
                                        valor: fmtBs(datosResumen.totalVentas),
                                        extra: ventasPorMedio.map((v) => `${v.nombre} ${fmtBs(v.total)}`).join(' · '),
                                    },
                                    {
                                        label: 'Crédito otorgado',
                                        valor: fmtBs(credito?.total ?? 0),
                                        extra: credito ? `${credito.cantidad} venta(s), no entra a caja` : 'no entra a caja',
                                    },
                                    { label: 'Cobros de crédito', valor: fmtBs(datosResumen.pagosCredito), extra: 'todos los medios' },
                                    { label: 'Ventas anuladas', valor: fmtBs(datosResumen.ventasAnuladas), extra: 'referencia' },
                                ].map((r) => (
                                    <div key={r.label} className="bg-violet-50/40 px-4 py-2.5 dark:bg-violet-500/[0.04]">
                                        <p className="text-[11px] font-medium tracking-wider text-violet-700 uppercase dark:text-violet-400">
                                            {r.label}
                                        </p>
                                        <p className={`text-sm font-semibold text-slate-800 dark:text-slate-100 ${NUM}`}>{r.valor}</p>
                                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400" title={r.extra}>
                                            {r.extra}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {/* Movimientos */}
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white dark:bg-blue-500">
                                <ClipboardList className="h-4 w-4" />
                            </div>
                            <div>
                                <p className={EYEBROW}>Movimientos de la apertura</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    <span className="font-semibold text-blue-700 dark:text-blue-400">{movimientosFiltrados.length}</span> de{' '}
                                    {movimientos.length}
                                    {conDiscrepancia > 0 && (
                                        <span className="ml-2 text-rose-600 dark:text-rose-400">
                                            · {conDiscrepancia} venta(s) con monto que no cuadra
                                        </span>
                                    )}
                                </p>
                            </div>
                        </div>
                        {hayFiltros && (
                            <div className="flex gap-2">
                                <a href={urlDescargaFiltrada()} className={BTN_GHOST}>
                                    <Download className="h-3.5 w-3.5" /> PDF de lo filtrado
                                </a>
                                <button type="button" onClick={limpiarFiltros} className={BTN_GHOST}>
                                    <X className="h-3.5 w-3.5" /> Limpiar
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Chips por tipo */}
                    <div className="flex flex-wrap gap-1.5 px-4 pb-3">
                        <button
                            type="button"
                            onClick={() => setTipoSeleccionado('')}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium ring-1 transition ring-inset ${!tipoSeleccionado ? 'bg-blue-600 text-white ring-blue-600 dark:bg-blue-500' : 'bg-white text-slate-600 ring-slate-200 hover:bg-blue-50 dark:bg-transparent dark:text-slate-300 dark:ring-white/[0.08]'}`}
                        >
                            Todos <span className="opacity-70">{movimientos.length}</span>
                        </button>
                        {tipos.map((t) => {
                            const activo = tipoSeleccionado === t.codigo;
                            return (
                                <button
                                    key={t.codigo}
                                    type="button"
                                    onClick={() => setTipoSeleccionado(activo ? '' : t.codigo)}
                                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ring-1 transition ring-inset ${activo ? 'bg-blue-600 text-white ring-blue-600 dark:bg-blue-500' : 'bg-white text-slate-600 ring-slate-200 hover:bg-blue-50 dark:bg-transparent dark:text-slate-300 dark:ring-white/[0.08]'}`}
                                >
                                    <span
                                        className={`h-1.5 w-1.5 rounded-full ${t.total > 0 ? 'bg-emerald-500' : t.total < 0 ? 'bg-rose-500' : 'bg-slate-400'}`}
                                    />
                                    {t.nombre} <span className="opacity-70">{t.cantidad}</span>
                                    <span
                                        className={`${NUM} ${activo ? '' : t.total > 0 ? 'text-emerald-700 dark:text-emerald-400' : t.total < 0 ? 'text-rose-700 dark:text-rose-400' : ''}`}
                                    >
                                        {fmtBs(Math.abs(t.total))}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Filtros */}
                    <div className="grid grid-cols-2 gap-3 border-y border-slate-200 bg-blue-50/40 px-4 py-3 md:grid-cols-5 dark:border-white/[0.07] dark:bg-white/[0.02]">
                        <div className="col-span-2 md:col-span-1">
                            <label className={LABEL}>Buscar</label>
                            <div className="relative">
                                <Search className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Documento o cliente"
                                    value={busqueda}
                                    onChange={(e) => setBusqueda(e.target.value)}
                                    className={`${CAMPO} pl-7`}
                                />
                            </div>
                        </div>
                        <div>
                            <label className={LABEL}>Medio de pago</label>
                            <select
                                value={tipoPagoSeleccionado}
                                onChange={(e) => setTipoPagoSeleccionado(e.target.value === '' ? '' : Number(e.target.value))}
                                className={CAMPO}
                            >
                                <option value="">Todos</option>
                                {tipos_pago.map((t) => (
                                    <option key={t.id} value={t.id}>
                                        {t.nombre}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={LABEL}>Estado de la venta</label>
                            <select value={filtroEstadoVenta} onChange={(e) => setFiltroEstadoVenta(e.target.value)} className={CAMPO}>
                                <option value="">Todas</option>
                                <option value="aprobadas">Aprobadas</option>
                                <option value="anuladas">Anuladas</option>
                            </select>
                        </div>
                        <div>
                            <label className={LABEL}>Monto mín.</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0"
                                value={montoMin}
                                onChange={(e) => setMontoMin(e.target.value)}
                                className={CAMPO}
                            />
                        </div>
                        <div>
                            <label className={LABEL}>Monto máx.</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="Sin límite"
                                value={montoMax}
                                onChange={(e) => setMontoMax(e.target.value)}
                                className={CAMPO}
                            />
                        </div>
                    </div>

                    {/* Totales de lo filtrado */}
                    <div className={`flex flex-wrap gap-x-6 gap-y-1 border-b border-slate-200 px-4 py-2 text-xs dark:border-white/[0.07] ${NUM}`}>
                        <span className="text-slate-500 dark:text-slate-400">{hayFiltros ? 'Filtrado:' : 'Total:'}</span>
                        <span className="text-emerald-700 dark:text-emerald-400">Entradas +{fmtBs(totalIngresos)}</span>
                        <span className="text-rose-700 dark:text-rose-400">Salidas −{fmtBs(Math.abs(totalEgresos))}</span>
                        <span
                            className={`font-semibold ${totalNeto >= 0 ? 'text-slate-900 dark:text-slate-100' : 'text-rose-700 dark:text-rose-400'}`}
                        >
                            Neto {fmtBs(totalNeto)}
                        </span>
                        <span className="text-slate-400">todos los medios, incluye anulaciones</span>
                    </div>

                    {/* Tabla */}
                    <div className="max-h-[70vh] overflow-auto">
                        <table className="w-full text-xs">
                            <thead className="sticky top-0 z-10 bg-blue-50 dark:bg-[#0e1620]">
                                <tr>
                                    <th className={TH}>#</th>
                                    <th className={TH}>Fecha</th>
                                    {variosUsuarios && <th className={TH}>Usuario</th>}
                                    <th className={TH}>Tipo</th>
                                    <th className={TH}>Documento / cliente</th>
                                    <th className={TH}>Pago</th>
                                    <th className={`${TH} text-right`}>Monto</th>
                                    <th className={TH}>Observaciones</th>
                                    <th className={`${TH} text-right`} />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                {movimientosFiltrados.length > 0 ? (
                                    movimientosFiltrados.map((mov) => {
                                        const alerta = tieneDiscrepancia(mov);
                                        const monto = Number(mov.monto);
                                        return (
                                            <tr
                                                key={mov.id}
                                                title={alerta ? 'El monto no coincide con el total de la venta o hay saldo pendiente' : undefined}
                                                className={`transition-colors ${alerta ? 'bg-rose-50/70 shadow-[inset_3px_0_0_#f43f5e] dark:bg-rose-500/[0.06]' : 'hover:bg-blue-50/40 dark:hover:bg-white/[0.03]'}`}
                                            >
                                                <td className={`px-3 py-1.5 text-blue-700 dark:text-blue-400 ${NUM}`}>{mov.id}</td>
                                                <td className={`px-3 py-1.5 whitespace-nowrap text-slate-600 dark:text-slate-300 ${NUM}`}>
                                                    {fmtFecha(mov.fecha, 'dd/MM HH:mm')}
                                                </td>
                                                {variosUsuarios && (
                                                    <td className="px-3 py-1.5 whitespace-nowrap text-slate-600 dark:text-slate-300">
                                                        {mov.usuario.name}
                                                    </td>
                                                )}
                                                <td className="px-3 py-1.5">
                                                    <Pill tono={monto > 0 ? 'green' : monto < 0 ? 'red' : 'slate'}>{mov.tipo_operacion.nombre}</Pill>
                                                </td>
                                                <td className="px-3 py-1.5">
                                                    <span className={`text-slate-800 dark:text-slate-100 ${NUM}`}>{mov.numero_documento}</span>
                                                    {estadoVenta(mov.venta) === 'anulada' && (
                                                        <span className="ml-1.5">
                                                            <EstadoVentaPill venta={mov.venta} />
                                                        </span>
                                                    )}
                                                    {mov.pago_estado === 'ANULADO' && (
                                                        <span className="ml-1.5">
                                                            <Pill tono="red">Anulado</Pill>
                                                        </span>
                                                    )}
                                                    {mov.venta?.cliente && (
                                                        <span
                                                            className="block max-w-[14rem] truncate text-[11px] text-slate-500 dark:text-slate-400"
                                                            title={mov.venta.cliente.nombre}
                                                        >
                                                            {mov.venta.cliente.nombre}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-1.5">
                                                    {mov.tipo_pago ? (
                                                        <Pill tono={tonoPago(mov.tipo_pago.nombre)}>{mov.tipo_pago.nombre}</Pill>
                                                    ) : (
                                                        <span className="text-slate-400">—</span>
                                                    )}
                                                </td>
                                                <td
                                                    className={`px-3 py-1.5 text-right font-semibold whitespace-nowrap ${NUM} ${monto > 0 ? 'text-emerald-600 dark:text-emerald-400' : monto < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'}`}
                                                >
                                                    {monto > 0 ? '+' : monto < 0 ? '−' : ''}
                                                    {fmtBs(Math.abs(monto))}
                                                </td>
                                                <td
                                                    className="max-w-[16rem] truncate px-3 py-1.5 text-slate-500 dark:text-slate-400"
                                                    title={mov.observaciones ?? undefined}
                                                >
                                                    {mov.observaciones || '—'}
                                                </td>
                                                <td className="px-3 py-1.5">
                                                    <div className="flex justify-end gap-0.5">
                                                        {mov.venta && (
                                                            <button
                                                                type="button"
                                                                title="Ver venta"
                                                                className={BTN_ICONO}
                                                                onClick={() => setVentaSeleccionada(mov.venta ?? null)}
                                                            >
                                                                <Eye className="h-4 w-4" />
                                                            </button>
                                                        )}
                                                        {!SIN_IMPRESION.has(mov.tipo_operacion.codigo) && (
                                                            <button
                                                                type="button"
                                                                title="Imprimir movimiento"
                                                                className={BTN_ICONO}
                                                                onClick={() => setMovimientoSeleccionado(mov)}
                                                            >
                                                                <Printer className="h-4 w-4" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={9} className="px-4 py-12 text-center">
                                            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                                No hay movimientos con estos filtros
                                            </p>
                                            {hayFiltros && (
                                                <button
                                                    type="button"
                                                    onClick={limpiarFiltros}
                                                    className="mt-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                                                >
                                                    Limpiar filtros
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            {/* Impresión del cierre */}
            <OutputSelectionModal
                isOpen={isImpresionCierreAbierto}
                onClose={() => setIsImpresionCierreAbierto(false)}
                documentoId={cierre.apertura_caja_id}
                tipoDocumento="caja"
                printType="cierre"
                documentoInfo={{ numero: `Cierre #${cierre.id}`, fecha: fmtFecha(cierre.fecha_cierre) }}
            />

            {/* Impresión de un movimiento */}
            {movimientoSeleccionado && (
                <OutputSelectionModal
                    isOpen
                    onClose={() => setMovimientoSeleccionado(null)}
                    documentoId={movimientoSeleccionado.id}
                    tipoDocumento={TIPO_DOCUMENTO[movimientoSeleccionado.tipo_operacion.codigo.toUpperCase()] ?? 'movimiento'}
                    documentoInfo={{
                        numero: movimientoSeleccionado.numero_documento,
                        fecha: fmtFecha(movimientoSeleccionado.fecha),
                        monto: movimientoSeleccionado.monto,
                    }}
                />
            )}

            {/* Detalle de venta */}
            <Dialog open={!!ventaSeleccionada} onOpenChange={(abierto) => !abierto && setVentaSeleccionada(null)}>
                <DialogContent className="max-w-lg dark:border-white/[0.07] dark:bg-[#10151c]">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-base dark:text-slate-100">
                            Venta <span className={`text-blue-700 dark:text-blue-400 ${NUM}`}>{ventaSeleccionada?.numero_documento}</span>
                            <EstadoVentaPill venta={ventaSeleccionada} />
                        </DialogTitle>
                    </DialogHeader>
                    {ventaSeleccionada && (
                        <div className="space-y-4 text-xs">
                            {ventaSeleccionada.cliente && (
                                <p className="text-slate-600 dark:text-slate-300">
                                    <span className={`${LABEL} !mb-0.5`}>Cliente</span>
                                    {ventaSeleccionada.cliente.nombre}
                                </p>
                            )}
                            <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 dark:border-white/[0.07] dark:bg-white/[0.07]">
                                {[
                                    {
                                        label: 'Total',
                                        valor: ventaSeleccionada.total,
                                        clase: 'border-t-violet-500 text-violet-700 dark:text-violet-300',
                                    },
                                    {
                                        label: 'Pagado',
                                        valor: ventaSeleccionada.monto_pagado,
                                        clase: 'border-t-emerald-500 text-emerald-700 dark:text-emerald-300',
                                    },
                                    {
                                        label: 'Pendiente',
                                        valor: ventaSeleccionada.monto_pendiente,
                                        clase:
                                            Number(ventaSeleccionada.monto_pendiente ?? 0) > 0
                                                ? 'border-t-amber-500 text-amber-700 dark:text-amber-300'
                                                : 'border-t-slate-300 text-slate-500 dark:text-slate-400',
                                    },
                                ].map((x) => (
                                    <div key={x.label} className={`border-t-2 bg-white px-3 py-2 dark:bg-[#10151c] ${x.clase}`}>
                                        <dt className={EYEBROW}>{x.label}</dt>
                                        <dd className={`mt-0.5 text-base font-semibold ${NUM}`}>{fmtBs(Number(x.valor ?? 0))}</dd>
                                    </div>
                                ))}
                            </dl>
                            {ventaSeleccionada.detallesPagoVenta && ventaSeleccionada.detallesPagoVenta.length > 0 && (
                                <div>
                                    <p className={EYEBROW}>Cómo se pagó</p>
                                    <ul className="mt-1.5 divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-white/[0.05] dark:border-white/[0.07]">
                                        {ventaSeleccionada.detallesPagoVenta.map((d) => (
                                            <li key={d.id} className="flex items-center justify-between px-3 py-1.5">
                                                <Pill tono={tonoPago(d.tipoPago?.nombre)}>{d.tipoPago?.nombre || 'Sin tipo'}</Pill>
                                                <span className={`font-semibold text-slate-800 dark:text-slate-100 ${NUM}`}>{fmtBs(d.monto)}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}
