import AppLayout from '@/layouts/app-layout';
import { Button } from '@/presentation/components/ui/button';
import { type BreadcrumbItem } from '@/types';
import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    Bell,
    Boxes,
    CalendarClock,
    Image as ImageIcon,
    Layers,
    Megaphone,
    Package,
    Pencil,
    Smartphone,
    Tag,
    Warehouse,
} from 'lucide-react';
import { useState } from 'react';

interface Precio {
    id: number;
    tipo: string;
    codigo: string | null;
    precio: number;
    activo: boolean;
    es_precio_base: boolean;
    porcentaje_ganancia: number | null;
}

interface Promocion {
    origen: 'notificacion' | 'banner';
    id: number;
    titulo: string;
    tipo_precio: string | null;
    activo: boolean;
    vigente: boolean;
    fecha_inicio: string | null;
    fecha_fin: string | null;
    url: string;
}

interface Props {
    producto: {
        id: number;
        nombre: string;
        sku: string | null;
        descripcion: string | null;
        activo: boolean;
        visible_app: boolean;
        es_combo: boolean;
        categoria: string | null;
        marca: string | null;
        proveedor: string | null;
        unidad: string | null;
        codigo_barra: string | null;
        stock_minimo: number | null;
        stock_maximo: number | null;
        limite_venta: number | null;
        imagenes: string[];
    };
    precios: Precio[];
    rangos: { cantidad_minima: number; cantidad_maxima: number | null; tipo_precio: string | null }[];
    stock: {
        total: number;
        disponible: number;
        reservada: number;
        por_almacen: { almacen: string; cantidad: number; disponible: number; reservada: number }[];
        lotes: { almacen: string | null; lote: string | null; cantidad: number; fecha_vencimiento: string | null; vencido: boolean }[];
    };
    combo: {
        capacidad: number;
        items: {
            producto_id: number;
            nombre: string;
            sku: string | null;
            cantidad: number;
            es_obligatorio: boolean;
            grupo_opcional: string | null;
        }[];
    } | null;
    promociones: Promocion[];
    promocion_vigente: { precio: number; tipo_precio_nombre: string; titulo: string } | null;
}

