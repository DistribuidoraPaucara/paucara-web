import type { Empleado } from '@/domain/entities/empleados';

// Los mismos valores que acepta la columna "estado" en la base de datos
export const ESTADOS: Record<string, { texto: string; clase: string }> = {
    activo: {
        texto: 'Activo',
        clase: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30',
    },
    vacaciones: { texto: 'Vacaciones', clase: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30' },
    permiso: {
        texto: 'Permiso',
        clase: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30',
    },
    suspendido: {
        texto: 'Suspendido',
        clase: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30',
    },
    inactivo: { texto: 'Inactivo', clase: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700' },
    despedido: { texto: 'Despedido', clase: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/30' },
};

// Las fechas llegan como "2025-06-18": se leen en hora local para no retroceder un día
export const fechaLocal = (valor: string) => {
    const [anio, mes, dia] = valor.slice(0, 10).split('-').map(Number);
    return new Date(anio, mes - 1, dia);
};

export const formatoFecha = (valor?: string | null) =>
    valor ? fechaLocal(valor).toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export function antiguedad(ingreso: string, salida?: string | null) {
    const inicio = fechaLocal(ingreso);
    const fin = salida ? fechaLocal(salida) : new Date();
    let meses = (fin.getFullYear() - inicio.getFullYear()) * 12 + fin.getMonth() - inicio.getMonth();
    if (fin.getDate() < inicio.getDate()) meses--;
    if (meses < 1) return 'Menos de 1 mes';

    const anios = Math.floor(meses / 12);
    const resto = meses % 12;
    return [anios && `${anios} ${anios === 1 ? 'año' : 'años'}`, resto && `${resto} ${resto === 1 ? 'mes' : 'meses'}`].filter(Boolean).join(' y ');
}

export const urlFoto = (ruta?: string | null) => (ruta ? (/^(https?:|\/)/.test(ruta) ? ruta : `/storage/${ruta}`) : null);

export const fotoDe = (empleado: Empleado) => urlFoto(empleado.foto_perfil) ?? empleado.user?.avatar ?? null;

export function accesoDe(empleado: Empleado) {
    if (!empleado.user?.id || !empleado.puede_acceder_sistema) {
        return { texto: 'Sin acceso', punto: 'bg-slate-400', clase: 'text-slate-500 dark:text-slate-400' };
    }
    if (empleado.user.activo === false) {
        return { texto: 'Bloqueado', punto: 'bg-red-500', clase: 'text-red-700 dark:text-red-300' };
    }
    return { texto: 'Con acceso', punto: 'bg-emerald-500', clase: 'text-emerald-700 dark:text-emerald-300' };
}
