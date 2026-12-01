import { Button } from '@/presentation/components/ui/button';
import { CupSoda, ExternalLink, Plus, ShoppingBasket, Trash2, type LucideIcon } from 'lucide-react';
import { useState } from 'react';

export interface StockPrestableAlmacen {
    almacen_nombre: string;
    disponible: number;
    sin_liquido: number;
    prestado_clientes: number;
    prestado_eventos: number;
    deuda_proveedor: number;
    danados_clientes: number;
    danados_eventos: number;
    danados_proveedores: number;
}

/** Resumen de stock de un prestable (tabla prestable_stock), sumado en todos los almacenes */
export interface StockPrestable {
    disponible: number;
    con_liquido: number;
    sin_liquido: number;
    prestado_clientes: number;
    prestado_eventos: number;
    deuda_proveedor: number;
    danados_clientes: number;
    danados_eventos: number;
    danados_proveedores: number;
    almacenes: StockPrestableAlmacen[];
}

export interface PrestableRelacionado {
    prestable_id: number;
    nombre?: string;
    codigo?: string | null;
    tipo?: string | null;
    orden: number;
    stock?: StockPrestable | null;
}

export interface PrestableDisponible {
    id: number;
    nombre: string;
    codigo?: string | null;
    tipo?: string | null;
    stock?: StockPrestable | null;
}

interface PrestablesRelacionadosProps {
    value: PrestableRelacionado[];
    onChange: (next: PrestableRelacionado[]) => void;
    disponibles: PrestableDisponible[];
}

/** Orden de visualización: canastillas primero, luego embases, y el resto al final */
function ordenTipo(tipo?: string | null): number {
    switch ((tipo ?? '').toUpperCase()) {
        case 'CANASTILLA':
            return 0;
        case 'EMBASES':
        case 'EMBASE':
            return 1;
        default:
            return 2;
    }
}

function iconoTipo(tipo?: string | null): LucideIcon {
    switch ((tipo ?? '').toUpperCase()) {
        case 'CANASTILLA':
            return ShoppingBasket;
        case 'EMBASES':
        case 'EMBASE':
            return CupSoda;
        default:
            return Plus;
    }
}

/** Celda numérica: "—" si no hay stock registrado; en rojo/ámbar cuando hay dañados o deuda */
function Numero({ valor, stock, tono }: { valor?: number; stock?: StockPrestable | null; tono?: 'alerta' | 'peligro' }) {
    if (!stock) {
        return <span className="text-muted-foreground">—</span>;
    }
    const clase = tono === 'peligro' && valor ? 'text-destructive' : tono === 'alerta' && valor ? 'text-amber-500' : 'text-foreground';
    return <span className={`font-semibold tabular-nums ${clase}`}>{valor ?? 0}</span>;
}

/**
 * Edición de la relación Producto ↔ Prestables (tabla productos_relacionado_prestables).
 */
