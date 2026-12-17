/**
 * Días y horarios de visita del cliente: se agregan desde los botones de día
 * y cada horario se edita en una fila compacta.
 */
import type { VentanaEntregaCliente } from '@/domain/entities/clientes';
import { DateFormatter } from '@/infrastructure/utils';
import { Plus, Trash2 } from 'lucide-react';

interface VentanasEntregaSelectorProps {
    value: VentanaEntregaCliente[];
    onChange: (ventanas: VentanaEntregaCliente[]) => void;
    disabled?: boolean;
}

// Semana de lunes a domingo (0 = domingo)
const DIAS_SEMANA = [1, 2, 3, 4, 5, 6, 0].map((dia) => {
    const nombre = DateFormatter.getDayName(dia);
    return { value: dia, label: nombre.charAt(0).toUpperCase() + nombre.slice(1) };
});

// El backend puede enviar HH:MM:SS
const horaCorta = (hora?: string) => (hora ?? '').substring(0, 5);

const unaHoraDespues = (hora: string) => {
    const [h, m] = hora.split(':');
    return Number(h) >= 23 ? '23:59' : `${String(Number(h) + 1).padStart(2, '0')}:${m}`;
};

const claseHora =
    'h-8 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm [&::-webkit-calendar-picker-indicator]:hidden tabular-nums focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50';

export default function VentanasEntregaSelector({ value = [], onChange, disabled = false }: VentanasEntregaSelectorProps) {
    // Un segundo horario del mismo día empieza donde termina el último: la base de datos no admite horarios repetidos
    const agregar = (dia: number) => {
        const ultimoFin = value
            .filter((v) => v.dia_semana === dia)
            .map((v) => horaCorta(v.hora_fin))
            .sort()
            .at(-1);
        const horario = ultimoFin ? { hora_inicio: ultimoFin, hora_fin: unaHoraDespues(ultimoFin) } : { hora_inicio: '08:00', hora_fin: '17:00' };
        onChange([...value, { dia_semana: dia, ...horario, activo: true }]);
    };

    const quitar = (index: number) => onChange(value.filter((_, i) => i !== index));

    const cambiarHora = (index: number, campo: 'hora_inicio' | 'hora_fin', hora: string) =>
        onChange(value.map((ventana, i) => (i === index ? { ...ventana, [campo]: horaCorta(hora) } : ventana)));

    const horariosDe = (dia: number) => value.map((ventana, index) => ({ ventana, index })).filter(({ ventana }) => ventana.dia_semana === dia);

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-7 gap-1" role="group" aria-label="Agregar día de visita">
                {DIAS_SEMANA.map((dia) => {
                    const elegido = value.some((v) => v.dia_semana === dia.value);
                    return (
                        <button
                            key={dia.value}
                            type="button"
                            onClick={() => agregar(dia.value)}
                            disabled={disabled || elegido}
                            aria-label={elegido ? `${dia.label}, ya agregado` : `Agregar ${dia.label}`}
                            className={`h-8 rounded-md text-xs font-medium transition-colors ${
                                elegido
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'border border-slate-200 text-slate-600 hover:border-amber-400 hover:bg-amber-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-amber-500/10'
                            }`}
                        >
                            {dia.label.substring(0, 3)}
                        </button>
                    );
                })}
            </div>

            {value.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">Sin días configurados. Toca un día para agregarlo.</p>
            ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {DIAS_SEMANA.flatMap((dia) =>
                        horariosDe(dia.value).map(({ ventana, index }, orden) => (
                            <li key={index} className="flex items-center gap-1.5 py-1.5">
                                <span className="w-18 shrink-0 text-xs font-medium text-slate-700 dark:text-slate-200">
                                    {orden === 0 && dia.label}
                                </span>
                                <input
                                    type="time"
                                    aria-label={`${dia.label}: hora de inicio`}
                                    value={horaCorta(ventana.hora_inicio)}
                                    onChange={(e) => cambiarHora(index, 'hora_inicio', e.target.value)}
                                    disabled={disabled}
                                    className={claseHora}
                                />
                                <span className="text-xs text-slate-400">a</span>
                                <input
                                    type="time"
                                    aria-label={`${dia.label}: hora de fin`}
                                    value={horaCorta(ventana.hora_fin)}
                                    onChange={(e) => cambiarHora(index, 'hora_fin', e.target.value)}
                                    disabled={disabled}
                                    className={claseHora}
                                />
                                <button
                                    type="button"
                                    onClick={() => agregar(dia.value)}
                                    disabled={disabled}
                                    title={`Otro horario el ${dia.label}`}
                                    aria-label={`Agregar otro horario el ${dia.label}`}
                                    className="rounded p-1 text-amber-600 hover:bg-amber-50 disabled:opacity-50 dark:text-amber-400 dark:hover:bg-amber-500/10"
                                >
                                    <Plus className="h-4 w-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => quitar(index)}
                                    disabled={disabled}
                                    title="Quitar horario"
                                    aria-label={`Quitar horario del ${dia.label}`}
                                    className="rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-500/10"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </button>
                            </li>
                        )),
                    )}
                </ul>
            )}
        </div>
    );
}
