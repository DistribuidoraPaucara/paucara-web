import type { VentaConDetalles } from '@/domain/entities/entregas';

/** Localidad adonde va el pedido: la de la dirección de entrega o, si no la tiene, la del cliente. */
export const localidadDe = (v: VentaConDetalles) => v.direccionCliente?.localidad || v.cliente?.localidad?.nombre || 'Sin localidad';
