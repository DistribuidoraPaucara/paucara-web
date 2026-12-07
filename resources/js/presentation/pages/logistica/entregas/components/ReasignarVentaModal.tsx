import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { AlertCircle, ArrowRight, Check, CheckCircle2, Loader2, Search, X } from 'lucide-react';
import type { Entrega, VentaEntrega } from '@/domain/entities/entregas';
import axios from 'axios';

interface ReasignarVentaModalProps {
    isOpen: boolean;
    venta?: VentaEntrega;
    entregaActual?: Entrega;
    onClose: () => void;
    onSuccess: () => void;
}

const EYEBROW = 'text-[12px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const BTN_SEC =
    'inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const BTN_PRI =
    'inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-sm font-medium text-white transition hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300';

const nombreEstado = (e: Entrega) => e.estado_entrega_nombre || e.estado_entrega?.nombre || String(e.estado ?? '—').replace(/_/g, ' ');

const fechaCorta = (v?: string | null) => {
    if (!v) return null;
    const [y, m, d] = v.slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d).toLocaleDateString('es-BO', { day: 'numeric', month: 'short' });
};

function TarjetaEntrega({ titulo, entrega, resaltada = false }: { titulo: string; entrega?: Entrega | null; resaltada?: boolean }) {
    return (
        <div
            className={`min-w-0 flex-1 rounded-lg border px-3 py-2.5 ${
                resaltada ? 'border-slate-900 bg-slate-50 dark:border-slate-100 dark:bg-slate-800/60' : 'border-slate-200 dark:border-slate-700'
            }`}
        >
            <p className={EYEBROW}>{titulo}</p>
            {entrega ? (
                <>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                        #{entrega.id} <span className="font-normal text-slate-500">· {nombreEstado(entrega)}</span>
                    </p>
                    <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                        {entrega.chofer?.name || 'Sin chofer'} · {entrega.vehiculo?.placa || 'sin vehículo'}
                    </p>
                </>
            ) : (
                <p className="mt-0.5 text-sm text-slate-400">Elige una entrega abajo</p>
            )}
        </div>
    );
}

