import PermisoForm from './components/PermisoForm';

export default function PermisosCreatePage({ modulosSugeridos }: { modulosSugeridos: string[] }) {
    return <PermisoForm modulos={modulosSugeridos} />;
}
