<?php

namespace App\Services;

use App\Models\PermissionAudit;
use App\Models\User;
use Illuminate\Http\Request;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

/**
 * ✅ Servicio de Auditoría
 * Registra todos los cambios en permisos de usuarios y roles
 */
class AuditService
{
    /**
     * Roles y permisos directos que tiene el usuario ahora mismo en la base de datos.
     * Se toma antes de un cambio para pasarla luego a registrarAccesosUsuario().
     */
    public static function accesosDe(User $user): array
    {
        return [
            'roles' => $user->roles()->pluck('name')->sort()->values()->all(),
            'permisos' => $user->permissions()->pluck('id')->sort()->values()->all(),
        ];
    }

    /**
     * Registrar lo que cambió en los roles y permisos directos de un usuario.
     * Una edición que no cambia nada no deja registro.
     *
     * @param array $antes Resultado de accesosDe() previo al cambio
     * @param string $accion 'crear', 'editar' o 'eliminar'
     */
    public static function registrarAccesosUsuario(User $user, array $antes, string $accion = 'editar'): void
    {
        $sinAccesos = ['roles' => [], 'permisos' => []];
        $despues = $accion === 'eliminar' ? $sinAccesos : self::accesosDe($user);

        if ($accion === 'editar' && $antes === $despues) {
            return;
        }

        PermissionAudit::create([
            'admin_id' => auth()->id(),
            'admin_name' => auth()->user()?->name,
            'target_type' => 'usuario',
            'target_id' => $user->id,
            'target_name' => $user->name,
            'action' => $accion,
            'permisos_anteriores' => $antes['permisos'],
            'permisos_nuevos' => $despues['permisos'],
            'roles_anteriores' => $antes['roles'],
            'roles_nuevos' => $despues['roles'],
            'descripcion' => match ($accion) {
                'crear' => 'Usuario creado',
                'eliminar' => 'Usuario eliminado',
                default => self::generarDescripcion('usuario', $antes['permisos'], $despues['permisos']),
            },
            'ip_address' => request()?->ip(),
            'user_agent' => request()?->userAgent(),
        ]);
    }

    /**
     * Registrar cambio de permisos de rol
     *
     * @param string $accion 'crear', 'editar' o 'eliminar'
     * @param string|null $nota Detalle que no se ve en los permisos, como un cambio de nombre
     */
    public static function registrarCambioRol(
        Role $role,
        array $permisosAnteriores,
        array $permisosNuevos,
        ?Request $request = null,
        string $accion = 'editar',
        ?string $nota = null
    ): void {
        PermissionAudit::create([
            'admin_id' => auth()->id(),
            'admin_name' => auth()->user()?->name,
            'target_type' => 'rol',
            'target_id' => $role->id,
            'target_name' => $role->name,
            'action' => $accion,
            'permisos_anteriores' => $permisosAnteriores,
            'permisos_nuevos' => $permisosNuevos,
            'descripcion' => $nota ?? self::generarDescripcion('rol', $permisosAnteriores, $permisosNuevos),
            'ip_address' => $request?->ip() ?? request()?->ip(),
            'user_agent' => $request?->userAgent() ?? request()?->userAgent(),
        ]);
    }

    /**
     * Registrar cambio en lote (bulk edit)
     */
    public static function registrarCambioBulk(
        string $tipo,
        array $ids,
        array $permisosAnteriores,
        array $permisosNuevos,
        ?Request $request = null
    ): void {
        foreach ($ids as $id) {
            if ($tipo === 'usuario') {
                $user = User::find($id);
                if ($user) {
                    PermissionAudit::create([
                        'admin_id' => auth()->id(),
                        'admin_name' => auth()->user()?->name,
                        'target_type' => 'usuario',
                        'target_id' => $user->id,
                        'target_name' => $user->name,
                        'action' => 'editar',
                        'permisos_anteriores' => $permisosAnteriores,
                        'permisos_nuevos' => $permisosNuevos,
                        'descripcion' => "Cambio en lote (bulk edit) a {$user->name}",
                        'ip_address' => $request?->ip() ?? request()?->ip(),
                        'user_agent' => $request?->userAgent() ?? request()?->userAgent(),
                    ]);
                }
            } elseif ($tipo === 'rol') {
                $role = Role::find($id);
                if ($role) {
                    PermissionAudit::create([
                        'admin_id' => auth()->id(),
                        'admin_name' => auth()->user()?->name,
                        'target_type' => 'rol',
                        'target_id' => $role->id,
                        'target_name' => $role->name,
                        'action' => 'editar',
                        'permisos_anteriores' => $permisosAnteriores,
                        'permisos_nuevos' => $permisosNuevos,
                        'descripcion' => "Cambio en lote (bulk edit) a {$role->name}",
                        'ip_address' => $request?->ip() ?? request()?->ip(),
                        'user_agent' => $request?->userAgent() ?? request()?->userAgent(),
                    ]);
                }
            }
        }
    }

