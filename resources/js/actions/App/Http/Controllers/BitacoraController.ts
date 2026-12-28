import { queryParams, type RouteQueryOptions, type RouteDefinition, type RouteFormDefinition } from './../../../../wayfinder'
/**
* @see \App\Http\Controllers\BitacoraController::index
 * @see app/Http/Controllers/BitacoraController.php:16
 * @route '/bitacora'
 */
export const index = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: index.url(options),
    method: 'get',
})

index.definition = {
    methods: ["get","head"],
    url: '/bitacora',
} satisfies RouteDefinition<["get","head"]>

/**
* @see \App\Http\Controllers\BitacoraController::index
 * @see app/Http/Controllers/BitacoraController.php:16
 * @route '/bitacora'
 */
index.url = (options?: RouteQueryOptions) => {
    return index.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\BitacoraController::index
 * @see app/Http/Controllers/BitacoraController.php:16
 * @route '/bitacora'
 */
index.get = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: index.url(options),
    method: 'get',
})
/**
* @see \App\Http\Controllers\BitacoraController::index
 * @see app/Http/Controllers/BitacoraController.php:16
 * @route '/bitacora'
 */
index.head = (options?: RouteQueryOptions): RouteDefinition<'head'> => ({
    url: index.url(options),
    method: 'head',
})

    /**
* @see \App\Http\Controllers\BitacoraController::index
 * @see app/Http/Controllers/BitacoraController.php:16
 * @route '/bitacora'
 */
    const indexForm = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
        action: index.url(options),
        method: 'get',
    })

            /**
* @see \App\Http\Controllers\BitacoraController::index
 * @see app/Http/Controllers/BitacoraController.php:16
 * @route '/bitacora'
 */
        indexForm.get = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: index.url(options),
            method: 'get',
        })
            /**
* @see \App\Http\Controllers\BitacoraController::index
 * @see app/Http/Controllers/BitacoraController.php:16
 * @route '/bitacora'
 */
        indexForm.head = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: index.url({
                        [options?.mergeQuery ? 'mergeQuery' : 'query']: {
                            _method: 'HEAD',
                            ...(options?.query ?? options?.mergeQuery ?? {}),
                        }
                    }),
            method: 'get',
        })
    
    index.form = indexForm
const BitacoraController = { index }

export default BitacoraController