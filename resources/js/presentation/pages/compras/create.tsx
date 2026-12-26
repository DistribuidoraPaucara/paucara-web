import { Head, Link, useForm, usePage, router } from '@inertiajs/react';
import { route } from '@/infrastructure/routing/routes';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import AppLayout from '@/layouts/app-layout';
import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { evitarEnvioConEnter, irABuscadorProductos, irACampo, useAtajosDocumento } from '@/application/hooks/use-atajos-documento';
import { useAuth } from '@/application/hooks/use-auth';
import { Alert, AlertTitle, AlertDescription } from '@/presentation/components/ui/alert';
import { formatCurrencyWith2Decimals } from '@/lib/utils';
import { Check, Copy, Eraser, Layers, Loader2 } from 'lucide-react';
import { NotificationService } from '@/infrastructure/services/notification.service';
import SearchSelect, { SelectOption } from '@/presentation/components/ui/search-select';
import InputSearch from '@/presentation/components/ui/input-search';
import { KbdBoton } from '@/presentation/components/ui/kbd';
import ModalCrearProveedor from '@/presentation/components/ui/modal-crear-proveedor';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import ProductosTable from '@/presentation/components/ProductosTable';
import { useProveedorSearch } from '@/infrastructure/hooks/use-api-search';
import { abrirPantallaPrestamoProveedorEnNuevaVentana } from '@/infrastructure/helpers/prestables.helper';

/** Vacíos que faltaron para entregar al proveedor en la compra (lo calcula el servidor) */
interface FaltanteVacio {
  prestable_id: number;
  nombre: string;
  tipo: string;
  cantidad: number;
  vacios_antes: number;
}

// Importar tipos del domain
import type { Compra } from '@/domain/entities/compras';
import type { Proveedor } from '@/domain/entities/proveedores';
import type { Moneda } from '@/domain/entities/monedas';
import type { EstadoDocumento } from '@/domain/entities/estados-documento';
import type { Producto } from '@/domain/entities/productos';
import type { TipoPago } from '@/domain/entities/tipos-pago';

// Form types locales (específicos del formulario)
interface DetalleForm {
  id?: number | string;
  producto_id: number | string;
  cantidad: number;
  precio_unitario: number;
  descuento: number;
  subtotal: number;
  lote: string;
  fecha_vencimiento: string;
  precio_costo?: number; // ✅ NUEVO: Precio de costo registrado
  producto?: { // ✅ NUEVO: Información completa del producto
    id: number | string;
    nombre: string;
    codigo?: string;
    codigo_barras?: string;
    precio_compra?: number;
    precio_venta?: number;
    sku?: string; // ✅ NUEVO 2026-03-06
    imagen?: string | null; // URL de la imagen principal (miniatura en la tabla)
    marca?: { id?: number; nombre?: string } | null; // ✅ NUEVO 2026-03-06: Mantener como objeto
    unidad?: { id?: number; codigo?: string; nombre?: string } | null; // ✅ NUEVO 2026-03-06: Mantener como objeto
  };
}

interface CompraFormData {
  numero?: string; // Opcional, se genera automáticamente
  fecha: string;
  numero_factura: string;
  subtotal: number;
  descuento: number;
  impuesto: number;
  total: number;
  observaciones: string;
  proveedor_id: number | string;
  usuario_id: number | string;
  estado_documento_id: number | string;
  moneda_id: number | string;
  tipo_pago_id: number | string;
  almacen_id: number | string;
  detalles: DetalleForm[];
}

interface Almacen {
  id: number;
  nombre: string;
  activo: boolean;
}

// ✅ HELPER FUNCTION 2026-03-19: Convertir fechas ISO a formato yyyy-MM-dd para inputs type="date"
const normalizeDateForInput = (date: string | null | undefined): string => {
  if (!date) return '';
  // Si ya está en formato yyyy-MM-dd, devolverlo tal cual
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  // Si es ISO completo o similar, tomar solo los primeros 10 caracteres
  return date.slice(0, 10);
};

// ✅ HELPER FUNCTION 2026-03-19: Formatear números sin ceros innecesarios
// 14.1000 → "14.1", 15.202 → "15.202", 10 → "10"
const formatearNumero = (valor: number | string | null | undefined): string | number => {
  if (valor === null || valor === undefined) return '';
  const str = String(valor);
  // Si no tiene punto, devolverlo tal cual
  if (!str.includes('.')) return str;
  // Remover ceros finales y el punto si es necesario
  return str.replace(/\.?0+$/, '');
};

// ✅ HELPER FUNCTION: Obtener fecha actual en zona horaria local (yyyy-MM-dd)
const getTodayDateString = (): string => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// ✅ HELPER FUNCTION: Extraer mensajes de error de forma legible desde respuesta del backend
const extractErrorMessages = (
  errorsObj: Record<string, string | string[]> | any,
  defaultMessage: string = 'Error en la operación'
): string => {
  if (!errorsObj) return defaultMessage;

  // Si hay un error general
  if (errorsObj.error) {
    return typeof errorsObj.error === 'string'
      ? errorsObj.error
      : Array.isArray(errorsObj.error)
        ? errorsObj.error[0]
        : defaultMessage;
  }

  // Extraer primer error de cada campo de validación
  const errorMessages: string[] = [];

  for (const [field, message] of Object.entries(errorsObj)) {
    if (field === 'error' || field === 'message') continue;

    if (Array.isArray(message)) {
      // Si es array, tomar el primer mensaje
      if (message.length > 0) {
        errorMessages.push(message[0]);
      }
    } else if (typeof message === 'string') {
      // Si es string, agregarlo directo
      errorMessages.push(message);
    }
  }

  // Si hay mensajes, devolverlos separados por saltos de línea
  if (errorMessages.length > 0) {
    return errorMessages.join('\n');
  }

  return defaultMessage;
};

interface PageProps extends InertiaPageProps {
  compra?: Compra;
  compra_duplicar?: Compra & { origen_numero?: string }; // ✅ Copia prellenada de una compra existente (duplicar). Se guarda como compra NUEVA al confirmar
  proveedores: Proveedor[];
  monedas: Moneda[];
  estados: EstadoDocumento[];
  productos: Producto[];
  tipos_pago: TipoPago[];
  almacenes: Almacen[];
}

