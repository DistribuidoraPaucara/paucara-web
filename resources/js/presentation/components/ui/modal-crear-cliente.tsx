import type { Cliente } from '@/domain/entities/clientes';
import { NotificationService } from '@/infrastructure/services/notification.service';
import { Button } from '@/presentation/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { useForm } from '@inertiajs/react';
import { Loader2, UserPlus } from 'lucide-react';
import React from 'react';

interface ModalCrearClienteProps {
    isOpen: boolean;
    onClose: () => void;
    onClienteCreated: (cliente: Cliente) => void;
    searchQuery?: string; // Para pre-llenar campos basado en la búsqueda
}

export default function ModalCrearCliente({ isOpen, onClose, onClienteCreated, searchQuery = '' }: ModalCrearClienteProps) {
    const { data, setData, reset } = useForm({
        nombre: '',
        razon_social: '',
        nit: '',
        telefono: '',
        activo: true,
        limite_credito: 0,
        puede_tener_credito: false,
    });
    const [guardando, setGuardando] = React.useState(false);
    const [errors, setErrors] = React.useState<Record<string, string>>({});
    // Mientras no se edite a mano, la razón social sigue al nombre
    const razonManual = React.useRef(false);

    // Pre-llenar campos basado en la búsqueda
    React.useEffect(() => {
        if (searchQuery && isOpen) {
            const query = searchQuery.trim();
            if (/^\d+$/.test(query)) {
                setData('nit', query);
            } else if (/^[\d\s\-()+]+$/.test(query) && /\d/.test(query)) {
                setData('telefono', query);
            } else {
                setData((prev) => ({ ...prev, nombre: query, razon_social: razonManual.current ? prev.razon_social : query }));
            }
        }
    }, [searchQuery, isOpen, setData]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        e.stopPropagation(); // no propagar al formulario de la página (los portales burbujean en React)
        if (guardando) return;

        if (!data.nombre.trim()) {
            setErrors({ nombre: 'El nombre del cliente es obligatorio' });
            return;
        }

        setGuardando(true);
        setErrors({});
        try {
            const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
            const response = await fetch('/clientes', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken || '',
                    'X-Requested-With': 'XMLHttpRequest',
                    Accept: 'application/json',
                },
                body: JSON.stringify({ ...data, modal: true }),
            });
            const result = await response.json().catch(() => ({}));

            if (response.ok && result.success && result.data?.cliente) {
                const clienteCreado = result.data.cliente;
                NotificationService.success(`Cliente "${clienteCreado.nombre}" creado${clienteCreado.nit ? ` (NIT: ${clienteCreado.nit})` : ''}`);
                cerrar();
                onClienteCreated(clienteCreado);
                return;
            }

            // Errores de validación de Laravel: { errors: { campo: [mensaje] } }
            const porCampo: Record<string, string> = {};
            for (const [campo, mensajes] of Object.entries((result.errors || {}) as Record<string, string[] | string>)) {
                porCampo[campo] = Array.isArray(mensajes) ? mensajes[0] : String(mensajes);
            }
            setErrors(porCampo);
            NotificationService.error(result.message || 'No se pudo crear el cliente');
        } catch {
            NotificationService.error('Error al crear el cliente. Intente nuevamente.');
        } finally {
            setGuardando(false);
        }
    };

    const cerrar = () => {
        reset();
        setErrors({});
        razonManual.current = false;
        onClose();
    };

    const INPUT_FOCO = 'focus-visible:border-blue-500 focus-visible:ring-blue-500/20 dark:focus-visible:border-blue-400';
    const campo = (id: keyof typeof data, etiqueta: React.ReactNode, props: React.ComponentProps<typeof Input>) => (
        <div>
            <Label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                {etiqueta}
            </Label>
            <Input
                id={id}
                {...props}
                className={`${INPUT_FOCO} ${props.className ?? ''} ${errors[id] ? 'border-rose-500' : ''}`}
                aria-invalid={!!errors[id]}
            />
            {errors[id] && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors[id]}</p>}
        </div>
    );

    return (
        <Dialog open={isOpen} onOpenChange={(abierto) => !abierto && !guardando && cerrar()}>
            <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white dark:bg-blue-500">
                            <UserPlus className="h-5 w-5" />
                        </span>
                        <span>
                            <span className="block text-[11px] font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
                                Clientes
                            </span>
                            <span className="block text-base font-semibold text-slate-900 dark:text-white">Nuevo cliente</span>
                        </span>
                    </DialogTitle>
                    <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
                        Solo el nombre es obligatorio. Podrás completar el resto después.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="grid grid-cols-1 gap-4 border-t-2 border-blue-500 pt-4 sm:grid-cols-2">
                        {campo(
                            'nombre',
                            <>
                                Nombre <span className="text-rose-500">*</span>
                            </>,
                            {
                                type: 'text',
                                value: data.nombre,
                                autoFocus: true,
                                required: true,
                                placeholder: 'Nombre completo del cliente',
                                onChange: (e) => {
                                    const valor = e.target.value;
                                    setData((prev) => ({ ...prev, nombre: valor, razon_social: razonManual.current ? prev.razon_social : valor }));
                                },
                            },
                        )}
                        {campo('razon_social', 'Razón social', {
                            type: 'text',
                            value: data.razon_social || '',
                            placeholder: 'Igual al nombre si se deja así',
                            onChange: (e) => {
                                razonManual.current = true;
                                setData('razon_social', e.target.value);
                            },
                        })}
                        {campo('nit', 'NIT / CI', {
                            type: 'text',
                            value: data.nit || '',
                            className: 'font-mono',
                            placeholder: 'Número de identificación',
                            onChange: (e) => setData('nit', e.target.value),
                        })}
                        {campo('telefono', 'Teléfono', {
                            type: 'tel',
                            value: data.telefono || '',
                            placeholder: 'Número de teléfono',
                            onChange: (e) => setData('telefono', e.target.value),
                        })}
                    </div>

                    <DialogFooter className="gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={cerrar}
                            disabled={guardando}
                            className="hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            disabled={guardando || !data.nombre.trim()}
                            className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400"
                        >
                            {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                            {guardando ? 'Creando…' : 'Crear cliente'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
