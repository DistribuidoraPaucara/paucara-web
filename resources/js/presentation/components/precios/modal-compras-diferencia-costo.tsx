/**
 * Componente: Modal para actualizar cascada de precios por diferencia de costo
 *
 * Responsabilidad:
 * - Cargar precios del producto desde el backend
 * - Mostrar precio actual vs nuevo precio de compra
 * - Calcular y mostrar cascada de precios propuestos
 * - Permitir ajuste manual de precios/márgenes
 * - Guardar cambios
 */

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { formatCurrency } from '@/lib/compras.utils';
import { decimalesDePrecio, formatearCosto, TOLERANCIA_COSTO } from '@/lib/precios.utils';
import { NotificationService } from '@/infrastructure/services/notification.service';
import { useCascadaPreciosCompra } from '@/domain/hooks/useCascadaPreciosCompra';
import { preciosService } from '@/application/services/precios.service';
import type { PrecioProductoDTO } from '@/domain/entities/precios';

interface ModalComprasDiferenciaCostoProps {
    isOpen: boolean;
    onClose: () => void;
    producto: {
        id: number;
        nombre: string;
        sku?: string;
        precios?: PrecioProductoDTO[];
    } | null;
    precioActual: number | null;
    precioCostoNuevo: number | null;
    onActualizarPrecios?: (precios: Array<{
        precio_id: number;
        precio_nuevo: number;
        porcentaje_ganancia: number;
        motivo: string;
    }>) => Promise<void>;
    onSuccess?: () => void;
    /** Se llama tras guardar, solo si cambió la fila COSTO, con el costo nuevo */
    onCostoActualizado?: (costo: number) => void;
    /** Se llama tras guardar, con todos los precios que cambiaron */
    onPreciosGuardados?: (cambios: Array<{ id: number; precio: number }>) => void;
}

// Fuera del componente para que no se remonte en cada render (los inputs perderían el foco)
const Overlay: React.FC<{ onClose: () => void; children: React.ReactNode }> = ({ onClose, children }) => (
    <div className="fixed inset-0 z-[100] overflow-y-auto" role="dialog" aria-modal="true">
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]" onClick={onClose} />
        <div className="flex min-h-full items-center justify-center p-4">{children}</div>
    </div>
);

const BotonCerrarX: React.FC<{ onClose: () => void }> = ({ onClose }) => (
    <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar"
        className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300"
    >
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
    </button>
);

