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
 * Días en los que no se puede pedir entrega en proformas ni ventas.
 * Cada fila es un rango de fechas (feriado, inventario…) o un día fijo de la semana.
 *
 * Incluye el permiso dias-bloqueados.gestionar y su entrada en el menú (Logística).
 */
return new class extends Migration
{
    private const PERMISO = 'dias-bloqueados.gestionar';

    private const ROLES = ['Super Admin', 'admin', 'Admin'];

    private const RUTA = '/logistica/dias-bloqueados';

    public function up(): void
    {
        Schema::create('dias_bloqueados_entrega', function (Blueprint $table) {
            $table->id();
            // 0 = domingo … 6 = sábado (Carbon dayOfWeek); null si es un rango de fechas
            $table->unsignedTinyInteger('dia_semana')->nullable()->unique();
            $table->date('fecha_inicio')->nullable();
            $table->date('fecha_fin')->nullable();
            $table->string('motivo', 150)->nullable();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['fecha_inicio', 'fecha_fin']);
        });

        $permiso = Permission::firstOrCreate(['name' => self::PERMISO, 'guard_name' => 'web']);
        Role::whereIn('name', self::ROLES)->where('guard_name', 'web')->get()
            ->each(fn (Role $rol) => $rol->givePermissionTo($permiso));
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $padre = ModuloSidebar::where('ruta', '/logistica/entregas')->where('es_submenu', false)->first();
        ModuloSidebar::firstOrCreate(
            ['ruta' => self::RUTA],
            [
                'titulo'            => 'Días bloqueados',
                'icono'             => 'CalendarX',
                'descripcion'       => 'Días en los que no se puede pedir entrega',
                'orden'             => 7,
                'activo'            => true,
                'es_submenu'        => $padre !== null,
                'modulo_padre_id'   => $padre?->id,
                'permisos'          => [self::PERMISO],
                'categoria'         => 'Logística',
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
        Schema::dropIfExists('dias_bloqueados_entrega');
        $this->limpiarCache();
    }

    private function limpiarCache(): void
    {
        foreach (\App\Models\User::pluck('id') as $id) {
            Cache::forget("dashboard_modulos_usuario_{$id}");
        }
    }
};