const bs = (n: number) => `Bs ${Number(n).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (n: number) => Number(n).toLocaleString('es-BO', { maximumFractionDigits: 2 });
const fecha = (f: string | null) => (f ? f.split('-').reverse().join('/') : null);

function Seccion({ titulo, icono, children, extra }: { titulo: string; icono: React.ReactNode; children: React.ReactNode; extra?: React.ReactNode }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {icono}
                    {titulo}
                </h2>
                {extra}
            </header>
            <div className="p-4">{children}</div>
        </section>
    );
}

function Kpi({ etiqueta, valor, detalle, color }: { etiqueta: string; valor: string; detalle?: string; color: string }) {
    return (
        <div className={`rounded-xl border-l-4 bg-white px-4 py-3 dark:bg-slate-900 ${color}`}>
            <p className="text-[11px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">{etiqueta}</p>
            <p className="mt-0.5 text-xl font-bold text-slate-900 tabular-nums dark:text-white">{valor}</p>
            {detalle && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{detalle}</p>}
        </div>
    );
}

export default function ProductoShow({ producto, precios, rangos, stock, combo, promociones, promocion_vigente }: Props) {
    const [imagen, setImagen] = useState(0);

    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Productos', href: '/productos' },
        { title: producto.nombre, href: `/productos/${producto.id}` },
    ];

    const precioVenta = precios.find((p) => p.codigo === 'VENTA') ?? precios.find((p) => p.es_precio_base);
    const stockBajo = producto.stock_minimo != null && stock.disponible <= producto.stock_minimo;
    const editarUrl = producto.es_combo ? `/combos/${producto.id}/edit` : `/productos/${producto.id}/edit`;

    const datos: [string, string | number | null][] = [
        ['SKU', producto.sku],
        ['Código de barras', producto.codigo_barra],
        ['Categoría', producto.categoria],
        ['Marca', producto.marca],
        ['Proveedor', producto.proveedor],
        ['Unidad', producto.unidad],
        [
            'Stock mínimo / máximo',
            producto.stock_minimo != null || producto.stock_maximo != null
                ? `${producto.stock_minimo ?? '—'} / ${producto.stock_maximo ?? '—'}`
                : null,
        ],
        ['Límite por venta', producto.limite_venta],
    ];

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={producto.nombre} />

            <div className="mx-auto w-full max-w-7xl space-y-4 p-4">
                {/* Cabecera */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="truncate text-xl font-bold text-slate-900 dark:text-white">{producto.nombre}</h1>
                            {producto.es_combo && (
                                <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                                    Combo
                                </span>
                            )}
                            <span
                                className={`rounded-full px-2 py-0.5 text-xs font-medium ${producto.activo ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}
                            >
                                {producto.activo ? 'Activo' : 'Inactivo'}
                            </span>
                            <span
                                className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${producto.visible_app ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'}`}
                            >
                                <Smartphone className="h-3 w-3" />
                                {producto.visible_app ? 'Visible en la app' : 'Oculto en la app'}
                            </span>
                        </div>
                        {producto.descripcion && <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">{producto.descripcion}</p>}
                    </div>
                    <div className="flex gap-2">
                        <Button variant="outline" size="sm" asChild>
                            <Link href={producto.es_combo ? '/combos' : '/productos'}>
                                <ArrowLeft className="mr-1 h-4 w-4" /> Volver
                            </Link>
                        </Button>
                        <Button size="sm" asChild>
                            <Link href={editarUrl}>
                                <Pencil className="mr-1 h-4 w-4" /> Editar
                            </Link>
                        </Button>
                    </div>
                </div>

                {/* KPIs */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Kpi
                        etiqueta="Precio de venta"
                        valor={precioVenta ? bs(precioVenta.precio) : '—'}
                        detalle={precioVenta?.tipo}
                        color="border-blue-500"
                    />
                    <Kpi
                        etiqueta="Precio en promoción"
                        valor={promocion_vigente ? bs(promocion_vigente.precio) : 'Sin promoción'}
                        detalle={promocion_vigente ? `${promocion_vigente.tipo_precio_nombre} · ${promocion_vigente.titulo}` : undefined}
                        color={promocion_vigente ? 'border-emerald-500' : 'border-slate-300 dark:border-slate-700'}
                    />
                    {combo ? (
                        <Kpi
                            etiqueta="Combos armables"
                            valor={num(combo.capacidad)}
                            detalle="Según el stock de sus componentes"
                            color="border-violet-500"
                        />
                    ) : (
                        <Kpi
                            etiqueta="Stock disponible"
                            valor={num(stock.disponible)}
                            detalle={stockBajo ? `Bajo el mínimo (${producto.stock_minimo})` : `Total ${num(stock.total)}`}
                            color={stockBajo ? 'border-red-500' : 'border-emerald-500'}
                        />
                    )}
                    <Kpi etiqueta="Reservado" valor={num(stock.reservada)} detalle="Comprometido en pedidos" color="border-amber-500" />
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    {/* Columna izquierda: imagen y datos */}
                    <div className="space-y-4">
                        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex aspect-square items-center justify-center bg-slate-50 dark:bg-slate-800/50">
                                {producto.imagenes.length > 0 ? (
                                    <img src={producto.imagenes[imagen]} alt={producto.nombre} className="h-full w-full object-contain" />
                                ) : (
                                    <ImageIcon className="h-12 w-12 text-slate-300 dark:text-slate-600" />
                                )}
                            </div>
                            {producto.imagenes.length > 1 && (
                                <div className="flex gap-2 overflow-x-auto p-2">
                                    {producto.imagenes.map((url, i) => (
                                        <button
                                            key={url}
                                            type="button"
                                            onClick={() => setImagen(i)}
                                            className={`h-12 w-12 shrink-0 overflow-hidden rounded-md border-2 ${i === imagen ? 'border-blue-500' : 'border-transparent'}`}
                                        >
                                            <img src={url} alt="" className="h-full w-full object-cover" />
                                        </button>
                                    ))}
                                </div>
                            )}
                        </section>

                        <Seccion titulo="Datos" icono={<Package className="h-4 w-4 text-blue-500" />}>
                            <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                                {datos.map(([etiqueta, valor]) => (
                                    <div key={etiqueta} className="flex justify-between gap-3 py-1.5">
                                        <dt className="text-slate-500 dark:text-slate-400">{etiqueta}</dt>
                                        <dd className="text-right font-medium text-slate-800 dark:text-slate-100">{valor ?? '—'}</dd>
                                    </div>
                                ))}
                            </dl>
                        </Seccion>
                    </div>

                    {/* Columna derecha: precios, stock, combo, promociones */}
                    <div className="space-y-4 lg:col-span-2">
                        <Seccion titulo="Precios" icono={<Tag className="h-4 w-4 text-emerald-500" />}>
                            {precios.length === 0 ? (
                                <p className="text-sm text-slate-500">Este producto no tiene precios.</p>
                            ) : (
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="text-left text-[11px] tracking-wide text-slate-500 uppercase">
                                            <th className="pb-2 font-medium">Tipo</th>
                                            <th className="pb-2 text-right font-medium">Precio</th>
                                            <th className="pb-2 text-right font-medium">Ganancia</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {precios.map((p) => (
                                            <tr key={p.id} className={p.activo ? '' : 'opacity-50'}>
                                                <td className="py-1.5">
                                                    <span className="text-slate-800 dark:text-slate-100">{p.tipo}</span>
                                                    {p.codigo === 'COSTO' && (
                                                        <span className="ml-2 rounded bg-slate-100 px-1.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                                            interno
                                                        </span>
                                                    )}
                                                    {promocion_vigente?.tipo_precio_nombre === p.tipo && (
                                                        <span className="ml-2 rounded bg-emerald-100 px-1.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                                            promoción
                                                        </span>
                                                    )}
                                                    {!p.activo && <span className="ml-2 text-[10px] text-slate-500">inactivo</span>}
                                                </td>
                                                <td className="py-1.5 text-right font-semibold text-slate-900 tabular-nums dark:text-white">
                                                    {bs(p.precio)}
                                                </td>
                                                <td className="py-1.5 text-right text-slate-500 tabular-nums">
                                                    {p.porcentaje_ganancia != null && p.codigo !== 'COSTO' ? `${num(p.porcentaje_ganancia)}%` : '—'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                            {rangos.length > 0 && (
                                <div className="mt-3 rounded-lg bg-blue-50 p-3 dark:bg-blue-950/30">
                                    <p className="mb-1.5 text-xs font-semibold text-blue-800 dark:text-blue-300">Precio por cantidad</p>
                                    <div className="flex flex-wrap gap-2">
                                        {rangos.map((r, i) => (
                                            <span
                                                key={i}
                                                className="rounded-md bg-white px-2 py-1 text-xs text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200"
                                            >
                                                {r.cantidad_minima}
                                                {r.cantidad_maxima ? `–${r.cantidad_maxima}` : '+'} u → <b>{r.tipo_precio ?? '—'}</b>
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </Seccion>

                        {combo && (
                            <Seccion
                                titulo="Componentes del combo"
                                icono={<Layers className="h-4 w-4 text-violet-500" />}
                                extra={<span className="text-xs text-slate-500">Se pueden armar {num(combo.capacidad)}</span>}
                            >
                                <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                                    {combo.items.map((i) => (
                                        <li
                                            key={`${i.producto_id}-${i.grupo_opcional ?? ''}`}
                                            className="flex items-center justify-between gap-3 py-1.5"
                                        >
                                            <Link
                                                href={`/productos/${i.producto_id}`}
                                                className="truncate text-slate-800 hover:text-blue-600 hover:underline dark:text-slate-100"
                                            >
                                                {i.nombre}
                                            </Link>
                                            <span className="flex shrink-0 items-center gap-2">
                                                {!i.es_obligatorio && (
                                                    <span className="rounded bg-amber-100 px-1.5 text-[10px] text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                                                        opcional
                                                    </span>
                                                )}
                                                <span className="font-semibold tabular-nums">× {num(i.cantidad)}</span>
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </Seccion>
                        )}

                        {!combo && (
                            <Seccion titulo="Stock" icono={<Warehouse className="h-4 w-4 text-amber-500" />}>
                                {stock.por_almacen.length === 0 ? (
                                    <p className="text-sm text-slate-500">Sin registros de stock.</p>
                                ) : (
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="text-left text-[11px] tracking-wide text-slate-500 uppercase">
                                                <th className="pb-2 font-medium">Almacén</th>
                                                <th className="pb-2 text-right font-medium">Total</th>
                                                <th className="pb-2 text-right font-medium">Reservado</th>
                                                <th className="pb-2 text-right font-medium">Disponible</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-slate-800">
                                            {stock.por_almacen.map((a) => (
                                                <tr key={a.almacen}>
                                                    <td className="py-1.5 text-slate-800 dark:text-slate-100">{a.almacen}</td>
                                                    <td className="py-1.5 text-right">{num(a.cantidad)}</td>
                                                    <td className="py-1.5 text-right text-amber-600">{num(a.reservada)}</td>
                                                    <td className="py-1.5 text-right font-semibold text-emerald-600">{num(a.disponible)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                                {stock.lotes.length > 0 && (
                                    <div className="mt-3">
                                        <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                                            <CalendarClock className="h-3.5 w-3.5" /> Lotes y vencimientos
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                            {stock.lotes.map((l, i) => (
                                                <span
                                                    key={i}
                                                    className={`rounded-md px-2 py-1 text-xs ${l.vencido ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}
                                                >
                                                    {l.lote ?? 'Sin lote'} · {num(l.cantidad)} u
                                                    {l.fecha_vencimiento && ` · vence ${fecha(l.fecha_vencimiento)}`}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </Seccion>
                        )}

                        <Seccion
                            titulo="Promociones"
                            icono={<Megaphone className="h-4 w-4 text-pink-500" />}
                            extra={<span className="text-xs text-slate-500">Los pedidos de la app cobran el precio más bajo vigente</span>}
                        >
                            {promociones.length === 0 ? (
                                <p className="text-sm text-slate-500">Ninguna notificación ni banner promociona este producto.</p>
                            ) : (
                                <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                                    {promociones.map((p) => (
                                        <li key={`${p.origen}-${p.id}`} className="flex items-center justify-between gap-3 py-2">
                                            <div className="flex min-w-0 items-center gap-2">
                                                {p.origen === 'notificacion' ? (
                                                    <Bell className="h-4 w-4 shrink-0 text-blue-500" />
                                                ) : (
                                                    <Boxes className="h-4 w-4 shrink-0 text-pink-500" />
                                                )}
                                                <div className="min-w-0">
                                                    <Link
                                                        href={p.url}
                                                        className="block truncate font-medium text-slate-800 hover:text-blue-600 hover:underline dark:text-slate-100"
                                                    >
                                                        {p.titulo}
                                                    </Link>
                                                    <p className="text-xs text-slate-500">
                                                        {p.origen === 'notificacion' ? 'Notificación' : 'Banner'} · {p.tipo_precio ?? 'Sin precio'}
                                                        {(p.fecha_inicio || p.fecha_fin) &&
                                                            ` · ${fecha(p.fecha_inicio) ?? '…'} – ${fecha(p.fecha_fin) ?? '…'}`}
                                                    </p>
                                                </div>
                                            </div>
                                            <span
                                                className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${p.vigente ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}
                                            >
                                                {p.vigente ? 'Vigente' : p.activo ? 'Fuera de fechas' : 'Inactiva'}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Seccion>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
