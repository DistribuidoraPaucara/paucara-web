import { queryParams, type RouteQueryOptions, type RouteDefinition, type RouteFormDefinition } from './../../../../wayfinder'
/**
* @see \App\Http\Controllers\EntregaReporteController::imprimir
 * @see app/Http/Controllers/EntregaReporteController.php:64
 * @route '/logistica/reportes/chofer-entregas/imprimir'
 */
export const imprimir = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: imprimir.url(options),
    method: 'get',
})

imprimir.definition = {
    methods: ["get","head"],
    url: '/logistica/reportes/chofer-entregas/imprimir',
} satisfies RouteDefinition<["get","head"]>

/**
* @see \App\Http\Controllers\EntregaReporteController::imprimir
 * @see app/Http/Controllers/EntregaReporteController.php:64
 * @route '/logistica/reportes/chofer-entregas/imprimir'
 */
imprimir.url = (options?: RouteQueryOptions) => {
    return imprimir.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\EntregaReporteController::imprimir
 * @see app/Http/Controllers/EntregaReporteController.php:64
 * @route '/logistica/reportes/chofer-entregas/imprimir'
 */
imprimir.get = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: imprimir.url(options),
    method: 'get',
})
/**
* @see \App\Http\Controllers\EntregaReporteController::imprimir
 * @see app/Http/Controllers/EntregaReporteController.php:64
 * @route '/logistica/reportes/chofer-entregas/imprimir'
 */
imprimir.head = (options?: RouteQueryOptions): RouteDefinition<'head'> => ({
    url: imprimir.url(options),
    method: 'head',
})

    /**
* @see \App\Http\Controllers\EntregaReporteController::imprimir
 * @see app/Http/Controllers/EntregaReporteController.php:64
 * @route '/logistica/reportes/chofer-entregas/imprimir'
 */
    const imprimirForm = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
        action: imprimir.url(options),
        method: 'get',
    })

            /**
* @see \App\Http\Controllers\EntregaReporteController::imprimir
 * @see app/Http/Controllers/EntregaReporteController.php:64
 * @route '/logistica/reportes/chofer-entregas/imprimir'
 */
        imprimirForm.get = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: imprimir.url(options),
            method: 'get',
        })
            /**
* @see \App\Http\Controllers\EntregaReporteController::imprimir
 * @see app/Http/Controllers/EntregaReporteController.php:64
 * @route '/logistica/reportes/chofer-entregas/imprimir'
 */
        imprimirForm.head = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: imprimir.url({
                        [options?.mergeQuery ? 'mergeQuery' : 'query']: {
                            _method: 'HEAD',
                            ...(options?.query ?? options?.mergeQuery ?? {}),
                        }
                    }),
            method: 'get',
        })
    
    imprimir.form = imprimirForm
const choferEntregas = {
    imprimir,
}

export default choferEntregas