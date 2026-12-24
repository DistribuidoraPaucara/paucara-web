import { useEffect, useState } from 'react';

export interface DiaBloqueado {
    fecha: string;
    motivo: string | null;
}

const aIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Días en los que no se puede pedir entrega. Solo sirve para avisar en el
 * formulario: quien rechaza la fecha es el servidor.
 */
export function useDiasBloqueadosEntrega() {
    const [dias, setDias] = useState<Map<string, DiaBloqueado>>(new Map());

    useEffect(() => {
        const control = new AbortController();
        fetch('/api/dias-bloqueados-entrega', { headers: { Accept: 'application/json' }, signal: control.signal })
            .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
            .then((r: { data: DiaBloqueado[] }) => setDias(new Map(r.data.map((d) => [d.fecha, d]))))
            .catch((e) => {
                if (!control.signal.aborted) console.warn('No se pudieron cargar los días sin entrega:', e);
            });
        return () => control.abort();
    }, []);

    const bloqueo = (fecha?: string | null) => (fecha ? dias.get(fecha.slice(0, 10)) : undefined);

    /** Primer día con entregas después de la fecha dada. */
    const siguienteLibre = (fecha: string): string | null => {
        const [a, m, d] = fecha.slice(0, 10).split('-').map(Number);
        for (let i = 1; i <= dias.size + 1; i++) {
            const iso = aIso(new Date(a, m - 1, d + i));
            if (!dias.has(iso)) return iso;
        }
        return null;
    };

    return { bloqueo, siguienteLibre };
}
