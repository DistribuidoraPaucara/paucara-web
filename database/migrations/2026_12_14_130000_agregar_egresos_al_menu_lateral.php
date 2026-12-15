<?php

use App\Models\ModuloSidebar;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;

/**
 * Agrega "Egresos" al menú lateral (categoría Finanzas), igual que ModuloSidebarSeeder.
 * El módulo existía (rutas, pantallas y permisos egresos.index / egresos.create) pero no tenía entrada en el menú.
 * Es idempotente: si ya existe una entrada principal con ruta /egresos, no crea otra.
 */
return new class extends Migration
{
    public function up(): void
    {
        $padre = ModuloSidebar::firstOrCreate(
            ['ruta' => '/egresos', 'es_submenu' => false],
            [
                'titulo'            => 'Egresos',
                'icono'             => 'TrendingDown',
                'descripcion'       => 'Gestión de egresos y gastos',
                'orden'             => 11,
                'activo'            => true,
                'modulo_padre_id'   => null,
                'permisos'          => ['egresos.index'],
                'categoria'         => 'Finanzas',
                'visible_dashboard' => true,
            ]
        );

        $submenus = [
            ['titulo' => 'Egresos', 'ruta' => '/egresos', 'icono' => 'List', 'orden' => 1, 'permisos' => ['egresos.index']],
            ['titulo' => 'Nuevo Egreso', 'ruta' => '/egresos/create', 'icono' => 'Plus', 'orden' => 2, 'permisos' => ['egresos.create']],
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
        $padre = ModuloSidebar::where('ruta', '/egresos')->where('es_submenu', false)->first();
        if ($padre) {
            ModuloSidebar::where('modulo_padre_id', $padre->id)->delete();
            $padre->delete();
        }

        $this->limpiarCache();
    }

    private function limpiarCache(): void
    {
        // Los módulos del menú/dashboard se cachean por usuario
        foreach (\App\Models\User::pluck('id') as $id) {
            Cache::forget("dashboard_modulos_usuario_{$id}");
        }
    }
};
