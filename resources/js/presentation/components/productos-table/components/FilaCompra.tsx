import { formatearCosto } from '@/lib/precios.utils';
import { formatCurrency } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/presentation/components/ui/tooltip';
import { AlertTriangle, Tag } from 'lucide-react';
import type { DetalleProducto, FilaBaseProps } from '../types';
import { BTN_ACCION, HOVER_FILA, INPUT, claveLinea, esPrecioCosto, fondoFila, mananaLocal, nombreDe, normalizarFechaInput } from '../utils';
import { avanzarConEnter, CeldaAcciones, CeldaProducto, CeldaStock, InputNumerico } from './celdas';

interface FilaCompraProps extends FilaBaseProps {
    tieneDiferencia: boolean;
    esAumento: boolean;
    onAbrirModalCascada: (index: number, detalle: DetalleProducto) => void;
}

const CELDA = 'px-3 py-2 align-top';

// Precio por unidad de venta en productos fraccionados
const precioPorUnidad = (detalle: DetalleProducto): string | null => {
    if (!detalle.es_fraccionado || !detalle.conversiones?.length) return null;
    const unidadActual = detalle.unidad_venta_id || detalle.unidad_medida_id;
    if (unidadActual === detalle.unidad_medida_id) return `${formatCurrency(detalle.precio_unitario)} / ${detalle.unidad_medida_nombre || 'Base'}`;
    const conversion = detalle.conversiones.find((c) => c.unidad_destino_id === unidadActual);
    if (conversion && conversion.factor_conversion > 0) {
        return `${formatCurrency(detalle.precio_unitario / conversion.factor_conversion)} / ${conversion.unidad_destino_nombre || `Unidad ${conversion.unidad_destino_id}`}`;
    }
    return 'N/A';
};

