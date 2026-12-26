import { preciosService } from '@/application/services/precios.service';
import type { Producto } from '@/domain/entities/ventas';
import { TOLERANCIA_COSTO, formatearCosto } from '@/lib/precios.utils';
import { formatCurrencyMinimalDecimals } from '@/lib/utils';
import { ModalComprasDiferenciaCostoComponent } from '@/presentation/components/precios/modal-compras-diferencia-costo';
import { Kbd } from '@/presentation/components/ui/kbd';
import { Loader2, Package } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import FarmaciaMedicamentoModal from './components/FarmaciaMedicamentoModal';
import ProductSearchBar from './components/ProductSearchBar';
import ProductoTableRow from './components/ProductoTableRow';
import type { ComboItem, DetalleProducto, ProductosTableProps } from './types';
import { claveLinea, validarTipoPrecio } from './utils';

// Producto en el formato que espera el modal de cascada de precios
type ProductoModalCascada = ComponentProps<typeof ModalComprasDiferenciaCostoComponent>['producto'];

interface EstadoModalCascada {
    isOpen: boolean;
    productoId: number | null;
    precioActual: number | null;
    precioCostoNuevo: number | null;
    productoData: ProductoModalCascada;
}

// Componentes iniciales de un combo: los obligatorios siempre; los opcionales si ya estaban elegidos
const inicializarItemsCombo = (detalle: DetalleProducto): ComboItem[] => {
    const seleccionados = new Set((detalle.combo_items_seleccionados || []).map((s) => s.id));
    return (detalle.producto?.combo_items || []).map((item) => {
        const incluido = item.es_obligatorio === true || seleccionados.has(item.id);
        return { ...item, _isChecked: incluido, incluido };
    });
};

