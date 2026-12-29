import { useState, useCallback, useRef, useEffect } from 'react';
import { NotificationService } from '@/infrastructure/services/notification.service';
import type { Producto } from '@/domain/entities/ventas';
import Fuse from 'fuse.js';

interface UseProductSearchProps {
    tipo: 'compra' | 'venta';
    almacen_id?: number;
    cliente_id?: number | null;
    readOnly?: boolean;
    onAddProduct: (producto: Producto) => void;
    useFuseSearch?: boolean; // ✅ NIVEL 2: Permitir deshabilitar Fuse.js si es necesario
    isClienteGeneral?: boolean; // ✅ NUEVO: Indicar si es cliente GENERAL para seleccionar tipo de precio
    es_farmacia?: boolean; // ✅ NUEVO (2026-05-08): Indicar si es farmacia para permitir productos sin stock
    permitirProductosSinStock?: boolean; // ✅ NUEVO (2026-05-26): Permitir productos sin stock en proformas
}

export function useProductSearch({
    tipo,
    almacen_id,
    cliente_id,
    readOnly,
    onAddProduct,
    useFuseSearch = false, // ✅ DESACTIVADO (2026-05-08): Usar búsqueda por API en lugar de cargar todos los productos al inicio
    isClienteGeneral = false, // ✅ NUEVO: Por defecto NO es cliente general
    es_farmacia = false, // ✅ NUEVO (2026-05-08): Por defecto NO es farmacia
    permitirProductosSinStock = false // ✅ NUEVO (2026-05-26): Por defecto NO permitir sin stock
}: UseProductSearchProps) {
    const [productSearch, setProductSearch] = useState('');
    const [productosDisponibles, setProductosDisponibles] = useState<Producto[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [searchError, setSearchError] = useState<string | null>(null);
    const [isFocused, setIsFocused] = useState(false);

    // ✅ NIVEL 2: Estados para Fuse.js
    const [todosProductos, setTodosProductos] = useState<Producto[]>([]);
    const [productosInicioCargados, setProductosInicioCargados] = useState(false);
    const fuseIndexRef = useRef<Fuse<Producto> | null>(null);

    // ✅ NIVEL 1: Caché local para búsquedas
    const searchCacheRef = useRef<Map<string, Producto[]>>(new Map());

    // ✅ NIVEL 1: Ref para debounce
    const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    // Solo vale la última búsqueda: una respuesta atrasada no debe cambiar la lista ni agregar un producto
    const secuenciaRef = useRef(0);
    const enCursoRef = useRef<string | null>(null);
    // Texto al que pertenecen los resultados mostrados (Enter solo elige si coincide con lo escrito)
    const [terminoResultados, setTerminoResultados] = useState<string | null>(null);

    const cancelarBusqueda = useCallback(() => {
        if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
        secuenciaRef.current++;
        enCursoRef.current = null;
        setIsLoading(false);
    }, []);

    // Siempre la versión actual: entre escribir y la respuesta, los productos cargados pudieron cambiar
    const onAddProductRef = useRef(onAddProduct);
    useEffect(() => {
        onAddProductRef.current = onAddProduct;
    });

    // ✅ Helper: Transformar respuesta de API a formato Producto
    const transformarProductoAPI = (p: any): Producto => {

        const stockDisponible = tipo === 'compra'
            ? (p.stock_disponible !== null && p.stock_disponible !== undefined ? p.stock_disponible : (p.stock || 0))
            : (p.stock_disponible || 0);

        // ✅ NUEVO: Determinar el precio correcto según tipo (compra vs venta) y cliente
        let precioVenta = p.precio_base || 0;
        let tipoPrecioUsado = 'precio_base';
        let tipoPrecioSeleccionado = null;

        // ✅ MODO COMPRA: Usar precio de costo directamente
        if (tipo === 'compra') {
            precioVenta = p.precio_costo || 0;
            tipoPrecioUsado = 'Precio Costo';
        }
        // ✅ MODO VENTA: Seleccionar según cliente (LICORERIA vs VENTA)
        else if (tipo === 'venta') {
            // Si hay array de precios disponibles
            if (p.precios && Array.isArray(p.precios) && p.precios.length > 0) {
                // ✅ LÓGICA: Seleccionar tipo de precio según cliente
                let tipoNombreBuscado = null;

                if (isClienteGeneral) {
                    // ✅ GENERAL o EVENTO → buscar LICORERIA
                    tipoNombreBuscado = 'LICORERIA';
                } else {
                    // ✅ OTROS CLIENTES → buscar VENTA
                    tipoNombreBuscado = 'VENTA';
                }

                // Intentar encontrar el precio por nombre exacto
                if (tipoNombreBuscado) {
                    const precioBuscado = p.precios.find((pr: any) =>
                        (pr.nombre?.toUpperCase() === tipoNombreBuscado?.toUpperCase() ||
                         pr.tipoPrecio?.nombre?.toUpperCase() === tipoNombreBuscado?.toUpperCase())
                    );

                    if (precioBuscado) {
                        precioVenta = precioBuscado.precio || 0;
                        tipoPrecioUsado = precioBuscado.nombre || precioBuscado.tipoPrecio?.nombre || tipoNombreBuscado;
                        tipoPrecioSeleccionado = precioBuscado.tipo_precio_id;
                    } else {
                        // Si no encuentra el tipo buscado, usar recomendado o primero disponible
                        if (p.tipo_precio_id_recomendado) {
                            const precioRecomendado = p.precios.find((pr: any) => pr.tipo_precio_id === p.tipo_precio_id_recomendado);
                            if (precioRecomendado) {
                                precioVenta = precioRecomendado.precio || 0;
                                tipoPrecioUsado = precioRecomendado.nombre || p.tipo_precio_nombre_recomendado || 'Recomendado';
                                tipoPrecioSeleccionado = p.tipo_precio_id_recomendado;
                            }
                        } else {
                            precioVenta = p.precios[0].precio || 0;
                            tipoPrecioUsado = p.precios[0].nombre || 'Primer disponible';
                            tipoPrecioSeleccionado = p.precios[0].tipo_precio_id;
                        }
                    }
                }
            }

        }

        // 🔍 VERIFICACIÓN: Intentar obtener códigos de barras desde diferentes fuentes
        let codigosBarrasExtraidos: string[] = [];

        if (p.codigosBarra && Array.isArray(p.codigosBarra) && p.codigosBarra.length > 0) {
            codigosBarrasExtraidos = p.codigosBarra.map((cb: any) => cb.codigo);
        } else if (p.codigos_barras && Array.isArray(p.codigos_barras) && p.codigos_barras.length > 0) {
            codigosBarrasExtraidos = p.codigos_barras.map((cb: any) => typeof cb === 'string' ? cb : cb.codigo);
        } else if (p.codigos_producto && Array.isArray(p.codigos_producto) && p.codigos_producto.length > 0) {
            codigosBarrasExtraidos = p.codigos_producto.map((cb: any) => cb.codigo || cb);
        }

        const resultado: Producto = {
            id: p.id,
            nombre: p.nombre,
            codigo: p.sku || p.codigo_barras,
            codigo_barras: p.codigo_barras,
            precio_venta: precioVenta,
            precio_costo: p.precio_costo || 0,
            precio_compra: p.precio_costo || 0,
            stock: stockDisponible,
            stock_disponible_calc: stockDisponible,
            stock_total_calc: p.stock_total || 0,
            stock_reservado: p.stock_reservado || 0,
            capacidad: p.capacidad || null,
            peso: p.peso,
            codigos_barras: codigosBarrasExtraidos,
            es_fraccionado: p.es_fraccionado || false,
            unidad_medida_id: p.unidad_medida_id,
            unidad_medida_nombre: p.unidad_medida_nombre,
            conversiones: p.conversiones || [],
            precios: p.precios?.map((pr: any) => ({
                id: pr.id,
                tipo_precio_id: pr.tipo_precio_id,
                nombre: pr.nombre || pr.tipoPrecio?.nombre,
                precio: pr.precio
            })) || [],
            rangos: p.rangos || [], // Rangos de precio por cantidad (ventas)
            imagen: p.imagen || null, // Imagen principal (miniatura)
            tipo_precio_id_recomendado: tipoPrecioSeleccionado || p.tipo_precio_id_recomendado,
            tipo_precio_nombre_recomendado: tipoPrecioUsado || p.tipo_precio_nombre_recomendado,
            es_combo: p.es_combo || false,
            combo_items: p.combo_items || [],
            limite_productos: p.limite_productos || null,
            limite_venta: p.limite_venta || null,
            marca: p.marca ? { id: p.marca.id, nombre: p.marca.nombre } : null,
            unidad: p.unidad ? { id: p.unidad.id, nombre: p.unidad.nombre, codigo: p.unidad.codigo } : null,
            categoria: p.categoria ? { id: p.categoria.id, nombre: p.categoria.nombre } : null,
            principio_activo: p.principio_activo || null,
            uso_de_medicacion: p.uso_de_medicacion || null
        };

        // ✅ Conservar prestables relacionados (se usan para avisar del préstamo al vender)
        (resultado as any).prestables = Array.isArray(p.prestables) ? p.prestables : [];


        return resultado;
    };

    // ✅ Helper: Filtrar productos válidos según tipo
    const filtrarProductosValidos = (productosAPI: Producto[]): Producto[] => {
        return productosAPI.filter(p => {
            if (tipo === 'venta') {
                const esCombo = (p as any).es_combo || false;
                const tieneComponentes = ((p as any).combo_items?.length || 0) > 0;
                const permiteSinStock = (p as any).permite_venta_sin_stock || false;

                if (esCombo) {
                    // El stock de un combo es cuántos se pueden armar con sus componentes
                    return tieneComponentes && (permitirProductosSinStock || p.stock > 0);
                }

                // ✅ MODIFICADO (2026-05-26): Si permitirProductosSinStock es true, NO filtrar por stock
                if (permitirProductosSinStock) {
                    return p.precio_venta > 0; // Solo validar que tenga precio
                }

                // Si NO permitir sin stock, aplicar filtro de stock normal
                const tieneStockSuficiente = p.stock > 0;
                return (tieneStockSuficiente || (es_farmacia && permiteSinStock)) && p.precio_venta > 0;
            }
            return true;
        });
    };

    // Si se escribieron solo números, el único resultado se agrega solo cuando su ID o código es ese
    // número completo. Ej.: "51" no debe agregar el producto 151 porque el 51 esté agotado.
    const puedeAgregarseSolo = (termino: string, p: Producto): boolean => {
        if (!/^\d+$/.test(termino)) return true;
        const codigos = [p.id, p.codigo, p.codigo_barras, ...((p.codigos_barras as string[] | undefined) ?? [])];
        return codigos.some((codigo) => String(codigo ?? '').trim() === termino);
    };

    // ✅ Función para agregar producto y limpiar input/sugerencias
    const handleAgregarProductoYLimpiar = (producto: Producto) => {
        cancelarBusqueda();
        onAddProductRef.current(producto);
        setProductSearch('');
        setTerminoResultados(null);
        setProductosDisponibles([]);
        setSearchError(null);
    };

    // ✅ NIVEL 2: Cargar todos los productos una sola vez (para Fuse.js)
    useEffect(() => {
        if (!useFuseSearch || productosInicioCargados) return;

        const cargarTodosProductos = async () => {
            try {
                setIsLoading(true);
                const params = new URLSearchParams({
                    limite: '2000', // ⚡ Cargar todos los productos
                    tipo: tipo
                });

                if (almacen_id) params.append('almacen_id', almacen_id.toString());
                if (cliente_id) params.append('cliente_id', cliente_id.toString());
                if (permitirProductosSinStock) params.append('permitir_sin_stock', 'true'); // ✅ NUEVO (2026-05-26)

                const url = `/api/app/productos/listar?${params.toString()}`;

                // 📤 LOG: Mostrar exactamente qué se envía

                const response = await fetch(url);

                if (!response.ok) {
                    console.warn(`⚠️ [useProductSearch] Endpoint /listar no disponible (${response.status}), usando búsqueda tradicional`);
                    setProductosInicioCargados(true);
                    return;
                }

                const data = await response.json();

                // 📥 LOG: Mostrar exactamente qué llega del backend


                const productosAPI = data.data.map(transformarProductoAPI);

                const productosValidos = filtrarProductosValidos(productosAPI);

                setTodosProductos(productosValidos);
                setProductosInicioCargados(true);

                // 🔍 Configurar Fuse.js
                fuseIndexRef.current = new Fuse(productosValidos, {
                    keys: [
                        { name: 'nombre', weight: 0.5 },
                        { name: 'codigo', weight: 0.3 },
                        { name: 'marca.nombre', weight: 0.1 },
                        { name: 'categoria.nombre', weight: 0.1 }
                    ],
                    threshold: 0.3, // 🎯 Tolerancia 0-1 (menor = más estricto)
                    minMatchCharLength: 2,
                    limit: 10,
                    isCaseSensitive: false
                });

            } catch (error) {
                console.error('❌ [useProductSearch] Error cargando productos:', error);
                setProductosInicioCargados(true);
            } finally {
                setIsLoading(false);
            }
        };

        cargarTodosProductos();
    }, [useFuseSearch, productosInicioCargados, tipo, almacen_id, cliente_id]);

    // ✅ NIVEL 1 + 2: Función de búsqueda con debounce, caché y Fuse.js
    const buscarProductos = useCallback(async (searchTerm?: string, inmediato = false) => {
        // ✅ IMPORTANTE: Usar argumento si se proporciona, sino usar estado actual
        const term = searchTerm !== undefined ? searchTerm.trim() : productSearch.trim();

        // Si no hay búsqueda, limpiar resultados
        if (term === '') {
            cancelarBusqueda();
            setTerminoResultados(null);
            setProductosDisponibles([]);
            setSearchError(null);
            return;
        }

        // Si búsqueda muy corta, no hacer request
        if (term.length < 2) {
            cancelarBusqueda();
            setTerminoResultados(null);
            setProductosDisponibles([]);
            setSearchError(null);
            return;
        }

        // 💾 Revisar caché primero - ✅ MODIFICADO (2026-05-26): Incluir permitirProductosSinStock en clave
        const cacheKey = `${term}_${tipo}_${almacen_id}_${cliente_id}_${isClienteGeneral}_${permitirProductosSinStock}`;
        if (searchCacheRef.current.has(cacheKey)) {
            cancelarBusqueda();
            setTerminoResultados(term);
            setProductosDisponibles(searchCacheRef.current.get(cacheKey) || []);
            setSearchError(null);
            return;
        }

        // Ya se está buscando esto mismo: no pedirlo dos veces (agregaría el producto dos veces)
        if (enCursoRef.current === cacheKey) return;

        // ⏱️ Limpiar timeout anterior
        if (searchTimeoutRef.current) {
            clearTimeout(searchTimeoutRef.current);
        }

        // ⏰ Esperar 300ms antes de buscar (debounce)
        const secuencia = ++secuenciaRef.current;
        enCursoRef.current = null;
        searchTimeoutRef.current = setTimeout(async () => {
            enCursoRef.current = cacheKey;
            setIsLoading(true);
            setSearchError(null);

            try {
                let resultados: Producto[] = [];

                // ✅ NIVEL 2: Si Fuse.js está disponible, usar búsqueda local
                if (useFuseSearch && fuseIndexRef.current && productosInicioCargados) {
                    const resultadosFuse = fuseIndexRef.current.search(term);
                    resultados = resultadosFuse.map(r => r.item);
                } else {
                    // ✅ NIVEL 1: Fallback a búsqueda por API
                     // ✅ NUEVO: Debug
                    const params = new URLSearchParams({
                        q: term,
                        limite: '10',
                        tipo: tipo
                    });

                    if (almacen_id) params.append('almacen_id', almacen_id.toString());
                    if (cliente_id) params.append('cliente_id', cliente_id.toString());
                    if (permitirProductosSinStock) params.append('permitir_sin_stock', 'true'); // ✅ NUEVO (2026-05-26)
                    if (isClienteGeneral) params.append('cliente_general', 'true'); // ✅ NUEVO (2026-08-28): Indicar si es cliente GENERAL para que backend devuelva precios LICORERIA

                    const url = `/api/app/productos/buscar?${params.toString()}`;

                    const response = await fetch(url);

                    if (!response.ok) {
                        console.error(`❌ [useProductSearch] Error HTTP ${response.status}:`, response.statusText);
                        throw new Error('Error en búsqueda de productos');
                    }

                    const data = await response.json();

                    const productosAPI = data.data.map(transformarProductoAPI);

                    resultados = filtrarProductosValidos(productosAPI);
                }

                // 💾 Guardar en caché
                searchCacheRef.current.set(cacheKey, resultados);
                if (secuencia !== secuenciaRef.current) return;
                setTerminoResultados(term);
                setProductosDisponibles(resultados);

                // 🤖 Si queda 1 solo resultado, agregarlo automáticamente
                if (resultados.length === 1 && puedeAgregarseSolo(term, resultados[0])) {
                    handleAgregarProductoYLimpiar(resultados[0]);
                }
            } catch (error) {
                console.error('❌ [useProductSearch] Error:', error);
                if (secuencia !== secuenciaRef.current) return;
                setSearchError('Error al buscar productos');
                setProductosDisponibles([]);
            } finally {
                if (secuencia === secuenciaRef.current) {
                    enCursoRef.current = null;
                    setIsLoading(false);
                }
            }
        }, inmediato ? 0 : 300); // ⏱️ 300ms debounce (Enter y el botón buscan al instante)
    }, [cancelarBusqueda, productSearch, tipo, almacen_id, cliente_id, isClienteGeneral, useFuseSearch, productosInicioCargados]);

    // ✅ Limpiar timeout al desmontar o cuando cambian dependencias
    useEffect(() => {
        return () => {
            if (searchTimeoutRef.current) {
                clearTimeout(searchTimeoutRef.current);
            }
        };
    }, []);

    // ✅ AUTO-DISPARAR búsqueda cuando productSearch cambia (para que funcione sin presionar botón)
    // ⚠️ PERO: Solo buscar si hay más de 1 carácter (evitar búsquedas innecesarias en page load)
    useEffect(() => {
        if (productSearch.trim().length >= 1) {
            buscarProductos(productSearch);
        } else if (productSearch.trim().length === 0) {
            // Limpiar resultados si se borra todo
            cancelarBusqueda();
            setTerminoResultados(null);
            setProductosDisponibles([]);
            setSearchError(null);
        }
    }, [productSearch, buscarProductos, cancelarBusqueda]);

    // ✅ Manejar resultado del escáner (búsqueda EXACTA por código de barras)
    const handleScannerResult = useCallback(async (result: string) => {
        if (!result) return;


        try {
            setIsLoading(true);
            setSearchError(null);

            let producto: Producto | null = null;

            // ✅ NIVEL 2: Si Fuse.js está disponible, buscar localmente primero
            if (useFuseSearch && fuseIndexRef.current && productosInicioCargados) {
                const resultadosFuse = fuseIndexRef.current.search(result, { limit: 1 });
                if (resultadosFuse.length > 0) {
                    producto = resultadosFuse[0].item;
                }
            }

            // ✅ Fallback a API si Fuse.js no encontró nada
            if (!producto) {
                const params = new URLSearchParams({
                    q: result,
                    tipo_busqueda: 'exacta',
                    limite: '1',
                    tipo: tipo
                });

                if (almacen_id) params.append('almacen_id', almacen_id.toString());
                if (cliente_id) params.append('cliente_id', cliente_id.toString());
                if (permitirProductosSinStock) params.append('permitir_sin_stock', 'true'); // ✅ NUEVO (2026-05-26)
                if (isClienteGeneral) params.append('cliente_general', 'true'); // ✅ NUEVO (2026-08-28): Indicar si es cliente GENERAL para que backend devuelva precios LICORERIA

                const url = `/api/productos/buscar?${params.toString()}`;
                const response = await fetch(url);

                if (!response.ok) {
                    console.error(`❌ [Scanner] Error HTTP ${response.status}:`, response.statusText);
                    throw new Error('Error buscando producto');
                }

                const data = await response.json();

                if (data.data && data.data.length > 0) {
                    producto = transformarProductoAPI(data.data[0]);
                }
            }

            if (producto) {

                // ✅ Validar producto para ventas
                if (tipo === 'venta') {
                    const esCombo = (producto as any).es_combo || false;
                    const tieneComponentes = ((producto as any).combo_items?.length || 0) > 0;


                    if (!esCombo) {
                        if (producto.stock === 0) {
                            console.warn('⚠️ [Scanner] Producto sin stock disponible');
                            NotificationService.error('Producto sin stock disponible');
                            return;
                        }

                        if (producto.precio_venta === 0) {
                            console.warn('⚠️ [Scanner] Producto sin precio de venta configurado');
                            NotificationService.error('Producto sin precio de venta configurado');
                            return;
                        }
                    } else {
                        if (!tieneComponentes) {
                            console.warn('⚠️ [Scanner] Combo sin productos componentes configurados');
                            NotificationService.error('Combo sin productos componentes configurados');
                            return;
                        }
                        if (!permitirProductosSinStock && producto.stock <= 0) {
                            NotificationService.error('Combo agotado: falta stock de sus componentes');
                            return;
                        }
                    }
                }

                handleAgregarProductoYLimpiar(producto);
                NotificationService.success(`Producto escaneado: ${producto.nombre}`);
            } else {
                NotificationService.error('No se encontró producto con ese código de barras');
            }
        } catch (error) {
            console.error('❌ [Scanner] Error:', error);
            NotificationService.error('Error al buscar producto escaneado');
        } finally {
            setIsLoading(false);
        }
    }, [tipo, almacen_id, cliente_id, isClienteGeneral, useFuseSearch, productosInicioCargados]);

    return {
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
    };
}
