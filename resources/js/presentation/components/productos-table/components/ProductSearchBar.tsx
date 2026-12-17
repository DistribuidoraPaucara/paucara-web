import { useEffect, useRef, useState } from 'react';
import { formatCurrencyWith2Decimals } from '@/lib/utils';
import BarcodeScannerModal from './BarcodeScannerModal';
import { Kbd } from '@/presentation/components/ui/kbd';
import { MiniaturaProducto } from './celdas';
import type { Producto } from '@/domain/entities/ventas';
import { useProductSearch } from '../hooks/useProductSearch';
import { AlertCircle, Loader2, Pill, ScanBarcode, Search, Syringe, X } from 'lucide-react';

interface ProductSearchBarProps {
    tipo: 'compra' | 'venta';
    almacen_id?: number;
    cliente_id?: number | null;
    isClienteGeneral?: boolean;
    readOnly?: boolean;
    es_farmacia?: boolean;
    permitirProductosSinStock?: boolean; // ✅ NUEVO (2026-05-26): Permitir productos sin stock
    onProductSelected: (producto: Producto) => void;
    onMedicamentoInfo: (producto: Producto) => void;
}

export default function ProductSearchBar({
    tipo,
    almacen_id,
    cliente_id,
    isClienteGeneral = false,
    readOnly = false,
    es_farmacia = false,
    permitirProductosSinStock = false,
    onProductSelected,
    onMedicamentoInfo
}: ProductSearchBarProps) {
    const [showScannerModal, setShowScannerModal] = useState(false);
    const [scannerError, setScannerError] = useState<string | null>(null);
    const [showSuggestions, setShowSuggestions] = useState(true);
    const [loadingInyectables, setLoadingInyectables] = useState(false); // ✅ NUEVO (2026-05-08)

    const {
        productSearch,
        setProductSearch,
        productosDisponibles,
        terminoResultados,
        isLoading,
        searchError,
        isFocused,
        setIsFocused,
        buscarProductos,
        handleScannerResult,
        handleAgregarProductoYLimpiar
    } = useProductSearch({
        tipo,
        almacen_id,
        cliente_id,
        isClienteGeneral,
        readOnly,
        es_farmacia, // ✅ NUEVO (2026-05-08): Pasar es_farmacia para permitir productos sin stock
        permitirProductosSinStock, // ✅ NUEVO (2026-05-26): Pasar permitirProductosSinStock
        onAddProduct: onProductSelected
    });

    // ✅ Reaabrir sugerencias cuando hay nuevos resultados
    useEffect(() => {
        if (productosDisponibles.length > 0 && !showSuggestions) {
            setShowSuggestions(true);
        }
    }, [productosDisponibles.length]);

    // Resultado resaltado: el del código exacto si lo hay; si no, el primero
    const [activo, setActivo] = useState(0);
    useEffect(() => {
        const exacto = productosDisponibles.findIndex(
            (p) => !!terminoResultados && [p.codigo, p.codigo_barras].some((c) => String(c ?? '').toLowerCase() === terminoResultados.toLowerCase()),
        );
        setActivo(Math.max(exacto, 0));
    }, [productosDisponibles, terminoResultados]);

    // Mantenerlo a la vista (scroll-mt en cada fila: la cabecera fija tapa las primeras)
    const filasRef = useRef<HTMLTableSectionElement>(null);
    useEffect(() => {
        filasRef.current?.children[activo]?.scrollIntoView({ block: 'nearest' });
    }, [activo]);

    const alPulsarTecla = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.ctrlKey || e.metaKey) return; // Ctrl+Enter es "guardar"
        const total = productosDisponibles.length;
        if (e.key === 'Enter') {
            e.preventDefault();
            if (e.repeat) return;
            const listaAlDia = total > 0 && terminoResultados === productSearch.trim();
            if (!listaAlDia) buscarProductos(undefined, true);
            else if (!showSuggestions) setShowSuggestions(true);
            else handleSelectProducto(productosDisponibles[activo] ?? productosDisponibles[0]);
        } else if (e.key === 'Escape') {
            setShowSuggestions(false);
        } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && total > 0) {
            e.preventDefault();
            if (!showSuggestions) setShowSuggestions(true);
            else setActivo((i) => (i + (e.key === 'ArrowDown' ? 1 : total - 1)) % total);
        }
    };

    // ✅ Manejadores del modal escáner
    const openScannerModal = () => {
        setScannerError(null);
        setShowScannerModal(true);
    };

    const closeScannerModal = () => {
        setShowScannerModal(false);
        setScannerError(null);
    };

    const handleScannerError = (error: string) => {
        setScannerError(error);
    };

    const handleScan = (result: string) => {
        handleScannerResult(result);
        closeScannerModal();
    };

    // ✅ Cerrar sugerencias cuando se selecciona un producto
    const handleSelectProducto = (producto: Producto) => {
        handleAgregarProductoYLimpiar(producto);
        setShowSuggestions(false);
    };

    // ✅ NUEVO (2026-05-08): Cargar productos inyectables directamente
    const handleCargarInyectables = async () => {
        setLoadingInyectables(true);
        try {
            const params = new URLSearchParams({
                q: 'INYECTABLE',
                tipo: tipo,
                limite: '50'
            });

            if (almacen_id) params.append('almacen_id', almacen_id.toString());

            const response = await fetch(`/api/app/productos/buscar?${params.toString()}`);
            if (!response.ok) throw new Error('Error al cargar inyectables');

            const data = await response.json();
            const productos = data.data || [];

            if (productos.length === 0) {
                alert('No se encontraron productos con SKU INYECTABLE');
                return;
            }

            // console.log(`💊 [ProductSearchBar] Cargando ${productos.length} productos inyectables`);
            productos.forEach((producto: Producto) => {
                handleAgregarProductoYLimpiar(producto);
            });
        } catch (error) {
            console.error('Error cargando inyectables:', error);
            alert('Error al cargar los productos inyectables');
        } finally {
            setLoadingInyectables(false);
        }
    };

    const stockDe = (p: Producto) => Number((p as any).stock ?? (p as any).stock_disponible ?? 0);
    const hayResultados = !isLoading && productosDisponibles.length > 0;
    const mostrarPanel =
        showSuggestions && (productosDisponibles.length > 0 || !!searchError || (!isLoading && terminoResultados !== null && terminoResultados === productSearch.trim()));
    const BTN_ICONO =
        'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800';
    const TH = 'px-3 py-2 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

    return (
        <>
            {/* Buscador de productos */}
            <div className="relative mb-3">
                <div className="flex gap-2">
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            data-buscador-productos
                            value={productSearch}
                            onChange={(e) => {
                                setProductSearch(e.target.value);
                                setShowSuggestions(true);
                            }}
                            onKeyDown={alPulsarTecla}
                            onFocus={() => setIsFocused(true)}
                            onBlur={() => setIsFocused(false)}
                            autoComplete="off"
                            disabled={readOnly}
                            aria-label="Buscar productos"
                            placeholder="Buscar producto por nombre, SKU o código de barras"
                            className={`h-9 w-full rounded-md border bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/20 ${
                                isFocused ? 'border-blue-500 dark:border-blue-400' : 'border-slate-200 dark:border-slate-700'
                            }`}
                        />
                        {!isLoading && !productSearch && !readOnly && (
                            <Kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2">F2</Kbd>
                        )}
                        {isLoading && <Loader2 className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />}
                    </div>
                    <button
                        type="button"
                        disabled={readOnly || isLoading}
                        onClick={() => buscarProductos(undefined, true)}
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-400"
                        title="Buscar producto"
                    >
                        <Search className="h-4 w-4" />
                        <span className="hidden sm:inline">Buscar</span>
                    </button>
                    <button type="button" disabled={readOnly} onClick={openScannerModal} className={`${BTN_ICONO} sm:hidden`} title="Escanear código de barras">
                        <ScanBarcode className="h-4 w-4" />
                    </button>

                    {/* Farmacias: cargar todos los inyectables */}
                    {es_farmacia && (
                        <button
                            type="button"
                            disabled={readOnly || loadingInyectables}
                            onClick={handleCargarInyectables}
                            className={BTN_ICONO}
                            title="Cargar todos los productos inyectables"
                        >
                            {loadingInyectables ? <Loader2 className="h-4 w-4 animate-spin" /> : <Syringe className="h-4 w-4" />}
                        </button>
                    )}
                </div>

                {/* Resultados de la búsqueda */}
                {mostrarPanel && (
                    <div className="mt-1.5 overflow-hidden rounded-lg border border-blue-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
                        {isLoading && <div className="px-3 py-3 text-center text-xs text-slate-500 dark:text-slate-400">Buscando…</div>}

                        {searchError && !isLoading && (
                            <div className="flex items-center justify-center gap-1.5 px-3 py-3 text-xs text-rose-600 dark:text-rose-400">
                                <AlertCircle className="h-3.5 w-3.5" />
                                {searchError}
                            </div>
                        )}

                        {hayResultados && (
                            <>
                                <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2 dark:border-slate-800">
                                    <p className="text-xs text-slate-600 dark:text-slate-300">
                                        <span className="font-semibold text-blue-700 tabular-nums dark:text-blue-300">{productosDisponibles.length}</span>{' '}
                                        {productosDisponibles.length === 1 ? 'producto encontrado' : 'productos encontrados'}
                                        <span className="ml-2 text-slate-400">· <span className="hidden lg:inline">↑ ↓ para moverte, Enter o </span>clic para agregar<span className="hidden lg:inline"> · Esc para cerrar</span></span>
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setShowSuggestions(false)}
                                        className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                        title="Cerrar resultados"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                                <div className="max-h-[300px] overflow-y-auto">
                                    <table className="w-full border-collapse text-sm">
                                        <thead className="sticky top-0 bg-blue-50 dark:bg-[#0e1620]">
                                            <tr className="border-b border-slate-200 dark:border-slate-800">
                                                <th className={`${TH} text-left`}>Producto</th>
                                                <th className={`${TH} text-left`}>Código</th>
                                                <th className={`${TH} text-right`}>{tipo === 'compra' ? 'Costo' : 'Precio'}</th>
                                                <th className={`${TH} text-left`}>{tipo === 'compra' ? 'Tipo' : 'Tipo precio'}</th>
                                                <th className={`${TH} text-right`}>Stock</th>
                                                <th className={`${TH} text-left`}>Unidad</th>
                                                <th className={`${TH} hidden text-left lg:table-cell`}>Marca</th>
                                                <th className={`${TH} hidden text-left lg:table-cell`}>Categoría</th>
                                            </tr>
                                        </thead>
                                        <tbody ref={filasRef} className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {productosDisponibles.map((producto, indice) => {
                                                const stock = stockDe(producto);
                                                return (
                                                    <tr
                                                        key={producto.id}
                                                        onClick={() => handleSelectProducto(producto)}
                                                        data-activo={indice === activo}
                                                        className={`scroll-mt-9 cursor-pointer transition-colors ${
                                                            indice === activo
                                                                ? 'bg-blue-100/80 shadow-[inset_3px_0_0] shadow-blue-500 dark:bg-blue-900/40'
                                                                : 'hover:bg-blue-50/70 dark:hover:bg-blue-950/30'
                                                        }`}
                                                    >
                                                        <td className="px-3 py-1.5 font-medium text-slate-900 dark:text-slate-100">
                                                            <div className="flex items-center gap-2.5">
                                                                <MiniaturaProducto url={producto.imagen} nombre={producto.nombre} tamano="sm" />
                                                                <span>{producto.nombre}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-3 py-2 font-mono text-xs text-slate-500 dark:text-slate-400">{producto.codigo}</td>
                                                        <td className="px-3 py-2 text-right font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                                            {formatCurrencyWith2Decimals(producto.precio_venta || 0)}
                                                        </td>
                                                        <td className="px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
                                                            {tipo === 'compra' ? 'Costo' : producto.tipo_precio_nombre_recomendado ? String(producto.tipo_precio_nombre_recomendado) : <span className="text-slate-400">Base</span>}
                                                        </td>
                                                        <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                                                            <span
                                                                className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle ${
                                                                    stock <= 0 ? 'bg-rose-500' : stock < 5 ? 'bg-amber-500' : 'bg-emerald-500'
                                                                }`}
                                                            />
                                                            <span className="font-medium text-slate-700 dark:text-slate-200">{stock}</span>
                                                        </td>
                                                        <td className="px-3 py-2 text-xs text-slate-600 dark:text-slate-300">{(producto.unidad as { nombre?: string } | null | undefined)?.nombre || '—'}</td>
                                                        <td className="hidden px-3 py-2 text-xs text-slate-600 lg:table-cell dark:text-slate-300">
                                                            {(producto.marca as { nombre?: string } | null | undefined)?.nombre || '—'}
                                                        </td>
                                                        <td className="hidden px-3 py-2 text-xs text-slate-600 lg:table-cell dark:text-slate-300">
                                                            {(producto.categoria as { nombre?: string } | null | undefined)?.nombre || '—'}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Farmacias: información de medicamentos */}
                                {es_farmacia && productosDisponibles.some((p) => p.principio_activo || p.uso_de_medicacion) && (
                                    <div className="flex flex-wrap gap-1.5 border-t border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50">
                                        {productosDisponibles
                                            .filter((p) => p.principio_activo || p.uso_de_medicacion)
                                            .map((producto) => (
                                                <button
                                                    key={`med-${producto.id}`}
                                                    type="button"
                                                    onClick={() => onMedicamentoInfo(producto)}
                                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                >
                                                    <Pill className="h-3 w-3" />
                                                    {producto.nombre}
                                                </button>
                                            ))}
                                    </div>
                                )}
                            </>
                        )}

                        {!isLoading && productosDisponibles.length === 0 && !searchError && (
                            <div className="px-3 py-4 text-center text-sm text-slate-500 dark:text-slate-400">No se encontraron productos</div>
                        )}
                    </div>
                )}
            </div>

            {/* Modal del escáner */}
            <BarcodeScannerModal
                isOpen={showScannerModal}
                onClose={closeScannerModal}
                onScan={handleScan}
                onError={handleScannerError}
                error={scannerError}
            />
        </>
    );
}