export function ReasignarVentaModal({ isOpen, venta, entregaActual, onClose, onSuccess }: ReasignarVentaModalProps) {
    const [entregas, setEntregas] = useState<Entrega[]>([]);
    const [entregaDestino, setEntregaDestino] = useState<Entrega | null>(null);
    const [busqueda, setBusqueda] = useState('');
    const [buscando, setBuscando] = useState(false);
    const [buscado, setBuscado] = useState(false);
    const [cargando, setCargando] = useState(false);
    const [exito, setExito] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const peticion = useRef(0);

    useEffect(() => {
        if (isOpen) {
            setEntregaDestino(null);
            setBusqueda('');
            setEntregas([]);
            setBuscado(false);
            setExito(false);
            setError(null);
            setCargando(false);
        }
    }, [isOpen]);

    // Búsqueda con espera de 300 ms; descarta respuestas viejas
    useEffect(() => {
        const q = busqueda.trim();
        if (!isOpen || !entregaActual?.id || q.length < 2) {
            setEntregas([]);
            setBuscado(false);
            return;
        }
        const id = ++peticion.current;
        const t = setTimeout(async () => {
            setBuscando(true);
            try {
                const response = await axios.get(`/api/chofer/entregas/${entregaActual.id}/entregas-disponibles`, { params: { q } });
                if (id === peticion.current) setEntregas(Array.isArray(response.data.data) ? response.data.data : []);
            } catch {
                if (id === peticion.current) setEntregas([]);
            } finally {
                if (id === peticion.current) {
                    setBuscando(false);
                    setBuscado(true);
                }
            }
        }, 300);
        return () => clearTimeout(t);
    }, [busqueda, isOpen, entregaActual?.id]);

    const handleReasignar = async () => {
        if (!venta || !entregaActual || !entregaDestino) {
            setError('Selecciona la entrega destino.');
            return;
        }
        setCargando(true);
        setError(null);
        try {
            const response = await axios.put(`/api/chofer/entregas/${entregaActual.id}/reasignar-venta`, {
                venta_id: venta.id,
                entrega_destino_id: entregaDestino.id,
            });
            if (response.data.success) {
                setExito(true);
                setTimeout(() => {
                    onSuccess();
                    onClose();
                }, 1200);
            } else {
                setError(response.data.message || 'No se pudo reasignar la venta.');
                setCargando(false);
            }
        } catch (err: any) {
            setError(err.response?.data?.message || 'Error al reasignar la venta.');
            setCargando(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={(abierto) => !abierto && !cargando && onClose()}>
            <DialogContent className="gap-0 p-0 sm:max-w-xl">
                <DialogHeader className="border-b border-slate-200 px-5 py-4 text-left dark:border-slate-800">
                    <p className={EYEBROW}>Venta #{venta?.id}</p>
                    <DialogTitle className="text-lg font-semibold text-slate-900 dark:text-slate-100">Reasignar a otra entrega</DialogTitle>
                    <DialogDescription className="truncate text-sm text-slate-500 dark:text-slate-400">
                        {venta?.cliente?.nombre ?? 'Cliente sin nombre'}
                        {venta?.numero && <span className="ml-1.5 font-mono text-[12px]">{venta.numero}</span>}
                    </DialogDescription>
                </DialogHeader>

                {exito ? (
                    <div className="flex flex-col items-center gap-2 px-5 py-10 text-center">
                        <CheckCircle2 className="h-10 w-10 text-emerald-600 dark:text-emerald-400" />
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            Venta #{venta?.id} movida a la entrega #{entregaDestino?.id}
                        </p>
                        <p className="text-[13px] text-slate-500 dark:text-slate-400">Actualizando la página…</p>
                    </div>
                ) : (
                    <div className="space-y-4 px-5 py-4">
                        {/* Origen → destino */}
                        <div className="flex items-stretch gap-2">
                            <TarjetaEntrega titulo="Entrega actual" entrega={entregaActual} />
                            <div className="flex items-center text-slate-400">
                                <ArrowRight className="h-4 w-4" />
                            </div>
                            <TarjetaEntrega titulo="Entrega destino" entrega={entregaDestino} resaltada={!!entregaDestino} />
                        </div>

                        {/* Buscador */}
                        <div>
                            <label htmlFor="buscar-entrega-destino" className={`${EYEBROW} mb-1.5 block`}>
                                Buscar entrega destino
                            </label>
                            <div className="relative">
                                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                <input
                                    id="buscar-entrega-destino"
                                    autoFocus
                                    value={busqueda}
                                    onChange={(e) => setBusqueda(e.target.value)}
                                    placeholder="ID, número, chofer o placa…"
                                    disabled={cargando}
                                    className="h-9 w-full rounded-md border border-slate-200 bg-white pr-8 pl-8 text-sm! text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                />
                                {buscando ? (
                                    <Loader2 className="absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />
                                ) : (
                                    busqueda && (
                                        <button
                                            type="button"
                                            onClick={() => setBusqueda('')}
                                            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                                            title="Limpiar"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    )
                                )}
                            </div>

                            <div className="mt-2 max-h-60 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700">
                                {busqueda.trim().length < 2 ? (
                                    <p className="px-3 py-6 text-center text-[13px] text-slate-500 dark:text-slate-400">Escribe al menos 2 caracteres para buscar.</p>
                                ) : buscado && entregas.length === 0 && !buscando ? (
                                    <p className="px-3 py-6 text-center text-[13px] text-slate-500 dark:text-slate-400">
                                        No hay entregas disponibles que coincidan.
                                    </p>
                                ) : (
                                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {entregas.map((e) => {
                                            const sel = entregaDestino?.id === e.id;
                                            const fecha = fechaCorta(e.fecha_programada);
                                            return (
                                                <li key={e.id}>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEntregaDestino(e)}
                                                        disabled={cargando}
                                                        className={`flex w-full items-center gap-3 px-3 py-2 text-left transition-colors ${
                                                            sel ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                                                        }`}
                                                    >
                                                        <span className="min-w-0 flex-1">
                                                            <span className="flex items-baseline gap-2 text-sm">
                                                                <span className="font-semibold text-slate-900 dark:text-slate-100">#{e.id}</span>
                                                                {e.numero_entrega && (
                                                                    <span className="font-mono text-[12px] text-slate-500">{e.numero_entrega}</span>
                                                                )}
                                                                <span className="text-[12px] text-slate-500">· {nombreEstado(e)}</span>
                                                            </span>
                                                            <span className="block truncate text-[12px] text-slate-500 dark:text-slate-400">
                                                                {e.chofer?.name || 'Sin chofer'} · {e.vehiculo?.placa || 'sin vehículo'}
                                                                {fecha && ` · ${fecha}`}
                                                            </span>
                                                        </span>
                                                        {sel && <Check className="h-4 w-4 shrink-0 text-slate-900 dark:text-slate-100" />}
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                        </div>

                        {error && (
                            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                            </div>
                        )}
                    </div>
                )}

                {!exito && (
                    <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                        <button type="button" className={BTN_SEC} onClick={onClose} disabled={cargando}>
                            Cancelar
                        </button>
                        <button type="button" className={BTN_PRI} onClick={handleReasignar} disabled={cargando || !entregaDestino}>
                            {cargando && <Loader2 className="h-4 w-4 animate-spin" />}
                            {cargando ? 'Reasignando…' : 'Reasignar venta'}
                        </button>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
