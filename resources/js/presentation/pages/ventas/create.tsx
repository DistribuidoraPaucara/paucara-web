import AvisoDiaBloqueado from '@/presentation/components/entregas/AvisoDiaBloqueado';
import { evitarEnvioConEnter, irABuscadorProductos, irACampo, useAtajosDocumento } from '@/application/hooks/use-atajos-documento';
import { useAuth } from '@/application/hooks/use-auth';
import { useCajaWarning } from '@/application/hooks/use-caja-warning';
import AppLayout from '@/layouts/app-layout';
import VentaPreviewModal from '@/presentation/components/VentaPreviewModal';
import { AlertSinCaja } from '@/presentation/components/cajas/alert-sin-caja';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { UbicacionesMultiplesModal } from '@/presentation/pages/logistica/entregas/components/UbicacionesMultiplesModal'; // ✅ NUEVO (2026-08-26): Modal de mapa
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { AlertCircle, Check, Loader2, MapPin, Store, Truck, User, Wallet } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// Importar componentes y hooks adicionales
import { useClienteSearch } from '@/infrastructure/hooks/use-api-search';
import ProductosTable, { DetalleProducto } from '@/presentation/components/ProductosTable';
import EntregaSearchSelector from '@/presentation/components/entregas/EntregaSearchSelector';
import InputSearch from '@/presentation/components/ui/input-search';
import { Kbd, KbdBoton } from '@/presentation/components/ui/kbd';
import ModalCrearCliente from '@/presentation/components/ui/modal-crear-cliente';
import SearchSelect, { SelectOption } from '@/presentation/components/ui/search-select';

// Importar servicios adicionales
import { usePrecioRangoCarrito } from '@/application/hooks/use-precio-rango-carrito';
import { NotificationService } from '@/infrastructure/services/notification.service';

// Importar tipos del domain y servicio
import type { Cliente } from '@/domain/entities/clientes';
import type { TipoDocumento } from '@/domain/entities/tipos-documento';
import type { TipoPago } from '@/domain/entities/tipos-pago';
import type { DetalleVentaFormData, EstadoDocumento, Moneda, Producto, Venta } from '@/domain/entities/ventas';

import {
    abrirPantallaPrestamoEnNuevaVentana,
    calcularPrestamesParaVenta,
    tieneProductosPrestables,
} from '@/infrastructure/helpers/prestables.helper';
import ventasService from '@/infrastructure/services/ventas.service';
import { formatCurrencyMinimalDecimals } from '@/lib/utils';

interface TipoPrecio {
    id: number;
    codigo: string;
    nombre: string;
}

interface PageProps extends InertiaPageProps {
    clientes: Cliente[];
    cliente_general?: Cliente; // ✅ NUEVO (2026-08-24): Cliente GENERAL para auto-seleccionar
    productos: Producto[]; // ✅ Ahora array vacío (búsqueda via API)
    almacenes: Array<{ id: number; nombre: string }>; // ✅ NUEVO: Lista de almacenes
    monedas: Moneda[];
    estados_documento: EstadoDocumento[];
    tipos_pago: TipoPago[];
    tipos_documento: TipoDocumento[];
    tipos_precio: TipoPrecio[]; // ✅ NUEVO: Tipos de precio para asignar por defecto
    almacen_id_empresa: number; // ✅ NUEVO: Almacén de la empresa principal
    es_farmacia: boolean; // ✅ NUEVO: Indicador para mostrar/ocultar campos de medicamentos
    auth: {
        user: {
            id: number;
            name: string;
        };
    };
    venta?: Venta;
    venta_duplicar?: Venta; // ✅ Copia prellenada de una venta existente (duplicar). Se guarda como venta NUEVA al confirmar
}

