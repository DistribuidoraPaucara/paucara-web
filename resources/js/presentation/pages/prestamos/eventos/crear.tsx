import type { Prestable } from '@/domain/entities/prestamos';
import { conStockPrestable } from '@/infrastructure/helpers/prestables.helper';
import { prestamoEventoService } from '@/infrastructure/services/prestamo-evento.service';
import AppLayout from '@/layouts/app-layout';
import DynamicSearchSelect from '@/presentation/components/form-sections/DynamicSearchSelect';
import PrestablesSelectionTable from '@/presentation/components/form-sections/PrestablesSelectionTable';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import ModalAlmacenesDetalle from '@/presentation/components/modales/ModalAlmacenesDetalle';
import ToastContainer from '@/presentation/components/ui/toast-container';
import { useToast } from '@/presentation/hooks/useToast';
import { usePrestables } from '@/stores/usePrestables';
import { type BreadcrumbItem } from '@/types';
import { Head, Link } from '@inertiajs/react';
import { AlertCircle, ArrowLeft, CalendarClock, Loader2, MapPin, Package, PartyPopper, Receipt, Truck, X, type LucideIcon } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { UbicacionMapModal } from '../clientes/components/UbicacionMapModal';

/*
 * Cada venta relacionada se consulta en GET /api/ventas/{id} y aporta sus prestables
 * (canastilla × cantidad y sus embases × cantidad × capacidad). La primera venta con
 * dirección del cliente propone la ubicación del evento.
 */

interface Props {
    choferes: Array<{ id: number; nombre: string }>;
    almacenes: Array<{ id: number; nombre: string; es_proveedor: boolean }>;
    ventas: Array<{ id: number; numero: string; cliente_id: number; cliente?: { id: number; nombre: string; razon_social?: string } }>;
    vehiculos: Array<{ id: number; placa: string; marca: string; modelo: string; anho: number }>;
    localidades: Array<{ id: number; nombre: string }>;
}

interface PrestamoItem {
    prestable_id: number;
    cantidad: number;
    almacenes_ids: number[];
    almacenes?: Array<{ almacenes_prestables_id: number; cantidad: number }>;
    prestable?: Prestable;
    isAutomaticEmbase?: boolean; // cargado automáticamente con una canastilla
    /** Cantidad que aportó cada venta relacionada (venta_id → cantidad). */
    aportes?: Record<number, number>;
}

interface Ubicacion {
    localidad_id?: number;
    direccion?: string;
    observaciones?: string | null;
    latitud?: number;
    longitud?: number;
    direccion_cliente_id?: number;
    es_ubicacion_manual?: boolean;
}

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Préstamos', href: '/prestamos/eventos' },
    { title: 'Nuevo préstamo a evento', href: '/prestamos/eventos/crear' },
];

/* ── Tokens ─────────────────────────────────────────────────────── */
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const LABEL = 'mb-1 block text-[13px] font-medium text-slate-600 dark:text-slate-300';
const INPUT =
    'h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm! text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:[color-scheme:dark]';
const BTN_SEC =
    'inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/40 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const BTN_PRI =
    'inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-blue-500 dark:hover:bg-blue-400';

type Tono = 'blue' | 'rose' | 'amber' | 'violet' | 'emerald';
const TONO_ICONO: Record<Tono, string> = {
    blue: 'bg-blue-50 text-blue-600 ring-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/30',
    rose: 'bg-rose-50 text-rose-600 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30',
    amber: 'bg-amber-50 text-amber-600 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30',
    violet: 'bg-violet-50 text-violet-600 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30',
    emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30',
};
const TONO_BORDE: Record<Tono, string> = {
    blue: 'border-t-blue-500',
    rose: 'border-t-rose-500',
    amber: 'border-t-amber-500',
    violet: 'border-t-violet-500',
    emerald: 'border-t-emerald-500',
};

/** Fecha local YYYY-MM-DD (sin pasar por UTC). */
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sumarDias = (fecha: string, dias: number) => {
    const [y, m, d] = fecha.split('-').map(Number);
    return ymd(new Date(y, m - 1, d + dias));
};
const diasEntre = (a: string, b: string) => {
    if (!a || !b) return null;
    const [y1, m1, d1] = a.split('-').map(Number);
    const [y2, m2, d2] = b.split('-').map(Number);
    return Math.round((new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) / 86400000);
};

/**
 * Prestables que aporta una venta: canastilla × cantidad y sus embases × cantidad × capacidad,
 * agrupados por prestable. `catalogo` aporta el stock y la relación canastilla → embase.
 */
const prestablesDeVenta = (ventaData: any, catalogo: (id: number) => Prestable | undefined): PrestamoItem[] => {
    const porPrestable = new Map<number, PrestamoItem>();
    const sumar = (id: number, cantidad: number, prestable: Prestable, automatico: boolean) => {
        const actual = porPrestable.get(id);
        if (actual) actual.cantidad += cantidad;
        else porPrestable.set(id, { prestable_id: id, cantidad, almacenes_ids: [], prestable, isAutomaticEmbase: automatico || undefined });
    };
    (ventaData?.detalles || []).forEach((detalle: any) => {
        const cantidad = Number(detalle.cantidad) || 0;
        const lista: any[] = Array.isArray(detalle.producto?.prestables) ? detalle.producto.prestables : [];
        const canastilla = lista.find((p) => p.tipo === 'CANASTILLA');
        if (!canastilla || cantidad <= 0) return;
        const canastillaId = Number(canastilla.id || canastilla.prestable_id);
        const canastillaCat = catalogo(canastillaId) ?? canastilla;
        sumar(canastillaId, cantidad, canastillaCat, false);
        lista
            .filter((p) => p.tipo === 'EMBASES')
            .forEach((embase) => {
                const embaseId = Number(embase.id || embase.prestable_id);
                sumar(embaseId, cantidad * (Number(canastillaCat.capacidad) || 0), catalogo(embaseId) ?? embase, true);
            });
    });
    return [...porPrestable.values()];
};

