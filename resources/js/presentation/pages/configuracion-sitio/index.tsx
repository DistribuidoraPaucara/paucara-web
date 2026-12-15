import AppLayout from '@/layouts/app-layout';
import AppLogoIcon from '@/presentation/components/app-logo-icon';
import InputError from '@/presentation/components/input-error';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { Head, Link, useForm } from '@inertiajs/react';
import { AlertTriangle, ExternalLink, Globe, ImagePlus, Info, Monitor, RotateCcw, Save, Smartphone, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';

interface ConfiguracionSitio {
    nombre: string;
    imagen: string | null;
}

interface Props {
    configuracion: ConfiguracionSitio | null;
    respaldo: { nombre: string | null; logo: string | null };
    banners: { titulo: string; imagen: string }[];
}

const MAX_MB = 5;
const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];

// ─── Vista previa del login ────────────────────────────────────────────

function VistaPreviaLogin({
    nombre,
    logo,
    banner,
    modo,
}: {
    nombre: string;
    logo: string | null;
    banner: string | null;
    modo: 'escritorio' | 'movil';
}) {
    // Igual que el login: logo en un marco con degradado de marca
    const LogoForm = (
        <span className="shrink-0 rounded-lg bg-gradient-to-br from-red-500 via-red-600 to-orange-400 p-px shadow shadow-red-500/25">
            {logo ? (
                <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-[7px] bg-white p-0.5">
                    <img src={logo} alt="" className="max-h-full max-w-full object-contain" />
                </span>
            ) : (
                <span className="flex h-7 w-7 items-center justify-center rounded-[7px] bg-red-600">
                    <AppLogoIcon className="h-3.5 w-3.5 fill-current text-white" />
                </span>
            )}
        </span>
    );

    const Formulario = (
        <div className="flex flex-1 flex-col justify-center gap-2 bg-white px-5 py-4 dark:bg-slate-950">
            <div className="flex items-center gap-2">
                {LogoForm}
                <div className="min-w-0">
                    <p className="text-[8px] font-medium text-red-600">Buenos días 👋</p>
                    <p className="text-[10px] leading-tight font-bold text-slate-900 dark:text-white">Inicia sesión en tu cuenta</p>
                </div>
            </div>
            <div className="h-5 rounded border border-slate-200 dark:border-slate-700" />
            <div className="h-5 rounded border border-slate-200 dark:border-slate-700" />
            <div className="h-5 rounded bg-gradient-to-r from-red-600 to-red-500" />
            <p className="mt-1 truncate text-[8px] text-slate-400">
                © {new Date().getFullYear()} {nombre}
            </p>
        </div>
    );

    if (modo === 'movil') {
        return (
            <div className="mx-auto flex h-72 w-40 flex-col overflow-hidden rounded-[1.4rem] border-4 border-slate-800 shadow-xl">
                <div className="h-6 bg-gradient-to-b from-red-50 to-white dark:from-red-950/40 dark:to-slate-950" />
                {Formulario}
            </div>
        );
    }

    return (
        <div className="overflow-hidden rounded-lg border border-slate-300 shadow-xl dark:border-slate-700">
            <div className="flex items-center gap-1 bg-slate-200 px-2 py-1 dark:bg-slate-800">
                <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span className="ml-2 truncate text-[8px] text-slate-500">/login</span>
            </div>
            <div className="grid aspect-[16/10] grid-cols-[1.15fr_1fr]">
                <div className="relative overflow-hidden bg-gradient-to-br from-red-700 via-red-800 to-slate-950">
                    {banner && <img src={banner} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/40" />
                    <div className="relative flex items-center gap-1.5 p-2.5">
                        {logo ? (
                            <img src={logo} alt="" className="h-5 w-5 rounded bg-white object-contain p-0.5" />
                        ) : (
                            <span className="flex h-5 w-5 items-center justify-center rounded bg-red-600">
                                <AppLogoIcon className="h-3 w-3 fill-current text-white" />
                            </span>
                        )}
                        <span className="truncate text-[9px] font-semibold text-white">{nombre}</span>
                    </div>
                </div>
                {Formulario}
            </div>
        </div>
    );
}

// ─── Página ────────────────────────────────────────────────────────────

export default function ConfiguracionSitioPage({ configuracion, respaldo, banners = [] }: Props) {
    const inicialImagen = configuracion?.imagen ?? null;
    const form = useForm({
        nombre: configuracion?.nombre ?? respaldo?.nombre ?? '',
        imagen: null as File | null,
        quitar_imagen: false,
    });
    const [preview, setPreview] = useState<string | null>(inicialImagen);
    const [dimensiones, setDimensiones] = useState<{ w: number; h: number } | null>(null);
    const [arrastrando, setArrastrando] = useState(false);
    const [modo, setModo] = useState<'escritorio' | 'movil'>('escritorio');
    const [bannerIdx, setBannerIdx] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);

    // Liberar la URL temporal de la imagen elegida
    useEffect(() => {
        return () => {
            if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
        };
    }, [preview]);

    // Rotar los banners en la vista previa, como en el login
    useEffect(() => {
        if (banners.length < 2) return;
        const t = setInterval(() => setBannerIdx((i) => (i + 1) % banners.length), 4000);
        return () => clearInterval(t);
    }, [banners.length]);

    const seleccionarImagen = (file: File | null) => {
        if (!file) return;
        if (!TIPOS.includes(file.type)) {
            toast.error('Formato no permitido. Usa JPG, PNG o WEBP.');
            return;
        }
        if (file.size > MAX_MB * 1024 * 1024) {
            toast.error(`La imagen pesa más de ${MAX_MB} MB.`);
            return;
        }
        form.setData((d) => ({ ...d, imagen: file, quitar_imagen: false }));
        const url = URL.createObjectURL(file);
        setPreview(url);
        const img = new Image();
        img.onload = () => setDimensiones({ w: img.naturalWidth, h: img.naturalHeight });
        img.src = url;
    };

    const quitarImagen = () => {
        form.setData((d) => ({ ...d, imagen: null, quitar_imagen: true }));
        setPreview(null);
        setDimensiones(null);
        if (inputRef.current) inputRef.current.value = '';
    };

    const descartar = () => {
        form.setData({ nombre: configuracion?.nombre ?? respaldo?.nombre ?? '', imagen: null, quitar_imagen: false });
        form.clearErrors();
        setPreview(inicialImagen);
        setDimensiones(null);
        if (inputRef.current) inputRef.current.value = '';
    };

    const enviar = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (form.processing) return;
        form.post('/configuracion-sitio', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Configuración guardada. El login ya muestra los cambios.');
                form.setData((d) => ({ ...d, imagen: null, quitar_imagen: false }));
                if (inputRef.current) inputRef.current.value = '';
            },
            onError: () => toast.error('Revisa los datos marcados.'),
        });
    };

    const nombreActual = form.data.nombre.trim() || 'Tu empresa';
    // Lo que verá el login: la imagen propia o, si no hay, el logo de la empresa
    const logoEfectivo = preview ?? respaldo?.logo ?? null;
    const usaRespaldo = !preview && !!respaldo?.logo;
    const hayCambios = form.data.nombre !== (configuracion?.nombre ?? respaldo?.nombre ?? '') || !!form.data.imagen || form.data.quitar_imagen;
    const pequena = dimensiones && (dimensiones.w < 200 || dimensiones.h < 60);

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Dashboard', href: '/dashboard' },
                { title: 'Configuración del sitio', href: '/configuracion-sitio' },
            ]}
        >
            <Head title="Configuración del sitio" />

            <div className="mx-auto w-full max-w-6xl space-y-4 p-4 md:p-6">
                {/* Encabezado */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300">
                            <Globe className="h-5 w-5" />
                        </span>
                        <div>
                            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Configuración del sitio</h1>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Nombre y logotipo del login y del menú lateral</p>
                        </div>
                    </div>
                    <a
                        href="/login"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:underline dark:text-blue-400"
                        title="Ábrelo en una ventana privada para verlo sin cerrar tu sesión"
                    >
                        Ver login <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                </div>

                <form
                    onSubmit={enviar}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                >
                    <div className="grid lg:grid-cols-5">
                        {/* Columna izquierda: datos */}
                        <div className="space-y-6 p-5 lg:col-span-3">
                            <div className="grid gap-2">
                                <Label htmlFor="nombre">
                                    Nombre del sitio <span className="text-red-600">*</span>
                                </Label>
                                <Input
                                    id="nombre"
                                    value={form.data.nombre}
                                    maxLength={255}
                                    onChange={(e) => form.setData('nombre', e.target.value)}
                                    placeholder="Ej. Distribuidora Paucara"
                                    disabled={form.processing}
                                />
                                <p className="text-xs text-slate-500">Aparece junto al logo en el login y en la cabecera del menú lateral.</p>
                                <InputError message={form.errors.nombre} />
                            </div>

                            <div className="grid gap-2">
                                <Label>Logotipo</Label>
                                <div
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                        setArrastrando(true);
                                    }}
                                    onDragLeave={() => setArrastrando(false)}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        setArrastrando(false);
                                        seleccionarImagen(e.dataTransfer.files?.[0] ?? null);
                                    }}
                                    className={`flex flex-col items-center gap-4 rounded-xl border-2 border-dashed p-4 transition sm:flex-row ${
                                        arrastrando
                                            ? 'border-red-400 bg-red-50 dark:bg-red-500/10'
                                            : 'border-slate-200 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-800/30'
                                    }`}
                                >
                                    {/* Fondo a cuadros: deja ver si el PNG tiene transparencia */}
                                    <div className="flex h-28 w-40 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white bg-[linear-gradient(45deg,#f1f5f9_25%,transparent_25%),linear-gradient(-45deg,#f1f5f9_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#f1f5f9_75%),linear-gradient(-45deg,transparent_75%,#f1f5f9_75%)] bg-[length:16px_16px] p-3 dark:border-slate-700">
                                        {preview ? (
                                            <img src={preview} alt="Logotipo" className="max-h-full max-w-full object-contain" />
                                        ) : (
                                            <ImagePlus className="h-8 w-8 text-slate-300" />
                                        )}
                                    </div>
                                    <div className="flex-1 space-y-2 text-center sm:text-left">
                                        <p className="text-sm text-slate-700 dark:text-slate-200">
                                            Arrastra una imagen aquí o{' '}
                                            <button
                                                type="button"
                                                onClick={() => inputRef.current?.click()}
                                                className="font-medium text-red-600 hover:underline"
                                            >
                                                elige un archivo
                                            </button>
                                        </p>
                                        <p className="text-xs text-slate-500">
                                            JPG, PNG o WEBP · máx. {MAX_MB} MB · recomendado PNG con fondo transparente, unos 400×120 px
                                        </p>
                                        {dimensiones && (
                                            <p className={`text-xs ${pequena ? 'text-amber-600' : 'text-emerald-600'}`}>
                                                {dimensiones.w}×{dimensiones.h} px{pequena && ' · es pequeña, puede verse borrosa'}
                                            </p>
                                        )}
                                        <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => inputRef.current?.click()}
                                                disabled={form.processing}
                                            >
                                                <Upload className="mr-1 h-3.5 w-3.5" /> {preview ? 'Cambiar' : 'Subir'}
                                            </Button>
                                            {preview && (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={quitarImagen}
                                                    disabled={form.processing}
                                                    className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-500/10"
                                                >
                                                    <Trash2 className="mr-1 h-3.5 w-3.5" /> Quitar
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                    <input
                                        ref={inputRef}
                                        type="file"
                                        accept={TIPOS.join(',')}
                                        className="hidden"
                                        onChange={(e) => seleccionarImagen(e.target.files?.[0] ?? null)}
                                    />
                                </div>
                                {usaRespaldo && (
                                    <p className="flex items-start gap-1.5 text-xs text-sky-700 dark:text-sky-300">
                                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                        Sin logotipo propio, el login usa el logo de la empresa (Configuración de empresa).
                                    </p>
                                )}
                                <InputError message={form.errors.imagen} />
                            </div>
                        </div>

                        {/* Columna derecha: vista previa */}
                        <div className="border-t border-slate-100 bg-gradient-to-br from-red-50 to-orange-50 p-5 lg:col-span-2 lg:border-t-0 lg:border-l dark:border-slate-800 dark:from-red-950/30 dark:to-slate-900">
                            <div className="mb-3 flex items-center justify-between">
                                <p className="text-[11px] font-semibold tracking-wide text-red-700 uppercase dark:text-red-300">
                                    Vista previa del login
                                </p>
                                <div className="inline-flex rounded-md bg-white/70 p-0.5 dark:bg-slate-800">
                                    {(
                                        [
                                            ['escritorio', Monitor],
                                            ['movil', Smartphone],
                                        ] as const
                                    ).map(([m, Icono]) => (
                                        <button
                                            key={m}
                                            type="button"
                                            onClick={() => setModo(m)}
                                            aria-label={m === 'movil' ? 'Celular' : 'Escritorio'}
                                            className={`rounded px-2 py-1 ${modo === m ? 'bg-white text-red-600 shadow-sm dark:bg-slate-900' : 'text-slate-500'}`}
                                        >
                                            <Icono className="h-3.5 w-3.5" />
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <VistaPreviaLogin nombre={nombreActual} logo={logoEfectivo} banner={banners[bannerIdx]?.imagen ?? null} modo={modo} />

                            <ul className="mt-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                                <li className="flex gap-1.5">
                                    <span className="text-red-500">•</span>
                                    {banners.length > 0 ? (
                                        <span>
                                            El panel de imágenes rota <b>{banners.length}</b>{' '}
                                            {banners.length === 1 ? 'banner vigente' : 'banners vigentes'}.{' '}
                                            <Link href="/admin/banners-publicitarios" className="text-blue-600 hover:underline dark:text-blue-400">
                                                Gestionar banners
                                            </Link>
                                        </span>
                                    ) : (
                                        <span className="text-amber-700 dark:text-amber-400">
                                            <AlertTriangle className="mr-1 inline h-3 w-3" />
                                            No hay banners vigentes: el login muestra un mosaico de productos.
                                        </span>
                                    )}
                                </li>
                                <li className="flex gap-1.5">
                                    <span className="text-red-500">•</span>
                                    En el celular solo se ven el logo y el formulario.
                                </li>
                            </ul>
                        </div>
                    </div>

                    {/* Pie */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/30">
                        <p className="text-xs text-slate-500">
                            {hayCambios ? (
                                <span className="font-medium text-amber-600 dark:text-amber-400">Hay cambios sin guardar</span>
                            ) : (
                                'Los cambios se aplican al login de inmediato al guardar.'
                            )}
                        </p>
                        <div className="flex gap-2">
                            <Button type="button" variant="outline" size="sm" onClick={descartar} disabled={!hayCambios || form.processing}>
                                <RotateCcw className="mr-1 h-3.5 w-3.5" /> Descartar
                            </Button>
                            <Button
                                type="submit"
                                size="sm"
                                disabled={!hayCambios || form.processing || !form.data.nombre.trim()}
                                className="bg-red-600 hover:bg-red-700"
                            >
                                <Save className="mr-1 h-3.5 w-3.5" /> {form.processing ? 'Guardando…' : 'Guardar cambios'}
                            </Button>
                        </div>
                    </div>
                </form>
            </div>
        </AppLayout>
    );
}
