/**
 * Componente: Botón de impresión del listado de stock
 *
 * Abre un modal para elegir formato (A4, ticket 80 mm, ticket 58 mm) y ver o descargar el PDF.
 * Envía las filas EN EL ORDEN en que se ven en la tabla; el PDF respeta ese orden.
 */

import { NotificationService } from '@/infrastructure/services/notification.service';
import { Dialog, Transition } from '@headlessui/react';
import { Download, Eye, Loader2, Printer, X } from 'lucide-react';
import { Fragment, useState } from 'react';

interface LoteItem {
    lote?: string | null;
    fecha_vencimiento?: string | null;
}

interface StockItem {
    id: number;
    producto_id: number;
    almacen_id: number;
    cantidad: number;
    cantidad_disponible?: number;
    cantidad_reservada?: number;
    precio_venta?: number;
    producto_nombre: string;
    producto_codigo?: string;
    producto_codigo_barra?: string;
    producto_sku: string;
    almacen_nombre: string;
    unidad_medida_nombre?: string;
    fecha_vencimiento_proximo?: string | null;
    detalles_lotes?: LoteItem[];
}

interface FiltrosImpresion {
    busqueda?: string;
    almacenId?: string;
    rangoStock?: string;
    ordenamiento?: string;
    soloConStock?: boolean;
}

interface ImprimirStockButtonProps {
    stock: StockItem[];
    almacenFiltro?: string;
    busquedaFiltro?: string;
    rangoStockFiltro?: string;
    ordenamientoFiltro?: string;
    soloConStockFiltro?: boolean;
    filtrosCompletos?: FiltrosImpresion;
    className?: string;
    iconOnly?: boolean;
}

const FORMATOS_STOCK = [
    { formato: 'A4', nombre: 'Hoja A4', descripcion: 'Reporte completo con resumen y totales' },
    { formato: 'TICKET_80', nombre: 'Ticket 80 mm', descripcion: 'Impresora térmica' },
    { formato: 'TICKET_58', nombre: 'Ticket 58 mm', descripcion: 'Impresora térmica angosta' },
];

// Solo los campos que usa el PDF (los lotes completos y conversiones no hacen falta)
const filaParaImprimir = (s: StockItem) => {
    const lotes = s.detalles_lotes ?? [];
    return {
        producto_id: s.producto_id,
        producto_nombre: s.producto_nombre,
        producto_sku: s.producto_sku,
        producto_codigo_barra: s.producto_codigo_barra,
        unidad_medida_nombre: s.unidad_medida_nombre,
        almacen_id: s.almacen_id,
        almacen_nombre: s.almacen_nombre,
        cantidad: Number(s.cantidad || 0),
        cantidad_disponible: Number(s.cantidad_disponible || 0),
        cantidad_reservada: Number(s.cantidad_reservada || 0),
        precio_venta: Number(s.precio_venta || 0),
        fecha_vencimiento_proximo: s.fecha_vencimiento_proximo ?? null,
        lotes_cantidad: lotes.length,
        lote: lotes.length === 1 ? (lotes[0]?.lote ?? null) : null,
    };
};

