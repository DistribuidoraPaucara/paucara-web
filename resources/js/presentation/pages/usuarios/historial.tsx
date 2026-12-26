import HistorialPermisos, { type HistorialProps } from '../admin/permisos/components/HistorialPermisos';

export default function UsuariosHistorialPage(props: HistorialProps) {
    return <HistorialPermisos tipo="usuario" {...props} />;
}
