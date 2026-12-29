import type { Id } from '@/domain/entities/shared';

/** Número de venta que abre su detalle en otra pestaña, sin perder lo que se está armando. */
export default function VentaIdLink({ id }: { id: Id }) {
    return (
        <a
            href={`/ventas/${id}`}
            target="_blank"
            rel="noopener noreferrer"
            title="Ver la venta en otra pestaña"
            // La fila marca o desmarca la venta al hacer clic
            onClick={(e) => e.stopPropagation()}
            className="font-medium text-blue-700 hover:underline dark:text-blue-300"
        >
            #{id}
        </a>
    );
}
