import clientes from '@/routes/clientes';
import { ExternalLink } from 'lucide-react';

/** Abre la edición del cliente en otra pestaña, sin salir de la pantalla actual. */
export default function EditarClienteLink({ clienteId }: { clienteId: number | string }) {
    return (
        <a
            href={clientes.edit.url(Number(clienteId))}
            target="_blank"
            rel="noopener noreferrer"
            title="Editar cliente en otra pestaña"
            className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline dark:text-blue-400"
        >
            <ExternalLink className="h-3 w-3" />
            Editar cliente
        </a>
    );
}
