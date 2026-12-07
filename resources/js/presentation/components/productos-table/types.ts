import type { Producto } from '@/domain/entities/ventas';

// ✅ Tipos generales de ProductosTable (2026-03-28: Refactorización)
export interface DetalleProducto {
    id?: number | string;
    numero?: number | string; // ✅ NUEVO: Número de línea o identificador
    producto_id: number | string;
    cantidad: number;
    precio_unitario: number;
    descuento: number;
    subtotal: number;
    lote?: string;
    fecha_vencimiento?: string;
    precio_costo?: number; // ✅ NUEVO: Precio de costo registrado
    unidad_venta_id?: number | string; // ✅ NUEVO: Unidad de venta para productos fraccionados
    conversiones?: Array<{
        unidad_destino_id: number | string;
        unidad_destino_nombre?: string;
        factor_conversion: number;
    }>; // ✅ NUEVO: Conversiones disponibles
    es_fraccionado?: boolean; // ✅ NUEVO: Indica si el producto es fraccionado
    unidad_medida_id?: number | string; // ✅ NUEVO: Unidad base del producto
    unidad_medida_nombre?: string; // ✅ NUEVO: Nombre de la unidad base
    tipo_precio_id?: number | string | null; // ✅ MODIFICADO: Permite null cuando cliente es GENERAL
    tipo_precio_nombre?: string | null; // ✅ MODIFICADO: Permite null cuando cliente es GENERAL
    tipo_precio_id_recomendado?: number | string | null; // ✅ NUEVO: ID de tipo de precio recomendado del backend
    tipo_precio_nombre_recomendado?: string | null; // ✅ NUEVO: Nombre de tipo de precio recomendado del backend
    reservado_proforma?: number | string; // Proformas: cantidad ya reservada para esta línea
    combo_items?: ComboItem[]; // Combos: componentes (si no vienen dentro de producto)
    combo_items_seleccionados?: Array<{ id: number | string }>; // Combos: opcionales elegidos
    grupo_opcional?: { cantidad_a_llevar?: number } | null; // Combos: cuántos opcionales elegir
    expanded?: boolean; // Combos: mostrar componentes al cargar
    producto?: {
        id: number | string;
        nombre: string;
        codigo?: string;
        codigo_barras?: string;
        precio_venta?: number;
        precio_compra?: number;
        precio_costo?: number; // ✅ NUEVO: Precio de costo
        peso?: number; // ✅ NUEVO: Peso del producto en kg
        es_fraccionado?: boolean;
        sku?: string; // ✅ NUEVO 2026-03-06
        imagen?: string | null; // URL de la imagen principal
        marca?: { id?: number; nombre?: string } | null; // ✅ NUEVO 2026-03-06: Mantener como objeto
        unidad?: { id?: number; codigo?: string; nombre?: string } | null; // ✅ NUEVO 2026-03-06: Mantener como objeto
        conversiones?: Array<{
            unidad_destino_id: number | string;
            unidad_destino_nombre?: string;
            factor_conversion: number;
        }>;
        // ✅ NUEVO: Incluir precios disponibles para selección de tipo de precio
        precios?: Array<{
            id: number | string;
            tipo_precio_id: number | string;
            nombre: string;
            precio: number;
        }>;
        // Stock (los *_calc vienen del cálculo por almacén; los demás, del producto)
        stock?: number;
        stock_disponible?: number;
        stock_disponible_calc?: number;
        stock_reservado?: number;
        stock_reservado_calc?: number;
        stock_total?: number;
        stock_total_calc?: number;
        categoria?: string | { id?: number; nombre?: string } | null;
        unidad_medida?: { id?: number; nombre?: string } | null;
        rangos?: RangoPrecio[];
        es_combo?: boolean;
        combo_items?: ComboItem[];
        // Farmacias
        principio_activo?: string | null;
        uso_de_medicacion?: string | null;
    };
}

// Precio por cantidad (escalas)
export interface RangoPrecio {
    cantidad_minima: number;
    cantidad_maxima: number | null;
    tipo_precio_nombre?: string | null;
    precio: number | null;
}

// Componente de un combo
export interface ComboItem {
    id: number | string;
    producto_id?: number | string;
    producto_nombre?: string;
    producto_sku?: string;
    producto_categoria?: string;
    producto_marca?: string;
    unidad_medida_nombre?: string;
    cantidad: number;
    precio_unitario?: number;
    stock_disponible?: number;
    es_obligatorio?: boolean;
    incluido?: boolean;
    _isChecked?: boolean;
}

