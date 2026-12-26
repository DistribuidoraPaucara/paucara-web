import type { PrestamoCliente } from '@/domain/entities/prestamos';
import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import ToastContainer from '@/presentation/components/ui/toast-container';
import { useToast } from '@/presentation/hooks/useToast';
import { Head, Link, usePage } from '@inertiajs/react';
import { AlertCircle, ArrowLeft, CheckCircle2, ChevronRight, Link2, Loader2, Lock, RotateCcw, Undo2, Warehouse } from 'lucide-react';
import React, { useMemo, useState } from 'react';

export type TipoDevolucion = 'cliente' | 'evento' | 'proveedor';
export type TipoDocumentoImpresion = 'devoluciones-cliente' | 'devoluciones-evento' | 'devoluciones-proveedor';

interface RegistrarDevolucionGenericoProps {
    prestamo: PrestamoCliente | null;
    tipoDevolucion: TipoDevolucion;
    prestamoId: number;
    rutaRetorno?: string;
    titulo?: string;
    registrarDevolucionFn: (prestamoId: number, payload: any) => Promise<any>;
}

/** Reparto de una línea por almacén. cantidad_devuelta = unidades en buen estado (las dañadas van aparte). */
interface DevolucionAlmacen {
    almacenes_prestables_id: number;
    cantidad_devuelta: number;
    cantidad_dañada_total: number;
}

/** Lo que el usuario ingresa por línea: total que vuelve y cuántas de esas llegan dañadas. */
interface Linea {
    total: number;
    danadas: number;
}

interface FilaReparto {
    almacenes_prestables_id: number;
    nombre: string;
    prestado: number;
    bueno: number;
    danadas: number;
}

/* ─── Estilos ─── */
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const LABEL = 'mb-1 block text-[13px] font-medium text-slate-600 dark:text-slate-300';
const INPUT =
    'h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm! text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:[color-scheme:dark] dark:disabled:bg-slate-900';
const NUM_INPUT = `${INPUT.replace('w-full ', '')} w-24 px-2 text-right tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`;
const BTN_SEC =
    'inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/40 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const BTN_PRI =
    'inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-blue-500 dark:hover:bg-blue-400';
const BTN_MINI =
    'inline-flex h-7 items-center gap-1 rounded-md border whitespace-nowrap border-slate-200 px-2 text-[12px] font-medium text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:border-blue-500/40 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const TH = 'px-3 py-2 text-left text-[11px] font-medium tracking-wider whitespace-nowrap text-slate-500 uppercase dark:text-slate-400';
const THEAD = 'border-b border-slate-200 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]';
const TD = 'px-3 py-2.5 align-top';

