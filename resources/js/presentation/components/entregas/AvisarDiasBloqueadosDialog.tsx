import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { useForm } from '@inertiajs/react';
import { Loader2, Send } from 'lucide-react';
import { FormEvent } from 'react';
import toast from 'react-hot-toast';

export interface Aviso {
    titulo: string;
    descripcion: string;
}

interface Props {
    aviso: Aviso;
    /** Rol => usuarios activos que lo recibirían */
    destinatarios: Record<string, number>;
    onCerrar: () => void;
}

const ROLES: Record<string, string> = {
    cliente: 'Clientes',
    preventista: 'Preventistas',
    chofer: 'Choferes',
    cajero: 'Cajeros',
    manager: 'Managers',
};

const LABEL = 'mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300';
const CAMPO =
    'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-500/20 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100';
const ERROR = 'mt-1 text-xs text-rose-600 dark:text-rose-400';

/** Confirma el texto y los destinatarios antes de notificar: nada se envía solo. */
export default function AvisarDiasBloqueadosDialog({ aviso, destinatarios, onCerrar }: Props) {
    const { data, setData, post, processing, errors } = useForm({
        ...aviso,
        roles: ['cliente', 'preventista'].filter((rol) => rol in destinatarios),
    });

    const enviar = (e: FormEvent) => {
        e.preventDefault();
        post('/logistica/dias-bloqueados/avisar', {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Enviando el aviso. Puede tardar unos segundos.');
                onCerrar();
            },
        });
    };

    const alternar = (rol: string) => setData('roles', data.roles.includes(rol) ? data.roles.filter((r) => r !== rol) : [...data.roles, rol]);

    return (
        <Dialog open onOpenChange={(abierto) => !abierto && !processing && onCerrar()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>¿Avisar de este cambio?</DialogTitle>
                    <DialogDescription>Llega al celular y a la campana de quienes elijas.</DialogDescription>
                </DialogHeader>
                <form onSubmit={enviar} className="space-y-4">
                    <div>
                        <label htmlFor="aviso_titulo" className={LABEL}>
                            Título
                        </label>
                        <input
                            id="aviso_titulo"
                            required
                            maxLength={100}
                            value={data.titulo}
                            onChange={(e) => setData('titulo', e.target.value)}
                            className={CAMPO}
                        />
                        {errors.titulo && <p className={ERROR}>{errors.titulo}</p>}
                    </div>
                    <div>
                        <label htmlFor="aviso_descripcion" className={LABEL}>
                            Mensaje
                        </label>
                        <textarea
                            id="aviso_descripcion"
                            required
                            rows={3}
                            maxLength={240}
                            value={data.descripcion}
                            onChange={(e) => setData('descripcion', e.target.value)}
                            className={CAMPO}
                        />
                        {errors.descripcion && <p className={ERROR}>{errors.descripcion}</p>}
                    </div>
                    <div role="group" aria-labelledby="aviso_roles">
                        <span id="aviso_roles" className={LABEL}>
                            Avisar a
                        </span>
                        <div className="flex flex-wrap gap-2">
                            {Object.entries(destinatarios).map(([rol, cantidad]) => {
                                const elegido = data.roles.includes(rol);
                                return (
                                    <button
                                        key={rol}
                                        type="button"
                                        aria-pressed={elegido}
                                        onClick={() => alternar(rol)}
                                        className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                                            elegido
                                                ? 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300'
                                                : 'border-slate-200 text-slate-600 hover:border-slate-400 dark:border-white/[0.1] dark:text-slate-300'
                                        }`}
                                    >
                                        {ROLES[rol] ?? rol} ({cantidad})
                                    </button>
                                );
                            })}
                        </div>
                        {errors.roles && <p className={ERROR}>{errors.roles}</p>}
                    </div>
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            disabled={processing}
                            onClick={onCerrar}
                            className="h-9 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:border-slate-400 disabled:opacity-60 dark:border-white/[0.1] dark:text-slate-300"
                        >
                            No avisar
                        </button>
                        <button
                            type="submit"
                            disabled={processing || data.roles.length === 0}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sky-600 px-4 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-60"
                        >
                            {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                            Enviar aviso
                        </button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
