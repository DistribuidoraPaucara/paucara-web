import AppLogoIcon from '@/presentation/components/app-logo-icon';
import { usePage } from '@inertiajs/react';
import { useState } from 'react';

interface EmpresaUsuario {
    nombre_comercial?: string | null;
    razon_social?: string | null;
    logo_principal?: string | null;
    logo_compacto?: string | null;
    logo_footer?: string | null;
}

interface PropsCompartidas {
    site?: { nombre?: string | null; imagen?: string | null } | null;
    auth?: { user?: { empresa?: EmpresaUsuario | null } | null };
    [key: string]: unknown;
}

/**
 * Logo y nombre del menú lateral (y del header superior).
 * Misma fuente que el login: primero Configuración del sitio; si no tiene,
 * la empresa del usuario; y por último las variables de entorno.
 */
export default function AppLogo() {
    const { site, auth } = usePage().props as PropsCompartidas;
    const empresa = auth?.user?.empresa;
    const [imagenRota, setImagenRota] = useState(false);

    const nombre = site?.nombre || empresa?.nombre_comercial || empresa?.razon_social || import.meta.env.VITE_LOGO_ALT || 'Distribuidora Paucara';
    const logo =
        site?.imagen || empresa?.logo_compacto || empresa?.logo_principal || empresa?.logo_footer || import.meta.env.VITE_LOGO_SVG || '/logo.svg';

    return (
        <>
            {/* Marco con el degradado de marca y fondo blanco: el logo entra completo, sin recortes */}
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-red-500 via-red-600 to-orange-400 p-px shadow-sm shadow-red-500/20">
                <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-[7px] bg-white p-0.5">
                    {logo && !imagenRota ? (
                        <img src={logo} alt={nombre} className="max-h-full max-w-full object-contain" onError={() => setImagenRota(true)} />
                    ) : (
                        <AppLogoIcon className="h-4 w-4 fill-current text-red-600" />
                    )}
                </span>
            </span>
            <span className="grid min-w-0 flex-1 text-left">
                <span className="truncate text-sm leading-tight font-semibold">{nombre}</span>
            </span>
        </>
    );
}