const PILL = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20',
    amber: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20',
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/20',
    slate: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-400/20',
};
const Pill = ({ tone, children }: { tone: keyof typeof PILL; children: React.ReactNode }) => (
    <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${PILL[tone]}`}>
        {children}
    </span>
);

const n = (v: number) => Number(v || 0).toLocaleString('es-BO');
const bs = (v: number) => `Bs ${Number(v || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const redondear = (v: number) => Math.round(v * 100) / 100;
const entero = (v: string) => {
    const x = parseInt(v, 10);
    return Number.isFinite(x) && x > 0 ? x : 0;
};
const hoyLocal = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function getDetalleIdKey(tipo: TipoDevolucion): string {
    if (tipo === 'evento') return 'prestamo_evento_detalle_id';
    if (tipo === 'proveedor') return 'prestamo_proveedor_detalle_id';
    return 'prestamo_cliente_detalle_id';
}

function getContratanteInfo(prestamo: any, tipo: TipoDevolucion): { nombre: string; label: string } {
    if (tipo === 'evento') return { nombre: prestamo.nombre_evento || '—', label: 'Evento' };
    if (tipo === 'proveedor') return { nombre: prestamo.proveedor?.nombre || prestamo.proveedor?.razon_social || '—', label: 'Proveedor' };
    return { nombre: prestamo.cliente?.nombre || prestamo.cliente?.razon_social || '—', label: 'Cliente' };
}

const ETIQUETA_LISTA: Record<TipoDevolucion, string> = {
    cliente: 'Préstamos de clientes',
    evento: 'Préstamos de eventos',
    proveedor: 'Préstamos de proveedores',
};

const esAnulada = (estado: unknown) => String(estado || '').toUpperCase() === 'ANULADA';

/** Fecha YYYY-MM-DD de un valor del servidor (solo la parte de fecha). */
const soloFecha = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined);

/**
 * Unidades ya devueltas por detalle (buen estado + dañadas), sin contar devoluciones anuladas.
 * Prefiere prestamo.devoluciones[].detalles[]; si no viene, usa detalle.devolucion_detalles.
 */
function calcularYaDevuelto(prestamo: any, detalleIdKey: string): Map<number, number> {
    const mapa = new Map<number, number>();
    const sumar = (id: number, det: any) =>
        mapa.set(id, (mapa.get(id) || 0) + Number(det?.cantidad_devuelta || 0) + Number(det?.cantidad_dañada_total || 0));

    const devs = prestamo?.devoluciones;
    if (Array.isArray(devs) && devs.length > 0 && devs.every((d: any) => Array.isArray(d?.detalles))) {
        for (const dev of devs) {
            if (esAnulada(dev?.estado)) continue;
            for (const det of dev.detalles) {
                const id = Number(det?.[detalleIdKey] ?? 0);
                if (id) sumar(id, det);
            }
        }
        return mapa;
    }

    for (const detalle of prestamo?.detalles || []) {
        const lista = detalle.devolucion_detalles ?? detalle.devolucionDetalles ?? [];
        for (const dd of lista) {
            const padre = dd.devolucion ?? dd.devolucion_cliente ?? dd.devolucion_evento ?? dd.devolucion_proveedor;
            if (esAnulada(padre?.estado) || esAnulada(dd.estado)) continue;
            sumar(detalle.id, dd);
        }
    }
    return mapa;
}

function obtenerMontoDanioTotal(detalle: any): number {
    const precios = Array.isArray(detalle?.prestable?.precios) ? detalle.prestable.precios : [];
    const precioDanio = precios.find((p: any) => {
        const t = String(p?.tipo_precio || '')
            .toUpperCase()
            .replace(/\s+/g, '_');
        return t === 'DAÑO_TOTAL' || (t.includes('DAÑO') && t.includes('TOTAL'));
    });
    if (precioDanio?.valor != null) return Number(precioDanio.valor) || 0;

    const condiciones = detalle?.prestable?.condiciones;
    if (!condiciones) return 0;
    if (Array.isArray(condiciones)) {
        const activa = condiciones.find((c: any) => Boolean(c?.activo)) || condiciones[0];
        return Number(activa?.monto_daño_total || 0);
    }
    return Number(condiciones?.monto_daño_total || 0);
}

/**
 * Unidades ya devueltas por detalle y almacén (clave `detalle:almacén`), sin devoluciones anuladas.
 * El servidor valida la devolución contra lo pendiente de cada almacén.
 */
type FilaAlmacenDevuelta = {
    almacenes_prestables_id?: number | string;
    cantidad_devuelta?: number | string;
    cantidad_dañada_total?: number | string;
};
type DetalleDevuelto = Record<string, unknown> & { devoluciones_almacenes?: FilaAlmacenDevuelta[]; estado?: string };
type PrestamoDevoluciones = {
    devoluciones?: { estado?: string; detalles?: DetalleDevuelto[] }[];
    detalles?: {
        id: number;
        devolucion_detalles?: (DetalleDevuelto & Record<string, { estado?: string } | undefined>)[];
        devolucionDetalles?: (DetalleDevuelto & Record<string, { estado?: string } | undefined>)[];
    }[];
};

function calcularDevueltoPorAlmacen(prestamo: PrestamoDevoluciones | null | undefined, detalleIdKey: string): Map<string, number> {
    const mapa = new Map<string, number>();
    const sumar = (detId: number, filas: FilaAlmacenDevuelta[] | undefined) => {
        for (const f of filas || []) {
            const k = `${detId}:${Number(f?.almacenes_prestables_id)}`;
            mapa.set(k, (mapa.get(k) || 0) + Number(f?.cantidad_devuelta || 0) + Number(f?.cantidad_dañada_total || 0));
        }
    };
    const devs = prestamo?.devoluciones;
    if (Array.isArray(devs) && devs.length > 0 && devs.every((d) => Array.isArray(d?.detalles))) {
        for (const dev of devs) {
            if (esAnulada(dev?.estado)) continue;
            for (const det of dev.detalles || []) sumar(Number(det?.[detalleIdKey] ?? 0), det?.devoluciones_almacenes);
        }
        return mapa;
    }
    for (const detalle of prestamo?.detalles || []) {
        for (const dd of detalle.devolucion_detalles ?? detalle.devolucionDetalles ?? []) {
            const padre = dd.devolucion ?? dd.devolucion_cliente ?? dd.devolucion_evento ?? dd.devolucion_proveedor;
            if (esAnulada(padre?.estado) || esAnulada(dd.estado)) continue;
            sumar(detalle.id, dd.devoluciones_almacenes);
        }
    }
    return mapa;
}

/**
 * Reparte FIFO entre los almacenes del detalle (en el orden del préstamo) sin pasar lo pendiente
 * de cada uno: primero las de buen estado y luego las dañadas. Igual que el servidor.
 */
function distribuirFifo(almacenes: any[], bueno: number, danadas: number): DevolucionAlmacen[] {
    if (!almacenes?.length || bueno + danadas <= 0) return [];
    const out: DevolucionAlmacen[] = [];
    let rb = bueno;
    let rd = danadas;
    for (const a of almacenes) {
        let libre = Math.max(0, Number(a.cantidad || 0));
        const b = Math.min(rb, libre);
        libre -= b;
        const d = Math.min(rd, libre);
        if (b + d > 0) out.push({ almacenes_prestables_id: a.almacenes_prestables_id, cantidad_devuelta: b, cantidad_dañada_total: d });
        rb -= b;
        rd -= d;
        if (rb + rd === 0) break;
    }
    // Lo que no cabe (no debería pasar: la línea está acotada al pendiente) lo resuelve el servidor
    return rb + rd > 0 ? [] : out;
}

export function RegistrarDevolucionGenerico({
    prestamo,
    tipoDevolucion,
    prestamoId,
    rutaRetorno = '/prestamos/clientes',
    titulo = 'Registrar devolución',
    registrarDevolucionFn,
}: RegistrarDevolucionGenericoProps) {
    const { toasts, removeToast, error: toastError, success: toastSuccess } = useToast();
    const { auth } = usePage<{ auth?: { user?: { id?: number }; roles?: string[] } }>().props;
    const detalleIdKey = getDetalleIdKey(tipoDevolucion);
    // Proveedor: lo que se devuelve sale de los almacenes donde se recibió (textos «Recibido» / «Cargo»)
    const esProveedor = tipoDevolucion === 'proveedor';
    const p = prestamo as any;

    const [fecha, setFecha] = useState(hoyLocal());
    const [observaciones, setObservaciones] = useState('');
    const [lineas, setLineas] = useState<Record<number, Linea>>({});
    const [reparto, setReparto] = useState<Record<number, DevolucionAlmacen[]>>({});
    const [montoManual, setMontoManual] = useState<number | null>(null);
    const [garantiaManual, setGarantiaManual] = useState<number | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [devolucionCreada, setDevolucionCreada] = useState<any>(null);
    const [modalImpresionOpen, setModalImpresionOpen] = useState(false);

    // Diálogo de reparto por almacén
    const [repartoDetalle, setRepartoDetalle] = useState<any>(null);
    const [filasReparto, setFilasReparto] = useState<FilaReparto[]>([]);

    const detalles: any[] = useMemo(() => p?.detalles || [], [p]);
    const yaDevuelto = useMemo(() => calcularYaDevuelto(p, detalleIdKey), [p, detalleIdKey]);
    const devueltoAlmacen = useMemo(() => calcularDevueltoPorAlmacen(p, detalleIdKey), [p, detalleIdKey]);
    /** Almacenes del detalle con `cantidad` = lo que aún falta devolver a cada uno. */
    const almacenesPendientes = (det: { id: number; almacenes?: { almacenes_prestables_id: number; cantidad?: number | string }[] }) =>
        (det.almacenes || []).map((a) => ({
            ...a,
            prestado: Number(a.cantidad || 0),
            cantidad: Math.max(0, Number(a.cantidad || 0) - (devueltoAlmacen.get(`${det.id}:${Number(a.almacenes_prestables_id)}`) || 0)),
        }));

    const pendienteDe = (det: any) => Math.max(0, Number(det.cantidad_prestada || 0) - (yaDevuelto.get(det.id) || 0));
    const embaseDe = (det: any) =>
        det?.prestable?.tipo === 'CANASTILLA' ? detalles.find((d) => d.prestable?.prestable_relacionado_id === det.prestable_id) : undefined;
    const canastillaDe = (det: any) => detalles.find((c) => embaseDe(c)?.id === det.id);
    const lineaDe = (id: number): Linea => lineas[id] ?? { total: 0, danadas: 0 };

    /** Aplica total/dañadas a una línea (acotado al pendiente) y sincroniza el embase si es canastilla. */
    const aplicar = (prev: Record<number, Linea>, det: any, total: number, danadas: number) => {
        const next = { ...prev };
        const t = Math.min(Math.max(0, total), pendienteDe(det));
        const d = Math.min(Math.max(0, danadas), t);
        next[det.id] = { total: t, danadas: d };
        const emb = embaseDe(det);
        const cap = Number(det.prestable?.capacidad || 0);
        let embaseExacto = false;
        if (emb && cap > 0) {
            const et = Math.min(t * cap, pendienteDe(emb));
            next[emb.id] = { total: et, danadas: Math.min(d * cap, et) };
            embaseExacto = et === t * cap;
        }
        return { next, emb, cap, embaseExacto };
    };

    const setLinea = (det: any, total: number, danadas: number) => {
        const { next, emb } = aplicar(lineas, det, total, danadas);
        setLineas(next);
        // Un reparto manual deja de cuadrar si cambian las cantidades: vuelve al reparto automático
        if (reparto[det.id] || (emb && reparto[emb.id])) {
            setReparto((r) => {
                const c = { ...r };
                delete c[det.id];
                if (emb) delete c[emb.id];
                return c;
            });
        }
    };

    const devolverTodo = () => {
        let next = { ...lineas };
        for (const det of detalles) {
            if (canastillaDe(det)) continue; // lo sincroniza su canastilla
            next = aplicar(next, det, pendienteDe(det), lineaDe(det.id).danadas).next;
        }
        setLineas(next);
        setReparto({});
    };

    const limpiar = () => {
        setLineas({});
        setReparto({});
        setMontoManual(null);
        setGarantiaManual(null);
    };

    /* ─── Reparto por almacén ─── */
    const abrirReparto = (det: any) => {
        const actual = reparto[det.id];
        const l = lineaDe(det.id);
        const pend = almacenesPendientes(det);
        const auto = actual ?? (l.total > 0 ? distribuirFifo(pend, l.total - l.danadas, l.danadas) : []);
        setFilasReparto(
            pend.map((a: any) => {
                const x = auto.find((r) => Number(r.almacenes_prestables_id) === Number(a.almacenes_prestables_id));
                return {
                    almacenes_prestables_id: a.almacenes_prestables_id,
                    nombre: a.almacen?.nombre || `Almacén #${a.almacenes_prestables_id}`,
                    prestado: a.cantidad,
                    bueno: x?.cantidad_devuelta || 0,
                    danadas: x?.cantidad_dañada_total || 0,
                };
            }),
        );
        setRepartoDetalle(det);
    };

    const repartoTotal = filasReparto.reduce((s, f) => s + f.bueno + f.danadas, 0);
    const repartoDanadas = filasReparto.reduce((s, f) => s + f.danadas, 0);
    const repartoPendiente = repartoDetalle ? pendienteDe(repartoDetalle) : 0;
    const repartoExcedeAlmacen = filasReparto.some((f) => f.bueno + f.danadas > f.prestado);
    const repartoValido = repartoTotal > 0 && repartoTotal <= repartoPendiente && !repartoExcedeAlmacen;

    const guardarReparto = () => {
        const det = repartoDetalle;
        if (!det || !repartoValido) return;
        const filas = filasReparto
            .filter((f) => f.bueno + f.danadas > 0)
            .map((f) => ({ almacenes_prestables_id: f.almacenes_prestables_id, cantidad_devuelta: f.bueno, cantidad_dañada_total: f.danadas }));
        const { next, emb, cap, embaseExacto } = aplicar(lineas, det, repartoTotal, repartoDanadas);
        setLineas(next);
        setReparto((r) => {
            const c = { ...r, [det.id]: filas };
            if (emb) {
                if (embaseExacto)
                    c[emb.id] = filas.map((f) => ({
                        almacenes_prestables_id: f.almacenes_prestables_id,
                        cantidad_devuelta: f.cantidad_devuelta * cap,
                        cantidad_dañada_total: f.cantidad_dañada_total * cap,
                    }));
                else delete c[emb.id];
            }
            return c;
        });
        setRepartoDetalle(null);
    };

    /* ─── Totales ─── */
    const montoAuto = useMemo(
        () => Number(detalles.reduce((s, det) => s + lineaDe(det.id).danadas * obtenerMontoDanioTotal(det), 0).toFixed(2)),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [lineas, detalles],
    );
    const garantia = Number(p?.monto_garantia || 0);
    const totales = useMemo(() => {
        let unidades = 0;
        let danadas = 0;
        let prestado = 0;
        let pendienteAntes = 0;
        for (const det of detalles) {
            const l = lineaDe(det.id);
            unidades += l.total;
            danadas += l.danadas;
            prestado += Number(det.cantidad_prestada || 0);
            pendienteAntes += pendienteDe(det);
        }
        return { unidades, danadas, bueno: unidades - danadas, prestado, pendienteAntes, pendienteDespues: pendienteAntes - unidades };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lineas, detalles, yaDevuelto]);

    /* ─── Garantía en efectivo ─── */
    // Cliente/evento: se la devolvemos nosotros. Proveedor: nos la devuelve él.
    const manejaGarantia = garantia > 0;
    // Lo que falta devolver: garantía menos lo ya devuelto y lo ya descontado por daños
    const garantiaUsada: number = manejaGarantia
        ? (p?.devoluciones || [])
              .filter((d: any) => !esAnulada(d?.estado))
              .reduce((s: number, d: any) => s + Number(d.monto_garantia_devuelta_total || 0) + Number(d.monto_cobrado_daño_total || 0), 0)
        : 0;
    const garantiaDisponible = Math.max(0, redondear(garantia - garantiaUsada));
    const completaPrestamo = totales.unidades > 0 && totales.pendienteDespues === 0;
    // Mientras queden artículos pendientes la garantía se conserva; al completar se devuelve menos los daños
    const garantiaSugerida = completaPrestamo ? Math.max(0, redondear(garantiaDisponible - montoAuto)) : 0;
    const garantiaDevuelta = garantiaManual ?? garantiaSugerida;
    // Con garantía el usuario solo escribe lo que se devuelve. Al cerrar el préstamo, el resto se cobra por daños
    // (si no se devuelve nada y los daños superan la garantía, se mantiene el cobro completo)
    const retenido = Math.max(0, redondear(garantiaDisponible - garantiaDevuelta));
    const cobroConGarantia = !completaPrestamo ? montoAuto : garantiaDevuelta > 0 ? retenido : Math.max(montoAuto, retenido);
    const monto = manejaGarantia ? cobroConGarantia : (montoManual ?? montoAuto);
    const garantiaInvalida = manejaGarantia && garantiaDevuelta > garantiaDisponible;

    /* ─── Envío ─── */
    const handleRegistrarDevolucion = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!prestamo || totales.unidades === 0 || submitting) return;
        if (!puedeRegistrar) return toastError('No tienes permiso para registrar devoluciones de este préstamo.');
        if (fechaInvalida) return toastError('La fecha de devolución debe estar entre la fecha del préstamo y hoy.');
        if (garantiaInvalida) return toastError(`La garantía a devolver no puede superar ${bs(garantiaDisponible)}.`);

        setSubmitting(true);
        try {
            const payload = {
                fecha_devolucion: fecha,
                monto_cobrado_daño_total: monto,
                ...(manejaGarantia ? { monto_garantia_devuelta_total: garantiaDevuelta } : {}),
                observaciones,
                almacenes_prestables_id: p.almacenes_prestables_id,
                detalles: detalles.map((det) => {
                    const l = lineaDe(det.id);
                    const bueno = l.total - l.danadas;
                    let almacenesDev = reparto[det.id];
                    if (!almacenesDev && l.total > 0 && det.almacenes?.length)
                        almacenesDev = distribuirFifo(almacenesPendientes(det), bueno, l.danadas);
                    return {
                        [detalleIdKey]: det.id,
                        cantidad_devuelta: bueno,
                        cantidad_dañada_parcial: 0,
                        cantidad_dañada_total: l.danadas,
                        monto_cobrado_daño: l.danadas * obtenerMontoDanioTotal(det),
                        devolucion_almacenes: almacenesDev || [],
                    };
                }),
            };

            const respuesta = await registrarDevolucionFn(p.id, payload);
            toastSuccess('Devolución registrada');
            setDevolucionCreada(respuesta);
            setModalImpresionOpen(true);
        } catch (error: any) {
            const errores = error?.response?.data?.errores;
            if (Array.isArray(errores) && errores.length > 0) {
                toastError(`Validación fallida:\n${errores.map((m: string, i: number) => `${i + 1}. ${m}`).join('\n')}`);
            } else {
                toastError(error?.response?.data?.message || error?.response?.data?.error || error?.message || 'Error al registrar la devolución');
            }
        } finally {
            setSubmitting(false);
        }
    };

    if (!prestamo) {
        return (
            <AppLayout>
                <Head title={titulo} />
                <div className="flex flex-1 flex-col gap-4 bg-slate-50/60 p-4 md:p-6 dark:bg-slate-950">
                    <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        No se pudo cargar el préstamo.
                    </div>
                </div>
            </AppLayout>
        );
    }

    const contratante = getContratanteInfo(p, tipoDevolucion);
    const rutaPrestamo = `${rutaRetorno}/${p.id ?? prestamoId}`;
    const tipoDocumentoImpresion: TipoDocumentoImpresion =
        tipoDevolucion === 'cliente' ? 'devoluciones-cliente' : tipoDevolucion === 'evento' ? 'devoluciones-evento' : 'devoluciones-proveedor';
    const hayPendiente = totales.pendienteAntes > 0;
    // Datos propios de cada tipo de préstamo para confirmar que es el correcto
    const datosExtra = (
        tipoDevolucion === 'evento'
            ? [
                  ['Encargado', p.encargado_evento],
                  ['Chofer', p.chofer?.name ?? p.chofer?.nombre],
                  ['Vehículo', p.vehiculo_asignado],
              ]
            : tipoDevolucion === 'proveedor'
              ? [['NIT', p.proveedor?.nit]]
              : [['Venta', p.venta_id ? `#${p.venta_id}` : null]]
    ).filter((x): x is [string, string] => Boolean(x[1]));
    // Lo que no cubre la garantía retenida se paga aparte
    const exceso = Math.max(0, redondear(monto - (manejaGarantia ? retenido : 0)));
    const garantiaEnCustodia = Math.max(0, redondear(retenido - monto));
    // Misma regla que el servidor: admin/manager, o el chofer asignado a este préstamo
    const roles = (auth?.roles ?? []).map((r) => String(r).toLowerCase());
    const puedeRegistrar =
        roles.includes('admin') || roles.includes('manager') || (roles.includes('chofer') && Number(p.chofer_id) === Number(auth?.user?.id));
    const fechaMin = soloFecha(p.fecha_prestamo);
    const fechaMax = hoyLocal();
    const fechaInvalida = Boolean(fecha) && ((fechaMin && fecha < fechaMin) || fecha > fechaMax);

    return (
        <AppLayout>
            <Head title={titulo} />

            <form onSubmit={handleRegistrarDevolucion} className="flex flex-1 flex-col gap-4 bg-slate-50/60 p-4 md:p-6 dark:bg-slate-950">
                {/* Encabezado */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-0">
                        <nav className="mb-1 flex items-center gap-1 text-[13px] text-slate-500 dark:text-slate-400">
                            <Link href={rutaRetorno} className="hover:text-slate-900 dark:hover:text-slate-100">
                                {ETIQUETA_LISTA[tipoDevolucion]}
                            </Link>
                            <ChevronRight className="h-3.5 w-3.5" />
                            <Link href={rutaPrestamo} className="hover:text-slate-900 dark:hover:text-slate-100">
                                Préstamo #{p.id}
                            </Link>
                        </nav>
                        <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm dark:bg-blue-500">
                                <Undo2 className="h-5 w-5" />
                            </span>
                            <div className="min-w-0">
                                <h1 className="text-xl leading-tight font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                    Registrar devolución
                                </h1>
                                <p className="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400">
                                    {contratante.label}: <span className="font-medium text-slate-700 dark:text-slate-200">{contratante.nombre}</span>
                                </p>
                            </div>
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <Link href={rutaPrestamo} className={BTN_SEC}>
                            <ArrowLeft className="h-4 w-4" />
                            Volver
                        </Link>
                        <button
                            type="button"
                            onClick={limpiar}
                            className={BTN_SEC}
                            disabled={totales.unidades === 0 && montoManual === null && garantiaManual === null}
                        >
                            <RotateCcw className="h-4 w-4" />
                            Limpiar
                        </button>
                        <button type="button" onClick={devolverTodo} className={BTN_SEC} disabled={!hayPendiente}>
                            <CheckCircle2 className="h-4 w-4" />
                            Devolver todo
                        </button>
                    </div>
                </div>

                {!puedeRegistrar && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                        <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                        <p>
                            <span className="font-semibold">No puedes registrar esta devolución.</span> Solo un administrador, un manager o el chofer
                            asignado a este préstamo pueden hacerlo.
                        </p>
                    </div>
                )}

                {/* Indicadores */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 md:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
                    {[
                        {
                            label: esProveedor ? 'Recibido' : 'Prestado',
                            valor: totales.prestado,
                            cls: 'text-blue-700 dark:text-blue-300',
                            borde: 'border-t-blue-500',
                        },
                        {
                            label: 'Pendiente',
                            valor: totales.pendienteAntes,
                            cls: totales.pendienteAntes > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-400',
                            borde: totales.pendienteAntes > 0 ? 'border-t-amber-500' : 'border-t-transparent',
                        },
                        {
                            label: 'Vuelven ahora',
                            valor: totales.unidades,
                            cls: totales.unidades > 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-400',
                            borde: totales.unidades > 0 ? 'border-t-emerald-500' : 'border-t-transparent',
                        },
                        {
                            label: 'Dañadas',
                            valor: totales.danadas,
                            cls: totales.danadas > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-400',
                            borde: totales.danadas > 0 ? 'border-t-rose-500' : 'border-t-transparent',
                        },
                    ].map((k) => (
                        <div key={k.label} className={`border-t-2 bg-white px-4 py-3 dark:bg-slate-900 ${k.borde}`}>
                            <p className={EYEBROW}>{k.label}</p>
                            <p className={`mt-0.5 font-mono text-xl font-semibold tracking-tight tabular-nums ${k.cls}`}>{n(k.valor)}</p>
                        </div>
                    ))}
                </div>

                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                    {/* Artículos */}
                    <section className={`${CARD} overflow-hidden`}>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                            <div>
                                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Artículos a devolver</h2>
                                <p className="text-[13px] text-slate-500 dark:text-slate-400">
                                    Ingresa cuántas unidades vuelven y, de ellas, cuántas llegan dañadas.
                                </p>
                            </div>
                            {!hayPendiente && <Pill tone="emerald">Todo devuelto</Pill>}
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className={THEAD}>
                                    <tr>
                                        <th className={TH}>Artículo</th>
                                        <th className={`${TH} text-right`}>{esProveedor ? 'Recibido' : 'Prestado'}</th>
                                        <th className={`${TH} text-right`}>Devuelto</th>
                                        <th className={`${TH} text-right`}>Pendiente</th>
                                        <th className={`${TH} text-right`}>Vuelven</th>
                                        <th className={`${TH} text-right`}>Dañadas</th>
                                        <th className={`${TH} text-right`}>Buen estado</th>
                                        <th className={`${TH} text-right`}>{esProveedor ? 'Cargo daño' : 'Cobro daño'}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {detalles.map((det) => {
                                        const pend = pendienteDe(det);
                                        const ya = yaDevuelto.get(det.id) || 0;
                                        const l = lineaDe(det.id);
                                        const unit = obtenerMontoDanioTotal(det);
                                        const canastilla = canastillaDe(det);
                                        const multiAlmacen = (det.almacenes?.length || 0) > 1;
                                        const manual = Boolean(reparto[det.id]);
                                        return (
                                            <tr key={det.id} className={pend === 0 ? 'bg-slate-50/60 dark:bg-slate-900/40' : undefined}>
                                                <td className={TD}>
                                                    <div className="font-medium text-slate-900 dark:text-slate-100">
                                                        {det.prestable?.nombre || '—'}
                                                    </div>
                                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400">
                                                        <span>{det.prestable?.tipo || '—'}</span>
                                                        {Number(det.prestable?.capacidad || 0) > 1 && (
                                                            <span>· {n(det.prestable.capacidad)} u/canastilla</span>
                                                        )}
                                                        {(det.almacenes || []).map((a: any) => (
                                                            <span
                                                                key={a.almacenes_prestables_id}
                                                                className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                                            >
                                                                <Warehouse className="h-3 w-3" />
                                                                {a.almacen?.nombre || `#${a.almacenes_prestables_id}`} · {n(a.cantidad)}
                                                            </span>
                                                        ))}
                                                    </div>
                                                    {canastilla && (
                                                        <div className="mt-1 inline-flex items-center gap-1 text-[12px] text-violet-700 dark:text-violet-300">
                                                            <Link2 className="h-3 w-3" />
                                                            Se calcula desde {canastilla.prestable?.nombre}
                                                        </div>
                                                    )}
                                                    {pend > 0 && (
                                                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                                                            <button
                                                                type="button"
                                                                className={BTN_MINI}
                                                                onClick={() => setLinea(det, pend, l.danadas)}
                                                                disabled={l.total === pend}
                                                            >
                                                                Todo ({n(pend)})
                                                            </button>
                                                            {multiAlmacen && (
                                                                <button type="button" className={BTN_MINI} onClick={() => abrirReparto(det)}>
                                                                    <Warehouse className="h-3 w-3" />
                                                                    {manual ? 'Reparto manual' : 'Por almacén'}
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className={`${TD} text-right text-slate-700 tabular-nums dark:text-slate-300`}>
                                                    {n(det.cantidad_prestada)}
                                                </td>
                                                <td className={`${TD} text-right text-slate-500 tabular-nums dark:text-slate-400`}>{n(ya)}</td>
                                                <td className={`${TD} text-right tabular-nums`}>
                                                    {pend === 0 ? (
                                                        <Pill tone="emerald">Completo</Pill>
                                                    ) : (
                                                        <span className="font-semibold text-amber-700 dark:text-amber-300">{n(pend)}</span>
                                                    )}
                                                </td>
                                                <td className={`${TD} text-right`}>
                                                    <input
                                                        type="number"
                                                        inputMode="numeric"
                                                        min={0}
                                                        max={pend}
                                                        placeholder="0"
                                                        disabled={pend === 0}
                                                        value={l.total || ''}
                                                        onChange={(e) => setLinea(det, entero(e.target.value), l.danadas)}
                                                        className={`${NUM_INPUT} ml-auto ${l.total > 0 ? 'border-emerald-300 text-emerald-700 dark:border-emerald-700 dark:text-emerald-300' : ''}`}
                                                        aria-label={`Unidades que vuelven de ${det.prestable?.nombre}`}
                                                    />
                                                </td>
                                                <td className={`${TD} text-right`}>
                                                    <input
                                                        type="number"
                                                        inputMode="numeric"
                                                        min={0}
                                                        max={l.total}
                                                        placeholder="0"
                                                        disabled={pend === 0 || l.total === 0}
                                                        value={l.danadas || ''}
                                                        onChange={(e) => setLinea(det, l.total, entero(e.target.value))}
                                                        className={`${NUM_INPUT} ml-auto ${l.danadas > 0 ? 'border-rose-300 text-rose-700 dark:border-rose-800 dark:text-rose-300' : ''}`}
                                                        aria-label={`Unidades dañadas de ${det.prestable?.nombre}`}
                                                    />
                                                </td>
                                                <td className={`${TD} text-right text-slate-700 tabular-nums dark:text-slate-300`}>
                                                    {l.total > 0 ? n(l.total - l.danadas) : '—'}
                                                </td>
                                                <td className={`${TD} text-right tabular-nums`}>
                                                    <div
                                                        className={l.danadas > 0 ? 'font-medium text-rose-700 dark:text-rose-300' : 'text-slate-400'}
                                                    >
                                                        {l.danadas > 0 ? bs(l.danadas * unit) : '—'}
                                                    </div>
                                                    <div className="text-[11px] text-slate-400">{bs(unit)} c/u</div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                                <tfoot className="border-t border-slate-200 bg-blue-50/60 text-sm font-medium dark:border-slate-800 dark:bg-[#0e1620]">
                                    <tr>
                                        <td className="px-3 py-2 text-slate-600 dark:text-slate-300">Total</td>
                                        <td className="px-3 py-2 text-right text-slate-700 tabular-nums dark:text-slate-300">
                                            {n(totales.prestado)}
                                        </td>
                                        <td className="px-3 py-2 text-right text-slate-500 tabular-nums">
                                            {n(totales.prestado - totales.pendienteAntes)}
                                        </td>
                                        <td className="px-3 py-2 text-right text-amber-700 tabular-nums dark:text-amber-300">
                                            {n(totales.pendienteAntes)}
                                        </td>
                                        <td className="px-3 py-2 text-right text-slate-900 tabular-nums dark:text-slate-100">
                                            {n(totales.unidades)}
                                        </td>
                                        <td className="px-3 py-2 text-right text-rose-700 tabular-nums dark:text-rose-300">{n(totales.danadas)}</td>
                                        <td className="px-3 py-2 text-right text-slate-900 tabular-nums dark:text-slate-100">{n(totales.bueno)}</td>
                                        <td className="px-3 py-2 text-right text-rose-700 tabular-nums dark:text-rose-300">{bs(montoAuto)}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </section>

                    {/* Panel lateral */}
                    <aside className="flex flex-col gap-4 lg:sticky lg:top-4">
                        <section className={`${CARD} p-4`}>
                            <div className={`${EYEBROW} text-blue-600 dark:text-blue-400`}>Devolución</div>
                            <div className="mt-3 space-y-3">
                                <div>
                                    <label className={LABEL} htmlFor="dev-fecha">
                                        Fecha
                                    </label>
                                    <input
                                        id="dev-fecha"
                                        type="date"
                                        required
                                        min={fechaMin}
                                        max={fechaMax}
                                        value={fecha}
                                        onChange={(e) => setFecha(e.target.value)}
                                        className={`${INPUT} ${fechaInvalida ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20' : ''}`}
                                    />
                                    {fechaInvalida && (
                                        <p className="mt-1 text-[12px] text-rose-600 dark:text-rose-400">
                                            Debe estar entre la fecha del préstamo y hoy.
                                        </p>
                                    )}
                                </div>
                                <div>
                                    <label className={LABEL} htmlFor="dev-obs">
                                        Observaciones
                                    </label>
                                    <textarea
                                        id="dev-obs"
                                        rows={3}
                                        value={observaciones}
                                        onChange={(e) => setObservaciones(e.target.value)}
                                        placeholder="Estado de los artículos, quién entregó…"
                                        className={`${INPUT} h-auto py-2`}
                                    />
                                </div>
                            </div>
                        </section>

                        <section className={`${CARD} border-t-2 border-t-emerald-500 p-4`}>
                            <div className={`${EYEBROW} text-emerald-700 dark:text-emerald-300`}>Resumen</div>
                            <dl className="mt-3 space-y-2 text-sm">
                                <div className="flex justify-between">
                                    <dt className="text-slate-500 dark:text-slate-400">Unidades que vuelven</dt>
                                    <dd className="font-semibold text-slate-900 tabular-nums dark:text-slate-100">{n(totales.unidades)}</dd>
                                </div>
                                <div className="flex justify-between">
                                    <dt className="text-slate-500 dark:text-slate-400">En buen estado</dt>
                                    <dd className="text-slate-700 tabular-nums dark:text-slate-300">{n(totales.bueno)}</dd>
                                </div>
                                <div className="flex justify-between">
                                    <dt className="text-slate-500 dark:text-slate-400">Dañadas</dt>
                                    <dd
                                        className={`tabular-nums ${totales.danadas > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-700 dark:text-slate-300'}`}
                                    >
                                        {n(totales.danadas)}
                                    </dd>
                                </div>
                                <div className="flex justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
                                    <dt className="text-slate-500 dark:text-slate-400">Quedará pendiente</dt>
                                    <dd className="tabular-nums">
                                        {totales.unidades > 0 && totales.pendienteDespues === 0 ? (
                                            <Pill tone="emerald">Préstamo completo</Pill>
                                        ) : (
                                            <span className="text-amber-700 dark:text-amber-300">{n(totales.pendienteDespues)}</span>
                                        )}
                                    </dd>
                                </div>
                            </dl>

                            {!manejaGarantia && (
                                <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                                    <div className="flex items-center justify-between">
                                        <label className={`${LABEL} mb-0`} htmlFor="dev-monto">
                                            {esProveedor ? 'Cargo del proveedor por daños' : 'Cobro al cliente por daños'}
                                        </label>
                                        {montoManual !== null ? (
                                            <button
                                                type="button"
                                                onClick={() => setMontoManual(null)}
                                                className="text-[12px] font-medium text-blue-700 hover:underline dark:text-blue-300"
                                            >
                                                Recalcular ({bs(montoAuto)})
                                            </button>
                                        ) : (
                                            <span className="text-[12px] text-slate-400">Automático</span>
                                        )}
                                    </div>
                                    <div className="relative mt-1">
                                        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-slate-400">
                                            Bs
                                        </span>
                                        <input
                                            id="dev-monto"
                                            type="number"
                                            min={0}
                                            step="0.01"
                                            value={monto}
                                            onChange={(e) => setMontoManual(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))}
                                            className={`${INPUT} pl-9 text-right font-semibold tabular-nums`}
                                        />
                                    </div>
                                    <div className="mt-3 space-y-1.5 text-sm">
                                        <div className="flex justify-between">
                                            <span className="text-slate-500 dark:text-slate-400">
                                                {esProveedor ? 'Garantía entregada' : 'Garantía del préstamo'}
                                            </span>
                                            <span className="text-slate-700 tabular-nums dark:text-slate-300">{bs(garantia)}</span>
                                        </div>
                                        {monto > 0 && (
                                            <div className="flex items-center justify-between">
                                                <span className="text-slate-500 dark:text-slate-400">
                                                    {exceso > 0 ? 'Excede la garantía' : 'Cubierto por garantía'}
                                                </span>
                                                <Pill tone={exceso > 0 ? 'rose' : 'emerald'}>{exceso > 0 ? bs(exceso) : 'Sí'}</Pill>
                                            </div>
                                        )}
                                        <p className="text-[12px] text-amber-700 dark:text-amber-300">
                                            Este préstamo se registró sin garantía:{' '}
                                            {esProveedor ? 'el proveedor no tiene dinero que devolverte.' : 'no hay dinero que entregar al cliente.'}
                                        </p>
                                    </div>
                                </div>
                            )}

                            {manejaGarantia && (
                                <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                                    <div className="flex items-center justify-between">
                                        <label className={`${LABEL} mb-0`} htmlFor="dev-garantia">
                                            {esProveedor ? 'El proveedor te devuelve' : 'Le entregas al cliente'}
                                        </label>
                                        {garantiaManual !== null ? (
                                            <button
                                                type="button"
                                                onClick={() => setGarantiaManual(null)}
                                                className="text-[12px] font-medium text-blue-700 hover:underline dark:text-blue-300"
                                            >
                                                Recalcular ({bs(garantiaSugerida)})
                                            </button>
                                        ) : (
                                            <span className="text-[12px] text-slate-400">Automático</span>
                                        )}
                                    </div>
                                    <div className="relative mt-1">
                                        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-slate-400">
                                            Bs
                                        </span>
                                        <input
                                            id="dev-garantia"
                                            type="number"
                                            min={0}
                                            max={garantiaDisponible}
                                            step="0.01"
                                            disabled={garantiaDisponible === 0}
                                            value={garantiaDevuelta}
                                            onChange={(e) => setGarantiaManual(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))}
                                            className={`${INPUT} pl-9 text-right font-semibold tabular-nums ${garantiaInvalida ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20' : ''}`}
                                        />
                                    </div>
                                    {garantiaInvalida && (
                                        <p className="mt-1 text-[12px] text-rose-600 dark:text-rose-400">
                                            No puede superar la garantía disponible ({bs(garantiaDisponible)}).
                                        </p>
                                    )}
                                    <dl className="mt-3 space-y-1.5 text-sm">
                                        <div className="flex justify-between">
                                            <dt className="text-slate-500 dark:text-slate-400">
                                                {esProveedor ? 'Garantía que entregaste' : 'Garantía que dejó'}
                                            </dt>
                                            <dd className="text-slate-700 tabular-nums dark:text-slate-300">{bs(garantia)}</dd>
                                        </div>
                                        {garantiaUsada > 0 && (
                                            <div className="flex justify-between">
                                                <dt className="text-slate-500 dark:text-slate-400">Garantía disponible</dt>
                                                <dd className="text-slate-700 tabular-nums dark:text-slate-300">{bs(garantiaDisponible)}</dd>
                                            </div>
                                        )}
                                        {monto - exceso > 0 && (
                                            <div className="flex justify-between">
                                                <dt className="text-slate-500 dark:text-slate-400">
                                                    {esProveedor ? 'Te descuenta por daños' : 'Se descuenta por daños'}
                                                </dt>
                                                <dd className="font-medium text-rose-700 tabular-nums dark:text-rose-300">{bs(monto - exceso)}</dd>
                                            </div>
                                        )}
                                        {exceso > 0 && (
                                            <div className="flex justify-between">
                                                <dt className="text-slate-500 dark:text-slate-400">
                                                    {esProveedor ? 'Además debes pagarle' : 'Además debe pagar'}
                                                </dt>
                                                <dd className="font-medium text-rose-700 tabular-nums dark:text-rose-300">{bs(exceso)}</dd>
                                            </div>
                                        )}
                                        {garantiaEnCustodia > 0 && (
                                            <div className="flex justify-between">
                                                <dt className="text-slate-500 dark:text-slate-400">
                                                    {esProveedor ? 'Queda por recuperar' : 'Queda sin devolver'}
                                                </dt>
                                                <dd className="text-amber-700 tabular-nums dark:text-amber-300">{bs(garantiaEnCustodia)}</dd>
                                            </div>
                                        )}
                                    </dl>
                                </div>
                            )}

                            <dl className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-[13px] dark:border-slate-800">
                                <div className="flex justify-between gap-2">
                                    <dt className="text-slate-500 dark:text-slate-400">Préstamo</dt>
                                    <dd className="text-slate-700 dark:text-slate-300">#{p.id}</dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <dt className="text-slate-500 dark:text-slate-400">Almacén</dt>
                                    <dd className="truncate text-slate-700 dark:text-slate-300">{p.almacen?.nombre || '—'}</dd>
                                </div>
                                {datosExtra.map(([k, v]) => (
                                    <div key={k} className="flex justify-between gap-2">
                                        <dt className="shrink-0 text-slate-500 dark:text-slate-400">{k}</dt>
                                        <dd className="truncate text-right text-slate-700 dark:text-slate-300">{v}</dd>
                                    </div>
                                ))}
                            </dl>
                        </section>

                        <div className="flex flex-col gap-2">
                            <button
                                type="submit"
                                className={`${BTN_PRI} w-full`}
                                disabled={submitting || totales.unidades === 0 || !puedeRegistrar || fechaInvalida || garantiaInvalida}
                            >
                                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                                {submitting ? 'Registrando…' : 'Registrar devolución'}
                            </button>
                            {totales.unidades === 0 && hayPendiente && (
                                <p className="text-center text-[12px] text-slate-500 dark:text-slate-400">
                                    Ingresa al menos una unidad para registrar.
                                </p>
                            )}
                            <Link href={rutaPrestamo} className={`${BTN_SEC} w-full justify-center`}>
                                Cancelar
                            </Link>
                        </div>
                    </aside>
                </div>
            </form>

            {/* Reparto por almacén */}
            <Dialog open={Boolean(repartoDetalle)} onOpenChange={(o) => !o && setRepartoDetalle(null)}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Repartir por almacén</DialogTitle>
                        <DialogDescription>
                            {repartoDetalle?.prestable?.nombre} · pendiente {n(repartoPendiente)}
                            {embaseDe(repartoDetalle) ? ` · los ${embaseDe(repartoDetalle)?.prestable?.nombre} se reparten igual` : ''}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-sm">
                            <thead className={THEAD}>
                                <tr>
                                    <th className={TH}>Almacén</th>
                                    <th className={`${TH} text-right`}>Pendiente</th>
                                    <th className={`${TH} text-right`}>Buen estado</th>
                                    <th className={`${TH} text-right`}>Dañadas</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {filasReparto.map((f, i) => {
                                    const excede = f.bueno + f.danadas > f.prestado;
                                    const cambiar = (c: Partial<FilaReparto>) =>
                                        setFilasReparto((prev) => prev.map((x, j) => (j === i ? { ...x, ...c } : x)));
                                    return (
                                        <tr key={f.almacenes_prestables_id}>
                                            <td className="px-3 py-2 text-slate-800 dark:text-slate-200">
                                                {f.nombre}
                                                {excede && (
                                                    <div className="text-[12px] text-rose-600 dark:text-rose-400">Supera lo pendiente aquí</div>
                                                )}
                                            </td>
                                            <td className="px-3 py-2 text-right text-slate-500 tabular-nums">{n(f.prestado)}</td>
                                            <td className="px-3 py-2 text-right">
                                                <input
                                                    type="number"
                                                    min={0}
                                                    placeholder="0"
                                                    value={f.bueno || ''}
                                                    onChange={(e) => cambiar({ bueno: entero(e.target.value) })}
                                                    className={`${NUM_INPUT} ml-auto`}
                                                />
                                            </td>
                                            <td className="px-3 py-2 text-right">
                                                <input
                                                    type="number"
                                                    min={0}
                                                    placeholder="0"
                                                    value={f.danadas || ''}
                                                    onChange={(e) => cambiar({ danadas: entero(e.target.value) })}
                                                    className={`${NUM_INPUT} ml-auto`}
                                                />
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-500 dark:text-slate-400">
                            Total <span className="font-semibold text-slate-900 tabular-nums dark:text-slate-100">{n(repartoTotal)}</span> /{' '}
                            {n(repartoPendiente)}
                            {repartoDanadas > 0 && <span className="text-rose-700 dark:text-rose-300"> · {n(repartoDanadas)} dañadas</span>}
                        </span>
                        {repartoTotal > repartoPendiente && <Pill tone="rose">Excede lo pendiente</Pill>}
                    </div>
                    <div className="flex justify-end gap-2">
                        <button type="button" className={BTN_SEC} onClick={() => setRepartoDetalle(null)}>
                            Cancelar
                        </button>
                        <button type="button" className={BTN_PRI} onClick={guardarReparto} disabled={!repartoValido}>
                            Aplicar reparto
                        </button>
                    </div>
                </DialogContent>
            </Dialog>

            <ToastContainer toasts={toasts} onClose={removeToast} />

            <OutputSelectionModal
                isOpen={modalImpresionOpen}
                onClose={() => {
                    setModalImpresionOpen(false);
                    // Volver al detalle del préstamo para ver la devolución recién registrada
                    setTimeout(() => {
                        window.location.href = rutaPrestamo;
                    }, 500);
                }}
                documentoId={p?.id || 0}
                tipoDocumento={tipoDocumentoImpresion}
                documentoInfo={{
                    numero: `Devolución #${devolucionCreada?.id}`,
                    fecha: devolucionCreada?.fecha_devolucion,
                    monto: devolucionCreada?.monto_cobrado_daño_total,
                }}
            />
        </AppLayout>
    );
}
