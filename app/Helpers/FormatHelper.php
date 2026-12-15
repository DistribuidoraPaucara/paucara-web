<?php

namespace App\Helpers;

use Carbon\Carbon;
use NumberFormatter;

/**
 * Helper para formateo centralizado de datos
 *
 * Propósito: Estandarizar formateo de fechas, números y moneda
 * Elimina duplicación de lógica de formato en servicios y vistas
 */
class FormatHelper
{
    /**
     * Formatear fecha al formato argentino (DD/MM/YYYY)
     *
     * @param Carbon|string|null $date
     * @return string Fecha formateada o string vacío
     *
     * Ejemplo:
     * FormatHelper::date(Carbon::now())  // "10/12/2025"
     */
    public static function date($date = null): string
    {
        if (!$date) {
            return '';
        }

        $carbon = $date instanceof Carbon ? $date : Carbon::parse($date);
        return $carbon->format('d/m/Y');
    }

    /**
     * Formatear fecha y hora (DD/MM/YYYY HH:MM)
     *
     * @param Carbon|string|null $datetime
     * @return string Fecha y hora formateadas
     *
     * Ejemplo:
     * FormatHelper::datetime(now())  // "10/12/2025 14:30"
     */
    public static function datetime($datetime = null): string
    {
        if (!$datetime) {
            return '';
        }

        $carbon = $datetime instanceof Carbon ? $datetime : Carbon::parse($datetime);
        return $carbon->format('d/m/Y H:i');
    }

    /**
     * Formatear fecha en formato ISO (YYYY-MM-DD)
     *
     * Útil para inputs HTML type="date"
     *
     * @param Carbon|string|null $date
     * @return string
     *
     * Ejemplo:
     * FormatHelper::isoDate(now())  // "2025-12-10"
     */
    public static function isoDate($date = null): string
    {
        if (!$date) {
            return '';
        }

        $carbon = $date instanceof Carbon ? $date : Carbon::parse($date);
        return $carbon->format('Y-m-d');
    }

    /**
     * Formatear moneda a formato argentino
     *
     * @param float|int $amount Monto a formatear
     * @param string $currency Código de moneda (ARS, USD, etc)
     * @return string Moneda formateada
     *
     * Ejemplo:
     * FormatHelper::currency(1500.50)     // "$ 1.500,50"
     * FormatHelper::currency(100, 'USD')  // "US$ 100,00"
     */
    public static function currency($amount = 0, string $currency = 'ARS'): string
    {
        $formatter = new NumberFormatter('es_AR', NumberFormatter::CURRENCY);
        return $formatter->formatCurrency($amount, $currency);
    }

    /**
     * Formatear número con separadores de miles (argentino)
     *
     * @param float|int $number
     * @param int $decimals Cantidad de decimales
     * @return string
     *
     * Ejemplo:
     * FormatHelper::number(1500.5)     // "1.500,5"
     * FormatHelper::number(1500.5, 2)  // "1.500,50"
     */
    public static function number($number = 0, int $decimals = 2): string
    {
        return number_format((float) $number, $decimals, ',', '.');
    }

    /**
     * Formatear porcentaje
     *
     * @param float|int $value Valor decimal (0.85 = 85%)
     * @param int $decimals
     * @return string
     *
     * Ejemplo:
     * FormatHelper::percentage(0.85)     // "85%"
     * FormatHelper::percentage(0.8567, 2)  // "85,67%"
     */
    public static function percentage($value = 0, int $decimals = 0): string
    {
        $percent = $value * 100;
        return self::number($percent, $decimals) . '%';
    }

    /**
     * Formatear tamaño de archivo
     *
     * @param int $bytes Tamaño en bytes
     * @return string
     *
     * Ejemplo:
     * FormatHelper::fileSize(1024)        // "1 KB"
     * FormatHelper::fileSize(1048576)     // "1 MB"
     */
    public static function fileSize(int $bytes): string
    {
        $units = ['B', 'KB', 'MB', 'GB', 'TB'];
        $bytes = max($bytes, 0);
        $pow = floor(($bytes ? log($bytes) : 0) / log(1024));
        $pow = min($pow, count($units) - 1);
        $bytes /= (1 << (10 * $pow));

        return round($bytes, 2) . ' ' . $units[$pow];
    }

    /**
     * Truncar texto a X caracteres
     *
     * @param string $text
     * @param int $length
     * @param string $suffix
     * @return string
     *
     * Ejemplo:
     * FormatHelper::truncate('Descripción muy larga', 10)  // "Descripció..."
     */
    public static function truncate(string $text, int $length = 50, string $suffix = '...'): string
    {
        if (strlen($text) <= $length) {
            return $text;
        }

        return substr($text, 0, $length) . $suffix;
    }

