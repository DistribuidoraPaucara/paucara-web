import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, FileQuestion, Home, Lock, RefreshCw, ServerCrash, Timer, Wrench, type LucideIcon } from 'lucide-react';

/**
 * Página de error (403, 404, 419, 500, 503…).
 * La renderiza el manejador de excepciones (bootstrap/app.php) y también algunos controladores
 * con Inertia::render('Error', { status, message }).
 * Es independiente del AppLayout: funciona aunque no haya sesión ni props compartidas.
 */
interface Props {
    status: number;
    message?: string | null;
}

interface Variante {
    titulo: string;
    texto: string;
    Icon: LucideIcon;
    /** clases del ícono y del código */
    tono: string;
    fondo: string;
    sugerencias?: string[];
}

const VARIANTES: Record<number, Variante> = {
    403: {
        titulo: 'No tienes permiso para ver esta página',
        texto: 'Tu usuario no tiene acceso a esta sección. Si crees que deberías tenerlo, pide al administrador que te asigne el permiso.',
        Icon: Lock,
        tono: 'text-amber-600 dark:text-amber-400',
        fondo: 'bg-amber-50 ring-amber-200 dark:bg-amber-500/10 dark:ring-amber-500/25',
        sugerencias: ['Verifica que iniciaste sesión con el usuario correcto.', 'Pide al administrador el permiso para esta sección.'],
    },
    404: {
        titulo: 'No encontramos esta página',
        texto: 'La dirección no existe, cambió o el registro fue eliminado.',
        Icon: FileQuestion,
        tono: 'text-indigo-600 dark:text-indigo-400',
        fondo: 'bg-indigo-50 ring-indigo-200 dark:bg-indigo-500/10 dark:ring-indigo-500/25',
        sugerencias: ['Revisa que la dirección esté bien escrita.', 'Usa el menú o el buscador de módulos para llegar a la sección.'],
    },
    419: {
        titulo: 'La sesión expiró',
        texto: 'Pasó mucho tiempo sin actividad. Recarga la página e intenta de nuevo.',
        Icon: Timer,
        tono: 'text-sky-600 dark:text-sky-400',
        fondo: 'bg-sky-50 ring-sky-200 dark:bg-sky-500/10 dark:ring-sky-500/25',
    },
    500: {
        titulo: 'Algo salió mal',
        texto: 'Ocurrió un error en el servidor. Ya quedó registrado; intenta de nuevo en unos segundos.',
        Icon: ServerCrash,
        tono: 'text-rose-600 dark:text-rose-400',
        fondo: 'bg-rose-50 ring-rose-200 dark:bg-rose-500/10 dark:ring-rose-500/25',
    },
    503: {
        titulo: 'Sistema en mantenimiento',
        texto: 'Estamos haciendo ajustes. Vuelve a intentar en unos minutos.',
        Icon: Wrench,
        tono: 'text-violet-600 dark:text-violet-400',
        fondo: 'bg-violet-50 ring-violet-200 dark:bg-violet-500/10 dark:ring-violet-500/25',
    },
};

export default function Error({ status = 500, message }: Props) {
    const v = VARIANTES[status] ?? VARIANTES[500];
    const reintentar = status === 419 || status >= 500;
    const volver = () => (window.history.length > 1 ? window.history.back() : window.location.assign('/'));

    return (
        <>
            <Head title={`${status} · ${v.titulo}`} />
            <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 px-4 py-10 dark:bg-[#0b0f14]">
                {/* Fondo sutil: cuadrícula + código gigante */}
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,rgb(148_163_184/0.12)_1px,transparent_1px),linear-gradient(to_bottom,rgb(148_163_184/0.12)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)] [background-size:40px_40px]"
                />
                <span
                    aria-hidden
                    className="pointer-events-none absolute font-mono text-[34vw] leading-none font-bold tracking-tighter text-slate-200/60 select-none sm:text-[22rem] dark:text-white/[0.03]"
                >
                    {status}
                </span>

                <section className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white/90 p-8 shadow-xl backdrop-blur dark:border-white/[0.08] dark:bg-[#10151c]/90">
                    <div className="flex items-center gap-3">
                        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 ${v.fondo}`}>
                            <v.Icon className={`h-6 w-6 ${v.tono}`} />
                        </span>
                        <span className={`font-mono text-sm font-semibold tracking-wider ${v.tono}`}>ERROR {status}</span>
                    </div>

                    <h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">{v.titulo}</h1>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{v.texto}</p>

                    {message && (
                        <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-300">
                            {message}
                        </p>
                    )}

                    {v.sugerencias && (
                        <ul className="mt-4 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                            {v.sugerencias.map((s) => (
                                <li key={s} className="flex gap-2">
                                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                                    {s}
                                </li>
                            ))}
                        </ul>
                    )}

                    <div className="mt-7 flex flex-wrap gap-2">
                        {reintentar ? (
                            <button
                                type="button"
                                onClick={() => window.location.reload()}
                                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                            >
                                <RefreshCw className="h-4 w-4" /> Reintentar
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={volver}
                                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                            >
                                <ArrowLeft className="h-4 w-4" /> Volver
                            </button>
                        )}
                        <Link
                            href="/"
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.05]"
                        >
                            <Home className="h-4 w-4" /> Ir al inicio
                        </Link>
                    </div>
                </section>
            </main>
        </>
    );
}