export function ImprimirStockButton({
    stock,
    almacenFiltro,
    busquedaFiltro,
    rangoStockFiltro,
    ordenamientoFiltro,
    soloConStockFiltro,
    filtrosCompletos,
    className = '',
    iconOnly = false,
}: ImprimirStockButtonProps) {
    const [abierto, setAbierto] = useState(false);
    const [enviando, setEnviando] = useState<'stream' | 'download' | null>(null);
    const [formato, setFormato] = useState('A4');

    const generar = async (accion: 'stream' | 'download') => {
        setEnviando(accion);
        try {
            // Los datos se guardan en sesión y luego se abre la URL del PDF
            const response = await fetch('/api/stock/preparar-impresion', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({
                    stock: stock.map(filaParaImprimir),
                    almacen_filtro: almacenFiltro || null,
                    busqueda_filtro: busquedaFiltro || null,
                    rango_stock_filtro: rangoStockFiltro || null,
                    ordenamiento_filtro: ordenamientoFiltro || null,
                    solo_con_stock_filtro: !!soloConStockFiltro,
                    filtros_completos: filtrosCompletos || null,
                }),
            });
            if (!response.ok) throw new Error('Error al preparar la impresión');

            const url = `/stock/imprimir?formato=${formato}&accion=${accion}`;
            if (accion === 'stream') window.open(url, '_blank');
            else window.location.href = url;
            setAbierto(false);
        } catch (error) {
            console.error('Error al imprimir:', error);
            NotificationService.error('No se pudo preparar el reporte. Intenta nuevamente.');
        } finally {
            setEnviando(null);
        }
    };

    if (stock.length === 0) return null;

    const filtros = [
        almacenFiltro && `Almacén: ${almacenFiltro}`,
        busquedaFiltro && `Búsqueda: “${busquedaFiltro}”`,
        rangoStockFiltro && `Rango: ${rangoStockFiltro}`,
        soloConStockFiltro && 'Solo con stock',
    ].filter(Boolean) as string[];

    return (
        <>
            {iconOnly ? (
                <button
                    type="button"
                    onClick={() => setAbierto(true)}
                    title="Imprimir"
                    className={`inline-flex items-center rounded-md p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100 ${className}`}
                >
                    <Printer className="h-4 w-4" />
                </button>
            ) : (
                <button
                    type="button"
                    onClick={() => setAbierto(true)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 ${className}`}
                >
                    <Printer className="h-3.5 w-3.5" />
                    Imprimir
                </button>
            )}

            <Transition appear show={abierto} as={Fragment}>
                <Dialog as="div" className="relative z-50" onClose={() => !enviando && setAbierto(false)}>
                    <Transition.Child
                        as={Fragment}
                        enter="ease-out duration-200"
                        enterFrom="opacity-0"
                        enterTo="opacity-100"
                        leave="ease-in duration-150"
                        leaveFrom="opacity-100"
                        leaveTo="opacity-0"
                    >
                        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm" />
                    </Transition.Child>

                    <div className="fixed inset-0 overflow-y-auto">
                        <div className="flex min-h-full items-center justify-center p-4">
                            <Transition.Child
                                as={Fragment}
                                enter="ease-out duration-200"
                                enterFrom="opacity-0 scale-95"
                                enterTo="opacity-100 scale-100"
                                leave="ease-in duration-150"
                                leaveFrom="opacity-100 scale-100"
                                leaveTo="opacity-0 scale-95"
                            >
                                <Dialog.Panel className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-xl dark:border-slate-800 dark:bg-slate-900">
                                    <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                                        <div>
                                            <Dialog.Title className="text-base font-semibold text-slate-900 dark:text-slate-100">Reporte de stock</Dialog.Title>
                                            <p className="mt-0.5 text-sm text-slate-500 tabular-nums dark:text-slate-400">
                                                {stock.length.toLocaleString('es-BO')} {stock.length === 1 ? 'registro' : 'registros'}
                                                {ordenamientoFiltro ? ` · ordenado por ${ordenamientoFiltro.toLowerCase()}` : ''}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setAbierto(false)}
                                            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                                            aria-label="Cerrar"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>

                                    <div className="space-y-4 px-5 py-4">
                                        {filtros.length > 0 && (
                                            <div>
                                                <p className="text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">Filtros</p>
                                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                                    {filtros.map((f) => (
                                                        <span
                                                            key={f}
                                                            className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                                        >
                                                            {f}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        <div>
                                            <p className="text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">Formato</p>
                                            <div className="mt-1.5 space-y-1.5" role="radiogroup" aria-label="Formato">
                                                {FORMATOS_STOCK.map((f) => {
                                                    const activo = formato === f.formato;
                                                    return (
                                                        <button
                                                            key={f.formato}
                                                            type="button"
                                                            role="radio"
                                                            aria-checked={activo}
                                                            onClick={() => setFormato(f.formato)}
                                                            className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition ${
                                                                activo
                                                                    ? 'border-slate-900 bg-slate-50 dark:border-slate-300 dark:bg-slate-800'
                                                                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                                                            }`}
                                                        >
                                                            <span
                                                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${activo ? 'border-slate-900 dark:border-slate-200' : 'border-slate-300 dark:border-slate-600'}`}
                                                            >
                                                                {activo && <span className="h-2 w-2 rounded-full bg-slate-900 dark:bg-slate-200" />}
                                                            </span>
                                                            <span>
                                                                <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">{f.nombre}</span>
                                                                <span className="block text-xs text-slate-500 dark:text-slate-400">{f.descripcion}</span>
                                                            </span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={() => generar('download')}
                                            disabled={!!enviando}
                                            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                        >
                                            {enviando === 'download' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                                            Descargar PDF
                                        </button>
                                        <button
                                            type="button"
                                            autoFocus
                                            onClick={() => generar('stream')}
                                            disabled={!!enviando}
                                            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-4 text-sm font-medium text-white transition hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                                        >
                                            {enviando === 'stream' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                                            Ver e imprimir
                                        </button>
                                    </div>
                                </Dialog.Panel>
                            </Transition.Child>
                        </div>
                    </div>
                </Dialog>
            </Transition>
        </>
    );
}