export interface ProductosTableProps {
    productos: Producto[]; // Ahora solo para referencia de IDs (podría no usarse)
    detalles: DetalleProducto[];
    onAddProduct: (producto: Producto) => void;
    onUpdateDetail: (index: number, field: keyof DetalleProducto, value: number | string) => void;
    onUpdateDetailMultiple?: (index: number, updates: Record<string, number | string | null>) => void; // ✅ NUEVO (2026-07-03): Actualizar múltiples campos de una sola vez
    onRemoveDetail: (index: number) => void;
    onTotalsChange: (detalles: DetalleProducto[]) => void;
    tipo: 'compra' | 'venta';
    errors?: Record<string, string>;
    showLoteFields?: boolean; // Para mostrar campos de lote y fecha de vencimiento en compras
    almacen_id?: number; // ✅ NUEVO: Almacén para búsqueda API
    cliente_id?: number | null; // ✅ NUEVO: Cliente para filtrar tipos_precio (LICORERIA vs VENTA)
    isClienteGeneral?: boolean; // ✅ NUEVO: Indicar si es cliente GENERAL para seleccionar tipo de precio LICORERIA
    manuallySelectedTipoPrecio?: Record<number, boolean>; // ✅ NUEVO: Track cuáles fueron selecciones manuales del usuario (clave: producto_id)
    isCalculatingPrices?: boolean; // ✅ NUEVO: Mostrar indicador de carga al calcular precios
    readOnly?: boolean; // ✅ NUEVO: Deshabilitar edición de detalles (para APROBADO+)
    onUpdateDetailUnidadConPrecio?: (index: number, unidadId: number, precio: number) => void; // ✅ NUEVO: Actualizar unidad y precio juntos
    onManualTipoPrecioChange?: (productoId: number) => void; // ✅ REFACTORIZADO (2026-07-03): Notificar cuando usuario selecciona manualmente un tipo de precio (recibe producto_id)
    onComboItemsChange?: (detailIndex: number, items: ComboItem[]) => void; // ✅ NUEVO: Notificar cuando cambian los items opcionales del combo
    default_tipo_precio_id?: number | string; // ✅ NUEVO: ID del tipo de precio por defecto (fallback cuando no hay tipo asignado)
    carritoCalculado?: any; // ✅ NUEVO (2026-02-17): Datos de rangos aplicados para actualizar precios automáticamente
    onDetallesActualizados?: (detalles: DetalleProducto[]) => void; // ✅ NUEVO (2026-02-17): Callback cuando se actualizan detalles por cambios de rangos
    es_farmacia?: boolean; // ✅ NUEVO: Indicador para mostrar/ocultar campos de medicamentos en sugerencias
    // Ventas: mostrar columnas de peso (unitario y total) cuando la venta requiere envío
    mostrarPesoEnvio?: boolean;
    // Ventas: marca, categoría y unidad van en tooltip del nombre (se quitan sus columnas)
    resumirDatosProducto?: boolean;
    // Nombre y SKU abren la edición del producto en otra pestaña (solo si el usuario puede editar productos)
    enlaceEditarProducto?: boolean;
    // Ocultar el badge de rangos (p. ej. cliente GENERAL)
    ocultarRangos?: boolean;
    // Badge de reservado: enlaza a las reservas del producto (/reservas/producto/{id})
    enlaceReservas?: boolean;
    permitirProductosSinStock?: boolean; // ✅ NUEVO (2026-05-26): Permitir productos sin stock en proformas
    proformaConvertida?: boolean; // Proforma ya convertida: ocultar disponibilidad
}

// Props comunes de FilaCompra y FilaVenta
export interface FilaBaseProps {
    detalle: DetalleProducto;
    index: number;
    readOnly: boolean;
    es_farmacia: boolean;
    enlaceEditarProducto: boolean;
    esCombo: boolean;
    comboExpandido: boolean;
    onToggleCombo: () => void;
    onUpdateDetail: (index: number, field: keyof DetalleProducto, value: number | string) => void;
    // Varios campos de una sola vez: con llamadas seguidas a onUpdateDetail solo sobreviviría la última
    actualizarCampos: (campos: Record<string, number | string | null>) => void;
    onRemoveDetail: (index: number) => void;
}
