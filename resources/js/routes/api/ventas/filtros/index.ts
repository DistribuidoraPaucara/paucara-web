import { queryParams, type RouteQueryOptions, type RouteDefinition, type RouteFormDefinition } from './../../../../wayfinder'
/**
* @see \App\Http\Controllers\VentaController::personas
 * @see app/Http/Controllers/VentaController.php:211
 * @route '/api/ventas/filtros/personas'
 */
export const personas = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: personas.url(options),
    method: 'get',
})

personas.definition = {
    methods: ["get","head"],
    url: '/api/ventas/filtros/personas',
} satisfies RouteDefinition<["get","head"]>

/**
* @see \App\Http\Controllers\VentaController::personas
 * @see app/Http/Controllers/VentaController.php:211
 * @route '/api/ventas/filtros/personas'
 */
personas.url = (options?: RouteQueryOptions) => {
    return personas.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\VentaController::personas
 * @see app/Http/Controllers/VentaController.php:211
 * @route '/api/ventas/filtros/personas'
 */
personas.get = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: personas.url(options),
    method: 'get',
})
/**
* @see \App\Http\Controllers\VentaController::personas
 * @see app/Http/Controllers/VentaController.php:211
 * @route '/api/ventas/filtros/personas'
 */
personas.head = (options?: RouteQueryOptions): RouteDefinition<'head'> => ({
    url: personas.url(options),
    method: 'head',
})

    /**
* @see \App\Http\Controllers\VentaController::personas
 * @see app/Http/Controllers/VentaController.php:211
 * @route '/api/ventas/filtros/personas'
 */
    const personasForm = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
        action: personas.url(options),
        method: 'get',
    })

            /**
* @see \App\Http\Controllers\VentaController::personas
 * @see app/Http/Controllers/VentaController.php:211
 * @route '/api/ventas/filtros/personas'
 */
        personasForm.get = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: personas.url(options),
            method: 'get',
        })
            /**
* @see \App\Http\Controllers\VentaController::personas
 * @see app/Http/Controllers/VentaController.php:211
 * @route '/api/ventas/filtros/personas'
 */
        personasForm.head = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: personas.url({
                        [options?.mergeQuery ? 'mergeQuery' : 'query']: {
                            _method: 'HEAD',
                            ...(options?.query ?? options?.mergeQuery ?? {}),
                        }
                    }),
            method: 'get',
        })
    
    personas.form = personasForm
const filtros = {
    personas,
}

export default filtros