export default function PrestablesRelacionados({ value, onChange, disponibles }: PrestablesRelacionadosProps) {
    const [seleccionNueva, setSeleccionNueva] = useState<string>('');

    const idsSeleccionados = new Set(value.map((v) => v.prestable_id));
    const opcionesLibres = disponibles.filter((d) => !idsSeleccionados.has(d.id));

    const agregar = () => {
        const id = Number(seleccionNueva);
        const prestable = disponibles.find((d) => d.id === id);
        if (!prestable) return;

        onChange([
            ...value,
            {
                prestable_id: prestable.id,
                nombre: prestable.nombre,
                codigo: prestable.codigo ?? null,
                tipo: prestable.tipo ?? null,
                stock: prestable.stock ?? null,
                orden: value.length,
            },
        ]);
        setSeleccionNueva('');
    };

    const quitar = (index: number) => {
        onChange(value.filter((_, i) => i !== index));
    };

    const encabezados = [
        'Prestable',
        'Disponible',
        'Sin líquido',
        'Prest. clientes',
        'Prest. eventos',
        'Deuda prov.',
        'Dañados clientes',
        'Dañados eventos',
        'Dañados prov.',
        '',
    ];

    return (
        <div className="space-y-4">
            <div>
                <h3 className="text-sm font-semibold text-foreground">Prestables relacionados</h3>
                <p className="text-xs text-muted-foreground">
                    Prestables en los que puede estar este producto. Los cambios se guardan al guardar el producto.
                </p>
            </div>

            {value.length === 0 ? (
                <p className="rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                    Este producto no tiene prestables relacionados.
                </p>
            ) : (
                <div className="overflow-x-auto rounded-md border border-border">
                    <table className="w-full text-sm">
                        <thead className="bg-muted/50 text-xs text-muted-foreground">
                            <tr>
                                {encabezados.map((h, i) => (
                                    <th
                                        key={i}
                                        className={`whitespace-nowrap px-3 py-2 font-medium ${i === 0 ? 'text-left' : 'text-right'}`}
                                    >
                                        {h}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {value
                                .map((rel, index) => ({ rel, index }))
                                .sort((a, b) => ordenTipo(a.rel.tipo) - ordenTipo(b.rel.tipo) || a.index - b.index)
                                .map(({ rel, index }) => {
                                const s = rel.stock;
                                const Icono = iconoTipo(rel.tipo);
                                return (
                                    <tr key={rel.prestable_id} className="hover:bg-accent/40">
                                        <td className="px-3 py-2" title={s?.almacenes.map((a) => a.almacen_nombre).join(', ') || undefined}>
                                            <a
                                                href={`/prestamos/prestables/${rel.prestable_id}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                title="Abrir prestable en una nueva pestaña"
                                                className="flex items-center gap-2 font-medium text-foreground hover:text-primary hover:underline"
                                            >
                                                <Icono className="h-4 w-4 shrink-0 text-primary" />
                                                {rel.nombre ?? `Prestable #${rel.prestable_id}`}
                                                <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" />
                                            </a>
                                            <div className="pl-6 text-xs text-muted-foreground">{[rel.codigo, rel.tipo].filter(Boolean).join(' · ') || '—'}</div>
                                        </td>
                                        <td className="px-3 py-2 text-right">
                                            <Numero valor={s?.disponible} stock={s} />
                                        </td>
                                        <td className="px-3 py-2 text-right">
                                            <Numero valor={s?.sin_liquido} stock={s} />
                                        </td>
                                        <td className="px-3 py-2 text-right">
                                            <Numero valor={s?.prestado_clientes} stock={s} />
                                        </td>
                                        <td className="px-3 py-2 text-right">
                                            <Numero valor={s?.prestado_eventos} stock={s} />
                                        </td>
                                        <td className="px-3 py-2 text-right">
                                            <Numero valor={s?.deuda_proveedor} stock={s} tono="alerta" />
                                        </td>
                                        <td className="px-3 py-2 text-right">
                                            <Numero valor={s?.danados_clientes} stock={s} tono="peligro" />
                                        </td>
                                        <td className="px-3 py-2 text-right">
                                            <Numero valor={s?.danados_eventos} stock={s} tono="peligro" />
                                        </td>
                                        <td className="px-3 py-2 text-right">
                                            <Numero valor={s?.danados_proveedores} stock={s} tono="peligro" />
                                        </td>
                                        <td className="px-3 py-2 text-right">
                                            <Button type="button" variant="ghost" size="icon" onClick={() => quitar(index)} title="Quitar prestable">
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            <div className="flex items-center gap-2">
                <select
                    value={seleccionNueva}
                    onChange={(e) => setSeleccionNueva(e.target.value)}
                    disabled={opcionesLibres.length === 0}
                    className="h-9 flex-1 rounded-md border border-input bg-transparent px-3 text-sm outline-none disabled:opacity-50"
                >
                    <option value="">
                        {opcionesLibres.length === 0 ? 'No hay más prestables disponibles' : 'Seleccionar prestable…'}
                    </option>
                    {opcionesLibres.map((p) => (
                        <option key={p.id} value={p.id}>
                            {p.nombre}
                            {p.codigo ? ` (${p.codigo})` : ''}
                        </option>
                    ))}
                </select>
                <Button type="button" variant="outline" onClick={agregar} disabled={!seleccionNueva}>
                    <Plus className="mr-1 h-4 w-4" />
                    Agregar
                </Button>
            </div>
        </div>
    );
}
