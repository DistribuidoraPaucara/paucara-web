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

/** Lo que los clientes escriben al número de avisos, con su permiso y su módulo en el menú. */
return new class extends Migration
{
    private const PERMISO = 'whatsapp.respuestas';

    private const RUTA = '/whatsapp/respuestas';

    public function up(): void
    {
        Schema::create('respuestas_whatsapp', function (Blueprint $table) {
            $table->id();
            $table->string('wamid')->unique()->comment('Meta puede repetir un aviso');
            $table->string('remitente')->index()->comment('Id de usuario de WhatsApp, o teléfono');
            $table->string('telefono', 20)->nullable()->comment('Falta si usa nombre de usuario');
            $table->string('nombre')->nullable()->comment('Nombre de su perfil de WhatsApp');
            $table->foreignId('cliente_id')->nullable()->constrained('clientes')->nullOnDelete();
            $table->foreignId('mensaje_whatsapp_id')->nullable()->comment('Aviso al que responde')
                ->constrained('mensajes_whatsapp')->nullOnDelete();
            $table->text('texto');
            $table->timestamp('recibido_en')->index();
            $table->timestamp('atendido_en')->nullable();
            $table->foreignId('atendido_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        $permiso = Permission::firstOrCreate(['name' => self::PERMISO, 'guard_name' => 'web']);
        Role::whereIn('name', ['Super Admin', 'admin', 'Admin', 'manager', 'Manager'])->where('guard_name', 'web')->get()
            ->each(fn (Role $rol) => $rol->givePermissionTo($permiso));
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        ModuloSidebar::firstOrCreate(
            ['ruta' => self::RUTA, 'es_submenu' => false],
            [
                'titulo' => 'Respuestas WhatsApp',
                'icono' => 'MessageCircle',
                'descripcion' => 'Lo que responden los clientes a los avisos',
                'orden' => 2,
                'activo' => true,
                'modulo_padre_id' => null,
                'permisos' => [self::PERMISO],
                'categoria' => 'Comunicación',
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
        Schema::dropIfExists('respuestas_whatsapp');
        $this->limpiarCache();
    }

    private function limpiarCache(): void
    {
        foreach (User::pluck('id') as $id) {
            Cache::forget("dashboard_modulos_usuario_{$id}");
        }
    }
};
