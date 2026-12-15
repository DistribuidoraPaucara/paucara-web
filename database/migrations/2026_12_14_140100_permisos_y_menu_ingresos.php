<?php

use App\Models\ModuloSidebar;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Permisos del módulo Ingresos (ingresos.index / ingresos.create) para los roles administradores
 * y su entrada en el menú lateral (Finanzas), junto a Egresos.
 */
return new class extends Migration
{
    private const PERMISOS = ['ingresos.index', 'ingresos.create'];

    private const ROLES = ['Super Admin', 'admin', 'Admin'];

    public function up(): void
    {
        $roles = Role::whereIn('name', self::ROLES)->where('guard_name', 'web')->get();
        foreach (self::PERMISOS as $nombre) {
            $permiso = Permission::firstOrCreate(['name' => $nombre, 'guard_name' => 'web']);
            $roles->each(fn (Role $rol) => $rol->givePermissionTo($permiso));
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $padre = ModuloSidebar::firstOrCreate(
            ['ruta' => '/ingresos', 'es_submenu' => false],
            [
                'titulo'            => 'Ingresos',
                'icono'             => 'TrendingUp',
                'descripcion'       => 'Registro de ingresos manuales de caja',
                'orden'             => 11,
                'activo'            => true,
                'modulo_padre_id'   => null,
                'permisos'          => ['ingresos.index'],
                'categoria'         => 'Finanzas',
                'visible_dashboard' => true,
            ]
        );

        $submenus = [
            ['titulo' => 'Ingresos', 'ruta' => '/ingresos', 'icono' => 'List', 'orden' => 1, 'permisos' => ['ingresos.index']],
            ['titulo' => 'Nuevo Ingreso', 'ruta' => '/ingresos/create', 'icono' => 'Plus', 'orden' => 2, 'permisos' => ['ingresos.create']],
        ];
        foreach ($submenus as $sub) {
            ModuloSidebar::firstOrCreate(
                ['ruta' => $sub['ruta'], 'es_submenu' => true, 'modulo_padre_id' => $padre->id],
                $sub + ['activo' => true, 'categoria' => 'Finanzas', 'visible_dashboard' => false]
            );
        }

        $this->limpiarCache();
    }

    public function down(): void
    {
        $padre = ModuloSidebar::where('ruta', '/ingresos')->where('es_submenu', false)->first();
        if ($padre) {
            ModuloSidebar::where('modulo_padre_id', $padre->id)->delete();
            $padre->delete();
        }
        Permission::whereIn('name', self::PERMISOS)->where('guard_name', 'web')->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->limpiarCache();
    }

    private function limpiarCache(): void
    {
        foreach (\App\Models\User::pluck('id') as $id) {
            Cache::forget("dashboard_modulos_usuario_{$id}");
        }
    }
};
