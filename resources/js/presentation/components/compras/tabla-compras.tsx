import { useAuth } from '@/application/hooks/use-auth';
import { ComprasService } from '@/infrastructure/services/compras.service';
import { formatCurrencyExacto } from '@/lib/utils';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/presentation/components/ui/dropdown-menu';
import { Link, router } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    ChevronLeft,
    ChevronRight,
    Copy,
    Edit,
    Eye,
    FileText,
    MoreHorizontal,
    Package,
    Plus,
    Printer,
    RotateCcw,
    ShoppingCart,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-toastify';
import AnularCompraModal, { type ErrorAnulacion } from './AnularCompraModal';
import EliminarCompraDialog from './eliminar-compra-dialog';

import type { Compra } from '@/domain/entities/compras';
import type { Pagination } from '@/domain/entities/shared';

const comprasService = new ComprasService();

interface Props {
    compras?: Compra[];
    // Datos de paginación (resumen, filas por página y paginador)
    paginacion?: Pagination<Compra>;
    sortBy?: string;
    sortDir?: string;
    className?: string;
}

// ── Estilos ──────────────────────────────────────────────────────────────
const TH = 'px-4 py-2 text-left text-[11px] font-medium tracking-wider whitespace-nowrap text-slate-500 uppercase dark:text-slate-400';
const TD = 'px-4 py-2.5 align-middle';
const ICON_BTN =
    'inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:text-slate-500 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const PILL = 'inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset';

const TONOS_ESTADO: Record<string, string> = {
    APROBADO: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900',
    PENDIENTE: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900',
    BORRADOR: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
    ANULADO: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
    CANCELADO: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
    FACTURADO: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-900',
};

// Estados en los que la compra ya no se puede editar (igual que en create.tsx)
const ESTADOS_SOLO_LECTURA = ['FACTURADO', 'CANCELADO', 'ANULADO', 'ANULADA'];
const ESTADOS_ANULADOS = ['ANULADO', 'ANULADA', 'CANCELADO', 'CANCELADA'];

const codigoEstado = (compra: Compra) => (compra.estado_documento?.codigo || compra.estado_documento?.nombre || '').toUpperCase();
const estaAprobada = (compra: Compra) => compra.estado_documento?.codigo === 'APROBADO';
const estaAnulada = (compra: Compra) => ESTADOS_ANULADOS.includes(codigoEstado(compra));

// Fecha corta + hora
const formatearFecha = (valor?: string) => {
    if (!valor) return { dia: '—', hora: '' };
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return { dia: '—', hora: '' };
    return {
        dia: fecha.toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' }),
        hora: fecha.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' }),
    };
};

// Columnas ordenables (deben coincidir con sort_by aceptado en CompraController@index).
// Primer clic: los textos ordenan A→Z; números y fechas, del mayor/más reciente al menor.
type CampoOrden = 'id' | 'numero' | 'estado' | 'proveedor' | 'total' | 'created_at';
const PRIMERA_DIRECCION: Record<CampoOrden, 'asc' | 'desc'> = {
    id: 'desc',
    numero: 'desc',
    estado: 'asc',
    proveedor: 'asc',
    total: 'desc',
    created_at: 'desc',
};

