<?php

namespace App\Support\Impresion;

use Barryvdh\DomPDF\PDF;
use Illuminate\Http\Response;

/**
 * Ticket de 80 mm como página HTML, para imprimirlo desde el navegador (iframe oculto + print()).
 *
 * Un PDF en un iframe oculto no se imprime bien en Chrome; el HTML sí, y con Chrome abierto con
 * --kiosk-printing va directo a la impresora predeterminada del equipo, sin diálogo.
 * Es el mismo HTML que dompdf recibió de la plantilla (sin renderizar el PDF).
 *
 * Frontend: resources/js/presentation/components/impresion/imprimirTicket.ts (exige la meta "ticket-impresion").
 */
class TicketHtml
{
    public static function responder(PDF $pdf, string $tipo = 'documento'): Response
    {
        $html = $pdf->getDomPDF()->getDom()->saveHTML();

        // Ancho fluido: el ticket ocupa el 100% de la hoja que da el driver (un ancho fijo en mm puede cortar
        // el lado derecho). Margen extra a la derecha por el área no imprimible.
        // Texto en negro puro: la térmica convierte los grises en puntos casi ilegibles.
        // La meta marca la página como ticket: el navegador solo imprime si la encuentra (no una página de error).
        $estilo = '<meta name="ticket-impresion" content="' . e($tipo) . '">'
            . '<style>'
            . '@page{margin:0}'
            . 'html,body,.ticket{width:auto !important;max-width:none !important;min-width:0 !important;margin:0 !important}'
            . 'body{padding:0 4mm 0 1mm !important}'
            . '*{color:#000 !important}'
            . 'img{max-width:100% !important;height:auto}'
            . '</style>';

        $html = stripos($html, '</head>') !== false
            ? str_ireplace('</head>', $estilo . '</head>', $html)
            : $estilo . $html;

        return response($html, 200)
            ->header('Content-Type', 'text/html; charset=UTF-8')
            ->header('Cache-Control', 'no-store');
    }
}
