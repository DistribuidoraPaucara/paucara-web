import type { DetalleProducto } from './types';

type ProductoDetalle = NonNullable<DetalleProducto['producto']>;
type PrecioProducto = NonNullable<ProductoDetalle['precios']>[number];

// Estilos compartidos por las filas
// !text-sm: app-mobile-fix.css fuerza 16px en inputs (CSS sin capa, gana a las utilidades)
export const INPUT =
    'h-8 rounded-md border border-slate-200 bg-white px-2 !text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/20 dark:disabled:bg-slate-800/50';
export const BTN_ACCION =
    'inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200';

// Filas alternadas (cebra): las impares llevan un gris tenue; el hover es un tono más fuerte
export const fondoFila = (index: number) =>
    index % 2 === 1 ? 'bg-slate-50 dark:bg-slate-800/30' : 'bg-white dark:bg-slate-900';
export const HOVER_FILA = 'hover:bg-blue-50/70 dark:hover:bg-blue-950/30';

// Fechas YYYY-MM-DD para inputs type="date"
export const normalizarFechaInput = (fecha: string | null | undefined): string => {
    if (!fecha) return '';
    return /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : fecha.slice(0, 10);
};

// Mañana en hora local (YYYY-MM-DD); toISOString usaría UTC
export const mananaLocal = (): string => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Precio de venta sin decimales si es entero; si no, con 2
export const formatearPrecioVenta = (precio: number): string => (precio % 1 === 0 ? String(Math.floor(precio)) : precio.toFixed(2));

// Peso en kilogramos con hasta 3 decimales
export const formatearPeso = (kg: number) => `${kg.toLocaleString('es-BO', { maximumFractionDigits: 3 })} kg`;

// Marca/categoría/unidad pueden llegar como texto o como objeto { nombre }
export const nombreDe = (valor: unknown): string | undefined => {
    if (typeof valor === 'string') return valor || undefined;
    if (valor && typeof valor === 'object' && 'nombre' in valor) {
        const nombre = (valor as { nombre?: unknown }).nombre;
        return typeof nombre === 'string' && nombre ? nombre : undefined;
    }
    return undefined;
};

// El costo viaja en la misma lista de precios, pero no es un precio de venta
export const esPrecioCosto = (p: { nombre?: string | null }) => /cost/i.test(p.nombre || '');
export const preciosDeVenta = (producto?: ProductoDetalle): PrecioProducto[] => (producto?.precios || []).filter((p) => !esPrecioCosto(p));

// ¿El precio escrito corresponde a algún tipo de precio? Si varios valen lo mismo, se conserva el de la fila
export const validarTipoPrecio = (
    producto: ProductoDetalle | undefined,
    precioUnitario: number,
    tipoActualId?: number | string | null,
): { tipo_precio_id: number | string | null; tipo_precio_nombre: string | null } => {
    if (!producto || !precioUnitario) return { tipo_precio_id: null, tipo_precio_nombre: null };
    const coincidencias = preciosDeVenta(producto).filter((p) => Math.abs(Number(p.precio) - precioUnitario) < 0.01);
    const elegido = coincidencias.find((p) => String(p.tipo_precio_id) === String(tipoActualId)) ?? coincidencias[0];
    return elegido ? { tipo_precio_id: elegido.tipo_precio_id, tipo_precio_nombre: elegido.nombre || null } : { tipo_precio_id: null, tipo_precio_nombre: null };
};

// Tipo de precio que muestra el selector: "otros" si la fila no tiene tipo; si no, el de la fila,
// el recomendado, el por defecto o el primer precio de venta (preferentemente el que se llama "venta")
export const tipoPrecioMostrado = (detalle: DetalleProducto, defaultTipoPrecioId?: number | string): string => {
    if (detalle.tipo_precio_id === null) return 'otros';
    if (detalle.tipo_precio_id) return String(detalle.tipo_precio_id);
    if (detalle.tipo_precio_id_recomendado) return String(detalle.tipo_precio_id_recomendado);
    if (defaultTipoPrecioId) return String(defaultTipoPrecioId);
    const ventas = preciosDeVenta(detalle.producto);
    const preferido = ventas.find((p) => /venta/i.test(p.nombre || '')) ?? ventas[0];
    return preferido ? String(preferido.tipo_precio_id) : '';
};

// Stock de la línea. En proformas, lo reservado por ESTA proforma también cuenta como disponible
export const stockDeLinea = (detalle: DetalleProducto) => {
    const p = detalle.producto;
    const disponible = Number(p?.stock_disponible_calc ?? p?.stock_disponible ?? p?.stock ?? 0);
    const reservado = Number(p?.stock_reservado_calc ?? p?.stock_reservado ?? 0);
    const total = Number(p?.stock_total_calc ?? p?.stock_total ?? 0);
    const reservadoProforma = Number(detalle.reservado_proforma || 0);
    const pedido = Number(detalle.cantidad || 0);
    const disponibleParaEsta = disponible + reservadoProforma;
    return {
        disponible,
        reservado,
        total,
        reservadoProforma,
        faltante: Math.max(0, pedido - disponibleParaEsta),
        sobrante: disponibleParaEsta - pedido,
    };
};

// Clave estable de una línea (no cambia al borrar filas de arriba, a diferencia del índice)
export const claveLinea = (detalle: DetalleProducto) => String(detalle.producto_id);
