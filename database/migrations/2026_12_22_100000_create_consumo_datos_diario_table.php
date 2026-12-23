<?php

use App\Models\ModuloSidebar;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Consumo de internet de la app móvil, un registro por teléfono y día.
 * Android mide por teléfono (no por usuario): user_id es quien tenía la sesión
 * abierta en el último envío. La app reenvía los últimos días con el total
 * acumulado, así que cada envío reemplaza el valor del día, nunca lo suma.
 *
 * Incluye el permiso consumo-datos.index y su módulo en el menú lateral (Sistema).
 */
return new class extends Migration
{
    private const PERMISO = 'consumo-datos.index';

    private const ROLES = ['Super Admin', 'admin', 'Admin'];

    private const RUTA = '/consumo-datos';

    public function up(): void
    {
        Schema::create('consumo_datos_diario', function (Blueprint $table) {
            $table->id();
            $table->string('dispositivo_id', 64);
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->date('fecha');
            $table->unsignedBigInteger('movil_bytes')->default(0);
            $table->unsignedBigInteger('wifi_bytes')->default(0);
            $table->unsignedBigInteger('bajada_bytes')->default(0);
            $table->unsignedBigInteger('subida_bytes')->default(0);
            $table->boolean('movil_confiable')->default(true);
            $table->string('modelo', 120)->nullable();
            $table->string('app_version', 30)->nullable();
            $table->timestamp('reportado_at');
            $table->timestamps();

            $table->unique(['dispositivo_id', 'fecha']);
            $table->index(['fecha', 'user_id']);
        });

        $permiso = Permission::firstOrCreate(['name' => self::PERMISO, 'guard_name' => 'web']);
        Role::whereIn('name', self::ROLES)->where('guard_name', 'web')->get()
            ->each(fn (Role $rol) => $rol->givePermissionTo($permiso));
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        // Módulo propio de primer nivel (Administración está inactivo en el menú)
        ModuloSidebar::firstOrCreate(
            ['ruta' => self::RUTA, 'es_submenu' => false],
            [
                'titulo'            => 'Consumo de datos',
                'icono'             => 'Wifi',
                'descripcion'       => 'Megas que consume la app en cada teléfono',
                'orden'             => 98,
                'activo'            => true,
                'modulo_padre_id'   => null,
                'permisos'          => [self::PERMISO],
                'categoria'         => 'Sistema',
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
        Schema::dropIfExists('consumo_datos_diario');
        $this->limpiarCache();
    }

    private function limpiarCache(): void
    {
        foreach (\App\Models\User::pluck('id') as $id) {
            Cache::forget("dashboard_modulos_usuario_{$id}");
        }
    }
};
