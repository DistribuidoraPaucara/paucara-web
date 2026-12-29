import type { Prestable } from '@/domain/entities/prestamos';
import prestamoProveedorService from '@/infrastructure/services/prestamo-proveedor.service';
import AppLayout from '@/layouts/app-layout';
import DynamicSearchSelect from '@/presentation/components/form-sections/DynamicSearchSelect';
import PrestablesSelectionTable from '@/presentation/components/form-sections/PrestablesSelectionTable';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import ToastContainer from '@/presentation/components/ui/toast-container';
import { useToast } from '@/presentation/hooks/useToast';
import { usePrestables } from '@/stores/usePrestables';
import { type BreadcrumbItem } from '@/types';
import { Head, Link } from '@inertiajs/react';
import { AlertCircle, ArrowLeft, CalendarClock, Loader2, Package, ShoppingCart, Truck, Warehouse, type LucideIcon } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

/*
 * Préstamo a proveedor: el proveedor nos presta canastillas/embases, normalmente junto con una compra
 * (opcional: los préstamos antiguos pueden no tenerla).
 * Al elegir la compra (GET /api/compras/{id}/detalles) se carga el proveedor y los prestables
 * de sus productos; todo ingresa al almacén destino.
 */

interface Props {
    proveedores: Array<{ id: number; nombre: string; razon_social?: string }>;
    compras: Array<{ id: number; numero: string; proveedor_id: number; proveedor?: { id: number; nombre: string; razon_social?: string } }>;
    almacenes_prestables: Array<{ id: number; nombre: string; es_proveedor?: boolean }>;
    almacenes_proveedor: Array<{ id: number; nombre: string; es_proveedor?: boolean }>;
    almacen_seleccionado_id?: number;
    choferes?: Array<{ id: number; nombre: string }>;
    vehiculos?: Array<{ id: number; placa: string; marca?: string; modelo?: string }>;
}

interface PrestamoItem {
    prestable_id: number;
    cantidad: number;
    almacenes_ids: number[];
    prestable?: Prestable;
    isAutomaticEmbase?: boolean; // cargado automáticamente con una canastilla
    /** Cargado desde la compra: se quita al limpiarla. */
    deCompra?: boolean;
}

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Préstamos', href: '/prestamos/proveedores' },
    { title: 'Nuevo préstamo de proveedor', href: '/prestamos/proveedores/prestamos/crear' },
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

