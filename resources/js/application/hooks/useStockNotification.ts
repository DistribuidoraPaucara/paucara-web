import { useEffect } from 'react';
import { toast } from 'react-toastify';
import { useWebSocketContext } from '@/application/contexts/WebSocketContext';

interface StockNotification {
    titulo?: string;
    mensaje?: string;
    productos?: Array<{ producto_nombre: string }>;
}

/**
 * Hook para escuchar notificaciones de nuevo stock disponible
 *
 * Muestra solo que hay nuevo stock y de qué productos (sin cantidades ni nº de compra).
 */
export function useStockNotification() {
    const { on, off } = useWebSocketContext();

    useEffect(() => {
        const handleStockDisponible = (data: StockNotification) => {
            console.log('📦 [useStockNotification] Evento recibido:', data);

            // Solo avisa que hay nuevo stock (sin cantidades ni nº de compra)
            toast.success(
                `📦 Nuevo stock disponible\n${data.mensaje ?? 'Hay productos nuevos disponibles'}`,
                {
                    autoClose: 5000,
                    hideProgressBar: false,
                    closeOnClick: true,
                    pauseOnHover: true,
                    draggable: true,
                }
            );

            console.log('✅ Notificación de stock mostrada (simplificada)');
        };

        // Escuchar el evento
        on('stock.disponible', handleStockDisponible);

        console.log('🎧 [useStockNotification] Listener agregado para stock.disponible');

        // Cleanup
        return () => {
            off('stock.disponible', handleStockDisponible);
            console.log('🎧 [useStockNotification] Listener removido');
        };
    }, [on, off]);
}
