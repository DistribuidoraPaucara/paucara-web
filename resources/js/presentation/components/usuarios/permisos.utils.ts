// Utilidades para mostrar permisos agrupados por módulo ("ventas.create" pertenece a "ventas")
export const normalizar = (valor: string) =>
    valor
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

export const moduloDe = (permiso: string) => permiso.split('.')[0];

/** "tipos-precio" → "Tipos precio" */
export const nombreModulo = (modulo: string) => {
    const texto = modulo.replace(/[-_]/g, ' ');
    return texto.charAt(0).toUpperCase() + texto.slice(1);
};

/** Busca por módulo, nombre o descripción. El término ya debe venir normalizado. */
export const coincidePermiso = (permiso: { name: string; description?: string | null }, termino: string) =>
    termino === '' ||
    normalizar(permiso.name).includes(termino) ||
    normalizar(nombreModulo(moduloDe(permiso.name))).includes(termino) ||
    normalizar(permiso.description ?? '').includes(termino);