    /**
     * Formatear slug (convertir a minúsculas y reemplazar espacios)
     *
     * @param string $text
     * @return string
     *
     * Ejemplo:
     * FormatHelper::slug('Mi Categoría')  // "mi-categoria"
     */
    public static function slug(string $text): string
    {
        return str_replace(
            ['á', 'é', 'í', 'ó', 'ú', 'ñ', ' '],
            ['a', 'e', 'i', 'o', 'u', 'n', '-'],
            strtolower($text)
        );
    }

    /**
     * Convertir número a palabras (letras)
     *
     * @param float|int $numero Número a convertir
     * @param string $moneda Nombre de la moneda (ej: "Bolivianos", "Pesos")
     * @return string Número en palabras
     *
     * Ejemplo:
     * FormatHelper::numeroALetras(150.50, 'Bolivianos')  // "Ciento cincuenta Bolivianos con 50 centavos"
     * FormatHelper::numeroALetras(100)                   // "Cien"
     * FormatHelper::numeroALetras(21)                    // "Veintiuno"
     */
    public static function numeroALetras($numero, string $moneda = ''): string
    {
        [$entero, $decimales] = self::separarCentavos($numero);
        $resultado = self::capitalizar(self::enteroALetras($entero));

        if ($moneda) {
            $resultado .= " $moneda";
        }
        if ($decimales > 0) {
            $resultado .= ' con ' . str_pad((string) $decimales, 2, '0', STR_PAD_LEFT) . ' centavos';
        }

        return $resultado;
    }

    /**
     * Monto en letras al estilo de factura/recibo boliviano.
     *
     * FormatHelper::montoEnLetras(1580)          // "Mil quinientos ochenta 00/100 Bolivianos"
     * FormatHelper::montoEnLetras(21021.5)       // "Veintiún mil veintiuno 50/100 Bolivianos"
     */
    public static function montoEnLetras($monto, string $moneda = 'Bolivianos'): string
    {
        [$entero, $decimales] = self::separarCentavos($monto);

        return self::capitalizar(self::enteroALetras($entero))
            . ' ' . str_pad((string) $decimales, 2, '0', STR_PAD_LEFT) . '/100'
            . ($moneda !== '' ? " $moneda" : '');
    }

    /** @return array{0:int,1:int} [parte entera, centavos] sin errores de coma flotante */
    private static function separarCentavos($numero): array
    {
        $centavos = (int) round(abs((float) $numero) * 100);

        return [intdiv($centavos, 100), $centavos % 100];
    }

    private static function capitalizar(string $texto): string
    {
        return mb_strtoupper(mb_substr($texto, 0, 1)) . mb_substr($texto, 1);
    }

    /** Entero completo en letras (minúsculas). */
    private static function enteroALetras(int $n): string
    {
        if ($n === 0) {
            return 'cero';
        }

        $millones = intdiv($n, 1000000);
        $resto    = $n % 1000000;
        $partes   = [];

        if ($millones > 0) {
            $partes[] = $millones === 1 ? 'un millón' : self::milesALetras($millones, true) . ' millones';
        }
        if ($resto > 0) {
            $partes[] = self::milesALetras($resto, false);
        }

        return implode(' ', $partes);
    }

    /** 1..999 999. $apocope: "uno" → "un" cuando sigue un sustantivo (veintiún mil, treinta y un millones). */
    private static function milesALetras(int $n, bool $apocope): string
    {
        $miles  = intdiv($n, 1000);
        $resto  = $n % 1000;
        $partes = [];

        if ($miles > 0) {
            $partes[] = $miles === 1 ? 'mil' : self::centenasALetras($miles, true) . ' mil';
        }
        if ($resto > 0) {
            $partes[] = self::centenasALetras($resto, $apocope);
        }

        return implode(' ', $partes);
    }

    /** 1..999 */
    private static function centenasALetras(int $n, bool $apocope): string
    {
        if ($n === 100) {
            return 'cien';
        }

        $centenas = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
        $c = intdiv($n, 100);
        $r = $n % 100;

        return trim($centenas[$c] . ' ' . ($r > 0 ? self::decenasALetras($r, $apocope) : ''));
    }

    /** 1..99 */
    private static function decenasALetras(int $n, bool $apocope): string
    {
        $unidades = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
            'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve',
            'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
        $decenas = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];

        if ($n < 30) {
            if ($apocope && $n === 1) {
                return 'un';
            }
            if ($apocope && $n === 21) {
                return 'veintiún';
            }

            return $unidades[$n];
        }

        $d = intdiv($n, 10);
        $u = $n % 10;
        if ($u === 0) {
            return $decenas[$d];
        }

        return $decenas[$d] . ' y ' . ($apocope && $u === 1 ? 'un' : $unidades[$u]);
    }
}
