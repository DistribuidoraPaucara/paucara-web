import React from 'react';
import { Head, router } from '@inertiajs/react';
import AppLayout from '@/layouts/app-layout';
import { Button } from '@/presentation/components/ui/button';
import { Edit2, ExternalLink } from 'lucide-react';
import type { Prestable } from '@/domain/entities/prestamos';
import type { StockPrestable } from '@/presentation/pages/productos/components/PrestablesRelacionados';

interface ShowProps {
    prestable: Prestable;
    stock?: StockPrestable | null;
}

/** Tarjeta de un indicador de stock. Se resalta en rojo/ámbar cuando hay dañados o deuda */
function StockCard({ label, value, tono }: { label: string; value: number; tono?: 'alerta' | 'peligro' }) {
    const color =
        tono === 'peligro' && value > 0
            ? 'text-red-600 dark:text-red-400'
            : tono === 'alerta' && value > 0
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-gray-900 dark:text-white';
    return (
        <div className="bg-gray-50 dark:bg-gray-800/50 p-3 rounded-lg border border-gray-200 dark:border-gray-700">
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">{label}</p>
            <p className={`text-2xl font-bold mt-1 tabular-nums ${color}`}>{value}</p>
        </div>
    );
}

export default function Show({ prestable, stock }: ShowProps) {

    const getTipoLabel = (tipo: string) => {
        return tipo === 'CANASTILLA' ? '📦 Canastilla' : '🔖 Embases';
    };

    const getPrecioLabel = (tipo: string) => {
        switch (tipo) {
            case 'COMPRA':
                return '📦 Precio Compra';
            case 'PRESTAMO':
                return '💰 Precio Préstamo';
            case 'VENTA':
                return '🛒 Precio Venta';
            case 'DAÑO_TOTAL':
                return '💥 Precio por Daño Total';
            default:
                return tipo;
        }
    };

    const breadcrumbs = [
        { title: 'Dashboard', href: '/dashboard' },
        { title: 'Préstamos', href: '/prestamos' },
        { title: 'Prestables', href: '/prestamos/prestables' },
        { title: prestable.nombre, href: '#' }
    ];

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={prestable.nombre} />

            <div className="p-2">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                            {getTipoLabel(prestable.tipo)}: {prestable.nombre}
                        </h1>
                        {/* Datos básicos en una sola línea compacta */}
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
                            <span>
                                ID <strong className="text-gray-900 dark:text-white">#{prestable.id}</strong>
                            </span>
                            {prestable.codigo && (
                                <span>
                                    Código <strong className="font-mono text-gray-900 dark:text-white">{prestable.codigo}</strong>
                                </span>
                            )}
                            {prestable.capacidad && prestable.tipo === 'CANASTILLA' && (
                                <span>
                                    Capacidad <strong className="text-gray-900 dark:text-white">{prestable.capacidad} embases</strong>
                                </span>
                            )}
                            {(prestable as any).prestable_padre && prestable.tipo === 'EMBASES' && (
                                <span className="inline-flex items-center gap-2">
                                    🔗 Canastilla:{' '}
                                    <strong className="text-gray-900 dark:text-white">{(prestable as any).prestable_padre.nombre}</strong>
                                    {(prestable as any).prestable_padre.codigo && (
                                        <span className="font-mono text-xs">({(prestable as any).prestable_padre.codigo})</span>
                                    )}
                                    <a
                                        href={`/prestamos/prestables/${(prestable as any).prestable_padre.id}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title="Abrir canastilla en una nueva pestaña"
                                        className="inline-flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400"
                                    >
                                        <ExternalLink className="h-3.5 w-3.5" />
                                        Abrir
                                    </a>
                                </span>
                            )}
                            <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                                    prestable.activo
                                        ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200'
                                        : 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                                }`}
                            >
                                {prestable.activo ? '✅ Activo' : 'Inactivo'}
                            </span>
                        </div>
                    </div>
                    <Button
                        onClick={() => router.visit(`/prestamos/prestables/${prestable.id}/edit`)}
                        className="gap-2 bg-blue-600 hover:bg-blue-700 text-white"
                    >
                        <Edit2 size={18} />
                        Editar
                    </Button>
                </div>

                <div className="space-y-6">
                    {/* Estado de stock (arriba) */}
                    <section className="bg-white dark:bg-gray-900 rounded-lg shadow-lg p-6">
                        <div className="flex items-baseline justify-between mb-4 border-b border-gray-200 dark:border-gray-700 pb-2">
                            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white">📊 Estado de stock</h2>
                            {stock && (
                                <span className="text-xs text-gray-500 dark:text-gray-400">
                                    {stock.almacenes.length} almacén(es) de prestables
                                </span>
                            )}
                        </div>

                        {!stock ? (
                            <p className="text-sm text-gray-500 dark:text-gray-400">Este prestable no tiene stock registrado.</p>
                        ) : (
                            <>
                                <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
                                    <StockCard label="Disponible" value={stock.disponible} />
                                    <StockCard label="Sin líquido" value={stock.sin_liquido} />
                                    <StockCard label="Prestado a clientes" value={stock.prestado_clientes} />
                                    <StockCard label="Prestado a eventos" value={stock.prestado_eventos} />
                                    <StockCard label="Deuda proveedor" value={stock.deuda_proveedor} tono="alerta" />
                                    <StockCard label="Dañados clientes" value={stock.danados_clientes} tono="peligro" />
                                    <StockCard label="Dañados eventos" value={stock.danados_eventos} tono="peligro" />
                                    <StockCard label="Dañados proveedores" value={stock.danados_proveedores} tono="peligro" />
                                </div>

                                {stock.almacenes.length > 0 && (
                                    <div className="mt-4 overflow-x-auto rounded-md border border-gray-200 dark:border-gray-700">
                                        <table className="w-full text-sm">
                                            <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs text-gray-500 dark:text-gray-400">
                                                <tr>
                                                    <th className="px-3 py-2 text-left font-medium">Almacén</th>
                                                    <th className="px-3 py-2 text-right font-medium">Disponible</th>
                                                    <th className="px-3 py-2 text-right font-medium">Sin líquido</th>
                                                    <th className="px-3 py-2 text-right font-medium">Prest. clientes</th>
                                                    <th className="px-3 py-2 text-right font-medium">Prest. eventos</th>
                                                    <th className="px-3 py-2 text-right font-medium">Deuda prov.</th>
                                                    <th className="px-3 py-2 text-right font-medium">Dañados cli.</th>
                                                    <th className="px-3 py-2 text-right font-medium">Dañados evt.</th>
                                                    <th className="px-3 py-2 text-right font-medium">Dañados prov.</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                                {stock.almacenes.map((a, i) => (
                                                    <tr key={i}>
                                                        <td className="px-3 py-2 font-medium text-gray-900 dark:text-white">{a.almacen_nombre}</td>
                                                        <td className="px-3 py-2 text-right tabular-nums">{a.disponible}</td>
                                                        <td className="px-3 py-2 text-right tabular-nums">{a.sin_liquido}</td>
                                                        <td className="px-3 py-2 text-right tabular-nums">{a.prestado_clientes}</td>
                                                        <td className="px-3 py-2 text-right tabular-nums">{a.prestado_eventos}</td>
                                                        <td className="px-3 py-2 text-right tabular-nums">{a.deuda_proveedor}</td>
                                                        <td className="px-3 py-2 text-right tabular-nums">{a.danados_clientes}</td>
                                                        <td className="px-3 py-2 text-right tabular-nums">{a.danados_eventos}</td>
                                                        <td className="px-3 py-2 text-right tabular-nums">{a.danados_proveedores}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </>
                        )}
                    </section>

                    {/* Producto Vinculado */}
                    {prestable.producto && (
                        <section className="bg-white dark:bg-gray-900 rounded-lg shadow-lg p-6">
                            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4 border-b border-gray-200 dark:border-gray-700 pb-2">
                                📦 Producto Vinculado
                            </h2>
                            <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg border border-blue-200 dark:border-blue-800">
                                <p className="text-sm font-semibold text-gray-900 dark:text-white">{prestable.producto.nombre}</p>
                                {prestable.producto.sku && (
                                    <p className="text-xs text-gray-600 dark:text-gray-400">SKU: {prestable.producto.sku}</p>
                                )}
                            </div>
                        </section>
                    )}

                    {/* Productos relacionados (izquierda) y precios (derecha) */}
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
                    {/* Productos Relacionados */}
                    {(prestable as any).productos && (prestable as any).productos.length > 0 && (
                        <section className="bg-white dark:bg-gray-900 rounded-lg shadow-lg p-6">
                            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4 border-b border-gray-200 dark:border-gray-700 pb-2">
                                🔗 Productos Relacionados (Variantes)
                            </h2>
                            <div className="overflow-x-auto rounded-md border border-gray-200 dark:border-gray-700">
                                <table className="w-full text-sm">
                                    <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs text-gray-500 dark:text-gray-400">
                                        <tr>
                                            <th className="px-3 py-2 text-left font-medium">Producto</th>
                                            <th className="px-3 py-2 text-left font-medium">SKU</th>
                                            <th className="px-3 py-2 text-right font-medium">Disponible</th>
                                            <th className="px-3 py-2 text-right font-medium">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                        {(prestable as any).productos.map((prod: any) => (
                                            <tr key={prod.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/40">
                                                <td className="px-3 py-2 font-medium text-gray-900 dark:text-white">{prod.nombre}</td>
                                                <td className="px-3 py-2 text-gray-600 dark:text-gray-400">{prod.sku ?? '—'}</td>
                                                <td className="px-3 py-2 text-right font-semibold tabular-nums text-gray-900 dark:text-white">
                                                    {prod.stock ? prod.stock.disponible : '—'}
                                                </td>
                                                <td className="px-3 py-2 text-right font-semibold tabular-nums text-gray-900 dark:text-white">
                                                    {prod.stock ? prod.stock.total : '—'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    )}

                    {/* Precios (derecha, tabla) */}
                    {prestable.precios && prestable.precios.length > 0 && (
                        <section className="bg-white dark:bg-gray-900 rounded-lg shadow-lg p-6">
                            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4 border-b border-gray-200 dark:border-gray-700 pb-2">
                                💰 Precios
                            </h2>
                            <div className="overflow-x-auto rounded-md border border-gray-200 dark:border-gray-700">
                                <table className="w-full text-sm">
                                    <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs text-gray-500 dark:text-gray-400">
                                        <tr>
                                            <th className="px-3 py-2 text-left font-medium">Concepto</th>
                                            <th className="px-3 py-2 text-right font-medium">Valor</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                        {(prestable.precios as unknown as Array<{ tipo_precio: string; valor: number | string }>).map((precio, idx) => (
                                            <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-gray-800/40">
                                                <td className="px-3 py-2 font-medium text-gray-900 dark:text-white">{getPrecioLabel(precio.tipo_precio)}</td>
                                                <td className="px-3 py-2 text-right font-bold tabular-nums text-green-600 dark:text-green-400">
                                                    Bs {parseFloat(precio.valor.toString()).toFixed(2)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    )}
                    </div>

                    {/* Condiciones */}
                    {prestable.condiciones && prestable.condiciones.length > 0 && (
                        <section className="bg-white dark:bg-gray-900 rounded-lg shadow-lg p-6">
                            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4 border-b border-gray-200 dark:border-gray-700 pb-2">
                                📋 Condiciones
                            </h2>
                            <div className="space-y-2">
                                {prestable.condiciones.map((condicion: any, idx: number) => (
                                    <div key={idx} className="bg-gray-50 dark:bg-gray-800/50 p-3 rounded-lg border border-gray-200 dark:border-gray-700">
                                        <div className="grid grid-cols-2 gap-4">
                                            {condicion.monto_garantia !== undefined && (
                                                <div>
                                                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Garantía</p>
                                                    <p className="text-sm font-semibold text-gray-900 dark:text-white">
                                                        {condicion.monto_garantia} días
                                                    </p>
                                                </div>
                                            )}
                                            {condicion.monto_daño_total !== undefined && (
                                                <div>
                                                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Daño Total</p>
                                                    <p className="text-sm font-semibold text-red-600 dark:text-red-400">
                                                        ${parseFloat(condicion.monto_daño_total.toString()).toFixed(2)}
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Estado */}
                    {/* <section className="bg-white dark:bg-gray-900 rounded-lg shadow-lg p-6">
                        <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4 border-b border-gray-200 dark:border-gray-700 pb-2">
                            📊 Estado
                        </h2>
                        <div className="flex items-center gap-3">
                            {prestable.activo ? (
                                <>
                                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-green-100 dark:bg-green-900/40">
                                        ✅
                                    </span>
                                    <span className="text-sm font-semibold text-green-700 dark:text-green-300">Activo</span>
                                </>
                            ) : (
                                <>
                                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-red-100 dark:bg-red-900/40">
                                        ❌
                                    </span>
                                    <span className="text-sm font-semibold text-red-700 dark:text-red-300">Inactivo</span>
                                </>
                            )}
                        </div>
                    </section> */}
                </div>
            </div>
        </AppLayout>
    );
}
