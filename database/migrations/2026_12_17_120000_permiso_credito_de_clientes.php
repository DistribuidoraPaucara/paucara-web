<?php

use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Habilitar el crédito de un cliente y cambiar su límite va aparte de editarlo.
 * Empiezan con el permiso los roles que ya gestionan a todos los clientes; a los
 * demás se les asigna desde la pantalla de roles.
 */
return new class extends Migration
{
    public function up(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $permiso = Permission::firstOrCreate(['name' => 'clientes.credito', 'guard_name' => 'web']);
        Role::where('guard_name', 'web')
            ->whereHas('permissions', fn ($q) => $q->where('name', 'clientes.gestionar-todos'))
            ->get()
            ->each(fn (Role $rol) => $rol->givePermissionTo($permiso));
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        Permission::where('name', 'clientes.credito')->where('guard_name', 'web')->first()?->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
