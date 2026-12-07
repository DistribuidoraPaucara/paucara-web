import { Fragment } from 'react';
import { Boxes, Check } from 'lucide-react';
import { formatCurrencyWith2Decimals } from '@/lib/utils';
import type { ComboItem, DetalleProducto } from '../types';
import { fondoFila } from '../utils';

interface ComboExpandedRowsProps {
    detalle: DetalleProducto;
    index: number;
    tipo: 'compra' | 'venta';
    readOnly?: boolean;
    comboItemsMap: Record<string, ComboItem[]>;
    setComboItemsMap: React.Dispatch<React.SetStateAction<Record<string, ComboItem[]>>>;
    onComboItemsChange?: (detailIndex: number, items: ComboItem[]) => void;
    mostrarPesoEnvio?: boolean;
    resumirDatosProducto?: boolean;
}

export default function ComboExpandedRows({
    detalle,
    index,
    tipo,
    readOnly = false,
    comboItemsMap,
    setComboItemsMap,
    onComboItemsChange,
    mostrarPesoEnvio = false,
    resumirDatosProducto = false,
}: ComboExpandedRowsProps) {
    const comboId = detalle.producto?.id;
    if (detalle.producto?.es_combo !== true || !comboId) return null;

    const todosLosItems: ComboItem[] = detalle.producto.combo_items || detalle.combo_items || [];
    // Opcionales elegidos por el usuario (guardados en la proforma)
    const idsSeleccionados = new Set((detalle.combo_items_seleccionados || []).map((item) => item.id));
    // Cantidades actualizadas, si el combo ya pasó por el mapa
    const itemsDelMapa = comboItemsMap[String(comboId)];

    // Los obligatorios SIEMPRE están incluidos; los opcionales, según lo seleccionado
    const itemsAMostrar: ComboItem[] = todosLosItems.map((item) => ({
        ...item,
        cantidad: itemsDelMapa?.find((i) => i.id === item.id)?.cantidad ?? item.cantidad,
        _isChecked: item.es_obligatorio === true ? true : idsSeleccionados.has(item.id),
    }));

    const cantidadALlevar = detalle.grupo_opcional?.cantidad_a_llevar;
    const itemsSeleccionados = itemsAMostrar.filter((i) => i._isChecked === true);
    const totalItems = itemsAMostrar.length;
    const cantidadCombos = Number(detalle.cantidad || 1);
    const obligatorios = itemsAMostrar.filter((i) => i.es_obligatorio);
    // Mismas columnas que la fila padre: así cada dato cae bajo su encabezado
    const esCompra = tipo === 'compra';
    const columnasPeso = !esCompra && mostrarPesoEnvio ? 2 : 0;
    const columnasDatos = !esCompra && !resumirDatosProducto ? 3 : 0;
    const totalColumnas = (esCompra ? 8 : 7) + columnasPeso + columnasDatos;
    const celda = 'px-3 py-1.5 align-middle';

    const alternarItem = (itemIndex: number, incluido: boolean) => {
        const nuevosItems = itemsAMostrar.map((it, i) => (i === itemIndex ? { ...it, _isChecked: incluido } : it));
        setComboItemsMap((prev) => ({ ...prev, [String(comboId)]: nuevosItems }));
        onComboItemsChange?.(index, nuevosItems);
    };

    return (
        <Fragment key={`combo-${index}`}>
            {/* Resumen del combo */}
            <tr className={fondoFila(index)}>
                <td colSpan={totalColumnas} className="border-l-2 border-slate-300 py-1.5 pr-3 pl-8 dark:border-slate-600">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-900 dark:text-slate-100">
                            <Boxes className="h-3.5 w-3.5 text-slate-400" />
                            Componentes
                            <span className="font-normal text-slate-500 tabular-nums dark:text-slate-400">
                                ({itemsSeleccionados.length} de {totalItems})
                            </span>
                        </span>
                        {obligatorios.length > 0 && (
                            <span>
                                <span className="text-slate-500 dark:text-slate-400">Fijo por combo:</span>{' '}
                                <span className="font-mono">
                                    {obligatorios.map((i) => `${i.cantidad}×${i.producto_sku || i.producto_nombre}`).join(' + ')}
                                </span>
                            </span>
                        )}
                        {cantidadALlevar && (
                            <span className="rounded bg-sky-50 px-1.5 py-0.5 font-medium text-sky-700 ring-1 ring-sky-600/20 ring-inset dark:bg-sky-900/20 dark:text-sky-300">
                                Elegir {cantidadALlevar} opcional{cantidadALlevar !== 1 ? 'es' : ''}
                            </span>
                        )}
                    </div>
                </td>
            </tr>

            {/* Componentes, alineados con las columnas de la tabla */}
            {itemsAMostrar.map((item, itemIndex) => {
                const incluido = item._isChecked === true;
                const cantidadTotal = Number(item.cantidad || 0) * cantidadCombos;
                const stock = Number(item.stock_disponible ?? 0);
                const faltan = Math.max(0, cantidadTotal - stock);
                return (
                    <tr
                        key={`combo-item-${index}-${itemIndex}`}
                        className={`text-sm ${fondoFila(index)} ${incluido ? '' : 'text-slate-400 dark:text-slate-500'}`}
                    >
                        {/* Producto */}
                        <td className={`${celda} border-l-2 border-slate-300 pl-8 dark:border-slate-600`}>
                            <div className="flex items-center gap-2">
                                {item.es_obligatorio === false ? (
                                    <input
                                        type="checkbox"
                                        checked={incluido}
                                        disabled={readOnly}
                                        onChange={(e) => alternarItem(itemIndex, e.target.checked)}
                                        className="h-3.5 w-3.5 shrink-0 cursor-pointer rounded border-slate-300 accent-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:accent-slate-100"
                                        title={readOnly ? (incluido ? 'Incluido' : 'No incluido') : incluido ? 'Quitar del combo' : 'Incluir en el combo'}
                                    />
                                ) : (
                                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="Obligatorio" />
                                )}
                                <div className="min-w-0">
                                    <div className={`leading-snug ${incluido ? 'text-slate-800 dark:text-slate-200' : 'line-through'}`}>
                                        {item.producto_nombre}
                                    </div>
                                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                        {item.producto_sku && <span className="font-mono uppercase">{item.producto_sku}</span>}
                                        <span>{item.es_obligatorio ? 'Obligatorio' : 'Opcional'}</span>
                                    </div>
                                </div>
                            </div>
                        </td>

                        {/* Disp. */}
                        <td className={`${celda} whitespace-nowrap`}>
                            <div className="flex items-center gap-1.5" title={`Stock disponible: ${stock}`}>
                                <span
                                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                        !incluido ? 'bg-slate-300 dark:bg-slate-600' : faltan > 0 ? 'bg-rose-500' : stock - cantidadTotal < 5 ? 'bg-amber-500' : 'bg-emerald-500'
                                    }`}
                                />
                                <span className="tabular-nums">{stock}</span>
                            </div>
                            {incluido && faltan > 0 && <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400">Faltan {faltan}</div>}
                        </td>

                        {/* Cantidad total = por combo × combos */}
                        <td className={`${celda} text-right whitespace-nowrap`}>
                            <div className={`font-medium tabular-nums ${incluido ? 'text-slate-900 dark:text-slate-100' : ''}`}>
                                {cantidadTotal.toLocaleString('es-BO', { maximumFractionDigits: 2 })}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                {item.cantidad} × {cantidadCombos}
                            </div>
                        </td>

                        {/* Precio */}
                        <td className={`${celda} text-right text-xs whitespace-nowrap tabular-nums`}>
                            {formatCurrencyWith2Decimals(item.precio_unitario || 0)}
                        </td>

                        {/* Compra: lote y vencimiento · Venta: tipo de precio */}
                        {esCompra ? (
                            <>
                                <td className={celda} />
                                <td className={celda} />
                            </>
                        ) : (
                            <td className={celda} />
                        )}

                        {/* Subtotal referencial (cantidad total × precio): los incluidos suman el subtotal del combo; el cobro va en la línea del combo */}
                        <td
                            className={`${celda} text-right text-xs whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400`}
                            title={`Referencial: ${cantidadTotal} × ${formatCurrencyWith2Decimals(item.precio_unitario || 0)}`}
                        >
                            {incluido ? formatCurrencyWith2Decimals(cantidadTotal * Number(item.precio_unitario || 0)) : '—'}
                        </td>

                        {columnasPeso > 0 && (
                            <>
                                <td className={celda} />
                                <td className={celda} />
                            </>
                        )}

                        {columnasDatos > 0 && (
                            <>
                                <td className={`${celda} text-xs`}>{item.producto_categoria || '—'}</td>
                                <td className={`${celda} text-xs`}>{item.unidad_medida_nombre || '—'}</td>
                                <td className={`${celda} text-xs`}>{item.producto_marca || '—'}</td>
                            </>
                        )}

                        {/* Acciones */}
                        <td className={celda} />
                    </tr>
                );
            })}
        </Fragment>
    );
}
