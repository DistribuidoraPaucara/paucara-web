import { useDashboardRoute } from '@/application/hooks/use-dashboard-route';
import { cn } from '@/lib/utils';
import { NavFooter } from '@/presentation/components/nav-footer';
import { NavMain } from '@/presentation/components/nav-main';
import { NavUser } from '@/presentation/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/presentation/components/ui/sidebar';
import { type NavItem, type SharedData } from '@/types';
import { Link, usePage } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { useEffect, useState } from 'react';
import AppLogo from './app-logo';
import { EVENTO_ACTUALIZAR_MENU, marcarMenuAlDia, menuEstaVencido, publicarMenu } from './menu-compartido';

// Mapeo dinámico de TODOS los iconos de Lucide
// Simplemente asignamos todo lo que se exporta de lucide-react como LucideIcon
const iconMap = LucideIcons as unknown as Record<string, LucideIcon>;

// Debug: Ver cuántos iconos se cargaron y qué tipo son
/* const availableIcons = Object.keys(iconMap).filter(key =>
    key[0] === key[0].toUpperCase() && // Empieza con mayúscula
    !['Icon', 'createLucideIcon', 'default'].includes(key) // No es helper
); */

/* console.log('[AppSidebar] Total de iconos disponibles:', availableIcons.length);
console.log('[AppSidebar] Primeros 10 iconos disponibles:', availableIcons.slice(0, 10));
console.log('[AppSidebar] Ejemplo de icono (Package):', iconMap['Package']);
console.log('[AppSidebar] Tipo de Package:', typeof iconMap['Package']); */

// Tipos para los módulos de la API
interface ModuloAPI {
    id?: number;
    title: string;
    href: string;
    icon?: string;
    categoria?: string | null;
    color?: string | null;
    children?: ModuloAPI[];
}

const processModules = (modules: ModuloAPI[]): NavItem[] =>
    modules.map((module) => ({
        id: module.id,
        title: module.title,
        href: module.href,
        icon: module.icon && iconMap[module.icon] ? iconMap[module.icon] : null,
        categoria: module.categoria ?? null,
        color: module.color ?? null,
        children: module.children ? processModules(module.children) : undefined,
    }));

/*
 * Caché del menú. Cada página monta su propio layout, así que sin esto el menú
 * se pedía al servidor (y mostraba el esqueleto) en cada navegación.
 * - En memoria: dura mientras la pestaña no se recargue.
 * - En sessionStorage: al recargar se pinta al instante y se actualiza en segundo plano.
 * La clave lleva el id del usuario para no mostrar el menú de otra sesión.
 */
let menuEnMemoria: { userId: number | string; items: NavItem[] } | null = null;
// Número del último pedido: si llegan dos respuestas, solo vale la más reciente
let ultimoPedido = 0;
const claveSesion = (userId: number | string) => `sidebar-menu:${userId}`;

function leerSesion(userId: number | string): ModuloAPI[] | null {
    try {
        const raw = sessionStorage.getItem(claveSesion(userId));
        return raw ? (JSON.parse(raw) as ModuloAPI[]) : null;
    } catch {
        return null;
    }
}