export default function VentaForm() {
    const { can } = useAuth();
    const {
        clientes,
        cliente_general,
        productos,
        monedas,
        estados_documento,
        tipos_pago,
        tipos_documento,
        tipos_precio,
        almacen_id_empresa,
        es_farmacia,
        logistica_envios,
        auth,
        venta,
        venta_duplicar,
    } = usePage<PageProps>().props;
    const isEditing = Boolean(venta);
    const isDuplicando = !venta && Boolean(venta_duplicar);
    // Fuente de datos iniciales: venta existente (edición) o copia (duplicar)
    const ventaBase = venta ?? venta_duplicar;
    const { shouldShowBanner } = useCajaWarning();

    // ✅ DEBUG: Detectar cambios en es_farmacia y logistica_envios
    useEffect(() => {
        // Si cambió el valor, recarga la página para obtener datos frescos
        console.warn('⚠️ Si cambiaste es_farmacia o logistica_envios en Empresa, necesitas refrescar los datos');
    }, [es_farmacia, logistica_envios]);

    // Validaciones defensivas para evitar errores usando useMemo
    const clientesSeguro = useMemo(() => clientes || [], [clientes]);
    const productosSeguro = useMemo(() => productos || [], [productos]);
    const monedasSeguro = useMemo(() => monedas || [], [monedas]);
    const estadosSeguro = useMemo(() => estados_documento || [], [estados_documento]);
    const tiposPagoSeguro = useMemo(() => tipos_pago || [], [tipos_pago]);
    const tiposDocumentoSeguro = useMemo(() => tipos_documento || [], [tipos_documento]);

    // ✅ Obtener el ID del documento Recibo (REC) por defecto
    const tipoDocumentoReciboId = useMemo(() => {
        const recibo = tiposDocumentoSeguro.find((doc) => doc.codigo === 'REC' || doc.nombre === 'Recibo');
        return recibo?.id || 3; // Fallback a 3 si no se encuentra
    }, [tiposDocumentoSeguro]);

    // ✅ Obtener el ID del estado APROBADO por defecto
    const estadoDocumentoAprobadoId = useMemo(() => {
        const aprobado = estadosSeguro.find((estado) => estado.codigo === 'APROBADO');
        return aprobado?.id || estadosSeguro[0]?.id || 0; // Fallback al primer estado
    }, [estadosSeguro]);

    // Mapeo de iconos para tipos de pago
    const getIconoEmoji = (icono?: string): string => {
        return (
            {
                Banknote: '💵',
                Send: '📤',
                CreditCard: '💳',
                DollarSign: '💰',
            }[icono || ''] || '💰'
        );
    };

    // Opciones para SearchSelect
    const tiposPagoOptions: SelectOption[] = useMemo(
        () =>
            tiposPagoSeguro.map((tipo) => ({
                value: tipo.id,
                label: `${getIconoEmoji(tipo.icono)} ${tipo.nombre}`,
                description: tipo.codigo,
            })),
        [tiposPagoSeguro],
    );

    const [detallesWithProducts, setDetallesWithProducts] = useState<DetalleProducto[]>([]);
    const [showPreviewModal, setShowPreviewModal] = useState(false);
    const [stockValido, setStockValido] = useState(true);

    // ✅ NUEVO: Estados para direcciones del cliente
    const [direccionesDisponibles, setDireccionesDisponibles] = useState<
        Array<{
            id: number;
            direccion: string;
            localidad?: string | { nombre?: string };
            observaciones?: string;
            latitud?: number;
            longitud?: number;
            es_principal?: boolean;
            activa?: boolean;
        }>
    >([]);
    const [cargandoDirecciones, setCargandoDirecciones] = useState(false);

    // ✅ NUEVO: Estados para preventistas
    interface Preventista {
        id: number;
        name: string;
    }
    const [preventistas, setPrevenstitas] = useState<Preventista[]>([]);
    const [cargandoPrevenstitas, setCargandoPrevenstitas] = useState(true);

    // ✅ NUEVO: Estados para entregas disponibles
    interface Entrega {
        id: number;
        numero_entrega: string;
        estado?: string;
        chofer?: { name: string };
        vehiculo?: { placa: string };
    }

    // Estados para validación de caja abierta
    interface CajaInfo {
        tiene_caja_abierta: boolean;
        es_de_hoy?: boolean;
        dias_atras?: number;
        caja_nombre?: string;
        usuario_caja?: string;
        mensaje?: string;
    }

    const [cajaInfo, setCajaInfo] = useState<CajaInfo | null>(null);
    const [cargandoCaja, setCargandoCaja] = useState(true);

    // ✅ NUEVO (2026-08-26): Estado para modal de mapa de ubicación
    const [showMapaUbicacion, setShowMapaUbicacion] = useState(false);

    // ✅ NUEVO: Rastrear qué tipos de precio han sido seleccionados manualmente por el usuario
    const [manuallySelectedTipoPrecio, setManuallySelectedTipoPrecio] = useState<Record<number, boolean>>({});

    // ✅ NUEVO: Rastrear items seleccionados en combos por cada detalle
    const [comboItemsMap, setComboItemsMap] = useState<Record<number, any[]>>({});

    // ✅ NUEVO: Obtener ID del tipo de precio LICORERIA desde props
    const tipoPrecioLicoreriId = useMemo(() => {
        const licoreria = tipos_precio?.find((tp) => tp.codigo === 'LICORERIA' || tp.nombre?.toUpperCase() === 'LICORERIA');
        return licoreria?.id || null;
    }, [tipos_precio]);

    // ✅ NUEVO: Obtener ID del tipo de precio VENTA desde props
    const tipoPrecioVentaId = useMemo(() => {
        const venta = tipos_precio?.find((tp) => tp.codigo === 'VENTA' || tp.nombre?.toUpperCase() === 'VENTA');
        return venta?.id || null;
    }, [tipos_precio]);

    // Verificar si hay caja abierta (de cualquier día)
    useEffect(() => {
        const verificarCaja = async () => {
            try {
                const response = await fetch('/ventas/check-caja-abierta');
                const data = await response.json();
                setCajaInfo(data);
            } catch (error) {
                console.error('❌ Error verificando caja (Ventas):', error);
                // Si hay error, permitir acceso (mejor UX que bloquear)
                setCajaInfo({ tiene_caja_abierta: true });
            } finally {
                setCargandoCaja(false);
            }
        };

        verificarCaja();
    }, []);

    // ✅ NUEVO: Cargar preventistas al montar el componente
    useEffect(() => {
        const cargarPrevenstitas = async () => {
            try {
                const response = await fetch('/api/preventistas');
                const data = await response.json();
                if (data.success && Array.isArray(data.preventistas)) {
                    setPrevenstitas(data.preventistas);
                } else {
                    console.warn('⚠️ Respuesta de preventistas inválida:', data);
                    setPrevenstitas([]);
                }
            } catch (error) {
                console.error('❌ Error al cargar preventistas:', error);
                setPrevenstitas([]);
            } finally {
                setCargandoPrevenstitas(false);
            }
        };

        cargarPrevenstitas();
    }, []);

    // ✅ NUEVO: Entrega search is now handled by EntregaSearchSelector component (backend search)

    // Hook para calcular carrito con precios por rango
    const precioRango = usePrecioRangoCarrito(500); // Debounce de 500ms

    // Estado para InputSearch de cliente
    const [clienteValue, setClienteValue] = useState<string | number | null>(null);
    const [clienteDisplay, setClienteDisplay] = useState<string>('');
    const [clienteSeleccionado, setClienteSeleccionado] = useState<Cliente | null>(null); // ✅ NUEVO: Guardar cliente completo
    const [clienteRaw, setClienteRaw] = useState<any>(null); // ✅ NUEVO (2026-08-26): Guardar datos raw de búsqueda con direcciones

    // Hook para búsqueda de clientes
    const { search: searchClientes } = useClienteSearch({ allowEmptyQuery: true }); // Vacío → primeros 15 clientes

    // Estado para el modal de crear cliente
    const [showCreateClienteModal, setShowCreateClienteModal] = useState(false);
    const [clienteSearchQuery, setClienteSearchQuery] = useState('');

    // Estado para el modal de selección de salida (imprimir, Excel, PDF)
    const [showOutputModal, setShowOutputModal] = useState(false);
    const [ventaCreada, setVentaCreada] = useState<{ id: number; numero: string; fecha: string } | null>(null);

    // ✅ NUEVO: Estado para manejar el cargando al guardar venta
    const [isSubmitting, setIsSubmitting] = useState(false);

    const { data, setData, processing, errors, reset } = useForm({
        numero: ventaBase?.numero || '', // Solo para edición, se genera automáticamente para nuevas ventas
        fecha: ventaBase?.fecha || new Date().toISOString().split('T')[0],
        subtotal: ventaBase?.subtotal || 0,
        descuento: ventaBase?.descuento || 0,
        impuesto: ventaBase?.impuesto || 0,
        total: ventaBase?.total || 0,
        observaciones: ventaBase?.observaciones || '',
        cliente_id: ventaBase?.cliente_id || 0,
        usuario_id: auth?.user?.id || 0,
        estado_documento_id: ventaBase?.estado_documento_id || estadoDocumentoAprobadoId, // ✅ MODIFICADO: Usa APROBADO por defecto
        moneda_id: ventaBase?.moneda_id || 1, // Solo para edición, se establece automáticamente a BOB para nuevas ventas
        proforma_id: ventaBase?.proforma_id || undefined,
        tipo_pago_id: ventaBase?.tipo_pago_id || 1, // EFECTIVO por defecto
        tipo_documento_id: ventaBase?.tipo_documento_id || tipoDocumentoReciboId, // ✅ MODIFICADO: Usa Recibo (REC) por defecto dinámicamente
        almacen_id: ventaBase?.almacen_id || almacen_id_empresa, // ✅ MODIFICADO: Usa almacén de la empresa
        requiere_envio: ventaBase?.requiere_envio || false,
        canal_origen: ventaBase?.canal_origen || 'PRESENCIAL',
        estado_logistico: ventaBase?.estado_logistico || undefined,
        // ✅ NUEVO: Campo para logística de envíos
        empresa_logistica_id: (ventaBase?.empresa_logistica_id ? Number(ventaBase.empresa_logistica_id) : null) as number | null,
        // ✅ NUEVO: Campos de pago y auditoría
        monto_pagado_inicial: ventaBase?.monto_pagado_inicial || 0,
        referencia_pago: ventaBase?.referencia_pago || '',
        // ✅ NUEVO: Política de pago por defecto ANTICIPADO_100 para ventas directas
        politica_pago: ventaBase?.politica_pago || 'ANTICIPADO_100',
        // ✅ NUEVO: Estado de pago por defecto PAGADO (consistente con proformas)
        estado_pago: ventaBase?.estado_pago || 'PAGADO',
        // ✅ NUEVO: Dirección del cliente para envío
        direccion_cliente_id: (ventaBase?.direccion_cliente_id ? Number(ventaBase.direccion_cliente_id) : null) as number | null,
        // Fecha en que el cliente pide la entrega (opcional)
        fecha_entrega_comprometida: '',
        // ✅ NUEVO: Preventista (User con rol de preventista)
        preventista_id: (ventaBase?.preventista_id ? Number(ventaBase.preventista_id) : null) as number | null,
        // ✅ NUEVO: Entrega (para asignar venta a una entrega existente)
        entrega_id: (ventaBase?.entrega_id ? Number(ventaBase.entrega_id) : null) as number | null,
    });

    // ✅ NUEVO (2026-04-21): Estado para múltiples pagos por venta
    interface Pago {
        id: string;
        tipo_pago_id: number;
        monto: number;
        tipo_pago_nombre?: string;
    }
    const [pagos, setPagos] = useState<Pago[]>([]);

    // ✅ NUEVO (2026-05-02): Estados para desglose de pago (Efectivo + Transferencia/QR)
    // Cobro desglosado (efectivo + transferencia/QR) para todas las empresas
    const [montoEfectivo, setMontoEfectivo] = useState<number | ''>(Number(ventaBase?.monto_pagado_inicial) > 0 ? Number(ventaBase?.monto_pagado_inicial) : '');
    const [montoTransferencia, setMontoTransferencia] = useState<number | ''>('');

    // A crédito no se cobra en el momento: se limpian los montos ingresados
    useEffect(() => {
        if (tipos_pago?.find((t: TipoPago) => t.id === data.tipo_pago_id)?.codigo === 'CREDITO') {
            setMontoEfectivo('');
            setMontoTransferencia('');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data.tipo_pago_id]);

    // Tipo de pago y monto pagado a partir del desglose efectivo / transferencia
    useEffect(() => {
        const efectivo = Number(montoEfectivo) || 0;
        const transferencia = Number(montoTransferencia) || 0;
        const totalPagado = efectivo + transferencia;

        // Solo un medio: se elige solo. Con los dos se respeta el tipo elegido
        // (no hay tipo "mixto"; el id 4 es Tarjeta). El crédito no se toca.
        const codigoActual = tipos_pago?.find((t: TipoPago) => t.id === data.tipo_pago_id)?.codigo;
        if (codigoActual !== 'CREDITO') {
            const automatico = efectivo > 0 && transferencia === 0 ? 1 : transferencia > 0 && efectivo === 0 ? 2 : null;
            if (automatico !== null && automatico !== data.tipo_pago_id) setData('tipo_pago_id', automatico);
        }

        if (totalPagado !== Number(data.monto_pagado_inicial || 0)) setData('monto_pagado_inicial', totalPagado);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [montoEfectivo, montoTransferencia, data.monto_pagado_inicial]);

    // ✅ NUEVO (2026-08-26): Setear politica_pago = CONTRA_ENTREGA cuando requiere_envio = true
    const politicaPagoAnteriorRef = useRef<string | null>(null);

    useEffect(() => {
        if (data.requiere_envio) {
            // Guardar política anterior para poder revertir
            politicaPagoAnteriorRef.current = data.politica_pago || 'ANTICIPADO_100';
            // Auto-setear política a CONTRA_ENTREGA (sin cambiar tipo_pago_id)
            setData('politica_pago', 'CONTRA_ENTREGA' as any);
            console.log('✅ [requiere_envio=true] Auto-seleccionando politica_pago = CONTRA_ENTREGA');
        } else if (politicaPagoAnteriorRef.current !== null) {
            // Si desactiva requiere_envio, revertir política anterior
            // ✅ FIX (2026-11-06): No restaurar CREDITO si el tipo de pago ya no es crédito
            const tipoActual = (tipos_pago || []).find((t: any) => t.id === data.tipo_pago_id);
            const anterior =
                politicaPagoAnteriorRef.current === 'CREDITO' && tipoActual?.codigo !== 'CREDITO'
                    ? 'ANTICIPADO_100'
                    : politicaPagoAnteriorRef.current;
            setData('politica_pago', anterior as any);
            console.log('✅ [requiere_envio=false] Revertiendo politica_pago a:', politicaPagoAnteriorRef.current);
        }
    }, [data.requiere_envio]);

    // ✅ NUEVO: Guardar automáticamente en localStorage con debounce
    const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const clienteBorradoRef = useRef(false);
    // Limpieza manual del cliente (botón X): el auto-select de GENERAL no debe volver a colocarlo
    const clienteLimpiadoManualRef = useRef(false);

    useEffect(() => {
        // No guardar si estamos editando o duplicando (no pisar el borrador normal de "Nueva venta")
        if (isEditing || isDuplicando) return;

        if (debounceTimeoutRef.current) {
            clearTimeout(debounceTimeoutRef.current);
        }

        debounceTimeoutRef.current = setTimeout(() => {
            try {
                const datosAGuardar = {
                    data,
                    detallesWithProducts,
                    clienteValue,
                    clienteDisplay,
                    clienteSeleccionado,
                    manuallySelectedTipoPrecio,
                };
                localStorage.setItem('venta-create-draft', JSON.stringify(datosAGuardar));
                // console.log('✅ Venta guardada en localStorage');
            } catch (error) {
                console.error('❌ Error guardando venta en localStorage:', error);
            }
        }, 1000); // Debounce de 1 segundo

        return () => {
            if (debounceTimeoutRef.current) {
                clearTimeout(debounceTimeoutRef.current);
            }
        };
    }, [data, detallesWithProducts, clienteValue, clienteDisplay, clienteSeleccionado, manuallySelectedTipoPrecio, isEditing]);

    // ✅ NUEVO: Restaurar datos del localStorage al cargar
    useEffect(() => {
        // No restaurar si estamos editando o duplicando (la copia tiene prioridad sobre el borrador local)
        if (isEditing || isDuplicando) return;

        const datosGuardados = localStorage.getItem('venta-create-draft');
        if (datosGuardados) {
            try {
                const parsed = JSON.parse(datosGuardados);
                // Restaurar datos del formulario
                if (parsed.data) {
                    Object.keys(parsed.data).forEach((key: string) => {
                        setData(key as any, parsed.data[key]);
                    });
                }

                // Restaurar detalles
                if (parsed.detallesWithProducts && parsed.detallesWithProducts.length > 0) {
                    setDetallesWithProducts(parsed.detallesWithProducts);
                }

                // Restaurar cliente
                if (parsed.clienteValue !== null) {
                    setClienteValue(parsed.clienteValue);
                }
                if (parsed.clienteDisplay) {
                    setClienteDisplay(parsed.clienteDisplay);
                }
                if (parsed.clienteSeleccionado) {
                    setClienteSeleccionado(parsed.clienteSeleccionado);
                }

                // Restaurar selecciones manuales de tipo de precio
                if (parsed.manuallySelectedTipoPrecio) {
                    setManuallySelectedTipoPrecio(parsed.manuallySelectedTipoPrecio);
                }

                NotificationService.success('✅ Venta restaurada desde borrador anterior');
            } catch (error) {
                console.error('❌ Error restaurando venta desde localStorage:', error);
            }
        }
    }, []); // Solo ejecutar al montar el componente

    // ✅ NUEVO (2026-08-24): Auto-seleccionar cliente GENERAL al montar O cuando se limpia el formulario
    useEffect(() => {
        if (isEditing) return; // No aplicar si estamos editando
        if (data.cliente_id && data.cliente_id !== 0) return; // No cambiar si ya hay uno seleccionado
        if (clienteLimpiadoManualRef.current) {
            // El usuario quitó el cliente con la X: no volver a colocar GENERAL
            clienteLimpiadoManualRef.current = false;
            return;
        }

        if (cliente_general && cliente_general.id) {
            console.log('✅ Auto-seleccionando cliente GENERAL:', cliente_general);
            setData('cliente_id', cliente_general.id);
            setClienteValue(cliente_general.id);
            setClienteDisplay(cliente_general.nombre + (cliente_general.nit ? ` (${cliente_general.nit})` : ''));
            setClienteSeleccionado(cliente_general as Cliente);

            // Solo si el usuario borró el cliente: al abrir la página los precios no deben cambiar
            if (clienteBorradoRef.current) {
                clienteBorradoRef.current = false;
                aplicarTipoPrecioDeCliente(cliente_general as Cliente);
            }
        }
    }, [data.cliente_id, cliente_general, isEditing]); // ✅ También cuando cliente_id se limpia

    // Inicializar detalles con productos y combo items map
    useEffect(() => {
        if (ventaBase?.detalles) {
            setDetallesWithProducts(
                ventaBase.detalles.map((d) => ({
                    id: d.id,
                    producto_id: d.producto_id,
                    cantidad: d.cantidad,
                    precio_unitario: d.precio_unitario,
                    descuento: d.descuento || 0,
                    subtotal: d.subtotal,
                    producto: d.producto,
                })),
            );

            // ✅ NUEVO: Inicializar comboItemsMap desde combo_items_seleccionados guardados
            const nuevoComboMap: Record<number, any[]> = {};
            ventaBase.detalles.forEach((d, index) => {
                if ((d.producto as any)?.es_combo && d.combo_items_seleccionados?.length) {
                    // Convertir combo_items_seleccionados de vuelta al formato de combo_items para el mapa
                    const comboItemsDelDB = d.combo_items_seleccionados.map((item: any) => ({
                        id: item.combo_item_id,
                        producto_id: item.producto_id,
                        cantidad: item.cantidad,
                        incluido: item.incluido !== false,
                    }));
                    nuevoComboMap[index] = comboItemsDelDB;

                    /* console.log(`📦 [Inicializar venta] Combo desde DB (index ${index}):`, {
                        producto_id: d.producto_id,
                        items: comboItemsDelDB
                    }); */
                }
            });

            if (Object.keys(nuevoComboMap).length > 0) {
                setComboItemsMap(nuevoComboMap);
            }
        }
    }, [ventaBase]);

    // Duplicar: la copia viene de la venta original, así que sus productos no traen stock, precios por tipo
    // ni conversiones actuales. Se vuelven a consultar con el mismo endpoint de búsqueda que usa la pantalla.
    // Se conservan cantidad, precio, descuento y combos de la venta original.
    const duplicadoRefrescadoRef = useRef(false);
    useEffect(() => {
        if (!isDuplicando || duplicadoRefrescadoRef.current || detallesWithProducts.length === 0) return;
        duplicadoRefrescadoRef.current = true;

        const esClienteGeneral = Boolean(cliente_general?.id) && data.cliente_id === cliente_general?.id;
        const productoIds = [...new Set(detallesWithProducts.map((d) => d.producto_id))];

        Promise.all(
            productoIds.map(async (productoId) => {
                const params = new URLSearchParams({ q: String(productoId), tipo_busqueda: 'exacta', limite: '1', tipo: 'venta' });
                if (data.cliente_id) params.append('cliente_id', String(data.cliente_id));
                if (esClienteGeneral) params.append('cliente_general', 'true');
                try {
                    const res = await fetch(`/api/productos/buscar?${params.toString()}`);
                    if (!res.ok) return null;
                    const json = await res.json();
                    return (json.data?.[0] ?? null) as any;
                } catch {
                    return null;
                }
            }),
        ).then((frescos) => {
            const porId = new Map<number, any>();
            frescos.forEach((f) => {
                if (f) porId.set(f.id, f);
            });

            setDetallesWithProducts((prev) =>
                prev.map((d) => {
                    const f = porId.get(d.producto_id);
                    if (!f) return d; // Sin stock/no disponible: queda con los datos de la venta original

                    const conversiones = f.conversiones || [];
                    const esFraccionado = Boolean(f.es_fraccionado) && conversiones.length > 0;
                    const producto = {
                        ...d.producto,
                        stock: f.stock_disponible || 0,
                        stock_disponible_calc: f.stock_disponible || 0,
                        stock_total_calc: f.stock_total || 0,
                        stock_reservado: f.stock_reservado || 0,
                        precios: (f.precios || []).map((pr: any) => ({
                            id: pr.id,
                            tipo_precio_id: pr.tipo_precio_id,
                            nombre: pr.nombre || pr.tipoPrecio?.nombre,
                            precio: pr.precio,
                        })),
                        conversiones,
                        es_fraccionado: Boolean(f.es_fraccionado),
                        unidad_medida_id: f.unidad_medida_id,
                        unidad_medida_nombre: f.unidad_medida_nombre,
                        tipo_precio_id_recomendado: f.tipo_precio_id_recomendado,
                        tipo_precio_nombre_recomendado: f.tipo_precio_nombre_recomendado,
                        es_combo: Boolean(f.es_combo),
                        combo_items: f.combo_items || [],
                    };

                    return {
                        ...d,
                        producto,
                        es_fraccionado: esFraccionado,
                        conversiones,
                        unidad_medida_id: f.unidad_medida_id,
                        unidad_medida_nombre: f.unidad_medida_nombre,
                        unidad_venta_id: esFraccionado ? conversiones[0].unidad_destino_id : f.unidad_medida_id,
                        tipo_precio_id_recomendado: f.tipo_precio_id_recomendado,
                        tipo_precio_nombre_recomendado: f.tipo_precio_nombre_recomendado,
                    };
                }),
            );
        });
    }, [isDuplicando, detallesWithProducts, data.cliente_id, cliente_general]);

    // Sincronizar el estado del InputSearch con los datos del formulario
    useEffect(() => {
        if (data.cliente_id !== clienteValue) {
            setClienteValue(data.cliente_id);
        }
    }, [data.cliente_id, clienteValue]);

    // Inicializar el display del cliente cuando se carga la venta existente
    useEffect(() => {
        if (ventaBase?.cliente && !clienteDisplay) {
            setClienteDisplay(ventaBase.cliente.nombre + (ventaBase.cliente.nit ? ` (${ventaBase.cliente.nit})` : ''));
            setClienteValue(ventaBase.cliente.id);
            setClienteSeleccionado(ventaBase.cliente);
        }
    }, [ventaBase?.cliente, clienteDisplay]);

    // ✅ OPTIMIZADO (2026-08-26): Usar direcciones de búsqueda si están disponibles, sino fetch separado
    // Antes: Siempre hacía fetch a /api/clientes/{id}
    // Ahora: Primero intenta usar direcciones que vinieron en la búsqueda (clienteRaw)
    //        Solo si no están disponibles, hace fetch como fallback
    useEffect(() => {
        if (data.cliente_id && data.cliente_id !== 0 && typeof data.cliente_id === 'number') {
            setCargandoDirecciones(true);

            // ✅ PRIMER INTENTO: Usar direcciones que ya vienen de la búsqueda
            if (clienteRaw?.direcciones && Array.isArray(clienteRaw.direcciones)) {
                console.log('✅ [DIRECCIONES] Usando direcciones de búsqueda (NO fetch separado):', clienteRaw.direcciones);
                const direccionesActivas = clienteRaw.direcciones.filter((d: any) => d.activa !== false);
                setDireccionesDisponibles(direccionesActivas);
                setCargandoDirecciones(false);

                // Auto-seleccionar dirección si no hay una seleccionada
                if (!data.direccion_cliente_id && direccionesActivas.length > 0) {
                    const direccionPrincipal = direccionesActivas.find((d: any) => d.es_principal);
                    if (direccionPrincipal) {
                        console.log('✅ Auto-seleccionando dirección principal:', direccionPrincipal);
                        setData('direccion_cliente_id', direccionPrincipal.id);
                    } else if (direccionesActivas.length === 1) {
                        console.log('✅ Auto-seleccionando única dirección:', direccionesActivas[0]);
                        setData('direccion_cliente_id', direccionesActivas[0].id);
                    }
                }
                return;
            }

            // ✅ FALLBACK: Si no vienen direcciones en búsqueda, hacer fetch separado
            console.log('⚠️ [DIRECCIONES] clienteRaw no tiene direcciones, haciendo fetch...');
            const cargarClienteYDirecciones = async () => {
                try {
                    const response = await fetch(`/api/clientes/${data.cliente_id}`, {
                        headers: {
                            Accept: 'application/json',
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                    });
                    if (response.ok) {
                        const result = await response.json();
                        if (result.success && result.data) {
                            // ✅ Guardar cliente completo
                            setClienteSeleccionado(result.data);

                            // ✅ Procesar direcciones
                            if (result.data?.direcciones) {
                                const direccionesActivas = result.data.direcciones.filter((d: any) => d.activa !== false);
                                console.log('📍 [DIRECCIONES CARGADAS] Estructura completa:', direccionesActivas);
                                setDireccionesDisponibles(direccionesActivas);

                                // ✅ Auto-seleccionar dirección si no hay una seleccionada
                                if (!data.direccion_cliente_id && direccionesActivas.length > 0) {
                                    const direccionPrincipal = direccionesActivas.find((d: any) => d.es_principal);
                                    if (direccionPrincipal) {
                                        console.log('✅ Auto-seleccionando dirección principal:', direccionPrincipal);
                                        setData('direccion_cliente_id', direccionPrincipal.id);
                                    } else if (direccionesActivas.length === 1) {
                                        const unica = direccionesActivas[0];
                                        console.log('✅ Auto-seleccionando única dirección:', unica);
                                        setData('direccion_cliente_id', unica.id);
                                    }
                                }
                            } else {
                                setDireccionesDisponibles([]);
                            }
                        }
                    }
                } catch (error) {
                    console.error('❌ Error cargando cliente y direcciones:', error);
                    setDireccionesDisponibles([]);
                } finally {
                    setCargandoDirecciones(false);
                }
            };
            cargarClienteYDirecciones();
        } else {
            setDireccionesDisponibles([]);
            setCargandoDirecciones(false);
        }
    }, [data.cliente_id, clienteRaw]);

    // ✅ REMOVIDO (2026-08-24): Búsqueda automática de cliente GENERAL
    // Optimización: Los clientes se buscan lazy via /api/ventas/search/clientes
    // El usuario debe buscar y seleccionar el cliente manualmente
    // Esto reduce tamaño inicial de página en ~10-20 KB

    // ✅ NUEVO: Sincronizar política de pago cuando se selecciona tipo de pago CREDITO
    useEffect(() => {
        // Acceder directamente a tipos_pago desde props sin usar tiposPagoSeguro para evitar problemas de dependencias
        const tiposDisponibles = tipos_pago || [];
        const tipoPagoSeleccionado = tiposDisponibles.find((t: any) => t.id === data.tipo_pago_id);

        if (tipoPagoSeleccionado?.codigo === 'CREDITO') {
            // Si es CREDITO, cambiar política de pago a CREDITO
            setData('politica_pago', 'CREDITO');
            // console.log(`💳 Tipo de pago CREDITO seleccionado - Política de pago actualizada a CREDITO`);
        } else if (data.politica_pago === 'CREDITO') {
            // Si no es CREDITO pero la política era CREDITO, revertir a ANTICIPADO_100
            setData('politica_pago', 'ANTICIPADO_100');
            // console.log(`💵 Tipo de pago no-CREDITO seleccionado - Política de pago revertida a ANTICIPADO_100`);
        }
    }, [data.tipo_pago_id]);

    // Función para manejar la creación de cliente
    const handleCreateCliente = (searchQuery: string) => {
        setClienteSearchQuery(searchQuery);
        setShowCreateClienteModal(true);
    };

    // Función para manejar cuando se crea un cliente exitosamente
    const handleClienteCreated = (cliente: Cliente) => {
        // Actualizar el valor del cliente en el formulario
        setData('cliente_id', cliente.id);

        // Actualizar el estado del InputSearch
        setClienteValue(cliente.id);
        setClienteDisplay(cliente.nombre + (cliente.telefono ? ` (${cliente.telefono})` : ''));

        // Crear una descripción completa del cliente para mostrar en la notificación
        const descripcionCliente = [
            cliente.nombre,
            cliente.nit ? `NIT/CI: ${cliente.nit}` : '',
            cliente.telefono ? `Tel: ${cliente.telefono}` : '',
            cliente.email ? `Email: ${cliente.email}` : '',
        ]
            .filter(Boolean)
            .join(' • ');

        // Mostrar notificación detallada del cliente creado y seleccionado
        try {
            NotificationService.success(`✅ Cliente creado y seleccionado: ${descripcionCliente}`);
        } catch (error) {
            console.error('Error en NotificationService:', error);
            // Fallback: mostrar mensaje básico
        }

        // Limpiar la query de búsqueda ya que ahora tenemos el cliente seleccionado
        setClienteSearchQuery('');
        irABuscadorProductos(300);
    };

    // Aviso: el producto tiene prestables relacionados, se puede registrar el préstamo al guardar la venta
    const avisarPrestablesProducto = (producto: Producto) => {
        const prestablesDelProducto: Array<{ nombre: string; tipo?: string }> = (producto as any).prestables ?? [];
        if (prestablesDelProducto.length === 0) return;
        const lista = prestablesDelProducto
            .map((p) => (p.tipo ? `${p.nombre} (${p.tipo === 'CANASTILLA' ? 'canastilla' : 'embase'})` : p.nombre))
            .join(', ');
        NotificationService.info(`📦 ${producto.nombre} usa prestables: ${lista}. Al guardar la venta podrás registrar el préstamo.`);
    };

    const addProductToDetail = (producto: Producto) => {
        // Verificar si el producto ya está en los detalles
        const existingDetail = detallesWithProducts.find((d) => d.producto_id === producto.id);

        if (existingDetail) {
            // ✅ NUEVO: En lugar de rechazar, incrementar la cantidad
            const updatedDetalles = detallesWithProducts.map((d) => {
                if (d.producto_id === producto.id) {
                    const newCantidad = d.cantidad + 1;
                    const newSubtotal = newCantidad * d.precio_unitario - d.descuento;
                    return {
                        ...d,
                        cantidad: newCantidad,
                        subtotal: newSubtotal,
                        // ✅ NUEVO: Preservar información de conversiones y unidad_venta_id
                        es_fraccionado: d.es_fraccionado || (producto as any).es_fraccionado || false,
                        conversiones: d.conversiones || (producto as any).conversiones || [],
                        unidad_venta_id: d.unidad_venta_id, // ✅ PRESERVADO: Mantener la unidad_venta_id actual
                    };
                }
                return d;
            });

            setDetallesWithProducts(updatedDetalles);

            // Recalcular precios según rangos con la nueva cantidad
            // ✅ COMENTADO: Deshabilitado temporalmente para evitar cambios automáticos de precio
            // ✅ NO calcular si el cliente es GENERAL (no se deben aplicar rangos)
            // ✅ NUEVO (2026-07-03): EXCLUIR productos con tipo_precio_id === null (OTROS)
            if (clienteSeleccionado?.codigo_cliente !== 'GENERAL') {
                precioRango.calcularCarritoDebounced(
                    updatedDetalles
                        .filter((d) => d.tipo_precio_id !== null) // ✅ EXCLUIR productos con OTROS
                        .map((d) => ({
                            producto_id: d.producto_id,
                            cantidad: d.cantidad,
                            tipo_precio_id: d.tipo_precio_id,
                        })),
                );
            }

            calculateTotals(updatedDetalles);
            calculatePeso(updatedDetalles);

            // Mostrar notificación de incremento
            // NotificationService.success(`✅ ${producto.nombre} - Cantidad: ${existingDetail.cantidad + 1}`);
            avisarPrestablesProducto(producto);
            return;
        }

        // ✅ NUEVO: Determinar unidad_venta_id inicial - usar primera conversión si es fraccionado
        const conversiones = (producto as any).conversiones || [];
        const esProductoFraccionado = (producto as any).es_fraccionado && conversiones.length > 0;
        const unidadVentaInicial = esProductoFraccionado ? conversiones[0].unidad_destino_id : (producto as any).unidad_medida_id;

        // ✅ MODIFICADO (2026-08-28): Seleccionar tipo de precio según cliente
        // Si cliente.codigo = GENERAL → usar LICORERIA
        // Si otro cliente → usar VENTA o lo recomendado por backend
        const isClienteGeneral = clienteSeleccionado?.codigo_cliente === 'GENERAL';
        const tipoPrecioIdRecomendado = isClienteGeneral ? tipoPrecioLicoreriId : (producto as any).tipo_precio_id_recomendado || tipoPrecioVentaId;
        const tipoPrecioNombreRecomendado = isClienteGeneral ? 'LICORERIA' : (producto as any).tipo_precio_nombre_recomendado || 'VENTA';

        // ✅ NUEVO (2026-02-17): Obtener el precio específico del tipo_precio_recomendado ANTES de usarlo
        // En lugar de usar precio_venta genérico, buscar el precio específico del tipo_precio_id
        const precioDelTipoPrecio = (producto as any).precios?.find((p: any) => p.tipo_precio_id === tipoPrecioIdRecomendado)?.precio;

        // ✅ DEBUG: Loguear los IDs de precios disponibles para verificar coincidencias
        const preciosConIds =
            (producto as any).precios?.map((p: any) => ({
                nombre: p.nombre,
                tipo_precio_id: p.tipo_precio_id,
            })) || [];
        // ✅ NUEVO (2026-02-17): Calcular precio según la unidad de venta inicial
        // Usar el precio específico del tipo_precio_recomendado, no el genérico precio_venta
        const precioBase = precioDelTipoPrecio || producto.precio_venta || 0;
        let precioUnitarioInicial = precioBase;
        if (esProductoFraccionado && conversiones.length > 0) {
            const conversion = conversiones[0];
            if (conversion.factor_conversion > 0) {
                precioUnitarioInicial = precioBase / conversion.factor_conversion;
            }
        }

        const newDetail: DetalleProducto = {
            producto_id: producto.id,
            cantidad: 1,
            precio_unitario: precioUnitarioInicial,
            descuento: 0,
            subtotal: precioUnitarioInicial,
            producto: producto,
            // ✅ NUEVO: Información de conversiones para productos fraccionados
            es_fraccionado: (producto as any).es_fraccionado || false,
            unidad_medida_id: (producto as any).unidad_medida_id,
            unidad_medida_nombre: (producto as any).unidad_medida_nombre,
            conversiones: (producto as any).conversiones || [],
            unidad_venta_id: unidadVentaInicial, // ✅ MODIFICADO: Usa primera conversión si es fraccionado
            // ✅ MODIFICADO: Usar tipo_precio_id que viene del backend
            tipo_precio_id: tipoPrecioIdRecomendado,
            tipo_precio_nombre: tipoPrecioNombreRecomendado,
            // ✅ CRÍTICO: Pasar propiedades de tipo_precio recomendado para que ProductosTable pueda usarlas en el select inicial
            tipo_precio_id_recomendado: (producto as any).tipo_precio_id_recomendado,
            tipo_precio_nombre_recomendado: (producto as any).tipo_precio_nombre_recomendado,
        };

        // ✅ MODIFICADO: Agregar el producto al INICIO de la lista, no al final
        const newDetalles = [newDetail, ...detallesWithProducts];
        setDetallesWithProducts(newDetalles);

        // ✅ NUEVO (2026-07-03): Limpiar manuallySelectedTipoPrecio del nuevo producto para que use el tipo de precio por defecto
        // Esto asegura que respete la regla: GENERAL → LICORERIA, OTRO CLIENTE → VENTA
        // ✅ REFACTORIZADO (2026-07-03): Usar producto_id en lugar de índice
        setManuallySelectedTipoPrecio((prev) => {
            const updated = { ...prev };
            delete updated[producto.id]; // Limpiar la entrada del nuevo producto por su producto_id
            return updated;
        });

        // 🔑 NUEVO: Calcular precios según rangos
        // ✅ COMENTADO: Deshabilitado temporalmente para evitar cambios automáticos de precio
        // ✅ NO calcular si el cliente es GENERAL (no se deben aplicar rangos)
        // ✅ NUEVO (2026-07-03): EXCLUIR productos con tipo_precio_id === null (OTROS/Precio Personalizado)
        if (clienteSeleccionado?.codigo_cliente !== 'GENERAL') {
            precioRango.calcularCarritoDebounced(
                newDetalles
                    .filter((d) => d.tipo_precio_id !== null) // ✅ EXCLUIR productos con OTROS
                    .map((d) => ({
                        producto_id: d.producto_id,
                        cantidad: d.cantidad,
                        tipo_precio_id: d.tipo_precio_id,
                    })),
            );
        }

        calculateTotals(newDetalles);
        calculatePeso(newDetalles);
        avisarPrestablesProducto(producto);
    };

    // ✅ NUEVO: Método para cambiar unidad y precio juntos (sin separar)
    const updateDetailUnidadConPrecio = (index: number, unidadDestinoId: number, nuevoPrecio: number) => {
        const updatedDetalles = [...detallesWithProducts];

        // Actualizar ambos campos a la vez
        updatedDetalles[index] = {
            ...updatedDetalles[index],
            unidad_venta_id: unidadDestinoId,
            precio_unitario: nuevoPrecio,
            // Recalcular subtotal con el nuevo precio
            subtotal: updatedDetalles[index].cantidad * nuevoPrecio - (updatedDetalles[index].descuento || 0),
        };

        setDetallesWithProducts(updatedDetalles);
        calculateTotals(updatedDetalles);
        calculatePeso(updatedDetalles);
    };

    // ✅ CRÍTICO (2026-07-03): Función para actualizar múltiples campos de un detalle de una sola vez
    // Esto evita el problema de "stale closure" donde cada updateDetail usa estado anterior
    const updateDetailMultiple = (index: number, updates: Record<string, number | string | null>) => {
        const updatedDetalles = [...detallesWithProducts];

        // Aplicar todos los cambios al detalle
        const detalleActualizado = { ...updatedDetalles[index] } as any;
        Object.entries(updates).forEach(([field, value]) => {
            // tipo_precio_nombre es texto: parseFloat lo convertiría en 0
            detalleActualizado[field] = typeof value === 'string' && field !== 'tipo_precio_nombre' ? parseFloat(value) || 0 : value;
        });
        updatedDetalles[index] = detalleActualizado;

        // Recalcular subtotal si fue necesario
        if (updates.cantidad !== undefined || updates.precio_unitario !== undefined || updates.descuento !== undefined) {
            const cantidad =
                updates.cantidad !== undefined
                    ? typeof updates.cantidad === 'string'
                        ? parseFloat(updates.cantidad)
                        : updates.cantidad
                    : updatedDetalles[index].cantidad;
            const precio =
                updates.precio_unitario !== undefined
                    ? typeof updates.precio_unitario === 'string'
                        ? parseFloat(updates.precio_unitario)
                        : updates.precio_unitario
                    : updatedDetalles[index].precio_unitario;
            const descuento =
                updates.descuento !== undefined
                    ? typeof updates.descuento === 'string'
                        ? parseFloat(updates.descuento)
                        : updates.descuento
                    : updatedDetalles[index].descuento;

            updatedDetalles[index].subtotal = Number(cantidad) * Number(precio) - Number(descuento);
        }

        /* console.log(`💰 [updateDetailMultiple] Actualizando detalle #${index} con:`, {
            updates,
            resultado: {
                precio_unitario: updatedDetalles[index].precio_unitario,
                tipo_precio_id: updatedDetalles[index].tipo_precio_id,
                tipo_precio_nombre: updatedDetalles[index].tipo_precio_nombre
            }
        }); */

        setDetallesWithProducts(updatedDetalles);
        calculateTotals(updatedDetalles);
        calculatePeso(updatedDetalles);
    };

    // Al elegir otro cliente, tipo y precio cambian juntos. No se tocan las filas elegidas a mano ni "OTROS".
    // Solo al elegirlo el usuario: al cargar una venta o un borrador los precios no deben cambiar.
    const aplicarTipoPrecioDeCliente = (cliente: Cliente) => {
        // Por ID: la opción del buscador de clientes no trae codigo_cliente
        const esGeneral =
            cliente.codigo_cliente === 'GENERAL' ||
            (cliente_general != null && Number((cliente as any).value ?? cliente.id) === Number(cliente_general.id));
        const tipoPrecioId = esGeneral ? tipoPrecioLicoreriId : tipoPrecioVentaId;
        if (!tipoPrecioId || detallesWithProducts.length === 0) return;

        const actualizados = detallesWithProducts.map((item) => {
            // Un fraccionado tiene el precio por su unidad de venta: no corresponde el precio base del tipo
            const esFraccionadoConUnidad = (item as any).es_fraccionado && item.unidad_venta_id;
            if (item.tipo_precio_id === null || manuallySelectedTipoPrecio[item.producto_id as number] || esFraccionadoConUnidad) return item;

            const precio = (item.producto as any)?.precios?.find((p: any) => String(p.tipo_precio_id) === String(tipoPrecioId));
            if (!precio) return item;

            const precioUnitario = Number(precio.precio) || 0;
            return {
                ...item,
                tipo_precio_id: tipoPrecioId,
                tipo_precio_nombre: precio.nombre,
                precio_unitario: precioUnitario,
                subtotal: Number(item.cantidad) * precioUnitario - Number(item.descuento || 0),
            };
        });

        setDetallesWithProducts(actualizados);
        calculateTotals(actualizados);
        calculatePeso(actualizados);

        // Los rangos calculados con el cliente anterior revertirían estos precios
        if (esGeneral) {
            precioRango.reset();
        } else {
            precioRango.calcularCarritoDebounced(
                actualizados
                    .filter((d) => d.tipo_precio_id !== null)
                    .map((d) => ({ producto_id: d.producto_id, cantidad: d.cantidad, tipo_precio_id: d.tipo_precio_id })),
            );
        }
    };

    const updateDetail = (index: number, field: keyof DetalleVentaFormData, value: number | string) => {
        const updatedDetalles = [...detallesWithProducts];
        // tipo_precio_nombre es texto: parseFloat lo convertiría en 0
        const numericValue = typeof value === 'string' && field !== 'tipo_precio_nombre' ? parseFloat(value) || 0 : value;
        updatedDetalles[index] = { ...updatedDetalles[index], [field]: numericValue };

        // Recalcular subtotal del detalle
        if (field === 'cantidad' || field === 'precio_unitario' || field === 'descuento') {
            const cantidad = field === 'cantidad' ? numericValue : updatedDetalles[index].cantidad;
            const precio = field === 'precio_unitario' ? numericValue : updatedDetalles[index].precio_unitario;
            const descuento = field === 'descuento' ? numericValue : updatedDetalles[index].descuento;

            updatedDetalles[index].subtotal = Number(cantidad) * Number(precio) - Number(descuento);
        }

        setDetallesWithProducts(updatedDetalles);

        // ✅ MODIFICADO: Si cambió la cantidad O unidad de venta, recalcular precios por rango
        // PERO: No recalcular si cambió precio_unitario (es cambio manual del usuario)
        // y tampoco si cambió unidad_venta_id (el usuario está seleccionando otra unidad)
        const esProductoFraccionado = (updatedDetalles[index] as any).es_fraccionado;
        const esUnidadOPrecioFraccionado = esProductoFraccionado && (field === 'unidad_venta_id' || field === 'precio_unitario');

        if (field === 'cantidad' && !esUnidadOPrecioFraccionado) {
            console.log(`📊 [updateDetail] Recalculando rango para cantidad de producto ${updatedDetalles[index].producto_id}`);
            // ✅ COMENTADO: Deshabilitado temporalmente para evitar cambios automáticos de precio
            // ✅ NO calcular si el cliente es GENERAL (no se deben aplicar rangos)
            // ✅ NUEVO (2026-07-03): EXCLUIR productos con tipo_precio_id === null (OTROS)
            if (clienteSeleccionado?.codigo_cliente !== 'GENERAL') {
                precioRango.calcularCarritoDebounced(
                    updatedDetalles
                        .filter((d) => d.tipo_precio_id !== null) // ✅ EXCLUIR productos con OTROS
                        .map((d) => ({
                            producto_id: d.producto_id,
                            cantidad: d.cantidad,
                            tipo_precio_id: d.tipo_precio_id,
                        })),
                );
            }
        }

        calculateTotals(updatedDetalles);
        calculatePeso(updatedDetalles);
    };

    const removeDetail = (index: number) => {
        const updatedDetalles = detallesWithProducts.filter((_, i) => i !== index);
        setDetallesWithProducts(updatedDetalles);

        // ✅ NUEVO: Limpiar el estado de selección manual para el índice removido
        setManuallySelectedTipoPrecio((prev) => {
            const updated = { ...prev };
            delete updated[detallesWithProducts[index].producto_id as number];
            return updated;
        });

        // 🔑 NUEVO: Recalcular rangos cuando se elimina un producto
        // ✅ COMENTADO: Deshabilitado temporalmente para evitar cambios automáticos de precio
        // ✅ NO calcular si el cliente es GENERAL (no se deben aplicar rangos)
        // ✅ NUEVO (2026-07-03): EXCLUIR productos con tipo_precio_id === null (OTROS)
        if (updatedDetalles.length > 0 && clienteSeleccionado?.codigo_cliente !== 'GENERAL') {
            precioRango.calcularCarritoDebounced(
                updatedDetalles
                    .filter((d) => d.tipo_precio_id !== null) // ✅ EXCLUIR productos con OTROS
                    .map((d) => ({
                        producto_id: d.producto_id,
                        cantidad: d.cantidad,
                        tipo_precio_id: d.tipo_precio_id,
                    })),
            );
        }

        calculateTotals(updatedDetalles);
        calculatePeso(updatedDetalles);
    };

    // ✅ MEMOIZADO: Callbacks para ProductosTable (evitar re-renders infinitos)
    // ✅ REFACTORIZADO (2026-07-03): Recibir producto_id en lugar de index
    const handleManualTipoPrecioChange = useCallback((productoId: number) => {
        setManuallySelectedTipoPrecio((prev) => ({
            ...prev,
            [productoId]: true,
        }));
    }, []);

    const handleComboItemsChange = useCallback((detailIndex: number, items: any[]) => {
        setComboItemsMap((prev) => ({
            ...prev,
            [detailIndex]: items,
        }));
        console.log(`🔄 [create.tsx] Items del combo actualizado (índice ${detailIndex}):`, items);
    }, []);

    const handleDetallesActualizados = useCallback((nuevosDetalles: DetalleProducto[]) => {
        console.log('🔄 [create.tsx] ProductosTable notificó cambios en detalles por rangos');
        setDetallesWithProducts(nuevosDetalles);
        calculateTotals(nuevosDetalles);
        calculatePeso(nuevosDetalles);
    }, []);

    const calculateTotals = (detalles: DetalleProducto[]) => {
        // ✅ SIMPLIFICADO: Usar directamente el subtotal ya calculado en cada detalle
        let subtotal = 0;

        detalles.forEach((detalle) => {
            subtotal += detalle.subtotal || 0;
        });

        const descuentoGeneral = data.descuento || 0;
        // Por ahora no se suma impuesto al total
        const total = subtotal - descuentoGeneral;

        setData((prev) => ({
            ...prev,
            subtotal: subtotal,
            total: total,
        }));
    };

    /**
     * ✅ NUEVO: Calcular peso total de la venta
     * Fórmula: pesoTotal = Σ(cantidad × peso_producto)
     * Mismo patrón que calculateTotals()
     */
    const calculatePeso = (detalles: DetalleProducto[]) => {
        let pesoTotal = 0;

        // 🔑 Iterar cada detalle y sumar: cantidad * peso_producto
        detalles.forEach((detalle) => {
            const peso = detalle.producto?.peso || 0; // Peso del producto en kg
            const cantidad = detalle.cantidad || 0; // Cantidad vendida

            // Sumar: cantidad × peso
            pesoTotal += Number(cantidad) * Number(peso);
        });

        setData((prev) => ({
            ...prev,
            peso_total_estimado: pesoTotal,
        }));
    };

    // ✅ NUEVO: Función para limpiar manualmente el borrador de localStorage
    // Limpiar borrador: pide confirmación con el diálogo de la app (sin alert) y recarga el formulario desde cero
    // Cancelar = descartar la venta en curso: se borra el borrador y se vuelve a la lista
    const cancelarVenta = async () => {
        const hayDatos = detallesWithProducts.length > 0 || Number(data.descuento) > 0 || Number(montoEfectivo) > 0 || Number(montoTransferencia) > 0;
        if (hayDatos) {
            const confirmado = await NotificationService.confirm(
                isEditing ? '¿Salir sin guardar los cambios?' : '¿Descartar esta venta? Se borrarán los productos cargados.',
                { confirmText: isEditing ? 'Salir' : 'Descartar', cancelText: 'Seguir editando' },
            );
            if (!confirmado) return;
        }
        if (!isEditing && !isDuplicando) {
            // Evitar que el autoguardado pendiente vuelva a escribir el borrador
            if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
            localStorage.removeItem('venta-create-draft');
        }
        router.visit('/ventas');
    };

    // ✅ NUEVO (2026-05-08): Verificar si es farmacia y todos los productos permiten venta sin stock
    const puedeVenderSinStock = (): boolean => {
        if (!es_farmacia) return false;

        // Si es farmacia, verificar que TODOS los productos permitan venta sin stock
        return detallesWithProducts.every((detalle) => (detalle.producto as any)?.permite_venta_sin_stock === true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // ✅ NUEVO: Permitir stock insuficiente para créditos O farmacias con productos sin stock
        const tipoPagoSeleccionado = tipos_pago?.find((t: any) => t.id === data.tipo_pago_id);
        const isCreditoPayment = tipoPagoSeleccionado?.codigo === 'CREDITO';
        const permiteSinStockFarmacia = puedeVenderSinStock(); // ✅ NUEVO (2026-05-08)

        // Validar stock antes de continuar (SOLO si NO es crédito Y NO es farmacia con productos sin stock)
        if (!stockValido && !isCreditoPayment && !permiteSinStockFarmacia) {
            NotificationService.error('No se puede proceder con la venta debido a stock insuficiente');
            return;
        }

        // Validar usando el servicio
        const dataToValidate = {
            ...data,
            detalles: detallesWithProducts.map((d) => ({
                id: d.id,
                producto_id: d.producto_id,
                cantidad: d.cantidad,
                precio_unitario: d.precio_unitario,
                descuento: d.descuento,
                subtotal: d.subtotal,
            })),
        };
        const validationErrors = await ventasService.validateData(dataToValidate);
        if (validationErrors.length > 0) {
            validationErrors.forEach((error) => NotificationService.error(error));
            return;
        }

        // Mostrar modal de vista previa
        setShowPreviewModal(true);
    };

    const handleConfirmSubmit = async () => {
        // ✅ NUEVO: Prevenir múltiples clicks estableciendo loading state
        setIsSubmitting(true);
        setShowPreviewModal(false);

        // ✅ NUEVO: Verificar si el tipo de pago seleccionado es CREDITO y ajustar política de pago
        const tipoPagoSeleccionado = tipos_pago?.find((t: any) => t.id === data.tipo_pago_id);
        // ✅ FIX (2026-11-06): Nunca enviar CREDITO si el tipo de pago no es crédito
        const politicaPagoFinal =
            tipoPagoSeleccionado?.codigo === 'CREDITO'
                ? 'CREDITO'
                : data.politica_pago && data.politica_pago !== 'CREDITO'
                  ? data.politica_pago
                  : data.requiere_envio
                    ? 'CONTRA_ENTREGA'
                    : 'ANTICIPADO_100';

        console.log(`🔍 handleConfirmSubmit - Verificación de tipo de pago:`, {
            tipo_pago_id: data.tipo_pago_id,
            tipoPagoSeleccionado: tipoPagoSeleccionado?.nombre,
            codigoTipoPago: tipoPagoSeleccionado?.codigo,
            politicaPagoOriginal: data.politica_pago,
            politicaPagoFinal,
        });

        const submitData = {
            ...data,
            // ✅ IMPORTANTE: Asegurar que estos campos se envíen explícitamente
            requiere_envio: data.requiere_envio ?? false,
            direccion_cliente_id: data.requiere_envio ? (data.direccion_cliente_id ?? null) : null,
            fecha_entrega_comprometida: (data.requiere_envio && data.fecha_entrega_comprometida) || null,
            tipo_pago_id: data.tipo_pago_id ?? 1, // ✅ NUEVO: Tipo de pago seleccionado
            politica_pago: politicaPagoFinal, // ✅ MODIFICADO: Usar politica_pago calculada
            estado_pago: data.estado_pago ?? 'PAGADO',
            preventista_id: data.preventista_id ?? null, // ✅ ASEGURAR: Null si no está seleccionado
            detalles: detallesWithProducts.map((d, detailIndex) => {
                // ✅ MODIFICADO: Usar siempre d.precio_unitario (ya contiene valor editado manualmente o del tipo de precio)
                // NO usar precioRango para no sobrescribir ediciones manuales
                const precioFinal = d.precio_unitario;
                const subtotalFinal = Number(d.cantidad) * Number(precioFinal) - Number(d.descuento);

                const detalle: any = {
                    id: d.id,
                    producto_id: d.producto_id,
                    cantidad: d.cantidad,
                    precio_unitario: precioFinal,
                    descuento: d.descuento,
                    subtotal: subtotalFinal,
                    // ✅ NUEVO: Enviar información de fraccionado para que backend calcule correctamente
                    es_fraccionado: d.es_fraccionado || false,
                    unidad_venta_id: d.unidad_venta_id || undefined,
                    // ✅ NUEVO: Enviar tipo de precio seleccionado para guardar en BD
                    tipo_precio_id: d.tipo_precio_id || undefined,
                    tipo_precio_nombre: d.tipo_precio_nombre || undefined,
                };

                // ✅ NUEVO: Si es combo, agregar items seleccionados
                if ((d.producto as any)?.es_combo) {
                    const comboItems = comboItemsMap[detailIndex] || (d.producto as any).combo_items || [];
                    // ✅ IMPORTANTE: Incluir cantidad de cada item para que aparezca en impresión
                    detalle.combo_items_seleccionados = comboItems.map((item: any) => ({
                        combo_item_id: item.id,
                        producto_id: item.producto_id,
                        cantidad: item.cantidad || 0, // ✅ NUEVO: Incluir cantidad del item
                        precio_unitario: item.precio_unitario || item.producto?.precio_venta || 0, // ✅ NUEVO (2026-06-02): Precio del componente
                        incluido: item.incluido !== false, // true si está incluido, false si está excluido
                    }));

                    console.log(`📦 [handleConfirmSubmit] Combo ${d.producto?.nombre}:`, {
                        producto_id: d.producto_id,
                        cantidad_combo: d.cantidad,
                        total_items: comboItems.length,
                        items_incluidos: comboItems.filter((i: any) => i.incluido !== false).length,
                        items_almacenados: comboItems.map((i: any) => ({
                            id: i.id,
                            producto_id: i.producto_id,
                            cantidad: i.cantidad,
                            incluido: i.incluido,
                        })),
                        detalles_enviados: detalle.combo_items_seleccionados,
                    });
                }

                return detalle;
            }),
        };

        // Pagos desglosados: efectivo (id 1) y transferencia/QR (id 2). A crédito no se cobra ahora.
        const pagosAEnviar: { tipo_pago_id: number; monto: number }[] = [];
        if (tipoPagoSeleccionado?.codigo !== 'CREDITO') {
            const efectivo = Number(montoEfectivo) || 0;
            const transferencia = Number(montoTransferencia) || 0;
            if (efectivo > 0) pagosAEnviar.push({ tipo_pago_id: 1, monto: efectivo });
            if (transferencia > 0) pagosAEnviar.push({ tipo_pago_id: 2, monto: transferencia });
        }

        if (pagosAEnviar.length > 0) {
            (submitData as any).pagos = pagosAEnviar;
        }

        try {
            const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
            const method = isEditing && venta ? 'PUT' : 'POST';
            const url = isEditing && venta ? `/ventas/${venta.id}` : '/ventas';

            console.log('🚚 [VentaForm] Estado final antes de enviar:', {
                requiere_envio: submitData.requiere_envio,
                direccion_cliente_id: submitData.direccion_cliente_id,
                cliente_id: submitData.cliente_id,
                entrega_id: submitData.entrega_id,
                politica_pago: submitData.politica_pago,
            });

            // ✅ NUEVO: Log detallado de lo que se envía al backend
            const requestBody = JSON.stringify(submitData);
            console.group(`📤 PETICIÓN AL BACKEND - ${method} ${url}`);
            console.log('Datos enviados (objeto):', submitData);
            console.log(
                'Detalles:',
                submitData.detalles.map((d, i) => ({
                    index: i,
                    producto_id: d.producto_id,
                    cantidad: d.cantidad,
                    precio_unitario: d.precio_unitario,
                    descuento: d.descuento,
                    subtotal: d.subtotal,
                    es_fraccionado: d.es_fraccionado,
                    unidad_venta_id: d.unidad_venta_id,
                })),
            );
            console.log('Totales:', {
                subtotal: submitData.subtotal,
                descuento: submitData.descuento,
                impuesto: submitData.impuesto,
                total: submitData.total,
            });
            console.log('JSON a enviar:', requestBody);
            console.groupEnd();

            const response = await fetch(url, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken || '',
                    'X-Requested-With': 'XMLHttpRequest',
                    Accept: 'application/json',
                },
                body: requestBody,
            });

            const result = await response.json();

            // ✅ NUEVO: Log de la respuesta del backend
            console.group(`📥 RESPUESTA DEL BACKEND - Status: ${response.status}`);
            console.log('Respuesta completa:', result);
            console.groupEnd();

            if (result.success && result.data?.id) {
                // ✅ ÉXITO: Mostrar notificación, limpiar formulario y mostrar modal de salida
                const ventaId = result.data.id;
                const mensaje = isEditing ? 'Venta actualizada exitosamente' : 'Venta creada exitosamente';

                console.group(`✅ VENTA CREADA EXITOSAMENTE`);
                console.log('ID:', result.data.id);
                console.log('Número:', result.data.numero);
                console.log('Total:', result.data.total);
                console.log('Datos completos:', result.data);
                console.groupEnd();

                NotificationService.success(mensaje);

                // ✅ NUEVO: Limpiar localStorage después de envío exitoso
                localStorage.removeItem('venta-create-draft');
                console.log('✅ Borrador de venta eliminado del localStorage');

                // ✅ Limpiar todo el formulario y estados
                reset(); // Limpiar datos del formulario
                setDetallesWithProducts([]); // Limpiar detalles de productos
                setClienteSeleccionado(null); // Limpiar cliente seleccionado
                setClienteValue(null); // Limpiar valor del cliente
                setClienteDisplay(''); // Limpiar display del cliente
                precioRango.reset(); // Limpiar estado del carrito de precios
                setMontoEfectivo(''); // Limpiar monto efectivo
                setMontoTransferencia(''); // Limpiar monto transferencia
                setPagos([]);

                // ✅ NUEVO: Guardar datos de la venta y mostrar modal de selección de salida
                setVentaCreada({
                    id: ventaId,
                    numero: result.data.numero,
                    fecha: result.data.fecha,
                });

                // ✅ NUEVO (2026-07-16): Detectar si hay prestables y abrir pantalla de préstamo
                (async () => {
                    try {
                        // Obtener detalles completos de la venta (incluyendo prestables)
                        const ventaCompleta = await fetch(`/api/ventas/${ventaId}`, {
                            headers: {
                                'Content-Type': 'application/json',
                                Accept: 'application/json',
                            },
                        }).then((res) => res.json());

                        if (ventaCompleta.success && ventaCompleta.data?.detalles) {
                            // Verificar si hay productos con prestables
                            if (tieneProductosPrestables(ventaCompleta.data.detalles)) {
                                console.log('✅ Detectados productos con prestables, abriendo pantalla de préstamo...');

                                // Calcular prestables para la venta
                                const prestables = calcularPrestamesParaVenta(ventaCompleta.data.detalles);

                                // Obtener código del cliente para determinar tipo de préstamo
                                const clienteCodigo = ventaCompleta.data.cliente?.codigo;

                                // ✅ DEBUG: Mostrar información del cliente
                                console.group('%c👥 CLIENTE INFORMACIÓN', 'color: #9c27b0; font-weight: bold; font-size: 12px');
                                console.log('ID:', ventaCompleta.data.cliente_id);
                                console.log('Nombre:', ventaCompleta.data.cliente?.nombre);
                                console.log('Código:', clienteCodigo);
                                console.log('Es EVENTO:', clienteCodigo === 'EVENTO');
                                console.groupEnd();

                                // Abrir pantalla de préstamo en nueva ventana
                                abrirPantallaPrestamoEnNuevaVentana(
                                    ventaCompleta.data.cliente_id,
                                    clienteCodigo,
                                    ventaId,
                                    prestables,
                                    ventaCompleta.data.direccion_cliente_id,
                                );
                            }
                        }
                    } catch (error) {
                        console.error('⚠️ Error al detectar prestables:', error);
                        // No fallar el flujo si hay error al obtener detalles de prestables
                    }
                })();

                setShowOutputModal(true);
            } else {
                // ❌ ERROR: Mostrar mensaje y mantener formulario
                const errorMessage = result.message || 'Error al procesar la venta';

                // ✅ NUEVO: Log detallado del error del backend
                console.group(`❌ ERROR AL CREAR VENTA`);
                console.log('Status HTTP:', response.status, response.statusText);
                console.log('Mensaje:', result.message);
                console.log('Errores detallados:');
                if (result.errors) {
                    Object.entries(result.errors).forEach(([campo, mensajes]) => {
                        console.log(`  ${campo}:`, mensajes);
                    });
                }

                // ✅ NUEVO: Mostrar información de debug si está disponible
                if (result.debug) {
                    console.group('🔍 INFORMACIÓN DE DEBUG DEL BACKEND');
                    console.log('Detalles enviados:', result.debug.detalles_enviados);
                    console.log('Subtotal enviado:', result.debug.subtotal_enviado);
                    console.log('Total enviado:', result.debug.total_enviado);
                    console.groupEnd();
                }

                console.log('Respuesta completa:', result);
                console.groupEnd();

                // ✅ MEJORADO: Extraer mensajes específicos de los errores y mostrar en toast
                if (result.errors && Object.keys(result.errors).length > 0) {
                    // Si hay errores específicos por campo, mostrar el primero de cada campo
                    let primemerError = null;
                    Object.entries(result.errors).forEach(([campo, mensajes]: [string, any]) => {
                        if (Array.isArray(mensajes) && mensajes.length > 0) {
                            const mensaje = mensajes[0]; // Tomar el primer mensaje del campo
                            if (!primemerError) {
                                primemerError = mensaje;
                            }
                            // Log cada error
                            console.log(`❌ ${campo}:`, mensaje);
                        }
                    });

                    // Mostrar el primer error específico en el toast
                    if (primemerError) {
                        NotificationService.error(primemerError);
                    } else {
                        NotificationService.error(errorMessage);
                    }
                } else {
                    NotificationService.error(errorMessage);
                }
            }
        } catch (error) {
            console.error('❌ Error en la petición:', {
                error: error,
                mensaje: error instanceof Error ? error.message : 'Error desconocido',
                stack: error instanceof Error ? error.stack : undefined,
            });
            NotificationService.error('Error al procesar la venta. Intente nuevamente.');
        } finally {
            // ✅ NUEVO: Permitir volver a hacer click después de completar la petición
            setIsSubmitting(false);
        }
    };

    // ✅ MODIFICADO: Obtener entidades relacionadas - usar clienteSeleccionado si está cargado
    const selectedCliente = clienteSeleccionado || clientesSeguro.find((c) => c.id === data.cliente_id);
    const selectedClienteForModal = selectedCliente
        ? {
              id: selectedCliente.id,
              // Las opciones de búsqueda traen `label` (no `nombre`)
              nombre: selectedCliente.nombre || (selectedCliente as any).label || clienteRaw?.label || clienteDisplay || '-',
              nit: selectedCliente.nit || undefined,
              telefono: selectedCliente.telefono || undefined,
              email: selectedCliente.email || undefined,
              direccion: selectedCliente.direccion || undefined,
          }
        : data.cliente_id
          ? {
                // Respaldo: si el cliente no está cargado completo, usar el nombre mostrado en la búsqueda
                id: data.cliente_id,
                nombre: clienteRaw?.label || clienteDisplay || '-',
            }
          : undefined;
    const selectedMoneda = monedasSeguro.find((m) => m.id === data.moneda_id);
    const selectedEstado = estadosSeguro.find((e) => e.id === data.estado_documento_id);

    // ── Helpers de presentación ─────────────────────────────
    const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
    const LABEL = 'mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300';
    const CARD = 'rounded-xl border border-t-2 border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
    const CARD_HEAD = 'flex items-center gap-2.5 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800';
    // Acento por sección: borde superior + ícono (mismo lenguaje que préstamos/cajas)
    const TONO = {
        blue: { borde: 'border-t-blue-500 dark:border-t-blue-500', icono: 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400' },
        violet: { borde: 'border-t-violet-500 dark:border-t-violet-500', icono: 'bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400' },
        indigo: { borde: 'border-t-indigo-500 dark:border-t-indigo-500', icono: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400' },
        emerald: { borde: 'border-t-emerald-500 dark:border-t-emerald-500', icono: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400' },
    } as const;
    const tituloSeccion = (Icono: typeof User, titulo: string, tono: keyof typeof TONO) => (
        <>
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${TONO[tono].icono}`}>
                <Icono className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{titulo}</h2>
        </>
    );
    const INPUT_NUM =
        'h-9 w-full [appearance:textfield] rounded-md border border-slate-200 bg-white px-2.5 text-right text-sm text-slate-900 tabular-nums outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/20 [&::-webkit-inner-spin-button]:[appearance:none] [&::-webkit-outer-spin-button]:[appearance:none]';
    // Entrada compacta para la barra inferior (descuento / montos)
    const INPUT_BARRA = INPUT_NUM.replace('h-9 w-full', 'h-8 w-28');
    const BTN =
        'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
    const fmt = (v: number) => formatCurrencyMinimalDecimals(Number(v || 0));

    const tipoPagoSeleccionado = tipos_pago?.find((t: TipoPago) => t.id === data.tipo_pago_id);
    const isCreditoPayment = tipoPagoSeleccionado?.codigo === 'CREDITO';
    const stockBloquea = !stockValido && !isCreditoPayment;
    const buttonDisabled = isSubmitting || detallesWithProducts.length === 0 || stockBloquea;
    const montoPagadoTotal = isCreditoPayment ? 0 : Number(montoEfectivo || 0) + Number(montoTransferencia || 0);
    const cambio = montoPagadoTotal - Number(data.total || 0);
    const faltante = !data.cliente_id
        ? 'Selecciona un cliente'
        : detallesWithProducts.length === 0
          ? 'Agrega al menos un producto'
          : stockBloquea
            ? 'Hay productos sin stock suficiente'
            : null;
    const tituloPagina = isEditing ? 'Editar venta' : 'Nueva venta';

    // Atajos: F2 productos, F4 cliente, F8 tipo de pago, F9 efectivo, Ctrl+Enter guardar
    const formRef = useRef<HTMLFormElement>(null);
    useAtajosDocumento({
        campoPersona: 'cliente_search',
        campoPago: 'tipo_pago_id',
        campoCobro: 'monto_efectivo',
        onSinCobro: () => {
            if (detallesWithProducts.length === 0) NotificationService.info('Agrega un producto para poder cobrar');
            else if (isCreditoPayment) NotificationService.info('La venta es a crédito: no se cobra ahora');
        },
        enfocarAlAbrir: !isEditing && !isDuplicando,
        onGuardar: () => {
            if (isSubmitting || !formRef.current) return;
            if (faltante) {
                NotificationService.error(faltante);
                return;
            }
            formRef.current.requestSubmit();
        },
    });

    // Mostrar aviso si no hay caja abierta
    if (!cargandoCaja && !cajaInfo?.tiene_caja_abierta) {
        return (
            <AppLayout
                breadcrumbs={[
                    { title: 'Ventas', href: '/ventas' },
                    { title: 'Nueva venta', href: '#' },
                ]}
            >
                <Head title="Nueva venta" />
                <div className="flex min-h-[60vh] items-center justify-center p-6">
                    <div className={`${CARD} border-t-rose-500 dark:border-t-rose-500 w-full max-w-md p-6 text-center`}>
                        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-rose-50 dark:bg-rose-950/40">
                            <Wallet className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                        </div>
                        <h1 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">La caja está cerrada</h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            Para registrar una venta necesitas una caja abierta. Ábrela desde el módulo de Cajas y vuelve aquí.
                        </p>
                        <div className="mt-5 flex justify-center gap-2">
                            <Link href="/ventas" className={BTN}>
                                Volver a ventas
                            </Link>
                            <Link
                                href="/cajas"
                                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-xs font-medium text-white transition hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400"
                            >
                                <Wallet className="h-3.5 w-3.5" /> Ir a Cajas
                            </Link>
                        </div>
                    </div>
                </div>
            </AppLayout>
        );
    }

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Ventas', href: '/ventas' },
                { title: tituloPagina, href: '#' },
            ]}
        >
            <Head title={tituloPagina} />

            <form ref={formRef} onSubmit={handleSubmit} onKeyDown={evitarEnvioConEnter} className="flex min-h-full flex-col gap-4 p-4 md:p-6">
                {/* Campos ocultos: se completan automáticamente */}
                <input type="hidden" value={data.numero} onChange={(e) => setData('numero', e.target.value)} />
                <input type="hidden" value={data.moneda_id} onChange={(e) => setData('moneda_id', Number(e.target.value))} />

                {shouldShowBanner && <AlertSinCaja onAbrir={() => router.visit('/cajas')} onVerCajas={() => router.visit('/cajas')} />}

                {/* Cliente y pago */}
                <section className={`${CARD} ${TONO.blue.borde} relative z-20`}>
                    <div className="grid grid-cols-1 items-center gap-4 p-4 md:grid-cols-12">
                        <div className="md:col-span-6">
                            <InputSearch
                                id="cliente_search"
                                label="Cliente"
                                value={clienteValue}
                                displayValue={clienteDisplay}
                                onSearch={searchClientes}
                                onChange={(value, option) => {
                                    setData('cliente_id', value || 0);
                                    setClienteValue(value);
                                    if (option) {
                                        setClienteDisplay(option.label);
                                        // Guardar datos completos del cliente incluyendo direcciones
                                        setClienteRaw(option as any);
                                        // Actualizar clienteSeleccionado para que se use en isClienteGeneral
                                        setClienteSeleccionado(option as Cliente);
                                        aplicarTipoPrecioDeCliente(option as Cliente);
                                    } else {
                                        setClienteDisplay('');
                                        setClienteRaw(null);
                                        setClienteSeleccionado(null);
                                        if (!value) {
                                            clienteBorradoRef.current = true;
                                            if (data.cliente_id) clienteLimpiadoManualRef.current = true;
                                        }
                                    }
                                }}
                                placeholder="Buscar cliente por nombre, NIT/CI o teléfono..."
                                emptyText="No se encontraron clientes"
                                error={errors.cliente_id}
                                required={true}
                                allowScanner={false}
                                showCreateButton={true}
                                onCreateClick={handleCreateCliente}
                                createButtonText="Crear Cliente"
                                showCreateIconButton={true}
                                createIconButtonTitle="Crear nuevo cliente"
                                compact={true}
                                openOnFocus={true}
                                atajo="F4"
                                onConfirmar={irABuscadorProductos}
                                className="w-full"
                            />
                        </div>

                        <div className="md:col-span-3">
                            <SearchSelect
                                id="tipo_pago_id"
                                atajo="F8"
                                label="Tipo de pago"
                                placeholder="Seleccionar tipo de pago"
                                value={data.tipo_pago_id || ''}
                                options={tiposPagoOptions}
                                onChange={(value) => setData('tipo_pago_id', value ? Number(value) : 0)}
                                required
                                error={errors.tipo_pago_id}
                                searchPlaceholder="Buscar tipo de pago..."
                                emptyText="No se encontraron tipos de pago"
                            />
                        </div>

                        {logistica_envios && (
                            <div className="md:col-span-3">
                                <div className="flex h-10 items-center gap-0.5 rounded-md bg-slate-100 p-0.5 dark:bg-slate-950" role="radiogroup" aria-label="Tipo de entrega">
                                    {[
                                        { valor: false, etiqueta: 'Retiro en local', Icono: Store },
                                        { valor: true, etiqueta: 'Envío', Icono: Truck },
                                    ].map(({ valor, etiqueta, Icono }) => {
                                        const activo = Boolean(data.requiere_envio) === valor;
                                        return (
                                            <button
                                                key={etiqueta}
                                                type="button"
                                                role="radio"
                                                aria-checked={activo}
                                                onClick={() => {
                                                    setData('requiere_envio', valor);
                                                    if (!valor) setData('direccion_cliente_id', null);
                                                }}
                                                className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded text-xs font-medium transition ${
                                                    activo
                                                        ? 'bg-white text-blue-700 shadow-sm ring-1 ring-blue-200 dark:bg-slate-800 dark:text-blue-300 dark:ring-blue-900'
                                                        : 'text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300'
                                                }`}
                                            >
                                                <Icono className="h-3.5 w-3.5" />
                                                {etiqueta}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </section>

                {/* Entrega */}
                {logistica_envios && data.requiere_envio && (
                    <section className={`${CARD} ${TONO.violet.borde} relative z-10`}>
                        <div className={CARD_HEAD}>{tituloSeccion(Truck, 'Entrega', 'violet')}</div>
                        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 lg:grid-cols-4">
                            <div>
                                <label className={LABEL} htmlFor="fecha_entrega_comprometida">
                                    Fecha de entrega <span className="font-normal text-slate-400">(opcional)</span>
                                </label>
                                <input
                                    id="fecha_entrega_comprometida"
                                    type="date"
                                    value={data.fecha_entrega_comprometida}
                                    onChange={(e) => setData('fecha_entrega_comprometida', e.target.value)}
                                    className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400"
                                />
                                <AvisoDiaBloqueado
                                    fecha={data.fecha_entrega_comprometida}
                                    onCambiar={(fecha) => setData('fecha_entrega_comprometida', fecha)}
                                />
                            </div>

                            <div>
                                <label className={LABEL} htmlFor="preventista_id">
                                    Preventista <span className="font-normal text-slate-400">(opcional)</span>
                                </label>
                                {cargandoPrevenstitas ? (
                                    <div className="flex h-9 items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Cargando preventistas…
                                    </div>
                                ) : preventistas.length > 0 ? (
                                    <select
                                        id="preventista_id"
                                        value={data.preventista_id || ''}
                                        onChange={(e) => setData('preventista_id', e.target.value ? Number(e.target.value) : null)}
                                        className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400"
                                    >
                                        <option value="">Sin preventista</option>
                                        {preventistas.map((prev) => (
                                            <option key={prev.id} value={prev.id}>
                                                {prev.name}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <p className="flex h-9 items-center text-xs text-amber-700 dark:text-amber-400">No hay preventistas disponibles</p>
                                )}
                            </div>

                            <div>
                                <span className={LABEL}>
                                    Asignar a entrega <span className="font-normal text-slate-400">(opcional)</span>
                                </span>
                                <EntregaSearchSelector value={data.entrega_id} onValueChange={(value) => setData('entrega_id', value ? Number(value) : null)} />
                            </div>

                            <div>
                                <span className={LABEL}>Dirección de entrega</span>
                                {!clienteSeleccionado ? (
                                    <p className="flex h-9 items-center text-xs text-slate-400">Selecciona primero un cliente</p>
                                ) : cargandoDirecciones ? (
                                    <div className="flex h-9 items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Cargando direcciones…
                                    </div>
                                ) : direccionesDisponibles.length > 0 ? (
                                    <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1" role="radiogroup" aria-label="Dirección de entrega">
                                        {direccionesDisponibles.map((dir) => {
                                            const seleccionada = data.direccion_cliente_id === dir.id;
                                            const localidad = typeof dir.localidad === 'string' ? dir.localidad : dir.localidad?.nombre;
                                            return (
                                                <div key={dir.id} className="flex items-stretch gap-1.5">
                                                    <button
                                                        type="button"
                                                        role="radio"
                                                        aria-checked={seleccionada}
                                                        onClick={() => setData('direccion_cliente_id', dir.id)}
                                                        className={`flex min-w-0 flex-1 items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                                                            seleccionada
                                                                ? 'border-blue-500 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30'
                                                                : 'border-slate-200 hover:border-blue-300 dark:border-slate-700 dark:hover:border-blue-800'
                                                        }`}
                                                    >
                                                        <span
                                                            className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
                                                                seleccionada ? 'border-blue-600 dark:border-blue-400' : 'border-slate-300 dark:border-slate-600'
                                                            }`}
                                                        >
                                                            {seleccionada && <span className="h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />}
                                                        </span>
                                                        <span className="min-w-0">
                                                            <span className="flex items-center gap-1.5">
                                                                <span className="truncate text-xs font-medium text-slate-900 dark:text-white">
                                                                    {dir.observaciones || dir.direccion}
                                                                </span>
                                                                {dir.es_principal && (
                                                                    <span className="shrink-0 rounded bg-emerald-50 px-1 text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-600/20 ring-inset dark:bg-emerald-950/40 dark:text-emerald-300">
                                                                        Principal
                                                                    </span>
                                                                )}
                                                            </span>
                                                            {(localidad || (dir.observaciones && dir.direccion)) && (
                                                                <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                                                                    {[dir.observaciones ? dir.direccion : null, localidad].filter(Boolean).join(' · ')}
                                                                </span>
                                                            )}
                                                        </span>
                                                    </button>
                                                    {seleccionada && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowMapaUbicacion(true)}
                                                            title="Ver ubicación en el mapa"
                                                            aria-label="Ver ubicación en el mapa"
                                                            className="inline-flex w-8 shrink-0 items-center justify-center rounded-lg border border-blue-200 text-blue-600 transition hover:bg-blue-50 dark:border-blue-900 dark:text-blue-300 dark:hover:bg-blue-950/40"
                                                        >
                                                            <MapPin className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <p className="rounded-md bg-amber-50 px-2.5 py-2 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                                        El cliente no tiene direcciones registradas.
                                    </p>
                                )}
                            </div>
                        </div>
                    </section>
                )}

                {/* Productos */}
                <section className={`${CARD} ${TONO.indigo.borde}`}>
                    <div className="p-2">
                        <ProductosTable
                            productos={productosSeguro}
                            detalles={detallesWithProducts}
                            onAddProduct={addProductToDetail}
                            onUpdateDetail={updateDetail}
                            onUpdateDetailMultiple={updateDetailMultiple}
                            onRemoveDetail={removeDetail}
                            onTotalsChange={calculateTotals}
                            tipo="venta"
                            errors={errors}
                            showLoteFields={false}
                            almacen_id={almacen_id_empresa}
                            cliente_id={clienteSeleccionado?.id || null}
                            isClienteGeneral={clienteSeleccionado?.codigo_cliente === 'GENERAL'}
                            manuallySelectedTipoPrecio={manuallySelectedTipoPrecio}
                            isCalculatingPrices={precioRango.loading}
                            onUpdateDetailUnidadConPrecio={updateDetailUnidadConPrecio}
                            onManualTipoPrecioChange={handleManualTipoPrecioChange}
                            onComboItemsChange={handleComboItemsChange}
                            carritoCalculado={precioRango.carritoCalculado}
                            onDetallesActualizados={handleDetallesActualizados}
                            es_farmacia={es_farmacia}
                            resumirDatosProducto
                            enlaceEditarProducto={can('productos.manage')}
                            mostrarPesoEnvio={Boolean(data.requiere_envio)}
                        />
                    </div>
                </section>

                {/* Barra de acciones fija. En los montos del cobro, Enter pasa a confirmar la venta */}
                <div data-enter-guarda className="sticky bottom-0 z-30 -mx-4 -mb-4 mt-auto border-t-2 border-t-blue-500 dark:border-t-blue-500 bg-white/95 px-4 py-3 backdrop-blur md:-mx-6 md:-mb-6 md:px-6 dark:border-slate-800 dark:bg-slate-900/95">
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                        <div className="flex flex-wrap items-end gap-x-5 gap-y-2 text-xs">
                            <div>
                                <div className={EYEBROW}>Productos</div>
                                <div className="font-mono text-sm leading-8 font-semibold text-indigo-700 tabular-nums dark:text-indigo-300">{detallesWithProducts.length}</div>
                            </div>

                            {/* Cobro: se ingresa aquí mismo, en la barra que siempre está visible */}
                            {detallesWithProducts.length > 0 && (
                                <>
                                    <div>
                                        <label className={`${EYEBROW} block`} htmlFor="descuento_general">
                                            Descuento
                                        </label>
                                        <input
                                            id="descuento_general"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={data.descuento === 0 && data.descuento.toString() === '0' ? '' : data.descuento}
                                            onChange={(e) => {
                                                const valor = e.target.value;
                                                const descuento = valor === '' ? 0 : parseFloat(valor);
                                                if (!isNaN(descuento) && descuento >= 0) {
                                                    setData('descuento', descuento);
                                                    setData('total', data.subtotal - descuento);
                                                }
                                            }}
                                            onWheel={(e) => e.currentTarget.blur()}
                                            className={INPUT_BARRA}
                                            placeholder="0.00"
                                        />
                                    </div>

                                    {isCreditoPayment ? (
                                        <div>
                                            <div className={EYEBROW}>Cobro</div>
                                            <div className="text-xs leading-8 font-medium text-violet-700 dark:text-violet-300">A crédito · sin cobro ahora</div>
                                        </div>
                                    ) : (
                                        <>
                                            <div>
                                                <label className={`${EYEBROW} block`} htmlFor="monto_efectivo">
                                                    Efectivo <Kbd className="ml-0.5">F9</Kbd>
                                                </label>
                                                <div className="flex items-center gap-1">
                                                    <input
                                                        id="monto_efectivo"
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        value={montoEfectivo}
                                                        onChange={(e) => {
                                                            const valor = e.target.value;
                                                            setMontoEfectivo(valor === '' ? '' : parseFloat(valor) || 0);
                                                        }}
                                                        onWheel={(e) => e.currentTarget.blur()}
                                                        disabled={isSubmitting}
                                                        className={INPUT_BARRA}
                                                        placeholder="0.00"
                                                    />
                                                    {Number(data.total) > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                const resto = Number(data.total) - (Number(montoTransferencia) || 0);
                                                                setMontoEfectivo(resto > 0 ? Number(resto.toFixed(2)) : '');
                                                            }}
                                                            title="Completar el total en efectivo"
                                                            className="inline-flex h-8 items-center rounded-md border border-blue-200 px-2 text-[11px] font-medium text-blue-700 transition hover:bg-blue-50 dark:border-blue-900 dark:text-blue-300 dark:hover:bg-blue-950/40"
                                                        >
                                                            Exacto
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                            <div>
                                                <label className={`${EYEBROW} block`} htmlFor="monto_transferencia">
                                                    Transf. / QR
                                                </label>
                                                <input
                                                    id="monto_transferencia"
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={montoTransferencia}
                                                    onChange={(e) => {
                                                        const valor = e.target.value;
                                                        setMontoTransferencia(valor === '' ? '' : parseFloat(valor) || 0);
                                                    }}
                                                    onWheel={(e) => e.currentTarget.blur()}
                                                    disabled={isSubmitting}
                                                    className={INPUT_BARRA}
                                                    placeholder="0.00"
                                                />
                                            </div>
                                        </>
                                    )}
                                </>
                            )}

                            <div className="border-l border-slate-200 pl-5 dark:border-slate-800">
                                <div className={EYEBROW}>Total</div>
                                <div className="font-mono text-lg leading-8 font-bold text-blue-700 tabular-nums dark:text-blue-300">{fmt(data.total)}</div>
                            </div>
                            {montoPagadoTotal > 0 && (
                                <div>
                                    <div className={EYEBROW}>{cambio < 0 ? 'Falta' : 'Cambio'}</div>
                                    <div
                                        className={`font-mono text-sm leading-8 font-semibold tabular-nums ${cambio < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}
                                    >
                                        {fmt(Math.abs(cambio))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="ml-auto flex items-center gap-2">
                            {faltante && (
                                <span
                                    className={`hidden items-center gap-1.5 text-xs md:inline-flex ${
                                        stockBloquea && detallesWithProducts.length > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'
                                    }`}
                                >
                                    <AlertCircle className="h-3.5 w-3.5" />
                                    {faltante}
                                </span>
                            )}
                            {cargandoCaja && (
                                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Verificando caja…
                                </span>
                            )}
                            <button
                                type="button"
                                onClick={cancelarVenta}
                                title={isEditing ? 'Salir sin guardar' : 'Descartar la venta y volver a la lista'}
                                className="inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={buttonDisabled}
                                className={`inline-flex h-9 items-center gap-1.5 rounded-md px-4 text-sm font-medium text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                    stockBloquea
                                        ? 'bg-rose-600 hover:bg-rose-700'
                                        : 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400'
                                }`}
                            >
                                {isSubmitting ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" /> Guardando…
                                    </>
                                ) : stockBloquea ? (
                                    'Stock insuficiente'
                                ) : (
                                    <>
                                        <Check className="h-4 w-4" />
                                        {isEditing ? 'Actualizar venta' : 'Crear venta'}
                                        <KbdBoton>Ctrl + Enter</KbdBoton>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </form>

            {/* ✅ NUEVO (2026-08-26): Modal de Ubicación de Entrega con Mapa */}
            <UbicacionesMultiplesModal
                isOpen={showMapaUbicacion}
                onClose={() => setShowMapaUbicacion(false)}
                ubicaciones={
                    data.direccion_cliente_id && (clienteRaw || clienteSeleccionado)
                        ? direccionesDisponibles
                              .filter((d) => d.id === data.direccion_cliente_id)
                              .map((dir) => {
                                  // ✅ clienteRaw viene de SearchOption (tiene label, no nombre)
                                  // ✅ clienteSeleccionado viene del fetch de API (tiene nombre)
                                  const clienteNombre = clienteRaw?.label || clienteSeleccionado?.nombre || 'Cliente desconocido';
                                  const clienteTelefono = clienteRaw?.['cliente_telefono'] || clienteSeleccionado?.telefono || undefined;
                                  const clienteFoto = clienteRaw?.['cliente_foto'] || clienteSeleccionado?.foto_perfil;

                                  return {
                                      id: dir.id,
                                      venta_id: 0,
                                      venta_numero: 'Nueva',
                                      cliente_nombre: clienteNombre,
                                      cliente_telefono: clienteTelefono,
                                      cliente_foto: clienteFoto ? `/storage/${clienteFoto}` : undefined,
                                      direccion: dir.direccion || 'Sin dirección',
                                      observaciones: (dir as any).observaciones,
                                      latitud: (dir as any).latitud,
                                      longitud: (dir as any).longitud,
                                      estado: undefined,
                                      tipo_entrega: 'COMPLETA' as const,
                                      confirmacion_entrega: undefined,
                                  };
                              })
                        : []
                }
                titulo={`Ubicación de Entrega - Venta Nueva`}
            />

            {/* Modal de Vista Previa */}
            <VentaPreviewModal
                isOpen={showPreviewModal}
                onClose={() => setShowPreviewModal(false)}
                onConfirm={handleConfirmSubmit}
                data={data}
                detallesWithProducts={detallesWithProducts}
                cliente={selectedClienteForModal}
                moneda={selectedMoneda}
                estadoDocumento={selectedEstado}
                processing={isSubmitting}
                isEditing={isEditing}
                comboItemsMap={comboItemsMap}
            />

            {/* Modal para crear cliente */}
            <ModalCrearCliente
                isOpen={showCreateClienteModal}
                onClose={() => {
                    setShowCreateClienteModal(false);
                    irACampo('cliente_search', 300);
                }}
                onClienteCreated={handleClienteCreated}
                searchQuery={clienteSearchQuery}
            />

            {/* Modal de Selección de Salida (Imprimir, Excel, PDF) */}
            {ventaCreada && (
                <OutputSelectionModal
                    isOpen={showOutputModal}
                    onClose={() => {
                        setShowOutputModal(false);
                        setVentaCreada(null);
                        irACampo('cliente_search', 300); // Listo para la siguiente venta
                    }}
                    documentoId={ventaCreada.id}
                    tipoDocumento="venta"
                    documentoInfo={{
                        numero: ventaCreada.numero,
                        fecha: ventaCreada.fecha,
                    }}
                />
            )}
        </AppLayout>
    );
}