    /**
     * Historial de un tipo ('usuario' o 'rol') listo para la pantalla, con los nombres de los permisos
     */
    public static function historialParaPantalla(string $tipo, ?int $id = null)
    {
        $cambios = PermissionAudit::with('admin:id,name')
            ->where('target_type', $tipo)
            ->when($id, fn($q) => $q->where('target_id', $id))
            ->latest('id')
            ->paginate(20);

        // Se guardan ids: los nombres se buscan una sola vez para toda la página
        $ids = $cambios->getCollection()->flatMap(fn($c) => [...($c->permisos_anteriores ?? []), ...($c->permisos_nuevos ?? [])])->unique();
        $nombres = Permission::whereIn('id', $ids)->pluck('name', 'id');
        $listar = fn($lista) => $lista->map(fn($id) => $nombres[$id] ?? "eliminado #{$id}")->sort()->values();

        return $cambios->through(function ($c) use ($listar) {
            $antes = collect($c->permisos_anteriores);
            $despues = collect($c->permisos_nuevos);
            $rolesAntes = collect($c->roles_anteriores);
            $rolesDespues = collect($c->roles_nuevos);

            return [
                'id' => $c->id,
                'nombre' => $c->target_name,
                'accion' => $c->action,
                'nota' => $c->descripcion,
                'autor' => $c->admin?->name ?? $c->admin_name,
                'fecha' => $c->created_at->toIso8601String(),
                'agregados' => $listar($despues->diff($antes)),
                'quitados' => $listar($antes->diff($despues)),
                'rolesAgregados' => $rolesDespues->diff($rolesAntes)->values(),
                'rolesQuitados' => $rolesAntes->diff($rolesDespues)->values(),
            ];
        });
    }

    /**
     * Opciones del filtro del historial: los vigentes con su nombre actual y los eliminados con el último que tuvieron
     *
     * @param \Illuminate\Support\Collection $vigentes nombres por id
     */
    public static function opcionesHistorial(string $tipo, $vigentes)
    {
        $eliminados = PermissionAudit::where('target_type', $tipo)
            ->where('action', 'eliminar')
            ->orderBy('id')
            ->pluck('target_name', 'target_id')
            ->diffKeys($vigentes)
            ->map(fn($nombre) => "{$nombre} (eliminado)");

        return $vigentes->union($eliminados)->map(fn($nombre, $id) => ['id' => $id, 'name' => $nombre])->values();
    }

    /**
     * Obtener historial de auditoría pagginado
     */
    public static function obtenerHistorial(
        int $perPage = 50,
        ?string $targetType = null,
        ?int $targetId = null,
        ?string $action = null
    ) {
        $query = PermissionAudit::with('admin')
            ->latest('created_at');

        if ($targetType) {
            $query->where('target_type', $targetType);
        }

        if ($targetId) {
            $query->where('target_id', $targetId);
        }

        if ($action) {
            $query->where('action', $action);
        }

        return $query->paginate($perPage);
    }

    /**
     * Obtener historial para un usuario específico
     */
    public static function obtenerHistorialUsuario(User $user, int $perPage = 50)
    {
        return self::obtenerHistorial($perPage, 'usuario', $user->id);
    }

    /**
     * Obtener historial para un rol específico
     */
    public static function obtenerHistorialRol(Role $role, int $perPage = 50)
    {
        return self::obtenerHistorial($perPage, 'rol', $role->id);
    }

    /**
     * Obtener estadísticas de auditoría
     */
    public static function obtenerEstadisticas()
    {
        return [
            'total_cambios' => PermissionAudit::count(),
            'cambios_usuarios' => PermissionAudit::where('target_type', 'usuario')->count(),
            'cambios_roles' => PermissionAudit::where('target_type', 'rol')->count(),
            'cambios_hoy' => PermissionAudit::whereDate('created_at', today())->count(),
            'cambios_esta_semana' => PermissionAudit::where('created_at', '>=', now()->subDays(7))->count(),
            'cambios_este_mes' => PermissionAudit::where('created_at', '>=', now()->subDays(30))->count(),
            'admin_mas_activo' => PermissionAudit::selectRaw('admin_id, count(*) as cambios')
                ->groupBy('admin_id')
                ->with('admin')
                ->latest('cambios')
                ->first(),
        ];
    }

    /**
     * Generar descripción del cambio
     */
    private static function generarDescripcion(
        string $tipo,
        array $permisosAnteriores,
        array $permisosNuevos
    ): string {
        $anteriores = collect($permisosAnteriores);
        $nuevos = collect($permisosNuevos);

        $agregados = $nuevos->diff($anteriores);
        $eliminados = $anteriores->diff($nuevos);

        $descripcion = [];

        if ($agregados->count() > 0) {
            $descripcion[] = "Agregados: {$agregados->count()} permisos";
        }

        if ($eliminados->count() > 0) {
            $descripcion[] = "Eliminados: {$eliminados->count()} permisos";
        }

        return implode('; ', $descripcion) ?: 'Sin cambios registrados';
    }
}