export const ModalComprasDiferenciaCostoComponent: React.FC<ModalComprasDiferenciaCostoProps> = ({
    isOpen,
    onClose,
    producto,
    precioActual,
    precioCostoNuevo,
    onActualizarPrecios,
    onSuccess,
    onCostoActualizado,
    onPreciosGuardados,
}) => {
    const [activeTab, setActiveTab] = useState<'precios'>('precios');
    const [guardando, setGuardando] = useState(false);
    const [cargandoPreciosApi, setCargandoPreciosApi] = useState(false);
    const [motivoActualizacion, setMotivoActualizacion] = useState('Cambio de costo en compra');
    const [inputsEditando, setInputsEditando] = useState<Record<number, { precio?: string; ganancia?: string }>>({});
    const [preciosCompletos, setPreciosCompletos] = useState<PrecioProductoDTO[] | null>(null);

    // ✅ CARGAR precios del backend cuando el modal se abre
    useEffect(() => {
        if (!isOpen || !producto?.id) {
            setPreciosCompletos(null);
            return;
        }

        const cargarPreciosDelProducto = async () => {
            setCargandoPreciosApi(true);
            try {
                // Obtener precios del producto desde el backend
                const precios = await preciosService.obtenerPreciosProducto(producto.id);
                setPreciosCompletos(precios || null);
            } catch (error) {
                console.error('Error cargando precios:', error);
                // No mostrar error si es un producto nuevo sin precios aún
                setPreciosCompletos(null);
            } finally {
                setCargandoPreciosApi(false);
            }
        };

        cargarPreciosDelProducto();
    }, [isOpen, producto?.id]);

    // ✅ USAR HOOK PERSONALIZADO para cascada de precios
    const {
        preciosPropuestos,
        error: errorCascada,
        calcularCascada,
        inicializarConPreciosActuales, // ✅ Nueva función para no auto-calcular
        actualizarPrecioPropuesto,
        actualizarGananciaPropuesta,
        validarCambios
    } = useCascadaPreciosCompra(
        preciosCompletos,
        precioActual,
        precioCostoNuevo
    );

    // ✅ MODIFICADO: Inicializar con precios actuales (SIN calcular cascada automáticamente)
    // El usuario verá los precios registrados y podrá decidir manualmente cuáles actualizar
    useEffect(() => {
        if (isOpen && preciosCompletos && preciosCompletos.length > 0) {
            // Inicializar precios propuestos con los valores ACTUALES (sin calcular cascada)
            inicializarConPreciosActuales();
        }
    }, [isOpen, preciosCompletos, inicializarConPreciosActuales]);

    // Handler: Cambio de precio propuesto
    const handleCambioPrecioPropuesto = (index: number, nuevoValor: number) => {
        actualizarPrecioPropuesto(index, nuevoValor);
    };

    // Handler: Cambio de ganancia propuesta
    const handleCambioGananciaPropuesta = (index: number, nuevoValor: number) => {
        actualizarGananciaPropuesta(index, nuevoValor);
    };

    // Handler para navegar entre inputs con Enter
    const handleKeyDownPrecio = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            // Aplicar el cambio
            const valor = e.currentTarget.value ? Number(e.currentTarget.value) : 0;
            handleCambioPrecioPropuesto(index, valor);
            setInputsEditando(prev => ({
                ...prev,
                [index]: { ...prev[index], precio: undefined }
            }));

            // Enfocar el input de ganancia de la misma fila
            const gananciaInput = e.currentTarget.closest('[data-precio-card]')?.querySelector<HTMLInputElement>('input[data-ganancia-input]');
            if (gananciaInput) {
                setTimeout(() => gananciaInput.focus(), 0);
            }
        }
    };

    const handleKeyDownGanancia = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            // Aplicar el cambio
            const valor = e.currentTarget.value ? Number(e.currentTarget.value) : 0;
            handleCambioGananciaPropuesta(index, valor);
            setInputsEditando(prev => ({
                ...prev,
                [index]: { ...prev[index], ganancia: undefined }
            }));

            // Enfocar el siguiente input de precio (del siguiente tipo de precio)
            // Obtener todos los inputs de precio en orden
            const allPrecioInputs = document.querySelectorAll('input[data-precio-input]') as NodeListOf<HTMLInputElement>;

            // Encontrar cuál es el input de precio en la fila actual
            const cardActual = e.currentTarget.closest('[data-precio-card]');
            const precioInputActual = cardActual?.querySelector('input[data-precio-input]');

            // Encontrar el índice del input actual
            const currentIndex = Array.from(allPrecioInputs).indexOf(precioInputActual as HTMLInputElement);

            // Enfocar el siguiente input de precio
            if (currentIndex !== -1 && currentIndex < allPrecioInputs.length - 1) {
                setTimeout(() => allPrecioInputs[currentIndex + 1].focus(), 0);
            }
        }
    };

    // Handler: Guardar cambios de precios
    const handleGuardarPrecios = async () => {
        if (!onActualizarPrecios) {
            NotificationService.warning('No hay función para guardar precios');
            return;
        }

        // Validar cambios
        const validacion = validarCambios();
        if (!validacion.esValido) {
            NotificationService.warning(validacion.mensaje);
            return;
        }

        // Validar motivo
        if (!motivoActualizacion.trim()) {
            NotificationService.warning('El motivo de la actualización es obligatorio');
            return;
        }

        // Preparar datos
        const preciosCambiados = validacion.preciosCambiados.map(p => ({
            precio_id: p.id,
            precio_nuevo: p.precio_propuesto,
            porcentaje_ganancia: p.porcentaje_ganancia_propuesto,
            motivo: motivoActualizacion.trim(),
        }));

        setGuardando(true);
        try {
            await onActualizarPrecios(preciosCambiados);

            onPreciosGuardados?.(validacion.preciosCambiados.map(p => ({ id: Number(p.id), precio: p.precio_propuesto })));

            const filaCosto = preciosPropuestos.find(p => p.tipo_codigo === 'COSTO');
            if (filaCosto && validacion.preciosCambiados.some(p => p.id === filaCosto.id)) {
                onCostoActualizado?.(filaCosto.precio_propuesto);
            }

            NotificationService.success(
                `✅ ${preciosCambiados.length} precio(s) actualizado(s) exitosamente`
            );
            if (onSuccess) onSuccess();
            onClose();
        } catch (error) {
            const mensaje = error instanceof Error ? error.message : 'Error desconocido al guardar precios';
            NotificationService.error(`Error: ${mensaje}`);
            console.error('❌ Error al actualizar precios:', error);
        } finally {
            setGuardando(false);
        }
    };

    if (!isOpen || !producto) {
        return null;
    }

    // Mismo lenguaje visual que Crear compra: tarjeta con acento superior de color, slate y cifras en mono
    const CARD =
        'relative flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-xl border border-t-2 border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900';
    const CELDA_INPUT =
        'block h-8 rounded-md border border-slate-200 bg-white px-2 text-right font-mono text-sm text-slate-900 tabular-nums outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/20';
    const KPI_LABEL = 'text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400';
    const BTN_SECUNDARIO =
        'inline-flex h-9 items-center rounded-md border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

    // Mostrar error si ocurrió
    if (errorCascada) {
        return createPortal(
            <Overlay onClose={onClose}>
                <div className={`${CARD} max-w-lg border-t-rose-500 dark:border-t-rose-500`}>
                    <div className="flex items-start justify-between gap-4 px-5 py-4">
                        <div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Error al calcular cascada</h3>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{errorCascada.mensaje}</p>
                        </div>
                        <BotonCerrarX onClose={onClose} />
                    </div>
                    <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                        <button type="button" onClick={onClose} className={BTN_SECUNDARIO}>
                            Cerrar
                        </button>
                    </div>
                </div>
            </Overlay>,
            document.body
        );
    }

    // Resumen del costo (franja bento)
    const costoActual = Number(precioActual || 0);
    const costoNuevo = Number(precioCostoNuevo ?? costoActual);
    const variacion = costoNuevo - costoActual;
    const variacionPct = costoActual > 0 ? (variacion / costoActual) * 100 : 0;
    const hayVariacion = Math.abs(variacion) > TOLERANCIA_COSTO;

    // Orden por tipo de precio sin perder el índice original (el hook trabaja por índice)
    const filas = preciosPropuestos
        .map((precio, index) => ({ precio, index }))
        .sort((a, b) => a.precio.tipo_precio_id - b.precio.tipo_precio_id);

    const esCambio = (p: (typeof preciosPropuestos)[number]) =>
        Math.abs(p.precio_propuesto - p.precio_actual) > (p.tipo_codigo === 'COSTO' ? TOLERANCIA_COSTO : 0.01);
    const totalCambios = preciosPropuestos.filter(esCambio).length;
    const cargando = cargandoPreciosApi || preciosPropuestos.length === 0;

    return createPortal(
        <Overlay onClose={onClose}>
            <div className={`${CARD} max-w-4xl border-t-blue-500 dark:border-t-blue-500`}>
                {/* Header */}
                <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
                    <div className="min-w-0">
                        <p className={KPI_LABEL}>Actualizar precios</p>
                        <h2 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50">{producto.nombre}</h2>
                        <p className="font-mono text-xs text-slate-500 dark:text-slate-400">SKU {producto.sku || 'N/A'}</p>
                    </div>
                    <BotonCerrarX onClose={onClose} />
                </div>

                {/* Franja bento: resumen del costo */}
                <div className="grid shrink-0 grid-cols-2 divide-slate-200 border-b border-slate-200 bg-slate-50/60 sm:grid-cols-4 sm:divide-x dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/40">
                    <div className="px-5 py-2.5">
                        <p className={KPI_LABEL}>Costo actual</p>
                        <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatearCosto(costoActual)}
                        </p>
                    </div>
                    <div className="px-5 py-2.5">
                        <p className={KPI_LABEL}>Costo compra</p>
                        <p className="font-mono text-sm font-semibold text-blue-600 tabular-nums dark:text-blue-400">
                            {formatearCosto(costoNuevo)}
                        </p>
                    </div>
                    <div className="px-5 py-2.5">
                        <p className={KPI_LABEL}>Variación</p>
                        <p
                            className={`font-mono text-sm font-semibold tabular-nums ${
                                !hayVariacion
                                    ? 'text-slate-500 dark:text-slate-400'
                                    : variacion > 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                            }`}
                        >
                            {hayVariacion ? `${variacion > 0 ? '↑' : '↓'} ${formatearCosto(Math.abs(variacion))}` : 'Sin cambio'}
                            {hayVariacion && costoActual > 0 && (
                                <span className="ml-1.5 text-xs font-medium">
                                    ({variacion > 0 ? '+' : ''}
                                    {variacionPct.toFixed(1)}%)
                                </span>
                            )}
                        </p>
                    </div>
                    <div className="px-5 py-2.5">
                        <p className={KPI_LABEL}>Precios a cambiar</p>
                        <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                            {totalCambios}
                            <span className="font-normal text-slate-400"> / {preciosPropuestos.length}</span>
                        </p>
                    </div>
                </div>

                {/* Tabla de precios */}
                <div className="min-h-0 flex-1 overflow-y-auto">
                    {cargando ? (
                        <div className="space-y-2 p-5" aria-live="polite">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {cargandoPreciosApi ? 'Cargando precios del producto…' : 'Cargando cascada de precios…'}
                            </p>
                            {Array.from({ length: 5 }).map((_, i) => (
                                <div key={i} className="h-8 animate-pulse rounded-md bg-slate-100 dark:bg-slate-800" />
                            ))}
                        </div>
                    ) : (
                        <table className="min-w-full text-sm">
                            <thead className="sticky top-0 z-10 bg-white text-[11px] uppercase tracking-wide text-slate-500 shadow-[inset_0_-1px_0] shadow-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:shadow-slate-800">
                                <tr>
                                    <th scope="col" className="px-5 py-2 text-left font-medium">Tipo de precio</th>
                                    <th scope="col" className="px-3 py-2 text-right font-medium">Actual</th>
                                    <th scope="col" className="px-3 py-2 text-right font-medium">Gan. actual</th>
                                    <th scope="col" className="px-3 py-2 text-right font-medium">Propuesto</th>
                                    <th scope="col" className="px-3 py-2 text-right font-medium">Gan. %</th>
                                    <th scope="col" className="px-5 py-2 text-right font-medium">Diferencia</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {filas.map(({ precio, index }) => {
                                    const diferencia = precio.precio_propuesto - precio.precio_actual;
                                    const esCosto = precio.tipo_codigo === 'COSTO';
                                    const decimales = decimalesDePrecio(precio.tipo_codigo);
                                    const formato = esCosto ? formatearCosto : formatCurrency;
                                    const hayCambio = esCambio(precio);

                                    return (
                                        <tr
                                            key={precio.id}
                                            data-precio-card
                                            className={`transition-colors ${
                                                hayCambio
                                                    ? 'bg-blue-50/70 shadow-[inset_2px_0_0] shadow-blue-500 dark:bg-blue-950/20'
                                                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                            }`}
                                        >
                                            <td className="px-5 py-1.5 whitespace-nowrap">
                                                <span className="inline-flex items-center gap-2">
                                                    <span
                                                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                                                        style={{ backgroundColor: precio.tipo_color || '#94a3b8' }}
                                                    />
                                                    <span className="font-medium text-slate-800 dark:text-slate-100">{precio.tipo_nombre}</span>
                                                    <span className="font-mono text-[11px] text-slate-400">{precio.tipo_codigo}</span>
                                                </span>
                                            </td>
                                            <td className="px-3 py-1.5 text-right font-mono whitespace-nowrap text-slate-700 tabular-nums dark:text-slate-300">
                                                {formato(precio.precio_actual)}
                                            </td>
                                            <td className="px-3 py-1.5 text-right font-mono whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400">
                                                {precio.porcentaje_ganancia_actual.toFixed(1)}%
                                            </td>
                                            <td className="px-3 py-1.5">
                                                <input
                                                    type="number"
                                                    step={esCosto ? '0.0001' : '0.01'}
                                                    min="0"
                                                    data-precio-input
                                                    aria-label={`Precio propuesto ${precio.tipo_nombre}`}
                                                    value={inputsEditando[index]?.precio !== undefined ? inputsEditando[index].precio : precio.precio_propuesto.toFixed(decimales)}
                                                    onChange={(e) => {
                                                        setInputsEditando(prev => ({
                                                            ...prev,
                                                            [index]: { ...prev[index], precio: e.target.value }
                                                        }));
                                                    }}
                                                    onKeyDown={(e) => handleKeyDownPrecio(e, index)}
                                                    onBlur={(e) => {
                                                        const valor = e.target.value ? Number(e.target.value) : 0;
                                                        handleCambioPrecioPropuesto(index, valor);
                                                        setInputsEditando(prev => ({
                                                            ...prev,
                                                            [index]: { ...prev[index], precio: undefined }
                                                        }));
                                                    }}
                                                    className={`${CELDA_INPUT} ml-auto w-28 font-semibold`}
                                                />
                                            </td>
                                            <td className="px-3 py-1.5">
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    data-ganancia-input
                                                    aria-label={`Ganancia propuesta ${precio.tipo_nombre}`}
                                                    value={inputsEditando[index]?.ganancia !== undefined ? inputsEditando[index].ganancia : precio.porcentaje_ganancia_propuesto.toFixed(2)}
                                                    onChange={(e) => {
                                                        setInputsEditando(prev => ({
                                                            ...prev,
                                                            [index]: { ...prev[index], ganancia: e.target.value }
                                                        }));
                                                    }}
                                                    onKeyDown={(e) => handleKeyDownGanancia(e, index)}
                                                    onBlur={(e) => {
                                                        const valor = e.target.value ? Number(e.target.value) : 0;
                                                        handleCambioGananciaPropuesta(index, valor);
                                                        setInputsEditando(prev => ({
                                                            ...prev,
                                                            [index]: { ...prev[index], ganancia: undefined }
                                                        }));
                                                    }}
                                                    className={`${CELDA_INPUT} ml-auto w-20`}
                                                />
                                            </td>
                                            <td className="px-5 py-1.5 text-right font-mono text-xs font-semibold whitespace-nowrap tabular-nums">
                                                {hayCambio ? (
                                                    <span className={diferencia > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                                                        {diferencia > 0 ? '↑' : '↓'} {formato(Math.abs(diferencia))}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-300 dark:text-slate-600">—</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                {/* Footer: motivo + acciones */}
                <div className="flex shrink-0 flex-col gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3 sm:flex-row sm:items-end dark:border-slate-800 dark:bg-slate-900/60">
                    <div className="min-w-0 flex-1">
                        <label htmlFor="motivo-actualizacion-precios" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                            Motivo de la actualización
                        </label>
                        <input
                            id="motivo-actualizacion-precios"
                            type="text"
                            value={motivoActualizacion}
                            onChange={(e) => setMotivoActualizacion(e.target.value)}
                            placeholder="Ej: Cambio de costo en compra"
                            className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/20"
                        />
                    </div>
                    <div className="flex shrink-0 items-center justify-end gap-2">
                        <button type="button" onClick={onClose} className={BTN_SECUNDARIO}>
                            Cerrar
                        </button>
                        {preciosPropuestos.length > 0 && onActualizarPrecios && (
                            <button
                                type="button"
                                onClick={handleGuardarPrecios}
                                disabled={guardando}
                                className="inline-flex h-9 items-center gap-2 rounded-md bg-blue-600 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                            >
                                {guardando ? (
                                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                ) : (
                                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                    </svg>
                                )}
                                {guardando ? 'Guardando…' : 'Guardar cambios'}
                                {!guardando && totalCambios > 0 && (
                                    <span className="rounded bg-white/20 px-1.5 font-mono text-xs tabular-nums">{totalCambios}</span>
                                )}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </Overlay>,
        document.body
    );
};
