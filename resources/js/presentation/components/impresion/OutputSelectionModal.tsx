import { NotificationService } from '@/infrastructure/services/notification.service';
import { Dialog, Transition } from '@headlessui/react';
import { Check, Download, FileSpreadsheet, FileText, Image as ImageIcon, Loader2, Printer, Receipt, X, type LucideIcon } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';

export type TipoDocumento =
    | 'venta'
    | 'proforma'
    | 'compra'
    | 'pago'
    | 'caja'
    | 'inventario'
    | 'entrega'
    | 'movimiento'
    | 'cuenta-por-cobrar'
    | 'cuenta-por-pagar'
    | 'stock'
    | 'ajuste'
    | 'merma'
    | 'reporte-productos-vendidos'
    | 'prestamo-cliente'
    | 'devoluciones-cliente'
    | 'prestamo-proveedor'
    | 'devoluciones-proveedor'
    | 'prestamo-evento'
    | 'devoluciones-evento'
    | 'prestamos-vendidos'
    | 'compras-prestables'
    | 'control-vencimientos'
    | 'egreso'
    | 'ingreso';

interface FormatoConfig {
    formato: string;
    nombre: string;
    descripcion?: string;
}

interface OutputSelectionModalProps {
    isOpen: boolean;
    onClose: () => void;
    documentoId: number | string;
    tipoDocumento: TipoDocumento;
    documentoInfo?: {
        numero?: string;
        fecha?: string;
        monto?: number;
    };
    printType?: 'cierre' | 'movimientos';
    /** Modo de reporte especial (ej: 'entrega') que filtra formatos y ajusta la URL de la venta */
    modoReporte?: string;
    /** Parámetros adicionales para la impresión (ej: desglose de pagos en cuentas por cobrar) */
    printParams?: Record<string, unknown>;
}

type Accion = 'imprimir' | 'pdf' | 'excel' | 'imagen';

// ─── Formatos ────────────────────────────────────────────────────────────────
const T80: FormatoConfig = { formato: 'TICKET_80', nombre: 'Ticket 80 mm', descripcion: 'Impresora térmica' };
const A4: FormatoConfig = { formato: 'A4', nombre: 'Hoja A4', descripcion: 'Hoja completa' };
const TICKET_PRIMERO = [T80, A4];
const A4_PRIMERO = [A4, T80];
const SOLO_A4 = [A4];

const FORMATO_CONFIG: Record<TipoDocumento, FormatoConfig[]> = {
    venta: TICKET_PRIMERO,
    proforma: A4_PRIMERO,
    compra: A4_PRIMERO,
    pago: TICKET_PRIMERO,
    caja: TICKET_PRIMERO,
    inventario: A4_PRIMERO,
    ajuste: A4_PRIMERO,
    merma: A4_PRIMERO,
    entrega: A4_PRIMERO,
    movimiento: TICKET_PRIMERO,
    'cuenta-por-cobrar': TICKET_PRIMERO,
    'cuenta-por-pagar': TICKET_PRIMERO,
    stock: A4_PRIMERO,
    'reporte-productos-vendidos': SOLO_A4,
    'prestamo-cliente': TICKET_PRIMERO,
    'devoluciones-cliente': TICKET_PRIMERO,
    'prestamo-proveedor': TICKET_PRIMERO,
    'devoluciones-proveedor': TICKET_PRIMERO,
    'prestamo-evento': TICKET_PRIMERO,
    'devoluciones-evento': TICKET_PRIMERO,
    'prestamos-vendidos': TICKET_PRIMERO,
    'compras-prestables': TICKET_PRIMERO,
    'control-vencimientos': SOLO_A4,
    egreso: TICKET_PRIMERO,
    ingreso: TICKET_PRIMERO,
};

// ─── URLs ────────────────────────────────────────────────────────────────────
/** Tipos cuyo PDF se descarga por /exportar-pdf (el resto usa /imprimir?accion=download) */
const PDF_POR_EXPORTAR = new Set<TipoDocumento>(['venta', 'compra', 'inventario']);

/** Tipos con exportación a Excel (ruta /exportar-excel existente en el backend) */
const CON_EXCEL = new Set<TipoDocumento>(['venta', 'compra', 'caja', 'entrega']);

/** Reportes que reutilizan los filtros de la página actual */
const REPORTE_CON_FILTROS: Partial<Record<TipoDocumento, string>> = {
    'reporte-productos-vendidos': '/ventas/reporte-productos-vendidos/imprimir',
    'control-vencimientos': '/inventario/control-vencimientos/imprimir',
};

