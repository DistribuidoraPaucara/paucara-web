import type { Proveedor } from '@/domain/entities/proveedores';
import { NotificationService } from '@/infrastructure/services/notification.service';
import { Button } from '@/presentation/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { Loader2, Truck } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';

interface ModalCrearProveedorProps {
    isOpen: boolean;
    onClose: () => void;
    onProveedorCreated: (proveedor: Proveedor) => void;
    searchQuery?: string; // Para pre-llenar campos basado en la búsqueda
}

/** Solo los datos que se necesitan al crear un proveedor desde una compra */
interface DatosProveedor {
    nombre: string;
    razon_social: string;
    nit: string;
    telefono: string;
}

const VACIO: DatosProveedor = { nombre: '', razon_social: '', nit: '', telefono: '' };

export default function ModalCrearProveedor({ isOpen, onClose, onProveedorCreated, searchQuery = '' }: ModalCrearProveedorProps) {
    const [data, setDatos] = useState<DatosProveedor>(VACIO);
    const [errors, setErrors] = useState<Partial<Record<keyof DatosProveedor, string>>>({});
    const [guardando, setGuardando] = useState(false);
    // La razón social copia el nombre hasta que el usuario la escribe a mano
    const razonManual = useRef(false);

    const setData = (campo: keyof DatosProveedor, valor: string) => {
        setDatos((prev) => ({ ...prev, [campo]: valor }));
        if (errors[campo]) setErrors((prev) => ({ ...prev, [campo]: undefined }));
    };

    // Pre-llenar a partir de lo que se buscó: números → teléfono o NIT, texto → nombre
    useEffect(() => {
        if (!isOpen) return;
        const q = searchQuery.trim();
        if (!q) return;
        if (/^[\d\s\-+()]+$/.test(q) && q.replace(/\D/g, '').length >= 7 && q.replace(/\D/g, '').length <= 8) {
            setDatos({ ...VACIO, telefono: q.replace(/\s+/g, '') });
        } else if (/^[\d\-.]+$/.test(q)) {
            setDatos({ ...VACIO, nit: q });
        } else {
            setDatos({ ...VACIO, nombre: q, razon_social: q });
        }
    }, [searchQuery, isOpen]);

    const cerrar = () => {
        setDatos(VACIO);
        setErrors({});
        razonManual.current = false;
        onClose();
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        e.stopPropagation(); // no propagar al formulario de la compra (los portales burbujean en React)
        if (guardando) return;
        if (!data.nombre.trim()) {
            setErrors({ nombre: 'El nombre es obligatorio' });
            return;
        }

        setGuardando(true);
        try {
            const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
            const response = await fetch('/proveedores', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken || '',
                    'X-Requested-With': 'XMLHttpRequest',
                    Accept: 'application/json',
                },
                body: JSON.stringify({
                    nombre: data.nombre.trim(),
                    razon_social: data.razon_social.trim() || data.nombre.trim(),
                    nit: data.nit.trim() || null,
                    telefono: data.telefono.trim() || null,
                    activo: true,
                    modal: true,
                }),
            });
            const result = await response.json();

            if (response.status === 422 && result.errors) {
                const errs: Partial<Record<keyof DatosProveedor, string>> = {};
                for (const [campo, mensajes] of Object.entries(result.errors as Record<string, string[]>)) {
                    if (campo in VACIO) errs[campo as keyof DatosProveedor] = mensajes[0];
                }
                setErrors(errs);
                return;
            }

            if (result.success && result.data?.proveedor) {
                const proveedor = result.data.proveedor as Proveedor;
                NotificationService.success(`Proveedor "${proveedor.nombre}" creado${proveedor.nit ? ` (NIT: ${proveedor.nit})` : ''}`);
                setDatos(VACIO);
                setErrors({});
                razonManual.current = false;
                onClose();
                onProveedorCreated(proveedor);
            } else {
                NotificationService.error(result.message || 'Error al crear el proveedor');
            }
        } catch (error) {
            console.error('Error al crear proveedor:', error);
            NotificationService.error('Error al crear el proveedor. Intente nuevamente.');
        } finally {
            setGuardando(false);
        }
    };

    const INPUT_FOCO = 'focus-visible:border-blue-500 focus-visible:ring-blue-500/20 dark:focus-visible:border-blue-400';
    const campo = (id: keyof DatosProveedor, etiqueta: React.ReactNode, props: React.ComponentProps<typeof Input>) => (
        <div>
            <Label htmlFor={`prov_${id}`} className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                {etiqueta}
            </Label>
            <Input
                id={`prov_${id}`}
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
                            <Truck className="h-5 w-5" />
                        </span>
                        <span>
                            <span className="block text-[11px] font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
                                Proveedores
                            </span>
                            <span className="block text-base font-semibold text-slate-900 dark:text-white">Nuevo proveedor</span>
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
                                placeholder: 'Nombre del proveedor',
                                onChange: (e) => {
                                    const valor = e.target.value;
                                    setDatos((prev) => ({ ...prev, nombre: valor, razon_social: razonManual.current ? prev.razon_social : valor }));
                                    if (errors.nombre) setErrors((prev) => ({ ...prev, nombre: undefined }));
                                },
                            },
                        )}
                        {campo('razon_social', 'Razón social', {
                            type: 'text',
                            value: data.razon_social,
                            placeholder: 'Igual al nombre si se deja así',
                            onChange: (e) => {
                                razonManual.current = true;
                                setData('razon_social', e.target.value);
                            },
                        })}
                        {campo('nit', 'NIT / CI', {
                            type: 'text',
                            value: data.nit,
                            className: 'font-mono',
                            placeholder: 'Número de identificación',
                            onChange: (e) => setData('nit', e.target.value),
                        })}
                        {campo('telefono', 'Teléfono', {
                            type: 'tel',
                            value: data.telefono,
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
                            {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Truck className="h-4 w-4" />}
                            {guardando ? 'Creando…' : 'Crear proveedor'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