export default function CompraForm() {
  const { props } = usePage<PageProps>();
  const { user, can } = useAuth();

  // Debug temporal - verificar qué props están llegando
  console.log('Props recibidas:', {
    proveedores: props.proveedores?.length || 0,
    productos: props.productos?.length || 0,
    monedas: props.monedas?.length || 0,
    estados: props.estados?.length || 0,
    tipos_pago: props.tipos_pago?.length || 0,
    tipos_pago_data: props.tipos_pago,
  });

  const isEditing = Boolean(props.compra);
  const isDuplicando = !props.compra && Boolean(props.compra_duplicar);
  // Fuente de datos iniciales: compra existente (edición) o copia (duplicar)
  const compraBase = props.compra ?? props.compra_duplicar;
  const title = isEditing ? `Editar Compra: ${props.compra?.numero}` : isDuplicando ? 'Nueva Compra (duplicada)' : 'Nueva Compra';

  // Hooks para búsqueda con autocompletado
  const proveedorSearch = useProveedorSearch();

  // Estados según el flujo documentado
  const estadoActual = props.compra?.estadoDocumento?.nombre;
  console.log('🔍 Estado actual:', {
    isEditing,
    estadoActual,
    estadoDocumento: props.compra?.estadoDocumento,
    estadoDocumentoId: props.compra?.estado_documento_id,
  });
  // ✅ FIX 2026-03-19: BORRADOR y APROBADO son editables | FACTURADO+: Solo lectura
  const editableBorrador = !estadoActual || estadoActual === 'BORRADOR' || estadoActual === 'APROBADO'; // BORRADOR y APROBADO pueden editar todo
  const editableAprobado = false; // Ya no se usa para deshabilitar campos
  const soloLectura = ['FACTURADO', 'CANCELADO', 'ANULADO'].includes((estadoActual || '').toUpperCase());

  const { data, setData, post, put, processing, errors } = useForm<CompraFormData>({
    numero: compraBase?.numero || undefined, // Solo para edición
    // ✅ FIX 2026-04-16: Usar zona horaria local en lugar de UTC para obtener fecha actual
    fecha: compraBase?.fecha ? normalizeDateForInput(compraBase.fecha) : getTodayDateString(),
    numero_factura: compraBase?.numero_factura ?? '',
    subtotal: compraBase?.subtotal ?? 0,
    descuento: compraBase?.descuento ?? 0,
    impuesto: compraBase?.impuesto ?? 0,
    total: compraBase?.total ?? 0,
    observaciones: compraBase?.observaciones ?? '',
    proveedor_id: compraBase?.proveedor_id ?? '',
    usuario_id: compraBase?.usuario_id ?? user?.id ?? '',
    estado_documento_id: compraBase?.estado_documento_id ??
      props.estados?.find(e => e.nombre === 'Borrador')?.id ??
      props.estados?.[0]?.id ?? '',
    moneda_id: compraBase?.moneda_id ?? 1, // Por defecto moneda ID=1
    tipo_pago_id: compraBase?.tipo_pago_id ??
      props.tipos_pago?.find(t => t.codigo === 'EFECTIVO')?.id ??
      props.tipos_pago?.[0]?.id ?? '',
    almacen_id: compraBase?.almacen_id ??
      props.almacenes?.find(a => a.nombre === 'Almacen Principal')?.id ??  // ✅ NUEVO 2026-03-24: Buscar Almacen Principal por defecto
      props.almacenes?.find(a => a.activo)?.id ??
      props.almacenes?.[0]?.id ?? '',
    detalles: compraBase?.detalles?.map(d => ({
      id: d.id,
      producto_id: d.producto?.id ?? '',
      cantidad: d.cantidad,
      precio_unitario: d.precio_unitario,
      descuento: 0,
      subtotal: d.subtotal,
      lote: d.lote ?? '',
      // ✅ FIX 2026-03-19: Normalizar fecha ISO a formato yyyy-MM-dd para inputs type="date"
      fecha_vencimiento: normalizeDateForInput(d.fecha_vencimiento),
      // ✅ NUEVO 2026-03-06: Incluir información del producto para que ProductosTable lo reconozca
      producto: d.producto ? {
        id: d.producto.id,
        nombre: d.producto.nombre,
        codigo: d.producto.codigo ?? undefined,
        codigo_barras: d.producto.codigo_barras ?? undefined,
        precio_venta: d.producto.precio_venta,
        precio_compra: d.producto.precio_compra,
        // ✅ NUEVO 2026-03-06: Agregar SKU, marca y unidad (como objetos si existen)
        sku: d.producto.sku ?? undefined,
        marca: d.producto.marca, // ← Mantener como objeto {id, nombre}
        unidad: d.producto.unidad, // ← Mantener como objeto {id, codigo, nombre}
        // ✅ NUEVO 2026-03-19: Incluir stock disponible desde backend
        stock_total: d.producto.stock_total ?? 0,
        stock_disponible: d.producto.stock_disponible ?? 0,
      } : undefined,
    })) ?? [],
  });

  // ✅ NUEVO 2026-03-06: Log para verificar estructura de detalles mapeados
  useEffect(() => {
    if (data.detalles && data.detalles.length > 0) {
      console.log('📋 Detalles mapeados en create.tsx:', JSON.stringify(data.detalles, null, 2));
      console.log('📦 Primer detalle - Objeto Producto:', data.detalles[0].producto);
    }
  }, [data.detalles]);

  const canCreate = can('compras.create');
  const canUpdate = can('compras.update');

  // Estados para autoguardado
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [lastSavedData, setLastSavedData] = useState<string>('');
  const autoSaveIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Estado para manejar el valor y display del InputSearch de proveedor
  const [proveedorValue, setProveedorValue] = useState<string | number | null>(data.proveedor_id);
  const [proveedorDisplay, setProveedorDisplay] = useState<string>('');

  // Estado para el modal de crear proveedor
  const [showCreateProveedorModal, setShowCreateProveedorModal] = useState(false);
  const [proveedorSearchQuery, setProveedorSearchQuery] = useState('');

  // Estado para modal de impresión y compra creada
  const [showOutputModal, setShowOutputModal] = useState(false);
  const [compraCreada, setCompraCreada] = useState<{ id: number; numero: string; fecha: string } | null>(null);
  // Vacíos que faltaron al registrar la compra (intercambio incompleto) → préstamo de proveedor
  const [faltantesVacios, setFaltantesVacios] = useState<{
    compraId: number;
    proveedorId: number;
    numero: string;
    items: FaltanteVacio[];
  } | null>(null);

  // Sincronizar el estado del InputSearch con los datos del formulario
  useEffect(() => {
    if (data.proveedor_id !== proveedorValue) {
      setProveedorValue(data.proveedor_id);
    }
  }, [data.proveedor_id]); // ✅ Solo depende de data.proveedor_id, no de proveedorValue

  // Cargar el nombre del proveedor cuando se edita o duplica una compra
  useEffect(() => {
    if ((isEditing || isDuplicando) && data.proveedor_id) {
      const proveedor = props.proveedores?.find(p => p.id === Number(data.proveedor_id));
      if (proveedor) {
        setProveedorDisplay(proveedor.nombre);
        console.log('✅ Proveedor cargado:', proveedor.nombre);
      }
    }
  }, [isEditing, isDuplicando, data.proveedor_id, props.proveedores]);

  // Función para manejar la creación de proveedor
  const handleCreateProveedor = (searchQuery: string) => {
    setProveedorSearchQuery(searchQuery);
    setShowCreateProveedorModal(true);
  };

  // Función para manejar cuando se crea un proveedor exitosamente
  const handleProveedorCreated = (proveedor: Proveedor) => {
    // Actualizar el valor del proveedor en el formulario
    setData('proveedor_id', proveedor.id);

    // Actualizar el estado del InputSearch
    setProveedorValue(proveedor.id);
    setProveedorDisplay(proveedor.nombre);

    // Crear una descripción completa del proveedor para mostrar en la notificación
    const descripcionProveedor = [
      proveedor.nombre,
      proveedor.razon_social && proveedor.razon_social !== proveedor.nombre ? `(${proveedor.razon_social})` : '',
      proveedor.nit ? `NIT: ${proveedor.nit}` : '',
      proveedor.telefono ? `Tel: ${proveedor.telefono}` : '',
      proveedor.email ? `Email: ${proveedor.email}` : ''
    ].filter(Boolean).join(' • ');

    // Mostrar notificación detallada del proveedor creado y seleccionado
    try {
      NotificationService.success(
        `✅ Proveedor creado y seleccionado: ${descripcionProveedor}`
      );
    } catch (error) {
      console.error('Error en NotificationService:', error);
      // Fallback: mostrar mensaje básico
      console.log(`✅ Proveedor creado y seleccionado: ${descripcionProveedor}`);
    }

    // Limpiar la query de búsqueda ya que ahora tenemos el proveedor seleccionado
    setProveedorSearchQuery('');
    irABuscadorProductos(300);
  };

  // Función para validar si la compra tiene contenido mínimo para autoguardar
  const hasMinimumContent = useCallback(() => {
    return (
      data.proveedor_id !== '' &&
      data.detalles.some(d => d.producto_id !== '' && d.cantidad > 0 && d.precio_unitario > 0)
    );
  }, [data.proveedor_id, data.detalles]);

  // Función de autoguardado
  const autoSave = useCallback(async () => {
    if (!hasMinimumContent() || !hasUnsavedChanges) {
      return;
    }

    try {
      const estadoPendienteId = props.estados?.find(e => e.nombre === 'Pendiente')?.id;

      // Preparar datos con tipos correctos para autoguardado
      const dataToSave = {
        numero: data.numero || undefined,
        fecha: data.fecha,
        numero_factura: data.numero_factura || '',
        subtotal: parseFloat(String(data.subtotal)),
        descuento: parseFloat(String(data.descuento || 0)),
        impuesto: parseFloat(String(data.impuesto || 0)),
        total: parseFloat(String(data.total)),
        observaciones: data.observaciones || '',
        proveedor_id: parseInt(String(data.proveedor_id)),
        usuario_id: parseInt(String(data.usuario_id)),
        estado_documento_id: !isEditing && estadoPendienteId
          ? parseInt(String(estadoPendienteId))
          : parseInt(String(data.estado_documento_id)),
        moneda_id: parseInt(String(data.moneda_id)),
        tipo_pago_id: data.tipo_pago_id ? parseInt(String(data.tipo_pago_id)) : null,
        almacen_id: data.almacen_id ? parseInt(String(data.almacen_id)) : null,
        // Filtrar detalles válidos y convertir tipos
        detalles: data.detalles
          .filter(d => d.producto_id !== '')
          .map(detalle => ({
            id: detalle.id || undefined,
            producto_id: parseInt(String(detalle.producto_id)),
            cantidad: parseInt(String(detalle.cantidad)),
            precio_unitario: parseFloat(String(detalle.precio_unitario)),
            descuento: parseFloat(String(detalle.descuento || 0)),
            subtotal: parseFloat(String(detalle.subtotal)),
            lote: detalle.lote || '',
            fecha_vencimiento: detalle.fecha_vencimiento || null,
          })),
        _autoguardado: true, // Flag para indicar que es autoguardado
      };

      const response = await fetch(isEditing ? `/compras/${props.compra?.id}` : '/compras', {
        method: isEditing ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
          'Accept': 'application/json',
        },
        body: JSON.stringify(dataToSave),
      });

      if (response.ok) {
        const result = await response.json();

        // Si era una nueva compra, mostrar notificación específica
        if (!isEditing && result.compra?.id) {
          NotificationService.info(`📄 Compra #${result.compra.numero} guardada automáticamente como pendiente`);
        } else {
          NotificationService.info('💾 Cambios guardados automáticamente');
        }

        setHasUnsavedChanges(false);
        setLastSavedData(JSON.stringify(dataToSave));
      }
    } catch (error) {
      console.error('Error en autoguardado:', error);
      // No mostrar error al usuario para no interrumpir su trabajo
    }
  }, [data, hasMinimumContent, hasUnsavedChanges, isEditing, props.compra?.id, props.estados]);

  // Detectar cambios en el formulario
  useEffect(() => {
    const currentData = JSON.stringify(data);
    if (currentData !== lastSavedData && lastSavedData !== '') {
      setHasUnsavedChanges(true);
    }
  }, [data, lastSavedData]);

  // Configurar autoguardado cada 30 segundos
  useEffect(() => {
    if (autoSaveIntervalRef.current) {
      clearInterval(autoSaveIntervalRef.current);
    }

    autoSaveIntervalRef.current = setInterval(() => {
      autoSave();
    }, 30000); // 30 segundos

    return () => {
      if (autoSaveIntervalRef.current) {
        clearInterval(autoSaveIntervalRef.current);
      }
    };
  }, [autoSave]);

  // Guardar antes de cerrar ventana/pestaña
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (hasUnsavedChanges && hasMinimumContent()) {
        // Intentar guardar síncronamente
        autoSave();

        // Mostrar confirmación al usuario
        event.preventDefault();
        event.returnValue = 'Tienes cambios sin guardar. ¿Estás seguro de que quieres salir?';
        return event.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasUnsavedChanges, hasMinimumContent, autoSave]);

  // Guardar cuando se pierde el foco de la ventana
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && hasUnsavedChanges && hasMinimumContent()) {
        autoSave();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [hasUnsavedChanges, hasMinimumContent, autoSave]);

  // ✅ NUEVO: Guardar automáticamente en localStorage con debounce
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // No guardar si estamos editando o duplicando (no pisar el borrador normal de "Nueva compra")
    if (isEditing || isDuplicando) return;

    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    debounceTimeoutRef.current = setTimeout(() => {
      try {
        const datosAGuardar = {
          data,
          proveedorValue,
          proveedorDisplay,
        };
        localStorage.setItem('compra-create-draft', JSON.stringify(datosAGuardar));
        console.log('✅ Compra guardada en localStorage');
      } catch (error) {
        console.error('❌ Error guardando compra en localStorage:', error);
      }
    }, 1000); // Debounce de 1 segundo

    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, [data, proveedorValue, proveedorDisplay, isEditing]);

  // ✅ NUEVO: Restaurar datos del localStorage al cargar
  useEffect(() => {
    // No restaurar si estamos editando o duplicando (la copia tiene prioridad sobre el borrador local)
    if (isEditing || isDuplicando) return;

    const datosGuardados = localStorage.getItem('compra-create-draft');
    if (datosGuardados) {
      try {
        const parsed = JSON.parse(datosGuardados);
        console.log('📋 Restaurando compra desde localStorage:', parsed);

        // Restaurar datos del formulario
        if (parsed.data) {
          Object.keys(parsed.data).forEach((key: string) => {
            setData(key as any, parsed.data[key]);
          });
        }

        // Restaurar proveedor
        if (parsed.proveedorValue !== null) {
          setProveedorValue(parsed.proveedorValue);
        }
        if (parsed.proveedorDisplay) {
          setProveedorDisplay(parsed.proveedorDisplay);
        }

        NotificationService.success('✅ Compra restaurada desde borrador anterior');
      } catch (error) {
        console.error('❌ Error restaurando compra desde localStorage:', error);
      }
    }
  }, []); // Solo ejecutar al montar el componente

  // ✅ MEMOIZED: Convertir tipos de pago a opciones para SearchSelect
  const tipoPagoOptions: SelectOption[] = useMemo(() =>
    props.tipos_pago?.map(tipo => ({
      value: tipo.id,
      label: tipo.nombre,
      description: `Código: ${tipo.codigo}`,
    })) ?? [],
    [props.tipos_pago]
  );

  // ✅ MEMOIZED: Convertir almacenes a opciones para SearchSelect
  const almacenOptions: SelectOption[] = useMemo(() =>
    props.almacenes?.map(almacen => ({
      value: almacen.id,
      label: almacen.nombre,
      description: almacen.activo ? 'Activo' : 'Inactivo',
    })) ?? [],
    [props.almacenes]
  );

  // ✅ MEMOIZED: Convertir estados a opciones para SearchSelect (FIX 2026-03-19: No permitir aprobación duplicada)
  const estadoOptions: SelectOption[] = useMemo(() => {
    const getEstadosPermitidos = () => {
      if (!isEditing) {
        // Para nuevas compras, permitir BORRADOR o APROBADO
        return props.estados?.filter(estado =>
          ['Borrador', 'Aprobado'].includes(estado.nombre)
        ) ?? [];
      }

      const estadoActual = props.compra?.estadoDocumento?.nombre;
      console.log('🔍 getEstadosPermitidos - estadoActual:', estadoActual, 'all estados:', props.estados);

      // ✅ NUEVO 2026-03-19: Mapeo de transiciones de estado permitidas
      const transicionesPermitidas: Record<string, string[]> = {
        'Borrador': ['Borrador', 'Aprobado', 'Pendiente', 'Anulado'],
        'Pendiente': ['Pendiente', 'Aprobado', 'Anulado'],
        'Aprobado': ['Facturado', 'Anulado'],
        'Facturado': ['Cancelado', 'Anulado'],
        'Cancelado': [], // Solo lectura
        'Anulado': [], // Solo lectura
      };

      // El estado actual siempre va en la lista: sin él, el campo aparece vacío.
      // Dejarlo igual no es una transición; el servidor lo acepta como una edición normal
      const estadosValidos = [estadoActual, ...(transicionesPermitidas[estadoActual] ?? [])];
      return props.estados?.filter(estado => estadosValidos.includes(estado.nombre)) ?? [];
    };

    const opciones = getEstadosPermitidos().map(estado => ({
      value: estado.id,
      label: estado.nombre,
    }));
    console.log('📦 estadoOptions final (sin duplicados):', opciones);
    return opciones;
  }, [isEditing, props.compra?.estadoDocumento?.nombre, props.estados]);

  // Mostrar mensajes flash del backend
  useEffect(() => {
    const flash = (props as InertiaPageProps & { flash?: { success?: string, error?: string } })?.flash;
    if (flash?.success) {
      NotificationService.success(flash.success);
    }
    if (flash?.error) {
      NotificationService.error(flash.error);
    }
  }, []); // ✅ Solo ejecutar una vez al montar el componente

  // Recalcular totales cuando cambian detalles
  useEffect(() => {
    const subtotal = data.detalles.reduce((acc, d: DetalleForm) => {
      const cantidad = Number(d.cantidad) || 0;
      const precio = Number(d.precio_unitario) || 0;
      const descuento = Number(d.descuento) || 0;
      return acc + (cantidad * precio) - descuento;
    }, 0);

    const impuesto = Number(data.impuesto) || 0;
    // Por ahora no se suma impuesto al total
    const total = subtotal - Number(data.descuento);

    setData(prev => ({ ...prev, subtotal, total }));
  }, [data.detalles, data.impuesto, data.descuento, setData]);

  const removeRow = (idx: number) => {
    setData('detalles', data.detalles.filter((_: DetalleForm, i: number) => i !== idx));
  };

  const updateDetalle = (idx: number, field: keyof DetalleForm, value: string | number) => {
    const newDetalles = [...data.detalles];
    newDetalles[idx] = { ...newDetalles[idx], [field]: value };

    // Subtotal editado: se despeja el precio (precio = (subtotal + descuento) / cantidad)
    if (field === 'subtotal') {
      const cantidad = Number(newDetalles[idx].cantidad);
      if (!(cantidad > 0)) return; // Sin cantidad no hay cómo despejar el precio
      const descuento = Number(newDetalles[idx].descuento) || 0;
      const subtotal = Number(value);
      // Máximo 10 decimales (la BD guarda decimal(18,10))
      newDetalles[idx].precio_unitario = Number(((subtotal + descuento) / cantidad).toFixed(10));
      newDetalles[idx].subtotal = subtotal;
      setData('detalles', newDetalles);
      return;
    }

    // Recalcular subtotal para este detalle
    if (field === 'cantidad' || field === 'precio_unitario' || field === 'descuento') {
      const cantidad = field === 'cantidad' ? Number(value) : Number(newDetalles[idx].cantidad);
      const precio = field === 'precio_unitario' ? Number(value) : Number(newDetalles[idx].precio_unitario);
      const descuento = field === 'descuento' ? Number(value) : Number(newDetalles[idx].descuento);
      newDetalles[idx].subtotal = (cantidad * precio) - descuento;
    }

    setData('detalles', newDetalles);
  };

  // Detectar si los campos del header han cambiado
  // ✅ FIX 2026-03-19: Normalizar comparación de fechas
  const hasHeaderChanges = (): boolean => {
    if (!isEditing || !props.compra) return false;

    // ✅ Normalizar fecha para comparación (yyyy-MM-dd)
    const dataFechaNormalizada = normalizeDateForInput(data.fecha);
    const compraFechaNormalizada = normalizeDateForInput(props.compra.fecha);

    return (
      data.numero !== String(props.compra.numero) ||
      dataFechaNormalizada !== compraFechaNormalizada ||
      data.numero_factura !== (props.compra.numero_factura || '') ||
      parseFloat(String(data.subtotal)) !== parseFloat(String(props.compra.subtotal)) ||
      parseFloat(String(data.descuento || 0)) !== parseFloat(String(props.compra.descuento || 0)) ||
      parseFloat(String(data.impuesto || 0)) !== parseFloat(String(props.compra.impuesto || 0)) ||
      parseFloat(String(data.total)) !== parseFloat(String(props.compra.total)) ||
      data.observaciones !== (props.compra.observaciones || '') ||
      parseInt(String(data.proveedor_id)) !== props.compra.proveedor_id ||
      parseInt(String(data.usuario_id)) !== props.compra.usuario_id ||
      parseInt(String(data.moneda_id)) !== props.compra.moneda_id ||
      (data.tipo_pago_id ? parseInt(String(data.tipo_pago_id)) : null) !== (props.compra.tipo_pago_id || null) ||
      (data.almacen_id ? parseInt(String(data.almacen_id)) : null) !== (props.compra.almacen_id || null)
    );
  };

  // Detectar si los detalles han cambiado
  // ✅ FIX 2026-03-19: Comparar por ID, no por índice
  const hasDetallesChanges = (): boolean => {
    if (!isEditing || !props.compra || !props.compra.detalles) return false;

    const originalDetalles = props.compra.detalles;
    const currentDetalles = data.detalles.filter(d => d.producto_id !== '');

    // Comparar cantidad de detalles
    if (originalDetalles.length !== currentDetalles.length) {
      console.log('🔍 hasDetallesChanges - Cantidad diferente', {
        original: originalDetalles.length,
        current: currentDetalles.length,
      });
      return true;
    }

    // ✅ Comparar cada detalle por ID (no por índice)
    const originalMap = new Map(originalDetalles.map(d => [d.id, d]));
    const currentMap = new Map(currentDetalles.map(d => [d.id, d]));

    // Verificar si hay detalles nuevos (sin ID) o detalles eliminados
    const hasNewDetalles = currentDetalles.some(d => !d.id);
    const deletedIds = Array.from(originalMap.keys()).filter(id => !currentMap.has(id));

    if (hasNewDetalles || deletedIds.length > 0) {
      console.log('🔍 hasDetallesChanges - Detalles nuevos o eliminados', {
        hasNewDetalles,
        deletedIds,
      });
      return true;
    }

    // Comparar cambios en detalles existentes
    for (const [id, original] of originalMap) {
      const current = currentMap.get(id);

      if (!current ||
        parseInt(String(current.producto_id)) !== original.producto_id ||
        parseInt(String(current.cantidad)) !== original.cantidad ||
        parseFloat(String(current.precio_unitario)) !== parseFloat(String(original.precio_unitario)) ||
        parseFloat(String(current.descuento || 0)) !== parseFloat(String(original.descuento || 0))
      ) {
        console.log('🔍 hasDetallesChanges - Detalle modificado', {
          id,
          original: original,
          current: current,
        });
        return true;
      }
    }

    console.log('🔍 hasDetallesChanges - Sin cambios detectados');
    return false;
  };

  // ✨ NUEVO: Limpiar borrador de localStorage
  const clearDraft = async () => {
    try {
      const confirmed = await NotificationService.confirm(
        '¿Estás seguro de que quieres limpiar el borrador guardado?',
        {
          confirmText: 'Limpiar',
          cancelText: 'Cancelar'
        }
      );

      if (confirmed) {
        localStorage.removeItem('compra-create-draft');
        NotificationService.success('Borrador eliminado correctamente');
        console.log('✅ Borrador de compra eliminado');

        // ✅ NUEVO: Recargar la página para resetear el formulario
        setTimeout(() => {
          window.location.reload();
        }, 500);
      }
    } catch (err) {
      console.error('Error al limpiar el borrador:', err);
      NotificationService.error('Error al limpiar el borrador');
    }
  };

  // Validación visible: se activa al intentar guardar; los campos vacíos se marcan en rojo
  const [intentoGuardar, setIntentoGuardar] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // Atajos: F2 productos, F4 proveedor, F8 tipo de pago, F9 guardar
  useAtajosDocumento({
    campoPersona: 'proveedor_search',
    campoPago: 'tipo_pago_id',
    enfocarAlAbrir: !isEditing && !isDuplicando,
    onGuardar: () => {
      if (!processing) formRef.current?.requestSubmit();
    },
  });

  const submit = (e: React.FormEvent) => {
    console.log('🔵 CompraForm::submit() - INICIADO');
    e.preventDefault();
    setIntentoGuardar(true);

    if (!canCreate && !isEditing) {
      console.warn('❌ CompraForm::submit() - Permisos insuficientes para crear');
      NotificationService.error('No tiene permisos para crear compras');
      return;
    }

    if (!canUpdate && isEditing) {
      console.warn('❌ CompraForm::submit() - Permisos insuficientes para editar');
      NotificationService.error('No tiene permisos para editar compras');
      return;
    }

    // Filtrar detalles válidos
    const detallesValidos = data.detalles.filter(d => d.producto_id !== '');

    // ✅ DEBUG: Mostrar cantidad en detallesValidos ANTES de transformar
    console.log('📦 CompraForm::submit() - detallesValidos ANTES de transformar', {
      totalDetalles: data.detalles.length,
      detallesValidos_count: detallesValidos.length,
      primero_detalle: detallesValidos[0] ? {
        producto_id: detallesValidos[0].producto_id,
        cantidad: detallesValidos[0].cantidad,
        cantidad_tipo: typeof detallesValidos[0].cantidad,
        precio_unitario: detallesValidos[0].precio_unitario,
        subtotal: detallesValidos[0].subtotal,
      } : null,
    });

    console.log('📦 CompraForm::submit() - Validación de detalles', {
      totalDetalles: data.detalles.length,
      detallesValidos: detallesValidos.length,
    });

    if (detallesValidos.length === 0) {
      console.warn('❌ CompraForm::submit() - Sin detalles válidos');
      NotificationService.error('Debe agregar al menos un producto');
      return;
    }

    console.log('✅ CompraForm::submit() - Todas las validaciones pasaron');

    // Detectar si estamos en Escenario 2: Solo cambio de estado (sin modificaciones en detalles/header)
    const esEscenarioEstadoOnly = isEditing && props.compra &&
      data.estado_documento_id !== String(props.compra.estado_documento_id) &&
      !hasHeaderChanges() &&
      !hasDetallesChanges();

    console.log('🔍 CompraForm::submit() - Detectando escenario', {
      isEditing,
      esEscenarioEstadoOnly,
      estadoAnterior: props.compra?.estado_documento_id,
      estadoNuevo: data.estado_documento_id,
      hasHeaderChanges: hasHeaderChanges(),
      hasDetallesChanges: hasDetallesChanges(),
    });

    // Mostrar modal de loading
    let loadingToast: string;

    // ✅ FIX CRÍTICA 2026-03-19: Transformar datos MANUALMENTE y usar router.put() directamente
    // (useForm().put() con transform no funciona en esta versión de Inertia.js)
    // ✅ NUEVO 2026-03-19: Recalcular subtotal basado en detalles para evitar inconsistencias
    const detallesTransformados = detallesValidos.map(detalle => {
      // ✅ NUEVO 2026-03-19: NO redondear - BD almacena hasta 10 decimales (decimal:18,10)
      const cantidad = parseInt(String(detalle.cantidad));
      const precioUnitario = parseFloat(String(detalle.precio_unitario));
      const descuento = parseFloat(String(detalle.descuento || 0));

      // ✅ RECALCULAR SUBTOTAL: cantidad × precio - descuento
      const subtotalCalculado = (cantidad * precioUnitario) - descuento;

      const detalleTransformado: any = {
        producto_id: parseInt(String(detalle.producto_id)),
        cantidad: cantidad,
        precio_unitario: precioUnitario,
        descuento: descuento,
        subtotal: subtotalCalculado,
        lote: detalle.lote || '',
        fecha_vencimiento: detalle.fecha_vencimiento || null,
      };

      // ✅ Solo incluir id si existe (para detalles existentes)
      if (detalle.id) {
        detalleTransformado.id = detalle.id;
      }

      return detalleTransformado;
    });

    // Recalcular subtotal desde los detalles
    const subtotalCalculado = detallesTransformados.reduce(
      (sum, det) => sum + parseFloat(String(det.subtotal)),
      0
    );

    const transformedData: any = {
      numero: data.numero || undefined,
      fecha: data.fecha,
      numero_factura: data.numero_factura || '',
      subtotal: subtotalCalculado,
      descuento: parseFloat(String(data.descuento || 0)),
      impuesto: parseFloat(String(data.impuesto || 0)),
      total: parseFloat(String(data.total)),
      observaciones: data.observaciones || '',
      proveedor_id: parseInt(String(data.proveedor_id)),
      usuario_id: parseInt(String(data.usuario_id)),
      estado_documento_id: parseInt(String(data.estado_documento_id)),
      moneda_id: parseInt(String(data.moneda_id)),
      tipo_pago_id: data.tipo_pago_id ? parseInt(String(data.tipo_pago_id)) : null,
      almacen_id: data.almacen_id ? parseInt(String(data.almacen_id)) : null,
      detalles: detallesTransformados,
    };

    console.log('🟡 CompraForm::submit() - Datos transformados', {
      endpoint: isEditing ? `/compras/${props.compra?.id}` : '/compras',
      detalles_count: transformedData.detalles.length,
      data_keys: Object.keys(transformedData),
      detalles_enviados: JSON.stringify(transformedData.detalles, null, 2),
    });

    const options = {
      onStart: () => {
        console.log('🚀 CompraForm::submit() - onStart: Iniciando envío');
        loadingToast = NotificationService.loading(
          isEditing
            ? 'Actualizando compra...'
            : 'Guardando compra...'
        );
      },
      onSuccess: () => {
        console.log('✅ CompraForm::submit() - onSuccess: Solicitud exitosa');
        if (loadingToast) {
          NotificationService.dismiss(loadingToast);
        }

        // ✅ NUEVO: Limpiar localStorage después de envío exitoso
        localStorage.removeItem('compra-create-draft');
        console.log('✅ Borrador de compra eliminado del localStorage');

        // El mensaje del backend se manejará via session flash
        NotificationService.success(
          isEditing ? 'Compra actualizada exitosamente' : 'Compra creada exitosamente'
        );
      },
      onError: (errors: Record<string, string | string[]>) => {
        console.error('❌ CompraForm::submit() - onError: Error en respuesta', errors);
        if (loadingToast) {
          NotificationService.dismiss(loadingToast);
        }

        // ✅ Usar función auxiliar para extraer errores de forma legible
        const defaultMsg = isEditing ? 'Error al actualizar la compra' : 'Error al crear la compra';
        const errorMessage = extractErrorMessages(errors, defaultMsg);
        NotificationService.error(errorMessage);
        console.error('Form errors details:', errors);
      },
      onFinish: () => {
        console.log('🏁 CompraForm::submit() - onFinish: Completado');
        if (loadingToast) {
          NotificationService.dismiss(loadingToast);
        }
      },
      // Transformar datos antes de enviar
      // ✅ FIX 2026-03-19: Recalcular esEscenarioEstadoOnly dentro del transform para evitar closure stale
      transform: (data: CompraFormData) => {
        // Recalcular si es escenario estado-only (dentro del transform)
        const esEscenarioEstadoOnly_local = isEditing && props.compra &&
          data.estado_documento_id !== String(props.compra.estado_documento_id) &&
          !hasHeaderChanges() &&
          !hasDetallesChanges();

        console.log('🟡 transform() ejecutándose - esEscenarioEstadoOnly_local:', esEscenarioEstadoOnly_local);

        const transformedData: any = {
          numero: data.numero || undefined,
          fecha: data.fecha,
          numero_factura: data.numero_factura || '',
          subtotal: parseFloat(String(data.subtotal)),
          descuento: parseFloat(String(data.descuento || 0)),
          impuesto: parseFloat(String(data.impuesto || 0)),
          total: parseFloat(String(data.total)),
          observaciones: data.observaciones || '',
          proveedor_id: parseInt(String(data.proveedor_id)),
          usuario_id: parseInt(String(data.usuario_id)),
          estado_documento_id: parseInt(String(data.estado_documento_id)),
          moneda_id: parseInt(String(data.moneda_id)),
          tipo_pago_id: data.tipo_pago_id ? parseInt(String(data.tipo_pago_id)) : null,
          almacen_id: data.almacen_id ? parseInt(String(data.almacen_id)) : null,
        };

        // Escenario 1: Usuario modifica detalles/header → SIEMPRE enviar detalles
        // Escenario 2: Solo cambio de estado → NO enviar detalles
        // ✅ FIX: SIEMPRE enviar detalles en modo edición (no solo en escenario-only)
        if (isEditing) {
          // En modo edición, SIEMPRE incluir detalles
          transformedData.detalles = detallesValidos.map(detalle => ({
            id: detalle.id || undefined,
            producto_id: parseInt(String(detalle.producto_id)),
            cantidad: parseInt(String(detalle.cantidad)),
            precio_unitario: parseFloat(String(detalle.precio_unitario)),
            descuento: parseFloat(String(detalle.descuento || 0)),
            subtotal: parseFloat(String(detalle.subtotal)),
            lote: detalle.lote || '',
            fecha_vencimiento: detalle.fecha_vencimiento || null,
          }));

          console.log('🟢 transform() - Enviando detalles en modo edición', {
            detalles_count: transformedData.detalles.length,
            esEscenarioEstadoOnly: esEscenarioEstadoOnly_local,
          });
        } else {
          console.log('🟢 transform() - Modo creación, enviando detalles');
          transformedData.detalles = detallesValidos.map(detalle => ({
            id: detalle.id || undefined,
            producto_id: parseInt(String(detalle.producto_id)),
            cantidad: parseInt(String(detalle.cantidad)),
            precio_unitario: parseFloat(String(detalle.precio_unitario)),
            descuento: parseFloat(String(detalle.descuento || 0)),
            subtotal: parseFloat(String(detalle.subtotal)),
            lote: detalle.lote || '',
            fecha_vencimiento: detalle.fecha_vencimiento || null,
          }));
        }

        console.log('🟡 transform() - transformedData final:', {
          keys: Object.keys(transformedData),
          detalles_enviados: transformedData.detalles?.length || 0,
        });

        return transformedData;
      },
    };

    console.log('📤 CompraForm::submit() - Preparando envío de datos', {
      endpoint: isEditing ? `/compras/${props.compra?.id}` : '/compras',
      metodo: isEditing ? 'PUT' : 'POST',
      dataKeys: Object.keys(options.transform ? options.transform({} as CompraFormData) : {}),
    });

    if (isEditing && props.compra) {
      console.log(`📤 CompraForm::submit() - Enviando PUT a /compras/${props.compra.id} con detalles`);
      router.put(`/compras/${props.compra.id}`, transformedData, {
        onSuccess: () => {
          console.log('✅ CompraForm::submit() - onSuccess: Solicitud exitosa');
          if (loadingToast) {
            NotificationService.dismiss(loadingToast);
          }
          localStorage.removeItem('compra-create-draft');
          console.log('✅ Borrador de compra eliminado del localStorage');
          NotificationService.success('Compra actualizada exitosamente');
        },
        onError: (errors: Record<string, string | string[]>) => {
          console.error('❌ CompraForm::submit() - onError: Error en respuesta', errors);
          if (loadingToast) {
            NotificationService.dismiss(loadingToast);
          }
          const errorMessage = extractErrorMessages(errors, 'Error al actualizar la compra');
          NotificationService.error(errorMessage);
        },
      });
    } else {
      console.log('📤 CompraForm::submit() - Enviando POST a /compras con detalles');
      router.post('/compras', transformedData, {
        onSuccess: (page: any) => {
          console.log('✅ CompraForm::submit() - onSuccess: Solicitud exitosa');

          if (loadingToast) {
            NotificationService.dismiss(loadingToast);
          }
          localStorage.removeItem('compra-create-draft');
          NotificationService.success('Compra creada exitosamente');

          // ✅ Extraer ID de la compra de la respuesta
          const compraId = page.props?.compra?.id;

          if (compraId) {
            // Guardar datos de la compra y mostrar modal de selección de salida
            setCompraCreada({
              id: compraId,
              numero: page.props?.compra?.numero || `COMP-${compraId}`,
              fecha: page.props?.compra?.fecha || new Date().toISOString().split('T')[0],
            });

            // Vacíos que faltaron para el intercambio: avisar para registrar el préstamo de proveedor
            const faltantes: FaltanteVacio[] = page.props?.faltantes_vacios ?? [];
            if (faltantes.length > 0) {
              setFaltantesVacios({
                compraId,
                proveedorId: Number(page.props?.compra?.proveedor_id),
                numero: page.props?.compra?.numero || `COMP-${compraId}`,
                items: faltantes,
              });
              NotificationService.warning('Faltaron vacíos para esta compra: registra el préstamo de proveedor');
            } else {
              setFaltantesVacios(null);
            }

            // Con canastillas/envases se abre el préstamo de proveedor, igual que en ventas:
            // con los vacíos que faltaron o, si no faltó ninguno, con las cantidades de la compra
            const tienePrestables = (page.props?.compra?.detalles ?? []).some(
              (d: { producto?: { prestables?: unknown[] } }) => (d.producto?.prestables?.length ?? 0) > 0,
            );
            if (tienePrestables) {
              const abierta = abrirPantallaPrestamoProveedorEnNuevaVentana(
                Number(page.props?.compra?.proveedor_id),
                compraId,
                faltantes.map((f) => ({ prestable_id: f.prestable_id, cantidad: f.cantidad, tipo: f.tipo, nombre: f.nombre })),
              );
              if (!abierta) {
                NotificationService.warning('El navegador bloqueó la pestaña del préstamo de proveedor. Permite las ventanas emergentes de este sitio.');
              }
            }

            // Mostrar modal de impresión
            setShowOutputModal(true);
          }
        },
        onError: (errors: Record<string, string | string[]>) => {
          console.error('❌ CompraForm::submit() - onError: Error en respuesta', errors);
          if (loadingToast) {
            NotificationService.dismiss(loadingToast);
          }
          const errorMessage = extractErrorMessages(errors, 'Error al crear la compra');
          NotificationService.error(errorMessage);
        },
      });
    }

    console.log('⏳ CompraForm::submit() - Solicitud enviada, esperando respuesta...');
  };

  const selectedMoneda = props.monedas.find(m => m.id === Number(data.moneda_id));

  // ── Helpers de presentación ─────────────────────────────
  const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
  const LABEL = 'mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300';
  // Mismo lenguaje visual que Crear venta: tarjetas con acento superior de color y barra inferior fija
  const CARD = 'rounded-xl border border-t-2 border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
  const TONO = {
    blue: 'border-t-blue-500 dark:border-t-blue-500',
    indigo: 'border-t-indigo-500 dark:border-t-indigo-500',
  } as const;
  const INPUT =
    'h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/20 dark:disabled:bg-slate-900';
  const INPUT_BARRA =
    'block h-8 w-28 rounded-md border border-slate-200 bg-white px-2.5 text-right font-mono text-sm text-slate-900 tabular-nums outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/20';
  const ERROR = 'mt-1 text-xs text-rose-600 dark:text-rose-400';
  const fmt = (v: number | string | null | undefined) => formatCurrencyWith2Decimals(Number(v || 0), selectedMoneda?.codigo);
  const lineasConProducto = data.detalles.filter((d) => d.producto_id !== '').length;
  const unidadesTotales = data.detalles.reduce((acc, d) => acc + (d.producto_id !== '' ? Number(d.cantidad || 0) : 0), 0);
  const sinPermiso = (!canCreate && !isEditing) || (!canUpdate && isEditing);
  const estadoMayus = (estadoActual || '').toUpperCase();
  const descripcionEstado: Record<string, string> = {
    BORRADOR: 'Compra en desarrollo: puedes editar todos los campos.',
    PENDIENTE: 'Esperando aprobación: puedes pasarla a Aprobado o anularla.',
    APROBADO: 'Compra aprobada y stock registrado. Aún puedes editarla, pasarla a Facturado o anularla.',
    FACTURADO: 'Compra facturada: solo lectura.',
    CANCELADO: 'Compra cancelada: solo lectura.',
    ANULADO: 'Compra anulada: solo lectura.',
  };
  const toneEstado: Record<string, string> = {
    BORRADOR: 'bg-slate-50 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600',
    PENDIENTE: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
    APROBADO: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
    FACTURADO: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30',
    CANCELADO: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
    ANULADO: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
  };

  return (
    <AppLayout breadcrumbs={[
      { title: 'Compras', href: '/compras' },
      { title, href: '#' }
    ]}>
      <Head title={title} />

      <form
        ref={formRef}
        onSubmit={submit}
        onKeyDown={evitarEnvioConEnter}
        className="letra-grande flex min-h-full flex-col gap-4 p-4 md:p-6"
      >
        {/* Campo hidden para moneda_id */}
        <input type="hidden" name="moneda_id" value={data.moneda_id} />

        {faltantesVacios && (
          <div className="rounded-xl border border-amber-300 border-t-2 border-t-amber-500 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                  Faltaron vacíos para la compra {faltantesVacios.numero}
                </p>
                <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
                  No había suficientes envases vacíos para entregar al proveedor. Registra lo que falta como préstamo de proveedor.
                </p>
                <ul className="mt-2 space-y-0.5 text-sm text-amber-900 dark:text-amber-200">
                  {faltantesVacios.items.map((f) => (
                    <li key={f.prestable_id}>
                      <span className="font-semibold tabular-nums">{f.cantidad}</span> {f.nombre}
                      <span className="text-xs text-amber-700 dark:text-amber-400"> (había {Math.max(0, f.vacios_antes)} vacíos)</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    abrirPantallaPrestamoProveedorEnNuevaVentana(
                      faltantesVacios.proveedorId,
                      faltantesVacios.compraId,
                      faltantesVacios.items.map((f) => ({ prestable_id: f.prestable_id, cantidad: f.cantidad, tipo: f.tipo, nombre: f.nombre })),
                    )
                  }
                  className="rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-700"
                >
                  Registrar préstamo de proveedor
                </button>
                <button
                  type="button"
                  onClick={() => setFaltantesVacios(null)}
                  className="rounded-lg border border-amber-300 px-3 py-1.5 text-sm text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:text-amber-300 dark:hover:bg-amber-900/40"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {isDuplicando && (
          <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-100">
            <Copy className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Copia de la compra <strong className="font-mono">{props.compra_duplicar?.origen_numero}</strong>. Revisa proveedor, productos, precios, lotes y fechas antes de guardar. Se guardará como compra nueva con su propio número.
            </p>
          </div>
        )}

        {sinPermiso && (
          <Alert className="rounded-xl border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
            <AlertTitle>Permiso requerido</AlertTitle>
            <AlertDescription>
              No tienes permiso para {isEditing ? 'editar' : 'crear'} compras. Puedes revisar la información pero no podrás guardar cambios.
            </AlertDescription>
          </Alert>
        )}

        {/* Estado actual (solo en edición) */}
        {isEditing && Boolean(estadoActual) && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] dark:border-slate-800 dark:bg-slate-900">
            <span className={EYEBROW}>Estado</span>
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${toneEstado[estadoMayus] ?? toneEstado.BORRADOR}`}>
              {String(estadoActual)}
            </span>
            <span className="text-slate-600 dark:text-slate-400">{descripcionEstado[estadoMayus] ?? ''}</span>
          </div>
        )}

        {/* Proveedor y documento */}
        <section className={`${CARD} ${TONO.blue} relative z-20`}>
          <div className="space-y-3 p-4">
            <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-12">
              <div className="md:col-span-5">
                <InputSearch
                  id="proveedor_search"
                  label="Proveedor"
                  value={proveedorValue}
                  displayValue={proveedorDisplay}
                  onSearch={proveedorSearch.search}
                  onChange={(value, option) => {
                    setData('proveedor_id', value || '');
                    setProveedorValue(value);
                    if (option) {
                      setProveedorDisplay(option.label);
                    } else {
                      setProveedorDisplay('');
                    }
                  }}
                  placeholder="Escribir nombre del proveedor..."
                  emptyText="No se encontraron proveedores"
                  error={errors.proveedor_id || (intentoGuardar && !data.proveedor_id ? 'Selecciona un proveedor' : undefined)}
                  disabled={soloLectura}
                  isSelected={!!proveedorValue}
                  required={true}
                  allowScanner={false}
                  showCreateButton={true}
                  onCreateClick={handleCreateProveedor}
                  createButtonText="Crear Proveedor"
                  showCreateIconButton={true}
                  createIconButtonTitle="Crear nuevo proveedor"
                  atajo="F4"
                  onConfirmar={irABuscadorProductos}
                  compact={true}
                  className="w-full"
                />
              </div>

              <div className="md:col-span-3">
                <SearchSelect
                  id="tipo_pago_id"
                  atajo="F8"
                  label="Tipo de pago"
                  disabled={soloLectura}
                  value={data.tipo_pago_id}
                  options={tipoPagoOptions}
                  onChange={(value: any) => setData('tipo_pago_id', value || '')}
                  placeholder="Seleccionar tipo de pago"
                  emptyText="No se encontraron tipos de pago"
                  searchPlaceholder="Buscar tipo de pago..."
                  error={errors.tipo_pago_id || (intentoGuardar && !data.tipo_pago_id ? 'Selecciona el tipo de pago' : undefined)}
                />
              </div>

              <div className="md:col-span-2">
                <SearchSelect
                  id="almacen_id"
                  label="Almacén"
                  required
                  disabled={soloLectura}
                  value={data.almacen_id}
                  options={almacenOptions}
                  onChange={(value: any) => setData('almacen_id', value || '')}
                  placeholder="Seleccionar almacén"
                  emptyText="No se encontraron almacenes"
                  searchPlaceholder="Buscar almacén..."
                  error={errors.almacen_id || (intentoGuardar && !data.almacen_id ? 'Selecciona un almacén' : undefined)}
                />
              </div>

              <div className="md:col-span-2">
                <SearchSelect
                  id="estado_documento_id"
                  label="Estado"
                  required
                  disabled={soloLectura}
                  value={data.estado_documento_id}
                  options={estadoOptions}
                  onChange={(value: any) => setData('estado_documento_id', value || '')}
                  placeholder="Seleccionar estado"
                  emptyText="No se encontraron estados"
                  searchPlaceholder="Buscar estado..."
                  error={errors.estado_documento_id}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              {/* Número solo en edición */}
              {isEditing && (
                <div className="md:col-span-2">
                  <label htmlFor="numero" className={LABEL}>Número</label>
                  <input
                    id="numero"
                    type="text"
                    className={`${INPUT} font-mono`}
                    value={data.numero || ''}
                    disabled={soloLectura}
                    onChange={e => setData('numero', (e.target as HTMLInputElement).value)}
                    placeholder="Ej: COMP-001"
                  />
                  {errors.numero && <p className={ERROR}>{errors.numero}</p>}
                </div>
              )}

              <div className="md:col-span-2">
                <label htmlFor="fecha" className={LABEL}>
                  Fecha <span className="text-rose-500">*</span>
                </label>
                <input
                  id="fecha"
                  type="date"
                  disabled={soloLectura}
                  className={INPUT}
                  value={data.fecha}
                  onChange={e => setData('fecha', e.target.value)}
                />
                {errors.fecha && <p className={ERROR}>{errors.fecha}</p>}
                {!errors.fecha && intentoGuardar && !data.fecha && <p className={ERROR}>Ingresa la fecha</p>}
              </div>

              <div className="md:col-span-3">
                <label htmlFor="numero_factura" className={LABEL}>
                  N° de recibo / factura <span className="font-normal text-slate-400">(opcional)</span>
                </label>
                <input
                  id="numero_factura"
                  type="text"
                  disabled={soloLectura}
                  className={`${INPUT} font-mono`}
                  value={data.numero_factura}
                  onChange={e => setData('numero_factura', e.target.value)}
                  placeholder="Del proveedor"
                />
                {errors.numero_factura && <p className={ERROR}>{errors.numero_factura}</p>}
              </div>

              <div className={isEditing ? 'md:col-span-5' : 'md:col-span-7'}>
                <label htmlFor="observaciones" className={LABEL}>
                  Observaciones <span className="font-normal text-slate-400">(opcional)</span>
                </label>
                <input
                  id="observaciones"
                  type="text"
                  disabled={soloLectura}
                  className={INPUT}
                  value={data.observaciones}
                  onChange={e => setData('observaciones', e.target.value)}
                  placeholder="Notas internas de la compra"
                />
                {errors.observaciones && <p className={ERROR}>{errors.observaciones}</p>}
              </div>
            </div>
          </div>
        </section>

        {/* Productos */}
        <section className={`${CARD} ${TONO.indigo} relative z-10`}>
          <div className="p-2">
          <ProductosTable
            tipo="compra" // ✅ NUEVO: Indicar que es una compra (no filtrar por stock)
            productos={props.productos.map(p => ({
              id: p.id,
              nombre: p.nombre,
              codigo: p.codigo ?? undefined, // ✅ Convertir null a undefined
              codigo_barras: p.codigo_barras ?? undefined,
              precio_venta: p.precio_venta as number | undefined,
              precio_compra: p.precio_compra as number | undefined
            }))}
            detalles={data.detalles}
            // ✅ FIX 2026-03-19: Solo lectura en FACTURADO+, editable en BORRADOR y APROBADO
            readOnly={soloLectura}
            onAddProduct={(producto) => {
              // Adaptar la función para agregar producto
              const precioCompra = Number(producto.precio_compra) || 0; // ✅ Cast a number
              const precioCosto = Number(producto.precio_costo) || 0; // ✅ Cast a number
              const newDetalle: DetalleForm = {
                producto_id: producto.id,
                cantidad: 1,
                precio_unitario: precioCompra,
                descuento: 0,
                subtotal: precioCompra,
                lote: '',
                fecha_vencimiento: '',
                precio_costo: precioCosto, // ✅ NUEVO: Precio de costo desde API
                unidad_medida_id: producto.unidad_medida_id, // ✨ NUEVO: Para mostrar unidad como referencia
                unidad_medida_nombre: producto.unidad_medida_nombre, // ✨ NUEVO: Nombre de unidad para referencia
                es_fraccionado: producto.es_fraccionado || false, // ✨ NUEVO: Indicador de producto fraccionado
                conversiones: producto.conversiones || [], // ✨ NUEVO: Conversiones para calcular precio/unidad como referencia
                producto: { // ✅ NUEVO: Guardar objeto completo del producto con stock
                  id: producto.id,
                  nombre: producto.nombre,
                  codigo: producto.codigo,
                  sku: typeof producto.sku === 'string' ? producto.sku : undefined,
                  imagen: producto.imagen ?? null,
                  codigo_barras: producto.codigo_barras,
                  precio_costo: precioCosto,
                  es_fraccionado: producto.es_fraccionado || false,
                  // ✅ CORREGIDO: Incluir stock para mostrar disponibilidad
                  stock: (producto as any).stock || 0,
                  stock_disponible: (producto as any).stock_disponible || 0,
                  stock_disponible_calc: (producto as any).stock_disponible_calc || 0,
                  stock_total: (producto as any).stock_total || 0,
                  stock_total_calc: (producto as any).stock_total_calc || 0,
                  stock_reservado: (producto as any).stock_reservado || 0,
                  // ✅ Otros campos necesarios
                  unidad_medida_id: producto.unidad_medida_id,
                  unidad_medida_nombre: producto.unidad_medida_nombre,
                  es_combo: (producto as any).es_combo || false,
                  capacidad: (producto as any).capacidad || null,
                  // ✅ NUEVO: Agregar marca, unidad y precios para mostrar en tabla
                  marca: (producto as any).marca || null,
                  categoria: (producto as any).categoria || null,
                  unidad: (producto as any).unidad || null,
                  precios: (producto as any).precios || []
                }
              };
              // ✅ NUEVO: Agregar producto al PRINCIPIO de la lista (no al final)
              const newDetalles = [newDetalle, ...data.detalles];
              setData('detalles', newDetalles);
            }}
            onUpdateDetail={(index, field, value) => {
              updateDetalle(index, field as keyof DetalleForm, value);
            }}
            onRemoveDetail={(index) => {
              removeRow(index);
            }}
            onTotalsChange={() => {
              // Los totales se recalculan automáticamente por el useEffect
            }}
            errors={errors}
            showLoteFields={true}
          />
          {intentoGuardar && data.detalles.filter((d) => d.producto_id !== '').length === 0 && (
            <p className="mt-2 text-sm text-red-600 dark:text-red-400">Agrega al menos un producto para guardar la compra.</p>
          )}
          </div>
        </section>

        {/* Barra de acciones fija */}
        <div className="sticky bottom-0 z-30 -mx-4 -mb-4 mt-auto border-t-2 border-t-blue-500 bg-white/95 px-4 py-3 backdrop-blur md:-mx-6 md:-mb-6 md:px-6 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div className="flex flex-wrap items-end gap-x-5 gap-y-2 text-xs">
              <div>
                <div className={EYEBROW}>Productos</div>
                <div className="font-mono text-sm leading-8 font-semibold text-indigo-700 tabular-nums dark:text-indigo-300">{lineasConProducto}</div>
              </div>
              <div className="hidden sm:block">
                <div className={EYEBROW}>Unidades</div>
                <div className="font-mono text-sm leading-8 font-semibold text-violet-700 tabular-nums dark:text-violet-300">{unidadesTotales.toLocaleString('es-BO')}</div>
              </div>
              <div className="hidden sm:block">
                <div className={EYEBROW}>Subtotal</div>
                <div className="font-mono text-sm leading-8 font-medium text-slate-700 tabular-nums dark:text-slate-300">{fmt(formatearNumero(data.subtotal))}</div>
              </div>
              <div>
                <label htmlFor="descuento_compra" className={`${EYEBROW} block`}>Descuento</label>
                <input
                  id="descuento_compra"
                  type="text"
                  inputMode="decimal"
                  disabled={soloLectura}
                  className={`${INPUT_BARRA} ${Number(data.descuento) > 0 ? 'text-amber-700 dark:text-amber-300' : ''}`}
                  placeholder="0.00"
                  value={formatearNumero(data.descuento)}
                  onChange={e => {
                    // ✅ Solo permitir números decimales positivos
                    const valor = e.target.value;
                    if (valor === '' || /^\d*\.?\d*$/.test(valor)) {
                      const num = valor === '' ? 0 : parseFloat(valor);
                      if (num >= 0) {
                        setData('descuento', num);
                      }
                    }
                  }}
                />
              </div>
              <div className="border-l border-slate-200 pl-5 dark:border-slate-800">
                <div className={EYEBROW}>Total</div>
                <div className="font-mono text-lg leading-8 font-bold text-blue-700 tabular-nums dark:text-blue-300">{fmt(formatearNumero(data.total))}</div>
              </div>
            </div>

            <div className="ml-auto flex items-center gap-2">
              {/* Asignar lotes cuando la compra está APROBADA */}
              {isEditing && estadoMayus === 'APROBADO' && (
                <Link
                  href={route('compras.editar-lotes', props.compra?.id)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-indigo-200 bg-white px-3 text-sm font-medium text-indigo-700 transition hover:bg-indigo-50 dark:border-indigo-900 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-indigo-950/40"
                >
                  <Layers className="h-4 w-4" />
                  <span className="hidden sm:inline">Asignar lotes</span>
                </Link>
              )}
              {!isEditing && (
                <button
                  type="button"
                  onClick={clearDraft}
                  title="Descartar el borrador guardado en este navegador"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Eraser className="h-4 w-4" />
                  <span className="hidden sm:inline">Limpiar borrador</span>
                </button>
              )}
              <Link
                href="/compras"
                className="inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </Link>
              <button
                type="submit"
                title="Guardar (F9)"
                disabled={sinPermiso || processing}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-4 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-400"
              >
                {processing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Guardando…
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    {isEditing ? 'Actualizar compra' : 'Crear compra'}
                    <KbdBoton>F9</KbdBoton>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Modal para crear proveedor */}
      <ModalCrearProveedor
        isOpen={showCreateProveedorModal}
        onClose={() => {
          setShowCreateProveedorModal(false);
          irACampo('proveedor_search', 300);
        }}
        onProveedorCreated={handleProveedorCreated}
        searchQuery={proveedorSearchQuery}
      />

      {/* Modal para seleccionar salida de impresión */}
      {compraCreada && (
        <OutputSelectionModal
          isOpen={showOutputModal}
          onClose={() => {
            setShowOutputModal(false);
            setCompraCreada(null);
          }}
          documentoId={compraCreada.id}
          tipoDocumento="compra"
          documentoInfo={{
            numero: compraCreada.numero,
            fecha: compraCreada.fecha,
          }}
        />
      )}
    </AppLayout>
  );
}
