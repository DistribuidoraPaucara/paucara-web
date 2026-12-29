<?php

namespace App\Console\Commands;

use App\Models\Venta;
use App\Services\WhatsApp\WhatsAppService;
use Illuminate\Console\Command;

class ProbarWhatsapp extends Command
{
    protected $signature = 'whatsapp:probar {numero : Celular que recibirá la prueba}
        {tipo=en_camino : en_camino, entregado, entregado_pdf o hello_world (la plantilla de ejemplo de Meta)}
        {--venta= : Con entregado_pdf, la venta cuyo comprobante se envía}';

    protected $description = 'Envía un WhatsApp de prueba con datos de ejemplo';

    public function handle(WhatsAppService $whatsapp): int
    {
        if (! WhatsAppService::configurado()) {
            $this->error('Falta WHATSAPP_PHONE_NUMBER_ID o WHATSAPP_TOKEN en el archivo .env');

            return self::FAILURE;
        }

        $telefono = WhatsAppService::normalizarTelefono($this->argument('numero'));
        if (! $telefono) {
            $this->error('Ese número no es un celular válido');

            return self::FAILURE;
        }

        $tipo = $this->argument('tipo');
        $ejemplos = ['en_camino' => ['Rosa', '#7729'], 'entregado' => ['Rosa', '#7729', '298,00'], 'entregado_pdf' => ['Rosa', '#7729', '298,00'], 'hello_world' => []];
        if (! isset($ejemplos[$tipo])) {
            $this->error('El tipo debe ser en_camino, entregado, entregado_pdf o hello_world');

            return self::FAILURE;
        }

        $venta = $tipo === 'entregado_pdf' ? Venta::find($this->option('venta')) : null;
        if ($tipo === 'entregado_pdf' && ! $venta) {
            $this->error('Indica una venta que exista, por ejemplo: --venta=7733');

            return self::FAILURE;
        }

        try {
            $documento = null;
            if ($venta) {
                $documento = $whatsapp->subirComprobante($venta);
                $ejemplos[$tipo] = ['Rosa', "#{$venta->id}", number_format((float) $venta->total, 2, ',', '.')];
            }

            $r = $tipo === 'hello_world'
                ? $whatsapp->enviarPlantilla($telefono, 'hello_world', [], 'en_US')
                : $whatsapp->enviarPlantilla($telefono, config("services.whatsapp.plantillas.$tipo"), $ejemplos[$tipo], documento: $documento);
        } catch (\Illuminate\Http\Client\ConnectionException) {
            $r = ['wamid' => null, 'error' => 'Sin respuesta de WhatsApp'];
        } catch (\RuntimeException $e) {
            $r = ['wamid' => null, 'error' => $e->getMessage()];
        }

        if (! $r['wamid']) {
            $this->error('WhatsApp lo rechazó: '.$r['error']);

            return self::FAILURE;
        }

        $this->info("WhatsApp aceptó el mensaje para +$telefono. Revisa el teléfono.");

        return self::SUCCESS;
    }
}
