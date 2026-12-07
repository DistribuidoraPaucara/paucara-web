import { route } from '@/infrastructure/routing/routes';
import { NotificationService } from '@/infrastructure/services/notification.service';
import AppLayout from '@/layouts/app-layout';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/presentation/components/ui/tooltip';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { AlertTriangle, ArrowRight, Check, ChevronDown, ChevronUp, ExternalLink, Loader2, Plus, Search, Trash2, X } from 'lucide-react';
import { Fragment, useCallback, useMemo, useState } from 'react';

interface PageProps extends InertiaPageProps {
    compra: {
        id: number;
        numero: string;
        fecha: string;
        proveedor_nombre: string;
        almacen_nombre: string;
        almacen_id: number;
        estado_nombre: string;
    };
    moneda: {
        id: number;
        nombre: string;
        simbolo: string;
    };
    detalles: Array<{
        id: number;
        producto_id: number;
        producto_nombre: string;
        producto_sku: string;
        cantidad_original: number;
        cantidad_actual: number;
        lote_actual: string | null;
        fecha_vencimiento_actual: string | null;
        precio_unitario: number;
        subtotal: number;
        stock_total: number;
        stock_disponible: number;
        stock_reservado: number;
        stock_registrados: Array<{
            id: number;
            cantidad: number;
            cantidad_disponible: number;
            cantidad_reservada: number;
            lote: string | null;
            fecha_vencimiento: string | null;
            // Proformas con reserva activa en este registro de stock
            proformas_reservadas?: Array<{ id: number; numero: string; cantidad: number }>;
        }>;
        movimientos: Array<{
            id: number;
            fecha: string;
            tipo: string;
            cantidad: number;
            cantidad_anterior: number;
            cantidad_posterior: number;
            lote: string;
            descripcion: string;
            referencia: string;
        }>;
    }>;
}

interface StockAnteriorActualizar {
    stock_id: number;
    cantidad?: number;
    nuevo_lote: string;
    nueva_fecha_vencimiento: string;
}

interface StockNuevo {
    cantidad: number;
    lote: string;
    fecha_vencimiento: string;
}

interface Transferencia {
    origen_stock_id: number;
    destino_stock_id: number;
    cantidad: number;
}

interface ResumenDetalle {
    detalleId: number;
    productoNombre: string;
    actualizaciones: Array<{ stockId: number; cantidad: number; lote: string; fecha: string }>;
    creaciones: Array<{ index: number; cantidad: number; lote: string; fecha: string }>;
    transferencias: Array<{ origen_stock_id: number; origen_lote: string; destino_stock_id: number; destino_lote: string; cantidad: number }>;
}

interface DetalleDistribuido {
    detalle_id: number;
    stock_anterior_actualizar: StockAnteriorActualizar[];
    stock_nuevo: StockNuevo[];
    transferencias?: Transferencia[];
}

// Inputs compactos para las celdas de la tabla
const claseInput =
    'h-8 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-slate-500 dark:focus:ring-slate-800';
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';

/**
 * Cantidad no negativa:
 * - bloquea "-", "+" y "e" (notación científica) al escribir, y lleva a 0 lo negativo que llegue al pegar
 * - la rueda del mouse no cambia el valor: el campo pierde el foco y la página sigue con su scroll
 */
function CantidadInput({
    value,
    onValor,
    min = 0,
    max,
    ...props
}: { value: number; onValor: (valor: number) => void; min?: number; max?: number } & Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'value' | 'onChange' | 'type' | 'max' | 'min'
>) {
    return (
        <input
            {...props}
            type="number"
            inputMode="decimal"
            step="0.01"
            min={min}
            max={max}
            value={value}
            onKeyDown={(e) => {
                if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
            }}
            onWheel={(e) => e.currentTarget.blur()}
            onChange={(e) => {
                const v = Math.max(0, parseFloat(e.target.value) || 0);
                onValor(max !== undefined ? Math.min(max, v) : v);
            }}
            // El mínimo se aplica al salir del campo, para no estorbar mientras se escribe
            onBlur={() => {
                if (value < min) onValor(min);
            }}
            className={`${claseInput} w-24 [appearance:textfield] text-right tabular-nums [&::-webkit-inner-spin-button]:[appearance:none] [&::-webkit-outer-spin-button]:[appearance:none]`}
        />
    );
}