/** Reparte `total` según los pesos dados; el último almacén toma el resto para que la suma cuadre. */
const repartir = (pesos: Array<{ almacenes_prestables_id: number; cantidad: number }>, total: number) => {
    const base = pesos.reduce((s, a) => s + a.cantidad, 0) || 1;
    let asignado = 0;
    return pesos.map((a, i) => {
        const cantidad = i === pesos.length - 1 ? total - asignado : Math.floor((a.cantidad / base) * total);
        asignado += cantidad;
        return { almacenes_prestables_id: a.almacenes_prestables_id, cantidad };
    });
};

function Seccion({
    titulo,
    descripcion,
    children,
    icono: Icono,
    tono = 'blue',
}: {
    titulo: string;
    descripcion?: string;
    children: ReactNode;
    icono?: LucideIcon;
    tono?: Tono;
}) {
    return (
        <section className={`${CARD} border-t-2 ${TONO_BORDE[tono]}`}>
            <header className="flex items-start gap-2.5 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                {Icono && (
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${TONO_ICONO[tono]}`}>
                        <Icono className="h-4 w-4" />
                    </span>
                )}
                <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{titulo}</h2>
                    {descripcion && <p className="text-[13px] text-slate-500 dark:text-slate-400">{descripcion}</p>}
                </div>
            </header>
            <div className="p-4">{children}</div>
        </section>
    );
}

export default function CrearPrestamoEvento({ choferes, almacenes, vehiculos, localidades }: Props) {
    const { prestables: catalogo, loading: loadingPrestables, fetchPrestables } = usePrestables();
    const prestables = useMemo(() => catalogo.map(conStockPrestable), [catalogo]);
    const { toasts, removeToast, error: toastError, warning: toastWarning, success: toastSuccess } = useToast();
    const buscarPrestable = (id: unknown) => prestables.find((p) => Number(p.id) === Number(id));

    const hoy = ymd(new Date());
    const [formData, setFormData] = useState({
        nombre_evento: '',
        encargado_evento: '',
        vehiculo_asignado: '',
        direccion_evento: '',
        telefono_uno: '',
        telefono_dos: '',
        chofer_id: undefined as number | undefined,
        almacenes_prestables_id: undefined as number | undefined,
        fecha_prestamo: hoy,
        fecha_esperada_devolucion: sumarDias(hoy, 7),
        monto_garantia: 0,
        referencia: '',
        solo_deuda: false,
    });
    const actualizar = (cambios: Partial<typeof formData>) => setFormData((prev) => ({ ...prev, ...cambios }));
    const [garantiaTexto, setGarantiaTexto] = useState('');

    const [prestablesAgregados, setPrestablesAgregados] = useState<PrestamoItem[]>([]);

    // Ventas relacionadas (varias; búsqueda remota con debounce)
    const [ventasSearch, setVentasSearch] = useState('');
    const [ventasResults, setVentasResults] = useState<any[]>([]);
    const [ventasLoading, setVentasLoading] = useState(false);
    const [ventasSeleccionadas, setVentasSeleccionadas] = useState<any[]>([]);
    const busquedaVentaRef = useRef<{ timer?: ReturnType<typeof setTimeout>; seq: number }>({ seq: 0 });

    // Búsquedas locales
    const [almacenesSearch, setAlmacenesSearch] = useState('');
    const [vehiculosSearch, setVehiculosSearch] = useState('');
    const [vehiculoSeleccionado, setVehiculoSeleccionado] = useState<any>(null);
    const [choferesSearch, setChoferesSearch] = useState('');

    const filtrar = <T,>(lista: T[], q: string, campos: (x: T) => (string | undefined | null)[]) => {
        const t = q.trim().toLowerCase();
        return t ? lista.filter((x) => campos(x).some((c) => c?.toLowerCase().includes(t))) : lista;
    };
    const almacenesFiltered = useMemo(() => filtrar(almacenes, almacenesSearch, (a) => [a.nombre]), [almacenes, almacenesSearch]);
    const vehiculosFiltered = useMemo(() => filtrar(vehiculos, vehiculosSearch, (v) => [v.placa, v.marca, v.modelo]), [vehiculos, vehiculosSearch]);
    const choferesFiltered = useMemo(() => filtrar(choferes, choferesSearch, (c) => [c.nombre]), [choferes, choferesSearch]);
    const almacenSeleccionado = almacenes.find((a) => a.id === formData.almacenes_prestables_id) || null;

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [mostrarModalImpresion, setMostrarModalImpresion] = useState(false);
    const [ultimoPrestamoId, setUltimoPrestamoId] = useState<number | null>(null);

    const [mostrarModalAlmacenes, setMostrarModalAlmacenes] = useState(false);
    const [prestamoItemEnEdicion, setPrestamoItemEnEdicion] = useState<PrestamoItem | null>(null);
    const [indexEnEdicion, setIndexEnEdicion] = useState<number | null>(null);

    const [mostrarModalUbicacion, setMostrarModalUbicacion] = useState(false);
    const [ubicacion, setUbicacion] = useState<Ubicacion | null>(null);

    useEffect(() => {
        fetchPrestables();
        // Preseleccionar el primer almacén propio (no proveedor)
        const propio = almacenes.find((a) => !a.es_proveedor);
        if (propio) actualizar({ almacenes_prestables_id: propio.id });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ?venta_id=… en la URL: cargar esa venta al abrir
    useEffect(() => {
        const ventaId = new URLSearchParams(window.location.search).get('venta_id');
        if (ventaId) handleSelectVenta({ id: Number(ventaId) });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const getStockDisponibleTotal = (prestable: Prestable) => (prestable.stocks || []).reduce((s, st) => s + Number(st.cantidad_disponible || 0), 0);

    const getStockDisponibleEnAlmacenes = (prestable: Prestable, almacenesIds: number[]) => {
        const ids = new Set((almacenesIds || []).map(Number));
        return (prestable.stocks || []).reduce((sum, stock: any) => {
            const almacenId = Number(stock.almacenes_prestables_id || stock.almacen_id);
            return ids.has(almacenId) ? sum + Number(stock.cantidad_disponible || 0) : sum;
        }, 0);
    };

    const handleFechaPrestamo = (fecha: string) => {
        actualizar({ fecha_prestamo: fecha, fecha_esperada_devolucion: fecha ? sumarDias(fecha, 7) : formData.fecha_esperada_devolucion });
    };

    /* ── Ventas ── */
    const handleSearchVentas = (query: string) => {
        setVentasSearch(query);
        const ref = busquedaVentaRef.current;
        clearTimeout(ref.timer);
        if (!query.trim()) {
            ref.seq++;
            setVentasResults([]);
            setVentasLoading(false);
            return;
        }
        setVentasLoading(true);
        ref.timer = setTimeout(async () => {
            const seq = ++ref.seq;
            try {
                const response = await fetch(`/api/ventas/con-prestables/search?sin_cliente_general=1&q=${encodeURIComponent(query)}`, {
                    headers: { Accept: 'application/json' },
                });
                const data = await response.json();
                if (seq === ref.seq) setVentasResults(data.data || []);
            } catch {
                if (seq === ref.seq) setVentasResults([]);
            } finally {
                if (seq === ref.seq) setVentasLoading(false);
            }
        }, 300);
    };

    const ventasResultadosLibres = ventasResults.filter((v) => !ventasSeleccionadas.some((s) => s.id === v.id));

    const handleSelectVenta = async (venta: any) => {
        if (ventasSeleccionadas.some((v) => v.id === venta.id)) return;
        const esPrimera = ventasSeleccionadas.length === 0;
        setVentasSearch('');
        setVentasResults([]);
        try {
            const response = await fetch(`/api/ventas/${venta.id}`, { headers: { Accept: 'application/json' } });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            const ventaData = data.data || data;
            // También cubre los enlaces con ?venta_id=…
            if (ventaData.cliente?.codigo === 'GENERAL') {
                toastError('Esta venta es de CLIENTE GENERAL y no se puede usar en un préstamo de evento.');
                return;
            }
            const ventaId = Number(ventaData.id ?? venta.id);

            setVentasSeleccionadas((prev) =>
                prev.some((v) => v.id === ventaData.id)
                    ? prev
                    : [...prev, { id: ventaData.id, numero: ventaData.numero, cliente_id: ventaData.cliente_id, cliente: ventaData.cliente }],
            );

            const nuevos = prestablesDeVenta(ventaData, buscarPrestable);
            if (nuevos.length > 0) {
                // Si el prestable ya está en la tabla se suma a esa fila; se guarda cuánto aportó la venta
                setPrestablesAgregados((prev) => {
                    const lista = [...prev];
                    nuevos.forEach((n) => {
                        const i = lista.findIndex((x) => x.prestable_id === n.prestable_id);
                        if (i === -1) {
                            lista.push({ ...n, aportes: { [ventaId]: n.cantidad } });
                        } else {
                            const x = lista[i];
                            const cantidad = x.cantidad + n.cantidad;
                            lista[i] = {
                                ...x,
                                cantidad,
                                almacenes:
                                    x.almacenes?.length === 1
                                        ? [{ ...x.almacenes[0], cantidad }]
                                        : x.almacenes?.length
                                          ? repartir(x.almacenes, cantidad)
                                          : x.almacenes,
                                aportes: { ...x.aportes, [ventaId]: (x.aportes?.[ventaId] || 0) + n.cantidad },
                            };
                        }
                    });
                    return lista;
                });
                toastSuccess(`Se agregaron ${nuevos.length} prestables desde la venta #${ventaId}`);
            } else {
                toastWarning(`La venta #${ventaId} no tiene productos con prestables`);
            }

            // La primera venta propone la ubicación (si aún no hay una)
            const dir = ventaData.direccion_cliente || ventaData.direccionCliente;
            const localidadId = dir?.localidad_id || dir?.localidad?.id;
            if (esPrimera && dir && localidadId) {
                setUbicacion(
                    (actual) =>
                        actual ?? {
                            localidad_id: localidadId,
                            direccion: String(dir.direccion || dir.observaciones || '').slice(0, 255),
                            observaciones: String(dir.direccion || dir.observaciones || '').slice(0, 255) || null,
                            latitud: dir.latitud,
                            longitud: dir.longitud,
                            direccion_cliente_id: dir.id,
                            es_ubicacion_manual: false,
                        },
                );
            }
        } catch {
            toastError('No se pudieron cargar los datos de la venta');
        }
    };

    // Al quitar una venta se descuenta lo que aportó; la fila desaparece si queda en 0
    const handleRemoveVenta = (ventaId: number) => {
        setVentasSeleccionadas((prev) => prev.filter((v) => v.id !== ventaId));
        setPrestablesAgregados((prev) =>
            prev.flatMap((item) => {
                const aporte = item.aportes?.[ventaId];
                if (!aporte) return [item];
                const aportes = { ...item.aportes };
                delete aportes[ventaId];
                const cantidad = Math.max(0, item.cantidad - aporte);
                if (cantidad === 0) return [];
                const almacenes =
                    item.almacenes?.length === 1
                        ? [{ ...item.almacenes[0], cantidad }]
                        : item.almacenes?.length
                          ? repartir(item.almacenes, cantidad)
                          : item.almacenes;
                return [{ ...item, cantidad, almacenes, aportes }];
            }),
        );
        if (ubicacion?.direccion_cliente_id && ventasSeleccionadas.length <= 1) setUbicacion(null);
    };

    /* ── Ubicación ── */
    const handleUbicacionSeleccionada = (u: {
        latitud: number;
        longitud: number;
        localidad_id?: number;
        direccion?: string;
        es_ubicacion_manual?: boolean;
    }) => {
        // El texto que se escribe en el mapa es la referencia/observación de la dirección
        setUbicacion({
            localidad_id: u.localidad_id,
            direccion: u.direccion,
            observaciones: u.direccion,
            latitud: u.latitud,
            longitud: u.longitud,
            es_ubicacion_manual: u.es_ubicacion_manual,
        });
        toastSuccess('Ubicación seleccionada');
    };

    /* ── Prestables ── */
    const handleEliminarPrestable = (prestable_id: number) => {
        const prestable = prestables.find((p) => Number(p.id) === prestable_id);
        const ids =
            prestable?.tipo === 'CANASTILLA'
                ? [
                      prestable_id,
                      ...prestables
                          .filter((p) => p.tipo === 'EMBASES' && Number((p as any).prestable_relacionado_id) === prestable_id)
                          .map((e) => Number(e.id)),
                  ]
                : [prestable_id];
        setPrestablesAgregados((prev) => prev.filter((p) => !ids.includes(p.prestable_id)));
    };

    const handleCambiarCantidad = (itemIndex: number, nueva: number) => {
        setPrestablesAgregados((prev) => {
            const objetivo = prev[itemIndex];
            if (!objetivo) return prev;
            const prestable = prestables.find((p) => Number(p.id) === objetivo.prestable_id);
            // Con un solo almacén, el reparto sigue a la cantidad; con varios hay que repartir de nuevo
            const conCantidad = (item: PrestamoItem, cantidad: number): PrestamoItem => ({
                ...item,
                cantidad,
                almacenes: item.almacenes?.length === 1 ? [{ ...item.almacenes[0], cantidad }] : item.almacenes,
            });
            return prev.map((item, idx) => {
                if (idx === itemIndex) return conCantidad(item, nueva);
                if (
                    prestable?.tipo === 'CANASTILLA' &&
                    item.isAutomaticEmbase === true &&
                    Number((buscarPrestable(item.prestable_id) ?? (item.prestable as any))?.prestable_relacionado_id) === Number(prestable.id)
                ) {
                    return conCantidad(item, nueva * (prestable.capacidad || 0));
                }
                return item;
            });
        });
    };

    // Los prestables entran sin almacén propio: si no se reparten, se usa el almacén general
    const handleAgregarCanastilla = (prestable: Prestable) => {
        const nuevos: PrestamoItem[] = [{ prestable_id: Number(prestable.id), cantidad: 1, almacenes_ids: [], prestable }];
        if (prestable.tipo === 'CANASTILLA') {
            prestables
                .filter(
                    (p) =>
                        p.tipo === 'EMBASES' &&
                        (p as any).prestable_relacionado_id === Number(prestable.id) &&
                        (formData.solo_deuda || getStockDisponibleTotal(p) > 0),
                )
                .forEach((embase) =>
                    nuevos.push({
                        prestable_id: Number(embase.id),
                        cantidad: prestable.capacidad || 0,
                        almacenes_ids: [],
                        prestable: embase,
                        isAutomaticEmbase: true,
                    }),
                );
        }
        setPrestablesAgregados((prev) => [...prev, ...nuevos]);
    };

    const handleEditAlmacenes = (item: PrestamoItem, index: number) => {
        const actualizado = prestables.find((p) => Number(p.id) === item.prestable_id);
        if (!actualizado) toastWarning('No se encontró el stock actual de este prestable');
        setPrestamoItemEnEdicion(actualizado ? { ...item, prestable: actualizado } : item);
        setIndexEnEdicion(index);
        setMostrarModalAlmacenes(true);
    };

    const cerrarModalAlmacenes = () => {
        setMostrarModalAlmacenes(false);
        setPrestamoItemEnEdicion(null);
        setIndexEnEdicion(null);
    };

    const handleGuardarAlmacenes = (
        almacenesSeleccionados: Array<{ almacenes_prestables_id: number; cantidad: number }>,
        almacenesEmbaseModal?: Array<{ almacenes_prestables_id: number; cantidad: number }>,
    ) => {
        if (indexEnEdicion === null) return cerrarModalAlmacenes();
        setPrestablesAgregados((prev) => {
            const nuevos = [...prev];
            const itemActual = nuevos[indexEnEdicion];
            if (!itemActual) return prev;
            const prestableActual = prestables.find((p) => Number(p.id) === itemActual.prestable_id);
            nuevos[indexEnEdicion] = {
                ...itemActual,
                almacenes: almacenesSeleccionados,
                almacenes_ids: almacenesSeleccionados.map((a) => a.almacenes_prestables_id),
            };
            // Los embases automáticos se reparten en la misma proporción que la canastilla
            if (prestableActual?.tipo === 'CANASTILLA') {
                const cantidadEmbases = itemActual.cantidad * (prestableActual.capacidad || 0);
                nuevos.forEach((item, idx) => {
                    const pe = prestables.find((p) => Number(p.id) === item.prestable_id);
                    if (
                        pe?.tipo !== 'EMBASES' ||
                        item.isAutomaticEmbase !== true ||
                        Number((pe as any).prestable_relacionado_id) !== Number(prestableActual.id)
                    )
                        return;
                    // El reparto que eligió el usuario en el modal, o el mismo de la canastilla (la suma siempre cuadra)
                    const almacenesEmbase = (
                        almacenesEmbaseModal?.length ? almacenesEmbaseModal : repartir(almacenesSeleccionados, cantidadEmbases)
                    ).filter((a) => a.cantidad > 0);
                    nuevos[idx] = {
                        ...item,
                        cantidad: cantidadEmbases,
                        almacenes: almacenesEmbase,
                        almacenes_ids: almacenesEmbase.map((a) => a.almacenes_prestables_id),
                    };
                });
            }
            return nuevos;
        });
        cerrarModalAlmacenes();
    };

    /* ── Enviar ── */
    const fallar = (msg: string) => {
        setError(msg);
        toastError(msg);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!formData.nombre_evento.trim()) return fallar('Escribe el nombre del evento');
        if (prestablesAgregados.length === 0) return fallar('Agrega al menos un prestable');
        if (prestablesAgregados.some((i) => !(i.cantidad > 0))) return fallar('Hay prestables con cantidad 0');
        const dias = diasEntre(formData.fecha_prestamo, formData.fecha_esperada_devolucion);
        if (dias !== null && dias < 0) return fallar('La fecha de devolución no puede ser anterior al préstamo');

        if (formData.solo_deuda && !formData.almacenes_prestables_id) return fallar('Elige el almacén general');

        // Solo deuda: no salen vacíos, no hay stock ni reparto que validar
        for (const item of formData.solo_deuda ? [] : prestablesAgregados) {
            const prestable = prestables.find((p) => Number(p.id) === item.prestable_id);
            if (!prestable) continue;
            if (item.almacenes && item.almacenes.length > 0) {
                // Reparto explícito: cada almacén debe tener su parte y la suma debe cuadrar
                let suma = 0;
                for (const a of item.almacenes) {
                    const disponible = getStockDisponibleEnAlmacenes(prestable, [a.almacenes_prestables_id]);
                    if (a.cantidad > disponible) {
                        const nombre = almacenes.find((x) => x.id === a.almacenes_prestables_id)?.nombre || `Almacén #${a.almacenes_prestables_id}`;
                        return fallar(
                            `${prestable.nombre} en ${nombre}: sin stock vacío suficiente (disponible ${disponible}, solicitado ${a.cantidad})`,
                        );
                    }
                    suma += a.cantidad;
                }
                if (suma !== item.cantidad)
                    return fallar(`${prestable.nombre}: el reparto entre almacenes (${suma}) no coincide con la cantidad (${item.cantidad})`);
                continue;
            }
            const almacenesAValidar =
                item.almacenes_ids && item.almacenes_ids.length > 0
                    ? item.almacenes_ids
                    : formData.almacenes_prestables_id
                      ? [formData.almacenes_prestables_id]
                      : [];
            if (almacenesAValidar.length === 0) return fallar(`${prestable.nombre}: elige un almacén (general o en la fila)`);
            const stock = getStockDisponibleEnAlmacenes(prestable, almacenesAValidar);
            if (item.cantidad > stock)
                return fallar(
                    `${prestable.nombre}: sin stock vacío suficiente en los almacenes elegidos (disponible ${stock}, solicitado ${item.cantidad})`,
                );
        }

        setLoading(true);
        try {
            const payload: any = {
                nombre_evento: formData.nombre_evento.trim(),
                encargado_evento: formData.encargado_evento.trim() || undefined,
                vehiculo_asignado: formData.vehiculo_asignado.trim() || undefined,
                direccion_evento: formData.direccion_evento.trim() || undefined,
                telefono_uno: formData.telefono_uno.trim() || undefined,
                telefono_dos: formData.telefono_dos.trim() || undefined,
                almacenes_prestables_id: formData.almacenes_prestables_id,
                ventas_ids: ventasSeleccionadas.map((v) => v.id),
                chofer_id: formData.chofer_id,
                fecha_prestamo: formData.fecha_prestamo,
                fecha_esperada_devolucion: formData.fecha_esperada_devolucion,
                monto_garantia: formData.monto_garantia,
                referencia: formData.referencia.trim() || null,
                solo_deuda: formData.solo_deuda,
                // Sin almacenes en el detalle, el backend usa el almacén general
                detalles: prestablesAgregados.map((item) => {
                    const d: any = { prestable_id: item.prestable_id, cantidad: item.cantidad };
                    if (formData.solo_deuda) return d; // todo va al almacén general
                    if (item.almacenes && item.almacenes.length > 0) d.almacenes = item.almacenes;
                    else if (item.almacenes_ids && item.almacenes_ids.length > 0) d.almacenes_ids = item.almacenes_ids;
                    return d;
                }),
            };

            if (ubicacion && (ubicacion.localidad_id || ubicacion.direccion || ubicacion.latitud)) {
                payload.ubicacion = {
                    localidad_id: ubicacion.localidad_id || undefined,
                    direccion: ubicacion.observaciones || ubicacion.direccion || undefined,
                    es_ubicacion_manual: ubicacion.es_ubicacion_manual ?? false,
                    direccion_cliente_id: ubicacion.direccion_cliente_id || undefined,
                    observaciones: ubicacion.observaciones || undefined,
                    latitud: ubicacion.latitud || undefined,
                    longitud: ubicacion.longitud || undefined,
                };
            }

            const response = await prestamoEventoService.crear(payload);
            if (response?.id) {
                toastSuccess('Préstamo a evento creado');
                setUltimoPrestamoId(Number(response.id));
                setMostrarModalImpresion(true);
                setLoading(false);
            } else {
                window.location.href = '/prestamos/eventos';
            }
        } catch (err: any) {
            fallar(err.response?.data?.message || (err as Error).message || 'Error desconocido');
            setLoading(false);
        }
    };

    /* ── Resumen ── */
    const resumen = useMemo(() => {
        let canastillas = 0;
        let embases = 0;
        let otros = 0;
        prestablesAgregados.forEach((i) => {
            const tipo = prestables.find((p) => Number(p.id) === i.prestable_id)?.tipo ?? i.prestable?.tipo;
            if (tipo === 'CANASTILLA') canastillas += i.cantidad;
            else if (tipo === 'EMBASES') embases += i.cantidad;
            else otros += i.cantidad;
        });
        return { canastillas, embases, otros };
    }, [prestablesAgregados, prestables]);

    const plazo = diasEntre(formData.fecha_prestamo, formData.fecha_esperada_devolucion);
    const motivoBloqueo = !formData.nombre_evento.trim()
        ? 'Falta el nombre del evento.'
        : prestablesAgregados.length === 0
          ? 'Agrega al menos un prestable.'
          : plazo !== null && plazo < 0
            ? 'Corrige la fecha de devolución.'
            : null;
    const nombreLocalidad = ubicacion?.localidad_id ? localidades.find((l) => l.id === ubicacion.localidad_id)?.nombre : null;
    const textoUbicacion = ubicacion?.observaciones || ubicacion?.direccion;

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Nuevo préstamo a evento" />
            <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-4 bg-slate-50/60 p-4 md:p-6 dark:bg-slate-950">
                {/* Encabezado */}
                <div className="flex flex-wrap items-center gap-3">
                    <Link
                        href="/prestamos/eventos"
                        title="Volver a préstamos a eventos"
                        className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </Link>
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm dark:bg-blue-500">
                        <PartyPopper className="h-5 w-5" />
                    </span>
                    <div>
                        <p className="text-[11px] font-medium tracking-wider text-blue-600 uppercase dark:text-blue-400">Préstamos</p>
                        <h1 className="text-lg leading-tight font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                            Nuevo préstamo a evento
                        </h1>
                    </div>
                    {ventasSeleccionadas.length > 0 && (
                        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-1 text-[12px] font-medium text-violet-700 ring-1 ring-violet-200 ring-inset dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30">
                            <Receipt className="h-3.5 w-3.5" />
                            {ventasSeleccionadas.length} venta{ventasSeleccionadas.length === 1 ? '' : 's'} relacionada
                            {ventasSeleccionadas.length === 1 ? '' : 's'}
                        </span>
                    )}
                </div>

                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                    {/* ── Columna principal ── */}
                    <div className="min-w-0 space-y-4">
                        <Seccion
                            icono={PartyPopper}
                            tono="violet"
                            titulo="Evento"
                            descripcion="El préstamo se registra a nombre del cliente EVENTOS."
                        >
                            <div className="grid gap-3 md:grid-cols-2">
                                <div>
                                    <label htmlFor="ev-nombre" className={LABEL}>
                                        Nombre del evento *
                                    </label>
                                    <input
                                        id="ev-nombre"
                                        type="text"
                                        required
                                        value={formData.nombre_evento}
                                        onChange={(e) => actualizar({ nombre_evento: e.target.value })}
                                        maxLength={255}
                                        className={INPUT}
                                        placeholder="Ej: Boda García"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="ev-encargado" className={LABEL}>
                                        Encargado
                                    </label>
                                    <input
                                        id="ev-encargado"
                                        type="text"
                                        value={formData.encargado_evento}
                                        onChange={(e) => actualizar({ encargado_evento: e.target.value })}
                                        maxLength={255}
                                        className={INPUT}
                                        placeholder="Persona responsable"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="ev-tel1" className={LABEL}>
                                        Teléfono 1
                                    </label>
                                    <input
                                        id="ev-tel1"
                                        type="tel"
                                        value={formData.telefono_uno}
                                        onChange={(e) => actualizar({ telefono_uno: e.target.value })}
                                        maxLength={25}
                                        className={INPUT}
                                        placeholder="Ej: 71234567"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="ev-tel2" className={LABEL}>
                                        Teléfono 2
                                    </label>
                                    <input
                                        id="ev-tel2"
                                        type="tel"
                                        value={formData.telefono_dos}
                                        onChange={(e) => actualizar({ telefono_dos: e.target.value })}
                                        maxLength={25}
                                        className={INPUT}
                                        placeholder="Opcional"
                                    />
                                </div>
                                <div className="md:col-span-2">
                                    <label htmlFor="ev-direccion" className={LABEL}>
                                        Dirección del evento
                                    </label>
                                    <input
                                        id="ev-direccion"
                                        type="text"
                                        value={formData.direccion_evento}
                                        onChange={(e) => actualizar({ direccion_evento: e.target.value })}
                                        maxLength={255}
                                        className={INPUT}
                                        placeholder="Salón, calle, referencia…"
                                    />
                                </div>
                                <div className="md:col-span-2">
                                    <label htmlFor="referencia" className={LABEL}>
                                        Referencia
                                    </label>
                                    <input
                                        id="referencia"
                                        type="text"
                                        maxLength={100}
                                        value={formData.referencia}
                                        onChange={(e) => actualizar({ referencia: e.target.value })}
                                        className={INPUT}
                                        placeholder="N.º del préstamo antiguo (opcional)"
                                    />
                                </div>
                            </div>
                            <label className="mt-3 flex cursor-pointer items-start gap-2 text-[13px] text-slate-700 dark:text-slate-300">
                                <input
                                    type="checkbox"
                                    checked={formData.solo_deuda}
                                    onChange={(e) => actualizar({ solo_deuda: e.target.checked })}
                                    className="mt-0.5 h-4 w-4 cursor-pointer"
                                />
                                <span>
                                    <span className="font-medium">Préstamo antiguo: registrar solo la deuda</span>
                                    <span className="block text-slate-500 dark:text-slate-400">
                                        Márcalo si el evento ya tenía estos vacíos cuando contaste el stock. Sube la deuda del evento sin descontar
                                        vacíos del almacén.
                                    </span>
                                </span>
                            </label>

                            {/* Ubicación */}
                            <div
                                className={`mt-3 flex items-center gap-3 rounded-lg border px-3 py-2.5 ${ubicacion ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-500/30 dark:bg-emerald-500/5' : 'border-dashed border-slate-300 dark:border-slate-700'}`}
                            >
                                <span
                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${ubicacion ? TONO_ICONO.emerald : 'bg-slate-50 text-slate-400 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700'}`}
                                >
                                    <MapPin className="h-4 w-4" />
                                </span>
                                <div className="min-w-0 flex-1 text-[13px]">
                                    {ubicacion ? (
                                        <>
                                            <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                                                {nombreLocalidad || 'Ubicación en mapa'}
                                                {ubicacion.direccion_cliente_id && (
                                                    <span className="ml-1.5 font-normal text-slate-500">· dirección del cliente de la venta</span>
                                                )}
                                            </p>
                                            {textoUbicacion && <p className="truncate text-slate-500 dark:text-slate-400">{textoUbicacion}</p>}
                                        </>
                                    ) : (
                                        <p className="text-slate-500 dark:text-slate-400">Sin ubicación en mapa (opcional)</p>
                                    )}
                                </div>
                                {ubicacion && (
                                    <button
                                        type="button"
                                        onClick={() => setUbicacion(null)}
                                        className="text-[13px] font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400"
                                    >
                                        Quitar
                                    </button>
                                )}
                                <button type="button" className={`${BTN_SEC} h-8`} onClick={() => setMostrarModalUbicacion(true)}>
                                    {ubicacion ? 'Cambiar' : 'Elegir en mapa'}
                                </button>
                            </div>
                        </Seccion>

                        <Seccion
                            icono={Receipt}
                            tono="emerald"
                            titulo="Ventas relacionadas"
                            descripcion="Opcional. Los prestables de cada venta se suman a la tabla; al quitar la venta se descuentan."
                        >
                            <DynamicSearchSelect
                                label=""
                                placeholder="Buscar venta por número o cliente…"
                                selectedItem={null}
                                items={ventasResultadosLibres}
                                isLoading={ventasLoading}
                                searchValue={ventasSearch}
                                onSearch={handleSearchVentas}
                                onSelect={handleSelectVenta}
                                onClear={() => {
                                    setVentasSearch('');
                                    setVentasResults([]);
                                }}
                                renderItem={(venta) => (
                                    <div>
                                        <p className="font-medium">
                                            #{venta.id}{' '}
                                            {venta.numero && <span className="font-mono text-[12px] font-normal text-slate-500">{venta.numero}</span>}
                                        </p>
                                        <p className="text-[12px] text-slate-500">{venta.cliente?.nombre}</p>
                                    </div>
                                )}
                                getItemId={(venta) => venta.id}
                                getDisplayValue={(venta) => `#${venta.id}`}
                            />
                            {ventasSeleccionadas.length > 0 && (
                                <ul className="mt-3 divide-y divide-emerald-100 overflow-hidden rounded-lg border border-emerald-200 bg-emerald-50/30 dark:divide-emerald-500/10 dark:border-emerald-500/30 dark:bg-emerald-500/5">
                                    {ventasSeleccionadas.map((venta) => (
                                        <li key={venta.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">#{venta.id}</span>
                                            {venta.numero && <span className="font-mono text-[12px] text-slate-500">{venta.numero}</span>}
                                            <span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300">
                                                {venta.cliente?.nombre}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveVenta(venta.id)}
                                                title="Quitar venta y descontar sus prestables"
                                                className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                                            >
                                                <X className="h-4 w-4" />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Seccion>

                        <Seccion
                            icono={Package}
                            tono="amber"
                            titulo="Prestables"
                            descripcion="Al agregar una canastilla se suman sus embases según la capacidad. El stock mostrado es el vacío (sin líquido), que es lo que se puede prestar."
                        >
                            <PrestablesSelectionTable
                                label=""
                                prestables={prestables}
                                items={prestablesAgregados}
                                almacenes={almacenes}
                                onSelectItem={handleAgregarCanastilla}
                                onDeleteItem={handleEliminarPrestable}
                                onUpdateCantidad={handleCambiarCantidad}
                                onEditAlmacenes={formData.solo_deuda ? undefined : handleEditAlmacenes}
                                soloDeuda={formData.solo_deuda}
                                getStockDisponibleTotal={getStockDisponibleTotal}
                                loading={loadingPrestables}
                                almacen_prestable_id={formData.almacenes_prestables_id}
                                emptyMessage="Busca y agrega canastillas o embases."
                            />
                        </Seccion>
                    </div>

                    {/* ── Columna lateral ── */}
                    <aside className="space-y-4 lg:sticky lg:top-4">
                        <Seccion icono={Truck} tono="blue" titulo="Despacho">
                            <div className="space-y-3">
                                <DynamicSearchSelect
                                    label="Almacén general"
                                    placeholder="Buscar almacén…"
                                    selectedItem={almacenSeleccionado}
                                    items={almacenesFiltered}
                                    isLoading={false}
                                    searchValue={almacenesSearch}
                                    onSearch={setAlmacenesSearch}
                                    onSelect={(a) => {
                                        setAlmacenesSearch('');
                                        actualizar({ almacenes_prestables_id: a.id });
                                    }}
                                    onClear={() => {
                                        setAlmacenesSearch('');
                                        actualizar({ almacenes_prestables_id: undefined });
                                    }}
                                    renderItem={(a) => (
                                        <div>
                                            <p className="font-medium">{a.nombre}</p>
                                            <p className="text-[12px] text-slate-500">{a.es_proveedor ? 'Almacén de proveedor' : 'Almacén propio'}</p>
                                        </div>
                                    )}
                                    getItemId={(a) => a.id}
                                    getDisplayValue={(a) => a.nombre}
                                />
                                <DynamicSearchSelect
                                    label="Chofer"
                                    placeholder="Buscar chofer…"
                                    selectedItem={choferes.find((ch) => ch.id === formData.chofer_id) || null}
                                    items={choferesFiltered}
                                    isLoading={false}
                                    searchValue={choferesSearch}
                                    onSearch={setChoferesSearch}
                                    onSelect={(ch) => {
                                        setChoferesSearch('');
                                        actualizar({ chofer_id: ch.id });
                                    }}
                                    onClear={() => actualizar({ chofer_id: undefined })}
                                    renderItem={(ch) => <p className="font-medium">{ch.nombre}</p>}
                                    getItemId={(ch) => ch.id}
                                    getDisplayValue={(ch) => ch.nombre}
                                />
                                <DynamicSearchSelect
                                    label="Vehículo"
                                    placeholder="Buscar por placa o modelo…"
                                    selectedItem={vehiculoSeleccionado}
                                    items={vehiculosFiltered}
                                    isLoading={false}
                                    searchValue={vehiculosSearch}
                                    onSearch={setVehiculosSearch}
                                    onSelect={(v) => {
                                        setVehiculoSeleccionado(v);
                                        setVehiculosSearch('');
                                        actualizar({ vehiculo_asignado: v.placa });
                                    }}
                                    onClear={() => {
                                        setVehiculoSeleccionado(null);
                                        setVehiculosSearch('');
                                        actualizar({ vehiculo_asignado: '' });
                                    }}
                                    renderItem={(v) => (
                                        <div>
                                            <p className="font-mono font-medium">{v.placa}</p>
                                            <p className="text-[12px] text-slate-500">
                                                {[v.marca, v.modelo, v.anho && `(${v.anho})`].filter(Boolean).join(' ')}
                                            </p>
                                        </div>
                                    )}
                                    getItemId={(v) => v.id}
                                    getDisplayValue={(v) => `${v.placa}${v.marca ? ` · ${[v.marca, v.modelo].filter(Boolean).join(' ')}` : ''}`}
                                />
                            </div>
                        </Seccion>

                        <Seccion icono={CalendarClock} tono="rose" titulo="Plazo y garantía">
                            <div className="space-y-3">
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label htmlFor="f-prestamo" className={LABEL}>
                                            Préstamo *
                                        </label>
                                        <input
                                            id="f-prestamo"
                                            type="date"
                                            required
                                            value={formData.fecha_prestamo}
                                            onChange={(e) => handleFechaPrestamo(e.target.value)}
                                            className={INPUT}
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="f-devolucion" className={LABEL}>
                                            Devolución
                                        </label>
                                        <input
                                            id="f-devolucion"
                                            type="date"
                                            min={formData.fecha_prestamo}
                                            value={formData.fecha_esperada_devolucion}
                                            onChange={(e) => actualizar({ fecha_esperada_devolucion: e.target.value })}
                                            className={INPUT}
                                        />
                                    </div>
                                </div>
                                {plazo !== null && (
                                    <p
                                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-medium ring-1 ring-inset ${
                                            plazo < 0
                                                ? 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30'
                                                : 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30'
                                        }`}
                                    >
                                        <span className={`h-1.5 w-1.5 rounded-full ${plazo < 0 ? 'bg-rose-500' : 'bg-violet-500'}`} />
                                        {plazo < 0 ? 'La devolución es anterior al préstamo' : `Plazo de ${plazo} día${plazo === 1 ? '' : 's'}`}
                                    </p>
                                )}
                                <div>
                                    <label htmlFor="garantia" className={LABEL}>
                                        Garantía
                                    </label>
                                    <div className="relative">
                                        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] text-slate-400">
                                            Bs
                                        </span>
                                        <input
                                            id="garantia"
                                            type="text"
                                            inputMode="decimal"
                                            value={garantiaTexto}
                                            onChange={(e) => {
                                                const val = e.target.value.replace(',', '.');
                                                if (val === '' || /^\d*\.?\d{0,2}$/.test(val)) {
                                                    setGarantiaTexto(val);
                                                    actualizar({ monto_garantia: parseFloat(val) || 0 });
                                                }
                                            }}
                                            onFocus={(e) => e.target.select()}
                                            className={`${INPUT} pl-9 text-right tabular-nums`}
                                            placeholder="0.00"
                                        />
                                    </div>
                                </div>
                            </div>
                        </Seccion>

                        {/* Resumen y acciones */}
                        <div className={`${CARD} overflow-hidden`}>
                            <div className="grid grid-cols-3 gap-px bg-slate-200 dark:bg-slate-800">
                                {[
                                    {
                                        label: 'Canastillas',
                                        valor: resumen.canastillas,
                                        borde: 'border-t-amber-500',
                                        texto: 'text-amber-700 dark:text-amber-300',
                                    },
                                    {
                                        label: 'Embases',
                                        valor: resumen.embases,
                                        borde: 'border-t-violet-500',
                                        texto: 'text-violet-700 dark:text-violet-300',
                                    },
                                    {
                                        label: 'Otros',
                                        valor: resumen.otros,
                                        borde: 'border-t-slate-400',
                                        texto: 'text-slate-900 dark:text-slate-100',
                                    },
                                ].map((d) => (
                                    <div
                                        key={d.label}
                                        className={`border-t-2 bg-white px-3 py-2.5 dark:bg-slate-900 ${d.valor > 0 ? d.borde : 'border-t-transparent'}`}
                                    >
                                        <p className="text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                            {d.label}
                                        </p>
                                        <p
                                            className={`mt-0.5 font-mono text-[15px] font-semibold tracking-tight tabular-nums ${d.valor > 0 ? d.texto : 'text-slate-400 dark:text-slate-500'}`}
                                        >
                                            {d.valor.toLocaleString('es-BO')}
                                        </p>
                                    </div>
                                ))}
                            </div>
                            <div className="space-y-2 px-4 py-3">
                                {error && (
                                    <p className="flex items-start gap-2 rounded-md bg-rose-50 px-3 py-2 text-[13px] text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
                                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                        {error}
                                    </p>
                                )}
                                {formData.solo_deuda && (
                                    <p className="rounded-md bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                                        Solo deuda: no se descuentan vacíos del almacén.
                                    </p>
                                )}
                                {motivoBloqueo && (
                                    <p className="flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-[13px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                                        {motivoBloqueo}
                                    </p>
                                )}
                                <button type="submit" className={BTN_PRI} disabled={loading || prestablesAgregados.length === 0}>
                                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                                    {loading ? 'Creando…' : 'Crear préstamo'}
                                </button>
                                <Link href="/prestamos/eventos" className={`${BTN_SEC} w-full`}>
                                    Cancelar
                                </Link>
                            </div>
                        </div>
                    </aside>
                </div>
            </form>

            <ToastContainer toasts={toasts} onClose={removeToast} />

            <UbicacionMapModal
                isOpen={mostrarModalUbicacion}
                onClose={() => setMostrarModalUbicacion(false)}
                onSelect={handleUbicacionSeleccionada}
                localidades={localidades}
                ubicacionInicial={
                    ubicacion?.latitud && ubicacion?.longitud
                        ? { latitud: ubicacion.latitud, longitud: ubicacion.longitud, observaciones: ubicacion.observaciones ?? undefined }
                        : undefined
                }
                localidadPreseleccionada={ubicacion?.localidad_id}
                mostrarSelectLocalidad={true}
            />

            {mostrarModalImpresion && ultimoPrestamoId && (
                <OutputSelectionModal
                    isOpen={mostrarModalImpresion}
                    onClose={() => {
                        setMostrarModalImpresion(false);
                        window.location.href = '/prestamos/eventos';
                    }}
                    documentoId={ultimoPrestamoId}
                    tipoDocumento="prestamo-evento"
                />
            )}

            {mostrarModalAlmacenes &&
                prestamoItemEnEdicion &&
                (() => {
                    const actual = prestamoItemEnEdicion.prestable;
                    const esCanastilla = actual?.tipo === 'CANASTILLA';
                    const embaseRelacionado = esCanastilla
                        ? prestables.find((p) => p.tipo === 'EMBASES' && Number((p as any).prestable_relacionado_id) === Number(actual?.id))
                        : undefined;
                    const aStock = (stocks?: Prestable['stocks']) =>
                        (stocks || []).map((s) => ({
                            almacenes_prestables_id: Number(s.almacenes_prestables_id),
                            cantidad_disponible: Number(s.cantidad_disponible || 0),
                        }));
                    return (
                        <ModalAlmacenesDetalle
                            isOpen={mostrarModalAlmacenes}
                            onClose={cerrarModalAlmacenes}
                            onSave={handleGuardarAlmacenes}
                            prestableNombre={actual?.nombre || 'Prestable'}
                            cantidadTotal={prestamoItemEnEdicion.cantidad}
                            almacenes={almacenes}
                            stockDisponible={aStock(actual?.stocks)}
                            almacenesActuales={
                                prestamoItemEnEdicion.almacenes?.length
                                    ? prestamoItemEnEdicion.almacenes
                                    : formData.almacenes_prestables_id
                                      ? [{ almacenes_prestables_id: formData.almacenes_prestables_id, cantidad: prestamoItemEnEdicion.cantidad }]
                                      : []
                            }
                            esCanastilla={esCanastilla}
                            capacidadCanastilla={actual?.capacidad || 0}
                            embaseNombre={embaseRelacionado?.nombre || ''}
                            embaseStockDisponible={aStock(embaseRelacionado?.stocks)}
                        />
                    );
                })()}
        </AppLayout>
    );
}
