import type { Prestable } from '@/domain/entities/prestamos';
import prestamoClienteService from '@/infrastructure/services/prestamo-cliente.service';
import AppLayout from '@/layouts/app-layout';
import DynamicSearchSelect from '@/presentation/components/form-sections/DynamicSearchSelect';
import PrestablesSelectionTable from '@/presentation/components/form-sections/PrestablesSelectionTable';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import ModalAlmacenesDetalle from '@/presentation/components/modales/ModalAlmacenesDetalle';
import ToastContainer from '@/presentation/components/ui/toast-container';
import { useToast } from '@/presentation/hooks/useToast';
import { type BreadcrumbItem } from '@/types';
import { Head, Link } from '@inertiajs/react';
import { AlertCircle, ArrowLeft, Loader2, MapPin } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { UbicacionMapModal } from './components/UbicacionMapModal';

/*
 * Al elegir una venta se consulta GET /api/ventas/{id} (VentaController::show) y se cargan:
 *  - cliente (id, nombre, telefono…) y su dirección (direccion_cliente o la principal del cliente)
 *  - los prestables de cada producto: la CANASTILLA × cantidad y sus EMBASES × cantidad × capacidad
 */

interface Props {
    clientes: Array<{ id: number; nombre: string; razon_social?: string; telefono?: string | null }>;
    choferes: Array<{ id: number; nombre: string }>;
    almacenes: Array<{ id: number; nombre: string; es_proveedor?: boolean }>;
    vehiculos: Array<{ id: number; placa: string; marca?: string; modelo?: string }>;
    ventas: Array<{ id: number; numero: string; cliente_id: number; cliente?: { id: number; nombre: string; razon_social?: string } }>;
    prestables: Prestable[];
    localidades: Array<{ id: number; nombre: string }>;
}

interface PrestamoItem {
    prestable_id: number;
    cantidad: number;
    almacenes_ids: number[]; // formato antiguo (compatibilidad)
    almacenes?: Array<{ almacenes_prestables_id: number; cantidad: number }>;
    prestable?: Prestable;
    isAutomaticEmbase?: boolean;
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
    { title: 'Préstamos', href: '/prestamos/clientes' },
    { title: 'Nuevo préstamo a cliente', href: '/prestamos/clientes/crear' },
];

/* ── Tokens ─────────────────────────────────────────────────────── */
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const LABEL = 'mb-1 block text-[13px] font-medium text-slate-600 dark:text-slate-300';
const INPUT =
    'h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm! text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:[color-scheme:dark]';
const BTN_SEC =
    'inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const BTN_PRI =
    'inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300';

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

function Seccion({ titulo, descripcion, children, accion }: { titulo: string; descripcion?: string; children: ReactNode; accion?: ReactNode }) {
    return (
        <section className={CARD}>
            <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{titulo}</h2>
                    {descripcion && <p className="text-[13px] text-slate-500 dark:text-slate-400">{descripcion}</p>}
                </div>
                {accion}
            </header>
            <div className="p-4">{children}</div>
        </section>
    );
}