function rutaBase(tipo: TipoDocumento, id: number | string, printType?: 'cierre' | 'movimientos'): string {
    switch (tipo) {
        case 'caja':
            return `/cajas/${id}/${printType === 'cierre' ? 'cierre' : 'movimientos'}`;
        case 'movimiento':
            return `/cajas/movimiento/${id}`;
        case 'entrega':
            return `/api/entregas/${id}`;
        case 'pago':
            return `/compras/pagos/${id}`;
        case 'cuenta-por-cobrar':
            return `/ventas/cuentas-por-cobrar/${id}`;
        case 'cuenta-por-pagar':
            return `/compras/cuentas-por-pagar/${id}`;
        case 'stock':
            return '/stock';
        case 'ajuste':
            return '/inventario/ajuste';
        case 'merma':
            return `/inventario/mermas/${id}`;
        case 'prestamo-cliente':
        case 'devoluciones-cliente':
            return `/prestamos/clientes/${id}`;
        case 'prestamo-proveedor':
        case 'devoluciones-proveedor':
            return `/prestamos/proveedores/${id}`;
        case 'prestamo-evento':
        case 'devoluciones-evento':
            return `/prestamos/eventos/${id}`;
        case 'prestamos-vendidos':
            return `/api/prestamos-vendidos/${id}`;
        case 'compras-prestables':
            return `/api/compras-prestables/${id}`;
        case 'control-vencimientos':
            return '/inventario/control-vencimientos';
        default:
            return `/${tipo}s/${id}`;
    }
}

interface OpcionesUrl {
    tipo: TipoDocumento;
    id: number | string;
    accion: Accion;
    formato: string;
    printType?: 'cierre' | 'movimientos';
    modoReporte?: string;
    printParams?: Record<string, unknown>;
    /** query string de la página actual (para reportes con filtros) */
    query?: string;
}

/** Construye la URL de salida. Exportada para poder probarla. */
export function construirUrlSalida({ tipo, id, accion, formato, printType, modoReporte, printParams = {}, query = '' }: OpcionesUrl): string {
    const base = rutaBase(tipo, id, printType);

    if (accion === 'excel') return `${base}/exportar-excel`;

    if (accion === 'imagen') {
        return tipo === 'proforma'
            ? `/api/proformas/${id}/descargar-imagen?formato=jpeg&dpi=150&quality=85`
            : `/api/${tipo}s/${id}/descargar-imagen?formato=jpeg`;
    }

    const modo = accion === 'pdf' ? 'download' : 'stream';
    if (accion === 'pdf' && PDF_POR_EXPORTAR.has(tipo)) return `${base}/exportar-pdf?formato=${formato}`;
    if (tipo === 'entrega') return `${base}/descargar?formato=${formato}&accion=${modo}`;

    const reporte = REPORTE_CON_FILTROS[tipo];
    if (reporte) return `${reporte}?${query}&formato=${formato}&accion=${modo}`;

    let url = `${base}/imprimir?formato=${formato}&accion=${modo}`;
    if (tipo === 'venta' && modoReporte === 'entrega') url += '&tipoReporte=entrega';
    if (tipo === 'ajuste' && Number(id) > 0) url += `&ajuste_id=${id}`;
    if (tipo === 'cuenta-por-cobrar' && (printParams.efectivo !== undefined || printParams.transferencia !== undefined)) {
        url += `&efectivo=${printParams.efectivo ?? 0}&transferencia=${printParams.transferencia ?? 0}`;
    }
    return url;
}

// ─── Presentación ────────────────────────────────────────────────────────────
const ACCIONES: Record<Accion, { label: string; ayuda: string; boton: string; Icon: LucideIcon; activo: string; icono: string; primario: string }> = {
    imprimir: {
        label: 'Imprimir',
        ayuda: 'Se abre en una pestaña nueva lista para imprimir.',
        boton: 'Imprimir',
        Icon: Printer,
        activo: 'border-blue-500 bg-blue-50 ring-1 ring-blue-500 dark:border-blue-400 dark:bg-blue-500/10 dark:ring-blue-400',
        icono: 'text-blue-600 dark:text-blue-400',
        primario: 'bg-blue-600 hover:bg-blue-700 focus-visible:ring-blue-500',
    },
    pdf: {
        label: 'PDF',
        ayuda: 'Descarga el documento como archivo PDF.',
        boton: 'Descargar PDF',
        Icon: FileText,
        activo: 'border-rose-500 bg-rose-50 ring-1 ring-rose-500 dark:border-rose-400 dark:bg-rose-500/10 dark:ring-rose-400',
        icono: 'text-rose-600 dark:text-rose-400',
        primario: 'bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500',
    },
    excel: {
        label: 'Excel',
        ayuda: 'Hoja de cálculo con los datos de la empresa, el documento y los totales.',
        boton: 'Descargar Excel',
        Icon: FileSpreadsheet,
        activo: 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500 dark:border-emerald-400 dark:bg-emerald-500/10 dark:ring-emerald-400',
        icono: 'text-emerald-600 dark:text-emerald-400',
        primario: 'bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-500',
    },
    imagen: {
        label: 'Imagen',
        ayuda: 'Imagen JPEG de 80 mm, ideal para compartir por WhatsApp.',
        boton: 'Descargar imagen',
        Icon: ImageIcon,
        activo: 'border-violet-500 bg-violet-50 ring-1 ring-violet-500 dark:border-violet-400 dark:bg-violet-500/10 dark:ring-violet-400',
        icono: 'text-violet-600 dark:text-violet-400',
        primario: 'bg-violet-600 hover:bg-violet-700 focus-visible:ring-violet-500',
    },
};

