// Credenciales, roles y permisos directos del usuario de un empleado
import InputError from '@/presentation/components/input-error';
import { Checkbox } from '@/presentation/components/ui/checkbox';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import PermisosSelector, { type PermisoOpcion } from '@/presentation/components/usuarios/PermisosSelector';
import RolBadge from '@/presentation/components/usuarios/RolBadge';
import { Eye, EyeOff, KeyRound, ListChecks, ShieldCheck, type LucideIcon } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';

interface RolDisponible {
    id: number;
    name: string;
    permissions: string[];
}

interface EmpleadoAccesoSistemaProps {
    usernick: string;
    password: string;
    passwordConfirmation: string;
    /** Nombres, no ids: es lo que espera el servidor */
    selectedRoles: string[];
    selectedPermissions: string[];
    rolesDisponibles: RolDisponible[];
    permisos: Record<string, PermisoOpcion[]>;
    onCampo: (campo: 'usernick' | 'password' | 'password_confirmation', valor: string) => void;
    onRolesChange: (roles: string[]) => void;
    onPermissionsChange: (permisos: string[]) => void;
    isEditing?: boolean;
    disabled?: boolean;
    error?: string;
}

function Bloque({
    icono: Icono,
    color,
    titulo,
    detalle,
    children,
}: {
    icono: LucideIcon;
    color: string;
    titulo: string;
    detalle: string;
    children: ReactNode;
}) {
    return (
        <section className="border-t border-slate-200 pt-3 dark:border-slate-800">
            <h3 className="mb-2.5 flex flex-wrap items-center gap-x-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Icono className={`h-4 w-4 ${color}`} />
                {titulo}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{detalle}</span>
            </h3>
            {children}
        </section>
    );
}

const ETIQUETA = 'text-xs font-medium text-slate-600 dark:text-slate-300';

export default function EmpleadoAccesoSistema({
    usernick,
    password,
    passwordConfirmation,
    selectedRoles,
    selectedPermissions,
    rolesDisponibles,
    permisos,
    onCampo,
    onRolesChange,
    onPermissionsChange,
    isEditing = false,
    disabled = false,
    error,
}: EmpleadoAccesoSistemaProps) {
    const [verClave, setVerClave] = useState(false);

    // El selector trabaja con ids y el servidor con nombres
    const { idDe, nombreDe } = useMemo(() => {
        const todos = Object.values(permisos).flat();
        return { idDe: new Map(todos.map((p) => [p.name, p.id])), nombreDe: new Map(todos.map((p) => [p.id, p.name])) };
    }, [permisos]);

    const aIds = (nombres: string[]) => nombres.map((n) => idDe.get(n)).filter((id): id is number => id !== undefined);
    const directos = aIds(selectedPermissions);
    const heredados = new Set(aIds(rolesDisponibles.filter((r) => selectedRoles.includes(r.name)).flatMap((r) => r.permissions)));

    const alternarRol = (nombre: string) =>
        onRolesChange(selectedRoles.includes(nombre) ? selectedRoles.filter((r) => r !== nombre) : [...selectedRoles, nombre]);

    const IconoClave = verClave ? EyeOff : Eye;

    return (
        <div className="space-y-4">
            <InputError message={error} className="text-xs" />

            <Bloque
                icono={KeyRound}
                color="text-amber-600 dark:text-amber-300"
                titulo="Credenciales"
                detalle={isEditing ? 'Deja la contraseña vacía para mantener la actual' : 'La contraseña debe tener al menos 8 caracteres'}
            >
                <div className="grid gap-3 md:grid-cols-3">
                    <div className="space-y-1">
                        <Label htmlFor="usernick" className={ETIQUETA}>
                            Nombre de usuario
                        </Label>
                        <Input
                            id="usernick"
                            value={usernick}
                            onChange={(e) => onCampo('usernick', e.target.value)}
                            placeholder="Ej. jperez"
                            maxLength={50}
                            autoComplete="off"
                            disabled={disabled}
                            className="h-9"
                        />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="password" className={ETIQUETA}>
                            {isEditing ? 'Nueva contraseña' : 'Contraseña'}
                        </Label>
                        <div className="relative">
                            <Input
                                id="password"
                                type={verClave ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => onCampo('password', e.target.value)}
                                minLength={8}
                                autoComplete="new-password"
                                data-lpignore="true"
                                disabled={disabled}
                                className="h-9 pr-9"
                            />
                            <button
                                type="button"
                                onClick={() => setVerClave(!verClave)}
                                aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                                className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white"
                            >
                                <IconoClave className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="password_confirmation" className={ETIQUETA}>
                            Confirmar contraseña
                        </Label>
                        <Input
                            id="password_confirmation"
                            type={verClave ? 'text' : 'password'}
                            value={passwordConfirmation}
                            onChange={(e) => onCampo('password_confirmation', e.target.value)}
                            minLength={8}
                            autoComplete="new-password"
                            data-lpignore="true"
                            disabled={disabled}
                            className="h-9"
                        />
                    </div>
                </div>
            </Bloque>

            <Bloque icono={ShieldCheck} color="text-violet-600 dark:text-violet-300" titulo="Roles" detalle="Cada rol da un conjunto de permisos">
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                    {rolesDisponibles.map((rol) => {
                        const marcado = selectedRoles.includes(rol.name);
                        return (
                            <label
                                key={rol.id}
                                className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 transition ${
                                    marcado
                                        ? 'border-violet-300 bg-violet-50/60 dark:border-violet-500/40 dark:bg-violet-500/10'
                                        : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                                }`}
                            >
                                <Checkbox
                                    className="border-slate-300 dark:border-slate-500"
                                    checked={marcado}
                                    disabled={disabled}
                                    onCheckedChange={() => alternarRol(rol.name)}
                                />
                                <RolBadge nombre={rol.name} />
                                <span className="ml-auto text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                    {rol.permissions.length} permisos
                                </span>
                            </label>
                        );
                    })}
                </div>
            </Bloque>

            <Bloque
                icono={ListChecks}
                color="text-emerald-600 dark:text-emerald-300"
                titulo="Permisos"
                detalle="Agrega permisos directos además de los que dan los roles"
            >
                <PermisosSelector
                    permisos={permisos}
                    directos={directos}
                    heredados={heredados}
                    onChange={(ids) => onPermissionsChange(ids.map((id) => nombreDe.get(id)).filter((n): n is string => !!n))}
                    disabled={disabled}
                />
            </Bloque>
        </div>
    );
}
