/**
 * Atajos de teclado de los formularios con productos (ventas, proformas y compras).
 *
 * F2 → buscador de productos · F4 → cliente/proveedor · F8 → tipo de pago · F9 → guardar · F10 → cobro (ventas)
 *
 * Las teclas de la tabla (Enter, flechas, Ctrl+Supr) están en ProductosTable.
 */
import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';

const SELECTOR_BUSCADOR = '[data-buscador-productos]';

const enfocar = (elemento: HTMLElement | null): boolean => {
    if (!elemento || (elemento as HTMLInputElement).disabled || elemento.getAttribute('aria-disabled') === 'true') return false;
    elemento.focus();
    if (elemento instanceof HTMLInputElement && ['text', 'number'].includes(elemento.type)) elemento.select();
    return true;
};

// `espera` da tiempo a que una ventana termine de cerrarse y devuelva el foco
export const irABuscadorProductos = (espera = 0) => {
    setTimeout(() => enfocar(document.querySelector<HTMLElement>(SELECTOR_BUSCADOR)), espera);
};

export const irACampo = (id: string, espera = 0) => {
    setTimeout(() => enfocar(document.getElementById(id)), espera);
};

// Enter en un campo no envía el formulario (sí en los que estén dentro de [data-enter-guarda])
export const evitarEnvioConEnter = (e: ReactKeyboardEvent<HTMLFormElement>) => {
    const campo = e.target as HTMLElement;
    if (e.key === 'Enter' && ['INPUT', 'SELECT'].includes(campo.tagName) && !campo.closest('[data-enter-guarda]')) e.preventDefault();
};

interface AtajosDocumento {
    /** id del campo de cliente o proveedor (F4) */
    campoPersona: string;
    /** id del campo de tipo de pago (F8) */
    campoPago: string;
    /** Se llama si F8 no tiene a dónde ir */
    onSinPago?: () => void;
    /** id del campo del cobro (F10). Sin él, F10 no hace nada */
    campoCobro?: string;
    /** Se llama si F10 no tiene a dónde ir */
    onSinCobro?: () => void;
    /** F9 */
    onGuardar: () => void;
    /** Al abrir la pantalla, deja el cursor en cliente/proveedor */
    enfocarAlAbrir?: boolean;
}

export function useAtajosDocumento(opciones: AtajosDocumento) {
    const ref = useRef(opciones);
    useEffect(() => {
        ref.current = opciones;
    });

    useEffect(() => {
        const alPulsar = (e: KeyboardEvent) => {
            const sinModificador = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
            const guardar = sinModificador && e.key === 'F9';
            const tecla = sinModificador && ['F2', 'F4', 'F8', 'F10'].includes(e.key) ? e.key : null;
            if (!guardar && !tecla) return;
            if (tecla === 'F10' && !ref.current.campoCobro) return;
            // Con una ventana abierta, las teclas son de esa ventana
            if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;

            e.preventDefault();
            if (e.repeat) return;

            if (guardar) {
                // Algunos campos de la tabla guardan su valor al salir: se sale y se vuelve antes de enviar
                const campo = document.activeElement as HTMLElement | null;
                if (campo?.matches('[data-campo-fila]')) {
                    campo.blur();
                    campo.focus();
                }
                setTimeout(() => ref.current.onGuardar(), 0);
                return;
            }
            if (tecla === 'F2') enfocar(document.querySelector<HTMLElement>(SELECTOR_BUSCADOR));
            if (tecla === 'F4') enfocar(document.getElementById(ref.current.campoPersona));
            if (tecla === 'F10' && !enfocar(document.getElementById(ref.current.campoCobro ?? ''))) ref.current.onSinCobro?.();
            if (tecla === 'F8') {
                const pago = document.getElementById(ref.current.campoPago);
                if (!enfocar(pago)) ref.current.onSinPago?.();
                // El desplegable se abre de una vez, listo para elegir con las flechas
                else if (pago?.getAttribute('role') === 'combobox' && pago.getAttribute('aria-expanded') === 'false') pago.click();
            }
        };
        window.addEventListener('keydown', alPulsar);
        return () => window.removeEventListener('keydown', alPulsar);
    }, []);

    useEffect(() => {
        // En pantallas táctiles no: abriría el teclado del celular sin pedirlo
        if (!ref.current.enfocarAlAbrir || window.matchMedia('(pointer: coarse)').matches) return;
        const id = setTimeout(() => {
            // Si la persona ya empezó a usar otro campo, no se le quita el cursor
            if (document.activeElement && document.activeElement !== document.body) return;
            enfocar(document.getElementById(ref.current.campoPersona));
        }, 150);
        return () => clearTimeout(id);
    }, []);
}
