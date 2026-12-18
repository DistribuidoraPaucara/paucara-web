<?php

use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Editar un cliente depende del permiso y no del rol: con 'clientes.edit' se
 * edita cualquiera, aunque sea de otro preventista. A los demás roles se les
 * asigna desde la pantalla de roles.
 */
return new class extends Migration
{
    private const ROLES = ['preventista', 'Preventista'];

    public function up(): void
    {
        $permiso = Permission::firstOrCreate(['name' => 'clientes.edit', 'guard_name' => 'web']);
        Role::whereIn('name', self::ROLES)->where('guard_name', 'web')->get()
            ->each(fn (Role $rol) => $rol->givePermissionTo($permiso));
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        // El permiso ya existía y algunos roles ya lo tenían: no se quita
    }
};
