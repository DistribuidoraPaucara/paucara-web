import { useDebouncedValue } from '@/application/hooks/use-debounce';
import axios from 'axios';
import { AlertTriangle, Boxes, Loader2, Package, Search, Wand2, X } from 'lucide-react';
import { useEffect, useState } from 'react';

export interface PrecioPromocionable {
    tipo_precio_id: number;
    nombre: string;
    codigo: string;
    precio: number;
}

export interface ProductoPromocionable {
    id: number;
    nombre: string;
    sku?: string | null;
    es_combo: boolean;
    visible_app: boolean;
    /** Unidades disponibles (combos: cuántos se pueden armar). null = se vende sin stock */
    stock_disponible?: number | null;
    imagen_url: string | null;
    precios: PrecioPromocionable[];
}

/** Lo que el formulario puede rellenar a partir del producto elegido. */
export interface DatosSugeridos {
    titulo: string;
    descripcion: string;
    imagen_url: string | null;
}

interface Props {
    productoId: number | null;
    tipoPrecioId: number | null;
    onChange: (cambios: { producto_id: number | null; tipo_precio_id: number | null }) => void;
    /** Si se pasa, aparece el botón "Usar datos del producto". */
    onUsarDatos?: (datos: DatosSugeridos) => void;
    /** false si el formulario no puede usar la imagen del producto (p. ej. banners, que suben un archivo). */
    usaImagen?: boolean;
}

