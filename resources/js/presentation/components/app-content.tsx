import { cn } from '@/lib/utils';
import { SidebarInset } from '@/presentation/components/ui/sidebar';
import * as React from 'react';

interface AppContentProps extends React.ComponentProps<'main'> {
    variant?: 'header' | 'sidebar';
}

export function AppContent({ variant = 'header', children, className, ...props }: AppContentProps) {
    if (variant === 'sidebar') {
        // Un único contenedor de scroll: el panel ocupa exactamente la altura visible
        // (100svh menos el margen de la variante "inset" en escritorio) y scrollea por dentro.
        // Así la ventana nunca genera un segundo scroll y los elementos sticky funcionan dentro del panel.
        return (
            <SidebarInset className={cn('h-svh overflow-y-auto md:h-[calc(100svh-1rem)]', className)} {...props}>
                {children}
            </SidebarInset>
        );
    }

    return (
        <main className={cn('mx-auto flex h-full w-full flex-1 flex-col gap-4 overflow-y-auto rounded-xl px-4 sm:px-6 lg:max-w-7xl', className)} {...props}>
            {children}
        </main>
    );
}
