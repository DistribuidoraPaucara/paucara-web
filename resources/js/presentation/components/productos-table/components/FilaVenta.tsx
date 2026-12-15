import { formatCurrencyMinimalDecimals, formatCurrencyWith2Decimals } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/presentation/components/ui/tooltip';
import { AlertTriangle, ChevronDown, Layers } from 'lucide-react';
import type { FilaBaseProps, RangoPrecio } from '../types';
import { HOVER_FILA, INPUT, claveLinea, esPrecioCosto, fondoFila, formatearPeso, formatearPrecioVenta, nombreDe, preciosDeVenta, stockDeLinea, tipoPrecioMostrado } from '../utils';
import { avanzarConEnter, CeldaAcciones, CeldaProducto, CeldaStock, InputNumerico } from './celdas';

interface FilaVentaProps extends FilaBaseProps {
    default_tipo_precio_id?: number | string;
    onManualTipoPrecioChange?: (productoId: number) => void;
    mostrarPesoEnvio: boolean;
    resumirDatosProducto: boolean;
    ocultarRangos: boolean;
    enlaceReservas: boolean;
    proformaConvertida: boolean;
}

const CELDA = 'px-2 py-1.5 align-middle';
// Selector compacto: misma base que los campos, con letra pequeña
const INPUT_XS = INPUT.replace('!text-sm', '!text-xs');

// Badge de reserva de la línea (proformas)
function BadgeReserva({ productoId, reservado, pedido, enlace }: { productoId: number | string; reservado: number; pedido: number; enlace: boolean }) {
    const completa = reservado > 0 && reservado >= pedido;
    const texto = reservado <= 0 ? 'Sin reserva' : completa ? 'Reservado' : `Reservado ${reservado} de ${pedido}`;
    const tono =
        reservado <= 0
            ? 'text-slate-500 dark:text-slate-400'
            : completa
              ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-600/15 ring-inset dark:bg-blue-500/10 dark:text-blue-300'
              : 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/20 ring-inset dark:bg-amber-900/20 dark:text-amber-300';
    const clase = `mt-1 inline-block rounded px-1.5 py-0.5 text-[11px] font-medium ${tono}`;
    return enlace ? (
        <a
            href={`/reservas/producto/${productoId}`}
            target="_blank"
            rel="noopener noreferrer"
            title="Ver reservas de este producto"
            className={`${clase} hover:underline`}
        >
            {texto}
        </a>
    ) : (
        <span title="Cantidad reservada para esta proforma" className={clase}>
            {texto}
        </span>
    );
}

// Precios por cantidad, resaltando el rango que aplica a la cantidad escrita
function TooltipRangos({ rangos, cantidad }: { rangos: RangoPrecio[]; cantidad: number }) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Precios por cantidad"
                    className="inline-flex h-8 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                    <Layers className="h-3.5 w-3.5" />
                </button>
            </TooltipTrigger>
            <TooltipContent side="top" className="text-left">
                <p className="mb-1 font-semibold">Precios por cantidad</p>
                {rangos.map((r, i) => {
                    const activo = cantidad >= r.cantidad_minima && (r.cantidad_maxima == null || cantidad <= r.cantidad_maxima);
                    return (
                        <p key={i} className={`tabular-nums ${activo ? 'font-semibold' : 'opacity-80'}`}>
                            {activo ? '▸ ' : ''}
                            {r.cantidad_minima}
                            {r.cantidad_maxima ? `–${r.cantidad_maxima}` : ' o más'} unid.:{' '}
                            {r.precio !== null ? `Bs ${Number(r.precio).toLocaleString('es-BO', { maximumFractionDigits: 4 })}` : 'sin precio'}
                            {r.tipo_precio_nombre ? ` (${r.tipo_precio_nombre})` : ''}
                        </p>
                    );
                })}
            </TooltipContent>
        </Tooltip>
    );
}

