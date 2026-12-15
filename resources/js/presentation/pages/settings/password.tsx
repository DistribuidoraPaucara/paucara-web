import AppLayout from '@/layouts/app-layout';
import SettingsLayout from '@/layouts/settings/layout';
import InputError from '@/presentation/components/input-error';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { type BreadcrumbItem } from '@/types';
import { Form, Head } from '@inertiajs/react';
import { Check, Eye, EyeOff, KeyRound, Loader2, LogOut, ShieldCheck, X } from 'lucide-react';
import { useRef, useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Contraseña', href: '/settings/password' }];

/** Puntaje 0–4 según largo y variedad de caracteres */
function fuerza(clave: string): number {
    if (!clave) return 0;
    let p = 0;
    if (clave.length >= 8) p++;
    if (clave.length >= 12) p++;
    if (/[a-z]/.test(clave) && /[A-Z]/.test(clave)) p++;
    if (/\d/.test(clave) && /[^A-Za-z0-9]/.test(clave)) p++;
    return clave.length < 8 ? Math.min(p, 1) : p;
}

const NIVELES = [
    { texto: 'Muy débil', barra: 'bg-red-500', color: 'text-red-600 dark:text-red-400' },
    { texto: 'Débil', barra: 'bg-orange-500', color: 'text-orange-600 dark:text-orange-400' },
    { texto: 'Aceptable', barra: 'bg-amber-400', color: 'text-amber-600 dark:text-amber-400' },
    { texto: 'Buena', barra: 'bg-lime-500', color: 'text-lime-600 dark:text-lime-400' },
    { texto: 'Excelente', barra: 'bg-emerald-500', color: 'text-emerald-600 dark:text-emerald-400' },
];

function CampoClave({
    id,
    etiqueta,
    valor,
    alCambiar,
    autoComplete,
    error,
    inputRef,
}: {
    id: string;
    etiqueta: string;
    valor: string;
    alCambiar: (v: string) => void;
    autoComplete: string;
    error?: string;
    inputRef?: React.RefObject<HTMLInputElement | null>;
}) {
    const [ver, setVer] = useState(false);
    return (
        <div className="grid gap-1.5">
            <Label htmlFor={id}>{etiqueta}</Label>
            <div className="relative">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                    id={id}
                    ref={inputRef}
                    name={id}
                    type={ver ? 'text' : 'password'}
                    value={valor}
                    onChange={(e) => alCambiar(e.target.value)}
                    autoComplete={autoComplete}
                    className="pr-10 pl-9"
                />
                <button
                    type="button"
                    onClick={() => setVer((v) => !v)}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    title={ver ? 'Ocultar' : 'Mostrar'}
                >
                    {ver ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
            </div>
            <InputError message={error} />
        </div>
    );
}

export default function Password() {
    const nuevaRef = useRef<HTMLInputElement>(null);
    const actualRef = useRef<HTMLInputElement>(null);
    const [actual, setActual] = useState('');
    const [nueva, setNueva] = useState('');
    const [confirmar, setConfirmar] = useState('');

    const nivel = fuerza(nueva);
    const requisitos = [
        { ok: nueva.length >= 8, texto: 'Al menos 8 caracteres' },
        { ok: /[a-z]/.test(nueva) && /[A-Z]/.test(nueva), texto: 'Mayúsculas y minúsculas' },
        { ok: /\d/.test(nueva), texto: 'Algún número' },
        { ok: !!confirmar && nueva === confirmar, texto: 'La confirmación coincide' },
        { ok: !!nueva && nueva !== actual, texto: 'Distinta a la actual' },
    ];
    const listo = !!actual && nueva.length >= 8 && nueva === confirmar;

    const limpiar = () => {
        setActual('');
        setNueva('');
        setConfirmar('');
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Contraseña" />

            <SettingsLayout>
                <div className="grid gap-5 xl:grid-cols-[1fr_20rem]">
                    <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                        <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
                            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Cambiar contraseña</h2>
                            <p className="text-xs text-slate-500">Usa una contraseña larga que no uses en otros sitios.</p>
                        </div>
                        <Form
                            method="PUT"
                            action="/settings/password"
                            options={{ preserveScroll: true }}
                            onError={(e) => {
                                if (e.current_password) {
                                    setActual('');
                                    actualRef.current?.focus();
                                } else if (e.password) {
                                    setNueva('');
                                    setConfirmar('');
                                    nuevaRef.current?.focus();
                                }
                            }}
                        >
                            {({ errors, processing }) => (
                                <>
                                    <div className="space-y-4 p-5">
                                        <CampoClave
                                            id="current_password"
                                            etiqueta="Contraseña actual"
                                            valor={actual}
                                            alCambiar={setActual}
                                            autoComplete="current-password"
                                            error={errors.current_password}
                                            inputRef={actualRef}
                                        />
                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <CampoClave
                                                id="password"
                                                etiqueta="Nueva contraseña"
                                                valor={nueva}
                                                alCambiar={setNueva}
                                                autoComplete="new-password"
                                                error={errors.password}
                                                inputRef={nuevaRef}
                                            />
                                            <CampoClave
                                                id="password_confirmation"
                                                etiqueta="Repite la nueva contraseña"
                                                valor={confirmar}
                                                alCambiar={setConfirmar}
                                                autoComplete="new-password"
                                                error={errors.password_confirmation}
                                            />
                                        </div>

                                        {/* Medidor de fuerza */}
                                        <div>
                                            <div className="flex gap-1" aria-hidden>
                                                {[0, 1, 2, 3].map((i) => (
                                                    <span
                                                        key={i}
                                                        className={`h-1.5 flex-1 rounded-full transition ${
                                                            nueva && i < Math.max(1, nivel) ? NIVELES[nivel].barra : 'bg-slate-200 dark:bg-slate-700'
                                                        }`}
                                                    />
                                                ))}
                                            </div>
                                            <p className={`mt-1 text-xs font-medium ${nueva ? NIVELES[nivel].color : 'text-slate-400'}`}>
                                                {nueva ? `Seguridad: ${NIVELES[nivel].texto}` : 'Escribe la nueva contraseña para ver su seguridad'}
                                            </p>
                                        </div>

                                        <ul className="grid gap-1.5 sm:grid-cols-2">
                                            {requisitos.map((r) => (
                                                <li
                                                    key={r.texto}
                                                    className={`flex items-center gap-1.5 text-xs ${r.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}
                                                >
                                                    {r.ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                                                    {r.texto}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/30">
                                        <p className="flex items-center gap-1.5 text-xs text-slate-500">
                                            <LogOut className="h-3.5 w-3.5" /> Al guardar se cerrará tu sesión y deberás entrar de nuevo.
                                        </p>
                                        <div className="flex gap-2">
                                            <Button type="button" variant="ghost" size="sm" onClick={limpiar} disabled={processing}>
                                                Limpiar
                                            </Button>
                                            <Button size="sm" disabled={processing || !listo}>
                                                {processing && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                                                Cambiar contraseña
                                            </Button>
                                        </div>
                                    </div>
                                </>
                            )}
                        </Form>
                    </section>

                    <aside className="h-fit space-y-3 rounded-xl bg-gradient-to-br from-amber-50 via-orange-50 to-rose-50 p-5 dark:from-amber-500/10 dark:via-orange-500/10 dark:to-rose-500/10">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-amber-600 shadow-sm dark:bg-slate-900 dark:text-amber-300">
                            <ShieldCheck className="h-5 w-5" />
                        </span>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Consejos para una buena contraseña</h3>
                        <ul className="space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            <li>
                                • Una frase corta es más fácil de recordar y más segura: <i>“caja-roja-Lunes-24”</i>.
                            </li>
                            <li>• No uses tu nombre, tu usuario, el de la empresa ni fechas de nacimiento.</li>
                            <li>• No la compartas: cada venta y movimiento queda registrado a tu nombre.</li>
                            <li>• Si crees que alguien la conoce, cámbiala de inmediato.</li>
                        </ul>
                    </aside>
                </div>
            </SettingsLayout>
        </AppLayout>
    );
}
