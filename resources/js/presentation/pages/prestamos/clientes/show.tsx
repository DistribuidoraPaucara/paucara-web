import AppLayout from '@/layouts/app-layout';
import AnularDevolucionModal from '@/presentation/components/modals/AnularDevolucionModal';
import { UbicacionMapModal } from '@/presentation/pages/prestamos/clientes/components/UbicacionMapModal';
import { Badge } from '@/presentation/components/ui/badge';
import { Button } from '@/presentation/components/ui/button';
import { Card } from '@/presentation/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/presentation/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/presentation/components/ui/tabs';
import { usePage } from '@inertiajs/react';
import axios from 'axios';
import { AlertCircle, Calendar, ChevronDown, ChevronUp, MapPin, Trash2, User } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';

interface PrestamoClienteShow {
    id: number;
    prestamo_cliente_id?: number;
    cliente_id: number;
    almacenes_prestables_id: number;
    cantidad: number;
    monto_garantia: string;
    fecha_prestamo: string;
    fecha_esperada_devolucion: string;
    estado: string;
    observaciones?: string;
    created_by?: number;
    venta_id?: number;
    cliente?: any;
    almacen?: any;
    chofer?: any;
    vehiculo?: any;
    venta?: any;
    creador?: any;
    ubicacion?: any;
    detalles?: any[];
    devoluciones?: any[];
    telefono_cliente_1?: string;
    telefono_cliente_2?: string;
}

/** Celda del bento de datos: etiqueta pequeña en mayúsculas y valor debajo */
function Dato({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="min-w-0 bg-white p-3 dark:bg-gray-900">
            <p className="text-[11px] font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">{label}</p>
            <div className="mt-1 truncate text-sm font-semibold text-gray-900 dark:text-white">{children}</div>
        </div>
    );
}

