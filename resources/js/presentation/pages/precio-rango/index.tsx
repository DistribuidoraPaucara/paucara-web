import precioRangoService from '@/infrastructure/services/precio-rango.service';
import AppLayout from '@/layouts/app-layout';
import { sinAcentos } from '@/presentation/components/menu-compartido';
import { MiniaturaProducto } from '@/presentation/components/productos-table/components/celdas';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/presentation/components/ui/alert-dialog';
import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import { AlertTriangle, ChevronRight, Layers, Loader2, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';

interface Rango {
    id: number;
    cantidad_minima: number;
    cantidad_maxima: number | null;
    tipo_precio: { id: number; nombre: string; codigo: string } | null;
    precio_unitario: number | null;
    vigencia_inicio: string | null;
    vigencia_fin: string | null;
    vigente: boolean;
}

interface ProductoBase {
    id: number;
    nombre: string;
    sku: string | null;
}

interface ProductoConRangos extends ProductoBase {
    activo: boolean;
    imagen: string | null;
    rangos: Rango[];
}

interface Props {
    conRangos: ProductoConRangos[];
    sinRangos: ProductoBase[];
    productoSeleccionadoId: number | null;
}

const NUM = 'font-mono tabular-nums tracking-tight';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const BOTON =
    'inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.04]';

// Un color por tipo de precio, para reconocerlo de un vistazo
const COLOR_TIPO: Record<string, string> = {
    VENTA: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-300',
    DESCUENTO: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    ESPECIAL: 'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-500/25 dark:bg-violet-500/10 dark:text-violet-300',
    LICORERIA: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
};
const COLOR_OTRO = 'border-slate-200 bg-slate-50 text-slate-700 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-300';
const colorDe = (r: Rango) => COLOR_TIPO[r.tipo_precio?.codigo ?? ''] ?? COLOR_OTRO;

const bs = (n: number | null) =>
    n === null ? 'Sin precio' : `Bs ${n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const textoRango = (r: Rango) => {
    if (r.cantidad_maxima === null) return `${r.cantidad_minima} o más`;
    return r.cantidad_maxima === r.cantidad_minima ? `${r.cantidad_minima}` : `${r.cantidad_minima} a ${r.cantidad_maxima}`;
};
const fecha = (iso: string) => iso.split('-').reverse().join('/');
const textoVigencia = (r: Rango) => {
    if (r.vigencia_inicio && r.vigencia_fin) return `${fecha(r.vigencia_inicio)} al ${fecha(r.vigencia_fin)}`;
    if (r.vigencia_inicio) return `Desde ${fecha(r.vigencia_inicio)}`;
    if (r.vigencia_fin) return `Hasta ${fecha(r.vigencia_fin)}`;
    return 'Siempre';
};

/** Huecos, cruces y precios que faltan. Los rangos llegan ordenados por cantidad mínima. */
const avisosDe = (rangos: Rango[]): string[] => {
    const avisos: string[] = [];
    const vigentes = rangos.filter((r) => r.vigente);
    vigentes.forEach((r, i) => {
        if (!r.precio_unitario) avisos.push(`El rango ${textoRango(r)} no tiene precio cargado (${r.tipo_precio?.nombre ?? 'sin tipo'}).`);
        const siguiente = vigentes[i + 1];
        if (!siguiente) return;
        if (r.cantidad_maxima === null || r.cantidad_maxima >= siguiente.cantidad_minima) {
            avisos.push(`Los rangos ${textoRango(r)} y ${textoRango(siguiente)} se cruzan.`);
        } else if (r.cantidad_maxima + 1 < siguiente.cantidad_minima) {
            const desde = r.cantidad_maxima + 1;
            const hasta = siguiente.cantidad_minima - 1;
            avisos.push(desde === hasta ? `Falta un rango para ${desde} unidades.` : `Falta un rango entre ${desde} y ${hasta} unidades.`);
        }
    });
    return avisos;
};

const coincide = (p: ProductoBase, palabras: string[]) => {
    const texto = sinAcentos(`${p.nombre} ${p.sku ?? ''} ${p.id}`);
    return palabras.every((palabra) => texto.includes(palabra));
};

export default function PrecioRangoIndex({ conRangos, sinRangos, productoSeleccionadoId }: Props) {
    const [busqueda, setBusqueda] = useState('');
    const [vista, setVista] = useState<'con' | 'sin' | 'revisar'>(() =>
        sinRangos.some((p) => p.id === productoSeleccionadoId) ? 'sin' : 'con',
    );
    const [abiertos, setAbiertos] = useState<Set<number>>(() => new Set(productoSeleccionadoId ? [productoSeleccionadoId] : []));
    const [porEliminar, setPorEliminar] = useState<{ producto: ProductoConRangos; rango: Rango } | null>(null);
    const [eliminando, setEliminando] = useState(false);

    // Al volver de crear o editar un rango, mostrar ese producto
    useEffect(() => {
        if (productoSeleccionadoId) document.getElementById(`producto-${productoSeleccionadoId}`)?.scrollIntoView({ block: 'center' });
    }, [productoSeleccionadoId]);

    const avisos = useMemo(() => new Map(conRangos.map((p) => [p.id, avisosDe(p.rangos)])), [conRangos]);
    const palabras = useMemo(() => sinAcentos(busqueda).split(/\s+/).filter(Boolean), [busqueda]);

    const conFiltrados = useMemo(() => conRangos.filter((p) => coincide(p, palabras)), [conRangos, palabras]);
    const sinFiltrados = useMemo(() => sinRangos.filter((p) => coincide(p, palabras)), [sinRangos, palabras]);
    const revisarFiltrados = useMemo(() => conFiltrados.filter((p) => avisos.get(p.id)?.length), [conFiltrados, avisos]);
    const hayPorRevisar = [...avisos.values()].some((a) => a.length > 0);

    const visibles = vista === 'revisar' ? revisarFiltrados : conFiltrados;
    const vacio = vista === 'sin' ? sinFiltrados.length === 0 : visibles.length === 0;

    const alternar = (id: number) =>
        setAbiertos((prev) => {
            const nuevo = new Set(prev);
            if (!nuevo.delete(id)) nuevo.add(id);
            return nuevo;
        });

    const eliminar = async () => {
        if (!porEliminar || eliminando) return;
        setEliminando(true);
        try {
            await axios.delete(precioRangoService.destroyParaProductoUrl(porEliminar.producto.id, porEliminar.rango.id));
            toast.success('Rango eliminado');
            setPorEliminar(null);
            router.reload({ only: ['conRangos', 'sinRangos'] });
        } catch (err: unknown) {
            toast.error((axios.isAxiosError(err) && err.response?.data?.message) || 'No se pudo eliminar el rango');
        } finally {
            setEliminando(false);
        }
    };

    const pestanas = [
        { id: 'con' as const, texto: 'Con rangos', total: conFiltrados.length },
        { id: 'sin' as const, texto: 'Sin rangos', total: sinFiltrados.length },
        ...(hayPorRevisar || vista === 'revisar' ? [{ id: 'revisar' as const, texto: 'Por revisar', total: revisarFiltrados.length }] : []),
    ];

    return (
        <AppLayout breadcrumbs={[{ title: 'Rangos de precios', href: '/precio-rango' }]}>
            <Head title="Rangos de precios" />

            <div className="mx-auto w-full space-y-3 p-3 sm:p-4 lg:w-[min(100%,80vw_+_2rem)]">
                {/* Cabecera */}
                <div className={`${CARD} flex flex-wrap items-center gap-3 p-4`}>
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400">
                        <Layers className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Rangos de precios</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Precio según la cantidad que se lleva. No se aplican a CLIENTE GENERAL.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link href="/precio-rango/import-csv" className={BOTON}>
                            <Upload className="h-4 w-4" /> Importar CSV
                        </Link>
                        <Link
                            href="/precio-rango/create"
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-sm font-medium text-white hover:bg-violet-700"
                        >
                            <Plus className="h-4 w-4" /> Nuevo rango
                        </Link>
                    </div>
                </div>

                <div className={`${CARD} overflow-hidden`}>
                    {/* Filtros */}
                    <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3 dark:border-white/[0.06]">
                        <div className="relative min-w-[220px] flex-1">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <input
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                placeholder="Buscar producto por nombre, SKU o ID"
                                aria-label="Buscar producto"
                                className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-8 pl-8 text-sm text-slate-900 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:ring-white/10"
                            />
                            {busqueda && (
                                <button
                                    type="button"
                                    onClick={() => setBusqueda('')}
                                    aria-label="Limpiar búsqueda"
                                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                        <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-white/[0.04]">
                            {pestanas.map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    aria-pressed={vista === p.id}
                                    onClick={() => setVista(p.id)}
                                    className={`rounded-md px-2.5 py-1 text-sm ${
                                        vista === p.id
                                            ? 'bg-white font-medium text-slate-900 shadow-sm dark:bg-white/[0.1] dark:text-slate-100'
                                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                                    }`}
                                >
                                    {p.texto}{' '}
                                    <span className={`${NUM} text-xs ${p.id === 'revisar' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>
                                        {p.total}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {vacio && (
                        <p className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                            {busqueda ? `Ningún producto coincide con "${busqueda}" en esta lista.` : 'No hay productos en esta lista.'}
                        </p>
                    )}

                    {/* Productos sin rangos */}
                    {vista === 'sin' && (
                        <ul className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                            {sinFiltrados.map((p) => (
                                <li key={p.id} id={`producto-${p.id}`} className="flex items-center gap-3 px-4 py-2">
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{p.nombre}</p>
                                        <p className={`${NUM} text-xs text-slate-500`}>{p.sku ?? `#${p.id}`}</p>
                                    </div>
                                    <Link href={`/precio-rango/create?producto_id=${p.id}`} className={BOTON}>
                                        <Plus className="h-4 w-4" /> Agregar rango
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}

                    {/* Productos con rangos */}
                    {vista !== 'sin' && (
                        <ul className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                            {visibles.map((p) => (
                                <FilaProducto
                                    key={p.id}
                                    producto={p}
                                    avisos={avisos.get(p.id) ?? []}
                                    abierto={abiertos.has(p.id)}
                                    onAlternar={() => alternar(p.id)}
                                    onEliminar={(rango) => setPorEliminar({ producto: p, rango })}
                                />
                            ))}
                        </ul>
                    )}
                </div>
            </div>

            <AlertDialog open={porEliminar !== null} onOpenChange={(o) => !o && !eliminando && setPorEliminar(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar este rango?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {porEliminar &&
                                `${porEliminar.producto.nombre}: ${textoRango(porEliminar.rango)} unidades, ${porEliminar.rango.tipo_precio?.nombre ?? 'sin tipo'} (${bs(porEliminar.rango.precio_unitario)}). Dejará de aplicarse en las ventas.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={eliminando}>Cancelar</AlertDialogCancel>
                        <button
                            type="button"
                            onClick={eliminar}
                            disabled={eliminando}
                            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-rose-600 px-4 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                            {eliminando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            {eliminando ? 'Eliminando…' : 'Sí, eliminar'}
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppLayout>
    );
}

interface FilaProductoProps {
    producto: ProductoConRangos;
    avisos: string[];
    abierto: boolean;
    onAlternar: () => void;
    onEliminar: (rango: Rango) => void;
}

/** Un producto con sus rangos a la vista; al abrirlo se pueden editar o eliminar. */
function FilaProducto({ producto: p, avisos, abierto, onAlternar, onEliminar }: FilaProductoProps) {
    return (
        <li id={`producto-${p.id}`}>
            <button
                type="button"
                onClick={onAlternar}
                aria-expanded={abierto}
                className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 text-left hover:bg-slate-50/70 lg:flex-nowrap dark:hover:bg-white/[0.02]"
            >
                <ChevronRight className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${abierto ? 'rotate-90' : ''}`} />
                <MiniaturaProducto url={p.imagen} nombre={p.nombre} />
                <div className="min-w-0 flex-1 lg:w-72 lg:flex-none">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100" title={p.nombre}>
                        {p.nombre}
                    </p>
                    <p className={`${NUM} text-xs text-slate-500`}>
                        {p.sku ?? `#${p.id}`}
                        {!p.activo && <span className="ml-2 font-sans text-rose-600 dark:text-rose-400">Desactivado</span>}
                    </p>
                </div>
                <div className="flex w-full flex-wrap gap-1.5 lg:w-auto lg:flex-1">
                    {p.rangos.map((r) => (
                        <span
                            key={r.id}
                            title={`${r.tipo_precio?.nombre ?? 'Sin tipo'}${r.vigente ? '' : ' · fuera de vigencia'}`}
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs ${colorDe(r)} ${r.vigente ? '' : 'line-through opacity-50'}`}
                        >
                            {textoRango(r)}
                            <span className={`${NUM} font-semibold`}>{bs(r.precio_unitario)}</span>
                        </span>
                    ))}
                </div>
                {avisos.length > 0 && (
                    <span title={avisos.join('\n')} className="inline-flex shrink-0 items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="h-3.5 w-3.5" /> Revisar
                    </span>
                )}
            </button>

            {abierto && (
                <div className="space-y-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3 lg:pl-11 dark:border-white/[0.05] dark:bg-white/[0.015]">
                    {avisos.length > 0 && (
                        <ul className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/[0.07] dark:text-amber-300">
                            {avisos.map((a) => (
                                <li key={a}>{a}</li>
                            ))}
                        </ul>
                    )}
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="text-[11px] tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                <tr>
                                    <th className="py-1.5 pr-3 text-left font-medium">Cantidad</th>
                                    <th className="px-3 py-1.5 text-left font-medium">Tipo de precio</th>
                                    <th className="px-3 py-1.5 text-right font-medium">Precio</th>
                                    <th className="px-3 py-1.5 text-left font-medium">Vigencia</th>
                                    <th className="w-20 py-1.5">
                                        <span className="sr-only">Acciones</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                {p.rangos.map((r) => (
                                    <tr key={r.id}>
                                        <td className="py-1.5 pr-3 font-medium whitespace-nowrap text-slate-900 dark:text-slate-100">{textoRango(r)}</td>
                                        <td className="px-3 py-1.5">
                                            <span className={`rounded-md border px-2 py-0.5 text-xs whitespace-nowrap ${colorDe(r)}`}>
                                                {r.tipo_precio?.nombre ?? 'Sin tipo'}
                                            </span>
                                        </td>
                                        <td
                                            className={`${NUM} px-3 py-1.5 text-right font-semibold whitespace-nowrap text-slate-900 dark:text-slate-100`}
                                        >
                                            {bs(r.precio_unitario)}
                                        </td>
                                        <td className="px-3 py-1.5 whitespace-nowrap text-slate-600 dark:text-slate-300">
                                            {textoVigencia(r)}
                                            {!r.vigente && <span className="ml-2 text-xs text-rose-600 dark:text-rose-400">No vigente</span>}
                                        </td>
                                        <td className="py-1.5 text-right whitespace-nowrap">
                                            <Link
                                                href={`/precio-rango/${r.id}/edit?producto_id=${p.id}`}
                                                title="Editar rango"
                                                aria-label={`Editar rango ${textoRango(r)} de ${p.nombre}`}
                                                className="inline-flex rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-white/[0.06] dark:hover:text-slate-100"
                                            >
                                                <Pencil className="h-4 w-4" />
                                            </Link>
                                            <button
                                                type="button"
                                                onClick={() => onEliminar(r)}
                                                title="Eliminar rango"
                                                aria-label={`Eliminar rango ${textoRango(r)} de ${p.nombre}`}
                                                className="inline-flex rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <Link href={`/precio-rango/create?producto_id=${p.id}`} className={BOTON}>
                        <Plus className="h-4 w-4" /> Agregar rango
                    </Link>
                </div>
            )}
        </li>
    );
}