export default function CrearPrestamoProveedor({ proveedores, almacenes_prestables, almacen_seleccionado_id, choferes = [], vehiculos = [] }: Props) {
    const { prestables, loading: loadingPrestables, fetchPrestables } = usePrestables();
    const { toasts, removeToast, error: toastError, warning: toastWarning, success: toastSuccess } = useToast();
    const buscarPrestable = (id: unknown) => prestables.find((p) => Number(p.id) === Number(id));

    const hoy = ymd(new Date());
    const [formData, setFormData] = useState({
        proveedor_id: undefined as number | undefined,
        almacenes_prestables_id: undefined as number | undefined,
        chofer_id: undefined as number | undefined,
        vehiculo_asignado: '',
        compra_id: undefined as number | undefined,
        es_compra: false,
        fecha_prestamo: hoy,
        fecha_esperada_devolucion: sumarDias(hoy, 7),
        monto_garantia: 0,
        referencia: '',
        solo_deuda: false,
    });
    const actualizar = (cambios: Partial<typeof formData>) => setFormData((prev) => ({ ...prev, ...cambios }));
    const [garantiaTexto, setGarantiaTexto] = useState('');

    const [prestablesAgregados, setPrestablesAgregados] = useState<PrestamoItem[]>([]);

    // Compra (búsqueda remota con debounce)
    const [comprasSearch, setComprasSearch] = useState('');
    const [comprasResults, setComprasResults] = useState<any[]>([]);
    const [comprasLoading, setComprasLoading] = useState(false);
    const [compraSeleccionada, setCompraSeleccionada] = useState<any>(null);
    const [cargandoCompra, setCargandoCompra] = useState(false);
    const busquedaRef = useRef<{ timer?: ReturnType<typeof setTimeout>; seq: number }>({ seq: 0 });

    // Búsquedas locales
    const [proveedoresSearch, setProveedoresSearch] = useState('');
    const [almacenesSearch, setAlmacenesSearch] = useState('');
    const [vehiculosSearch, setVehiculosSearch] = useState('');
    const [vehiculoSeleccionado, setVehiculoSeleccionado] = useState<any>(null);
    const [choferesSearch, setChoferesSearch] = useState('');

    const filtrar = <T,>(lista: T[], q: string, campos: (x: T) => (string | undefined | null)[]) => {
        const t = q.trim().toLowerCase();
        return t ? lista.filter((x) => campos(x).some((c) => c?.toLowerCase().includes(t))) : lista;
    };
    const proveedoresFiltered = useMemo(
        () => filtrar(proveedores, proveedoresSearch, (p) => [p.nombre, p.razon_social]),
        [proveedores, proveedoresSearch],
    );
    const almacenesFiltered = useMemo(
        () => filtrar(almacenes_prestables, almacenesSearch, (a) => [a.nombre]),
        [almacenes_prestables, almacenesSearch],
    );
    const vehiculosFiltered = useMemo(() => filtrar(vehiculos, vehiculosSearch, (v) => [v.placa, v.marca, v.modelo]), [vehiculos, vehiculosSearch]);
    const choferesFiltered = useMemo(() => filtrar(choferes, choferesSearch, (c) => [c.nombre]), [choferes, choferesSearch]);
    const proveedorSeleccionado = proveedores.find((p) => p.id === formData.proveedor_id) || null;
    const almacenSeleccionado = almacenes_prestables.find((a) => a.id === formData.almacenes_prestables_id) || null;

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [mostrarModalImpresion, setMostrarModalImpresion] = useState(false);
    const [ultimoPrestamoId, setUltimoPrestamoId] = useState<number | null>(null);

    useEffect(() => {
        fetchPrestables();
    }, [fetchPrestables]);

    // Almacén destino por defecto: "Distribuidora", el indicado por el servidor o el primero de proveedor
    useEffect(() => {
        if (!almacenes_prestables?.length) return;
        const elegido =
            almacenes_prestables.find((a) => a.nombre === 'Distribuidora') ||
            (almacen_seleccionado_id ? almacenes_prestables.find((a) => a.id === almacen_seleccionado_id) : undefined) ||
            almacenes_prestables.find((a) => a.es_proveedor === true);
        if (elegido) actualizar({ almacenes_prestables_id: elegido.id });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [almacenes_prestables, almacen_seleccionado_id]);

    // ?compra_id=… / ?proveedor_id=… / ?prestables=[…] en la URL
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const compraId = params.get('compra_id');
        const proveedorId = params.get('proveedor_id');
        const prestablesParam = params.get('prestables');

        // Prestables del enlace (p. ej. los vacíos que faltaron en la compra): mandan sobre las cantidades de la compra
        let lista: Array<{ prestable_id: number; cantidad: number }> | null = null;
        if (prestablesParam) {
            try {
                lista = JSON.parse(prestablesParam).map((p: any) => ({ prestable_id: Number(p.prestable_id), cantidad: Number(p.cantidad) || 0 }));
            } catch {
                toastError('No se pudieron leer los prestables del enlace');
            }
        }
        const aplicarLista = () => {
            if (!lista) return;
            const cantidades = new Map(lista.map((p) => [p.prestable_id, p.cantidad]));
            setPrestablesAgregados((prev) => {
                const deCompra = prev.filter((i) => cantidades.has(i.prestable_id)).map((i) => ({ ...i, cantidad: cantidades.get(i.prestable_id)! }));
                const faltan = lista!
                    .filter((p) => !deCompra.some((i) => i.prestable_id === p.prestable_id))
                    .map((p) => ({ prestable_id: p.prestable_id, cantidad: p.cantidad, almacenes_ids: [] }));
                return [...deCompra, ...faltan];
            });
        };

        if (compraId) {
            handleSelectCompra({ id: Number(compraId) }).then((ok) => {
                if (ok) toastSuccess('Compra cargada desde el enlace');
                aplicarLista();
            });
        } else {
            if (proveedorId && proveedores.some((p) => p.id === Number(proveedorId))) {
                actualizar({ proveedor_id: Number(proveedorId) });
            }
            aplicarLista();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const getStockDisponibleTotal = (prestable: Prestable) => (prestable.stocks || []).reduce((s, st) => s + Number(st.cantidad_disponible || 0), 0);

    const handleFechaPrestamo = (fecha: string) => {
        actualizar({ fecha_prestamo: fecha, fecha_esperada_devolucion: fecha ? sumarDias(fecha, 7) : formData.fecha_esperada_devolucion });
    };

    /* ── Compra ── */
    const handleSearchCompras = (query: string) => {
        setComprasSearch(query);
        const ref = busquedaRef.current;
        clearTimeout(ref.timer);
        if (!query.trim()) {
            ref.seq++;
            setComprasResults([]);
            setComprasLoading(false);
            return;
        }
        setComprasLoading(true);
        ref.timer = setTimeout(async () => {
            const seq = ++ref.seq;
            try {
                const response = await fetch(`/api/compras/con-prestables/search?q=${encodeURIComponent(query)}`, {
                    headers: { Accept: 'application/json' },
                });
                const data = await response.json();
                if (seq === ref.seq) setComprasResults(data.data || []);
            } catch {
                if (seq === ref.seq) setComprasResults([]);
            } finally {
                if (seq === ref.seq) setComprasLoading(false);
            }
        }, 300);
    };

    const handleSelectCompra = async (compra: any): Promise<boolean> => {
        setComprasSearch('');
        setComprasResults([]);
        setCargandoCompra(true);
        try {
            const response = await fetch(`/api/compras/${compra.id}/detalles`, { headers: { Accept: 'application/json' } });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            const compraData = data.data || data;

            // Canastilla × cantidad comprada y sus embases × cantidad × capacidad, agrupados por prestable
            const porPrestable = new Map<number, PrestamoItem>();
            const sumar = (id: number, cantidad: number, prestable: Prestable, automatico: boolean) => {
                const actual = porPrestable.get(id);
                if (actual) actual.cantidad += cantidad;
                else
                    porPrestable.set(id, {
                        prestable_id: id,
                        cantidad,
                        almacenes_ids: [],
                        prestable,
                        isAutomaticEmbase: automatico || undefined,
                        deCompra: true,
                    });
            };
            (compraData.detalles || []).forEach((detalle: any) => {
                const cantidad = Number(detalle.cantidad) || 0;
                const lista: any[] = Array.isArray(detalle.producto?.prestables) ? detalle.producto.prestables : [];
                const canastilla = lista.find((p) => p.tipo === 'CANASTILLA');
                if (!canastilla || cantidad <= 0) return;
                const canastillaId = Number(canastilla.id || canastilla.prestable_id);
                // El prestable del catálogo trae la relación canastilla → embase
                const canastillaCat = buscarPrestable(canastillaId) ?? canastilla;
                sumar(canastillaId, cantidad, canastillaCat, false);
                lista
                    .filter((p) => p.tipo === 'EMBASES')
                    .forEach((embase) => {
                        const embaseId = Number(embase.id || embase.prestable_id);
                        sumar(embaseId, cantidad * (Number(canastillaCat.capacidad) || 0), buscarPrestable(embaseId) ?? embase, true);
                    });
            });
            const nuevos = [...porPrestable.values()];

            setCompraSeleccionada({ ...compra, ...compraData, id: compra.id });
            actualizar({ compra_id: Number(compra.id), proveedor_id: compraData.proveedor_id });
            // La compra reemplaza los prestables cargados
            setPrestablesAgregados(nuevos);
            if (nuevos.length > 0) toastSuccess(`Se cargaron ${nuevos.length} prestables desde la compra`);
            else toastWarning('La compra no tiene productos con prestables; agrégalos a mano');
            return true;
        } catch {
            toastError('No se pudieron cargar los detalles de la compra');
            return false;
        } finally {
            setCargandoCompra(false);
        }
    };

    const limpiarCompra = () => {
        setCompraSeleccionada(null);
        setComprasSearch('');
        setPrestablesAgregados((prev) => prev.filter((p) => !p.deCompra));
        actualizar({ compra_id: undefined, proveedor_id: undefined });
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
            return prev.map((item, idx) => {
                if (idx === itemIndex) return { ...item, cantidad: nueva };
                // Al cambiar una canastilla se recalculan solo sus embases automáticos
                if (
                    prestable?.tipo === 'CANASTILLA' &&
                    item.isAutomaticEmbase === true &&
                    Number((buscarPrestable(item.prestable_id) ?? (item.prestable as any))?.prestable_relacionado_id) === Number(prestable.id)
                ) {
                    return { ...item, cantidad: nueva * (prestable.capacidad || 0) };
                }
                return item;
            });
        });
    };

    const handleAgregarCanastilla = (prestable: Prestable) => {
        const nuevos: PrestamoItem[] = [{ prestable_id: Number(prestable.id), cantidad: 1, almacenes_ids: [], prestable }];
        if (prestable.tipo === 'CANASTILLA') {
            // Se reciben del proveedor: los embases se agregan aunque no tengamos stock
            prestables
                .filter((p) => p.activo && p.tipo === 'EMBASES' && Number((p as any).prestable_relacionado_id) === Number(prestable.id))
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

    /* ── Enviar ── */
    const fallar = (msg: string) => {
        setError(msg);
        toastError(msg);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!formData.proveedor_id) return fallar('Elige el proveedor');
        if (!formData.almacenes_prestables_id) return fallar('Elige el almacén donde se recibirán los prestables');
        if (prestablesAgregados.length === 0) return fallar('Agrega al menos un prestable');
        if (prestablesAgregados.some((i) => !(i.cantidad > 0))) return fallar('Hay prestables con cantidad 0');
        const dias = diasEntre(formData.fecha_prestamo, formData.fecha_esperada_devolucion);
        if (dias !== null && dias < 0) return fallar('La fecha de devolución no puede ser anterior al préstamo');

        setLoading(true);
        try {
            const payload = {
                proveedor_id: formData.proveedor_id,
                almacenes_prestables_id: formData.almacenes_prestables_id,
                chofer_id: formData.chofer_id || null,
                vehiculo_asignado: formData.vehiculo_asignado || null,
                es_compra: formData.es_compra,
                compra_id: formData.compra_id,
                fecha_prestamo: formData.fecha_prestamo,
                fecha_esperada_devolucion: formData.fecha_esperada_devolucion,
                monto_garantia: formData.monto_garantia,
                referencia: formData.referencia.trim() || null,
                solo_deuda: formData.solo_deuda,
                observaciones: '',
                detalles: prestablesAgregados.map((item) => ({ prestable_id: item.prestable_id, cantidad: item.cantidad })),
            };

            const response = await prestamoProveedorService.crear(payload);
            if (response?.id) {
                toastSuccess('Préstamo de proveedor registrado');
                setUltimoPrestamoId(Number(response.id));
                setMostrarModalImpresion(true);
            } else {
                window.location.href = '/prestamos/proveedores';
            }
        } catch (err: any) {
            const data = err.response?.data;
            fallar(
                data?.message ||
                    data?.error ||
                    (data?.errors ? (Object.values(data.errors).flat() as string[]).join(' · ') : null) ||
                    err.message ||
                    'No se pudo registrar el préstamo',
            );
        } finally {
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
    const motivoBloqueo = !formData.proveedor_id
        ? 'Falta elegir el proveedor.'
        : !formData.almacenes_prestables_id
          ? 'Falta el almacén destino.'
          : prestablesAgregados.length === 0
            ? 'Agrega al menos un prestable.'
            : plazo !== null && plazo < 0
              ? 'Corrige la fecha de devolución.'
              : null;
    const proveedorCompra = compraSeleccionada?.proveedor_id ? Number(compraSeleccionada.proveedor_id) : undefined;
    const proveedorDistinto = !!proveedorCompra && !!formData.proveedor_id && proveedorCompra !== formData.proveedor_id;

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Nuevo préstamo de proveedor" />
            <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-4 bg-slate-50/60 p-4 md:p-6 dark:bg-slate-950">
                {/* Encabezado */}
                <div className="flex flex-wrap items-center gap-3">
                    <Link
                        href="/prestamos/proveedores"
                        title="Volver a préstamos de proveedores"
                        className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </Link>
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm dark:bg-blue-500">
                        <Truck className="h-5 w-5" />
                    </span>
                    <div>
                        <p className="text-[11px] font-medium tracking-wider text-blue-600 uppercase dark:text-blue-400">Préstamos</p>
                        <h1 className="text-lg leading-tight font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                            Nuevo préstamo de proveedor
                        </h1>
                    </div>
                    {formData.compra_id && (
                        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[12px] font-medium text-emerald-700 ring-1 ring-emerald-200 ring-inset dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30">
                            <ShoppingCart className="h-3.5 w-3.5" />
                            Con compra #{formData.compra_id}
                        </span>
                    )}
                </div>

                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                    {/* ── Columna principal ── */}
                    <div className="min-w-0 space-y-4">
                        <Seccion
                            icono={ShoppingCart}
                            tono="emerald"
                            titulo="Compra y proveedor"
                            descripcion="Si eliges la compra se completan el proveedor y sus prestables; sin compra, cárgalos a mano."
                        >
                            <div className="grid gap-3 md:grid-cols-2">
                                <DynamicSearchSelect
                                    label="Compra (opcional)"
                                    placeholder="Buscar por número o proveedor…"
                                    selectedItem={compraSeleccionada}
                                    items={comprasResults}
                                    isLoading={comprasLoading || cargandoCompra}
                                    searchValue={comprasSearch}
                                    onSearch={handleSearchCompras}
                                    onSelect={handleSelectCompra}
                                    onClear={limpiarCompra}
                                    renderItem={(compra) => (
                                        <div>
                                            <p className="font-medium">
                                                #{compra.id}{' '}
                                                {compra.numero && (
                                                    <span className="font-mono text-[12px] font-normal text-slate-500">{compra.numero}</span>
                                                )}
                                            </p>
                                            <p className="text-[12px] text-slate-500">{compra.proveedor?.nombre}</p>
                                        </div>
                                    )}
                                    getItemId={(compra) => compra.id}
                                    getDisplayValue={(compra) => `#${compra.id}${compra.numero ? ` · ${compra.numero}` : ''}`}
                                />
                                <DynamicSearchSelect
                                    label="Proveedor *"
                                    placeholder="Buscar proveedor…"
                                    selectedItem={proveedorSeleccionado}
                                    items={proveedoresFiltered}
                                    isLoading={false}
                                    searchValue={proveedoresSearch}
                                    onSearch={setProveedoresSearch}
                                    onSelect={(p) => {
                                        setProveedoresSearch('');
                                        actualizar({ proveedor_id: p.id });
                                    }}
                                    onClear={() => {
                                        setProveedoresSearch('');
                                        actualizar({ proveedor_id: undefined });
                                    }}
                                    renderItem={(p) => (
                                        <div>
                                            <p className="font-medium">{p.nombre}</p>
                                            {p.razon_social && <p className="text-[12px] text-slate-500">{p.razon_social}</p>}
                                        </div>
                                    )}
                                    getItemId={(p) => p.id}
                                    getDisplayValue={(p) => p.nombre}
                                />
                                <div>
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
                                        Márcalo si estos vacíos ya están contados en el stock. Sube la deuda con el proveedor sin sumar vacíos al
                                        almacén.
                                    </span>
                                </span>
                            </label>
                            {proveedorDistinto && (
                                <p className="mt-3 flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-[13px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                                    El proveedor elegido no es el de la compra #{formData.compra_id}. Revisa que sea correcto.
                                </p>
                            )}
                        </Seccion>

                        <Seccion
                            icono={Package}
                            tono="amber"
                            titulo="Prestables que se reciben"
                            descripcion="Al agregar una canastilla se suman sus embases según la capacidad."
                        >
                            <PrestablesSelectionTable
                                label=""
                                prestables={prestables}
                                items={prestablesAgregados}
                                onSelectItem={handleAgregarCanastilla}
                                onDeleteItem={handleEliminarPrestable}
                                onUpdateCantidad={handleCambiarCantidad}
                                getStockDisponibleTotal={getStockDisponibleTotal}
                                loading={loadingPrestables}
                                almacen_prestable_id={formData.almacenes_prestables_id}
                                esPrestamoProveedor={true}
                                soloDeuda={formData.solo_deuda}
                                emptyMessage="Elige una compra o agrega canastillas y embases."
                            />
                        </Seccion>
                    </div>

                    {/* ── Columna lateral ── */}
                    <aside className="space-y-4 lg:sticky lg:top-4">
                        <Seccion icono={Warehouse} tono="blue" titulo="Recepción">
                            <div className="space-y-3">
                                <DynamicSearchSelect
                                    label="Almacén destino *"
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
                                            {(v.marca || v.modelo) && (
                                                <p className="text-[12px] text-slate-500">{[v.marca, v.modelo].filter(Boolean).join(' ')}</p>
                                            )}
                                        </div>
                                    )}
                                    getItemId={(v) => v.id}
                                    getDisplayValue={(v) => `${v.placa}${v.marca ? ` · ${[v.marca, v.modelo].filter(Boolean).join(' ')}` : ''}`}
                                />
                            </div>
                        </Seccion>

                        <Seccion icono={CalendarClock} tono="violet" titulo="Plazo y garantía">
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
                                            Devolución *
                                        </label>
                                        <input
                                            id="f-devolucion"
                                            type="date"
                                            required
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
                                {almacenSeleccionado && prestablesAgregados.length > 0 && (
                                    <p className="flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                                        <Warehouse className="h-4 w-4 shrink-0" />
                                        <span>
                                            {formData.solo_deuda ? 'Solo deuda, sin sumar vacíos a' : 'Ingresan a'}{' '}
                                            <span className="font-semibold">{almacenSeleccionado.nombre}</span>
                                        </span>
                                    </p>
                                )}
                                {error && (
                                    <p className="flex items-start gap-2 rounded-md bg-rose-50 px-3 py-2 text-[13px] text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
                                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                        {error}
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
                                    {loading ? 'Registrando…' : 'Registrar préstamo'}
                                </button>
                                <Link href="/prestamos/proveedores" className={`${BTN_SEC} w-full`}>
                                    Cancelar
                                </Link>
                            </div>
                        </div>
                    </aside>
                </div>
            </form>

            <ToastContainer toasts={toasts} onClose={removeToast} />

            <OutputSelectionModal
                isOpen={mostrarModalImpresion && ultimoPrestamoId !== null}
                onClose={() => {
                    setMostrarModalImpresion(false);
                    setUltimoPrestamoId(null);
                    setTimeout(() => (window.location.href = '/prestamos/proveedores'), 300);
                }}
                documentoId={ultimoPrestamoId || 0}
                tipoDocumento="prestamo-proveedor"
            />
        </AppLayout>
    );
}