const CLAVE_PREFERENCIA = 'salida-documento:';

function leerPreferencia(tipo: TipoDocumento): { accion?: Accion; formato?: string } {
    try {
        return JSON.parse(localStorage.getItem(CLAVE_PREFERENCIA + tipo) || '{}');
    } catch {
        return {};
    }
}

function formatearFecha(fechaISO?: string): string | undefined {
    if (!fechaISO) return undefined;
    const fecha = new Date(fechaISO);
    if (Number.isNaN(fecha.getTime())) return fechaISO;
    return fecha.toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function OutputSelectionModal({
    isOpen,
    onClose,
    documentoId,
    tipoDocumento,
    documentoInfo = {},
    printType,
    modoReporte,
    printParams = {},
}: OutputSelectionModalProps) {
    const formatos = useMemo(() => {
        const todos = FORMATO_CONFIG[tipoDocumento] ?? [T80];
        return modoReporte === 'entrega' ? todos.filter((f) => f.formato === 'A4' || f.formato === 'TICKET_80') : todos;
    }, [tipoDocumento, modoReporte]);

    const accionesDisponibles: Accion[] = [
        'imprimir',
        'pdf',
        ...(CON_EXCEL.has(tipoDocumento) ? (['excel'] as Accion[]) : []),
        ...(tipoDocumento === 'proforma' ? (['imagen'] as Accion[]) : []),
    ];

    const [accion, setAccion] = useState<Accion>('imprimir');
    const [formato, setFormato] = useState<string>(formatos[0]?.formato ?? 'TICKET_80');
    const [procesando, setProcesando] = useState(false);
    const botonPrincipalRef = useRef<HTMLButtonElement>(null); // Foco inicial: Enter imprime o descarga

    // Si otra ventana se está cerrando (confirmar la venta), devuelve el foco a la página: se recupera al terminar
    useEffect(() => {
        if (!isOpen) return;
        const id = setTimeout(() => {
            if (!document.activeElement?.closest('[role="dialog"] button, [role="dialog"] input')) botonPrincipalRef.current?.focus();
        }, 300);
        return () => clearTimeout(id);
    }, [isOpen]);

    // Al abrir: recuperar la última elección para este tipo de documento
    useEffect(() => {
        if (!isOpen) return;
        const pref = leerPreferencia(tipoDocumento);
        setAccion(pref.accion && accionesDisponibles.includes(pref.accion) ? pref.accion : 'imprimir');
        setFormato(pref.formato && formatos.some((f) => f.formato === pref.formato) ? pref.formato : (formatos[0]?.formato ?? 'TICKET_80'));
        setProcesando(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, tipoDocumento, formatos]);

    const usaFormato = accion === 'imprimir' || accion === 'pdf';
    const meta = ACCIONES[accion];

    const ejecutar = () => {
        setProcesando(true);
        try {
            const url = construirUrlSalida({
                tipo: tipoDocumento,
                id: documentoId,
                accion,
                formato,
                printType,
                modoReporte,
                printParams,
                query: window.location.search.replace(/^\?/, ''),
            });
            try {
                localStorage.setItem(CLAVE_PREFERENCIA + tipoDocumento, JSON.stringify({ accion, formato }));
            } catch {
                /* almacenamiento no disponible */
            }
            if (accion === 'imprimir') {
                window.open(url, '_blank');
                NotificationService.success('Documento abierto para imprimir');
            } else {
                window.location.href = url;
                NotificationService.success(
                    accion === 'excel' ? 'Descargando Excel' : accion === 'imagen' ? 'Descargando imagen' : 'Descargando PDF',
                );
            }
            onClose();
        } catch (error) {
            console.error(error);
            NotificationService.error('No se pudo generar el documento');
        } finally {
            setProcesando(false);
        }
    };

    const fecha = formatearFecha(documentoInfo?.fecha);
    const hayInfo = !!(documentoInfo?.numero || fecha || documentoInfo?.monto != null);

    return (
        <Transition appear show={isOpen} as={Fragment}>
            <Dialog as="div" className="relative z-50" onClose={onClose} initialFocus={botonPrincipalRef}>
                <Transition.Child
                    as={Fragment}
                    enter="ease-out duration-200"
                    enterFrom="opacity-0"
                    enterTo="opacity-100"
                    leave="ease-in duration-150"
                    leaveFrom="opacity-100"
                    leaveTo="opacity-0"
                >
                    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]" />
                </Transition.Child>

                <div className="fixed inset-0 overflow-y-auto">
                    <div className="flex min-h-full items-center justify-center p-4">
                        <Transition.Child
                            as={Fragment}
                            enter="ease-out duration-200"
                            enterFrom="opacity-0 scale-95"
                            enterTo="opacity-100 scale-100"
                            leave="ease-in duration-150"
                            leaveFrom="opacity-100 scale-100"
                            leaveTo="opacity-0 scale-95"
                        >
                            <Dialog.Panel className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-xl dark:border-white/[0.08] dark:bg-[#10151c]">
                                {/* Encabezado */}
                                <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-white/[0.07]">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
                                            <Printer className="h-4.5 w-4.5" />
                                        </span>
                                        <div className="min-w-0">
                                            <Dialog.Title className="text-base font-semibold text-slate-900 dark:text-slate-100">
                                                Imprimir o exportar
                                            </Dialog.Title>
                                            {hayInfo && (
                                                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                                    {[
                                                        documentoInfo?.numero,
                                                        fecha,
                                                        documentoInfo?.monto != null
                                                            ? `Bs ${Number(documentoInfo.monto).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                                            : null,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' · ')}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        aria-label="Cerrar"
                                        className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/[0.06] dark:hover:text-slate-200"
                                    >
                                        <X className="h-5 w-5" />
                                    </button>
                                </div>

                                <div className="space-y-4 px-5 py-4">
                                    {/* Acción */}
                                    <div>
                                        <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                            ¿Qué quieres hacer?
                                        </p>
                                        <div className={`grid gap-2 ${accionesDisponibles.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                                            {accionesDisponibles.map((a) => {
                                                const m = ACCIONES[a];
                                                const activo = accion === a;
                                                return (
                                                    <button
                                                        key={a}
                                                        type="button"
                                                        onClick={() => setAccion(a)}
                                                        aria-pressed={activo}
                                                        className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-3 text-xs font-medium transition ${
                                                            activo
                                                                ? `${m.activo} text-slate-900 dark:text-slate-100`
                                                                : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-white/[0.04]'
                                                        }`}
                                                    >
                                                        <m.Icon className={`h-5 w-5 ${activo ? m.icono : 'text-slate-400 dark:text-slate-500'}`} />
                                                        {m.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Formato */}
                                    {usaFormato && formatos.length > 0 && (
                                        <div>
                                            <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                                Formato
                                            </p>
                                            <div className={`grid gap-2 ${formatos.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                                                {formatos.map((f) => {
                                                    const activo = formato === f.formato;
                                                    const Icono = f.formato.startsWith('TICKET') ? Receipt : FileText;
                                                    return (
                                                        <button
                                                            key={f.formato}
                                                            type="button"
                                                            onClick={() => setFormato(f.formato)}
                                                            aria-pressed={activo}
                                                            className={`relative flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                                                                activo
                                                                    ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900 dark:border-slate-200 dark:bg-white/[0.06] dark:ring-slate-200'
                                                                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-white/[0.08] dark:hover:bg-white/[0.04]'
                                                            }`}
                                                        >
                                                            <Icono
                                                                className={`h-5 w-5 shrink-0 ${activo ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400'}`}
                                                            />
                                                            <span className="min-w-0">
                                                                <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                                                                    {f.nombre}
                                                                </span>
                                                                {f.descripcion && (
                                                                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                                                                        {f.descripcion}
                                                                    </span>
                                                                )}
                                                            </span>
                                                            {activo && (
                                                                <Check className="absolute top-1.5 right-1.5 h-3.5 w-3.5 text-slate-900 dark:text-slate-100" />
                                                            )}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    <p className="text-xs text-slate-500 dark:text-slate-400">{meta.ayuda}</p>
                                </div>

                                {/* Pie */}
                                <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3 dark:border-white/[0.07] dark:bg-white/[0.02]">
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        disabled={procesando}
                                        className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="button"
                                        ref={botonPrincipalRef}
                                        onClick={ejecutar}
                                        disabled={procesando}
                                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60 dark:focus-visible:ring-offset-[#10151c] ${meta.primario}`}
                                    >
                                        {procesando ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : accion === 'imprimir' ? (
                                            <Printer className="h-4 w-4" />
                                        ) : (
                                            <Download className="h-4 w-4" />
                                        )}
                                        {meta.boton}
                                    </button>
                                </div>
                            </Dialog.Panel>
                        </Transition.Child>
                    </div>
                </div>
            </Dialog>
        </Transition>
    );
}
