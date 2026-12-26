import HistorialPermisos, { type HistorialProps } from '../components/HistorialPermisos';

export default function RolesHistorialPage(props: HistorialProps) {
    return <HistorialPermisos tipo="rol" {...props} />;
}
