/**
 * Badge de Estado para Proformas
 *
 * Componente con integración completa a estados centralizados (Fase 3.7).
 * Usa hooks dinámicos para obtener datos desde la API.
 * Fallback automático a datos hardcodeados si el hook no está disponible.
 *
 * @phase Fase 3.7: Refactorización con hooks dinámicos
 */

import { useMemo } from 'react';
import { AlertTriangle, CheckCircle, Clock, Pencil, ShoppingCart, XCircle, type LucideIcon } from 'lucide-react';
import { useProformaEstadoBadge } from '@/application/hooks';
import { getEstadoBadge } from '@/domain/entities/proformas';

// Ícono por código de estado (se muestra antes del texto)
const ICONOS_ESTADO: Record<string, LucideIcon> = {
    BORRADOR: Pencil,
    PENDIENTE: Clock,
    APROBADA: CheckCircle,
    RECHAZADA: XCircle,
    CONVERTIDA: ShoppingCart,
    VENCIDA: AlertTriangle,
};

// Tono por estado (estilo Enterprise Minimal: fondo suave + texto oscuro)
const TONOS_ESTADO: Record<string, string> = {
    BORRADOR: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
    PENDIENTE: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30',
    APROBADA: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30',
    RECHAZADA: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30',
    CONVERTIDA: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30',
    VENCIDA: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:ring-orange-500/30',
};
const TONO_DEFAULT = 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';

interface ProformaEstadoBadgeProps {
    estado: string;
    className?: string;
}

/**
 * Componente Badge para mostrar el estado de una proforma
 *
 * Usa hook dinámico para obtener información del estado desde la API.
 * Fallback automático a datos hardcodeados si los datos no están disponibles.
 *
 * @example
 * <ProformaEstadoBadge estado="APROBADA" />
 *
 * @example
 * // Con clases Tailwind personalizadas
 * <ProformaEstadoBadge estado="PENDIENTE" className="text-lg" />
 *
 * @example
 * // Dentro de EstadosProvider (Fase 3.7)
 * <EstadosProvider>
 *   <ProformaEstadoBadge estado="RECHAZADA" />
 * </EstadosProvider>
 */
export function ProformaEstadoBadge({ estado, className }: ProformaEstadoBadgeProps) {
    // Fase 3.7: Integración con hook dinámico
    const getEstadoBadgeInfo = useProformaEstadoBadge();

    // Obtener información dinámica del estado
    const badgeInfo = useMemo(() => {
        const info = getEstadoBadgeInfo(estado);

        if (info) {
            return info;
        }

        // Fallback a función hardcodeada si no hay información dinámica
        return getEstadoBadge(estado);
    }, [estado, getEstadoBadgeInfo]);

    const Icono = ICONOS_ESTADO[estado];

    return (
        <span
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                TONOS_ESTADO[estado] ?? TONO_DEFAULT
            } ${className ?? ''}`}
        >
            {Icono && <Icono className="h-3 w-3 shrink-0" />}
            {badgeInfo.label}
        </span>
    );
}
