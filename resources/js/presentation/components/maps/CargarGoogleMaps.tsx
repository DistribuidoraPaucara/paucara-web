import { useLoadScript } from '@react-google-maps/api';
import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';

/** Carga Google Maps y muestra el contenido cuando está listo, o un aviso si falla. */
export default function CargarGoogleMaps({ children }: { children: () => ReactNode }) {
    const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    const { isLoaded, loadError } = useLoadScript({ googleMapsApiKey: apiKey || '' });

    if (!apiKey || loadError) {
        return (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-rose-700 dark:text-rose-300">
                {apiKey ? 'No se pudo cargar el mapa. Revisa tu conexión a internet y vuelve a intentarlo.' : 'Falta configurar la clave de Google Maps.'}
            </div>
        );
    }
    if (!isLoaded) {
        return (
            <div className="flex h-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
            </div>
        );
    }
    return <>{children()}</>;
}
