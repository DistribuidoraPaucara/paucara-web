import { cn } from '@/lib/utils';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/presentation/components/ui/dropdown-menu';
import {
    SidebarGroup,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuAction,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    useSidebar,
} from '@/presentation/components/ui/sidebar';
import type { NavItem, SharedData } from '@/types';
import { Link, router, usePage } from '@inertiajs/react';
import { ChevronDown, Clock, Search, X } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIAS, claveCategoria, coincide, EVENTO_BUSCAR_MENU, getUrlString, moduloDeUrl, ruta, sinAcentos, tonoDe } from './menu-compartido';

interface NavMainProps {
    items: NavItem[];
}

// ─── Persistencia local ────────────────────────────────────────────────

function leer<T>(clave: string, defecto: T): T {
    try {
        const raw = localStorage.getItem(clave);
        return raw ? (JSON.parse(raw) as T) : defecto;
    } catch {
        return defecto;
    }
}
function guardar(clave: string, valor: unknown) {
    try {
        localStorage.setItem(clave, JSON.stringify(valor));
    } catch {
        // almacenamiento no disponible: no pasa nada
    }
}

const MAX_RECIENTES = 5;

// Resalta el texto buscado
function Resaltado({ texto, busqueda }: { texto: string; busqueda: string }) {
    if (!busqueda) return <>{texto}</>;
    const i = sinAcentos(texto).indexOf(sinAcentos(busqueda));
    if (i < 0) return <>{texto}</>;
    return (
        <>
            {texto.slice(0, i)}
            <mark className="rounded-sm bg-yellow-200 px-0.5 text-inherit dark:bg-yellow-500/30">{texto.slice(i, i + busqueda.length)}</mark>
            {texto.slice(i + busqueda.length)}
        </>
    );
}