export default function PrestamosClientesShow() {
    const { url } = usePage();
    const prestamoId = url.split('/').pop();
    const [prestamo, setPrestamo] = useState<PrestamoClienteShow | null>(null);
    const [loading, setLoading] = useState(true);
    const [expandedDetalles, setExpandedDetalles] = useState<number[]>([]);
    const [expandedDevoluciones, setExpandedDevoluciones] = useState<number[]>([]);
    const [modalAnularOpen, setModalAnularOpen] = useState(false);
    const [devolucionSeleccionada, setDevolucionSeleccionada] = useState<{ id: number; numero: number } | null>(null);
    const [modalUbicacionOpen, setModalUbicacionOpen] = useState(false);

    useEffect(() => {
        if (prestamoId) {
            cargarPrestamo(prestamoId);
        }
    }, [prestamoId]);

    // ✅ Calcular totales devueltos por detalle (DEBE estar antes de useMemo que lo usa)
    const calcularTotalDevueltoDetalle = (detalleId: number, activas?: any[]) => {
        const devolucionesActivas = activas || prestamo?.devoluciones?.filter((d: any) => d.estado !== 'ANULADA') || [];

        let total = 0;
        devolucionesActivas.forEach((dev: any) => {
            dev.detalles?.forEach((det: any) => {
                if (det.detalle_prestamo_cliente?.id === detalleId) {
                    // ✅ cantidad_dañada_total es información DENTRO de cantidad_devuelta, no suma adicional
                    total += (det.cantidad_devuelta || 0);
                }
            });
        });
        return total;
    };

    // ✅ Usar useMemo para recalcular solo cuando prestamo cambia (DEBE estar antes de condicionales)
    const resumenData = useMemo(() => {
        if (!prestamo?.detalles) return { total: 0, devuelto: 0, faltante: 0, tasa: 0 };

        const devolucionesActivas = prestamo.devoluciones?.filter((d: any) => d.estado !== 'ANULADA') || [];
        const total = prestamo.detalles.reduce((sum: number, d: any) => sum + (d.cantidad_prestada || 0), 0);
        const devuelto = prestamo.detalles.reduce((sum: number, d: any) => sum + calcularTotalDevueltoDetalle(d.id, devolucionesActivas), 0);
        const faltante = Math.max(0, total - devuelto);
        const tasa = total > 0 ? Math.round((devuelto / total) * 100) : 0;

        return { total, devuelto, faltante, tasa };
    }, [prestamo]);

    const cargarPrestamo = async (id: string | number) => {
        try {
            setLoading(true);
            const response = await axios.get(`/api/prestamos-cliente/${id}`);
            const prestamo = response.data.data;

            // 🔍 DEBUG: Ver qué datos llegan del backend
            console.group('📥 DATOS DEL BACKEND - CLIENTE #' + id);
            console.log('✅ Préstamo completo:', prestamo);
            console.log('👤 Creador del préstamo:', prestamo.creador);
            console.log('👥 Cliente:', {
                id: prestamo.cliente?.id,
                nombre: prestamo.cliente?.nombre,
                nit: prestamo.cliente?.nit,
                telefono_1: prestamo.cliente?.telefono_cliente_1,
                telefono_2: prestamo.cliente?.telefono_cliente_2,
            });
            console.log('📦 Detalles:', {
                cantidad: prestamo.detalles?.length,
                prestables: prestamo.detalles?.map((d: any) => ({
                    nombre: d.prestable?.nombre,
                    cantidad_prestada: d.cantidad_prestada,
                    almacenes: d.almacenes?.length,
                    devuelto:
                        d.devolucion_detalles?.reduce((s: number, dv: any) => s + (dv.cantidad_devuelta || 0) + (dv.cantidad_dañada_total || 0), 0) ||
                        0,
                })),
            });
            console.log('🔄 Devoluciones:', {
                cantidad: prestamo.devoluciones?.length,
                items: prestamo.devoluciones?.map((dev: any) => ({
                    id: dev.id,
                    fecha: dev.fecha_devolucion,
                    estado: dev.estado,
                    creador: dev.creador?.name,
                    anulador: dev.anulador?.name,
                    detalles: dev.detalles?.length,
                    almacenes_por_detalle: dev.detalles?.map((det: any) => ({
                        prestable: det.detalle_prestamo_cliente?.prestable?.nombre,
                        almacenes: det.devolucion_cliente_detalle_almacenes?.length,
                    })),
                })),
            });
            console.log('📍 Ubicación:', {
                direccion: prestamo.ubicacion?.direccion,
                localidad: prestamo.ubicacion?.localidad?.nombre,
                es_manual: prestamo.ubicacion?.es_ubicacion_manual,
            });
            console.log('🏢 Almacén:', prestamo.almacen);
            console.log('👨‍✈️ Chofer:', prestamo.chofer);
            console.log('🚗 Vehículo:', prestamo.vehiculo);
            console.log('🛒 Venta Relacionada:', prestamo.venta ? {
                venta_id: prestamo.venta.id,
                numero: prestamo.venta.numero,
                total: prestamo.venta.total,
                cliente: prestamo.venta.cliente?.nombre,
                fecha: prestamo.venta.fecha,
            } : 'No hay venta relacionada');
            console.groupEnd();

            setPrestamo(prestamo);
        } catch (err: any) {
            console.error('❌ Error cargando préstamo:', err.response?.data || err.message);
        } finally {
            setLoading(false);
        }
    };

    const toggleDetalle = (detalleId: number) => {
        setExpandedDetalles((prev) => (prev.includes(detalleId) ? prev.filter((id) => id !== detalleId) : [...prev, detalleId]));
    };

    const toggleDevolucion = (devolucionId: number) => {
        setExpandedDevoluciones((prev) => (prev.includes(devolucionId) ? prev.filter((id) => id !== devolucionId) : [...prev, devolucionId]));
    };

    const getEstadoBadge = (estado: string) => {
        const variants: Record<string, any> = {
            ACTIVO: { bg: 'bg-blue-100', text: 'text-blue-800', label: '🟦 Activo' },
            PARCIALMENTE_DEVUELTO: { bg: 'bg-yellow-100', text: 'text-yellow-800', label: '🟨 Parcialmente Devuelto' },
            COMPLETAMENTE_DEVUELTO: { bg: 'bg-green-100', text: 'text-green-800', label: '🟩 Completamente Devuelto' },
            CANCELADO: { bg: 'bg-gray-100', text: 'text-gray-800', label: '⬜ Cancelado' },
        };
        const variant = variants[estado] || variants.ACTIVO;
        return <span className={`rounded-full px-3 py-1 text-sm font-medium ${variant.bg} ${variant.text}`}>{variant.label}</span>;
    };

    const getEstadoDevolucionBadge = (estado: string) => {
        const variants: Record<string, any> = {
            ACTIVA: { bg: 'bg-green-100', text: 'text-green-800', label: '✅ Activa' },
            ANULADA: { bg: 'bg-red-100', text: 'text-red-800', label: '❌ Anulada' },
        };
        const variant = variants[estado] || variants.ACTIVA;
        return <span className={`rounded px-2 py-1 text-xs font-medium ${variant.bg} ${variant.text}`}>{variant.label}</span>;
    };

    if (loading) {
        return (
            <AppLayout>
                <div className="flex h-screen items-center justify-center">
                    <div className="text-lg text-gray-600 dark:text-gray-300">Cargando préstamo...</div>
                </div>
            </AppLayout>
        );
    }

    if (!prestamo) {
        return (
            <AppLayout>
                <div className="text-center text-red-600">Préstamo no encontrado</div>
            </AppLayout>
        );
    }

    return (
        <AppLayout>
            <div className="space-y-6 px-4 py-6">
                {/* ENCABEZADO: cliente como título principal */}
                <section className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0">
                            <p className="text-[11px] font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">Cliente</p>
                            <h1 className="mt-1 flex items-center gap-2 truncate text-2xl font-semibold text-gray-900 dark:text-white">
                                <User className="h-6 w-6 shrink-0 text-gray-400" />
                                <span className="truncate">{prestamo.cliente?.nombre || prestamo.cliente?.razon_social || 'Cliente sin nombre'}</span>
                            </h1>
                            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
                                {prestamo.cliente?.nit && (
                                    <span>
                                        NIT/CI <strong className="font-mono text-gray-900 dark:text-white">{prestamo.cliente.nit}</strong>
                                    </span>
                                )}
                                {prestamo.telefono_cliente_1 && (
                                    <span>
                                        Tel. <strong className="font-mono text-gray-900 dark:text-white">{prestamo.telefono_cliente_1}</strong>
                                    </span>
                                )}
                                {prestamo.telefono_cliente_2 && (
                                    <span>
                                        Tel. 2 <strong className="font-mono text-gray-900 dark:text-white">{prestamo.telefono_cliente_2}</strong>
                                    </span>
                                )}
                                <span>
                                    Préstamo <strong className="text-gray-900 dark:text-white">#{prestamo.id}</strong>
                                </span>
                                <span>{new Date(prestamo.fecha_prestamo).toLocaleDateString('es-ES')}</span>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">{getEstadoBadge(prestamo.estado)}</div>
                    </div>

                    {/* BENTO: datos operativos (celdas separadas por líneas finas) */}
                    <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-gray-200 bg-gray-200 dark:border-gray-800 dark:bg-gray-800 md:grid-cols-4 xl:grid-cols-8">
                        <Dato label="Creado por">{prestamo.creador?.name || 'Sistema'}</Dato>
                        <Dato label="Almacén">{prestamo.almacen?.nombre || 'N/D'}</Dato>
                        <Dato label="Chofer">{prestamo.chofer?.name || 'N/D'}</Dato>
                        <Dato label="Vehículo">{prestamo.vehiculo?.placa || 'N/D'}</Dato>
                        <Dato label="Garantía total">
                            <span className="tabular-nums">Bs {Number(prestamo.monto_garantia || 0).toFixed(2)}</span>
                        </Dato>
                        <Dato label="Devolución esperada">
                            <span className="tabular-nums">{new Date(prestamo.fecha_esperada_devolucion).toLocaleDateString('es-ES')}</span>
                        </Dato>
                        <Dato label="Localidad">{prestamo.ubicacion?.localidad?.nombre || (prestamo.ubicacion ? 'No especificada' : 'N/D')}</Dato>
                        <Dato label="Venta">
                            {prestamo.venta ? (
                                <a
                                    href={`/ventas/${prestamo.venta.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-600 hover:underline dark:text-blue-400"
                                >
                                    🛒 #{prestamo.venta.id}
                                </a>
                            ) : (
                                'Sin venta'
                            )}
                        </Dato>
                        {prestamo.ubicacion && (
                            <div className="col-span-2 bg-white p-3 dark:bg-gray-900 md:col-span-4 xl:col-span-6">
                                <p className="text-[11px] font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                    Dirección
                                    {prestamo.ubicacion.es_ubicacion_manual && (
                                        <Badge variant="outline" className="ml-2 w-fit normal-case">
                                            📍 Manual
                                        </Badge>
                                    )}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-sm font-semibold text-gray-900 dark:text-white">
                                        {prestamo.ubicacion.direccion || 'No especificada'}
                                    </p>
                                    {prestamo.ubicacion.latitud && prestamo.ubicacion.longitud && (
                                        <Button onClick={() => setModalUbicacionOpen(true)} variant="outline" size="sm" className="gap-2">
                                            <MapPin className="h-4 w-4" />
                                            Ver en mapa
                                        </Button>
                                    )}
                                </div>
                            </div>
                        )}
                        {prestamo.observaciones && (
                            <div className="col-span-2 bg-white p-3 dark:bg-gray-900 md:col-span-4 xl:col-span-8">
                                <p className="text-[11px] font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">Observaciones</p>
                                <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">{prestamo.observaciones}</p>
                            </div>
                        )}
                    </div>
                </section>

                {/* BENTO: KPIs del préstamo */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                    <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-900/20">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-blue-700/80 dark:text-blue-300/80">Total prestado</p>
                        <p className="mt-1 text-3xl font-semibold tabular-nums text-blue-700 dark:text-blue-300">{resumenData.total}</p>
                    </div>
                    <div className="rounded-xl border border-green-200 bg-green-50 p-4 dark:border-green-900 dark:bg-green-900/20">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-green-700/80 dark:text-green-300/80">Devuelto</p>
                        <p className="mt-1 text-3xl font-semibold tabular-nums text-green-700 dark:text-green-300">{resumenData.devuelto}</p>
                    </div>
                    <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-900/20">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-red-700/80 dark:text-red-300/80">Faltante</p>
                        <p className="mt-1 text-3xl font-semibold tabular-nums text-red-700 dark:text-red-300">{resumenData.faltante}</p>
                    </div>
                    <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">Avance de devolución</p>
                        <p className="mt-1 text-3xl font-semibold tabular-nums text-gray-900 dark:text-white">{resumenData.tasa}%</p>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
                            <div className="h-full rounded-full bg-green-500" style={{ width: `${Math.min(100, resumenData.tasa)}%` }} />
                        </div>
                    </div>
                </div>

                {/* TABS */}
                <Tabs defaultValue="devoluciones" className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="devoluciones">Devoluciones ({prestamo.devoluciones?.length || 0})</TabsTrigger>
                        <TabsTrigger value="detalles">Artículos Prestados ({prestamo.detalles?.length || 0})</TabsTrigger>
                    </TabsList>

                    <TabsContent value="detalles" className="space-y-4">
                        {prestamo.detalles && prestamo.detalles.length > 0 ? (
                            <Card className="overflow-hidden p-0">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Artículo</TableHead>
                                            <TableHead>Tipo</TableHead>
                                            <TableHead className="text-right">Prestado</TableHead>
                                            <TableHead className="text-right">Devuelto</TableHead>
                                            <TableHead className="text-right">Faltante</TableHead>
                                            <TableHead className="w-48">Avance</TableHead>
                                            <TableHead className="text-right">Garantía</TableHead>
                                            <TableHead>Estado</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {prestamo.detalles.map((detalle: any) => {
                                            const prestado = Number(detalle.cantidad_prestada || 0);
                                            const totalDevuelto = calcularTotalDevueltoDetalle(detalle.id);
                                            const faltante = Math.max(0, prestado - totalDevuelto);
                                            const avance = prestado > 0 ? Math.min(100, Math.round((totalDevuelto / prestado) * 100)) : 0;
                                            const garantiaUnit = Number(detalle.prestable?.condiciones?.[0]?.monto_garantia || 0);
                                            const garantiaTotal = garantiaUnit * prestado;
                                            const isExpanded = expandedDetalles.includes(detalle.id);

                                            return (
                                                <Fragment key={detalle.id}>
                                                    <TableRow className="cursor-pointer" onClick={() => toggleDetalle(detalle.id)}>
                                                        <TableCell>
                                                            <div className="flex items-center gap-2 font-semibold text-gray-900 dark:text-white">
                                                                {isExpanded ? (
                                                                    <ChevronUp className="h-4 w-4 shrink-0 text-gray-400" />
                                                                ) : (
                                                                    <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" />
                                                                )}
                                                                {detalle.prestable?.nombre || 'N/D'}
                                                            </div>
                                                        </TableCell>
                                                        <TableCell>
                                                            <Badge variant="outline">{detalle.prestable?.tipo || '—'}</Badge>
                                                        </TableCell>
                                                        <TableCell className="text-right font-semibold tabular-nums">{prestado}</TableCell>
                                                        <TableCell className="text-right font-semibold tabular-nums text-green-600 dark:text-green-400">
                                                            {totalDevuelto}
                                                        </TableCell>
                                                        <TableCell
                                                            className={`text-right font-semibold tabular-nums ${
                                                                faltante > 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-400'
                                                            }`}
                                                        >
                                                            {faltante}
                                                        </TableCell>
                                                        <TableCell>
                                                            <div className="flex items-center gap-2">
                                                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
                                                                    <div className="h-full rounded-full bg-green-500" style={{ width: `${avance}%` }} />
                                                                </div>
                                                                <span className="w-10 text-right text-xs tabular-nums text-gray-500 dark:text-gray-400">
                                                                    {avance}%
                                                                </span>
                                                            </div>
                                                        </TableCell>
                                                        <TableCell className="text-right tabular-nums">Bs {garantiaTotal.toFixed(2)}</TableCell>
                                                        <TableCell>{getEstadoBadge(detalle.estado)}</TableCell>
                                                    </TableRow>

                                                    {isExpanded && (
                                                        <TableRow className="bg-gray-50 hover:bg-gray-50 dark:bg-gray-800/40 dark:hover:bg-gray-800/40">
                                                            <TableCell colSpan={8} className="p-4">
                                                                <div className="grid gap-6 md:grid-cols-3">
                                                                    <div className="md:col-span-2">
                                                                        <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                                                            Distribución por almacén
                                                                        </p>
                                                                        {detalle.almacenes && detalle.almacenes.length > 0 ? (
                                                                            <Table>
                                                                                <TableHeader>
                                                                                    <TableRow>
                                                                                        <TableHead>Almacén</TableHead>
                                                                                        <TableHead className="text-right">Cantidad</TableHead>
                                                                                    </TableRow>
                                                                                </TableHeader>
                                                                                <TableBody>
                                                                                    {detalle.almacenes.map((almacen: any, idx: number) => (
                                                                                        <TableRow key={idx}>
                                                                                            <TableCell>
                                                                                                {almacen.almacen?.nombre ||
                                                                                                    `Almacén ${almacen.almacenes_prestables_id}`}
                                                                                            </TableCell>
                                                                                            <TableCell className="text-right tabular-nums">
                                                                                                {almacen.cantidad}
                                                                                            </TableCell>
                                                                                        </TableRow>
                                                                                    ))}
                                                                                </TableBody>
                                                                            </Table>
                                                                        ) : (
                                                                            <p className="text-sm text-gray-500 dark:text-gray-400">Sin distribución registrada</p>
                                                                        )}
                                                                    </div>
                                                                    <div className="space-y-3">
                                                                        <p className="text-[11px] font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                                                            Garantía
                                                                        </p>
                                                                        <div className="text-sm">
                                                                            <span className="text-gray-600 dark:text-gray-300">Por unidad: </span>
                                                                            <span className="font-semibold tabular-nums">Bs {garantiaUnit.toFixed(2)}</span>
                                                                        </div>
                                                                        <div className="text-sm">
                                                                            <span className="text-gray-600 dark:text-gray-300">Total ({prestado} u.): </span>
                                                                            <span className="font-semibold tabular-nums">Bs {garantiaTotal.toFixed(2)}</span>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </TableCell>
                                                        </TableRow>
                                                    )}
                                                </Fragment>
                                            );
                                        })}

                                        {/* Totales */}
                                        <TableRow className="border-t-2 bg-gray-50 font-semibold hover:bg-gray-50 dark:bg-gray-800/60">
                                            <TableCell>Total</TableCell>
                                            <TableCell />
                                            <TableCell className="text-right tabular-nums">{resumenData.total}</TableCell>
                                            <TableCell className="text-right tabular-nums text-green-600 dark:text-green-400">{resumenData.devuelto}</TableCell>
                                            <TableCell className="text-right tabular-nums text-red-600 dark:text-red-400">{resumenData.faltante}</TableCell>
                                            <TableCell>
                                                <span className="text-xs tabular-nums text-gray-500 dark:text-gray-400">{resumenData.tasa}% devuelto</span>
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                Bs{' '}
                                                {prestamo.detalles
                                                    .reduce(
                                                        (sum: number, d: any) =>
                                                            sum +
                                                            Number(d.prestable?.condiciones?.[0]?.monto_garantia || 0) * Number(d.cantidad_prestada || 0),
                                                        0,
                                                    )
                                                    .toFixed(2)}
                                            </TableCell>
                                            <TableCell />
                                        </TableRow>
                                    </TableBody>
                                </Table>
                            </Card>
                        ) : (
                            <Card className="p-6 text-center text-gray-600 dark:text-gray-300">Sin artículos</Card>
                        )}
                    </TabsContent>

                    {/* TAB: DEVOLUCIONES */}
                    <TabsContent value="devoluciones" className="space-y-4">
                        {prestamo.devoluciones && prestamo.devoluciones.length > 0 ? (
                            prestamo.devoluciones.map((devolucion: any) => {
                                const isExpanded = expandedDevoluciones.includes(devolucion.id);

                                return (
                                    <Card key={devolucion.id} className="overflow-hidden p-0">
                                        {/* HEADER */}
                                        <div
                                            className={`cursor-pointer border-b p-4 transition ${
                                                devolucion.estado === 'ANULADA'
                                                    ? 'bg-red-50 hover:bg-red-100 dark:bg-red-900/20'
                                                    : 'bg-gray-50 hover:bg-gray-100 dark:bg-gray-700 dark:hover:bg-gray-600'
                                            }`}
                                        >
                                            <div className="flex items-start justify-between" onClick={() => toggleDevolucion(devolucion.id)}>
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2">
                                                        {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                                                        <h3 className="font-bold">Devolución #{devolucion.id}</h3>
                                                        {getEstadoDevolucionBadge(devolucion.estado)}
                                                    </div>
                                                    <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                                                        <Calendar className="mr-1 inline h-4 w-4" />
                                                        {new Date(devolucion.fecha_devolucion).toLocaleDateString('es-ES')}
                                                        {' | '}
                                                        Creado por: <span className="font-bold">{devolucion.creador?.name || 'Sistema'}</span>
                                                        {devolucion.estado === 'ANULADA' && (
                                                            <>
                                                                {' | '}
                                                                Anulado por:{' '}
                                                                <span className="font-bold">{devolucion.anulador?.name || 'Sistema'}</span>
                                                            </>
                                                        )}
                                                    </p>
                                                    {devolucion.razon_anulacion && (
                                                        <p className="mt-1 text-sm text-red-600 dark:text-red-400">
                                                            <AlertCircle className="mr-1 inline h-4 w-4" />
                                                            Razón: {devolucion.razon_anulacion}
                                                        </p>
                                                    )}
                                                </div>
                                                {/* BOTONES DE ACCIÓN */}
                                                {devolucion.estado === 'ACTIVA' && (
                                                    <div className="ml-4 flex gap-2">
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setDevolucionSeleccionada({ id: devolucion.id, numero: devolucion.id });
                                                                setModalAnularOpen(true);
                                                            }}
                                                            className="flex items-center gap-1 rounded bg-red-100 px-3 py-1 text-sm text-red-700 transition hover:bg-red-200 dark:bg-red-900/30 dark:text-red-300 dark:hover:bg-red-900/50"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                            Anular
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* DETALLES EXPANDIDOS */}
                                        {isExpanded && (
                                            <div className="space-y-4 p-4">
                                                {/* DETALLES */}
                                                {devolucion.detalles && devolucion.detalles.length > 0 && (
                                                    <div>
                                                        <h4 className="mb-2 text-sm font-bold">📋 Detalles de Devolución</h4>
                                                        <div className="overflow-x-auto rounded bg-gray-50 dark:bg-gray-700">
                                                            <Table>
                                                                <TableHeader>
                                                                    <TableRow>
                                                                        <TableHead>Artículo</TableHead>
                                                                        <TableHead className="text-right">Devuelto (Buen Estado)</TableHead>
                                                                        <TableHead className="text-right">Dañado Total</TableHead>
                                                                        <TableHead className="text-right">Total</TableHead>
                                                                    </TableRow>
                                                                </TableHeader>
                                                                <TableBody>
                                                                    {devolucion.detalles.map((detalle: any, idx: number) => (
                                                                        <TableRow key={idx}>
                                                                            <TableCell>
                                                                                {detalle.detalle_prestamo_cliente?.prestable?.nombre || 'N/D'}
                                                                            </TableCell>
                                                                            <TableCell className="text-right">{detalle.cantidad_devuelta}</TableCell>
                                                                            <TableCell className="text-right">
                                                                                {detalle.cantidad_dañada_total}
                                                                            </TableCell>
                                                                            <TableCell className="text-right font-bold">
                                                                                {(detalle.cantidad_devuelta || 0) +
                                                                                    (detalle.cantidad_dañada_total || 0)}
                                                                            </TableCell>
                                                                        </TableRow>
                                                                    ))}
                                                                </TableBody>
                                                            </Table>
                                                        </div>
                                                    </div>
                                                )}

                                                {/* RESUMEN */}
                                                <div className="grid grid-cols-3 gap-4">
                                                    <div className="rounded bg-green-50 p-3 dark:bg-green-900">
                                                        <p className="text-sm text-gray-700 dark:text-gray-300">Devuelto Buen Estado</p>
                                                        <p className="text-xl font-bold text-green-700 dark:text-green-300">
                                                            {devolucion.detalles?.reduce((s: number, d: any) => s + (d.cantidad_devuelta || 0), 0) ||
                                                                0}
                                                        </p>
                                                    </div>
                                                    <div className="rounded bg-orange-50 p-3 dark:bg-orange-900">
                                                        <p className="text-sm text-gray-700 dark:text-gray-300">Dañado Total</p>
                                                        <p className="text-xl font-bold text-orange-700 dark:text-orange-300">
                                                            {devolucion.detalles?.reduce(
                                                                (s: number, d: any) => s + (d.cantidad_dañada_total || 0),
                                                                0,
                                                            ) || 0}
                                                        </p>
                                                    </div>
                                                    <div className="rounded bg-blue-50 p-3 dark:bg-blue-900">
                                                        <p className="text-sm text-gray-700 dark:text-gray-300">Monto Daño Cobrado</p>
                                                        <p className="text-xl font-bold text-blue-700 dark:text-blue-300">
                                                            Bs {Number(devolucion.monto_cobrado_daño_total || 0).toFixed(2)}
                                                        </p>
                                                    </div>
                                                </div>

                                                {/* POR ALMACÉN */}
                                                {devolucion.detalles && devolucion.detalles.length > 0 && (
                                                    <div>
                                                        <h4 className="mb-2 text-sm font-bold">📦 Devoluciones por Almacén</h4>
                                                        <div className="overflow-x-auto rounded bg-gray-50 dark:bg-gray-700">
                                                            <Table>
                                                                <TableHeader>
                                                                    <TableRow>
                                                                        <TableHead>Artículo</TableHead>
                                                                        <TableHead>Almacén</TableHead>
                                                                        <TableHead className="text-right">Devuelto</TableHead>
                                                                        <TableHead className="text-right">Dañado</TableHead>
                                                                    </TableRow>
                                                                </TableHeader>
                                                                <TableBody>
                                                                    {devolucion.detalles.flatMap((detalle: any) =>
                                                                        (detalle.devolucion_cliente_detalle_almacenes || []).map(
                                                                            (almacen: any, idx: number) => (
                                                                                <TableRow key={`${detalle.id}-${idx}`}>
                                                                                    <TableCell>
                                                                                        {detalle.detalle_prestamo_cliente?.prestable?.nombre || 'N/D'}
                                                                                    </TableCell>
                                                                                    <TableCell>
                                                                                        {almacen.almacen?.nombre ||
                                                                                            `Almacén ${almacen.almacenes_prestables_id}`}
                                                                                    </TableCell>
                                                                                    <TableCell className="text-right">
                                                                                        {almacen.cantidad_devuelta}
                                                                                    </TableCell>
                                                                                    <TableCell className="text-right">
                                                                                        {almacen.cantidad_dañada_total}
                                                                                    </TableCell>
                                                                                </TableRow>
                                                                            ),
                                                                        ),
                                                                    )}
                                                                </TableBody>
                                                            </Table>
                                                        </div>
                                                    </div>
                                                )}

                                                {/* AUDITORÍA DE DEVOLUCIÓN */}
                                                <div className="rounded border border-purple-200 bg-purple-50 p-3 dark:bg-purple-900/20">
                                                    <p className="mb-2 text-sm font-bold text-purple-700 dark:text-purple-300">
                                                        Auditoría de Devolución
                                                    </p>
                                                    <div className="grid grid-cols-2 gap-2 text-sm">
                                                        <div>
                                                            <span className="text-gray-600 dark:text-gray-300">Creado por:</span>
                                                            <span className="ml-1 font-bold">{devolucion.creador?.name || 'Sistema'}</span>
                                                        </div>
                                                        <div>
                                                            <span className="text-gray-600 dark:text-gray-300">Fecha:</span>
                                                            <span className="ml-1 font-bold">
                                                                {new Date(devolucion.created_at).toLocaleString('es-ES')}
                                                            </span>
                                                        </div>
                                                        {devolucion.estado === 'ANULADA' && (
                                                            <>
                                                                <div>
                                                                    <span className="text-gray-600 dark:text-gray-300">Anulado por:</span>
                                                                    <span className="ml-1 font-bold">{devolucion.anulador?.name || 'Sistema'}</span>
                                                                </div>
                                                                <div>
                                                                    <span className="text-gray-600 dark:text-gray-300">Fecha anulación:</span>
                                                                    <span className="ml-1 font-bold">
                                                                        {devolucion.fecha_anulacion
                                                                            ? new Date(devolucion.fecha_anulacion).toLocaleString('es-ES')
                                                                            : 'N/D'}
                                                                    </span>
                                                                </div>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </Card>
                                );
                            })
                        ) : (
                            <Card className="p-6 text-center text-gray-600 dark:text-gray-300">Sin devoluciones registradas</Card>
                        )}
                    </TabsContent>
                </Tabs>

                {/* MODAL ANULAR DEVOLUCIÓN */}
                {devolucionSeleccionada && (
                    <AnularDevolucionModal
                        prestamo_id={prestamo.id}
                        devolucion_id={devolucionSeleccionada.id}
                        devolucion_numero={devolucionSeleccionada.numero}
                        isOpen={modalAnularOpen}
                        onClose={() => {
                            setModalAnularOpen(false);
                            setDevolucionSeleccionada(null);
                        }}
                        onAnulada={() => {
                            if (prestamoId) {
                                cargarPrestamo(prestamoId as string);
                            }
                        }}
                    />
                )}

                {/* MODAL VER UBICACIÓN EN MAPA */}
                {prestamo.ubicacion && (
                    <UbicacionMapModal
                        isOpen={modalUbicacionOpen}
                        onClose={() => setModalUbicacionOpen(false)}
                        onSelect={() => setModalUbicacionOpen(false)}
                        localidades={[]}
                        ubicacionInicial={{
                            latitud: parseFloat(prestamo.ubicacion.latitud),
                            longitud: parseFloat(prestamo.ubicacion.longitud),
                        }}
                        mostrarSelectLocalidad={false}
                    />
                )}
            </div>
        </AppLayout>
    );
}
