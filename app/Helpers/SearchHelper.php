<?php

namespace App\Helpers;

/**
 * Helper para búsquedas genéricas
 *
 * Propósito: Eliminar duplicación de whereRaw('LOWER(...) like ?') en controladores
 * Ocurrencias originales: 23 veces en 15+ controladores
 *
 * Uso:
 * User::query()
 *     ->when($q, fn($query) => SearchHelper::byFields($query, $q, ['nombre', 'email']))
 *     ->paginate()
 */
class SearchHelper
{
    /** Letras con acento y su equivalente sin acento, en el mismo orden */
    private const CON_ACENTO = 'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ';
    private const SIN_ACENTO = 'aaaaaeeeeiiiiooooouuuuncAAAAAEEEEIIIIOOOOOUUUUNC';

    /**
     * Condición SQL "el campo contiene ?" sin distinguir mayúsculas ni acentos (PostgreSQL).
     * El parámetro es el término entre comodines: "%{$termino}%".
     *
     * $field se inserta tal cual en el SQL: nunca debe venir del usuario.
     */
    public static function contiene(string $field): string
    {
        $con = self::CON_ACENTO;
        $sin = self::SIN_ACENTO;

        return "translate({$field}, '{$con}', '{$sin}') ilike translate(?, '{$con}', '{$sin}')";
    }

    /**
     * Búsqueda en un solo campo, sin distinguir mayúsculas ni acentos
     *
     * Ejemplo: SearchHelper::byField($query, 'test', 'nombre')
     *
     * @param \Illuminate\Database\Eloquent\Builder $query
     * @param string $searchTerm Término a buscar
     * @param string $field Campo a buscar
     * @return \Illuminate\Database\Eloquent\Builder
     */
    public static function byField($query, string $searchTerm, string $field)
    {
        return $query->whereRaw(self::contiene($field), ["%{$searchTerm}%"]);
    }

    /**
     * Búsqueda en campo 'nombre' (shortcut común)
     *
     * Ejemplo: SearchHelper::byName($query, 'test')
     *
     * @param \Illuminate\Database\Eloquent\Builder $query
     * @param string $searchTerm
     * @return \Illuminate\Database\Eloquent\Builder
     */
    public static function byName($query, string $searchTerm)
    {
        return self::byField($query, $searchTerm, 'nombre');
    }

    /**
     * Búsqueda en múltiples campos (OR logic), sin distinguir mayúsculas ni acentos
     *
     * Ejemplo:
     * SearchHelper::byFields($query, 'test', ['nombre', 'codigo', 'descripcion'])
     *
     * @param \Illuminate\Database\Eloquent\Builder $query
     * @param string $searchTerm Término a buscar
     * @param array $fields Array de campos donde buscar
     * @return \Illuminate\Database\Eloquent\Builder
     */
    public static function byFields($query, string $searchTerm, array $fields = ['nombre'])
    {
        return $query->where(function ($q) use ($searchTerm, $fields) {
            foreach ($fields as $field) {
                $q->orWhereRaw(self::contiene($field), ["%{$searchTerm}%"]);
            }
        });
    }

    /**
     * Búsqueda en nombre Y código (caso común en catálogos)
     *
     * Ejemplo: SearchHelper::byNameOrCode($query, 'test')
     *
     * @param \Illuminate\Database\Eloquent\Builder $query
     * @param string $searchTerm
     * @return \Illuminate\Database\Eloquent\Builder
     */
    public static function byNameOrCode($query, string $searchTerm)
    {
        return self::byFields($query, $searchTerm, ['nombre', 'codigo']);
    }
}