const URL_BUSQUEDA = '/notificaciones/productos-promocion';
const bs = (n: number) => `Bs ${n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Precio por defecto al elegir un producto: descuento/especial si existe, si no venta
const PREFERENCIA_PRECIO = ['DESCUENTO', 'ESPECIAL', 'VENTA'];
const precioSugerido = (p: ProductoPromocionable) =>
    PREFERENCIA_PRECIO.map((c) => p.precios.find((pr) => pr.codigo === c)).find(Boolean) ?? p.precios[0] ?? null;

export function ProductoPromocionInput({ productoId, tipoPrecioId, onChange, onUsarDatos, usaImagen = true }: Props) {
    const [producto, setProducto] = useState<ProductoPromocionable | null>(null);
    const [busqueda, setBusqueda] = useState('');
    const termino = useDebouncedValue(busqueda, 300);
    const [resultados, setResultados] = useState<ProductoPromocionable[]>([]);
    const [buscando, setBuscando] = useState(false);

    // Al editar: cargar el producto ya vinculado
    useEffect(() => {
        if (!productoId || producto?.id === productoId) return;
        axios
            .get(URL_BUSQUEDA, { params: { id: productoId } })
            .then(({ data }) => setProducto(data.data?.[0] ?? null))
            .catch(() => setProducto(null));
    }, [productoId, producto?.id]);

    useEffect(() => {
        if (termino.trim().length < 2) {
            setResultados([]);
            return;
        }
        let vigente = true;
        setBuscando(true);
        axios
            .get(URL_BUSQUEDA, { params: { q: termino.trim() } })
            .then(({ data }) => vigente && setResultados(data.data ?? []))
            .catch(() => vigente && setResultados([]))
            .finally(() => vigente && setBuscando(false));
        return () => {
            vigente = false;
        };
    }, [termino]);

    const elegir = (p: ProductoPromocionable) => {
        setProducto(p);
        setBusqueda('');
        setResultados([]);
        onChange({ producto_id: p.id, tipo_precio_id: precioSugerido(p)?.tipo_precio_id ?? null });
    };

    const quitar = () => {
        setProducto(null);
        onChange({ producto_id: null, tipo_precio_id: null });
    };

    const precioElegido = producto?.precios.find((p) => p.tipo_precio_id === tipoPrecioId) ?? null;

    const usarDatos = () => {
        if (!producto || !onUsarDatos) return;
        const precio = precioElegido ? ` a solo ${bs(precioElegido.precio)}` : '';
        onUsarDatos({
            titulo: `${producto.es_combo ? '¡Combo' : '¡Llegó'} ${producto.nombre}!`,
            descripcion: `${producto.es_combo ? 'Aprovecha este combo' : 'Pídelo ya'}${precio}. Tócalo para verlo y agregarlo a tu pedido.`,
            imagen_url: producto.imagen_url,
        });
    };

    // ---- Sin producto: buscador ----
    if (!productoId || !producto) {
        return (
            <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder={productoId ? 'Cargando producto…' : 'Buscar producto o combo por nombre o código…'}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white pr-9 pl-9 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                {buscando && <Loader2 className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />}

                {resultados.length > 0 && (
                    <div className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-[#10151c]">
                        {resultados.map((p) => {
                            const sugerido = precioSugerido(p);
                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => elegir(p)}
                                    className="flex w-full items-center gap-3 border-b border-slate-100 px-3 py-2 text-left last:border-0 hover:bg-blue-50 dark:border-slate-800 dark:hover:bg-slate-800"
                                >
                                    <Miniatura url={p.imagen_url} combo={p.es_combo} />
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-center gap-1.5">
                                            <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{p.nombre}</span>
                                            {p.es_combo && <EtiquetaCombo />}
                                        </span>
                                        <span className="block text-[11px] text-slate-500">
                                            {p.sku ?? 'Sin código'} · {p.precios.length} {p.precios.length === 1 ? 'precio' : 'precios'}
                                            {p.stock_disponible != null && (
                                                <span className="text-emerald-600 dark:text-emerald-400">
                                                    {' '}
                                                    · {Number(p.stock_disponible).toLocaleString('es-BO')} {p.es_combo ? 'armables' : 'disp.'}
                                                </span>
                                            )}
                                        </span>
                                    </span>
                                    {sugerido && (
                                        <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                                            {bs(sugerido.precio)}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}
                {!buscando && termino.trim().length >= 2 && resultados.length === 0 && (
                    <p className="mt-1.5 text-xs text-slate-500">
                        No hay productos activos con stock disponible que coincidan con “{termino.trim()}”.
                    </p>
                )}
            </div>
        );
    }

    // ---- Con producto: tarjeta + elección de precio ----
    return (
        <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/5">
            <div className="flex items-start gap-3">
                <Miniatura url={producto.imagen_url} combo={producto.es_combo} grande />
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{producto.nombre}</p>
                        {producto.es_combo && <EtiquetaCombo />}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Al tocar la promoción, la app abre este producto</p>
                    {producto.stock_disponible != null && producto.stock_disponible <= 0 && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400">
                            <AlertTriangle className="h-3 w-3" />
                            Sin stock disponible: los clientes no podrán pedirlo
                        </p>
                    )}
                    {!producto.visible_app && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
                            <AlertTriangle className="h-3 w-3" />
                            No está marcado como visible en la app
                        </p>
                    )}
                </div>
                <button
                    type="button"
                    onClick={quitar}
                    className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-rose-600 dark:hover:bg-slate-800"
                    title="Quitar producto"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>

            <div>
                <p className="mb-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">Precio a mostrar</p>
                {producto.precios.length === 0 ? (
                    <p className="text-xs text-slate-500">Este producto no tiene precios publicables.</p>
                ) : (
                    <div className="flex flex-wrap gap-1.5">
                        <button
                            type="button"
                            onClick={() => onChange({ producto_id: producto.id, tipo_precio_id: null })}
                            className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                                tipoPrecioId === null
                                    ? 'border-slate-500 bg-white font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100'
                                    : 'border-slate-200 bg-white/60 text-slate-500 hover:bg-white dark:border-slate-700 dark:bg-slate-900'
                            }`}
                        >
                            Sin precio
                        </button>
                        {producto.precios.map((pr) => {
                            const activo = pr.tipo_precio_id === tipoPrecioId;
                            return (
                                <button
                                    key={pr.tipo_precio_id}
                                    type="button"
                                    onClick={() => onChange({ producto_id: producto.id, tipo_precio_id: pr.tipo_precio_id })}
                                    className={`rounded-lg border px-2.5 py-1 text-left transition ${
                                        activo
                                            ? 'border-emerald-500 bg-emerald-600 text-white'
                                            : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                                    }`}
                                >
                                    <span className={`block text-[10px] ${activo ? 'text-emerald-100' : 'text-slate-500'}`}>
                                        {pr.nombre.replace(/^Precio (de )?/i, '')}
                                    </span>
                                    <span className="block font-mono text-xs font-semibold tabular-nums">{bs(pr.precio)}</span>
                                </button>
                            );
                        })}
                    </div>
                )}
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Mientras la promoción esté activa y vigente, los pedidos de la app cobran este precio si es menor al normal del cliente. Las
                    ventas de la web no cambian.
                </p>
            </div>

            {onUsarDatos && (
                <button
                    type="button"
                    onClick={usarDatos}
                    className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/40 dark:bg-slate-900 dark:text-emerald-300"
                >
                    <Wand2 className="h-3.5 w-3.5" />
                    {usaImagen ? 'Usar nombre, precio e imagen del producto' : 'Usar nombre y precio del producto'}
                </button>
            )}
        </div>
    );
}

function Miniatura({ url, combo, grande = false }: { url: string | null; combo: boolean; grande?: boolean }) {
    const [fallo, setFallo] = useState(false);
    const tam = grande ? 'h-14 w-14' : 'h-9 w-9';
    if (!url || fallo) {
        const Icono = combo ? Boxes : Package;
        return (
            <span className={`flex ${tam} shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-400 dark:bg-slate-800`}>
                <Icono className="h-4 w-4" />
            </span>
        );
    }
    return (
        <img
            src={url}
            alt=""
            loading="lazy"
            onError={() => setFallo(true)}
            className={`${tam} shrink-0 rounded-md border border-slate-200 object-cover dark:border-slate-700`}
        />
    );
}

const EtiquetaCombo = () => (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
        <Boxes className="h-2.5 w-2.5" />
        Combo
    </span>
);
