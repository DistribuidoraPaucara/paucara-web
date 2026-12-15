<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * El cajero registra ingresos y egresos desde su caja (botones "Ingreso" / "Egreso" en Cajas).
 * Las rutas de crear exigen además el permiso de ver el módulo (*.index).
 */
return new class extends Migration
{
    private const PERMISOS = ['ingresos.index', 'ingresos.create', 'egresos.index', 'egresos.create'];

    public function up(): void
    {
        $rol = Role::where('name', 'cajero')->where('guard_name', 'web')->first();
        if (! $rol) {
            return;
        }
        $rol->givePermissionTo(self::PERMISOS);
        $this->limpiarCache($rol);
    }

    public function down(): void
    {
        $rol = Role::where('name', 'cajero')->where('guard_name', 'web')->first();
        if (! $rol) {
            return;
        }
        foreach (self::PERMISOS as $p) {
            $rol->revokePermissionTo($p);
        }
        $this->limpiarCache($rol);
    }

    private function limpiarCache(Role $rol): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        foreach ($rol->users()->pluck('id') as $id) {
            Cache::forget("dashboard_modulos_usuario_{$id}");
        }
    }
};
