// Foto del empleado con vista previa
import { Button } from '@/presentation/components/ui/button';
import { ImageUp, User } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { urlFoto } from './empleado.utils';

interface FotoPerfilCampoProps {
    value: unknown;
    onChange: (archivo: File) => void;
    disabled?: boolean;
    error?: string;
}

export default function FotoPerfilCampo({ value, onChange, disabled = false, error }: FotoPerfilCampoProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const archivo = value instanceof File ? value : null;
    const vistaPrevia = useMemo(() => (archivo ? URL.createObjectURL(archivo) : null), [archivo]);
    const foto = vistaPrevia ?? (typeof value === 'string' ? urlFoto(value) : null);

    useEffect(() => () => void (vistaPrevia && URL.revokeObjectURL(vistaPrevia)), [vistaPrevia]);

    return (
        <div className="flex items-center gap-3">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                {foto ? (
                    <img src={foto} alt="Foto del empleado" className="h-full w-full object-cover" />
                ) : (
                    <User className="h-8 w-8 text-slate-400" />
                )}
            </div>
            <div className="min-w-0 space-y-1.5">
                <input
                    ref={inputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/gif"
                    aria-label="Foto de perfil"
                    disabled={disabled}
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && onChange(e.target.files[0])}
                />
                <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => inputRef.current?.click()}>
                    <ImageUp className="mr-1.5 h-4 w-4 text-pink-600 dark:text-pink-300" />
                    {foto ? 'Cambiar foto' : 'Elegir foto'}
                </Button>
                {archivo && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{archivo.name}</p>}
                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            </div>
        </div>
    );
}