function EncabezadoOrdenable({
    campo,
    sortBy,
    sortDir,
    onSort,
    alinear = 'left',
    children,
}: {
    campo: CampoOrden;
    sortBy: string;
    sortDir: string;
    onSort: (campo: CampoOrden) => void;
    alinear?: 'left' | 'right';
    children: React.ReactNode;
}) {
    const activo = sortBy === campo;
    const Icono = !activo ? ArrowUpDown : sortDir === 'asc' ? ArrowUp : ArrowDown;
    return (
        <th
            scope="col"
            aria-sort={activo ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
            className={`${TH} ${alinear === 'right' ? 'text-right' : ''}`}
        >
            <button
                type="button"
                onClick={() => onSort(campo)}
                title={activo ? `Ordenado ${sortDir === 'asc' ? 'ascendente' : 'descendente'}. Clic para invertir` : 'Clic para ordenar'}
                className={`inline-flex items-center gap-1 uppercase transition-colors hover:text-blue-700 dark:hover:text-blue-300 ${activo ? 'text-blue-700 dark:text-blue-300' : ''}`}
            >
                {children}
                <Icono className={`h-3 w-3 ${activo ? '' : 'opacity-40'}`} />
            </button>
        </th>
    );
}

// Cambia un parámetro de la URL conservando el resto (filtros y orden)
const irCon = (cambios: Record<string, string | null>) => {
    const params = new URLSearchParams(window.location.search);
    Object.entries(cambios).forEach(([k, v]) => (v === null ? params.delete(k) : params.set(k, v)));
    comprasService.search(Object.fromEntries(params.entries()));
};

export default function TablaCompras({ compras, paginacion, sortBy = 'created_at', sortDir = 'desc', className = '' }: Props) {
    const { can } = useAuth();
    const [anularModal, setAnularModal] = useState<{ isOpen: boolean; compra?: Compra; duplicarDespues?: boolean }>({ isOpen: false });
    const [errorAnulacion, setErrorAnulacion] = useState<ErrorAnulacion | null>(null);
    const [isAnulando, setIsAnulando] = useState(false);
    const [outputModal, setOutputModal] = useState<{ isOpen: boolean; compra?: Compra }>({ isOpen: false });

    const lista = compras ?? paginacion?.data ?? [];

    // Misma columna: invierte la dirección. Columna nueva: usa su dirección natural. Vuelve a la página 1.
    const handleSort = (campo: CampoOrden) => {
        const nuevaDireccion = sortBy === campo ? (sortDir === 'asc' ? 'desc' : 'asc') : PRIMERA_DIRECCION[campo];
        irCon({ sort_by: campo, sort_dir: nuevaDireccion, page: null });
    };

    const openAnularModal = (compra: Compra, duplicarDespues = false) => {
        setErrorAnulacion(null);
        setAnularModal({ isOpen: true, compra, duplicarDespues });
    };

    const closeAnularModal = () => {
        setAnularModal({ isOpen: false });
        setErrorAnulacion(null);
    };

    const handleAnularCompra = async (motivo?: string) => {
        if (!anularModal.compra) return;

        setIsAnulando(true);
        setErrorAnulacion(null);
        try {
            const response = await fetch(`/compras/${anularModal.compra.id}/anular`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({ motivo }),
            });

            const data = await response.json();

            if (!response.ok) {
                // El motivo se muestra dentro del modal (sigue abierto)
                setErrorAnulacion({ message: data.message || 'Error al anular la compra', motivos: data.motivos });
                return;
            }

            // Anular y duplicar: abrir la copia para rehacer la compra (la original ya quedó ANULADA)
            if (anularModal.duplicarDespues) {
                const compraId = anularModal.compra.id;
                toast.success('Compra anulada. Abriendo copia para rehacerla...');
                closeAnularModal();
                router.visit(`/compras/${compraId}/duplicar`);
                return;
            }

            toast.success('Compra anulada exitosamente');
            closeAnularModal();
            router.reload();
        } catch (error) {
            console.error('Error al anular compra:', error);
            toast.error('Error al anular la compra');
        } finally {
            setIsAnulando(false);
        }
    };

    const orden = { sortBy, sortDir, onSort: handleSort };

    // ── Vacío ────────────────────────────────────────────────────────────
    if (lista.length === 0) {
        return (
            <div
                className={`flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900 ${className}`}
            >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600 ring-1 ring-blue-600/15 ring-inset dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/20">
                    <ShoppingCart className="h-5 w-5" />
                </div>
                <h3 className="mt-3 text-sm font-medium text-slate-900 dark:text-white">Sin compras</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">No hay compras que coincidan con los filtros aplicados.</p>
                {can('compras.create') && (
                    <Link
                        href="/compras/create"
                        className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 px-3 text-xs font-medium text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-700 hover:to-indigo-700 dark:from-blue-500 dark:to-indigo-500 dark:hover:from-blue-400 dark:hover:to-indigo-400"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Nueva compra
                    </Link>
                )}
            </div>
        );
    }

    // Suma de la página sin anuladas (en la moneda de la primera compra; normalmente todas en Bs)
    const sumaPagina = lista.filter((c) => !estaAnulada(c)).reduce((acc, c) => acc + Number(c.total || 0), 0);
    const monedaPagina = lista[0]?.moneda?.codigo;

    return (
        <div className={`overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${className}`}>
            {/* Resumen del listado */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-blue-100 bg-blue-50/40 px-3 py-2 text-xs dark:border-slate-800 dark:bg-white/[0.02]">
                <span className="text-slate-600 dark:text-slate-300">
                    <span className="font-semibold text-slate-900 tabular-nums dark:text-white">
                        {(paginacion?.total ?? lista.length).toLocaleString('es-BO')}
                    </span>{' '}
                    compras
                    {paginacion?.from != null && (
                        <span className="text-slate-400 dark:text-slate-500">
                            {' '}
                            · {paginacion.from}–{paginacion.to}
                        </span>
                    )}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                    Suma en página{' '}
                    <span className="font-semibold text-slate-900 tabular-nums dark:text-white">
                        {formatCurrencyExacto(sumaPagina, monedaPagina)}
                    </span>
                    <span className="text-slate-400 dark:text-slate-500"> (sin anuladas)</span>
                </span>
                {paginacion && (
                    <label className="ml-auto flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                        Filas
                        <select
                            value={paginacion.per_page || 15}
                            onChange={(e) => irCon({ per_page: e.target.value, page: null })}
                            className="h-7 rounded-md border border-slate-200 bg-white px-1.5 text-xs text-slate-700 tabular-nums transition outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:focus:border-blue-400 dark:focus:ring-blue-400/20"
                        >
                            {[15, 25, 50, 100].map((n) => (
                                <option key={n} value={n}>
                                    {n}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
            </div>

            <div className="overflow-x-auto">
                {/* Anchos fijos: el espacio se reparte parejo y Proveedor no se queda con todo */}
                <table className="w-full min-w-[960px] table-fixed">
                    <colgroup>
                        <col className="w-[15%]" />
                        <col className="w-[27%]" />
                        <col className="w-[11%]" />
                        <col className="w-[13%]" />
                        <col className="w-[12%]" />
                        <col className="w-[13%]" />
                        <col className="w-[9%]" />
                    </colgroup>
                    <thead className="border-b border-slate-200 bg-blue-50/80 dark:border-slate-800 dark:bg-[#0e1620]">
                        <tr>
                            <EncabezadoOrdenable campo="id" {...orden}>
                                Compra
                            </EncabezadoOrdenable>
                            <EncabezadoOrdenable campo="proveedor" {...orden}>
                                Proveedor
                            </EncabezadoOrdenable>
                            <EncabezadoOrdenable campo="estado" {...orden}>
                                Estado
                            </EncabezadoOrdenable>
                            <th scope="col" className={TH}>
                                Pago
                            </th>
                            <EncabezadoOrdenable campo="created_at" {...orden}>
                                Fecha
                            </EncabezadoOrdenable>
                            <EncabezadoOrdenable campo="total" alinear="right" {...orden}>
                                Total
                            </EncabezadoOrdenable>
                            <th scope="col" className={TH}>
                                <span className="sr-only">Acciones</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {lista.map((compra, fila) => {
                            const fecha = formatearFecha(compra.created_at);
                            const anulada = estaAnulada(compra);
                            const puedeEditar = can('compras.update') && !ESTADOS_SOLO_LECTURA.includes(codigoEstado(compra));
                            const puedeAnular = can('compras.update') && estaAprobada(compra);
                            const puedeAnularYDuplicar = can('compras.anular') && can('compras.create') && estaAprobada(compra);
                            const credito = compra.tipo_pago?.codigo === 'CREDITO';

                            return (
                                <tr
                                    key={compra.id}
                                    className={`text-sm transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03] ${fila % 2 === 1 ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''} ${anulada ? 'text-slate-400 dark:text-slate-500' : ''}`}
                                >
                                    {/* Compra: folio, número y factura */}
                                    <td className={`${TD} whitespace-nowrap`}>
                                        {can('compras.show') ? (
                                            <Link
                                                href={`/compras/${compra.id}`}
                                                className="font-semibold text-blue-700 tabular-nums hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                            >
                                                #{compra.id}
                                            </Link>
                                        ) : (
                                            <span className="font-semibold text-slate-900 tabular-nums dark:text-white">#{compra.id}</span>
                                        )}
                                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{compra.numero}</div>
                                        {compra.numero_factura && (
                                            <div
                                                className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400"
                                                title="Número de factura del proveedor"
                                            >
                                                <FileText className="h-3 w-3" />
                                                <span className="font-mono">{compra.numero_factura}</span>
                                            </div>
                                        )}
                                    </td>

                                    {/* Proveedor y quién la registró */}
                                    <td className={TD}>
                                        <div
                                            className={`truncate font-medium ${anulada ? '' : 'text-slate-900 dark:text-slate-100'}`}
                                            title={compra.proveedor?.nombre}
                                        >
                                            {compra.proveedor?.nombre ?? 'Sin proveedor'}
                                        </div>
                                        {compra.usuario?.name && (
                                            <div className="truncate text-xs text-slate-500 dark:text-slate-400">por {compra.usuario.name}</div>
                                        )}
                                    </td>

                                    {/* Estado */}
                                    <td className={`${TD} whitespace-nowrap`}>
                                        <span className={`${PILL} ${TONOS_ESTADO[codigoEstado(compra)] ?? TONOS_ESTADO.BORRADOR}`}>
                                            {compra.estado_documento?.nombre ?? 'Sin estado'}
                                        </span>
                                    </td>

                                    {/* Pago */}
                                    <td className={`${TD} whitespace-nowrap`}>
                                        {compra.tipo_pago ? (
                                            <span
                                                className={`${PILL} ${
                                                    credito
                                                        ? 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900'
                                                        : 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700'
                                                }`}
                                            >
                                                {compra.tipo_pago.nombre}
                                            </span>
                                        ) : (
                                            <span className="text-xs text-slate-400">—</span>
                                        )}
                                    </td>

                                    {/* Fecha */}
                                    <td className={`${TD} whitespace-nowrap`}>
                                        <div className={anulada ? '' : 'text-slate-700 dark:text-slate-200'}>{fecha.dia}</div>
                                        <div className="text-xs text-slate-500 tabular-nums dark:text-slate-400">{fecha.hora}</div>
                                    </td>

                                    {/* Total: todos los decimales registrados */}
                                    <td className={`${TD} text-right whitespace-nowrap`}>
                                        <div className={`font-semibold tabular-nums ${anulada ? 'line-through' : 'text-slate-900 dark:text-white'}`}>
                                            {formatCurrencyExacto(Number(compra.total), compra.moneda?.codigo)}
                                        </div>
                                        {Number(compra.descuento) > 0 && (
                                            <div className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                                desc. {formatCurrencyExacto(Number(compra.descuento), compra.moneda?.codigo)}
                                            </div>
                                        )}
                                    </td>

                                    {/* Acciones */}
                                    <td className={`${TD} pr-3 pl-0 whitespace-nowrap`}>
                                        <div className="flex items-center justify-end gap-0.5">
                                            {can('compras.show') && (
                                                <>
                                                    <Link
                                                        href={`/compras/${compra.id}`}
                                                        className={ICON_BTN}
                                                        title="Ver detalle"
                                                        aria-label={`Ver compra ${compra.numero}`}
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        onClick={() => setOutputModal({ isOpen: true, compra })}
                                                        className={ICON_BTN}
                                                        title="Imprimir"
                                                        aria-label={`Imprimir compra ${compra.numero}`}
                                                    >
                                                        <Printer className="h-4 w-4" />
                                                    </button>
                                                </>
                                            )}

                                            {can('compras.delete') && <EliminarCompraDialog compra={compra} onSuccess={() => router.reload()} />}

                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <button
                                                        type="button"
                                                        className={ICON_BTN}
                                                        title="Más acciones"
                                                        aria-label={`Más acciones de la compra ${compra.numero}`}
                                                    >
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end" className="w-52">
                                                    {puedeEditar && (
                                                        <DropdownMenuItem asChild>
                                                            <Link href={`/compras/${compra.id}/edit`}>
                                                                <Edit className="mr-2 h-4 w-4" />
                                                                Editar
                                                            </Link>
                                                        </DropdownMenuItem>
                                                    )}
                                                    {can('compras.create') && (
                                                        <DropdownMenuItem asChild>
                                                            <Link href={`/compras/${compra.id}/duplicar`}>
                                                                <Copy className="mr-2 h-4 w-4" />
                                                                Duplicar
                                                            </Link>
                                                        </DropdownMenuItem>
                                                    )}
                                                    {/* Asignar lotes y vencimientos: solo compras aprobadas */}
                                                    {can('compras.update') && estaAprobada(compra) && (
                                                        <DropdownMenuItem asChild>
                                                            <Link href={`/compras/${compra.id}/editar-lotes`}>
                                                                <Package className="mr-2 h-4 w-4" />
                                                                Asignar lotes
                                                            </Link>
                                                        </DropdownMenuItem>
                                                    )}

                                                    {(puedeAnular || puedeAnularYDuplicar) && <DropdownMenuSeparator />}

                                                    {puedeAnularYDuplicar && (
                                                        <DropdownMenuItem onClick={() => openAnularModal(compra, true)} disabled={isAnulando}>
                                                            <RotateCcw className="mr-2 h-4 w-4" />
                                                            Anular y duplicar
                                                        </DropdownMenuItem>
                                                    )}
                                                    {puedeAnular && (
                                                        <DropdownMenuItem
                                                            onClick={() => openAnularModal(compra)}
                                                            disabled={isAnulando}
                                                            className="text-rose-600 focus:text-rose-700 dark:text-rose-400"
                                                        >
                                                            <AlertCircle className="mr-2 h-4 w-4" />
                                                            Anular
                                                        </DropdownMenuItem>
                                                    )}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {/* Paginación */}
            {paginacion && paginacion.last_page > 1 && (
                <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
                    <span className="text-slate-500 tabular-nums dark:text-slate-400">
                        Página {paginacion.current_page} de {paginacion.last_page}
                    </span>
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={() => irCon({ page: String(paginacion.current_page - 1) })}
                            disabled={paginacion.current_page <= 1}
                            className={`${ICON_BTN} border border-slate-200 disabled:pointer-events-none disabled:opacity-40 dark:border-slate-700`}
                            aria-label="Página anterior"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        {(() => {
                            const maxBotones = 5;
                            let inicio = Math.max(1, paginacion.current_page - Math.floor(maxBotones / 2));
                            const fin = Math.min(paginacion.last_page, inicio + maxBotones - 1);
                            if (fin - inicio < maxBotones - 1) inicio = Math.max(1, fin - maxBotones + 1);
                            const paginas: number[] = [];
                            for (let i = inicio; i <= fin; i++) paginas.push(i);
                            return paginas.map((n) => (
                                <button
                                    key={n}
                                    type="button"
                                    onClick={() => irCon({ page: String(n) })}
                                    aria-current={n === paginacion.current_page ? 'page' : undefined}
                                    className={`h-7 min-w-7 rounded-md px-2 font-medium tabular-nums transition ${
                                        n === paginacion.current_page
                                            ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25 dark:from-blue-500 dark:to-indigo-500'
                                            : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-blue-500/10 dark:hover:text-blue-300'
                                    }`}
                                >
                                    {n}
                                </button>
                            ));
                        })()}
                        <button
                            type="button"
                            onClick={() => irCon({ page: String(paginacion.current_page + 1) })}
                            disabled={paginacion.current_page >= paginacion.last_page}
                            className={`${ICON_BTN} border border-slate-200 disabled:pointer-events-none disabled:opacity-40 dark:border-slate-700`}
                            aria-label="Página siguiente"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            )}

            {/* Modal de anulación */}
            <AnularCompraModal
                isOpen={anularModal.isOpen}
                onClose={closeAnularModal}
                compraNumero={anularModal.compra?.numero || ''}
                onConfirm={handleAnularCompra}
                isLoading={isAnulando}
                error={errorAnulacion}
                duplicarDespues={anularModal.duplicarDespues}
            />

            {/* Modal de exportación/impresión */}
            <OutputSelectionModal
                isOpen={outputModal.isOpen}
                onClose={() => setOutputModal({ isOpen: false })}
                documentoId={outputModal.compra?.id || ''}
                tipoDocumento="compra"
                documentoInfo={{
                    numero: outputModal.compra?.numero,
                    fecha: outputModal.compra?.fecha ? new Date(outputModal.compra.fecha).toLocaleDateString('es-BO') : undefined,
                    monto: outputModal.compra?.total,
                }}
            />
        </div>
    );
}
