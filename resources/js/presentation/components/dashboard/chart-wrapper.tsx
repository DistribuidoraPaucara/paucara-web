import { Line, Doughnut, Bar } from 'react-chartjs-2';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    Title,
    Tooltip,
    Legend,
    ArcElement,
    ChartData,
} from 'chart.js';
import { type ReactNode } from 'react';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    Title,
    Tooltip,
    Legend,
    ArcElement
);

interface ChartWrapperProps {
    title: string;
    type: 'line' | 'doughnut' | 'bar';
    data: ChartData<'line'> | ChartData<'bar'> | ChartData<'doughnut'>;
    className?: string;
    loading?: boolean;
    height?: number;
    /** Oculta la leyenda nativa (útil cuando se muestra una tabla en el footer). */
    hideLegend?: boolean;
    /** Contenido debajo del gráfico (p. ej. tabla de detalle). */
    footer?: ReactNode;
    /** Color de la línea superior de la tarjeta */
    acento?: keyof typeof ACENTO;
}

const ACENTO = {
    blue: 'border-t-2 border-t-blue-500 dark:border-t-blue-500',
    sky: 'border-t-2 border-t-sky-500 dark:border-t-sky-500',
    indigo: 'border-t-2 border-t-indigo-500 dark:border-t-indigo-500',
} as const;

const CONTENEDOR =
    'rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900';

export function ChartWrapper({
    title,
    type,
    data,
    className = '',
    loading = false,
    height = 300,
    hideLegend = false,
    footer,
    acento,
}: ChartWrapperProps) {
    const borde = acento ? ACENTO[acento] : '';
    const defaultOptions = {
        responsive: true,
        maintainAspectRatio: false,
        cutout: type === 'doughnut' ? '72%' : undefined,
        plugins: {
            legend: {
                display: !hideLegend,
                position: 'bottom' as const,
                labels: {
                    color: 'rgb(100 116 139)',
                    font: {
                        size: 11,
                    },
                    usePointStyle: true,
                    pointStyle: 'circle',
                    boxWidth: 6,
                    boxHeight: 6,
                },
            },
            tooltip: {
                backgroundColor: 'rgba(15, 23, 42, 0.92)',
                titleColor: 'white',
                bodyColor: 'white',
                borderColor: 'rgba(255, 255, 255, 0.08)',
                borderWidth: 1,
                padding: 8,
                titleFont: { size: 11 },
                bodyFont: { size: 11 },
            },
        },
        scales: type !== 'doughnut' ? {
            x: {
                grid: {
                    color: 'rgba(148, 163, 184, 0.12)',
                },
                ticks: {
                    color: 'rgb(100 116 139)',
                    font: { size: 10 },
                },
            },
            y: {
                grid: {
                    color: 'rgba(148, 163, 184, 0.12)',
                },
                ticks: {
                    color: 'rgb(100 116 139)',
                    font: { size: 10 },
                },
            },
        } : undefined,
    };

    const renderChart = () => {
        switch (type) {
            case 'line':
                return <Line data={data as ChartData<'line'>} options={defaultOptions} />;
            case 'bar':
                return <Bar data={data as ChartData<'bar'>} options={defaultOptions} />;
            case 'doughnut':
                return <Doughnut data={data as ChartData<'doughnut'>} options={defaultOptions} />;
            default:
                return null;
        }
    };

    if (loading) {
        return (
            <div className={`${CONTENEDOR} ${borde} ${className}`}>
                <h3 className="mb-3 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {title}
                </h3>
                <div className="animate-pulse">
                    <div className="flex items-center justify-center rounded-md bg-slate-100 dark:bg-slate-800" style={{ height: `${height}px` }}>
                        <span className="text-xs text-slate-500 dark:text-slate-400">Cargando gráfico...</span>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={`${CONTENEDOR} ${borde} ${className}`}>
            <h3 className="mb-3 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {title}
            </h3>
            <div style={{ height: `${height}px` }}>
                {renderChart()}
            </div>
            {footer && <div className="mt-3 border-t border-slate-100 pt-2 dark:border-slate-800">{footer}</div>}
        </div>
    );
}
