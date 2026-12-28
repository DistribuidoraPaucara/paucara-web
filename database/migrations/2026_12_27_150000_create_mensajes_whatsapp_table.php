<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('clientes', function (Blueprint $table) {
            $table->boolean('acepta_whatsapp')->default(false)->comment('El cliente aceptó recibir avisos por WhatsApp');
        });

        Schema::create('mensajes_whatsapp', function (Blueprint $table) {
            $table->id();
            $table->string('clave')->unique()->comment('Evita avisar dos veces lo mismo');
            $table->string('tipo', 20)->comment('en_camino | entregado');
            $table->foreignId('venta_id')->nullable()->constrained('ventas')->nullOnDelete();
            $table->foreignId('entrega_id')->nullable()->constrained('entregas')->nullOnDelete();
            $table->foreignId('cliente_id')->nullable()->constrained('clientes')->nullOnDelete();
            $table->string('telefono', 20)->nullable();
            $table->string('plantilla');
            $table->json('parametros');
            $table->string('estado', 20)->default('pendiente')->index()->comment('pendiente | enviado | entregado | leido | fallido');
            $table->string('wamid')->nullable()->index()->comment('Id del mensaje en WhatsApp');
            $table->text('error')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('mensajes_whatsapp');
        Schema::table('clientes', fn (Blueprint $table) => $table->dropColumn('acepta_whatsapp'));
    }
};
