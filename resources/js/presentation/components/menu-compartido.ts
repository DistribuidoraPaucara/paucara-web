import type { NavItem } from '@/types';
import type { InertiaLinkProps } from '@inertiajs/react';
import { useSyncExternalStore } from 'react';

/*
 * Utilidades compartidas del menú lateral: categorías y colores, rutas,
 * y un pequeño "store" con los módulos cargados para que otras partes
 * (el header) sepan en qué módulo está el usuario sin volver a pedir el menú.
 */

// ─── Categorías: orden y color en pantalla (no cambia los datos) ───────

export interface Tono {
    icono: string; // caja del ícono en reposo
    activo: string; // caja del ícono cuando está activo
    fila: string; // fondo de la fila activa
    barra: string; // barra lateral de la fila activa
    texto: string; // texto activo
}

export const CATEGORIAS: { clave: string; label: string; tono: Tono }[] = [
    {
        clave: 'comercial',
        label: 'Comercial',
        tono: {
            icono: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
            activo: 'bg-blue-600 text-white',
            fila: 'bg-blue-500/10',
            barra: 'bg-blue-600',
            texto: 'text-blue-700 dark:text-blue-300',
        },
    },
    {
        clave: 'inventario',
        label: 'Inventario',
        tono: {
            icono: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
            activo: 'bg-emerald-600 text-white',
            fila: 'bg-emerald-500/10',
            barra: 'bg-emerald-600',
            texto: 'text-emerald-700 dark:text-emerald-300',
        },
    },
    {
        clave: 'logistica',
        label: 'Logística',
        tono: {
            icono: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
            activo: 'bg-amber-500 text-white',
            fila: 'bg-amber-500/10',
            barra: 'bg-amber-500',
            texto: 'text-amber-700 dark:text-amber-300',
        },
    },
    {
        clave: 'finanzas',
        label: 'Finanzas',
        tono: {
            icono: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
            activo: 'bg-violet-600 text-white',
            fila: 'bg-violet-500/10',
            barra: 'bg-violet-600',
            texto: 'text-violet-700 dark:text-violet-300',
        },
    },
    {
        clave: 'rrhh',
        label: 'Recursos Humanos',
        tono: {
            icono: 'bg-pink-500/10 text-pink-600 dark:text-pink-400',
            activo: 'bg-pink-600 text-white',
            fila: 'bg-pink-500/10',
            barra: 'bg-pink-600',
            texto: 'text-pink-700 dark:text-pink-300',
        },
    },
    {
        clave: 'marketing',
        label: 'Marketing',
        tono: {
            icono: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
            activo: 'bg-rose-600 text-white',
            fila: 'bg-rose-500/10',
            barra: 'bg-rose-600',
            texto: 'text-rose-700 dark:text-rose-300',
        },
    },
    {
        clave: 'reportes',
        label: 'Reportes',
        tono: {
            icono: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
            activo: 'bg-cyan-600 text-white',
            fila: 'bg-cyan-500/10',
            barra: 'bg-cyan-600',
            texto: 'text-cyan-700 dark:text-cyan-300',
        },
    },
    {
        clave: 'configuracion',
        label: 'Configuración',
        tono: {
            icono: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
            activo: 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-900',
            fila: 'bg-slate-500/10',
            barra: 'bg-slate-600 dark:bg-slate-300',
            texto: 'text-slate-800 dark:text-slate-100',
        },
    },
    {
        clave: 'general',
        label: 'General',
        tono: {
            icono: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
            activo: 'bg-sky-600 text-white',
            fila: 'bg-sky-500/10',
            barra: 'bg-sky-600',
            texto: 'text-sky-700 dark:text-sky-300',
        },
    },
];

export const sinAcentos = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Las categorías en la BD no son uniformes ("Ventas", "ventas", "admin"…)
export function claveCategoria(categoria?: string | null): string {
    const c = sinAcentos(categoria ?? '');
    if (['comercial', 'ventas', 'compras'].includes(c)) return 'comercial';
    if (c === 'inventario') return 'inventario';
    if (c === 'logistica') return 'logistica';
    if (c === 'finanzas') return 'finanzas';
    if (c === 'recursos humanos') return 'rrhh';
    if (c === 'marketing') return 'marketing';
    if (c === 'reportes') return 'reportes';
    if (['configuracion', 'admin', 'administracion'].includes(c)) return 'configuracion';
    return 'general';
}

export const tonoDe = (item: NavItem): Tono =>
    (CATEGORIAS.find((c) => c.clave === claveCategoria(item.categoria)) ?? CATEGORIAS[CATEGORIAS.length - 1]).tono;

// ─── URLs ──────────────────────────────────────────────────────────────

export const getUrlString = (href: NonNullable<InertiaLinkProps['href']> | null | undefined): string => {
    if (!href) return '';
    return typeof href === 'string' ? href : href.url || '';
};

export const ruta = (href: NonNullable<InertiaLinkProps['href']> | null | undefined) => {
    const u = getUrlString(href).split('?')[0].split('#')[0];
    return u.length > 1 ? u.replace(/\/+$/, '') : u;
};

// La ruta actual "cae" dentro de un módulo si es igual o un subnivel suyo (/productos/10 → /productos)
export const coincide = (actual: string, href: string) => (href === '/' ? actual === '/' : actual === href || actual.startsWith(href + '/'));

// ─── Store del menú ───────────────────────────────────────────────────

let menuActual: NavItem[] = [];
const oyentes = new Set<() => void>();

export function publicarMenu(items: NavItem[]) {
    if (items === menuActual) return;
    menuActual = items;
    oyentes.forEach((o) => o());
}

export function useMenu(): NavItem[] {
    return useSyncExternalStore(
        (o) => {
            oyentes.add(o);
            return () => oyentes.delete(o);
        },
        () => menuActual,
        () => menuActual,
    );
}

/** Módulo (y submódulo) correspondiente a la URL actual: la ruta más específica que la contiene */
export function moduloDeUrl(items: NavItem[], url: string): { modulo: NavItem; sub: NavItem | null } | null {
    const actual = url.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
    let mejor: { modulo: NavItem; sub: NavItem | null; largo: number } | null = null;
    for (const item of items) {
        const candidatos: [NavItem | null, NavItem['href']][] = [
            [null, item.href],
            ...(item.children ?? []).map((c) => [c, c.href] as [NavItem, NavItem['href']]),
        ];
        for (const [sub, href] of candidatos) {
            const h = ruta(href);
            if (h && coincide(actual, h) && (!mejor || h.length > mejor.largo)) mejor = { modulo: item, sub, largo: h.length };
        }
    }
    return mejor ? { modulo: mejor.modulo, sub: mejor.sub } : null;
}

// ─── Actualizar el menú tras cambiar sus módulos ──────────────────────

export const EVENTO_ACTUALIZAR_MENU = 'menu:actualizar';

// Sigue vencido hasta que el menú se vuelva a pedir con éxito, aunque entretanto se cambie de página
let menuVencido = false;
export const menuEstaVencido = () => menuVencido;
export const marcarMenuAlDia = () => {
    menuVencido = false;
};

/** Vuelve a pedir el menú lateral. Llamar después de crear, editar, activar o eliminar un módulo. */
export function actualizarMenu() {
    menuVencido = true;
    window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_MENU));
}

// ─── Buscador del menú (Ctrl+K o botón del header) ────────────────────

export const EVENTO_BUSCAR_MENU = 'menu:buscar';
export const abrirBuscadorMenu = () => window.dispatchEvent(new Event(EVENTO_BUSCAR_MENU));
