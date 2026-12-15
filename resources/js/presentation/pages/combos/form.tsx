import { useState, useMemo, useCallback, useEffect } from 'react';
import { useForm } from '@inertiajs/react';
import { toast } from 'react-toastify';
import AppLayout from '@/layouts/app-layout';
import { Button } from '@/presentation/components/ui/button';
import { Label } from '@/presentation/components/ui/label';
import { Textarea } from '@/presentation/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/presentation/components/ui/tooltip';
import { AlertTriangle, ArrowLeft, CheckCircle2, Circle, ExternalLink, Layers, Loader2, Minus, Package, Plus, Save, Search, Shuffle, Trash2, X } from 'lucide-react';
import { Head, Link } from '@inertiajs/react';
import * as routes from '@/routes/combos';

interface Producto {
  id: number;
  nombre: string;
  sku: string;
  stock_disponible?: number;
  precio_venta: number;
  precios: Array<{
    id: number;
    tipo_precio_id: number;
    nombre: string;
    precio: number;
    tipoPrecio: {
      id: number;
      nombre: string;
      codigo: string;
    };
  }>;
  tipo_precio_id_recomendado?: number;
}

interface ComboItem {
  producto_id: number;
  producto_nombre?: string;
  producto_sku?: string;
  cantidad: number;
  precio_unitario: number;
  tipo_precio_id?: number;
  tipo_precio_nombre?: string;
  es_obligatorio?: boolean;
  grupo_opcional?: string | null;
  stock_disponible?: number;
  stock_total?: number;
  precios?: Array<{
    id: number;
    tipo_precio_id: number;
    nombre: string;
    precio: number;
    tipoPrecio: {
      id: number;
      nombre: string;
      codigo: string;
    };
  }>;
}

interface GrupoOpcional {
  nombre_grupo: string;
  cantidad_a_llevar: number;
  precio_grupo: number;
  productos: number[];
  productos_detalle?: Array<{
    producto_id: number;
    producto_nombre: string;
    producto_sku: string;
  }>;
}

interface TipoPrecio {
  id: number;
  nombre: string;
  codigo: string;
}

interface Combo {
  id: number;
  nombre: string;
  descripcion?: string;
  precio_venta: number;
  activo: boolean;
  items: ComboItem[];
}

interface FormProps {
  combo?: Combo;
  tipos_precio: TipoPrecio[];
  almacen_principal_id: number;
}