export default function FilaCompra({
    detalle,
    index,
    readOnly,
    es_farmacia,
    esCombo,
    comboExpandido,
    onToggleCombo,
    onUpdateDetail,
    onRemoveDetail,
    tieneDiferencia,
    esAumento,
    onAbrirModalCascada,
}: FilaCompraProps) {
    const producto = detalle.producto;
    const precioCosto = Number(detalle.precio_costo || producto?.precio_costo || 0);
    const porcentaje = precioCosto > 0 ? ((detalle.precio_unitario - precioCosto) / precioCosto) * 100 : 0;
    const textoPorcentaje =
        Math.abs(porcentaje) < 0.01
            ? '<0,01 %'
            : `${porcentaje > 0 ? '+' : '−'}${Math.abs(porcentaje).toLocaleString('es-BO', { maximumFractionDigits: 2 })} %`;
    // Precios de venta que quedarían por debajo del nuevo precio de compra
    const preciosSuperados = (producto?.precios ?? []).filter(
        (p) => !esPrecioCosto(p) && Number(p.precio) > 0 && detalle.precio_unitario > Number(p.precio),
    );
    const unidad = detalle.unidad_medida_nombre || nombreDe(producto?.unidad_medida);
    // El servidor exige un vencimiento posterior a hoy (after:today)
    const vencimientoMinimo = mananaLocal();
    const fechaVencimiento = normalizarFechaInput(detalle.fecha_vencimiento);
    const vencimientoInvalido = !readOnly && !!fechaVencimiento && fechaVencimiento < vencimientoMinimo;
    // Lote sin fecha de vencimiento: aviso (no bloquea el guardado)
    const faltaVencimiento = !readOnly && !!detalle.lote && !fechaVencimiento;
    const porUnidad = precioPorUnidad(detalle);

    return (
        <tr
            data-fila-producto={claveLinea(detalle)}
            onKeyDown={avanzarConEnter}
            className={`text-sm transition-colors ${
                tieneDiferencia
                    ? esAumento
                        ? 'bg-amber-50/70 dark:bg-amber-950/20'
                        : 'bg-emerald-50/70 dark:bg-emerald-950/20'
                    : `${fondoFila(index)} ${HOVER_FILA}`
            }`}
        >
            <CeldaProducto detalle={detalle} className={CELDA} enlaceEditar mostrarIdYMarca es_farmacia={es_farmacia} />

            <CeldaStock detalle={detalle} className={CELDA} modo="compra" />

            {/* Cantidad (entera: el servidor rechaza decimales) */}
            <td className={`${CELDA} text-right`}>
                <InputNumerico
                    etiqueta="Cantidad"
                    entero
                    valor={detalle.cantidad}
                    disabled={readOnly}
                    placeholder="0"
                    onValor={(n) => onUpdateDetail(index, 'cantidad', n)}
                    className="w-20"
                />
                {unidad && <div className="mt-0.5 text-right text-[11px] text-slate-500 dark:text-slate-400">{unidad}</div>}
            </td>

            {/* Precio de compra frente al costo registrado */}
            <td className={`${CELDA} text-right`}>
                <InputNumerico
                    etiqueta="Precio de compra"
                    valor={detalle.precio_unitario}
                    disabled={readOnly}
                    placeholder="0.0000"
                    onValor={(n) => onUpdateDetail(index, 'precio_unitario', n)}
                    className={`w-28 font-mono ${
                        tieneDiferencia ? (esAumento ? 'border-amber-400 dark:border-amber-600' : 'border-emerald-400 dark:border-emerald-600') : ''
                    }`}
                />
                <div className="mt-0.5 ml-auto flex h-5 w-28 items-center justify-end text-[11px] whitespace-nowrap">
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <span
                                tabIndex={0}
                                className={`cursor-help ${
                                    !tieneDiferencia
                                        ? 'text-slate-500 dark:text-slate-400'
                                        : esAumento
                                          ? 'font-semibold text-amber-600 dark:text-amber-400'
                                          : 'font-semibold text-emerald-600 dark:text-emerald-400'
                                }`}
                            >
                                {tieneDiferencia
                                    ? `${esAumento ? '↑' : '↓'} ${textoPorcentaje.replace(/^[+−]/, '')}`
                                    : precioCosto > 0
                                      ? `Reg. ${formatearCosto(precioCosto)}`
                                      : 'No registrado'}
                                {preciosSuperados.length > 0 && <AlertTriangle className="ml-1 inline h-3 w-3 text-rose-600 dark:text-rose-400" />}
                            </span>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" className="text-left">
                            <p>{precioCosto > 0 ? `Registrado: ${formatearCosto(precioCosto)}` : 'Sin costo registrado'}</p>
                            {tieneDiferencia && (
                                <p>
                                    Diferencia: {esAumento ? '↑' : '↓'} {formatearCosto(Math.abs(detalle.precio_unitario - precioCosto))} ({textoPorcentaje})
                                </p>
                            )}
                            {preciosSuperados.length > 0 && (
                                <div className="mt-1">
                                    <p className="font-semibold">Supera a:</p>
                                    {preciosSuperados.map((p) => (
                                        <p key={p.id}>
                                            {p.nombre}: {formatearCosto(Number(p.precio))}
                                        </p>
                                    ))}
                                </div>
                            )}
                        </TooltipContent>
                    </Tooltip>
                </div>
                {porUnidad && <div className="text-[11px] text-slate-500 dark:text-slate-400">{porUnidad}</div>}
            </td>

            {/* Lote */}
            <td className={CELDA}>
                <input
                    type="text"
                    disabled={readOnly}
                    value={detalle.lote || ''}
                    data-campo-fila
                    aria-label="Lote"
                    placeholder="Sin lote"
                    onChange={(e) => onUpdateDetail(index, 'lote', e.target.value)}
                    className={`${INPUT} w-28`}
                />
            </td>

            {/* Vencimiento */}
            <td className={CELDA}>
                <input
                    type="date"
                    disabled={readOnly}
                    data-campo-fila
                    aria-label="Fecha de vencimiento"
                    min={vencimientoMinimo}
                    aria-invalid={vencimientoInvalido}
                    value={fechaVencimiento}
                    onChange={(e) => onUpdateDetail(index, 'fecha_vencimiento', e.target.value)}
                    className={`${INPUT} w-36 ${
                        vencimientoInvalido ? 'border-rose-500 dark:border-rose-500' : faltaVencimiento ? 'border-amber-400 dark:border-amber-600' : ''
                    }`}
                />
                {vencimientoInvalido && <div className="mt-0.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">Debe ser posterior a hoy</div>}
                {faltaVencimiento && <div className="mt-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">Indica el vencimiento del lote</div>}
            </td>

            {/* Subtotal editable: despeja el precio (precio = subtotal ÷ cantidad) */}
            <td className={`${CELDA} text-right`}>
                <InputNumerico
                    etiqueta="Subtotal"
                    valor={detalle.subtotal}
                    disabled={readOnly || !(detalle.cantidad > 0)}
                    placeholder={detalle.cantidad > 0 ? '0.00' : 'Cantidad primero'}
                    title="Al cambiar el subtotal se calcula el precio: subtotal ÷ cantidad"
                    onValor={(n) => onUpdateDetail(index, 'subtotal', n)}
                    className="w-28 font-mono font-semibold"
                />
            </td>

            <CeldaAcciones
                className={CELDA}
                readOnly={readOnly}
                esCombo={esCombo}
                comboExpandido={comboExpandido}
                onToggleCombo={onToggleCombo}
                onQuitar={() => onRemoveDetail(index)}
            >
                {tieneDiferencia && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <button
                                type="button"
                                disabled={readOnly}
                                aria-label="Actualizar precios"
                                onClick={() => onAbrirModalCascada(index, detalle)}
                                className={`${BTN_ACCION} text-sky-600 hover:text-sky-700 dark:text-sky-400`}
                            >
                                <Tag className="h-4 w-4" />
                            </button>
                        </TooltipTrigger>
                        <TooltipContent side="top">Actualizar precios</TooltipContent>
                    </Tooltip>
                )}
            </CeldaAcciones>
        </tr>
    );
}