export default function FilaVenta({
    detalle,
    index,
    readOnly,
    es_farmacia,
    enlaceEditarProducto,
    esCombo,
    comboExpandido,
    onToggleCombo,
    onUpdateDetail,
    actualizarCampos,
    onRemoveDetail,
    default_tipo_precio_id,
    onManualTipoPrecioChange,
    mostrarPesoEnvio,
    resumirDatosProducto,
    ocultarRangos,
    enlaceReservas,
    proformaConvertida,
}: FilaVentaProps) {
    const producto = detalle.producto;
    const productoId = Number(detalle.producto_id);
    const cantidad = Number(detalle.cantidad || 0);
    const precio = Number(detalle.precio_unitario || 0);
    const { faltante, reservadoProforma } = stockDeLinea(detalle);
    const preciosVenta = preciosDeVenta(producto);
    const costo = Number(detalle.precio_costo || producto?.precio_costo || 0) || Number(producto?.precios?.find(esPrecioCosto)?.precio || 0);
    const sinPrecio = cantidad > 0 && precio <= 0;
    const bajoCosto = precio > 0 && costo > 0 && precio < costo - 0.005;
    const rangos = producto?.rangos ?? [];
    const peso = Number(producto?.peso || 0);

    // Escribir un precio distinto cuenta como selección manual del tipo de precio
    const cambiarPrecio = (n: number) => {
        onManualTipoPrecioChange?.(productoId);
        onUpdateDetail(index, 'precio_unitario', n);
    };

    const cambiarTipoPrecio = (valor: string) => {
        onManualTipoPrecioChange?.(productoId);
        if (valor === 'otros') {
            // Precio personalizado: se limpia el tipo y se mantiene el precio actual
            actualizarCampos({ tipo_precio_id: null, tipo_precio_nombre: null });
            return;
        }
        const elegido = preciosVenta.find((p) => String(p.tipo_precio_id) === valor);
        if (elegido) {
            actualizarCampos({
                tipo_precio_id: elegido.tipo_precio_id,
                tipo_precio_nombre: elegido.nombre || '',
                precio_unitario: Number(elegido.precio) || 0,
            });
        }
    };

    const tipoMostrado = tipoPrecioMostrado(detalle, default_tipo_precio_id);
    const tipoSeleccionado = preciosVenta.find((p) => String(p.tipo_precio_id) === tipoMostrado);
    // Precio especial: cualquier tipo distinto de "Precio Venta" o un precio manual → se marca en violeta
    const precioEspecial = tipoMostrado === 'otros' || (!!tipoSeleccionado && !/venta/i.test(tipoSeleccionado.nombre || ''));

    return (
        <tr data-fila-producto={claveLinea(detalle)} onKeyDown={avanzarConEnter} className={`text-sm transition-colors ${fondoFila(index)} ${HOVER_FILA}`}>
            <CeldaProducto
                detalle={detalle}
                className={CELDA}
                enlaceEditar={enlaceEditarProducto}
                resumirDatos={resumirDatosProducto}
                es_farmacia={es_farmacia}
            />

            <CeldaStock detalle={detalle} className={CELDA} modo="venta" oculto={proformaConvertida}>
                {detalle.reservado_proforma !== undefined && (
                    <BadgeReserva productoId={detalle.producto_id} reservado={reservadoProforma} pedido={cantidad} enlace={enlaceReservas} />
                )}
            </CeldaStock>

            {/* Cantidad */}
            <td className={`${CELDA} text-right`}>
                <InputNumerico
                    etiqueta="Cantidad"
                    valor={detalle.cantidad}
                    disabled={readOnly}
                    placeholder="0.00"
                    onValor={(n) => onUpdateDetail(index, 'cantidad', n)}
                    className={`w-16 ${faltante > 0 && !proformaConvertida ? 'border-rose-300 dark:border-rose-700' : ''}`}
                />
            </td>

            {/* Precio unitario */}
            <td className={`${CELDA} text-right`}>
                <InputNumerico
                    etiqueta="Precio unitario"
                    valor={precio}
                    formatear={formatearPrecioVenta}
                    disabled={readOnly}
                    placeholder="0"
                    onValor={cambiarPrecio}
                    // Salir del campo sin cambiar el precio no cuenta como selección manual
                    onSalir={(n) => Math.abs(n - precio) >= 0.005 && cambiarPrecio(n)}
                    className={`w-20 ${bajoCosto || sinPrecio ? 'border-rose-300 dark:border-rose-700' : ''}`}
                />
                {(bajoCosto || sinPrecio) && (
                    <div className="mt-0.5 flex items-center justify-end gap-1 text-[11px] font-medium whitespace-nowrap text-rose-600 dark:text-rose-400">
                        <AlertTriangle className="h-3 w-3" />
                        {sinPrecio ? 'Sin precio' : 'Bajo el costo'}
                    </div>
                )}
            </td>

            {/* Tipo de precio + precios por cantidad */}
            <td className={CELDA}>
                <div className="flex flex-nowrap items-center gap-1">
                    {preciosVenta.length <= 1 ? (
                        <span className="truncate text-xs text-slate-500 dark:text-slate-400">{detalle.tipo_precio_nombre || '—'}</span>
                    ) : (
                        <div className="relative">
                        {precioEspecial && (
                            <span className="pointer-events-none absolute top-1/2 left-2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-violet-500" />
                        )}
                        <select
                            disabled={readOnly}
                            value={tipoMostrado}
                            aria-label="Tipo de precio"
                            onChange={(e) => cambiarTipoPrecio(e.target.value)}
                            title={
                                tipoSeleccionado
                                    ? `${tipoSeleccionado.nombre || 'Tipo'} - ${formatCurrencyWith2Decimals(tipoSeleccionado.precio || 0)}`
                                    : 'Tipo de precio'
                            }
                            className={`${INPUT_XS} w-40 cursor-pointer appearance-none pr-7 ${
                                precioEspecial
                                    ? 'border-violet-300 bg-violet-50/60 pl-5 text-violet-800 dark:border-violet-500/40 dark:bg-violet-500/10 dark:text-violet-200'
                                    : ''
                            }`}
                        >
                            {!tipoMostrado && <option value="">Tipo de precio…</option>}
                            {preciosVenta.map((p) => (
                                <option key={p.id || p.tipo_precio_id} value={String(p.tipo_precio_id)}>
                                    {p.nombre || `Tipo ${p.tipo_precio_id}`} · Bs {Number(p.precio || 0).toLocaleString('es-BO', { maximumFractionDigits: 2 })}
                                </option>
                            ))}
                            <option value="otros">Otro (precio manual)</option>
                        </select>
                        <ChevronDown className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        </div>
                    )}

                    {!ocultarRangos && rangos.length > 0 && <TooltipRangos rangos={rangos} cantidad={cantidad} />}
                </div>
            </td>

            {/* Subtotal */}
            <td className={`${CELDA} text-right`}>
                <span className="font-mono font-semibold tracking-tight whitespace-nowrap text-slate-700 tabular-nums dark:text-slate-200">
                    {formatCurrencyMinimalDecimals(detalle.subtotal)}
                </span>
            </td>

            {/* Peso (ventas con envío) */}
            {mostrarPesoEnvio && (
                <>
                    {/* Peso total de la línea y, debajo, el unitario */}
                    <td className={`${CELDA} text-right text-xs whitespace-nowrap tabular-nums`} title={`Peso unitario: ${formatearPeso(peso)}`}>
                        <div className="font-medium text-slate-700 dark:text-slate-200">{formatearPeso(cantidad * peso)}</div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500">{formatearPeso(peso)} c/u</div>
                    </td>
                </>
            )}

            {!resumirDatosProducto && (
                <>
                    <td className={`${CELDA} text-xs whitespace-nowrap text-slate-600 dark:text-slate-300`}>{nombreDe(producto?.categoria) || '—'}</td>
                    <td className={`${CELDA} text-xs whitespace-nowrap text-slate-600 dark:text-slate-300`}>
                        {detalle.unidad_medida_nombre || nombreDe(producto?.unidad_medida) || '—'}
                    </td>
                    <td className={`${CELDA} text-xs whitespace-nowrap text-slate-600 dark:text-slate-300`}>{nombreDe(producto?.marca) || '—'}</td>
                </>
            )}

            <CeldaAcciones
                className={CELDA}
                readOnly={readOnly}
                esCombo={esCombo}
                comboExpandido={comboExpandido}
                onToggleCombo={onToggleCombo}
                onQuitar={() => onRemoveDetail(index)}
            />
        </tr>
    );
}