function CajaIcono({ item, activo, pequena = false }: { item: NavItem; activo: boolean; pequena?: boolean }) {
    const tono = tonoDe(item);
    const Icono = item.icon;
    return (
        <span
            className={cn(
                'flex shrink-0 items-center justify-center rounded-md transition-colors',
                pequena ? 'h-5 w-5' : 'h-6 w-6',
                activo ? tono.activo : tono.icono,
            )}
        >
            {Icono ? <Icono className={pequena ? 'h-3 w-3' : 'h-3.5 w-3.5'} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
        </span>
    );
}

// ─── Menú ──────────────────────────────────────────────────────────────

interface Entrada {
    item: NavItem;
    padre: NavItem | null;
    href: string;
}

export function NavMain({ items }: NavMainProps) {
    const { url, props } = usePage<SharedData>();
    const { state, setOpen, isMobile, setOpenMobile } = useSidebar();
    const colapsado = state === 'collapsed' && !isMobile;
    const userId = props.auth?.user?.id ?? 'anon';
    const claveRecientes = `sidebar-recientes:${userId}`;

    const [busqueda, setBusqueda] = useState('');
    // Acordeón: una sola sección abierta; al entrar, la del módulo actual
    const seccionDeUrl = () => {
        const m = moduloDeUrl(items, url)?.modulo;
        return m && m.children?.length ? String(m.id ?? m.title) : null;
    };
    const [abierta, setAbierta] = useState<string | null>(seccionDeUrl);
    const [recientes, setRecientes] = useState<string[]>(() => leer<string[]>(claveRecientes, []));
    const buscadorRef = useRef<HTMLInputElement>(null);

    const actual = url.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';

    // Todas las entradas navegables (padres con ruta e hijos), para activo, búsqueda y recientes
    const entradas = useMemo<Entrada[]>(() => {
        const lista: Entrada[] = [];
        items.forEach((item) => {
            if (item.href) lista.push({ item, padre: null, href: ruta(item.href) });
            item.children?.forEach((hijo) => {
                if (hijo.href) lista.push({ item: hijo, padre: item, href: ruta(hijo.href) });
            });
        });
        return lista;
    }, [items]);

    // Activo: la ruta más larga que contiene a la actual (una sola entrada a la vez)
    const hrefActivo = useMemo(() => {
        let mejor = '';
        entradas.forEach((e) => {
            if (e.href && coincide(actual, e.href) && e.href.length > mejor.length) mejor = e.href;
        });
        return mejor;
    }, [entradas, actual]);

    const esActivo = (href: NavItem['href']) => !!href && ruta(href) === hrefActivo;
    const padreActivo = (item: NavItem) => esActivo(item.href) || !!item.children?.some((c) => esActivo(c.href));
    const claveItem = (item: NavItem) => String(item.id ?? item.title);

    // Al navegar: dejar abierta solo la sección del módulo actual y registrar en recientes
    useEffect(() => {
        setAbierta(seccionDeUrl());
        if (hrefActivo) {
            setRecientes((prev) => {
                const nuevo = [hrefActivo, ...prev.filter((h) => h !== hrefActivo)].slice(0, MAX_RECIENTES + 1);
                guardar(claveRecientes, nuevo);
                return nuevo;
            });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hrefActivo, items]);

    // Ctrl/Cmd + K enfoca el buscador (abre el menú si está colapsado)
    useEffect(() => {
        const alPulsar = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                if (state === 'collapsed') setOpen(true);
                setTimeout(() => buscadorRef.current?.focus(), 50);
            }
        };
        // El botón "Buscar" del header abre el mismo buscador
        const alPedir = () => {
            if (state === 'collapsed') setOpen(true);
            if (isMobile) setOpenMobile(true);
            setTimeout(() => buscadorRef.current?.focus(), 80);
        };
        window.addEventListener('keydown', alPulsar);
        window.addEventListener(EVENTO_BUSCAR_MENU, alPedir);
        return () => {
            window.removeEventListener('keydown', alPulsar);
            window.removeEventListener(EVENTO_BUSCAR_MENU, alPedir);
        };
    }, [state, setOpen, isMobile, setOpenMobile]);

    // Abrir una sección cierra la anterior; tocar la abierta la cierra
    const alternar = (item: NavItem) => {
        const k = claveItem(item);
        setAbierta((prev) => (prev === k ? null : k));
    };

    // Limpiar la preferencia de la versión anterior (secciones recordadas)
    useEffect(() => {
        try {
            localStorage.removeItem(`sidebar-expandidos:${userId}`);
        } catch {
            // sin almacenamiento
        }
    }, [userId]);

    // Grupos por categoría, en el orden de CATEGORIAS; dentro, el orden que trae la API
    const grupos = useMemo(
        () =>
            CATEGORIAS.map((c) => ({ ...c, items: items.filter((i) => claveCategoria(i.categoria) === c.clave) })).filter((g) => g.items.length > 0),
        [items],
    );

    const resultados = useMemo(() => {
        const q = sinAcentos(busqueda);
        if (!q) return [];
        return entradas.filter((e) => sinAcentos(e.item.title).includes(q) || (e.padre && sinAcentos(e.padre.title).includes(q))).slice(0, 25);
    }, [busqueda, entradas]);

    const listaRecientes = useMemo(
        () =>
            recientes
                .filter((h) => h !== hrefActivo)
                .map((h) => entradas.find((e) => e.href === h))
                .filter((e): e is Entrada => !!e)
                .slice(0, MAX_RECIENTES - 1),
        [recientes, entradas, hrefActivo],
    );

    const limpiarRecientes = () => {
        setRecientes([]);
        guardar(claveRecientes, []);
    };

    // ── Fila de una entrada (búsqueda y recientes) ──
    const filaEntrada = (e: Entrada, key: string, conBusqueda = false) => (
        <SidebarMenuItem key={key}>
            <SidebarMenuButton asChild isActive={esActivo(e.item.href)} tooltip={e.item.title} className="h-auto py-1.5">
                <Link href={e.item.href!} onClick={() => conBusqueda && setBusqueda('')}>
                    <CajaIcono item={e.padre ?? e.item} activo={false} pequena />
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">
                            <Resaltado texto={e.item.title} busqueda={conBusqueda ? busqueda : ''} />
                        </span>
                        {e.padre && <span className="block truncate text-[10px] text-sidebar-foreground/50">{e.padre.title}</span>}
                    </span>
                </Link>
            </SidebarMenuButton>
        </SidebarMenuItem>
    );

    // ── Fila principal de un módulo ──
    const filaModulo = (item: NavItem) => {
        const hijos = item.children ?? [];
        const tieneHijos = hijos.length > 0;
        const activo = padreActivo(item);
        const abierto = abierta === claveItem(item);
        const tono = tonoDe(item);

        const contenido = (
            <>
                {activo && <span className={cn('absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r', tono.barra)} />}
                <CajaIcono item={item} activo={activo} />
                <span className={cn('truncate text-sm', activo ? cn('font-semibold', tono.texto) : 'font-medium')}>{item.title}</span>
            </>
        );
        const claseFila = cn('relative', activo && tono.fila, tieneHijos && 'pr-8');

        // Colapsado: los módulos con submenú se abren como lista flotante
        if (colapsado && tieneHijos) {
            return (
                <SidebarMenuItem key={claveItem(item)}>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <SidebarMenuButton tooltip={item.title} className={claseFila}>
                                {contenido}
                            </SidebarMenuButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent side="right" align="start" className="min-w-52">
                            <DropdownMenuLabel className="flex items-center gap-2">
                                <CajaIcono item={item} activo={false} pequena />
                                {item.title}
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {item.href && (
                                <DropdownMenuItem asChild>
                                    <Link href={item.href} className={cn(esActivo(item.href) && cn('font-semibold', tono.texto))}>
                                        Inicio de {item.title}
                                    </Link>
                                </DropdownMenuItem>
                            )}
                            {hijos.map((h) =>
                                h.href ? (
                                    <DropdownMenuItem key={claveItem(h)} asChild>
                                        <Link href={h.href} className={cn(esActivo(h.href) && cn('font-semibold', tono.texto))}>
                                            {h.title}
                                        </Link>
                                    </DropdownMenuItem>
                                ) : null,
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </SidebarMenuItem>
            );
        }

        return (
            <SidebarMenuItem key={claveItem(item)}>
                {item.href ? (
                    // El nombre lleva a la página del módulo; la flecha solo abre/cierra
                    <SidebarMenuButton asChild tooltip={item.title} className={claseFila}>
                        <Link href={item.href}>{contenido}</Link>
                    </SidebarMenuButton>
                ) : (
                    <SidebarMenuButton tooltip={item.title} className={claseFila} onClick={() => tieneHijos && alternar(item)}>
                        {contenido}
                    </SidebarMenuButton>
                )}

                {tieneHijos && (
                    <SidebarMenuAction
                        onClick={() => alternar(item)}
                        aria-label={abierto ? `Cerrar ${item.title}` : `Abrir ${item.title}`}
                        aria-expanded={abierto}
                    >
                        <ChevronDown className={cn('transition-transform duration-200', abierto && 'rotate-180')} />
                    </SidebarMenuAction>
                )}

                {tieneHijos && abierto && (
                    <SidebarMenuSub className="duration-150 animate-in fade-in slide-in-from-top-1">
                        {hijos.map((h) => {
                            const hijoActivo = esActivo(h.href);
                            return (
                                <SidebarMenuSubItem key={claveItem(h)}>
                                    {h.href ? (
                                        <SidebarMenuSubButton
                                            asChild
                                            isActive={hijoActivo}
                                            className={cn(hijoActivo && cn('font-semibold', tono.fila, tono.texto))}
                                        >
                                            <Link href={h.href}>
                                                <span
                                                    className={cn(
                                                        'h-1.5 w-1.5 shrink-0 rounded-full',
                                                        hijoActivo ? tono.barra : 'bg-sidebar-foreground/25',
                                                    )}
                                                />
                                                <span className="truncate">{h.title}</span>
                                            </Link>
                                        </SidebarMenuSubButton>
                                    ) : (
                                        <SidebarMenuSubButton className="cursor-not-allowed opacity-50">
                                            <span className="truncate">{h.title}</span>
                                        </SidebarMenuSubButton>
                                    )}
                                </SidebarMenuSubItem>
                            );
                        })}
                    </SidebarMenuSub>
                )}
            </SidebarMenuItem>
        );
    };

    return (
        <>
            {/* Buscador (oculto con el menú colapsado; Ctrl+K lo abre) */}
            {!colapsado && (
                <div className="px-2 pt-3">
                    <div className="relative">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-sidebar-foreground/40" />
                        <input
                            ref={buscadorRef}
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                    setBusqueda('');
                                    buscadorRef.current?.blur();
                                }
                                if (e.key === 'Enter' && resultados[0]?.item.href) {
                                    router.visit(getUrlString(resultados[0].item.href));
                                    setBusqueda('');
                                }
                            }}
                            placeholder="Buscar módulo…"
                            aria-label="Buscar módulo"
                            className="h-8 w-full rounded-md border border-sidebar-border bg-sidebar-accent/40 pr-12 pl-8 text-sm text-sidebar-foreground outline-none placeholder:text-sidebar-foreground/40 focus:border-sidebar-ring focus:ring-2 focus:ring-sidebar-ring/30"
                        />
                        {busqueda ? (
                            <button
                                type="button"
                                onClick={() => setBusqueda('')}
                                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-sidebar-foreground/50 hover:text-sidebar-foreground"
                                aria-label="Limpiar búsqueda"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        ) : (
                            <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-sidebar-border px-1 font-mono text-[10px] text-sidebar-foreground/40">
                                Ctrl K
                            </kbd>
                        )}
                    </div>
                </div>
            )}

            {busqueda.trim() ? (
                <SidebarGroup>
                    <SidebarGroupLabel>
                        {resultados.length} {resultados.length === 1 ? 'resultado' : 'resultados'}
                    </SidebarGroupLabel>
                    {resultados.length === 0 ? (
                        <p className="px-2 py-3 text-xs text-sidebar-foreground/50">No hay módulos con “{busqueda.trim()}”.</p>
                    ) : (
                        <SidebarMenu className="gap-0.5">{resultados.map((e) => filaEntrada(e, `${e.href}-${e.item.title}`, true))}</SidebarMenu>
                    )}
                </SidebarGroup>
            ) : (
                <>
                    {!colapsado && listaRecientes.length > 0 && (
                        <SidebarGroup className="pb-0">
                            <SidebarGroupLabel className="flex items-center justify-between">
                                <span className="flex items-center gap-1">
                                    <Clock className="h-3 w-3" /> Recientes
                                </span>
                                <button
                                    type="button"
                                    onClick={limpiarRecientes}
                                    className="text-[10px] font-normal text-sidebar-foreground/40 normal-case hover:text-sidebar-foreground"
                                >
                                    Limpiar
                                </button>
                            </SidebarGroupLabel>
                            <SidebarMenu className="gap-0.5">{listaRecientes.map((e) => filaEntrada(e, `r-${e.href}`))}</SidebarMenu>
                        </SidebarGroup>
                    )}

                    {grupos.map((g) => (
                        <Fragment key={g.clave}>
                            <SidebarGroup className="py-1">
                                <SidebarGroupLabel className="text-[10px] font-semibold tracking-wider text-sidebar-foreground/45 uppercase">
                                    {g.label}
                                </SidebarGroupLabel>
                                <SidebarMenu className="gap-0.5">{g.items.map((item) => filaModulo(item))}</SidebarMenu>
                            </SidebarGroup>
                        </Fragment>
                    ))}
                </>
            )}
        </>
    );
}
