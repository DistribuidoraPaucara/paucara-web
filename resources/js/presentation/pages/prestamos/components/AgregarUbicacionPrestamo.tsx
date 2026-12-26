import { NotificationService } from '@/infrastructure/services/notification.service';
import { UbicacionMapModal } from '@/presentation/pages/prestamos/clientes/components/UbicacionMapModal';
import axios from 'axios';
import { Loader2, MapPin } from 'lucide-react';
import { useState } from 'react';

interface Props {
    tipo: 'cliente' | 'evento';
    prestamoId: number;
    /** Lo que ya se sepa del lugar, para no escribirlo otra vez */
    direccion?: string;
    localidadId?: number;
    className?: string;
    onGuardada: () => void;
}

/** Elegir en el mapa la ubicación de un préstamo que se registró sin ella. */
export function AgregarUbicacionPrestamo({ tipo, prestamoId, direccion, localidadId, className, onGuardada }: Props) {
    const [abierto, setAbierto] = useState(false);
    const [ocupado, setOcupado] = useState(false);
    const [localidades, setLocalidades] = useState<Array<{ id: number; nombre: string }>>([]);

    const abrir = async () => {
        if (localidades.length === 0) {
            setOcupado(true);
            try {
                const { data } = await axios.get('/localidades/api/active');
                setLocalidades(data.data ?? data);
            } catch {
                NotificationService.error('No se pudieron cargar las localidades. Intenta de nuevo.');
                return;
            } finally {
                setOcupado(false);
            }
        }
        setAbierto(true);
    };

    const guardar = async (u: { latitud: number; longitud: number; localidad_id?: number; direccion?: string }) => {
        setOcupado(true);
        try {
            await axios.request({
                method: tipo === 'evento' ? 'put' : 'patch',
                url: `/api/prestamos-${tipo}/${prestamoId}`,
                data: {
                    ubicacion: {
                        latitud: u.latitud,
                        longitud: u.longitud,
                        localidad_id: u.localidad_id,
                        direccion: u.direccion ?? null,
                        direccion_cliente_id: null,
                        es_ubicacion_manual: true,
                    },
                },
            });
            NotificationService.success('Ubicación guardada');
            onGuardada();
        } catch (err) {
            const mensaje = axios.isAxiosError(err) ? err.response?.data?.message : null;
            NotificationService.error(mensaje || 'No se pudo guardar la ubicación');
        } finally {
            setOcupado(false);
        }
    };

    return (
        <>
            <button type="button" onClick={abrir} disabled={ocupado} className={className}>
                {ocupado ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />} Elegir en mapa
            </button>
            <UbicacionMapModal
                isOpen={abierto}
                onClose={() => setAbierto(false)}
                onSelect={guardar}
                localidades={localidades}
                ubicacionInicial={direccion ? { latitud: 0, longitud: 0, observaciones: direccion } : undefined}
                localidadPreseleccionada={localidadId}
                mostrarSelectLocalidad
            />
        </>
    );
}
