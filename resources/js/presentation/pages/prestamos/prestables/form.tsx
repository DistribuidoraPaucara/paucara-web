import React, { useEffect, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import AppLayout from '@/layouts/app-layout';
import { Button } from '@/presentation/components/ui/button';
import SearchSelect from '@/presentation/components/ui/search-select';
import ToggleGroup from '@/presentation/components/ui/toggle-group';
import CustomCheckbox from '@/presentation/components/ui/custom-checkbox';
import { useToastNotifications } from '@/application/hooks/use-toast-notifications';
import prestableService from '@/infrastructure/services/prestable.service';
import type { Prestable, NuevoPrestable, TipoPrestable } from '@/domain/entities/prestamos';
import { Plus, Trash2 } from 'lucide-react';

interface PrestableFormProps {
    prestable?: Prestable;
    isEdit?: boolean;
}

export default function PrestableForm({ prestable, isEdit = false }: PrestableFormProps) {
    const { showNotification } = useToastNotifications();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [productos, setProductos] = useState<Array<{ id: number; nombre: string; sku?: string }>>([]);
    const [canastillas, setCanastillas] = useState<Array<{ id: number; nombre: string; codigo: string }>>([]);

    const [formData, setFormData] = useState<Partial<NuevoPrestable & {
        activo?: boolean;
        prestable_relacionado_id?: number;
        crear_embase_asociado?: boolean;
        precios_embase?: Array<{ tipo_precio: string; valor: number }>;
        productos_relacionados?: Array<{ producto_id: number; es_principal?: boolean }>;
    }>>({
        nombre: '',
        codigo: '',
        tipo: 'CANASTILLA' as TipoPrestable,
        capacidad: undefined,
        producto_id: undefined,
        prestable_relacionado_id: undefined,
        activo: true,
        crear_embase_asociado: false,
        productos_relacionados: [],
        precios: [
            { tipo_precio: 'COMPRA', valor: 0 },
            { tipo_precio: 'PRESTAMO', valor: 0 },
            { tipo_precio: 'VENTA', valor: 0 },
            { tipo_precio: 'DAÑO_TOTAL', valor: 0 },
        ],
        precios_embase: [
            { tipo_precio: 'COMPRA', valor: 0 },
            { tipo_precio: 'PRESTAMO', valor: 0 },
            { tipo_precio: 'VENTA', valor: 0 },
            { tipo_precio: 'DAÑO_TOTAL', valor: 0 },
        ],
        condiciones: {
            monto_garantia: 0,
            monto_daño_total: 0,
        },
    });

    useEffect(() => {
        fetchProductos();
        fetchCanastillas();
        if (prestable && isEdit) {
            setFormData({
                id: prestable.id,
                nombre: prestable.nombre,
                codigo: prestable.codigo,
                tipo: prestable.tipo,
                capacidad: prestable.capacidad,
                producto_id: prestable.producto_id,
                prestable_relacionado_id: prestable.prestable_relacionado_id,
                activo: prestable.activo,
                precios: prestable.precios || [],
                productos_relacionados: (prestable as any).productos?.map((p: any) => ({
                    producto_id: p.id,
                    es_principal: p.pivot?.es_principal || false,
                })) || [],
                condiciones: {
                    monto_garantia: prestable.condiciones?.[0]?.monto_garantia || 0,
                    monto_daño_total: prestable.condiciones?.[0]?.monto_daño_total || 0,
                },
            });
        }
    }, [prestable, isEdit]);

    const fetchProductos = async () => {
        try {
            // ✅ NUEVO: Usar endpoint sin restricción de stock para formularios
            const response = await fetch('/api/productos/sin-restriccion?per_page=1000');
            const data = await response.json();

            if (data.success) {
                // Mapear estructura de respuesta paginada
                const productosArray = data.data?.data || data.data || [];
                setProductos(productosArray);
                console.log('✅ Productos cargados sin restricción:', productosArray.length);
            } else {
                console.error('Error en respuesta:', data);
            }
        } catch (error) {
            console.error('❌ Error cargando productos:', error);
        }
    };

    const fetchCanastillas = async () => {
        try {
            const response = await fetch('/api/prestables?tipo=CANASTILLA&per_page=1000');
            const data = await response.json();
            setCanastillas(data.data?.data || data.data || []);
        } catch (error) {
            console.error('Error cargando canastillas:', error);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);

        try {
            if (isEdit && (formData as any).id) {
                await prestableService.update((formData as any).id, formData as NuevoPrestable);
                showNotification({
                    title: 'Éxito',
                    message: 'Prestable actualizado correctamente',
                    type: 'success',
                });
                router.visit('/prestamos/prestables');
            } else {
                await prestableService.create(formData as NuevoPrestable);
                showNotification({
                    title: 'Éxito',
                    message: 'Prestable creado correctamente',
                    type: 'success',
                });
                router.visit('/prestamos/prestables');
            }
        } catch (error: any) {
            showNotification({
                title: 'Error',
                message: error.message || 'Ocurrió un error',
                type: 'error',
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const title = isEdit ? 'Editar Embase o Canastilla' : 'Crear Embase o Canastilla';
    const breadcrumbs = [
        { title: 'Dashboard', href: '/dashboard' },
        { title: 'Préstamos', href: '/prestamos' },
        { title: 'Prestables', href: '/prestamos/prestables' },
        { title, href: '#' }
    ];

    // Columna de precios del embase asociado: solo al crear una canastilla con embase asociado
    const mostrarPreciosEmbase = formData.tipo === 'CANASTILLA' && !!formData.crear_embase_asociado && !isEdit;

    const etiquetaConcepto = (tipo: string) => {
        switch (tipo) {
            case 'COMPRA':
                return '📦 Precio Compra';
            case 'PRESTAMO':
                return '💰 Precio Préstamo';
            case 'VENTA':
                return '🛒 Precio Venta';
            default:
                return '💥 Precio por Daño Total';
        }
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={title} />

            <div>
                <div className="bg-white dark:bg-gray-900 shadow-lg p-6">
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-6">
                        {title}
                    </h1>

                    <form onSubmit={handleSubmit} className="space-y-6">
                        {/* Primera fila: Código, Nombre, Tipo */}
                        <div className="flex items-start gap-5">
                            <div className="w-1/5">
                                {isEdit ? (
                                    <div>
                                        <p className="mb-1 text-sm font-medium text-gray-700 dark:text-gray-300">
                                            Tipo <span className="text-xs text-gray-500 dark:text-gray-400">(referencia, no editable)</span>
                                        </p>
                                        <p className="text-sm font-semibold text-gray-900 dark:text-white">
                                            {formData.tipo === 'EMBASES' ? '🔖 Embases' : '📦 Canastilla'}
                                        </p>
                                    </div>
                                ) : (
                                    <ToggleGroup
                                        label="Tipo"
                                        required
                                        value={formData.tipo || 'CANASTILLA'}
                                        onChange={(value) =>
                                            setFormData({
                                                ...formData,
                                                tipo: value as TipoPrestable,
                                            })
                                        }
                                        options={[
                                            { value: 'CANASTILLA', label: 'Canastilla', icon: '📦' },
                                            { value: 'EMBASES', label: 'Embases', icon: '🔖' },
                                        ]}
                                    />
                                )}

                                {formData.tipo === 'CANASTILLA' && !isEdit && (
                                    <div className="mt-2">
                                        <CustomCheckbox
                                            id="crear-embase"
                                            checked={formData.crear_embase_asociado || false}
                                            onChange={(checked) =>
                                                setFormData({
                                                    ...formData,
                                                    crear_embase_asociado: checked,
                                                })
                                            }
                                            label="Crear embase asociado"
                                            icon="🔗"
                                            description=""
                                            variant="highlight"
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="w-1/5">
                                <label className="block text-sm font-medium mb-2 text-gray-700 dark:text-gray-300">
                                    Código <span className="text-xs text-gray-500">(opcional)</span>
                                </label>
                                <input
                                    type="text"
                                    value={formData.codigo || ''}
                                    onChange={(e) =>
                                        setFormData({ ...formData, codigo: e.target.value })
                                    }
                                    placeholder="Auto..."
                                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                                />
                            </div>

                            <div className="flex-1">
                                <label className="block text-sm font-medium mb-2 text-gray-700 dark:text-gray-300">
                                    Nombre *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.nombre || ''}
                                    onChange={(e) =>
                                        setFormData({ ...formData, nombre: e.target.value })
                                    }
                                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                />
                            </div>

                            {formData.tipo === 'CANASTILLA' && (
                                <div className="w-1/5">
                                    <label className="block text-sm font-medium mb-2 text-gray-700 dark:text-gray-300">
                                        📦 Capacidad canastilla
                                    </label>
                                    <input
                                        type="number"
                                        value={formData.capacidad || ''}
                                        onChange={(e) =>
                                            setFormData({
                                                ...formData,
                                                capacidad: e.target.value ? Number(e.target.value) : undefined,
                                            })
                                        }
                                        placeholder="Ej: 24"
                                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    />
                                </div>
                            )}

                            {formData.tipo === 'EMBASES' && (
                                <div className="w-1/4">
                                    <label className="block text-sm font-medium mb-2 text-gray-700 dark:text-gray-300">
                                        Relacionar con canastilla existente
                                    </label>
                                    <SearchSelect
                                        label="🔗 Relacionar con Canastilla (Opcional)"
                                        placeholder="Buscar canastilla..."
                                        value={(formData as any).prestable_relacionado_id || ''}
                                        options={canastillas.map((c) => ({
                                            value: c.id,
                                            label: c.nombre,
                                            description: `Código: ${c.codigo}`,
                                        }))}
                                        onChange={(id) =>
                                            setFormData({
                                                ...formData,
                                                prestable_relacionado_id: id ? Number(id) : undefined,
                                            })
                                        }
                                        allowClear
                                    />
                                    {(formData as any).prestable_relacionado_id && (
                                        <div className="text-xs text-gray-600 dark:text-gray-400 mt-2 p-2 bg-blue-50 dark:bg-blue-900/20 rounded border border-blue-200 dark:border-blue-800">
                                            <p>
                                                <span className="font-medium">📦 Canastilla relacionada:</span>{' '}
                                                <span className="font-mono">
                                                    {canastillas.find(c => c.id === (formData as any).prestable_relacionado_id)?.codigo}
                                                </span>
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}

                            {isEdit && (
                                <div className="flex items-center gap-2 self-end pb-2 whitespace-nowrap">
                                    <input
                                        type="checkbox"
                                        id="activo"
                                        checked={(formData as any).activo ?? true}
                                        onChange={(e) =>
                                            setFormData({
                                                ...formData,
                                                activo: e.target.checked,
                                            })
                                        }
                                        className="w-4 h-4 cursor-pointer"
                                    />
                                    <label htmlFor="activo" className="text-sm font-medium text-green-700 dark:text-green-300 cursor-pointer">
                                        ✅ Activo
                                    </label>
                                </div>
                            )}
                        </div>

                        {/* Productos Relacionados (izquierda) y Precios (derecha) */}
                        <div className="border-t border-gray-300 dark:border-gray-600 pt-4 grid grid-cols-1 xl:grid-cols-2 gap-6">
                        {/* Columna izquierda: productos relacionados */}
                        <div className="min-w-0">
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="font-semibold text-gray-900 dark:text-white">🔗 Productos Relacionados (Variantes)</h3>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => {
                                        setFormData({
                                            ...formData,
                                            productos_relacionados: [...(formData.productos_relacionados || []), { producto_id: 0 }],
                                        });
                                    }}
                                    className="gap-2"
                                >
                                    <Plus size={16} />
                                    Agregar
                                </Button>
                            </div>

                            {formData.productos_relacionados && formData.productos_relacionados.length > 0 ? (
                                <table className="w-full text-sm rounded-md border border-gray-200 dark:border-gray-700">
                                    <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs text-gray-500 dark:text-gray-400">
                                        <tr>
                                            <th className="px-3 py-2 text-left font-medium">ID</th>
                                            <th className="px-3 py-2 text-left font-medium">Producto</th>
                                            <th className="px-3 py-2 text-left font-medium">SKU</th>
                                            <th className="px-3 py-2 text-right font-medium">Quitar</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                        {formData.productos_relacionados.map((pr: any, idx: number) => {
                                            const productoSeleccionado = productos.find((p) => p.id === pr.producto_id);
                                            return (
                                                <tr key={idx}>
                                                    <td className="px-3 py-2 font-mono text-xs text-gray-600 dark:text-gray-400">{productoSeleccionado?.id ?? '—'}</td>
                                                    <td className="px-3 py-2 min-w-[260px]">
                                                        <SearchSelect
                                                            placeholder="Buscar producto..."
                                                            value={pr.producto_id || ''}
                                                            options={productos.map((p) => ({
                                                                value: p.id,
                                                                label: p.nombre,
                                                                description: `ID: ${p.id} | SKU: ${p.sku || 'N/A'}`,
                                                            }))}
                                                            onChange={(id) => {
                                                                const newPR = [...(formData.productos_relacionados || [])];
                                                                newPR[idx] = { ...newPR[idx], producto_id: Number(id || 0) };
                                                                setFormData({ ...formData, productos_relacionados: newPR });
                                                            }}
                                                            allowClear
                                                        />
                                                    </td>
                                                    
                                                    <td className="px-3 py-2 font-mono text-xs text-gray-600 dark:text-gray-400">{productoSeleccionado?.sku || '—'}</td>
                                                    <td className="px-3 py-2 text-right">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="destructive"
                                                            onClick={() => {
                                                                const newPR = (formData.productos_relacionados || []).filter((_: any, i: number) => i !== idx);
                                                                setFormData({ ...formData, productos_relacionados: newPR });
                                                            }}
                                                        >
                                                            <Trash2 size={16} />
                                                        </Button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            ) : (
                                <p className="text-sm text-gray-600 dark:text-gray-400 italic">Haz click en "Agregar" para relacionar productos.</p>
                            )}
                        </div>

                        {/* Columna derecha: precios (tabla): una fila por tipo de precio; columna de embase solo al crear con embase asociado */}
                        <div className="min-w-0">
                            <h3 className="font-semibold mb-3 text-gray-900 dark:text-white">
                                💰 Precios {formData.tipo === 'CANASTILLA' ? '📦 Canastilla' : '🔖 Embases'}
                                {mostrarPreciosEmbase && ' y 🔖 Embase asociado'}
                            </h3>
                            <table className="w-full text-sm rounded-md border border-gray-200 dark:border-gray-700">
                                <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs text-gray-500 dark:text-gray-400">
                                    <tr>
                                        <th className="px-3 py-2 text-left font-medium">Concepto</th>
                                        <th className="px-3 py-2 text-right font-medium">{formData.tipo === 'CANASTILLA' ? '📦 Canastilla' : '🔖 Embase'}</th>
                                        {mostrarPreciosEmbase && <th className="px-3 py-2 text-right font-medium">🔖 Embase asociado</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                    {formData.precios?.map((precio, idx) => (
                                        <tr key={idx}>
                                            <td className="px-3 py-2 font-medium text-gray-900 dark:text-white">{etiquetaConcepto(precio.tipo_precio)}</td>
                                            <td className="px-3 py-2 text-right">
                                                <input
                                                    type="number"
                                                    placeholder="0.00"
                                                    value={precio.valor === 0 ? '' : precio.valor ?? ''}
                                                    onChange={(e) => {
                                                        const newPrecios = [...(formData.precios || [])];
                                                        newPrecios[idx] = { ...newPrecios[idx], valor: e.target.value === '' ? 0 : Number(e.target.value) };
                                                        setFormData({ ...formData, precios: newPrecios });
                                                    }}
                                                    step="0.01"
                                                    min="0"
                                                    className="w-32 px-3 py-1.5 text-right border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                                />
                                            </td>
                                            {mostrarPreciosEmbase && (
                                                <td className="px-3 py-2 text-right">
                                                    <input
                                                        type="number"
                                                        placeholder="0.00"
                                                        value={((formData as any).precios_embase?.[idx]?.valor ?? 0) === 0 ? '' : (formData as any).precios_embase[idx].valor}
                                                        onChange={(e) => {
                                                            const newPrecios = [...((formData as any).precios_embase || [])];
                                                            newPrecios[idx] = { ...newPrecios[idx], valor: e.target.value === '' ? 0 : Number(e.target.value) };
                                                            setFormData({ ...formData, precios_embase: newPrecios });
                                                        }}
                                                        step="0.01"
                                                        min="0"
                                                        className="w-32 px-3 py-1.5 text-right border border-blue-300 dark:border-blue-700 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                                    />
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        </div>

                        {/* Botones */}
                        <div className="border-t border-gray-300 dark:border-gray-600 pt-6 flex gap-3 justify-end">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => router.visit('/prestamos/prestables')}
                                disabled={isSubmitting}
                            >
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={isSubmitting}>
                                {isSubmitting ? '⏳ Guardando...' : 'Guardar'}
                            </Button>
                        </div>
                    </form>
                </div>
            </div>
        </AppLayout>
    );
}
