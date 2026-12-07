import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';

interface AlmacenItem {
    almacenes_prestables_id: number;
    cantidad: number;
}

interface ModalAlmacenesDetalleProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (almacenes: AlmacenItem[], almacenesEmbase?: AlmacenItem[]) => void;
    prestableNombre: string;
    cantidadTotal: number;
    almacenes: Array<{ id: number; nombre: string; es_proveedor?: boolean }>;
    stockDisponible: Array<{
        almacenes_prestables_id: number;
        cantidad_disponible: number;
    }>;
    almacenesActuales?: AlmacenItem[];
    // Canastilla: sus embases se reparten en los mismos almacenes (cantidad × capacidad)
    esCanastilla?: boolean;
    capacidadCanastilla?: number;
    embaseNombre?: string;
    embaseStockDisponible?: Array<{
        almacenes_prestables_id: number;
        cantidad_disponible: number;
    }>;
}

const n = (v: number) => v.toLocaleString('es-BO');

export default function ModalAlmacenesDetalle({
    isOpen,
    onClose,
    onSave,
    prestableNombre,
    cantidadTotal,
    almacenes,
    stockDisponible,
    almacenesActuales = [],
    esCanastilla = false,
    capacidadCanastilla = 0,
    embaseNombre = '',
    embaseStockDisponible = [],
}: ModalAlmacenesDetalleProps) {
    const [filas, setFilas] = useState<AlmacenItem[]>([]);

    // Copia propia al abrir: editar aquí no toca el estado del formulario hasta guardar
    useEffect(() => {
        if (isOpen) setFilas(almacenesActuales.map((a) => ({ ...a })));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const disponibleEn = (lista: typeof stockDisponible, almacenId: number) =>
        Number(lista.find((s) => Number(s.almacenes_prestables_id) === Number(almacenId))?.cantidad_disponible || 0);

    const embases: AlmacenItem[] =
        esCanastilla && capacidadCanastilla ? filas.map((f) => ({ almacenes_prestables_id: f.almacenes_prestables_id, cantidad: f.cantidad * capacidadCanastilla })) : [];

    const cambiar = (idx: number, cambios: Partial<AlmacenItem>) => setFilas((prev) => prev.map((f, i) => (i === idx ? { ...f, ...cambios } : f)));

    const agregar = () => {
        const usados = new Set(filas.map((f) => Number(f.almacenes_prestables_id)));
        const libre = almacenes.find((a) => !usados.has(a.id));
        if (!libre) return;
        const pendiente = Math.max(0, cantidadTotal - filas.reduce((s, f) => s + f.cantidad, 0));
        setFilas((prev) => [...prev, { almacenes_prestables_id: libre.id, cantidad: pendiente || 1 }]);
    };

    const distribuido = filas.reduce((s, f) => s + f.cantidad, 0);
    const faltan = cantidadTotal - distribuido;
    const sinStock = filas.some((f) => f.cantidad > disponibleEn(stockDisponible, f.almacenes_prestables_id));
    // Se permite repartir menos que el total (devoluciones parciales); nunca más
    const esValido = filas.length > 0 && distribuido > 0 && distribuido <= cantidadTotal;
    const pct = cantidadTotal > 0 ? Math.min(100, (distribuido / cantidadTotal) * 100) : 0;

    const guardar = () => {
        if (!esValido) return;
        onSave(filas, esCanastilla ? embases : undefined);
        onClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-md">
                <DialogHeader className="border-b border-slate-200 px-5 py-4 text-left dark:border-slate-800">
                    <DialogTitle className="text-base font-semibold text-slate-900 dark:text-slate-100">Repartir entre almacenes</DialogTitle>
                    <DialogDescription className="text-[13px] text-slate-500 dark:text-slate-400">
                        {prestableNombre} · {n(cantidadTotal)} en total
                    </DialogDescription>
                </DialogHeader>

                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
                    {/* Filas */}
                    <div>
                        <div className="mb-1.5 grid grid-cols-[minmax(0,1fr)_88px_32px] gap-2 text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">
                            <span>Almacén</span>
                            <span className="text-right">Cantidad</span>
                            <span />
                        </div>
                        {filas.length === 0 && (
                            <p className="rounded-md border border-dashed border-slate-300 px-3 py-3 text-center text-[13px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                Agrega al menos un almacén.
                            </p>
                        )}
                        <div className="space-y-2">
                            {filas.map((f, idx) => {
                                const disponible = disponibleEn(stockDisponible, f.almacenes_prestables_id);
                                const excede = f.cantidad > disponible;
                                const usadosEnOtras = new Set(filas.filter((_, i) => i !== idx).map((x) => Number(x.almacenes_prestables_id)));
                                return (
                                    <div key={idx}>
                                        <div className="grid grid-cols-[minmax(0,1fr)_88px_32px] items-center gap-2">
                                            <select
                                                value={f.almacenes_prestables_id}
                                                onChange={(e) => cambiar(idx, { almacenes_prestables_id: parseInt(e.target.value) })}
                                                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm! text-slate-900 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                            >
                                                {almacenes.map((a) => (
                                                    <option key={a.id} value={a.id} disabled={usadosEnOtras.has(a.id)}>
                                                        {a.nombre}
                                                    </option>
                                                ))}
                                            </select>
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                value={f.cantidad}
                                                onChange={(e) => {
                                                    const v = e.target.value;
                                                    if (v === '' || /^\d+$/.test(v)) cambiar(idx, { cantidad: v === '' ? 0 : parseInt(v) });
                                                }}
                                                onFocus={(e) => e.target.select()}
                                                className={`h-9 w-full rounded-md border bg-white px-2 text-right text-sm! font-medium tabular-nums focus:outline-none dark:bg-slate-900 ${
                                                    excede
                                                        ? 'border-rose-300 text-rose-700 focus:border-rose-400 dark:border-rose-800 dark:text-rose-300'
                                                        : 'border-slate-200 text-slate-900 focus:border-slate-400 dark:border-slate-700 dark:text-slate-100'
                                                }`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setFilas((prev) => prev.filter((_, i) => i !== idx))}
                                                title="Quitar almacén"
                                                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                        <p className={`mt-0.5 text-[12px] tabular-nums ${excede ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>
                                            {excede ? `Solo hay ${n(disponible)} disponibles` : `${n(disponible)} disponibles`}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                        {filas.length < almacenes.length && (
                            <button
                                type="button"
                                onClick={agregar}
                                className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100"
                            >
                                <Plus className="h-3.5 w-3.5" /> Agregar almacén
                            </button>
                        )}
                    </div>

                    {/* Embases que acompañan a la canastilla */}
                    {esCanastilla && embases.length > 0 && (
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800">
                            <p className="border-b border-slate-200 px-3 py-2 text-[13px] dark:border-slate-800">
                                <span className="font-medium text-slate-800 dark:text-slate-200">{embaseNombre || 'Embases'}</span>
                                <span className="text-slate-500 dark:text-slate-400">
                                    {' '}
                                    · {n(embases.reduce((s, e) => s + e.cantidad, 0))} ({capacidadCanastilla} por canastilla)
                                </span>
                            </p>
                            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                {embases.map((e, i) => {
                                    const disponible = disponibleEn(embaseStockDisponible, e.almacenes_prestables_id);
                                    const excede = e.cantidad > disponible;
                                    return (
                                        <li key={i} className="flex items-center justify-between px-3 py-1.5 text-[13px]">
                                            <span className="text-slate-600 dark:text-slate-300">
                                                {almacenes.find((a) => a.id === Number(e.almacenes_prestables_id))?.nombre || `Almacén #${e.almacenes_prestables_id}`}
                                            </span>
                                            <span className={`tabular-nums ${excede ? 'font-medium text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-200'}`}>
                                                {n(e.cantidad)} <span className="text-slate-400">/ {n(disponible)}</span>
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    )}
                </div>

                <div className="space-y-3 border-t border-slate-200 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                    <div>
                        <div className="mb-1 flex items-baseline justify-between text-[13px]">
                            <span className="text-slate-500 dark:text-slate-400">Repartido</span>
                            <span
                                className={`font-medium tabular-nums ${
                                    faltan < 0 ? 'text-rose-600 dark:text-rose-400' : faltan > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                            >
                                {n(distribuido)} / {n(cantidadTotal)}
                                {faltan > 0 && ` · faltan ${n(faltan)}`}
                                {faltan < 0 && ` · sobran ${n(-faltan)}`}
                            </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                                className={`h-full rounded-full transition-all ${faltan < 0 || sinStock ? 'bg-rose-500' : faltan > 0 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                                style={{ width: `${pct}%` }}
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="inline-flex h-9 items-center rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={guardar}
                            disabled={!esValido}
                            className="inline-flex h-9 items-center rounded-md bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300"
                        >
                            Guardar reparto
                        </button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
