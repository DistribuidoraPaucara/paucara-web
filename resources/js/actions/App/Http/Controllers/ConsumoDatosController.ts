import { queryParams, type RouteQueryOptions, type RouteDefinition, type RouteFormDefinition } from './../../../../wayfinder'
/**
* @see \App\Http\Controllers\ConsumoDatosController::store
 * @see app/Http/Controllers/ConsumoDatosController.php:35
 * @route '/api/consumo-datos'
 */
export const store = (options?: RouteQueryOptions): RouteDefinition<'post'> => ({
    url: store.url(options),
    method: 'post',
})

store.definition = {
    methods: ["post"],
    url: '/api/consumo-datos',
} satisfies RouteDefinition<["post"]>

/**
* @see \App\Http\Controllers\ConsumoDatosController::store
 * @see app/Http/Controllers/ConsumoDatosController.php:35
 * @route '/api/consumo-datos'
 */
store.url = (options?: RouteQueryOptions) => {
    return store.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\ConsumoDatosController::store
 * @see app/Http/Controllers/ConsumoDatosController.php:35
 * @route '/api/consumo-datos'
 */
store.post = (options?: RouteQueryOptions): RouteDefinition<'post'> => ({
    url: store.url(options),
    method: 'post',
})

    /**
* @see \App\Http\Controllers\ConsumoDatosController::store
 * @see app/Http/Controllers/ConsumoDatosController.php:35
 * @route '/api/consumo-datos'
 */
    const storeForm = (options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
        action: store.url(options),
        method: 'post',
    })

            /**
* @see \App\Http\Controllers\ConsumoDatosController::store
 * @see app/Http/Controllers/ConsumoDatosController.php:35
 * @route '/api/consumo-datos'
 */
        storeForm.post = (options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
            action: store.url(options),
            method: 'post',
        })
    
    store.form = storeForm
/**
* @see \App\Http\Controllers\ConsumoDatosController::index
 * @see app/Http/Controllers/ConsumoDatosController.php:91
 * @route '/consumo-datos'
 */
export const index = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: index.url(options),
    method: 'get',
})

index.definition = {
    methods: ["get","head"],
    url: '/consumo-datos',
} satisfies RouteDefinition<["get","head"]>

/**
* @see \App\Http\Controllers\ConsumoDatosController::index
 * @see app/Http/Controllers/ConsumoDatosController.php:91
 * @route '/consumo-datos'
 */
index.url = (options?: RouteQueryOptions) => {
    return index.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\ConsumoDatosController::index
 * @see app/Http/Controllers/ConsumoDatosController.php:91
 * @route '/consumo-datos'
 */
index.get = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: index.url(options),
    method: 'get',
})
/**
* @see \App\Http\Controllers\ConsumoDatosController::index
 * @see app/Http/Controllers/ConsumoDatosController.php:91
 * @route '/consumo-datos'
 */
index.head = (options?: RouteQueryOptions): RouteDefinition<'head'> => ({
    url: index.url(options),
    method: 'head',
})

    /**
* @see \App\Http\Controllers\ConsumoDatosController::index
 * @see app/Http/Controllers/ConsumoDatosController.php:91
 * @route '/consumo-datos'
 */
    const indexForm = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
        action: index.url(options),
        method: 'get',
    })

            /**
* @see \App\Http\Controllers\ConsumoDatosController::index
 * @see app/Http/Controllers/ConsumoDatosController.php:91
 * @route '/consumo-datos'
 */
        indexForm.get = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: index.url(options),
            method: 'get',
        })
            /**
* @see \App\Http\Controllers\ConsumoDatosController::index
 * @see app/Http/Controllers/ConsumoDatosController.php:91
 * @route '/consumo-datos'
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
const ConsumoDatosController = { store, index }

export default ConsumoDatosController