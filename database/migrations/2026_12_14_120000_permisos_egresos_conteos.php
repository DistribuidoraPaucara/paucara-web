<?php

use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Permisos de Egresos y Conteos físicos.
 * Las rutas y controladores ya los exigían, pero no existían en la base de datos,
 * así que nadie (ni el Super Admin) podía entrar a esas pantallas.
 * Se asignan a los roles administradores; luego pueden darse a otros roles desde la gestión de roles.
 */
return new class extends Migration
{
    private const PERMISOS = [
        // Egresos (routes/web.php: grupo egresos)
        'egresos.index',             // Ver egresos (y acceso al módulo)
        'egresos.create',            // Registrar egreso

        // Conteos físicos (routes/web.php: grupo inventario/conteos-fisicos)
        'inventario.conteos.manage', // Gestionar conteos físicos de inventario

        // Rutas (envios.manage, rutas.*) NO se crean: el módulo está abandonado
        // (no existe la página Rutas/Index y RutaController usa empleados.tipo, que ya no existe).
        // Sin el permiso responde 403 en lugar de un error 500.
    ];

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
