/**
 * "Nuevo" o "Nueva" según el sustantivo: categoría, marca, unidad, localización → Nueva;
 * producto, almacén, cliente → Nuevo. Heurística simple para los nombres de los módulos.
 */
export function nuevoONueva(sustantivo: string): string {
    const s = sustantivo.trim().toLowerCase();
    const femenino = /(a|ión|dad|tud|umbre)$/.test(s) && !/(ma|día|mapa)$/.test(s);
    return `${femenino ? 'Nueva' : 'Nuevo'} ${sustantivo}`;
}
