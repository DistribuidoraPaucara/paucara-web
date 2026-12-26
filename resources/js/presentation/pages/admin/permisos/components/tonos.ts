// Color según lo que permite hacer: ver, crear, modificar, quitar o administrar
const TONOS: { acciones: string[]; clase: string }[] = [
    { acciones: ['index', 'show', 'view', 'view-all', 'ver'], clase: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300' },
    {
        acciones: ['create', 'store', 'crear', 'registrar', 'aprobar'],
        clase: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
    },
    { acciones: ['edit', 'update', 'actualizar-estado'], clase: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300' },
    {
        acciones: ['delete', 'destroy', 'anular', 'cancelar', 'rechazar'],
        clase: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300',
    },
    { acciones: ['manage', 'gestionar', 'manage-permissions'], clase: 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300' },
];
const TONO_NEUTRO = 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

export const tonoDe = (accion: string) => TONOS.find((t) => t.acciones.includes(accion.split('.').pop() ?? ''))?.clase ?? TONO_NEUTRO;
