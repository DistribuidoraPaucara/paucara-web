import { queryParams, type RouteQueryOptions, type RouteDefinition, type RouteFormDefinition } from './../../../../wayfinder'
/**
* @see \App\Http\Controllers\ProductoPromocionController::buscar
 * @see app/Http/Controllers/ProductoPromocionController.php:23
 * @route '/notificaciones/productos-promocion'
 */
export const buscar = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: buscar.url(options),
    method: 'get',
})

buscar.definition = {
    methods: ["get","head"],
    url: '/notificaciones/productos-promocion',
} satisfies RouteDefinition<["get","head"]>

/**
* @see \App\Http\Controllers\ProductoPromocionController::buscar
 * @see app/Http/Controllers/ProductoPromocionController.php:23
 * @route '/notificaciones/productos-promocion'
 */
buscar.url = (options?: RouteQueryOptions) => {
    return buscar.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\ProductoPromocionController::buscar
 * @see app/Http/Controllers/ProductoPromocionController.php:23
 * @route '/notificaciones/productos-promocion'
 */
buscar.get = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: buscar.url(options),
    method: 'get',
})
/**
* @see \App\Http\Controllers\ProductoPromocionController::buscar
 * @see app/Http/Controllers/ProductoPromocionController.php:23
 * @route '/notificaciones/productos-promocion'
 */
buscar.head = (options?: RouteQueryOptions): RouteDefinition<'head'> => ({
    url: buscar.url(options),
    method: 'head',
})

    /**
* @see \App\Http\Controllers\ProductoPromocionController::buscar
 * @see app/Http/Controllers/ProductoPromocionController.php:23
 * @route '/notificaciones/productos-promocion'
 */
    const buscarForm = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
        action: buscar.url(options),
        method: 'get',
    })

            /**
* @see \App\Http\Controllers\ProductoPromocionController::buscar
 * @see app/Http/Controllers/ProductoPromocionController.php:23
 * @route '/notificaciones/productos-promocion'
 */
        buscarForm.get = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: buscar.url(options),
            method: 'get',
        })
            /**
* @see \App\Http\Controllers\ProductoPromocionController::buscar
 * @see app/Http/Controllers/ProductoPromocionController.php:23
 * @route '/notificaciones/productos-promocion'
 */
        buscarForm.head = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: buscar.url({
                        [options?.mergeQuery ? 'mergeQuery' : 'query']: {
                            _method: 'HEAD',
                            ...(options?.query ?? options?.mergeQuery ?? {}),
                        }
                    }),
            method: 'get',
        })
    
    buscar.form = buscarForm
const ProductoPromocionController = { buscar }

export default ProductoPromocionController