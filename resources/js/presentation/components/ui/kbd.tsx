import type { ReactNode } from 'react';

// Tecla que se muestra junto a un campo o botón. Solo en pantallas grandes: en el celular no hay teclado.
export function Kbd({ children, className = '' }: { children: ReactNode; className?: string }) {
    return (
        <kbd
            className={`hidden h-4 items-center rounded border border-slate-300 bg-white px-1 font-sans text-[10px] leading-none font-medium text-slate-500 lg:inline-flex dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 ${className}`}
        >
            {children}
        </kbd>
    );
}

// La misma tecla dentro de un botón de color
export function KbdBoton({ children }: { children: ReactNode }) {
    return (
        <kbd className="ml-0.5 hidden h-4 items-center rounded border border-current/30 bg-current/10 px-1 font-sans text-[10px] leading-none font-medium lg:inline-flex">
            {children}
        </kbd>
    );
}