export default function AsignarLotes() {
    const { props } = usePage<PageProps>();
    const { compra, detalles } = props;

    // Función para detectar si un lote está vencido
    const isLoteVencido = (fechaVencimiento: string | null): boolean => {
        if (!fechaVencimiento) return false;
        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const fecha = new Date(fechaVencimiento);
        fecha.setHours(0, 0, 0, 0);
        return fecha < hoy;
    };

    // Guardar valores originales para detectar cambios
    const valoresOriginales = useCallback(
        () =>
            detalles.reduce(
                (acc, detalle) => {
                    acc[detalle.id] = (detalle.stock_registrados || []).reduce(
                        (inner, stock) => {
                            inner[stock.id] = {
                                cantidad: stock.cantidad,
                                nuevo_lote: stock.lote || '',
                                nueva_fecha: stock.fecha_vencimiento ? stock.fecha_vencimiento.split('T')[0] : '',
                            };
                            return inner;
                        },
                        {} as Record<number, { cantidad: number; nuevo_lote: string; nueva_fecha: string }>,
                    );
                    return acc;
                },
                {} as Record<number, Record<number, { cantidad: number; nuevo_lote: string; nueva_fecha: string }>>,
            ),
        [detalles],
    );

    // Estado para stock anterior (actualizar)
    const [stockAnteriorActualizar, setStockAnteriorActualizar] =
        useState<Record<number, Record<number, { cantidad: number; nuevo_lote: string; nueva_fecha: string }>>>(valoresOriginales());

    // Crear referencia de valores originales para comparación
    const valoresOriginalesRef = useCallback(() => valoresOriginales(), [valoresOriginales]);

    // Estado para stock nuevo (crear): empieza sin filas; se agregan con "Agregar lote nuevo" o "Mover a… Lote nuevo"
    const [stockNuevo, setStockNuevo] = useState<Record<number, StockNuevo[]>>(
        detalles.reduce(
            (acc, detalle) => {
                acc[detalle.id] = [];
                return acc;
            },
            {} as Record<number, StockNuevo[]>,
        ),
    );

    // Estado para controlar el historial desplegable por detalle
    const [movimientosExpandidos, setMovimientosExpandidos] = useState<Record<number, boolean>>(
        detalles.reduce(
            (acc, detalle) => {
                acc[detalle.id] = false;
                return acc;
            },
            {} as Record<number, boolean>,
        ),
    );

    // Estado para mostrar modal de confirmación
    const [mostrarResumen, setMostrarResumen] = useState(false);
    const [resumenCambios, setResumenCambios] = useState<ResumenDetalle[] | null>(null);

    // Estado para transferencias entre lotes
    const [transferencias, setTransferencias] = useState<Record<number, Transferencia[]>>(
        detalles.reduce(
            (acc, detalle) => {
                acc[detalle.id] = [];
                return acc;
            },
            {} as Record<number, Transferencia[]>,
        ),
    );

    // El envío es con fetch: este estado evita doble envío mientras se guarda
    const [guardando, setGuardando] = useState(false);

    // Buscador: solo filtra lo que se ve. El estado y el envío siguen usando TODOS los detalles,
    // así que lo editado en un producto oculto por el filtro se conserva y se guarda.
    const [busqueda, setBusqueda] = useState('');
    const normalizar = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const detallesVisibles = useMemo(() => {
        const termino = normalizar(busqueda.trim());
        if (!termino) return detalles;
        return detalles.filter((d) =>
            [d.producto_nombre, d.producto_sku, String(d.producto_id), ...d.stock_registrados.map((s) => s.lote ?? '')].some((campo) =>
                normalizar(campo ?? '').includes(termino),
            ),
        );
    }, [busqueda, detalles]);

    // Valores originales (memo) y si un lote cambió de lote o vencimiento.
    // Importa cuando tiene reservas: las proformas apuntan a ese registro y heredan el nuevo lote/vencimiento.
    const originales = useMemo(() => valoresOriginales(), [valoresOriginales]);
    const cambiaIdentidad = (detalleId: number, stockId: number): boolean => {
        const o = originales[detalleId]?.[stockId];
        const v = stockAnteriorActualizar[detalleId]?.[stockId];
        return !!o && !!v && (v.nuevo_lote !== o.nuevo_lote || v.nueva_fecha !== o.nueva_fecha);
    };
    const listaProformas = (stock: { proformas_reservadas?: Array<{ numero: string; cantidad: number }> }) =>
        (stock.proformas_reservadas ?? []).map((p) => `${p.numero} (${p.cantidad} u.)`).join(', ');

    // Cuántos cambios hay sin guardar (lotes editados, transferencias y lotes nuevos)
    const cambiosPendientes = useMemo(() => {
        const originales = valoresOriginales();
        let total = 0;
        for (const detalle of detalles) {
            const orig = originales[detalle.id] || {};
            for (const [id, v] of Object.entries(stockAnteriorActualizar[detalle.id] || {})) {
                const o = orig[Number(id)];
                if (o && (v.nuevo_lote !== o.nuevo_lote || v.nueva_fecha !== o.nueva_fecha || Math.abs(v.cantidad - o.cantidad) > 0.0001)) total++;
            }
            total += (stockNuevo[detalle.id] || []).filter((n) => n.cantidad > 0 || n.lote || n.fecha_vencimiento).length;
            total += (transferencias[detalle.id] || []).filter((t) => t.cantidad > 0 && t.destino_stock_id > 0).length;
        }
        return total;
    }, [detalles, valoresOriginales, stockAnteriorActualizar, stockNuevo, transferencias]);

    // Agregar un nuevo stock a crear
    const agregarStockNuevo = useCallback((detalleId: number) => {
        setStockNuevo((prev) => {
            const nuevas = [...(prev[detalleId] || [])];
            nuevas.push({
                cantidad: 0,
                lote: '',
                fecha_vencimiento: '',
            });
            return { ...prev, [detalleId]: nuevas };
        });
    }, []);

    // Eliminar un stock nuevo
    const eliminarStockNuevo = useCallback((detalleId: number, index: number) => {
        setStockNuevo((prev) => {
            const nuevas = [...(prev[detalleId] || [])];
            nuevas.splice(index, 1);
            return { ...prev, [detalleId]: nuevas };
        });
    }, []);

    // Actualizar stock nuevo
    const actualizarStockNuevo = useCallback((detalleId: number, index: number, field: keyof StockNuevo, value: string | number) => {
        setStockNuevo((prev) => {
            const nuevas = [...(prev[detalleId] || [])];
            nuevas[index] = { ...nuevas[index], [field]: value };
            return { ...prev, [detalleId]: nuevas };
        });
    }, []);

    // Actualizar stock anterior
    const actualizarStockAnterior = useCallback((detalleId: number, stockId: number, field: 'nuevo_lote' | 'nueva_fecha', value: string) => {
        setStockAnteriorActualizar((prev) => {
            const updated = { ...prev };
            if (!updated[detalleId]) updated[detalleId] = {};
            updated[detalleId][stockId] = {
                ...updated[detalleId][stockId],
                [field]: value,
            };
            return updated;
        });
    }, []);

    // Eliminar una transferencia
    const eliminarTransferencia = useCallback((detalleId: number, index: number) => {
        setTransferencias((prev) => {
            const nuevas = [...(prev[detalleId] || [])];
            nuevas.splice(index, 1);
            return { ...prev, [detalleId]: nuevas };
        });
    }, []);

    // Actualizar transferencia
    const actualizarTransferencia = useCallback((detalleId: number, index: number, field: keyof Transferencia, value: number) => {
        setTransferencias((prev) => {
            const nuevas = [...(prev[detalleId] || [])];
            nuevas[index] = { ...nuevas[index], [field]: value };
            return { ...prev, [detalleId]: nuevas };
        });
    }, []);

    // Validar que haya al menos un lote/fecha asignado
    const validarAsignaciones = (): boolean => {
        let tieneAlgunCambio = false;

        for (const detalle of detalles) {
            const anteriores = stockAnteriorActualizar[detalle.id] || {};
            const nuevos = stockNuevo[detalle.id] || [];

            // Verificar si este detalle tiene cambios
            const tieneAlgoParaActualizar = Object.values(anteriores).some((stock) => stock.nuevo_lote || stock.nueva_fecha);
            const tieneAlgoParaCrear = nuevos.some((stock) => stock.cantidad > 0 || stock.lote || stock.fecha_vencimiento);

            if (tieneAlgoParaActualizar || tieneAlgoParaCrear) {
                tieneAlgunCambio = true;

                // Validar que los nuevos stocks tengan al menos lote o fecha (incluso si cantidad=0)
                for (const nuevoStock of nuevos) {
                    if (
                        (nuevoStock.cantidad > 0 || nuevoStock.lote || nuevoStock.fecha_vencimiento) &&
                        !nuevoStock.lote &&
                        !nuevoStock.fecha_vencimiento
                    ) {
                        NotificationService.error(`Todo nuevo stock debe tener al menos lote o fecha de vencimiento`);
                        return false;
                    }
                }
            }
        }

        // Verificar que al menos haya UN cambio
        if (!tieneAlgunCambio) {
            NotificationService.error('Debe hacer al menos un cambio a algún lote');
            return false;
        }

        return true;
    };

    // Mostrar resumen de cambios
    const mostrarResumenCambios = (e: React.FormEvent) => {
        e.preventDefault();

        if (!validarAsignaciones()) {
            return;
        }

        // Construir resumen
        const originales = valoresOriginalesRef();
        const resumen = detalles
            .map((detalle) => {
                const anteriores = stockAnteriorActualizar[detalle.id] || {};
                const nuevos = stockNuevo[detalle.id] || [];
                const trans = transferencias[detalle.id] || [];
                const originalesDetalle = originales[detalle.id] || {};

                const actualizacionesConCambios = Object.entries(anteriores)
                    .filter(([stockId, data]) => {
                        const original = originalesDetalle[parseInt(stockId)];
                        // Solo mostrar si cambió respecto al original
                        if (!original) return false;
                        return data.nuevo_lote !== original.nuevo_lote || data.nueva_fecha !== original.nueva_fecha;
                    })
                    .map(([stockId, data]) => ({
                        stockId: parseInt(stockId),
                        cantidad: data.cantidad,
                        lote: data.nuevo_lote,
                        fecha: data.nueva_fecha,
                    }));

                const creaciones = nuevos.filter((s) => s.cantidad > 0 || s.lote || s.fecha_vencimiento);
                const transferenciasValidas = trans.filter((t) => t.cantidad > 0 && t.destino_stock_id > 0);

                if (actualizacionesConCambios.length === 0 && creaciones.length === 0 && transferenciasValidas.length === 0) return null;

                return {
                    detalleId: detalle.id,
                    productoNombre: detalle.producto_nombre,
                    actualizaciones: actualizacionesConCambios,
                    creaciones: creaciones.map((s, idx) => ({
                        index: idx,
                        cantidad: s.cantidad,
                        lote: s.lote,
                        fecha: s.fecha_vencimiento,
                    })),
                    transferencias: transferenciasValidas.map((t) => {
                        const origenStock = detalle.stock_registrados.find((s) => s.id === t.origen_stock_id);
                        const destinoStock = detalle.stock_registrados.find((s) => s.id === t.destino_stock_id);
                        return {
                            origen_stock_id: t.origen_stock_id,
                            origen_lote: origenStock?.lote || 'Sin lote',
                            destino_stock_id: t.destino_stock_id,
                            destino_lote: destinoStock?.lote || 'Sin lote',
                            cantidad: t.cantidad,
                        };
                    }),
                };
            })
            .filter((item): item is ResumenDetalle => item !== null);

        setResumenCambios(resumen);
        setMostrarResumen(true);
    };

    // Enviar datos después de confirmación
    const confirmarEnvio = () => {
        const detallesPayload: DetalleDistribuido[] = detalles
            .map((detalle) => {
                const anteriores = stockAnteriorActualizar[detalle.id] || {};
                const nuevos = stockNuevo[detalle.id] || [];
                const trans = transferencias[detalle.id] || [];
                const stocksNuevosFiltrados = nuevos.filter((s) => s.cantidad > 0 || s.lote || s.fecha_vencimiento);
                const transferenciasValidas = trans.filter((t) => t.cantidad > 0 && t.destino_stock_id > 0);

                // Cambios en lotes existentes: lote/fecha asignados y, si cambió, la nueva cantidad.
                // La cantidad se compara con la ORIGINAL para enviar la reducción del lote correcto.
                const originalesDetalle = valoresOriginalesRef()[detalle.id] || {};
                const stocksActualizarFiltrados: StockAnteriorActualizar[] = [];
                let reduccionExplicita = 0;

                for (const [stockIdStr, data] of Object.entries(anteriores)) {
                    const stockId = parseInt(stockIdStr);
                    const original = originalesDetalle[stockId];
                    const cambioCantidad = !!original && Math.abs(data.cantidad - original.cantidad) > 0.0001;
                    if (!data.nuevo_lote && !data.nueva_fecha && !cambioCantidad) continue;

                    if (cambioCantidad && data.cantidad < original.cantidad) {
                        reduccionExplicita += original.cantidad - data.cantidad;
                    }
                    stocksActualizarFiltrados.push({
                        stock_id: stockId,
                        nuevo_lote: data.nuevo_lote,
                        nueva_fecha_vencimiento: data.nueva_fecha,
                        ...(cambioCantidad ? { cantidad: data.cantidad } : {}),
                    });
                }

                // Unidades de lotes nuevos que no salieron de una reducción explícita ("Mover a…" o editar Cantidad):
                // se toman del lote sin lote/sin fecha, una sola vez y partiendo de su cantidad original
                const totalNuevasUnidades = stocksNuevosFiltrados.reduce((sum, s) => sum + s.cantidad, 0);
                const pendiente = totalNuevasUnidades - reduccionExplicita;
                if (pendiente > 0.0001) {
                    const stockSinLoteEntry = Object.entries(anteriores).find(([, data]) => !data.nuevo_lote && !data.nueva_fecha);
                    if (stockSinLoteEntry) {
                        const stockSinLoteId = parseInt(stockSinLoteEntry[0]);
                        const original = originalesDetalle[stockSinLoteId];
                        const enLista = stocksActualizarFiltrados.find((s) => s.stock_id === stockSinLoteId);
                        const base = enLista?.cantidad ?? original?.cantidad ?? 0;
                        const nuevaCantidad = Math.max(0, base - pendiente);
                        if (enLista) {
                            enLista.cantidad = nuevaCantidad;
                        } else {
                            stocksActualizarFiltrados.push({
                                stock_id: stockSinLoteId,
                                cantidad: nuevaCantidad,
                                nuevo_lote: '',
                                nueva_fecha_vencimiento: '',
                            });
                        }
                    }
                }

                // Solo incluir detalles que tengan cambios
                if (stocksActualizarFiltrados.length === 0 && stocksNuevosFiltrados.length === 0 && transferenciasValidas.length === 0) {
                    return null;
                }

                const payload: DetalleDistribuido = {
                    detalle_id: detalle.id,
                    stock_anterior_actualizar: stocksActualizarFiltrados,
                    stock_nuevo: stocksNuevosFiltrados,
                };

                // Agregar transferencias si las hay
                if (transferenciasValidas.length > 0) {
                    payload.transferencias = transferenciasValidas;
                }

                return payload;
            })
            .filter((detalle): detalle is DetalleDistribuido => detalle !== null);

        const payloadToSend = { detalles: detallesPayload };

        setMostrarResumen(false);

        const url = route('compras.guardar-lotes', compra.id);
        setGuardando(true);

        fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content || '',
            },
            body: JSON.stringify(payloadToSend),
        })
            .then(async (response) => {
                const data = await response.json().catch(() => ({}));

                if (!response.ok) {
                    // 422: errores de negocio (errores[]) o de validación de Laravel (errors{campo: [msg]})
                    const motivos: string[] =
                        data.errores ?? (data.errors ? [...new Set(Object.values(data.errors as Record<string, string[]>).flat())] : []);
                    const mensaje = motivos.length > 0 ? motivos.join(' · ') : data.message || `Error ${response.status}`;
                    NotificationService.error(`No se guardaron los lotes: ${mensaje}`);
                    setGuardando(false);
                    return;
                }

                NotificationService.success('Lotes asignados exitosamente');
                router.visit(route('compras.show', compra.id));
            })
            .catch((error) => {
                console.error('Error al guardar lotes:', error);
                setGuardando(false);
                NotificationService.error('Error de conexión al asignar lotes: ' + error.message);
            });
    };

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Compras', href: '/compras' },
                { title: compra.numero, href: `/compras/${compra.id}` },
                { title: 'Asignar Lotes', href: '#' },
            ]}
        >
            <Head title="Asignar Lotes y Fechas de Vencimiento" />

            <div className="flex min-h-full flex-col gap-4 p-4 md:p-6">
                {/* Encabezado */}
                <div>
                    <p className={EYEBROW}>
                        Compra {compra.numero} · Folio #{compra.id}
                    </p>
                    <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Asignar lotes y vencimientos</h1>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {new Date(compra.fecha).toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' })}
                        {compra.proveedor_nombre ? ` · ${compra.proveedor_nombre}` : ''}
                        {compra.almacen_nombre ? ` · Almacén ${compra.almacen_nombre}` : ''}
                        {compra.estado_nombre ? ` · ${compra.estado_nombre}` : ''}
                    </p>
                </div>

                {/* Modal de Resumen */}
                {mostrarResumen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
                        <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
                            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Revisa los cambios</h2>
                                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Se aplicarán al stock del almacén al confirmar.</p>
                            </div>

                            <div className="flex-1 space-y-3 overflow-y-auto p-5">
                                {resumenCambios?.map((item) => {
                                    const det = detalles.find((d) => d.id === item.detalleId);
                                    return (
                                        <div
                                            key={item.detalleId}
                                            className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800"
                                        >
                                            <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50">
                                                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{item.productoNombre}</p>
                                                {det?.producto_sku && (
                                                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{det.producto_sku}</p>
                                                )}
                                            </div>
                                            <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                                                {item.actualizaciones.map((act, idx) => {
                                                    const lote = det?.stock_registrados.find((l) => l.id === act.stockId);
                                                    const cambiaLote = !!lote && cambiaIdentidad(item.detalleId, act.stockId);
                                                    return (
                                                        <li key={`a-${idx}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2">
                                                            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-600/20 ring-inset dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30">
                                                                Editar
                                                            </span>
                                                            <span className="font-mono text-xs text-slate-500">#{act.stockId}</span>
                                                            {act.lote && (
                                                                <span className="font-mono text-slate-900 dark:text-slate-100">{act.lote}</span>
                                                            )}
                                                            {act.fecha && (
                                                                <span className="text-slate-600 dark:text-slate-300">vence {act.fecha}</span>
                                                            )}
                                                            {act.cantidad !== undefined && (
                                                                <span className="ml-auto text-slate-600 tabular-nums dark:text-slate-300">
                                                                    {act.cantidad} u.
                                                                </span>
                                                            )}
                                                            {cambiaLote && lote && lote.cantidad_reservada > 0 && (
                                                                <p className="flex w-full items-start gap-1.5 text-xs text-amber-800 dark:text-amber-300">
                                                                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                                                                    {lote.cantidad_reservada} u. reservadas
                                                                    {lote.proformas_reservadas?.length
                                                                        ? ` en ${listaProformas(lote)}`
                                                                        : ' en proformas'}{' '}
                                                                    pasarán a este lote y vencimiento.
                                                                </p>
                                                            )}
                                                        </li>
                                                    );
                                                })}
                                                {item.creaciones.map((nuevo, idx) => (
                                                    <li key={`n-${idx}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2">
                                                        <span className="inline-flex items-center rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700 ring-1 ring-sky-600/20 ring-inset dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30">
                                                            Nuevo
                                                        </span>
                                                        <span className="font-mono text-slate-900 dark:text-slate-100">
                                                            {nuevo.lote || 'Sin lote'}
                                                        </span>
                                                        {nuevo.fecha && (
                                                            <span className="text-slate-600 dark:text-slate-300">vence {nuevo.fecha}</span>
                                                        )}
                                                        <span className="ml-auto text-slate-600 tabular-nums dark:text-slate-300">
                                                            {nuevo.cantidad} u.
                                                        </span>
                                                    </li>
                                                ))}
                                                {item.transferencias.map((trans, idx) => (
                                                    <li key={`t-${idx}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2">
                                                        <span className="inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 ring-1 ring-violet-600/20 ring-inset dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/30">
                                                            Transferir
                                                        </span>
                                                        <span className="font-mono text-slate-900 dark:text-slate-100">{trans.origen_lote}</span>
                                                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                                                        <span className="font-mono text-slate-900 dark:text-slate-100">{trans.destino_lote}</span>
                                                        <span className="ml-auto text-slate-600 tabular-nums dark:text-slate-300">
                                                            {trans.cantidad} u.
                                                        </span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-slate-800">
                                <button
                                    type="button"
                                    onClick={() => setMostrarResumen(false)}
                                    className="inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                    Volver
                                </button>
                                <button
                                    type="button"
                                    onClick={confirmarEnvio}
                                    disabled={guardando}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-4 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    <Check className="h-4 w-4" />
                                    Confirmar y guardar
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Buscador de productos */}
                <div className="sticky top-0 z-10 -mx-4 bg-background/90 px-4 py-2 backdrop-blur md:-mx-6 md:px-6">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative w-full max-w-md">
                            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <input
                                type="search"
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                onKeyDown={(e) => e.key === 'Escape' && setBusqueda('')}
                                placeholder="Buscar producto por nombre, SKU, ID o lote…"
                                aria-label="Buscar producto"
                                className="h-9 w-full rounded-md border border-slate-200 bg-white pr-9 pl-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-slate-800"
                            />
                            {busqueda && (
                                <button
                                    type="button"
                                    onClick={() => setBusqueda('')}
                                    title="Limpiar búsqueda (Esc)"
                                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            )}
                        </div>
                        <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400" aria-live="polite">
                            {busqueda.trim() ? `${detallesVisibles.length} de ${detalles.length} productos` : `${detalles.length} productos`}
                        </span>
                    </div>
                </div>

                {/* Form: una sola tabla; cada producto agrupa sus lotes actuales, transferencias y lotes nuevos */}
                <form onSubmit={mostrarResumenCambios} className="flex flex-1 flex-col gap-4">
                    {detallesVisibles.length === 0 && (
                        <div className={`${CARD} border-dashed p-8 text-center`}>
                            <p className="text-sm text-slate-600 dark:text-slate-300">Ningún producto coincide con «{busqueda.trim()}».</p>
                            <button
                                type="button"
                                onClick={() => setBusqueda('')}
                                className="mt-3 text-sm font-medium text-slate-900 underline-offset-2 hover:underline dark:text-slate-100"
                            >
                                Limpiar búsqueda
                            </button>
                        </div>
                    )}
                    {detallesVisibles.length > 0 && (
                        <div className={`${CARD} overflow-x-auto`}>
                            <table className="w-full min-w-[1080px] text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] tracking-wider text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                    <tr>
                                        <th
                                            scope="col"
                                            className="w-72 border-r border-slate-200 px-4 py-2 text-left font-medium dark:border-slate-800"
                                        >
                                            Producto
                                        </th>
                                        <th scope="col" className="px-3 py-2 text-left font-medium">
                                            Lote
                                        </th>
                                        <th scope="col" className="px-3 py-2 text-left font-medium">
                                            Vencimiento
                                        </th>
                                        <th scope="col" className="px-3 py-2 text-right font-medium">
                                            Total
                                        </th>
                                        <th scope="col" className="px-3 py-2 text-right font-medium">
                                            Disponible
                                        </th>
                                        <th scope="col" className="px-3 py-2 text-right font-medium">
                                            Reservado
                                        </th>
                                        <th scope="col" className="px-3 py-2 text-right font-medium">
                                            Cantidad
                                        </th>
                                        <th scope="col" className="px-3 py-2 text-left font-medium">
                                            Mover
                                        </th>
                                    </tr>
                                </thead>
                                {detallesVisibles.map((detalle, iDetalle) => {
                                    const nuevos = stockNuevo[detalle.id] || [];
                                    const transDetalle = transferencias[detalle.id] || [];
                                    const historialAbierto = movimientosExpandidos[detalle.id] || false;
                                    const cantidadDe = (stock: { id: number; cantidad: number }) =>
                                        stockAnteriorActualizar[detalle.id]?.[stock.id]?.cantidad ?? stock.cantidad;

                                    // Parte de la cantidad que se puede mover: lo reservado se queda en el lote (sus proformas apuntan a él)
                                    const movibleDe = (stock: PageProps['detalles'][number]['stock_registrados'][number]) =>
                                        Math.max(0, Math.min(cantidadDe(stock) - stock.cantidad_reservada, stock.cantidad_disponible));

                                    // "Mover a…": pasar la parte disponible a un lote nuevo o transferirla a otro lote existente
                                    const moverCantidad = (stock: PageProps['detalles'][number]['stock_registrados'][number], destino: string) => {
                                        const cantidadATransferir = movibleDe(stock);
                                        if (!destino || cantidadATransferir <= 0) return;

                                        if (destino === 'nuevo') {
                                            setStockNuevo((prev) => {
                                                const lista = [...(prev[detalle.id] || [])];
                                                const fila = {
                                                    cantidad: cantidadATransferir,
                                                    lote: stock.lote || '',
                                                    fecha_vencimiento: stock.fecha_vencimiento ? stock.fecha_vencimiento.split('T')[0] : '',
                                                };
                                                // Reutilizar una fila recién agregada y todavía vacía; si no, agregar otra
                                                const vacia = lista.findIndex((f) => f.cantidad === 0 && !f.lote && !f.fecha_vencimiento);
                                                if (vacia >= 0) lista[vacia] = fila;
                                                else lista.push(fila);
                                                return { ...prev, [detalle.id]: lista };
                                            });
                                            setStockAnteriorActualizar((prev) => {
                                                const updated = { ...prev };
                                                if (!updated[detalle.id]) updated[detalle.id] = {};
                                                // En el lote origen queda lo que no se movió (como mínimo, lo reservado)
                                                updated[detalle.id][stock.id] = {
                                                    ...updated[detalle.id][stock.id],
                                                    cantidad: cantidadDe(stock) - cantidadATransferir,
                                                };
                                                return updated;
                                            });
                                        } else {
                                            setTransferencias((prev) => ({
                                                ...prev,
                                                [detalle.id]: [
                                                    ...(prev[detalle.id] || []),
                                                    { origen_stock_id: stock.id, destino_stock_id: Number(destino), cantidad: cantidadATransferir },
                                                ],
                                            }));
                                        }
                                    };

                                    const lotes = detalle.stock_registrados;
                                    const avisosReserva = lotes.filter((l) => l.cantidad_reservada > 0 && cambiaIdentidad(detalle.id, l.id)).length;
                                    const filasProducto = Math.max(1, lotes.length) + avisosReserva + transDetalle.length + nuevos.length;
                                    const fondoGrupo = iDetalle % 2 === 1 ? 'bg-slate-50/70 dark:bg-slate-800/20' : 'bg-white dark:bg-slate-900';

                                    // Celda del producto: abarca todas sus filas (lotes, transferencias y lotes nuevos)
                                    const celdaProducto = (
                                        <td rowSpan={filasProducto} className="border-r border-slate-200 px-4 py-3 align-top dark:border-slate-800">
                                            <p className="font-medium text-slate-900 dark:text-slate-100">{detalle.producto_nombre}</p>
                                            <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                                {detalle.producto_sku} ·{' '}
                                                <a
                                                    href={`/productos/${detalle.producto_id}/edit`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    title="Editar producto en otra pestaña"
                                                    className="inline-flex items-center gap-0.5 text-slate-600 hover:text-slate-900 hover:underline dark:text-slate-300 dark:hover:text-slate-100"
                                                >
                                                    ID {detalle.producto_id}
                                                    <ExternalLink className="h-3 w-3" />
                                                </a>
                                            </p>
                                            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11px]">
                                                {[
                                                    {
                                                        label: 'Comprado',
                                                        valor: detalle.cantidad_original,
                                                        clase: 'text-slate-900 dark:text-slate-100',
                                                    },
                                                    { label: 'Stock', valor: detalle.stock_total, clase: 'text-slate-900 dark:text-slate-100' },
                                                    {
                                                        label: 'Disponible',
                                                        valor: detalle.stock_disponible,
                                                        clase: 'text-emerald-700 dark:text-emerald-400',
                                                    },
                                                    {
                                                        label: 'Reservado',
                                                        valor: detalle.stock_reservado,
                                                        clase: 'text-amber-700 dark:text-amber-400',
                                                    },
                                                ].map(({ label, valor, clase }) => (
                                                    <div key={label} className="flex items-baseline justify-between gap-2">
                                                        <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                                                        <dd className={`font-semibold tabular-nums ${clase}`}>
                                                            {Number(valor).toLocaleString('es-BO', { maximumFractionDigits: 2 })}
                                                        </dd>
                                                    </div>
                                                ))}
                                            </dl>
                                            <div className="mt-2 flex flex-wrap items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => agregarStockNuevo(detalle.id)}
                                                    className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                    Lote nuevo
                                                </button>
                                                {detalle.movimientos && detalle.movimientos.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setMovimientosExpandidos((prev) => ({ ...prev, [detalle.id]: !prev[detalle.id] }))
                                                        }
                                                        aria-expanded={historialAbierto}
                                                        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                                    >
                                                        Historial ({detalle.movimientos.length})
                                                        {historialAbierto ? (
                                                            <ChevronUp className="h-3.5 w-3.5" />
                                                        ) : (
                                                            <ChevronDown className="h-3.5 w-3.5" />
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    );

                                    return (
                                        <tbody
                                            key={detalle.id}
                                            className={`border-t-2 border-slate-200 first:border-t-0 dark:border-slate-700 ${fondoGrupo}`}
                                        >
                                            {/* Lotes actuales */}
                                            {lotes.length === 0 && (
                                                <tr>
                                                    {celdaProducto}
                                                    <td colSpan={7} className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                                                        No hay lotes activos de este producto en el almacén.
                                                    </td>
                                                </tr>
                                            )}
                                            {lotes.map((stock, iLote) => {
                                                const vencido = isLoteVencido(stock.fecha_vencimiento);
                                                const otros = lotes.filter((s) => s.id !== stock.id);
                                                const td = `px-3 py-2 ${vencido ? 'bg-rose-50/70 dark:bg-rose-950/30' : ''}`;
                                                const avisarReserva = stock.cantidad_reservada > 0 && cambiaIdentidad(detalle.id, stock.id);
                                                return (
                                                    <Fragment key={stock.id}>
                                                        <tr className={iLote > 0 ? 'border-t border-slate-100 dark:border-slate-800' : ''}>
                                                            {iLote === 0 && celdaProducto}
                                                            <td className={td}>
                                                                <div className="flex items-center gap-2">
                                                                    <span
                                                                        title={`Registro de stock #${stock.id}`}
                                                                        className="w-12 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-center font-mono text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                                                                    >
                                                                        #{stock.id}
                                                                    </span>
                                                                    <input
                                                                        type="text"
                                                                        aria-label={`Lote del registro #${stock.id}`}
                                                                        value={
                                                                            stockAnteriorActualizar[detalle.id]?.[stock.id]?.nuevo_lote ||
                                                                            stock.lote ||
                                                                            ''
                                                                        }
                                                                        onChange={(e) =>
                                                                            actualizarStockAnterior(
                                                                                detalle.id,
                                                                                stock.id,
                                                                                'nuevo_lote',
                                                                                e.target.value,
                                                                            )
                                                                        }
                                                                        placeholder="Sin lote"
                                                                        className={`${claseInput} w-36 font-mono`}
                                                                    />
                                                                </div>
                                                            </td>
                                                            <td className={td}>
                                                                <div className="flex items-center gap-2">
                                                                    <input
                                                                        type="date"
                                                                        aria-label={`Vencimiento del registro #${stock.id}`}
                                                                        value={
                                                                            stockAnteriorActualizar[detalle.id]?.[stock.id]?.nueva_fecha ||
                                                                            (stock.fecha_vencimiento ? stock.fecha_vencimiento.split('T')[0] : '')
                                                                        }
                                                                        onChange={(e) =>
                                                                            actualizarStockAnterior(
                                                                                detalle.id,
                                                                                stock.id,
                                                                                'nueva_fecha',
                                                                                e.target.value,
                                                                            )
                                                                        }
                                                                        className={`${claseInput} w-36`}
                                                                    />
                                                                    {vencido && (
                                                                        <Tooltip>
                                                                            <TooltipTrigger asChild>
                                                                                <a
                                                                                    href={`/compras/lotes-vencimientos?producto_id=${detalle.producto_id}&estado_vencimiento=VENCIDO&vista=tabla`}
                                                                                    target="_blank"
                                                                                    rel="noopener noreferrer"
                                                                                    aria-label={`Lote vencido. Abrir Lotes y vencimientos de ${detalle.producto_nombre} para darlo de baja`}
                                                                                    className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-xs font-medium text-rose-700 transition hover:bg-rose-200 dark:bg-rose-900/40 dark:text-rose-300 dark:hover:bg-rose-900/60"
                                                                                >
                                                                                    <AlertTriangle className="h-3 w-3" />
                                                                                    Vencido
                                                                                    <ExternalLink className="h-3 w-3 opacity-70" />
                                                                                </a>
                                                                            </TooltipTrigger>
                                                                            <TooltipContent side="top" className="max-w-xs text-left">
                                                                                <p className="font-semibold">Lote vencido</p>
                                                                                <p>
                                                                                    Para darlo de baja, ve a{' '}
                                                                                    <strong>Compras → Lotes y vencimientos</strong>. Haz clic para
                                                                                    abrirlo en otra pestaña, ya filtrado por este producto.
                                                                                </p>
                                                                                {stock.cantidad_reservada > 0 && (
                                                                                    <p className="mt-1">
                                                                                        Tiene {stock.cantidad_reservada} unidad(es) reservada(s) en
                                                                                        proformas: revisa esas proformas antes de darlo de baja.
                                                                                    </p>
                                                                                )}
                                                                            </TooltipContent>
                                                                        </Tooltip>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className={`${td} text-right text-slate-900 tabular-nums dark:text-slate-100`}>
                                                                {stock.cantidad}
                                                            </td>
                                                            <td className={`${td} text-right text-emerald-700 tabular-nums dark:text-emerald-400`}>
                                                                {stock.cantidad_disponible}
                                                            </td>
                                                            <td className={`${td} text-right text-amber-700 tabular-nums dark:text-amber-400`}>
                                                                {stock.cantidad_reservada > 0 ? (
                                                                    <Tooltip>
                                                                        <TooltipTrigger asChild>
                                                                            <span className="cursor-help underline decoration-amber-400 decoration-dotted underline-offset-2">
                                                                                {stock.cantidad_reservada}
                                                                            </span>
                                                                        </TooltipTrigger>
                                                                        <TooltipContent side="top" className="max-w-xs text-left">
                                                                            <p className="font-semibold">Reservado en proformas</p>
                                                                            {(stock.proformas_reservadas ?? []).length > 0 ? (
                                                                                <ul className="mt-1 space-y-0.5">
                                                                                    {(stock.proformas_reservadas ?? []).map((p) => (
                                                                                        <li key={p.id}>
                                                                                            <a
                                                                                                href={`/proformas/${p.id}`}
                                                                                                target="_blank"
                                                                                                rel="noopener noreferrer"
                                                                                                className="font-mono underline underline-offset-2"
                                                                                            >
                                                                                                {p.numero}
                                                                                            </a>{' '}
                                                                                            · {p.cantidad} u.
                                                                                        </li>
                                                                                    ))}
                                                                                </ul>
                                                                            ) : null}
                                                                            <p className="mt-1">
                                                                                Estas unidades se quedan en este lote: Mover y reducir solo usan lo
                                                                                disponible. Si cambias el lote o el vencimiento, las proformas lo
                                                                                heredan.
                                                                            </p>
                                                                        </TooltipContent>
                                                                    </Tooltip>
                                                                ) : (
                                                                    stock.cantidad_reservada
                                                                )}
                                                            </td>
                                                            <td className={`${td} text-right`}>
                                                                <CantidadInput
                                                                    aria-label={`Cantidad del registro #${stock.id}`}
                                                                    title={
                                                                        stock.cantidad_reservada > 0
                                                                            ? `Mínimo ${stock.cantidad_reservada}: reservadas en proformas`
                                                                            : undefined
                                                                    }
                                                                    min={stock.cantidad_reservada}
                                                                    max={stock.cantidad}
                                                                    value={cantidadDe(stock)}
                                                                    onValor={(cantidad) =>
                                                                        setStockAnteriorActualizar((prev) => {
                                                                            const updated = { ...prev };
                                                                            if (!updated[detalle.id]) updated[detalle.id] = {};
                                                                            updated[detalle.id][stock.id] = {
                                                                                ...updated[detalle.id][stock.id],
                                                                                cantidad,
                                                                            };
                                                                            return updated;
                                                                        })
                                                                    }
                                                                />
                                                            </td>
                                                            <td className={td}>
                                                                <select
                                                                    value=""
                                                                    aria-label={`Mover la cantidad del registro #${stock.id}`}
                                                                    title="Mover la cantidad indicada a un lote nuevo o a otro lote"
                                                                    disabled={movibleDe(stock) <= 0}
                                                                    onChange={(e) => moverCantidad(stock, e.target.value)}
                                                                    className={`${claseInput} w-36 disabled:opacity-50`}
                                                                >
                                                                    <option value="">Mover a…</option>
                                                                    <option value="nuevo">Lote nuevo</option>
                                                                    {otros.map((o) => (
                                                                        <option key={o.id} value={o.id}>
                                                                            #{o.id} · {o.lote || 'Sin lote'} ({o.cantidad} u.)
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            </td>
                                                        </tr>
                                                        {avisarReserva && (
                                                            <tr>
                                                                <td colSpan={7} className="px-3 pb-2">
                                                                    <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
                                                                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                                                        <p>
                                                                            Este lote tiene <strong>{stock.cantidad_reservada} u. reservadas</strong>
                                                                            {stock.proformas_reservadas?.length ? (
                                                                                <> en {listaProformas(stock)}</>
                                                                            ) : (
                                                                                ' en proformas'
                                                                            )}
                                                                            . Las reservas siguen en este mismo registro, así que{' '}
                                                                            <strong>
                                                                                esas proformas pasarán a tener el nuevo lote y vencimiento
                                                                            </strong>
                                                                            . Verifica que las unidades reservadas realmente correspondan a ese lote.
                                                                        </p>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </Fragment>
                                                );
                                            })}

                                            {/* Transferencias entre lotes */}
                                            {transDetalle.map((trans, index) => {
                                                const origen = lotes.find((s) => s.id === trans.origen_stock_id);
                                                return (
                                                    <tr
                                                        key={`t-${index}`}
                                                        className="border-t border-slate-100 bg-violet-50/50 dark:border-slate-800 dark:bg-violet-950/20"
                                                    >
                                                        <td colSpan={5} className="px-3 py-2">
                                                            <div className="flex flex-wrap items-center gap-2 text-sm">
                                                                <span className="w-12 shrink-0 rounded bg-violet-100 px-1.5 py-0.5 text-center text-[11px] font-medium text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                                                                    Mover
                                                                </span>
                                                                <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                                                                    <span className="text-xs text-slate-500">#{origen?.id}</span>{' '}
                                                                    {origen?.lote || 'Sin lote'}{' '}
                                                                    <span className="text-xs text-slate-500">
                                                                        ({origen?.cantidad_disponible} disp.)
                                                                    </span>
                                                                </span>
                                                                <ArrowRight className="h-3.5 w-3.5 text-violet-500" />
                                                                <select
                                                                    value={trans.destino_stock_id}
                                                                    aria-label="Lote destino"
                                                                    onChange={(e) =>
                                                                        actualizarTransferencia(
                                                                            detalle.id,
                                                                            index,
                                                                            'destino_stock_id',
                                                                            parseInt(e.target.value),
                                                                        )
                                                                    }
                                                                    className={`${claseInput} w-48`}
                                                                >
                                                                    <option value={0}>-- Selecciona destino --</option>
                                                                    {lotes
                                                                        .filter((s) => s.id !== trans.origen_stock_id)
                                                                        .map((s) => (
                                                                            <option key={s.id} value={s.id}>
                                                                                #{s.id} · {s.lote || 'Sin lote'} ({s.cantidad} u.)
                                                                            </option>
                                                                        ))}
                                                                </select>
                                                            </div>
                                                        </td>
                                                        <td className="px-3 py-2 text-right">
                                                            <CantidadInput
                                                                max={origen?.cantidad_disponible || 0}
                                                                title={`Máximo ${origen?.cantidad_disponible ?? 0} disponibles${origen && origen.cantidad_reservada > 0 ? ` (${origen.cantidad_reservada} reservadas no se mueven)` : ''}`}
                                                                aria-label="Cantidad a transferir"
                                                                value={trans.cantidad}
                                                                onValor={(cantidad) =>
                                                                    actualizarTransferencia(detalle.id, index, 'cantidad', cantidad)
                                                                }
                                                            />
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => eliminarTransferencia(detalle.id, index)}
                                                                title="Quitar transferencia"
                                                                className="rounded-md p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                                                            >
                                                                <Trash2 className="h-4 w-4" />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}

                                            {/* Lotes nuevos */}
                                            {nuevos.map((nuevoStock, index) => (
                                                <tr
                                                    key={`n-${index}`}
                                                    className="border-t border-slate-100 bg-sky-50/50 dark:border-slate-800 dark:bg-sky-950/20"
                                                >
                                                    <td className="px-3 py-2">
                                                        <div className="flex items-center gap-2">
                                                            <span
                                                                title="Lote que se creará al guardar"
                                                                className="w-12 shrink-0 rounded bg-sky-100 px-1.5 py-0.5 text-center text-[11px] font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-300"
                                                            >
                                                                Nuevo
                                                            </span>
                                                            <input
                                                                type="text"
                                                                aria-label={`Lote nuevo ${index + 1}`}
                                                                value={nuevoStock.lote}
                                                                onChange={(e) => actualizarStockNuevo(detalle.id, index, 'lote', e.target.value)}
                                                                placeholder="Ej: LOTE-001"
                                                                className={`${claseInput} w-36 font-mono`}
                                                            />
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <input
                                                            type="date"
                                                            aria-label={`Vencimiento del lote nuevo ${index + 1}`}
                                                            value={nuevoStock.fecha_vencimiento}
                                                            onChange={(e) =>
                                                                actualizarStockNuevo(detalle.id, index, 'fecha_vencimiento', e.target.value)
                                                            }
                                                            className={`${claseInput} w-36`}
                                                        />
                                                    </td>
                                                    <td colSpan={3} className="px-3 py-2 text-right text-xs text-slate-400">
                                                        —
                                                    </td>
                                                    <td className="px-3 py-2 text-right">
                                                        <CantidadInput
                                                            aria-label={`Cantidad del lote nuevo ${index + 1}`}
                                                            value={nuevoStock.cantidad}
                                                            onValor={(cantidad) => actualizarStockNuevo(detalle.id, index, 'cantidad', cantidad)}
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => eliminarStockNuevo(detalle.id, index)}
                                                            title="Quitar lote nuevo"
                                                            className="rounded-md p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}

                                            {/* Historial de movimientos (desplegable, ocupa todo el ancho) */}
                                            {historialAbierto && detalle.movimientos.length > 0 && (
                                                <tr className="border-t border-slate-200 dark:border-slate-800">
                                                    <td colSpan={8} className="bg-slate-50 px-4 py-3 dark:bg-slate-950/40">
                                                        <p className={`${EYEBROW} mb-2`}>Historial de movimientos · {detalle.producto_nombre}</p>
                                                        <table className="w-full text-xs">
                                                            <thead className="text-[11px] tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                                                <tr>
                                                                    <th className="px-2 py-1 text-left font-medium">Fecha</th>
                                                                    <th className="px-2 py-1 text-left font-medium">Tipo</th>
                                                                    <th className="px-2 py-1 text-left font-medium">Lote</th>
                                                                    <th className="px-2 py-1 text-right font-medium">Anterior</th>
                                                                    <th className="px-2 py-1 text-right font-medium">Cantidad</th>
                                                                    <th className="px-2 py-1 text-right font-medium">Posterior</th>
                                                                    <th className="px-2 py-1 text-left font-medium">Referencia</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                                                {detalle.movimientos.map((mov) => (
                                                                    <tr key={mov.id}>
                                                                        <td className="px-2 py-1 whitespace-nowrap text-slate-700 dark:text-slate-300">
                                                                            {new Date(mov.fecha).toLocaleDateString('es-BO')}
                                                                        </td>
                                                                        <td className="px-2 py-1">
                                                                            <span
                                                                                className={`rounded px-1.5 py-0.5 font-medium ${
                                                                                    mov.tipo.includes('ENTRADA')
                                                                                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                                                                                        : mov.tipo.includes('SALIDA')
                                                                                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300'
                                                                                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                                                                }`}
                                                                            >
                                                                                {mov.tipo}
                                                                            </span>
                                                                        </td>
                                                                        <td className="px-2 py-1 font-mono text-slate-700 dark:text-slate-300">
                                                                            {mov.lote}
                                                                        </td>
                                                                        <td className="px-2 py-1 text-right text-slate-500 tabular-nums">
                                                                            {mov.cantidad_anterior.toFixed(2)}
                                                                        </td>
                                                                        <td
                                                                            className={`px-2 py-1 text-right font-semibold tabular-nums ${mov.cantidad < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}
                                                                        >
                                                                            {mov.cantidad > 0 ? '+' : ''}
                                                                            {mov.cantidad.toFixed(2)}
                                                                        </td>
                                                                        <td className="px-2 py-1 text-right text-slate-900 tabular-nums dark:text-slate-100">
                                                                            {mov.cantidad_posterior.toFixed(2)}
                                                                        </td>
                                                                        <td className="px-2 py-1 font-mono text-slate-500">{mov.referencia}</td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    );
                                })}
                            </table>
                        </div>
                    )}

                    {/* Barra de acciones fija */}
                    <div className="sticky bottom-0 z-30 -mx-4 mt-auto -mb-4 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:-mx-6 md:-mb-6 md:px-6 dark:border-slate-800 dark:bg-slate-900/95">
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                            <div className="flex items-center gap-6">
                                <div>
                                    <div className={EYEBROW}>Productos</div>
                                    <div className="text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">{detalles.length}</div>
                                </div>
                                <div>
                                    <div className={EYEBROW}>Cambios sin guardar</div>
                                    <div
                                        className={`text-sm font-semibold tabular-nums ${cambiosPendientes > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-slate-400'}`}
                                    >
                                        {cambiosPendientes}
                                    </div>
                                </div>
                            </div>
                            <div className="ml-auto flex items-center gap-2">
                                <Link
                                    href={`/compras/${compra.id}`}
                                    className="inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                    Cancelar
                                </Link>
                                <button
                                    type="submit"
                                    disabled={guardando || cambiosPendientes === 0}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-4 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    {guardando ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin" /> Guardando…
                                        </>
                                    ) : (
                                        <>
                                            <Check className="h-4 w-4" /> Guardar asignaciones
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </form>
            </div>
        </AppLayout>
    );
}
