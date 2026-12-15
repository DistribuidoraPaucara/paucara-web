<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * "Ver todos" en Ingresos y Egresos. Sin este permiso (p. ej. cajero) cada usuario
 * solo ve, imprime y anula los registros que él mismo creó.
 */
return new class extends Migration
{
    private const PERMISOS = ['egresos.view-all', 'ingresos.view-all'];

    private const ROLES = ['Super Admin', 'admin', 'Admin'];

    public function up(): void
    {
        $roles = Role::whereIn('name', self::ROLES)->where('guard_name', 'web')->get();
        foreach (self::PERMISOS as $nombre) {
            $permiso = Permission::firstOrCreate(['name' => $nombre, 'guard_name' => 'web']);
            $roles->each(fn (Role $rol) => $rol->givePermissionTo($permiso));
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        Permission::whereIn('name', self::PERMISOS)->where('guard_name', 'web')->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
