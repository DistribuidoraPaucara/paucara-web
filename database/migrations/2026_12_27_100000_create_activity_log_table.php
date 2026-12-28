<?php

use App\Models\ModuloSidebar;
use App\Models\User;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Bitácora de acciones de los usuarios (spatie/laravel-activitylog), con el
 * permiso bitacora.index y su módulo en el menú lateral (Sistema).
 */
return new class extends Migration
{
    private const PERMISO = 'bitacora.index';

    private const RUTA = '/bitacora';

    public function up(): void
    {
        Schema::create('activity_log', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->string('log_name')->nullable();
            $table->text('description');
            $table->nullableMorphs('subject', 'subject');
            $table->string('event')->nullable();
            $table->nullableMorphs('causer', 'causer');
            $table->json('properties')->nullable();
            $table->uuid('batch_uuid')->nullable();
            $table->timestamps();

            $table->index(['log_name', 'created_at']);
            $table->index('created_at');
        });

        $permiso = Permission::firstOrCreate(['name' => self::PERMISO, 'guard_name' => 'web']);
        Role::whereIn('name', ['Super Admin', 'admin', 'Admin'])->where('guard_name', 'web')->get()
            ->each(fn (Role $rol) => $rol->givePermissionTo($permiso));
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        ModuloSidebar::firstOrCreate(
            ['ruta' => self::RUTA, 'es_submenu' => false],
            [
                'titulo' => 'Bitácora',
                'icono' => 'History',
                'descripcion' => 'Qué hizo cada usuario y cuándo',
                'orden' => 98,
                'activo' => true,
                'modulo_padre_id' => null,
                'permisos' => [self::PERMISO],
                'categoria' => 'Sistema',
                'visible_dashboard' => false,
            ]
        );
        $this->limpiarCache();
    }

    public function down(): void
    {
        ModuloSidebar::where('ruta', self::RUTA)->delete();
        Permission::where('name', self::PERMISO)->where('guard_name', 'web')->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        Schema::dropIfExists('activity_log');
        $this->limpiarCache();
    }

    private function limpiarCache(): void
    {
        foreach (User::pluck('id') as $id) {
            Cache::forget("dashboard_modulos_usuario_{$id}");
        }
    }
};
