<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Eliminar a un usuario borraba en cascada los cambios que había hecho.
     * Ahora se conservan, con el nombre que tenía el autor. También se guardan los roles de los usuarios.
     */
    public function up(): void
    {
        Schema::table('permission_audits', function (Blueprint $table) {
            $table->dropForeign(['admin_id']);
            $table->unsignedBigInteger('admin_id')->nullable()->change();
            $table->foreign('admin_id')->references('id')->on('users')->nullOnDelete();

            $table->string('admin_name')->nullable();
            $table->json('roles_anteriores')->nullable();
            $table->json('roles_nuevos')->nullable();
        });

        DB::table('permission_audits')->update([
            'admin_name' => DB::raw('(select name from users where users.id = permission_audits.admin_id)'),
        ]);
    }

    /**
     * admin_id sigue admitiendo nulos: volver a exigirlo obligaría a borrar historial
     */
    public function down(): void
    {
        Schema::table('permission_audits', function (Blueprint $table) {
            $table->dropForeign(['admin_id']);
            $table->foreign('admin_id')->references('id')->on('users')->cascadeOnDelete();
            $table->dropColumn(['admin_name', 'roles_anteriores', 'roles_nuevos']);
        });
    }
};
