import { useAuth } from '@/application/hooks/use-auth';
import type { Cliente } from '@/domain/entities/clientes';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogTitle,
} from '@/presentation/components/ui/alert-dialog';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { router } from '@inertiajs/react';
import axios from 'axios';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

type Campo = 'activo' | 'puede_tener_credito' | 'acepta_whatsapp';

const NOMBRES: Record<Campo, string> = {
    activo: 'Cliente activo',
    puede_tener_credito: 'Crédito',
    acepta_whatsapp: 'Avisos por WhatsApp',
};

/** Enciende o apaga un dato del cliente desde el listado, sin abrir su ficha. */
export default function ClienteInterruptor({ cliente, campo }: { cliente: Cliente; campo: Campo }) {
    const { can } = useAuth();
    const guardado = !!cliente[campo];
    const [valor, setValor] = useState(guardado);
    const [guardando, setGuardando] = useState(false);
    const [pidiendoLimite, setPidiendoLimite] = useState(false);
    const [limite, setLimite] = useState('');

    useEffect(() => setValor(guardado), [guardado]);

    const nombre = NOMBRES[campo];
    const limiteActual = Number(cliente.limite_credito ?? 0);

    // El servidor vuelve a comprobarlo: 'edit-own' vale solo para los clientes asignados
    const puedeEditar = can('clientes.gestionar-todos') || can('clientes.edit') || can('clientes.edit-own');
    const impedimento =
        !puedeEditar || (campo === 'puede_tener_credito' && !can('clientes.credito'))
            ? 'No tienes permiso para cambiarlo'
            : campo === 'acepta_whatsapp' && !valor && !cliente.telefono
              ? 'Primero agrega el teléfono del cliente'
              : null;

    const guardar = async (nuevo: boolean, extra: { limite_credito?: number } = {}) => {
        setValor(nuevo);
        setGuardando(true);
        try {
            await axios.put(`/clientes/${cliente.id}`, { [campo]: nuevo, ...extra });
            setPidiendoLimite(false);
            toast.success(`${cliente.nombre}: ${nombre} ${nuevo ? 'habilitado' : 'deshabilitado'}`);
            router.reload({ only: ['clientes'] });
        } catch (e) {
            setValor(!nuevo);
            const sinPermiso = axios.isAxiosError(e) && e.response?.status === 403;
            toast.error(sinPermiso ? 'No tienes permiso para editar a este cliente' : `No se pudo cambiar: ${nombre}`);
        } finally {
            setGuardando(false);
        }
    };

    const alternar = () => {
        if (campo === 'puede_tener_credito' && !valor) {
            setLimite(limiteActual > 0 ? String(limiteActual) : '');
            setPidiendoLimite(true);
            return;
        }
        guardar(!valor);
    };

    return (
        // Doble clic en la fila abre la edición: aquí no debe
        <div onDoubleClick={(e) => e.stopPropagation()}>
            <button
                type="button"
                role="switch"
                aria-checked={valor}
                aria-label={`${nombre} de ${cliente.nombre}`}
                title={impedimento ?? `${nombre}: clic para ${valor ? 'deshabilitar' : 'habilitar'}`}
                disabled={guardando || !!impedimento}
                onClick={alternar}
                className="inline-flex p-1 disabled:cursor-not-allowed disabled:opacity-50"
            >
                <span className={`relative h-5 w-9 rounded-full transition-colors ${valor ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}>
                    <span
                        className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${valor ? 'translate-x-4' : ''}`}
                    />
                </span>
            </button>
            {campo === 'puede_tener_credito' && valor && (
                <p className="text-[11px] whitespace-nowrap text-blue-600 dark:text-blue-400">
                    {limiteActual > 0 ? `Límite: Bs ${limiteActual.toLocaleString('es-BO')}` : 'Sin límite'}
                </p>
            )}

            {campo === 'puede_tener_credito' && (
                <AlertDialog open={pidiendoLimite} onOpenChange={setPidiendoLimite}>
                    <AlertDialogContent>
                        <form
                            className="space-y-4"
                            onSubmit={(e) => {
                                e.preventDefault();
                                guardar(true, { limite_credito: Number(limite) || 0 });
                            }}
                        >
                            <AlertDialogTitle>Habilitar crédito a {cliente.nombre}</AlertDialogTitle>
                            <AlertDialogDescription>
                                Escribe hasta cuánto puede deber. Si lo dejas vacío, podrá comprar a crédito por cualquier monto.
                            </AlertDialogDescription>
                            <label className="block text-sm font-medium">
                                Límite de crédito (Bs)
                                <Input
                                    autoFocus
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    placeholder="Sin límite"
                                    className="mt-1"
                                    value={limite}
                                    onChange={(e) => setLimite(e.target.value)}
                                />
                            </label>
                            <div className="flex justify-end gap-2">
                                <AlertDialogCancel type="button">Cancelar</AlertDialogCancel>
                                <Button type="submit" disabled={guardando} className="bg-emerald-600 text-white hover:bg-emerald-700">
                                    {Number(limite) > 0 ? 'Habilitar crédito' : 'Habilitar sin límite'}
                                </Button>
                            </div>
                        </form>
                    </AlertDialogContent>
                </AlertDialog>
            )}
        </div>
    );
}
