import PermisoForm from './components/PermisoForm';

interface Props {
    permission: { id: number; name: string; description?: string | null; guard_name: string };
}

export default function PermisosEditPage({ permission }: Props) {
    return <PermisoForm permiso={permission} />;
}
