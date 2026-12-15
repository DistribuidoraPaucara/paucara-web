import AppLogoIcon from '@/presentation/components/app-logo-icon';
import InputError from '@/presentation/components/input-error';
import { Button } from '@/presentation/components/ui/button';
import { Checkbox } from '@/presentation/components/ui/checkbox';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { Form, Head, usePage } from '@inertiajs/react';
import { Eye, EyeOff, LoaderCircle, Lock, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';

interface Vitrina {
    empresa: string | null;
    logo: string | null;
    logo_compacto: string | null;
    banners: { titulo: string; descripcion: string | null; imagen: string }[];
    productos: { nombre: string; imagen: string }[];
}

interface LoginProps {
    status?: string;
    vitrina?: Vitrina;
}

const VITRINA_VACIA: Vitrina = { empresa: null, logo: null, logo_compacto: null, banners: [], productos: [] };

function saludo() {
    const h = new Date().getHours();
    if (h < 12) return 'Buenos días';
    if (h < 19) return 'Buenas tardes';
    return 'Buenas noches';
}

// ─── Panel visual: banners vigentes o, de respaldo, mosaico de productos ───

function Marca({ vitrina }: { vitrina: Vitrina }) {
    const logo = vitrina.logo_compacto ?? vitrina.logo;
    return (
        <div className="flex items-center gap-3">
            {logo ? (
                <img src={logo} alt="" className="h-11 w-11 rounded-xl bg-white object-contain p-1 shadow-lg" />
            ) : (
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-600 shadow-lg">
                    <AppLogoIcon className="h-6 w-6 fill-current text-white" />
                </span>
            )}
            {vitrina.empresa && <span className="text-lg font-semibold tracking-tight text-white drop-shadow">{vitrina.empresa}</span>}
        </div>
    );
}

function CarruselBanners({ vitrina }: { vitrina: Vitrina }) {
    const { banners } = vitrina;
    const [actual, setActual] = useState(0);
    const [pausado, setPausado] = useState(false);

    useEffect(() => {
        if (banners.length < 2 || pausado) return;
        const t = setInterval(() => setActual((i) => (i + 1) % banners.length), 6000);
        return () => clearInterval(t);
    }, [banners.length, pausado]);

    const banner = banners[actual];

    return (
        <div className="relative h-full w-full" onMouseEnter={() => setPausado(true)} onMouseLeave={() => setPausado(false)}>
            {banners.map((b, i) => (
                <img
                    key={b.imagen}
                    src={b.imagen}
                    alt={b.titulo}
                    loading={i === 0 ? 'eager' : 'lazy'}
                    fetchPriority={i === 0 ? 'high' : 'low'}
                    className={`absolute inset-0 h-full w-full object-cover transition-all duration-[1200ms] ease-out ${
                        i === actual ? 'scale-100 opacity-100' : 'scale-105 opacity-0'
                    }`}
                />
            ))}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/40" />

            <div className="relative z-10 flex h-full flex-col justify-between p-10">
                <Marca vitrina={vitrina} />
                <div className="max-w-lg">
                    <span className="mb-3 inline-block rounded-full bg-red-600/90 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-white uppercase">
                        Promoción
                    </span>
                    <h2 key={actual} className="animate-[aparecer_.6s_ease-out] text-3xl leading-tight font-bold text-white drop-shadow-lg">
                        {banner.titulo}
                    </h2>
                    {banner.descripcion && <p className="mt-2 line-clamp-2 text-base text-white/80">{banner.descripcion}</p>}
                    {banners.length > 1 && (
                        <div className="mt-6 flex gap-2">
                            {banners.map((b, i) => (
                                <button
                                    key={b.imagen}
                                    type="button"
                                    aria-label={`Ver ${b.titulo}`}
                                    onClick={() => setActual(i)}
                                    className={`h-1.5 rounded-full transition-all duration-500 ${i === actual ? 'w-8 bg-white' : 'w-3 bg-white/40 hover:bg-white/70'}`}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

function MosaicoProductos({ vitrina }: { vitrina: Vitrina }) {
    // Tres columnas que se desplazan en sentidos opuestos; cada una se duplica para un bucle continuo
    const columnas = [0, 1, 2].map((c) => vitrina.productos.filter((_, i) => i % 3 === c));

    return (
        <div className="relative h-full w-full overflow-hidden bg-slate-950">
            <div className="absolute inset-0 grid scale-125 -rotate-6 grid-cols-3 gap-4 opacity-60">
                {columnas.map((col, c) => (
                    <div
                        key={c}
                        className={`flex flex-col gap-4 motion-safe:animate-[desplazar_60s_linear_infinite] ${c === 1 ? '[animation-direction:reverse]' : ''}`}
                    >
                        {[...col, ...col].map((p, i) => (
                            <div key={i} className="aspect-square shrink-0 overflow-hidden rounded-2xl bg-white p-3 shadow-xl">
                                <img
                                    src={p.imagen}
                                    alt={i < col.length ? p.nombre : ''}
                                    loading="lazy"
                                    className="h-full w-full object-contain"
                                    onError={(e) => (e.currentTarget.parentElement!.style.visibility = 'hidden')}
                                />
                            </div>
                        ))}
                    </div>
                ))}
            </div>
            <div className="absolute inset-0 bg-gradient-to-br from-red-950/80 via-slate-950/60 to-slate-950/90" />

            <div className="relative z-10 flex h-full flex-col justify-between p-10">
                <Marca vitrina={vitrina} />
                <div className="max-w-md">
                    <h2 className="text-3xl leading-tight font-bold text-white drop-shadow-lg">Todo tu catálogo, en un solo lugar</h2>
                    <p className="mt-2 text-base text-white/75">Ventas, pedidos, inventario y entregas al día.</p>
                </div>
            </div>
        </div>
    );
}

function PanelMarca({ vitrina }: { vitrina: Vitrina }) {
    // Sin imágenes: solo la marca sobre un degradado
    return (
        <div className="relative h-full w-full overflow-hidden bg-gradient-to-br from-red-700 via-red-800 to-slate-950">
            <div className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-red-500/30 blur-3xl" />
            <div className="absolute -right-20 -bottom-32 h-[28rem] w-[28rem] rounded-full bg-orange-400/20 blur-3xl" />
            <div className="relative z-10 flex h-full flex-col justify-between p-10">
                <Marca vitrina={vitrina} />
                <h2 className="max-w-md text-3xl leading-tight font-bold text-white">Todo tu catálogo, en un solo lugar</h2>
            </div>
        </div>
    );
}

// ─── Página ────────────────────────────────────────────────────────────

export default function Login({ status, vitrina = VITRINA_VACIA }: LoginProps) {
    const { props } = usePage();
    const [showPassword, setShowPassword] = useState(false);

    // ✅ Log cuando el usuario se autentica (el token está disponible en props.auth.sanctumToken)
    useEffect(() => {
        console.log('🔍 [Login Debug] Verificando autenticación...');
        console.log(
            '🔍 [Login Debug] props.auth:',
            JSON.stringify(
                props?.auth as any,
                (key, value) => {
                    // No mostrar el token completo en logs (seguridad), solo primeros 20 caracteres
                    if (key === 'sanctumToken' && typeof value === 'string') {
                        return `${value.substring(0, 20)}...`;
                    }
                    return value;
                },
                2,
            ),
        );

        if (props?.auth?.user) {
            console.log(`✅ Usuario autenticado: ${props?.auth?.user?.name} (ID: ${props?.auth?.user?.id})`);

            const sanctumToken = (props?.auth as any)?.sanctumToken;
            if (sanctumToken) {
                console.log(`✅ ✓ Token SANCTUM disponible en props.auth.sanctumToken`);
                console.log(`✅ Token: ${sanctumToken.substring(0, 20)}...`);
            } else {
                console.error(`❌ ✗ Token SANCTUM NO disponible en props.auth.sanctumToken`);
                console.error(`❌ Esto causará fallback a localStorage (puede reutilizar token viejo)`);
                console.error('❌ Props actuales:', JSON.stringify(props?.auth as any, null, 2));
            }
        } else {
            console.log('⏳ Usuario aún no autenticado...');
        }
    }, [props?.auth?.sanctumToken, props?.auth?.user]);

    // Nombre y logo: primero lo de Configuración del sitio; si no hay, los de la empresa
    const site = (props as { site?: { nombre?: string | null; imagen?: string | null } | null }).site;
    const marca: Vitrina = {
        ...vitrina,
        empresa: site?.nombre || vitrina.empresa,
        logo: site?.imagen || vitrina.logo,
        logo_compacto: site?.imagen || vitrina.logo_compacto,
    };
    const logo = marca.logo ?? marca.logo_compacto;

    return (
        <div className="grid min-h-dvh bg-white lg:grid-cols-[1.15fr_1fr] dark:bg-slate-950">
            <Head title="Iniciar sesión" />
            <style>{`
                @keyframes desplazar { from { transform: translateY(0); } to { transform: translateY(calc(-50% - 0.5rem)); } }
                @keyframes aparecer { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
            `}</style>

            {/* Panel visual (solo en pantallas grandes) */}
            <aside className="relative hidden lg:block">
                {marca.banners.length > 0 ? (
                    <CarruselBanners vitrina={marca} />
                ) : marca.productos.length >= 6 ? (
                    <MosaicoProductos vitrina={marca} />
                ) : (
                    <PanelMarca vitrina={marca} />
                )}
            </aside>

            {/* Formulario */}
            <main className="relative flex items-center justify-center px-6 py-10 sm:px-10">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-red-50 to-transparent lg:hidden dark:from-red-950/30" />
                <div className="relative w-full max-w-sm">
                    <div className="mb-8">
                        {/* Logo y saludo en una sola fila */}
                        <div className="flex items-center gap-4">
                            {/* Marco con degradado de marca: integra logos con fondo blanco */}
                            <div className="shrink-0 rounded-2xl bg-gradient-to-br from-red-500 via-red-600 to-orange-400 p-[2px] shadow-lg shadow-red-500/25">
                                {logo ? (
                                    <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-[14px] bg-white p-1.5">
                                        <img src={logo} alt={marca.empresa ?? 'Logo'} className="max-h-full max-w-full object-contain" />
                                    </div>
                                ) : (
                                    <div className="flex h-16 w-16 items-center justify-center rounded-[14px] bg-red-600">
                                        <AppLogoIcon className="h-8 w-8 fill-current text-white" />
                                    </div>
                                )}
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm font-medium text-red-600 dark:text-red-400">{saludo()} 👋</p>
                                <h1 className="text-xl leading-tight font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                                    Inicia sesión en tu cuenta
                                </h1>
                            </div>
                        </div>
                        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Ingresa tu correo o usuario y contraseña para continuar</p>
                    </div>

                    {status && (
                        <div className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-center text-sm font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                            {status}
                        </div>
                    )}

                    <Form method="POST" action="/login" resetOnSuccess={['password']} className="flex flex-col gap-5">
                        {({ processing, errors }) => (
                            <>
                                <div className="grid gap-2">
                                    <Label htmlFor="email" className="text-sm font-medium">
                                        Correo o usuario
                                    </Label>
                                    <div className="relative">
                                        <Mail className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                        <Input
                                            id="email"
                                            type="text"
                                            name="email"
                                            required
                                            autoFocus
                                            tabIndex={1}
                                            autoComplete="username"
                                            placeholder="correo@ejemplo.com o usuario"
                                            className="h-11 pl-10 transition-all duration-300 focus:ring-2 focus:ring-red-500/20"
                                        />
                                    </div>
                                    <InputError message={errors.email} />
                                </div>

                                <div className="grid gap-2">
                                    <Label htmlFor="password" className="text-sm font-medium">
                                        Contraseña
                                    </Label>
                                    <div className="relative">
                                        <Lock className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                        <Input
                                            id="password"
                                            type={showPassword ? 'text' : 'password'}
                                            name="password"
                                            required
                                            tabIndex={2}
                                            autoComplete="current-password"
                                            placeholder="••••••••"
                                            className="h-11 pr-10 pl-10 transition-all duration-300 focus:ring-2 focus:ring-red-500/20"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground transition-colors hover:text-red-500"
                                            tabIndex={-1}
                                            aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                                        >
                                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                        </button>
                                    </div>
                                    <InputError message={errors.password} />
                                </div>

                                <div className="flex items-center gap-3">
                                    <Checkbox
                                        id="remember"
                                        name="remember"
                                        tabIndex={3}
                                        className="border-border/60 data-[state=checked]:border-red-600 data-[state=checked]:bg-red-600"
                                    />
                                    <Label htmlFor="remember" className="cursor-pointer text-sm font-normal text-muted-foreground">
                                        Recordarme
                                    </Label>
                                </div>

                                <Button
                                    type="submit"
                                    className="group/btn relative mt-1 h-11 w-full overflow-hidden bg-gradient-to-r from-red-600 to-red-500 text-white shadow-lg shadow-red-500/25 transition-all duration-300 hover:shadow-xl hover:shadow-red-500/40 focus:ring-4 focus:ring-red-500/30 disabled:opacity-50"
                                    tabIndex={4}
                                    disabled={processing}
                                >
                                    <div className="absolute inset-0 bg-gradient-to-r from-red-500 to-red-400 opacity-0 transition-opacity duration-300 group-hover/btn:opacity-100" />
                                    <span className="relative flex items-center justify-center">
                                        {processing && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
                                        Iniciar sesión
                                    </span>
                                </Button>
                            </>
                        )}
                    </Form>

                    <p className="mt-10 text-center text-xs text-slate-400 lg:text-left">
                        © {new Date().getFullYear()} {marca.empresa ?? ''}
                    </p>
                </div>
            </main>
        </div>
    );
}