const formatBs = (valor: number): string =>
  `Bs ${valor.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ComboForm({ combo, tipos_precio, almacen_principal_id }: FormProps) {
  const isEditing = !!combo;
  const [items, setItems] = useState<ComboItem[]>(
    combo?.items?.map(item => ({
      ...item,
      cantidad: parseFloat(item.cantidad.toString()),
      precio_unitario: parseFloat(item.precio_unitario.toString()),
    })) || []
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Producto[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [cantidadALlevar, setCantidadALlevar] = useState(2);
  const [precioGrupo, setPrecioGrupo] = useState(0);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [stockData, setStockData] = useState<Record<number, { stock_disponible: number; stock_total: number }>>({});

  // Función para normalizar items y asegurar que todos los números sean tipo number
  const normalizeItems = useCallback((itemsToNormalize: ComboItem[]) => {
    return itemsToNormalize.map(item => ({
      ...item,
      cantidad: parseFloat(item.cantidad.toString()),
      precio_unitario: parseFloat(item.precio_unitario.toString()),
    }));
  }, []);

  // Fetch stock data for all products in the combo
  const fetchStockForItems = useCallback(async (comboItems: ComboItem[], signal?: AbortSignal) => {
    if (comboItems.length === 0) return;

    try {
      const productIds = comboItems.map(item => item.producto_id);
      const response = await fetch('/api/productos/stock/multiples', {
        method: 'POST',
        credentials: 'same-origin',
        signal,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
        },
        body: JSON.stringify({ producto_ids: productIds, almacen_id: almacen_principal_id }),
      });

      if (response.ok) {
        // La API responde { success, total, stocks: [...] }
        const { stocks } = await response.json();
        const stockMap: Record<number, { stock_disponible: number; stock_total: number }> = {};

        if (Array.isArray(stocks)) {
          stocks.forEach((result: any) => {
            stockMap[result.producto_id] = {
              stock_disponible: result.stock_disponible || 0,
              stock_total: result.stock_total || 0,
            };
          });
        }

        setStockData(stockMap);
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        console.error('Error fetching stock data:', error);
      }
    }
  }, [almacen_principal_id]);

  const { data, setData, post, put, processing, errors } = useForm({
    sku: combo?.sku || '',
    nombre: combo?.nombre || '',
    descripcion: combo?.descripcion || '',
    precio_venta: combo?.precio_venta || 0,
    items: normalizeItems(items),
    grupo_opcional: null,
  });

  const productosOpcionales = items.filter(item => !item.es_obligatorio);

  // Cargar datos del grupo opcional cuando se abre un combo existente (edición)
  useEffect(() => {
    if (isEditing && combo?.grupo_opcional) {
      setCantidadALlevar(combo.grupo_opcional.cantidad_a_llevar || 2);
      setPrecioGrupo(combo.grupo_opcional.precio_grupo || 0);
    }
  }, [isEditing, combo?.grupo_opcional]);

  // El stock se consulta al abrir y cuando cambia la lista de productos, no al editar cantidades o precios
  const productosConsultados = [...new Set(items.map(item => Number(item.producto_id)))].sort((a, b) => a - b).join(',');

  useEffect(() => {
    const peticion = new AbortController();
    fetchStockForItems(items, peticion.signal);
    // Si la lista vuelve a cambiar, se cancela esta consulta para que no pise a la siguiente
    return () => peticion.abort();
  }, [productosConsultados]);

  // Actualizar grupo_opcional cuando cambien los items, SKU o configuración del grupo
  useEffect(() => {
    const grupoOpcionalData = productosOpcionales.length > 0 ? {
      nombre_grupo: data.sku,
      cantidad_a_llevar: cantidadALlevar,
      precio_grupo: precioGrupo,
      productos: productosOpcionales.map(p => p.producto_id),
    } : null;

    setData('grupo_opcional', grupoOpcionalData);
  }, [productosOpcionales.length, data.sku, cantidadALlevar, precioGrupo, items]);

  // Buscar productos
  const handleSearch = useCallback(async (query: string) => {
    setSearchQuery(query);
    if (query.trim().length < 2) {
      setSearchResults([]);
      setShowResults(false);
      return;
    }

    setLoadingSearch(true);
    try {
      const response = await fetch(`/api/productos/buscar?q=${encodeURIComponent(query)}`);
      const data = await response.json();
      const results = data.data || [];
      setSearchResults(results);
      setShowResults(true);

      // Si hay exactamente 1 resultado, agregarlo directo a la tabla
      if (results.length === 1) {
        handleSelectProducto(results[0]);
      }
    } catch (error) {
      console.error('Error searching products:', error);
      setSearchResults([]);
    } finally {
      setLoadingSearch(false);
    }
  }, [items]);

  const handleSelectProducto = (producto: Producto) => {
    // Verificar que el producto no esté ya en el combo
    if (items.some(item => item.producto_id === producto.id)) {
      toast.info(`${producto.nombre} ya está en el combo`);
      return;
    }

    // Agregar directamente a la tabla
    const newComboItem: ComboItem = {
      producto_id: producto.id,
      producto_nombre: producto.nombre,
      producto_sku: producto.sku,
      cantidad: 1,
      precio_unitario: producto.precio_venta || 0,
      tipo_precio_id: producto.tipo_precio_id_recomendado,
      tipo_precio_nombre: producto.precios?.find(
        p => p.tipo_precio_id === producto.tipo_precio_id_recomendado
      )?.tipoPrecio?.nombre,
      es_obligatorio: true,
      grupo_opcional: null,
      precios: producto.precios,
    };

    const updatedItems = [...items, newComboItem];
    setItems(updatedItems);
    setData('items', normalizeItems(updatedItems));

    // Limpiar la búsqueda
    setSearchQuery('');
    setShowResults(false);
    setSearchResults([]);
  };

  // Búsqueda mientras se escribe (sin agregar sola): Enter o clic eligen
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setShowResults(false);
      return;
    }
    const peticion = new AbortController();
    const t = setTimeout(async () => {
      setLoadingSearch(true);
      try {
        const r = await fetch(`/api/productos/buscar?q=${encodeURIComponent(q)}`, { signal: peticion.signal });
        const json = await r.json();
        setSearchResults(json.data || []);
        setShowResults(true);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setSearchResults([]);
      } finally {
        setLoadingSearch(false);
      }
    }, 300);
    return () => {
      clearTimeout(t);
      peticion.abort();
    };
  }, [searchQuery]);

  // Ctrl/⌘ + S guarda
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        (document.getElementById('combo-form') as HTMLFormElement | null)?.requestSubmit();
      }
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, []);

  const handleRemoveItem = (productoId: number) => {
    const updatedItems = items.filter(item => item.producto_id !== productoId);
    setItems(updatedItems);
    setData('items', normalizeItems(updatedItems));
  };

  const handleUpdateTipoPrecio = (productoId: number, tipoPrecioId: number | undefined) => {
    const updatedItems = items.map(item => {
      if (item.producto_id === productoId) {
        // Buscar el precio para este tipo de precio en el array precios del producto
        const precioParaTipo = item.precios?.find(p => p.tipo_precio_id === tipoPrecioId)?.precio;
        const tipoPrecio = tipos_precio.find(tp => tp.id === tipoPrecioId);
        return {
          ...item,
          tipo_precio_id: tipoPrecioId,
          tipo_precio_nombre: tipoPrecio?.nombre,
          precio_unitario: precioParaTipo !== undefined ? parseFloat(precioParaTipo.toString()) : parseFloat(item.precio_unitario.toString()),
        };
      }
      return item;
    });
    setItems(updatedItems);
    setData('items', normalizeItems(updatedItems));
  };

  const handleUpdateCantidad = (productoId: number, nuevaCantidad: number) => {
    const updatedItems = items.map(item => {
      if (item.producto_id === productoId) {
        return {
          ...item,
          cantidad: nuevaCantidad,
        };
      }
      return item;
    });
    setItems(updatedItems);
    setData('items', normalizeItems(updatedItems));
  };

  const handleUpdatePrecioUnitario = (productoId: number, nuevoPrecio: number) => {
    const updatedItems = items.map(item => {
      if (item.producto_id === productoId) {
        return {
          ...item,
          precio_unitario: nuevoPrecio,
        };
      }
      return item;
    });
    setItems(updatedItems);
    setData('items', normalizeItems(updatedItems));
  };

  const handleUpdateEsObligatorio = (productoId: number, esObligatorio: boolean) => {
    const updatedItems = items.map(item => {
      if (item.producto_id === productoId) {
        return {
          ...item,
          es_obligatorio: esObligatorio,
          grupo_opcional: null,
        };
      }
      return item;
    });
    setItems(updatedItems);
    setData('items', normalizeItems(updatedItems));
  };

  const totalCosto = useMemo(() => {
    // Sumar SOLO costo de productos obligatorios
    const costoObligatorios = items.reduce((sum, item) => {
      const esObligatorio = item.es_obligatorio !== false;
      const cantidad = parseFloat(item.cantidad.toString());
      const precio = parseFloat(item.precio_unitario.toString());

      if (esObligatorio && cantidad > 0) {
        return sum + precio * cantidad;
      }
      return sum;
    }, 0);

    // Sumar costo del grupo opcional: cantidad_a_llevar × precio_grupo
    const costoGrupo = productosOpcionales.length > 0
      ? cantidadALlevar * precioGrupo
      : 0;

    return costoObligatorios + costoGrupo;
  }, [items, productosOpcionales.length, cantidadALlevar, precioGrupo]);

  // Cuántos combos alcanza a cubrir un componente (null si todavía no se conoce su stock o no tiene cantidad)
  const combosQueAlcanza = (item: ComboItem): number | null => {
    const stock = stockData[item.producto_id]?.stock_disponible ?? item.stock_disponible;
    const cantidad = parseFloat(item.cantidad.toString());
    return stock === undefined || !(cantidad > 0) ? null : Math.floor(stock / cantidad);
  };

  // Máximo de combos según los obligatorios: los opcionales no limitan (igual que ComboStockService)
  const alcancesObligatorios = items
    .filter(item => item.es_obligatorio !== false)
    .map(combosQueAlcanza)
    .filter((alcance): alcance is number => alcance !== null);
  const capacidadCombo = alcancesObligatorios.length > 0 ? Math.min(...alcancesObligatorios) : null;

  // Auto-actualizar precio_venta con el totalCosto cuando items o grupo cambian
  // Solo si precio_venta es 0 o es igual al anterior totalCosto
  // Parten de los valores cargados: abrir un combo no debe cambiar su precio
  const [previousTotalCosto, setPreviousTotalCosto] = useState(totalCosto);
  const [previousItemsLength, setPreviousItemsLength] = useState(items.length);
  const [previousProductosOpcionalesLength, setPreviousProductosOpcionalesLength] = useState(productosOpcionales.length);

  useEffect(() => {
    const currentPrecioVenta = parseFloat(data.precio_venta.toString());

    // Detectar si se eliminó un producto (items.length disminuyó)
    const itemsWereRemoved = items.length < previousItemsLength;
    // Detectar si cambió la cantidad de opcionales (obligatorio → opcional o viceversa)
    const opcionalStatusChanged = productosOpcionales.length !== previousProductosOpcionalesLength;

    if (items.length > 0 || productosOpcionales.length > 0) {
      // Actualizar si:
      // 1. Es la primera vez (precio_venta === 0)
      // 2. El precio actual es igual al costo anterior (cambio manual no detectado)
      // 3. Se eliminó un producto (itemsWereRemoved)
      // 4. Cambió de obligatorio a opcional o viceversa (opcionalStatusChanged)
      if (currentPrecioVenta === 0 || Math.abs(currentPrecioVenta - previousTotalCosto) < 0.01 || itemsWereRemoved || opcionalStatusChanged) {
        setData('precio_venta', totalCosto);
      }
    }

    setPreviousTotalCosto(totalCosto);
    setPreviousItemsLength(items.length);
    setPreviousProductosOpcionalesLength(productosOpcionales.length);
  }, [totalCosto, items.length, productosOpcionales.length]);

  // Mostrar toasts para errores
  useEffect(() => {
    if (Object.keys(errors).length > 0) {
      Object.entries(errors).forEach(([field, message]) => {
        if (typeof message === 'string') {
          toast.error(message, {
            position: 'top-right',
            autoClose: 4000,
          });
        }
      });
    }
  }, [errors]);

  const margen = useMemo(() => {
    if (!data.precio_venta || totalCosto === 0) return 0;
    return ((parseFloat(data.precio_venta.toString()) - totalCosto) / totalCosto) * 100;
  }, [data.precio_venta, totalCosto]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (items.length === 0) {
      toast.error('Debes agregar al menos un producto al combo', {
        position: 'top-right',
        autoClose: 4000,
      });
      return;
    }

    const formData = {
      ...data,
      items,
    };

    if (isEditing) {
      put(routes.update(combo.id).url, {
        data: formData,
        onSuccess: () => {
          toast.success('Combo actualizado exitosamente', {
            position: 'top-right',
            autoClose: 3000,
          });
        },
      });
    } else {
      post(routes.store().url, {
        data: formData,
        onSuccess: () => {
          toast.success('Combo creado exitosamente', {
            position: 'top-right',
            autoClose: 3000,
          });
        },
      });
    }
  };

  const precioVenta = parseFloat(String(data.precio_venta)) || 0;
  const limitante = items.find((it) => it.es_obligatorio !== false && combosQueAlcanza(it) !== null && combosQueAlcanza(it) === capacidadCombo);
  const costoGrupo = productosOpcionales.length > 0 ? cantidadALlevar * precioGrupo : 0;
  const pendientes = [
    { ok: !!data.sku.trim(), texto: 'SKU' },
    { ok: !!data.nombre.trim(), texto: 'Nombre' },
    { ok: items.length > 0, texto: 'Al menos un componente' },
    { ok: precioVenta > 0, texto: 'Precio de venta' },
  ];
  const INPUT_CLS =
    'h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white';
  const errorCls = (campo: keyof typeof errors) => (errors[campo] ? 'border-red-400 ring-2 ring-red-500/10' : '');

  return (
    <AppLayout
      breadcrumbs={[
        { title: 'Combos', href: routes.index().url },
        { title: isEditing ? 'Editar' : 'Nuevo', href: '#' },
      ]}
    >
      <Head title={isEditing ? `Editar combo · ${combo?.nombre ?? ''}` : 'Nuevo combo'} />
      <form id="combo-form" onSubmit={handleSubmit} className="space-y-3 p-3 sm:p-4">
        {/* Barra fija: top-12 para quedar bajo el encabezado de la app */}
        <header className="sticky top-12 z-30 -mx-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-3 py-2.5 backdrop-blur sm:-mx-4 sm:px-4 dark:border-slate-800 dark:bg-slate-950/90">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href={routes.index().url}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              title="Volver a combos"
              aria-label="Volver a combos"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-sm">
              <Layers className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h1 className="max-w-[22rem] truncate text-base font-semibold text-slate-900 dark:text-white" title={data.nombre}>
                {data.nombre || (isEditing ? 'Combo sin nombre' : 'Nuevo combo')}
              </h1>
              {isEditing && combo?.id ? (
                <span className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-slate-400">#{combo.id}</span>
                  <Link href={`/productos/${combo.id}`} className="inline-flex items-center gap-0.5 text-blue-600 hover:underline dark:text-blue-400">
                    Ver ficha <ExternalLink className="h-3 w-3" />
                  </Link>
                </span>
              ) : (
                <p className="text-xs text-slate-500">Sin guardar</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild type="button" variant="ghost" size="sm">
              <Link href={routes.index().url}>Cancelar</Link>
            </Button>
            <Button type="submit" size="sm" disabled={processing} className="bg-blue-600 text-white hover:bg-blue-700" title="Guardar (Ctrl + S)">
              {processing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
              {isEditing ? 'Guardar cambios' : 'Crear combo'}
            </Button>
          </div>
        </header>

        <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
          <div className="min-w-0 space-y-4">
            {/* Datos del combo */}
            <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 px-5 py-3 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Datos del combo</h2>
                <p className="text-xs text-slate-500">Así aparece en la app, en las proformas y en las ventas.</p>
              </div>
              <div className="grid gap-4 p-5 sm:grid-cols-[12rem_1fr]">
                <div className="grid gap-1.5">
                  <Label htmlFor="sku">SKU *</Label>
                  <input
                    id="sku"
                    value={data.sku}
                    onChange={(e) => setData('sku', e.target.value.toUpperCase())}
                    placeholder="Ej.: CMG3P"
                    className={`${INPUT_CLS} font-mono ${errorCls('sku')}`}
                  />
                  {errors.sku && <p className="text-xs text-red-600 dark:text-red-400">{errors.sku}</p>}
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="nombre">Nombre *</Label>
                  <input
                    id="nombre"
                    value={data.nombre}
                    onChange={(e) => setData('nombre', e.target.value)}
                    placeholder="Ej.: Combo Maltín + Guaraná 3L"
                    className={`${INPUT_CLS} ${errorCls('nombre')}`}
                  />
                  {errors.nombre && <p className="text-xs text-red-600 dark:text-red-400">{errors.nombre}</p>}
                </div>
                <div className="grid gap-1.5 sm:col-span-2">
                  <Label htmlFor="descripcion">Descripción</Label>
                  <Textarea
                    id="descripcion"
                    value={data.descripcion}
                    onChange={(e) => setData('descripcion', e.target.value)}
                    placeholder="Opcional: qué incluye o para qué ocasión es"
                    rows={2}
                    className={errorCls('descripcion')}
                  />
                  {errors.descripcion && <p className="text-xs text-red-600 dark:text-red-400">{errors.descripcion}</p>}
                </div>
              </div>
            </section>

            {/* Componentes */}
            <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 px-5 py-3 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Componentes{' '}
                  <span className="ml-1 rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{items.length}</span>
                </h2>
                <p className="text-xs text-slate-500">El stock es del almacén principal. Los opcionales no limitan cuántos combos se arman.</p>
              </div>

              {/* Buscador */}
              <div className="relative border-b border-slate-100 p-3 dark:border-slate-800">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="buscar_producto"
                    type="text"
                    placeholder="Agregar producto: escribe nombre, SKU o ID (Enter agrega si hay uno solo)"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (searchResults.length === 1) handleSelectProducto(searchResults[0]);
                        else handleSearch(searchQuery);
                      } else if (e.key === 'Escape') {
                        setShowResults(false);
                      }
                    }}
                    onFocus={() => searchQuery.length >= 2 && setShowResults(true)}
                    className={`${INPUT_CLS} h-10 pr-9 pl-9`}
                    autoComplete="off"
                  />
                  {loadingSearch ? (
                    <Loader2 className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />
                  ) : (
                    searchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setShowResults(false);
                          setSearchResults([]);
                        }}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                        aria-label="Limpiar búsqueda"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )
                  )}
                </div>

                {showResults && (
                  <div className="absolute inset-x-3 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                    {loadingSearch && searchResults.length === 0 ? (
                      <p className="p-3 text-center text-sm text-slate-500">Buscando…</p>
                    ) : searchResults.length > 0 ? (
                      searchResults.map((producto) => {
                        const yaEsta = items.some((it) => it.producto_id === producto.id);
                        return (
                          <button
                            key={producto.id}
                            type="button"
                            disabled={yaEsta}
                            onClick={() => handleSelectProducto(producto)}
                            className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2 text-left last:border-b-0 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:hover:bg-slate-800"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{producto.nombre}</span>
                              <span className="font-mono text-[11px] text-slate-400">
                                {producto.sku} · #{producto.id}
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-2">
                              {producto.stock_disponible !== undefined && (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                    producto.stock_disponible > 0
                                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                      : 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                                  }`}
                                >
                                  {producto.stock_disponible} disp.
                                </span>
                              )}
                              {yaEsta ? <span className="text-[11px] text-slate-400">Ya agregado</span> : <Plus className="h-4 w-4 text-blue-600" />}
                            </span>
                          </button>
                        );
                      })
                    ) : (
                      <p className="p-3 text-center text-sm text-slate-500">No se encontraron productos con “{searchQuery}”</p>
                    )}
                  </div>
                )}
              </div>

              {items.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-12 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 dark:bg-violet-500/10">
                    <Package className="h-6 w-6 text-violet-500" />
                  </span>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Todavía no hay componentes</p>
                  <p className="max-w-sm text-xs text-slate-500">
                    Busca arriba los productos que forman el combo. Luego ajusta cuántas unidades lleva cada uno y su precio.
                  </p>
                  <button
                    type="button"
                    onClick={() => document.getElementById('buscar_producto')?.focus()}
                    className="mt-1 text-xs font-medium text-blue-600 hover:underline"
                  >
                    Empezar a buscar
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[860px] text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-800/40">
                      <tr className="text-left text-[11px] tracking-wide text-slate-500 uppercase">
                        <th className="py-2 pr-3 pl-5 font-medium">Producto</th>
                        <th className="px-3 py-2 text-center font-medium">Stock → alcanza</th>
                        <th className="px-3 py-2 text-center font-medium">Cantidad</th>
                        <th className="px-3 py-2 font-medium">Tipo de precio</th>
                        <th className="px-3 py-2 text-right font-medium">Precio unit.</th>
                        <th className="px-3 py-2 text-right font-medium">Subtotal</th>
                        <th className="px-3 py-2 text-center font-medium">Va siempre</th>
                        <th className="w-10 px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {items.map((item) => {
                        const esObligatorio = item.es_obligatorio !== false;
                        const cantidad = parseFloat(item.cantidad.toString());
                        const sumaACosto = esObligatorio && cantidad > 0;
                        const alcance = combosQueAlcanza(item);
                        const limita = esObligatorio && alcance !== null && alcance === capacidadCombo;
                        const stockDisponible = stockData[item.producto_id]?.stock_disponible ?? item.stock_disponible;
                        return (
                          <tr
                            key={item.producto_id}
                            className={`border-l-[3px] ${
                              limita
                                ? 'border-l-amber-400 bg-amber-50/50 dark:bg-amber-500/5'
                                : !esObligatorio
                                  ? 'border-l-sky-400 bg-sky-50/40 dark:bg-sky-500/5'
                                  : 'border-l-transparent'
                            }`}
                          >
                            <td className="py-2 pr-3 pl-5">
                              <p className="max-w-[240px] truncate font-medium text-slate-900 dark:text-white" title={item.producto_nombre}>
                                {item.producto_nombre}
                              </p>
                              <span className="font-mono text-[11px] text-slate-400">{item.producto_sku}</span>
                            </td>
                            <td className="px-3 py-2 text-center whitespace-nowrap">
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span tabIndex={0} className="inline-flex cursor-help items-center gap-1 text-xs">
                                    <span
                                      className={`font-semibold tabular-nums ${stockDisponible === 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-slate-200'}`}
                                    >
                                      {stockDisponible ?? '—'}
                                    </span>
                                    {alcance !== null && (
                                      <span
                                        className={`rounded-full px-1.5 py-0.5 font-medium tabular-nums ${
                                          alcance === 0
                                            ? 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                                            : limita
                                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                        }`}
                                      >
                                        → {alcance}
                                      </span>
                                    )}
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent side="top" className="text-left">
                                  <p>Disponible: {stockDisponible ?? '-'}</p>
                                  <p>Total: {stockData[item.producto_id]?.stock_total ?? item.stock_total ?? '-'}</p>
                                  {alcance !== null && (
                                    <p>
                                      Alcanza para {alcance} {alcance === 1 ? 'combo' : 'combos'}
                                    </p>
                                  )}
                                  {limita && <p className="font-semibold">Es el que limita el combo</p>}
                                  {!esObligatorio && <p>Opcional: no limita el combo</p>}
                                </TooltipContent>
                              </Tooltip>
                            </td>
                            <td className="px-3 py-2">
                              <div className="mx-auto flex w-28 items-center rounded-lg border border-slate-200 dark:border-slate-700">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateCantidad(item.producto_id, Math.max(0, cantidad - 1))}
                                  className="flex h-8 w-8 items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800"
                                  aria-label="Restar uno"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={item.cantidad}
                                  onChange={(e) => handleUpdateCantidad(item.producto_id, e.target.value === '' ? 0 : parseFloat(e.target.value) || 0)}
                                  className="h-8 w-12 [appearance:textfield] bg-transparent text-center text-sm font-semibold tabular-nums focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
                                  aria-label={`Cantidad de ${item.producto_nombre}`}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleUpdateCantidad(item.producto_id, cantidad + 1)}
                                  className="flex h-8 w-8 items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800"
                                  aria-label="Sumar uno"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <select
                                value={item.tipo_precio_id || ''}
                                onChange={(e) => handleUpdateTipoPrecio(item.producto_id, e.target.value ? parseInt(e.target.value) : undefined)}
                                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                <option value="">Manual</option>
                                {tipos_precio.map((tipo) => (
                                  <option key={tipo.id} value={tipo.id}>
                                    {tipo.nombre}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2 text-right">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={item.precio_unitario}
                                onChange={(e) =>
                                  handleUpdatePrecioUnitario(item.producto_id, e.target.value === '' ? 0 : parseFloat(e.target.value) || 0)
                                }
                                className="h-8 w-24 rounded-lg border border-slate-200 bg-white px-2 text-right text-sm tabular-nums focus:border-blue-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                aria-label={`Precio unitario de ${item.producto_nombre}`}
                              />
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-semibold whitespace-nowrap tabular-nums ${
                                sumaACosto ? 'text-slate-900 dark:text-white' : 'text-slate-400 line-through'
                              }`}
                              title={sumaACosto ? undefined : 'Los opcionales se cobran con el precio del grupo'}
                            >
                              {formatBs(parseFloat(item.precio_unitario.toString()) * cantidad)}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                                {(
                                  [
                                    [true, 'Fijo'],
                                    [false, 'Opcional'],
                                  ] as const
                                ).map(([valor, texto]) => (
                                  <button
                                    key={texto}
                                    type="button"
                                    onClick={() => handleUpdateEsObligatorio(item.producto_id, valor)}
                                    aria-pressed={esObligatorio === valor}
                                    title={valor ? 'Siempre va en el combo' : 'El cliente elige entre los opcionales'}
                                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                                      esObligatorio === valor
                                        ? valor
                                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                                          : 'bg-white text-sky-700 shadow-sm dark:bg-slate-900 dark:text-sky-300'
                                        : 'text-slate-500 hover:text-slate-700'
                                    }`}
                                  >
                                    {texto}
                                  </button>
                                ))}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveItem(item.producto_id)}
                                className="h-8 w-8 p-0 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                                title="Quitar del combo"
                                aria-label={`Quitar ${item.producto_nombre}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Grupo opcional */}
            {productosOpcionales.length > 0 && (
              <section className="rounded-xl border border-sky-200 bg-sky-50/60 p-5 dark:border-sky-500/30 dark:bg-sky-500/5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-sky-900 dark:text-sky-200">
                      <Shuffle className="h-4 w-4" /> Grupo opcional
                    </h2>
                    <p className="text-xs text-sky-800/80 dark:text-sky-200/70">
                      El cliente elige {cantidadALlevar} {cantidadALlevar === 1 ? 'producto' : 'productos'} entre estos {productosOpcionales.length}; cada uno se cobra al
                      precio del grupo.
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-sky-700 tabular-nums ring-1 ring-sky-200 dark:bg-slate-900 dark:text-sky-300 dark:ring-sky-500/30">
                    {cantidadALlevar} × {formatBs(precioGrupo)} = {formatBs(costoGrupo)}
                  </span>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="cantidad_a_llevar">Cuántos elige *</Label>
                    <input
                      id="cantidad_a_llevar"
                      type="number"
                      min="1"
                      value={cantidadALlevar}
                      onChange={(e) => setCantidadALlevar(parseInt(e.target.value) || 1)}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="precio_grupo">Precio por producto elegido *</Label>
                    <input
                      id="precio_grupo"
                      type="number"
                      step="0.01"
                      min="0"
                      value={precioGrupo}
                      onChange={(e) => setPrecioGrupo(e.target.value === '' ? 0 : parseFloat(e.target.value) || 0)}
                      className={`${INPUT_CLS} text-right tabular-nums`}
                    />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {productosOpcionales.map((item) => (
                    <span
                      key={item.producto_id}
                      className="rounded-full bg-white px-2.5 py-0.5 text-xs text-slate-700 ring-1 ring-sky-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-sky-500/30"
                    >
                      {item.producto_nombre}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Resumen: recuadro de color */}
          <aside className="h-fit space-y-4 rounded-xl bg-gradient-to-br from-violet-50 via-fuchsia-50 to-rose-50 p-5 xl:sticky xl:top-28 dark:from-violet-500/10 dark:via-fuchsia-500/10 dark:to-rose-500/10">
            <div className="grid gap-1.5">
              <Label htmlFor="precio_venta" className="text-[11px] font-semibold tracking-wide text-violet-700 uppercase dark:text-violet-300">
                Precio de venta *
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm font-medium text-slate-400">Bs</span>
                <input
                  id="precio_venta"
                  type="number"
                  step="0.01"
                  min="0"
                  value={data.precio_venta}
                  onChange={(e) => setData('precio_venta', e.target.value ? parseFloat(e.target.value) : 0)}
                  className={`h-12 w-full rounded-xl border border-violet-200 bg-white pr-3 pl-10 text-right text-2xl font-bold text-slate-900 tabular-nums focus:border-violet-400 focus:ring-2 focus:ring-violet-500/20 focus:outline-none dark:border-violet-500/30 dark:bg-slate-900 dark:text-white ${errorCls('precio_venta')}`}
                />
              </div>
              {errors.precio_venta && <p className="text-xs text-red-600 dark:text-red-400">{errors.precio_venta}</p>}
              {Math.abs(precioVenta - totalCosto) >= 0.01 && totalCosto > 0 && (
                <button
                  type="button"
                  onClick={() => setData('precio_venta', Math.round(totalCosto * 100) / 100)}
                  className="justify-self-end text-[11px] text-violet-700 hover:underline dark:text-violet-300"
                >
                  Igualar a la suma ({formatBs(totalCosto)})
                </button>
              )}
            </div>

            <dl className="space-y-1.5 border-t border-violet-200/60 pt-3 text-xs dark:border-violet-500/20">
              <div className="flex justify-between">
                <dt className="text-slate-500">Componentes fijos</dt>
                <dd className="font-medium text-slate-800 tabular-nums dark:text-slate-100">{formatBs(totalCosto - costoGrupo)}</dd>
              </div>
              {productosOpcionales.length > 0 && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">Grupo opcional</dt>
                  <dd className="font-medium text-slate-800 tabular-nums dark:text-slate-100">{formatBs(costoGrupo)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-violet-200/60 pt-1.5 dark:border-violet-500/20">
                <dt className="font-medium text-slate-700 dark:text-slate-200">Suma de componentes</dt>
                <dd className="font-semibold text-slate-900 tabular-nums dark:text-white">{formatBs(totalCosto)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Diferencia con la venta</dt>
                <dd>
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold tabular-nums ${
                      totalCosto === 0
                        ? 'text-slate-400'
                        : margen > 0
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : margen < 0
                            ? 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                            : 'bg-white/70 text-slate-600 dark:bg-slate-900/50 dark:text-slate-300'
                    }`}
                  >
                    {totalCosto > 0 ? `${margen > 0 ? '+' : ''}${margen.toLocaleString('es-BO', { maximumFractionDigits: 1 })} %` : '—'}
                  </span>
                </dd>
              </div>
            </dl>

            <div className="rounded-xl bg-white/70 p-3 dark:bg-slate-900/50" title="Según el stock del almacén principal">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Se pueden armar</p>
              <p
                className={`text-3xl font-bold tabular-nums ${
                  capacidadCombo === null
                    ? 'text-slate-300'
                    : capacidadCombo === 0
                      ? 'text-red-600 dark:text-red-400'
                      : capacidadCombo < 5
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {capacidadCombo ?? '—'}
              </p>
              {limitante && (
                <p className="mt-0.5 flex items-start gap-1 text-[11px] text-slate-500">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                  Lo limita {limitante.producto_nombre}
                </p>
              )}
            </div>

            <ul className="space-y-1 border-t border-violet-200/60 pt-3 text-xs dark:border-violet-500/20">
              {pendientes.map((p) => (
                <li key={p.texto} className={`flex items-center gap-1.5 ${p.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500'}`}>
                  {p.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                  {p.texto}
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-slate-500">
              <kbd className="rounded border border-slate-300 bg-white px-1 font-mono text-[10px] dark:border-slate-600 dark:bg-slate-900">Ctrl</kbd> +{' '}
              <kbd className="rounded border border-slate-300 bg-white px-1 font-mono text-[10px] dark:border-slate-600 dark:bg-slate-900">S</kbd> para guardar
            </p>
          </aside>
        </div>
      </form>
    </AppLayout>
  );
}