// Hook personalizado para obtener módulos del sidebar
const useSidebarModules = () => {
    const { props } = usePage<SharedData>();
    const userId = props.auth?.user?.id ?? 'anon';

    const inicial = (): NavItem[] | null => {
        if (menuEnMemoria && menuEnMemoria.userId === userId) return menuEnMemoria.items;
        const guardado = typeof window !== 'undefined' ? leerSesion(userId) : null;
        return guardado ? processModules(guardado) : null;
    };

    const [modules, setModules] = useState<NavItem[]>(() => inicial() ?? []);
    const [loading, setLoading] = useState(() => inicial() === null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelado = false;
        const fetchModules = async () => {
            const pedido = ++ultimoPedido;
            try {
                const response = await fetch('/api/modulos-sidebar', { credentials: 'include' });
                if (!response.ok) {
                    throw new Error(`Error al cargar módulos del sidebar (Status: ${response.status})`);
                }
                const data: ModuloAPI[] = await response.json();
                if (pedido !== ultimoPedido) return;
                const items = processModules(data);
                marcarMenuAlDia();
                menuEnMemoria = { userId, items };
                try {
                    sessionStorage.setItem(claveSesion(userId), JSON.stringify(data));
                } catch {
                    // sessionStorage lleno o bloqueado: la caché en memoria basta
                }
                if (!cancelado) {
                    setModules(items);
                    setError(null);
                }
            } catch (err) {
                console.error('Error fetching sidebar modules:', err);
                if (!cancelado && modules.length === 0) {
                    setError(err instanceof Error ? err.message : 'Error desconocido');
                }
            } finally {
                if (!cancelado) setLoading(false);
            }
        };

        // Con el menú en memoria no hace falta pedirlo, salvo que sus módulos hayan cambiado
        if (menuEnMemoria && menuEnMemoria.userId === userId) {
            setModules(menuEnMemoria.items);
            setLoading(false);
            if (menuEstaVencido()) fetchModules();
        } else {
            fetchModules();
        }

        window.addEventListener(EVENTO_ACTUALIZAR_MENU, fetchModules);
        return () => {
            cancelado = true;
            window.removeEventListener(EVENTO_ACTUALIZAR_MENU, fetchModules);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId]);

    return { modules, loading, error };
};

const footerNavItems: NavItem[] = [];

export function AppSidebar() {
    const { modules, loading, error } = useSidebarModules();
    const dashboardRoute = useDashboardRoute();

    // Compartir los módulos con el header (módulo activo con su color)
    useEffect(() => {
        publicarMenu(modules);
    }, [modules]);

    // Mientras carga, mostrar esqueleto
    if (loading) {
        return (
            <Sidebar collapsible="icon" variant="inset">
                <SidebarHeader className="border-b border-sidebar-foreground/10 dark:border-sidebar-foreground/10">
                    <SidebarMenu>
                        <SidebarMenuItem>
                            <SidebarMenuButton
                                size="lg"
                                asChild
                                className={cn(
                                    'group relative flex w-full items-center justify-center rounded-lg p-1',
                                    'transition-all duration-200 ease-out',
                                    'hover:bg-sidebar-accent/50 dark:hover:bg-sidebar-accent/40',
                                    'border border-sidebar-foreground/10 dark:border-sidebar-foreground/10',
                                    'hover:border-sidebar-accent/30 dark:hover:border-sidebar-accent/30',
                                )}
                            >
                                <Link href={dashboardRoute} prefetch>
                                    <AppLogo />
                                </Link>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarHeader>

                <SidebarContent>
                    <div className="space-y-2 p-2">
                        {[...Array(8)].map((_, i) => (
                            <div key={i} className="h-8 animate-pulse rounded bg-gray-200 dark:bg-gray-700" />
                        ))}
                    </div>
                </SidebarContent>

                <SidebarFooter>
                    <NavFooter items={footerNavItems} className="mt-auto" />
                    <NavUser />
                </SidebarFooter>
            </Sidebar>
        );
    }

    return (
        <Sidebar collapsible="icon" variant="inset">
            <SidebarHeader className="border-b border-sidebar-foreground/10 dark:border-sidebar-foreground/10">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            size="lg"
                            asChild
                            className={cn(
                                'group relative flex w-full items-center justify-center rounded-lg px-3 py-2.5',
                                'transition-all duration-200 ease-out',
                                'hover:bg-sidebar-accent/50 dark:hover:bg-sidebar-accent/40',
                                'border border-sidebar-foreground/10 dark:border-sidebar-foreground/10',
                                'hover:border-sidebar-accent/30 dark:hover:border-sidebar-accent/30',
                            )}
                        >
                            <Link href={dashboardRoute} prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent>
                {error ? (
                    <div className="p-4 text-sm text-red-600 dark:text-red-400">
                        <p>Error al cargar módulos:</p>
                        <p className="text-xs">{error}</p>
                    </div>
                ) : (
                    <NavMain items={modules} />
                )}
            </SidebarContent>

            <SidebarFooter>
                <NavFooter items={footerNavItems} className="mt-auto" />
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