export default function ProductosTable({
    productos,
    detalles,
    onAddProduct,
    onUpdateDetail,
    onUpdateDetailMultiple,
    onRemoveDetail,
    almacen_id,
    cliente_id,
    isClienteGeneral = false,
    manuallySelectedTipoPrecio = {},
    isCalculatingPrices = false,
    readOnly = false,
    tipo = 'compra',
    mostrarPesoEnvio = false,
    resumirDatosProducto = false,
    enlaceEditarProducto = false,
    ocultarRangos = false,
    enlaceReservas = false,
    onManualTipoPrecioChange,
    onComboItemsChange,
    default_tipo_precio_id,
    carritoCalculado,
    onDetallesActualizados,
    es_farmacia = false,
    permitirProductosSinStock = false,
    proformaConvertida = false,
}: ProductosTableProps) {
    // ── Foco: al agregar un producto desde el buscador, pasa a la cantidad de la fila nueva ──
    const tablaRef = useRef<HTMLDivElement>(null);
    const filaPorEnfocar = useRef<{ clave: string; indice?: number } | null>(null);
    const detallesPrevios = useRef(detalles);
    const handleAddProduct = useCallback(
        (producto: Producto) => {
            const pedido = { clave: String(producto.id) };
            filaPorEnfocar.current = pedido;
            onAddProduct(producto);
            // Si la página no lo agregó, no robar el cursor más tarde
            setTimeout(() => {
                if (filaPorEnfocar.current === pedido) filaPorEnfocar.current = null;
            }, 1500);
        },
        [onAddProduct],
    );
    // La fila se busca por su clave y por ser la que cambió: cada página agrega en otro lugar,
    // suma a la que ya existía (ventas) o repite el producto en otra línea (compras)
    useEffect(() => {
        const previos = detallesPrevios.current;
        detallesPrevios.current = detalles;
        const pedido = filaPorEnfocar.current;
        if (!pedido || readOnly) return;
        const cambiada = detalles.findIndex((d) => claveLinea(d) === pedido.clave && !previos.includes(d));
        const indice = pedido.indice ?? (cambiada >= 0 ? cambiada : detalles.findIndex((d) => claveLinea(d) === pedido.clave));
        if (indice < 0) return;
        filaPorEnfocar.current = null;
        const fila = tablaRef.current?.querySelectorAll<HTMLTableRowElement>('tr[data-fila-producto]')[indice];
        fila?.querySelector<HTMLInputElement>('[data-campo-fila]:not(:disabled)')?.focus();
    }, [detalles, readOnly]);

    // ── Teclado en la tabla: ↑ ↓ cambian de fila en la misma columna, Ctrl+Supr quita la fila ──
    // (Enter pasa al siguiente campo: ver avanzarConEnter)
    const manejarTeclas = (e: React.KeyboardEvent<HTMLTableSectionElement>) => {
        if (readOnly) return;
        const campo = e.target as HTMLElement;
        const fila = campo.closest<HTMLTableRowElement>('tr[data-fila-producto]');
        if (!fila) return;
        const filas = Array.from(e.currentTarget.querySelectorAll<HTMLTableRowElement>('tr[data-fila-producto]'));
        const indice = filas.indexOf(fila);

        if (e.ctrlKey && e.key === 'Delete') {
            e.preventDefault();
            if (e.repeat) return;
            if (filas.length > 1) {
                // Queda en la fila que ocupa su lugar o, si era la última, en la anterior
                filaPorEnfocar.current = { clave: '', indice: Math.min(indice, filas.length - 2) };
            } else {
                document.querySelector<HTMLInputElement>('[data-buscador-productos]')?.focus();
            }
            onRemoveDetail(indice);
            return;
        }

        // En las fechas las flechas cambian el día; en las listas, la opción
        if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !campo.matches('input[data-campo-fila]:not([type="date"])')) return;
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const destino = filas[indice + (e.key === 'ArrowDown' ? 1 : -1)];
        const mismaColumna = destino?.querySelector<HTMLInputElement>(`[data-campo-fila][aria-label="${campo.getAttribute('aria-label')}"]:not(:disabled)`);
        mismaColumna?.focus();
        mismaColumna?.select();
    };

    // ── Miniaturas faltantes ─────────────────────────────────────────────
    // Las líneas que no vienen del buscador (borradores, proformas, ediciones) no traen la imagen:
    // se piden juntas por id. "undefined" = no se sabe; "null" = el producto no tiene imagen.
    const [imagenesExtra, setImagenesExtra] = useState<Record<string, string | null>>({});
    const imagenesPedidas = useRef(new Set<string>());
    useEffect(() => {
        const faltantes = detalles
            .filter((d) => d.producto && d.producto.imagen === undefined)
            .map((d) => String(d.producto_id))
            .filter((id) => !imagenesPedidas.current.has(id));
        if (faltantes.length === 0) return;
        const unicos = Array.from(new Set(faltantes));
        unicos.forEach((id) => imagenesPedidas.current.add(id));
        fetch(`/api/app/productos/imagenes?ids=${unicos.join(',')}`, { headers: { Accept: 'application/json' } })
            .then((r) => (r.ok ? r.json() : null))
            .then((json) => json?.data && setImagenesExtra((prev) => ({ ...prev, ...json.data })))
            .catch(() => unicos.forEach((id) => imagenesPedidas.current.delete(id))); // se reintenta en el próximo cambio
    }, [detalles]);

    // ── Combos ───────────────────────────────────────────────────────────
    // Expandidos por línea (producto_id) y componentes por combo: no dependen del índice,
    // así borrar una fila de arriba no cambia qué combo está abierto.
    const [expandedCombos, setExpandedCombos] = useState<Record<string, boolean>>({});
    const [comboItemsMap, setComboItemsMap] = useState<Record<string, ComboItem[]>>({});
    const combosVistos = useRef(new Set<string>());

    // Cada combo con componentes se abre la primera vez que aparece (recién agregado o cargado del servidor)
    useEffect(() => {
        const nuevosExpandidos: Record<string, boolean> = {};
        const nuevosItems: Record<string, ComboItem[]> = {};
        // Un combo quitado y vuelto a agregar cuenta como nuevo
        const presentes = new Set(detalles.map(claveLinea));
        combosVistos.current.forEach((clave) => !presentes.has(clave) && combosVistos.current.delete(clave));
        detalles.forEach((detalle) => {
            const producto = detalle.producto;
            const clave = claveLinea(detalle);
            if (producto?.es_combo !== true || !producto.combo_items?.length || combosVistos.current.has(clave)) return;
            combosVistos.current.add(clave);
            nuevosExpandidos[clave] = true;
            nuevosItems[String(producto.id)] = inicializarItemsCombo(detalle);
        });
        if (Object.keys(nuevosExpandidos).length === 0) return;
        setExpandedCombos((prev) => ({ ...prev, ...nuevosExpandidos }));
        // No pisar componentes que el usuario ya ajustó
        setComboItemsMap((prev) => ({ ...nuevosItems, ...prev }));
    }, [detalles]);

    // ── Precios por rango: aplicar el tipo de precio que sugiere el carrito calculado ──
    useEffect(() => {
        if (!carritoCalculado || detalles.length === 0) return;

        const detallesActualizados = detalles.map((detalle) => {
            const detalleRango = carritoCalculado?.detalles?.find((dr: { producto_id: number | string }) => dr.producto_id === detalle.producto_id);
            // No tocar si el usuario eligió el tipo a mano o puso un precio personalizado ("otros")
            if (
                detalleRango &&
                detalleRango.tipo_precio_nombre !== null &&
                detalleRango.tipo_precio_nombre !== detalle.tipo_precio_nombre &&
                !manuallySelectedTipoPrecio[detalle.producto_id as number] &&
                detalle.tipo_precio_id !== null
            ) {
                return {
                    ...detalle,
                    tipo_precio_id: detalleRango.tipo_precio_id,
                    tipo_precio_nombre: detalleRango.tipo_precio_nombre,
                    precio_unitario: detalleRango.precio_unitario ?? detalle.precio_unitario,
                    subtotal: detalleRango.cantidad * (detalleRango.precio_unitario || detalle.precio_unitario),
                };
            }
            return detalle;
        });

        const huboCambios = detallesActualizados.some((det, idx) => JSON.stringify(det) !== JSON.stringify(detalles[idx]));
        if (huboCambios && onDetallesActualizados) onDetallesActualizados(detallesActualizados);
    }, [carritoCalculado, detalles, manuallySelectedTipoPrecio, onDetallesActualizados]);

    // ── Modal de cascada de precios (compras) ────────────────────────────
    const [modalCascada, setModalCascada] = useState<EstadoModalCascada>({
        isOpen: false,
        productoId: null,
        precioActual: null,
        precioCostoNuevo: null,
        productoData: null,
    });
    // Costo guardado desde el modal, por producto: se aplica a todas las filas de ese producto
    const [costosActualizados, setCostosActualizados] = useState<Record<string, number>>({});
    // Precios guardados desde el modal, por id: mantienen al día los avisos de la fila
    const [preciosGuardados, setPreciosGuardados] = useState<Record<string, number>>({});

    const handleGuardarPreciosModal = useCallback(
        async (cambios: Array<{ precio_id: number; precio_nuevo: number; porcentaje_ganancia: number; motivo: string }>) => {
            await preciosService.actualizarLote(cambios);
        },
        [],
    );
    const handlePreciosGuardados = useCallback((cambios: Array<{ id: number; precio: number }>) => {
        setPreciosGuardados((prev) => ({ ...prev, ...Object.fromEntries(cambios.map((c) => [String(c.id), c.precio])) }));
    }, []);
    const handleCostoActualizado = useCallback(
        (costo: number) => {
            const productoId = modalCascada.productoId;
            if (productoId != null) setCostosActualizados((prev) => ({ ...prev, [String(productoId)]: costo }));
        },
        [modalCascada.productoId],
    );
    const cerrarModalCascada = useCallback(() => setModalCascada((prev) => ({ ...prev, isOpen: false })), []);
    const abrirModalCascada = useCallback((_index: number, detalle: DetalleProducto) => {
        setModalCascada({
            isOpen: true,
            productoId: Number(detalle.producto_id),
            precioActual: detalle.precio_costo || null,
            precioCostoNuevo: detalle.precio_unitario || null,
            productoData: {
                id: Number(detalle.producto_id),
                nombre: detalle.producto?.nombre || 'Producto',
                sku: detalle.producto?.sku,
                precios: detalle.producto?.precios as NonNullable<ProductoModalCascada>['precios'],
            },
        });
    }, []);

    // ── Farmacia ─────────────────────────────────────────────────────────
    const [medicamentoSeleccionado, setMedicamentoSeleccionado] = useState<Producto | null>(null);

    // ── Edición de una línea ─────────────────────────────────────────────
    const handleUpdateDetail = (index: number, field: keyof DetalleProducto, value: number | string) => {
        const detalle = detalles[index];

        // Ventas: el precio escrito decide el tipo de precio (si no coincide con ninguno, queda como "otros")
        // Compras: el precio se edita libremente
        if (field === 'precio_unitario' && tipo === 'venta') {
            const precio = typeof value === 'string' ? parseFloat(value) : value;
            const { tipo_precio_id, tipo_precio_nombre } = validarTipoPrecio(detalle?.producto, precio, detalle?.tipo_precio_id);

            if (tipo_precio_id === null) {
                if (onUpdateDetailMultiple) {
                    onUpdateDetailMultiple(index, { precio_unitario: value, tipo_precio_id: null, tipo_precio_nombre: null });
                } else {
                    onUpdateDetail(index, field, value);
                    onUpdateDetail(index, 'tipo_precio_id', null as unknown as string);
                    onUpdateDetail(index, 'tipo_precio_nombre', null as unknown as string);
                }
                return;
            }
            if (onUpdateDetailMultiple && String(tipo_precio_id) !== String(detalle?.tipo_precio_id)) {
                onUpdateDetailMultiple(index, { precio_unitario: value, tipo_precio_id, tipo_precio_nombre });
                return;
            }
        }

        // Combos: al cambiar la cantidad se reenvían los componentes con su cantidad ORIGINAL por combo
        // (el backend multiplica por la cantidad de combos) y su estado de inclusión
        if (field === 'cantidad' && detalle?.producto?.es_combo) {
            const cantidadNueva = typeof value === 'number' ? value : parseInt(value, 10);
            const comboId = detalle.producto.id;
            if (!isNaN(cantidadNueva) && detalle.cantidad !== cantidadNueva && comboId) {
                const itemsDelMapa = comboItemsMap[String(comboId)];
                const actualizados = (detalle.producto.combo_items || []).map((item) => {
                    const delMapa = itemsDelMapa?.find((im) => im.id === item.id);
                    return { ...item, cantidad: item.cantidad, incluido: delMapa?.incluido ?? item.es_obligatorio !== false };
                });
                setComboItemsMap((prev) => ({ ...prev, [String(comboId)]: actualizados }));
                onComboItemsChange?.(index, actualizados);
            }
        }

        onUpdateDetail(index, field, value);
    };

    // ── Pie común: productos, unidades y suma de subtotales ──────────────
    const totalUnidades = detalles.reduce((suma, d) => suma + Number(d.cantidad || 0), 0);
    const totalSubtotal = detalles.reduce((suma, d) => suma + Number(d.subtotal || 0), 0);
    const pesoTotal = detalles.reduce((suma, d) => suma + Number(d.cantidad || 0) * Number(d.producto?.peso || 0), 0);
    const costoDe = (d: DetalleProducto) => costosActualizados[String(d.producto_id)] ?? (d.precio_costo || d.producto?.precio_costo || 0);
    const conCambioCosto =
        tipo === 'compra'
            ? detalles.filter((d) => {
                  const costo = costoDe(d);
                  return costo > 0 && Math.abs(d.precio_unitario - costo) > TOLERANCIA_COSTO;
              }).length
            : 0;
    // Columnas antes de Subtotal: Producto, Disp., Cantidad + (compra: Precio, Lote, Venc. | venta: Precio, Tipo de precio)
    const columnasAntesSubtotal = tipo === 'compra' ? 6 : 5;
    const columnasDatosProducto = tipo !== 'compra' && !resumirDatosProducto ? 3 : 0;
    const TH = 'px-2 py-2 text-[11px] font-semibold tracking-wider whitespace-nowrap text-slate-600 uppercase dark:text-slate-400';

    return (
        <div className="letra-grande mt-1">
            <ProductSearchBar
                tipo={tipo}
                almacen_id={almacen_id}
                cliente_id={cliente_id}
                isClienteGeneral={isClienteGeneral}
                readOnly={readOnly}
                es_farmacia={es_farmacia}
                permitirProductosSinStock={permitirProductosSinStock}
                onProductSelected={handleAddProduct}
                onMedicamentoInfo={setMedicamentoSeleccionado}
            />

            {detalles.length > 0 ? (
                <div ref={tablaRef} className="relative w-full overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                    {isCalculatingPrices && (
                        <div className="absolute top-1.5 right-2 z-10 inline-flex items-center gap-1.5 rounded-md bg-blue-50/95 px-2 py-1 text-[11px] font-medium text-blue-700 ring-1 ring-blue-200 dark:bg-blue-950/80 dark:text-blue-300 dark:ring-blue-900">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Actualizando precios…
                        </div>
                    )}

                    <table className="min-w-full">
                        <thead className="border-b border-blue-100 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                            <tr>
                                <th className={`${TH} w-full text-left`}>Producto</th>
                                <th className={`${TH} text-left`}>Disp.</th>
                                <th className={`${TH} text-right`}>Cantidad</th>
                                {tipo === 'compra' && (
                                    <>
                                        <th className={`${TH} text-right`}>Precio compra</th>
                                        <th className={`${TH} text-left`}>Lote</th>
                                        <th className={`${TH} text-left`}>Vencimiento</th>
                                    </>
                                )}
                                {tipo === 'venta' && (
                                    <>
                                        <th className={`${TH} text-right`}>Precio unit.</th>
                                        <th className={`${TH} text-left`}>Tipo de precio</th>
                                    </>
                                )}
                                <th className={`${TH} text-right`}>Subtotal</th>
                                {tipo === 'venta' && mostrarPesoEnvio && (
                                    <>
                                        <th className={`${TH} text-right`}>Peso</th>
                                    </>
                                )}
                                {columnasDatosProducto > 0 && (
                                    <>
                                        <th className={`${TH} text-left`}>Categoría</th>
                                        <th className={`${TH} text-left`}>Unidad</th>
                                        <th className={`${TH} text-left`}>Marca</th>
                                    </>
                                )}
                                <th className={`${TH} w-px`}>
                                    <span className="sr-only">Acciones</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody onKeyDown={manejarTeclas} className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                            {detalles.map((original, index) => {
                                // Costo y precios guardados desde el modal de cascada se reflejan en la fila
                                const costoGuardado = costosActualizados[String(original.producto_id)];
                                const detalle: DetalleProducto = {
                                    ...original,
                                    ...(costoGuardado !== undefined ? { precio_costo: costoGuardado } : {}),
                                    ...(original.producto
                                        ? {
                                              producto: {
                                                  ...original.producto,
                                                  imagen: original.producto.imagen ?? imagenesExtra[String(original.producto_id)],
                                                  precios: original.producto.precios?.map((p) =>
                                                      preciosGuardados[String(p.id)] !== undefined ? { ...p, precio: preciosGuardados[String(p.id)] } : p,
                                                  ),
                                              },
                                          }
                                        : {}),
                                };
                                const precioCosto =
                                    detalle.precio_costo || detalle.producto?.precio_costo || productos.find((p) => p.id === detalle.producto_id)?.precio_costo || 0;
                                const tieneDiferencia = tipo === 'compra' && precioCosto > 0 && Math.abs(detalle.precio_unitario - precioCosto) > TOLERANCIA_COSTO;
                                const clave = claveLinea(detalle);

                                return (
                                    <ProductoTableRow
                                        key={`${clave}-${index}`}
                                        detalle={detalle}
                                        index={index}
                                        tipo={tipo}
                                        readOnly={readOnly}
                                        es_farmacia={es_farmacia}
                                        comboExpandido={!!expandedCombos[clave]}
                                        onToggleCombo={() => setExpandedCombos((prev) => ({ ...prev, [clave]: !prev[clave] }))}
                                        comboItemsMap={comboItemsMap}
                                        setComboItemsMap={setComboItemsMap}
                                        onComboItemsChange={onComboItemsChange}
                                        onUpdateDetail={handleUpdateDetail}
                                        onUpdateDetailMultiple={onUpdateDetailMultiple}
                                        onRemoveDetail={onRemoveDetail}
                                        tieneDiferencia={tieneDiferencia}
                                        esAumento={precioCosto > 0 && detalle.precio_unitario > precioCosto}
                                        onAbrirModalCascada={abrirModalCascada}
                                        default_tipo_precio_id={default_tipo_precio_id}
                                        onManualTipoPrecioChange={onManualTipoPrecioChange}
                                        mostrarPesoEnvio={mostrarPesoEnvio}
                                        resumirDatosProducto={resumirDatosProducto}
                                        ocultarRangos={ocultarRangos || isClienteGeneral}
                                        enlaceEditarProducto={enlaceEditarProducto}
                                        enlaceReservas={enlaceReservas}
                                        proformaConvertida={proformaConvertida}
                                    />
                                );
                            })}
                        </tbody>
                        <tfoot className="border-t-2 border-blue-100 bg-blue-50/50 text-xs dark:border-slate-800 dark:bg-[#0e1620]">
                            <tr>
                                <td colSpan={columnasAntesSubtotal} className="px-2 py-2 text-slate-600 dark:text-slate-300">
                                    <span className="font-semibold text-slate-900 tabular-nums dark:text-slate-100">{detalles.length}</span>{' '}
                                    {detalles.length === 1 ? 'producto' : 'productos'}
                                    <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                                    <span className="font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                        {totalUnidades.toLocaleString('es-BO', { maximumFractionDigits: 3 })}
                                    </span>{' '}
                                    {totalUnidades === 1 ? 'unidad' : 'unidades'}
                                    {tipo === 'compra' && (
                                        <>
                                            <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                                            <span className={conCambioCosto > 0 ? 'font-medium text-amber-600 dark:text-amber-400' : ''}>
                                                {conCambioCosto === 0 ? 'Sin cambios de costo' : `${conCambioCosto} con cambio de costo`}
                                            </span>
                                        </>
                                    )}
                                </td>
                                <td className="px-2 py-2 text-right font-mono text-sm font-semibold whitespace-nowrap text-blue-700 tabular-nums dark:text-blue-300">
                                    {tipo === 'compra' ? formatearCosto(totalSubtotal) : formatCurrencyMinimalDecimals(totalSubtotal)}
                                </td>
                                {tipo === 'venta' && mostrarPesoEnvio && (
                                    <>
                                        <td className="px-2 py-2 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums dark:text-slate-100">
                                            {pesoTotal.toLocaleString('es-BO', { maximumFractionDigits: 3 })} kg
                                        </td>
                                    </>
                                )}
                                {columnasDatosProducto > 0 && <td colSpan={columnasDatosProducto} />}
                                <td />
                            </tr>
                        </tfoot>
                    </table>
                </div>
            ) : (
                <div className="flex flex-col items-center rounded-lg border border-dashed border-blue-200 bg-blue-50/30 px-4 py-8 text-center dark:border-slate-700 dark:bg-transparent">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                        <Package className="h-5 w-5" />
                    </span>
                    <p className="mt-2 text-sm font-medium text-slate-900 dark:text-slate-100">Sin productos</p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {readOnly ? 'Este documento no tiene productos.' : 'Busca un producto arriba y presiona Enter para agregarlo.'}
                    </p>
                </div>
            )}

            {!readOnly && detalles.length > 0 && (
                <p className="mt-1.5 hidden flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11px] text-slate-500 lg:flex dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                        <Kbd>Enter</Kbd> siguiente campo
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <Kbd>↑</Kbd>
                        <Kbd>↓</Kbd> cambiar de fila
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <Kbd>Ctrl + Supr</Kbd> quitar la fila
                    </span>
                </p>
            )}

            <ModalComprasDiferenciaCostoComponent
                isOpen={modalCascada.isOpen}
                onClose={cerrarModalCascada}
                producto={modalCascada.productoData}
                precioActual={modalCascada.precioActual}
                precioCostoNuevo={modalCascada.precioCostoNuevo}
                onActualizarPrecios={handleGuardarPreciosModal}
                onCostoActualizado={handleCostoActualizado}
                onPreciosGuardados={handlePreciosGuardados}
                onSuccess={cerrarModalCascada}
            />

            <FarmaciaMedicamentoModal producto={medicamentoSeleccionado} onClose={() => setMedicamentoSeleccionado(null)} />
        </div>
    );
}