export default function CrearPrestamoCliente({ clientes, choferes, almacenes, vehiculos, prestables, localidades }: Props) {
    const { toasts, removeToast, error: toastError, warning: toastWarning, success: toastSuccess } = useToast();

    const hoy = ymd(new Date());
    const [formData, setFormData] = useState({
        cliente_id: undefined as number | undefined,
        almacenes_prestables_id: undefined as number | undefined,
        chofer_id: undefined as number | undefined,
        vehiculo_id: undefined as number | undefined,
        telefono_cliente_1: '',
        telefono_cliente_2: '',
        direccion_cliente_id: undefined as number | undefined,
        tipo_prestamo: 'canastillas_embases' as 'canastillas' | 'embases' | 'canastillas_embases',
        es_venta: false,
        venta_id: undefined as number | undefined,
        es_evento: false,
        fecha_prestamo: hoy,
        fecha_esperada_devolucion: sumarDias(hoy, 7),
        monto_garantia: 0,
    });
    const [garantiaTexto, setGarantiaTexto] = useState('');
    const actualizar = (cambios: Partial<typeof formData>) => setFormData((prev) => ({ ...prev, ...cambios }));

    const [prestablesAgregados, setPrestablesAgregados] = useState<PrestamoItem[]>([]);

    // Venta (búsqueda remota con debounce)
    const [ventasSearch, setVentasSearch] = useState('');
    const [ventasResults, setVentasResults] = useState<any[]>([]);
    const [ventasLoading, setVentasLoading] = useState(false);
    const [ventaSeleccionada, setVentaSeleccionada] = useState<any>(null);
    const busquedaVentaRef = useRef<{ timer?: ReturnType<typeof setTimeout>; seq: number }>({ seq: 0 });
    const [canastillasUsadasEnVenta, setCanastillasUsadasEnVenta] = useState<Map<number, number>>(new Map());

    // Búsquedas locales
    const [clientesSearch, setClientesSearch] = useState('');
    const [clienteSeleccionado, setClienteSeleccionado] = useState<any>(null);
    const [almacenesSearch, setAlmacenesSearch] = useState('');
    const [almacenSeleccionado, setAlmacenSeleccionado] = useState<any>(null);
    const [vehiculosSearch, setVehiculosSearch] = useState('');
    const [vehiculoSeleccionado, setVehiculoSeleccionado] = useState<any>(null);
    const [choferesSearch, setChoferesSearch] = useState('');

    const filtrar = <T,>(lista: T[], q: string, campos: (x: T) => (string | undefined | null)[]) => {
        const t = q.trim().toLowerCase();
        return t ? lista.filter((x) => campos(x).some((c) => c?.toLowerCase().includes(t))) : lista;
    };
    const clientesFiltered = useMemo(() => filtrar(clientes, clientesSearch, (c) => [c.nombre, c.razon_social, c.telefono]), [clientes, clientesSearch]);
    const almacenesFiltered = useMemo(() => filtrar(almacenes, almacenesSearch, (a) => [a.nombre]), [almacenes, almacenesSearch]);
    const vehiculosFiltered = useMemo(() => filtrar(vehiculos, vehiculosSearch, (v) => [v.placa, v.marca, v.modelo]), [vehiculos, vehiculosSearch]);
    const choferesFiltered = useMemo(() => filtrar(choferes, choferesSearch, (c) => [c.nombre]), [choferes, choferesSearch]);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [mostrarModalImpresion, setMostrarModalImpresion] = useState(false);
    const [ultimoPrestamoId, setUltimoPrestamoId] = useState<number | null>(null);

    const [mostrarModalAlmacenes, setMostrarModalAlmacenes] = useState(false);
    const [prestamoItemEnEdicion, setPrestamoItemEnEdicion] = useState<PrestamoItem | null>(null);
    const [indexEnEdicion, setIndexEnEdicion] = useState<number | null>(null);

    const [mostrarModalUbicacion, setMostrarModalUbicacion] = useState(false);
    const [ubicacion, setUbicacion] = useState<Ubicacion | null>(null);

    // Preseleccionar el primer almacén propio (no proveedor)
    useEffect(() => {
        const propio = almacenes.find((a) => !a.es_proveedor);
        if (propio) {
            setAlmacenSeleccionado(propio);
            actualizar({ almacenes_prestables_id: propio.id });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [almacenes]);

    // ?venta_id=… en la URL: cargar esa venta al abrir
    useEffect(() => {
        const ventaId = new URLSearchParams(window.location.search).get('venta_id');
        if (!ventaId) return;
        handleSelectVenta({ id: Number(ventaId) }).then((ok) => ok && toastSuccess('Venta cargada desde el enlace'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const obtenerTelefonoCliente = (clienteId?: number) => (clientes.find((c) => c.id === clienteId)?.telefono || '').trim();

    const getStockDisponibleTotal = (prestable: Prestable) => (prestable.stocks || []).reduce((s, st) => s + Number(st.cantidad_disponible || 0), 0);

    const handleFechaPrestamo = (fecha: string) => {
        actualizar({ fecha_prestamo: fecha, fecha_esperada_devolucion: fecha ? sumarDias(fecha, 7) : formData.fecha_esperada_devolucion });
    };

    /* ── Venta ── */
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
                const response = await fetch(`/api/ventas/con-prestables/search?q=${encodeURIComponent(query)}`, { headers: { Accept: 'application/json' } });
                const data = await response.json();
                if (seq === ref.seq) setVentasResults(data.data || []);
            } catch {
                if (seq === ref.seq) setVentasResults([]);
            } finally {
                if (seq === ref.seq) setVentasLoading(false);
            }
        }, 300);
    };

    const handleSelectVenta = async (venta: any): Promise<boolean> => {
        setVentaSeleccionada(venta);
        setVentasSearch('');
        setVentasResults([]);
        try {
            const response = await fetch(`/api/ventas/${venta.id}`, { headers: { Accept: 'application/json' } });
            const data = await response.json();
            const ventaData = data.data || data;
            const clienteId = ventaData.cliente_id;
            const telefonoCliente = (ventaData?.cliente?.telefono || '').trim() || obtenerTelefonoCliente(clienteId);

            // Dirección de la venta, o la principal del cliente si la venta no tiene
            let dir = ventaData.direccion_cliente;
            if (!dir && Array.isArray(ventaData.cliente?.direcciones)) dir = ventaData.cliente.direcciones.find((d: any) => d.es_principal);
            if (dir) {
                const localidadId = dir.localidad_id || dir.localidad?.id;
                if (localidadId) {
                    setUbicacion({
                        localidad_id: localidadId,
                        direccion: dir.observaciones || '',
                        observaciones: dir.observaciones,
                        latitud: dir.latitud,
                        longitud: dir.longitud,
                        direccion_cliente_id: dir.id,
                        es_ubicacion_manual: false,
                    });
                }
            }

            // Prestables de los productos: canastilla × cantidad y sus embases × cantidad × capacidad
            const nuevos: PrestamoItem[] = [];
            const canastillasUsadas = new Map<number, number>();
            (ventaData.detalles || []).forEach((detalle: any) => {
                const producto = detalle.producto;
                const cantidad = detalle.cantidad || 0;
                const lista: any[] = Array.isArray(producto?.prestables) ? producto.prestables : [];
                if (!lista.length || cantidad <= 0) return;
                const canastilla = lista.find((p) => p.tipo === 'CANASTILLA');
                if (!canastilla) return;
                const canastillaId = Number(canastilla.id || canastilla.prestable_id);
                const capacidad = canastilla.capacidad || 0;
                canastillasUsadas.set(canastillaId, (canastillasUsadas.get(canastillaId) || 0) + cantidad);
                nuevos.push({ prestable_id: canastillaId, cantidad, almacenes_ids: [], prestable: canastilla });
                lista
                    .filter((p) => p.tipo === 'EMBASES')
                    .forEach((embase) =>
                        nuevos.push({
                            prestable_id: Number(embase.id || embase.prestable_id),
                            cantidad: cantidad * capacidad,
                            almacenes_ids: [],
                            prestable: embase,
                            isAutomaticEmbase: true,
                        }),
                    );
            });

            setVentaSeleccionada(ventaData);
            setCanastillasUsadasEnVenta(canastillasUsadas);
            setFormData((prev) => ({
                ...prev,
                venta_id: venta.id,
                cliente_id: clienteId,
                telefono_cliente_1: telefonoCliente,
                direccion_cliente_id: ventaData.direccion_cliente_id,
                almacenes_prestables_id: prev.almacenes_prestables_id || almacenSeleccionado?.id,
            }));
            setClienteSeleccionado(clientes.find((c) => c.id === clienteId) || ventaData.cliente || null);

            if (nuevos.length > 0) {
                setPrestablesAgregados((prev) => [...prev, ...nuevos]);
                toastSuccess(`Se agregaron ${nuevos.length} prestables desde la venta`);
            }
            return true;
        } catch {
            toastError('No se pudieron cargar los datos de la venta');
            return false;
        }
    };

    const limpiarVenta = () => {
        setVentaSeleccionada(null);
        setVentasSearch('');
        setCanastillasUsadasEnVenta(new Map());
        actualizar({ venta_id: undefined, direccion_cliente_id: undefined });
    };

    const handleSelectCliente = (cliente: any) => {
        setClienteSeleccionado(cliente);
        setClientesSearch('');
        setFormData((prev) => ({
            ...prev,
            cliente_id: cliente.id,
            telefono_cliente_1: obtenerTelefonoCliente(cliente.id) || prev.telefono_cliente_1,
        }));
    };

    /* ── Ubicación ── */
    const handleUbicacionSeleccionada = (u: { latitud: number; longitud: number; localidad_id?: number; direccion?: string; es_ubicacion_manual?: boolean }) => {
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
                ? [prestable_id, ...prestables.filter((p) => p.tipo === 'EMBASES' && (p as any).prestable_relacionado_id === prestable_id).map((e) => Number(e.id))]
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
                // Al cambiar una canastilla se recalculan solo sus embases automáticos
                if (prestable?.tipo === 'CANASTILLA' && item.isAutomaticEmbase === true && (item.prestable as any)?.prestable_relacionado_id === prestable.id) {
                    return conCantidad(item, nueva * (prestable.capacidad || 0));
                }
                return item;
            });
        });
    };

    const handleEditAlmacenes = async (item: PrestamoItem, index: number) => {
        let paraEditar = item;
        try {
            // Refrescar stock del servidor antes de repartir
            const response = await fetch(`/api/prestables/${item.prestable_id}`, { headers: { Accept: 'application/json' } });
            if (response.ok) {
                const data = await response.json();
                paraEditar = { ...item, prestable: data.data || data };
            } else {
                toastWarning('No se pudo refrescar el stock; se usan los datos cargados');
            }
        } catch {
            toastWarning('No se pudo refrescar el stock; se usan los datos cargados');
        }
        setPrestamoItemEnEdicion(paraEditar);
        setIndexEnEdicion(index);
        setMostrarModalAlmacenes(true);
    };

    const handleAgregarCanastilla = (prestable: Prestable) => {
        const almId = formData.almacenes_prestables_id;
        const nuevos: PrestamoItem[] = [
            {
                prestable_id: Number(prestable.id),
                cantidad: 1,
                almacenes_ids: almId ? [almId] : [],
                almacenes: almId ? [{ almacenes_prestables_id: almId, cantidad: 1 }] : undefined,
                prestable,
            },
        ];
        if (prestable.tipo === 'CANASTILLA') {
            prestables
                .filter((p) => p.tipo === 'EMBASES' && (p as any).prestable_relacionado_id === Number(prestable.id) && getStockDisponibleTotal(p) > 0)
                .forEach((embase) => {
                    const cant = prestable.capacidad || 0;
                    nuevos.push({
                        prestable_id: Number(embase.id),
                        cantidad: cant,
                        almacenes_ids: almId ? [almId] : [],
                        almacenes: almId ? [{ almacenes_prestables_id: almId, cantidad: cant }] : undefined,
                        prestable: embase,
                        isAutomaticEmbase: true,
                    });
                });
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

        if (!formData.cliente_id) return fallar('Selecciona un cliente');
        if (formData.es_venta && !formData.venta_id) return fallar('Selecciona una venta');
        if (prestablesAgregados.length === 0) return fallar('Agrega al menos un prestable');

        for (const item of prestablesAgregados) {
            const prestable = prestables.find((p) => Number(p.id) === item.prestable_id);
            if (!prestable) continue;
            const almacenesAUsar =
                item.almacenes && item.almacenes.length > 0
                    ? item.almacenes
                    : formData.almacenes_prestables_id
                      ? [{ almacenes_prestables_id: formData.almacenes_prestables_id, cantidad: item.cantidad }]
                      : [];
            if (almacenesAUsar.length === 0) return fallar(`${prestable.nombre}: elige un almacén (general o en la fila)`);

            let suma = 0;
            for (const a of almacenesAUsar) {
                const stock = prestable.stocks?.find((s) => Number(s.almacenes_prestables_id) === a.almacenes_prestables_id);
                const disponible = stock ? Number(stock.cantidad_disponible || 0) : 0;
                if (a.cantidad > disponible) {
                    const nombre = almacenes.find((x) => x.id === a.almacenes_prestables_id)?.nombre || `Almacén #${a.almacenes_prestables_id}`;
                    return fallar(`${prestable.nombre} en ${nombre}: stock insuficiente (disponible ${disponible}, solicitado ${a.cantidad})`);
                }
                suma += a.cantidad;
            }
            if (suma !== item.cantidad) return fallar(`${prestable.nombre}: el reparto entre almacenes (${suma}) no coincide con la cantidad (${item.cantidad})`);
        }

        setLoading(true);
        try {
            const payload: any = {
                cliente_id: formData.cliente_id,
                almacenes_prestables_id: formData.almacenes_prestables_id,
                chofer_id: formData.chofer_id,
                vehiculo_id: formData.vehiculo_id,
                telefono_cliente_1: formData.telefono_cliente_1.trim() || undefined,
                telefono_cliente_2: formData.telefono_cliente_2.trim() || undefined,
                tipo_prestamo: formData.tipo_prestamo,
                es_venta: formData.es_venta,
                venta_id: formData.venta_id,
                es_evento: formData.es_evento,
                fecha_prestamo: formData.fecha_prestamo,
                fecha_esperada_devolucion: formData.fecha_esperada_devolucion,
                monto_garantia: formData.monto_garantia,
                observaciones: '',
                detalles: prestablesAgregados.map((item) => {
                    const d: any = { prestable_id: item.prestable_id, cantidad: item.cantidad };
                    if (item.almacenes && item.almacenes.length > 0) d.almacenes = item.almacenes;
                    else if (item.almacenes_ids && item.almacenes_ids.length > 0) d.almacenes_ids = item.almacenes_ids;
                    return d;
                }),
            };

            if (ubicacion && (ubicacion.localidad_id || ubicacion.observaciones || ubicacion.latitud)) {
                payload.ubicacion = {
                    localidad_id: ubicacion.localidad_id || undefined,
                    direccion: ubicacion.observaciones || undefined,
                    es_ubicacion_manual: ubicacion.es_ubicacion_manual ?? false,
                    direccion_cliente_id: ubicacion.direccion_cliente_id || undefined,
                    observaciones: ubicacion.observaciones || undefined,
                    latitud: ubicacion.latitud || undefined,
                    longitud: ubicacion.longitud || undefined,
                };
            }

            const response = await prestamoClienteService.crear(payload);
            if (response?.id) {
                toastSuccess('Préstamo creado');
                setUltimoPrestamoId(Number(response.id));
                setMostrarModalImpresion(true);
                setLoading(false);
            } else {
                window.location.href = '/prestamos/clientes';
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
    const motivoBloqueo = !formData.cliente_id ? 'Falta elegir el cliente.' : prestablesAgregados.length === 0 ? 'Agrega al menos un prestable.' : null;
    const nombreLocalidad = ubicacion?.localidad_id ? localidades.find((l) => l.id === ubicacion.localidad_id)?.nombre : null;

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Nuevo préstamo a cliente" />
            <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-4 bg-slate-50/60 p-4 md:p-6 dark:bg-slate-950">
                {/* Encabezado */}
                <div className="flex items-center gap-2">
                    <Link
                        href="/prestamos/clientes"
                        title="Volver a préstamos a clientes"
                        className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </Link>
                    <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">Nuevo préstamo a cliente</h1>
                </div>

                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                    {/* ── Columna principal ── */}
                    <div className="min-w-0 space-y-4">
                        <Seccion titulo="Cliente" descripcion="Si eliges una venta se completan el cliente, la ubicación y los prestables.">
                            <div className="grid gap-3 md:grid-cols-2">
                                <DynamicSearchSelect
                                    label="Venta (opcional)"
                                    placeholder="Buscar por número o cliente…"
                                    selectedItem={ventaSeleccionada}
                                    items={ventasResults}
                                    isLoading={ventasLoading}
                                    searchValue={ventasSearch}
                                    onSearch={handleSearchVentas}
                                    onSelect={handleSelectVenta}
                                    onClear={limpiarVenta}
                                    renderItem={(venta) => (
                                        <div>
                                            <p className="font-medium">
                                                #{venta.id} {venta.numero && <span className="font-mono text-[12px] font-normal text-slate-500">{venta.numero}</span>}
                                            </p>
                                            <p className="text-[12px] text-slate-500">{venta.cliente?.nombre}</p>
                                        </div>
                                    )}
                                    getItemId={(venta) => venta.id}
                                    getDisplayValue={(venta) => `#${venta.id}${venta.cliente?.nombre ? ` · ${venta.cliente.nombre}` : ''}`}
                                />
                                <DynamicSearchSelect
                                    label="Cliente *"
                                    placeholder="Buscar por nombre, razón social o teléfono…"
                                    selectedItem={clienteSeleccionado}
                                    items={clientesFiltered}
                                    isLoading={false}
                                    searchValue={clientesSearch}
                                    onSearch={setClientesSearch}
                                    onSelect={handleSelectCliente}
                                    onClear={() => {
                                        setClienteSeleccionado(null);
                                        setClientesSearch('');
                                        actualizar({ cliente_id: undefined });
                                    }}
                                    renderItem={(cliente) => (
                                        <div>
                                            <p className="font-medium">{cliente.nombre}</p>
                                            {(cliente.razon_social || cliente.telefono) && (
                                                <p className="text-[12px] text-slate-500">{[cliente.razon_social, cliente.telefono].filter(Boolean).join(' · ')}</p>
                                            )}
                                        </div>
                                    )}
                                    getItemId={(cliente) => cliente.id}
                                    getDisplayValue={(cliente) => cliente.nombre}
                                />
                                <div>
                                    <label htmlFor="tel1" className={LABEL}>
                                        Teléfono 1
                                    </label>
                                    <input
                                        id="tel1"
                                        type="tel"
                                        value={formData.telefono_cliente_1}
                                        onChange={(e) => actualizar({ telefono_cliente_1: e.target.value })}
                                        maxLength={25}
                                        className={INPUT}
                                        placeholder="Ej: 71234567"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="tel2" className={LABEL}>
                                        Teléfono 2
                                    </label>
                                    <input
                                        id="tel2"
                                        type="tel"
                                        value={formData.telefono_cliente_2}
                                        onChange={(e) => actualizar({ telefono_cliente_2: e.target.value })}
                                        maxLength={25}
                                        className={INPUT}
                                        placeholder="Opcional"
                                    />
                                </div>
                            </div>

                            {/* Ubicación */}
                            <div className="mt-3 flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 dark:border-slate-800">
                                <MapPin className={`h-4 w-4 shrink-0 ${ubicacion ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`} />
                                <div className="min-w-0 flex-1 text-[13px]">
                                    {ubicacion ? (
                                        <>
                                            <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                                                {nombreLocalidad || 'Ubicación en mapa'}
                                                {ubicacion.direccion_cliente_id && <span className="ml-1.5 font-normal text-slate-500">· dirección del cliente</span>}
                                            </p>
                                            {ubicacion.observaciones && <p className="truncate text-slate-500 dark:text-slate-400">{ubicacion.observaciones}</p>}
                                        </>
                                    ) : (
                                        <p className="text-slate-500 dark:text-slate-400">Sin ubicación de entrega (opcional)</p>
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

                        <Seccion titulo="Prestables" descripcion="Al agregar una canastilla se suman sus embases según la capacidad.">
                            <PrestablesSelectionTable
                                label=""
                                prestables={prestables}
                                items={prestablesAgregados}
                                almacenes={almacenes}
                                onSelectItem={handleAgregarCanastilla}
                                onDeleteItem={handleEliminarPrestable}
                                onUpdateCantidad={handleCambiarCantidad}
                                onEditAlmacenes={handleEditAlmacenes}
                                getStockDisponibleTotal={getStockDisponibleTotal}
                                almacen_prestable_id={formData.almacenes_prestables_id}
                                canastillasUsadasEnVenta={canastillasUsadasEnVenta}
                                emptyMessage="Busca y agrega canastillas o embases."
                            />
                        </Seccion>
                    </div>

                    {/* ── Columna lateral ── */}
                    <aside className="space-y-4 lg:sticky lg:top-4">
                        <Seccion titulo="Despacho">
                            <div className="space-y-3">
                                <DynamicSearchSelect
                                    label="Almacén *"
                                    placeholder="Buscar almacén…"
                                    selectedItem={almacenSeleccionado}
                                    items={almacenesFiltered}
                                    isLoading={false}
                                    searchValue={almacenesSearch}
                                    onSearch={setAlmacenesSearch}
                                    onSelect={(a) => {
                                        setAlmacenSeleccionado(a);
                                        setAlmacenesSearch('');
                                        actualizar({ almacenes_prestables_id: a.id });
                                    }}
                                    onClear={() => {
                                        setAlmacenSeleccionado(null);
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
                                        actualizar({ vehiculo_id: v.id });
                                    }}
                                    onClear={() => {
                                        setVehiculoSeleccionado(null);
                                        setVehiculosSearch('');
                                        actualizar({ vehiculo_id: undefined });
                                    }}
                                    renderItem={(v) => (
                                        <div>
                                            <p className="font-mono font-medium">{v.placa}</p>
                                            {(v.marca || v.modelo) && <p className="text-[12px] text-slate-500">{[v.marca, v.modelo].filter(Boolean).join(' ')}</p>}
                                        </div>
                                    )}
                                    getItemId={(v) => v.id}
                                    getDisplayValue={(v) => `${v.placa}${v.marca ? ` · ${[v.marca, v.modelo].filter(Boolean).join(' ')}` : ''}`}
                                />
                            </div>
                        </Seccion>

                        <Seccion titulo="Plazo y garantía">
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
                                    <p className={`text-[12px] ${plazo < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>
                                        {plazo < 0 ? 'La devolución es anterior al préstamo.' : `Plazo de ${plazo} día${plazo === 1 ? '' : 's'}.`}
                                    </p>
                                )}
                                <div>
                                    <label htmlFor="garantia" className={LABEL}>
                                        Garantía
                                    </label>
                                    <div className="relative">
                                        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] text-slate-400">Bs</span>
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
                                    { label: 'Canastillas', valor: resumen.canastillas },
                                    { label: 'Embases', valor: resumen.embases },
                                    { label: 'Otros', valor: resumen.otros },
                                ].map((d) => (
                                    <div key={d.label} className="bg-white px-3 py-2.5 dark:bg-slate-900">
                                        <p className="text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">{d.label}</p>
                                        <p className="mt-0.5 text-[15px] font-semibold text-slate-900 tabular-nums dark:text-slate-100">{d.valor.toLocaleString('es-BO')}</p>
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
                                {motivoBloqueo && <p className="text-[13px] text-slate-500 dark:text-slate-400">{motivoBloqueo}</p>}
                                <button type="submit" className={BTN_PRI} disabled={loading || prestablesAgregados.length === 0}>
                                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                                    {loading ? 'Creando…' : 'Crear préstamo'}
                                </button>
                                <Link href="/prestamos/clientes" className={`${BTN_SEC} w-full`}>
                                    Cancelar
                                </Link>
                            </div>
                        </div>
                    </aside>
                </div>
            </form>

            <ToastContainer toasts={toasts} onClose={removeToast} />

            {prestamoItemEnEdicion &&
                (() => {
                    const prestableActual = prestamoItemEnEdicion.prestable;
                    const esCanastilla = prestableActual?.tipo === 'CANASTILLA';
                    const capacidadCanastilla = prestableActual?.capacidad || 0;
                    const embaseRelacionado = esCanastilla
                        ? prestables.find((p) => p.tipo === 'EMBASES' && (p as any).prestable_relacionado_id === prestableActual?.id)
                        : undefined;
                    const embaseStockDisponible =
                        embaseRelacionado?.stocks?.map((s) => ({ almacenes_prestables_id: Number(s.almacenes_prestables_id), cantidad_disponible: s.cantidad_disponible })) || [];
                    const cerrar = () => {
                        setMostrarModalAlmacenes(false);
                        setPrestamoItemEnEdicion(null);
                        setIndexEnEdicion(null);
                    };

                    return (
                        <ModalAlmacenesDetalle
                            isOpen={mostrarModalAlmacenes}
                            onClose={cerrar}
                            onSave={(almacenesCanastilla, almacenesEmbase) => {
                                if (indexEnEdicion !== null) {
                                    setPrestablesAgregados((prev) => {
                                        const nuevos = [...prev];
                                        nuevos[indexEnEdicion] = {
                                            ...nuevos[indexEnEdicion],
                                            almacenes: almacenesCanastilla,
                                            almacenes_ids: almacenesCanastilla.map((a) => a.almacenes_prestables_id),
                                        };
                                        if (esCanastilla && almacenesEmbase && embaseRelacionado) {
                                            const i = nuevos.findIndex((it) => it.prestable_id === embaseRelacionado.id && it.isAutomaticEmbase === true);
                                            if (i !== -1) {
                                                nuevos[i] = {
                                                    ...nuevos[i],
                                                    cantidad: prestamoItemEnEdicion.cantidad * capacidadCanastilla,
                                                    almacenes: almacenesEmbase,
                                                    almacenes_ids: almacenesEmbase.map((a) => a.almacenes_prestables_id),
                                                };
                                            }
                                        }
                                        return nuevos;
                                    });
                                }
                                cerrar();
                            }}
                            prestableNombre={prestableActual?.nombre || 'Prestable'}
                            cantidadTotal={prestamoItemEnEdicion.cantidad}
                            almacenes={almacenes}
                            stockDisponible={
                                prestableActual?.stocks?.map((s) => ({ almacenes_prestables_id: Number(s.almacenes_prestables_id), cantidad_disponible: s.cantidad_disponible })) || []
                            }
                            almacenesActuales={prestamoItemEnEdicion.almacenes || []}
                            esCanastilla={esCanastilla}
                            capacidadCanastilla={capacidadCanastilla}
                            embaseNombre={embaseRelacionado?.nombre || ''}
                            embaseStockDisponible={embaseStockDisponible}
                        />
                    );
                })()}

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

            <OutputSelectionModal
                isOpen={mostrarModalImpresion && ultimoPrestamoId !== null}
                onClose={() => {
                    setMostrarModalImpresion(false);
                    setUltimoPrestamoId(null);
                    setTimeout(() => (window.location.href = '/prestamos/clientes'), 300);
                }}
                documentoId={ultimoPrestamoId || 0}
                tipoDocumento="prestamo-cliente"
            />
        </AppLayout>
    );
}
