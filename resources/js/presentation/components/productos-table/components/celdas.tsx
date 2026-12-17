import { ChevronDown, ClipboardList, ExternalLink, Package, Pill, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { DetalleProducto } from '../types';
import { BTN_ACCION, INPUT, nombreDe, stockDeLinea } from '../utils';

// ── Input numérico ───────────────────────────────────────────────────────
// Mientras tiene el foco muestra lo que se escribe (permite "12." o vacío); al salir vuelve al valor formateado.
// Cada cambio válido se informa con onValor; onSalir recibe el valor final al perder el foco.
interface InputNumericoProps {
    valor: number;
    onValor: (valor: number) => void;
    onSalir?: (valor: number) => void;
    formatear?: (valor: number) => string;
    entero?: boolean;
    disabled?: boolean;
    etiqueta: string;
    placeholder?: string;
    title?: string;
    className?: string;
}

const NUMERO_VALIDO = /^\d*\.?\d*$/;

export function InputNumerico({
    valor,
    onValor,
    onSalir,
    formatear = String,
    entero = false,
    disabled = false,
    etiqueta,
    placeholder,
    title,
    className = '',
}: InputNumericoProps) {
    const [borrador, setBorrador] = useState<string | null>(null);
    const aNumero = (texto: string) => (texto === '' ? 0 : parseFloat(texto));

    return (
        <input
            type="text"
            inputMode={entero ? 'numeric' : 'decimal'}
            data-campo-fila
            aria-label={etiqueta}
            title={title}
            disabled={disabled}
            placeholder={placeholder}
            value={borrador ?? formatear(valor)}
            onFocus={(e) => {
                setBorrador(formatear(valor));
                e.currentTarget.select();
            }}
            onChange={(e) => {
                // Enteros: se descarta la parte decimal y cualquier carácter no numérico
                const texto = entero ? e.target.value.split(/[.,]/)[0].replace(/\D/g, '') : e.target.value.replace(',', '.');
                setBorrador(texto);
                if (NUMERO_VALIDO.test(texto)) onValor(aNumero(texto));
            }}
            onBlur={() => {
                if (onSalir && borrador !== null && NUMERO_VALIDO.test(borrador)) onSalir(aNumero(borrador));
                setBorrador(null);
            }}
            className={`${INPUT} text-right ${className}`}
        />
    );
}

// ── Miniatura del producto ───────────────────────────────────────────────
// Sin imagen, o si no carga, muestra un ícono neutro del mismo tamaño (las filas no saltan)
export function MiniaturaProducto({ url, nombre, tamano = 'md' }: { url?: string | null; nombre?: string; tamano?: 'sm' | 'md' }) {
    const [fallo, setFallo] = useState(false);
    const caja = tamano === 'sm' ? 'h-8 w-8' : 'h-10 w-10';
    if (!url || fallo) {
        return (
            <div
                className={`${caja} flex shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500`}
            >
                <Package className="h-4 w-4" />
            </div>
        );
    }
    return (
        <img
            src={url}
            alt={nombre || ''}
            loading="lazy"
            onError={() => setFallo(true)}
            className={`${caja} shrink-0 rounded-md bg-white object-contain ring-1 ring-slate-200 dark:ring-slate-700`}
        />
    );
}

// ── Producto: nombre, SKU, código de barras y datos de farmacia ─────────
interface CeldaProductoProps {
    detalle: DetalleProducto;
    className: string;
    enlaceEditar: boolean;
    mostrarIdYMarca?: boolean;
    resumirDatos?: boolean;
    es_farmacia?: boolean;
}

export function CeldaProducto({
    detalle,
    className,
    enlaceEditar,
    mostrarIdYMarca = false,
    resumirDatos = false,
    es_farmacia = false,
}: CeldaProductoProps) {
    const p = detalle.producto;
    const sku = p?.sku || p?.codigo;
    const marca = nombreDe(p?.marca);
    const categoria = nombreDe(p?.categoria);
    const unidad = detalle.unidad_medida_nombre || nombreDe(p?.unidad_medida);
    const enlace = `/productos/${detalle.producto_id}/edit`;
    const enlaceProps = { href: enlace, target: '_blank', rel: 'noopener noreferrer' } as const;

    return (
        <td className={`${className} min-w-[200px]`}>
            <div className="flex items-center gap-2.5">
                <MiniaturaProducto url={p?.imagen} nombre={p?.nombre} />
                <div className="min-w-0">
                    <div
                        className="leading-snug font-medium text-slate-900 dark:text-slate-100"
                        title={resumirDatos ? [marca, categoria, unidad].filter(Boolean).join(' · ') || undefined : undefined}
                    >
                        {enlaceEditar && p ? (
                            <a
                                {...enlaceProps}
                                title="Editar producto (se abre en otra pestaña)"
                                className="hover:text-sky-700 hover:underline dark:hover:text-sky-400"
                            >
                                {p.nombre}
                            </a>
                        ) : (
                            p?.nombre || 'Producto no encontrado'
                        )}
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {sku &&
                            (enlaceEditar && !mostrarIdYMarca ? (
                                <a {...enlaceProps} className="font-mono uppercase hover:underline">
                                    {sku}
                                </a>
                            ) : (
                                <span className="font-mono uppercase">{sku}</span>
                            ))}
                        {mostrarIdYMarca && (
                            <a
                                {...enlaceProps}
                                title="Editar producto en otra pestaña"
                                className="inline-flex items-center gap-0.5 hover:text-sky-700 hover:underline dark:hover:text-sky-400"
                            >
                                ID {detalle.producto_id}
                                <ExternalLink className="h-3 w-3" />
                            </a>
                        )}
                        {p?.codigo_barras && p.codigo_barras !== p.sku && (
                            <span className="font-mono" title="Código de barras">
                                {p.codigo_barras}
                            </span>
                        )}
                        {mostrarIdYMarca && (marca || categoria) && <span>{[marca, categoria].filter(Boolean).join(' · ')}</span>}
                    </div>

                    {es_farmacia && (p?.principio_activo || p?.uso_de_medicacion) && (
                        <div className="mt-1 space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                            {p?.principio_activo && (
                                <div className="flex items-center gap-1">
                                    <Pill className="h-3 w-3 text-slate-400" />
                                    P.A.: {p.principio_activo}
                                </div>
                            )}
                            {p?.uso_de_medicacion && (
                                <div className="flex items-center gap-1">
                                    <ClipboardList className="h-3 w-3 text-slate-400" />
                                    Uso: {p.uso_de_medicacion}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </td>
    );
}

// ── Disponibilidad ───────────────────────────────────────────────────────
// Compras: el color depende solo del stock. Ventas: de la cantidad pedida frente a lo disponible.
interface CeldaStockProps {
    detalle: DetalleProducto;
    className: string;
    modo: 'compra' | 'venta';
    oculto?: boolean;
    children?: ReactNode;
}

export function CeldaStock({ detalle, className, modo, oculto = false, children }: CeldaStockProps) {
    const s = stockDeLinea(detalle);
    const pedido = Number(detalle.cantidad || 0);
    // Semáforo. Compras: solo el stock. Ventas: lo pedido frente a lo disponible
    // (rojo = no alcanza, ámbar = queda poco: menos de lo pedido tras esta venta, verde = sobra).
    const nivel: 'rojo' | 'ambar' | 'verde' =
        modo === 'compra'
            ? s.disponible <= 0
                ? 'rojo'
                : s.disponible < 5
                  ? 'ambar'
                  : 'verde'
            : s.faltante > 0
              ? 'rojo'
              : s.sobrante < Math.max(pedido, 1)
                ? 'ambar'
                : 'verde';
    const tono = { rojo: 'bg-rose-500', ambar: 'bg-amber-500', verde: 'bg-emerald-500' }[nivel];
    const tonoNumero = {
        rojo: 'text-rose-600 dark:text-rose-400',
        ambar: 'text-amber-600 dark:text-amber-400',
        verde: 'text-slate-900 dark:text-slate-100',
    }[nivel];
    const ayuda = modo === 'venta' && nivel === 'ambar' ? ' · Queda poco stock tras esta venta' : '';

    return (
        <td className={`${className} whitespace-nowrap`}>
            {!oculto && (
                <div title={`Disponible: ${s.disponible} · Reservado: ${s.reservado} · Total: ${s.total}${ayuda}`}>
                    <div className="flex items-center gap-1.5">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tono}`} />
                        <span className={`font-medium tabular-nums ${tonoNumero}`}>{s.disponible}</span>
                    </div>
                    {modo === 'compra' ? (
                        <div className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                            {s.reservado} res. · {s.total} total
                        </div>
                    ) : (
                        s.faltante > 0 && <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400">Faltan {s.faltante}</div>
                    )}
                </div>
            )}
            {children}
        </td>
    );
}

// ── Acciones: expandir combo, extras y quitar ────────────────────────────
interface CeldaAccionesProps {
    className: string;
    readOnly: boolean;
    esCombo: boolean;
    comboExpandido: boolean;
    onToggleCombo: () => void;
    onQuitar: () => void;
    children?: ReactNode;
}

export function CeldaAcciones({ className, readOnly, esCombo, comboExpandido, onToggleCombo, onQuitar, children }: CeldaAccionesProps) {
    return (
        <td className={`${className} w-px pl-1 whitespace-nowrap`}>
            <div className="flex items-center justify-end gap-0.5">
                {esCombo && (
                    <button
                        type="button"
                        onClick={onToggleCombo}
                        className={BTN_ACCION}
                        title={comboExpandido ? 'Ocultar componentes' : 'Mostrar componentes'}
                    >
                        <ChevronDown className={`h-4 w-4 transition-transform ${comboExpandido ? 'rotate-180' : ''}`} />
                    </button>
                )}
                {children}
                <button
                    type="button"
                    disabled={readOnly}
                    onClick={onQuitar}
                    className={`${BTN_ACCION} hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-900/20 dark:hover:text-rose-400`}
                    title="Quitar producto"
                    aria-label="Quitar producto"
                >
                    <Trash2 className="h-4 w-4" />
                </button>
            </div>
        </td>
    );
}

// Enter pasa al siguiente campo de la fila; desde el último vuelve al buscador de productos
export const avanzarConEnter = (e: React.KeyboardEvent<HTMLTableRowElement>) => {
    const actual = e.target as HTMLInputElement;
    if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || !actual.matches('[data-campo-fila]')) return;
    e.preventDefault();
    const campos = Array.from(e.currentTarget.querySelectorAll<HTMLInputElement>('[data-campo-fila]:not(:disabled)'));
    const siguiente = campos[campos.indexOf(actual) + 1] ?? document.querySelector<HTMLInputElement>('[data-buscador-productos]');
    siguiente?.focus();
    if (siguiente?.type === 'text') siguiente.select();
};
