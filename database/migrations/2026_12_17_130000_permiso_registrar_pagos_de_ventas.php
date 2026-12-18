<?php

use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Registrar el pago de una venta o de su cuenta por cobrar pide este permiso.
 * Empiezan con él los roles que hoy cobran; después se ajusta en la pantalla
 * de roles.
 */
return new class extends Migration
{
    public function up(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $permiso = Permission::firstOrCreate(['name' => 'ventas.pagos.registrar', 'guard_name' => 'web']);
        Role::where('guard_name', 'web')
            ->whereRaw('LOWER(name) IN (?, ?, ?, ?, ?, ?)', ['super admin', 'admin', 'manager', 'cajero', 'preventista', 'chofer'])
            ->get()
            ->each(fn (Role $rol) => $rol->givePermissionTo($permiso));
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        Permission::where('name', 'ventas.pagos.registrar')->where('guard_name', 'web')->first()?->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
