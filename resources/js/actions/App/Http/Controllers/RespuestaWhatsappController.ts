import { queryParams, type RouteQueryOptions, type RouteDefinition, type RouteFormDefinition, applyUrlDefaults } from './../../../../wayfinder'
/**
* @see \App\Http\Controllers\RespuestaWhatsappController::index
 * @see app/Http/Controllers/RespuestaWhatsappController.php:14
 * @route '/whatsapp/respuestas'
 */
export const index = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: index.url(options),
    method: 'get',
})

index.definition = {
    methods: ["get","head"],
    url: '/whatsapp/respuestas',
} satisfies RouteDefinition<["get","head"]>

/**
* @see \App\Http\Controllers\RespuestaWhatsappController::index
 * @see app/Http/Controllers/RespuestaWhatsappController.php:14
 * @route '/whatsapp/respuestas'
 */
index.url = (options?: RouteQueryOptions) => {
    return index.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\RespuestaWhatsappController::index
 * @see app/Http/Controllers/RespuestaWhatsappController.php:14
 * @route '/whatsapp/respuestas'
 */
index.get = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: index.url(options),
    method: 'get',
})
/**
* @see \App\Http\Controllers\RespuestaWhatsappController::index
 * @see app/Http/Controllers/RespuestaWhatsappController.php:14
 * @route '/whatsapp/respuestas'
 */
index.head = (options?: RouteQueryOptions): RouteDefinition<'head'> => ({
    url: index.url(options),
    method: 'head',
})

    /**
* @see \App\Http\Controllers\RespuestaWhatsappController::index
 * @see app/Http/Controllers/RespuestaWhatsappController.php:14
 * @route '/whatsapp/respuestas'
 */
    const indexForm = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
        action: index.url(options),
        method: 'get',
    })

            /**
* @see \App\Http\Controllers\RespuestaWhatsappController::index
 * @see app/Http/Controllers/RespuestaWhatsappController.php:14
 * @route '/whatsapp/respuestas'
 */
        indexForm.get = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: index.url(options),
            method: 'get',
        })
            /**
* @see \App\Http\Controllers\RespuestaWhatsappController::index
 * @see app/Http/Controllers/RespuestaWhatsappController.php:14
 * @route '/whatsapp/respuestas'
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
/**
* @see \App\Http\Controllers\RespuestaWhatsappController::atender
 * @see app/Http/Controllers/RespuestaWhatsappController.php:46
 * @route '/whatsapp/respuestas/{respuesta}/atender'
 */
export const atender = (args: { respuesta: string | number | { id: string | number } } | [respuesta: string | number | { id: string | number } ] | string | number | { id: string | number }, options?: RouteQueryOptions): RouteDefinition<'post'> => ({
    url: atender.url(args, options),
    method: 'post',
})

atender.definition = {
    methods: ["post"],
    url: '/whatsapp/respuestas/{respuesta}/atender',
} satisfies RouteDefinition<["post"]>

/**
* @see \App\Http\Controllers\RespuestaWhatsappController::atender
 * @see app/Http/Controllers/RespuestaWhatsappController.php:46
 * @route '/whatsapp/respuestas/{respuesta}/atender'
 */
atender.url = (args: { respuesta: string | number | { id: string | number } } | [respuesta: string | number | { id: string | number } ] | string | number | { id: string | number }, options?: RouteQueryOptions) => {
    if (typeof args === 'string' || typeof args === 'number') {
        args = { respuesta: args }
    }

            if (typeof args === 'object' && !Array.isArray(args) && 'id' in args) {
            args = { respuesta: args.id }
        }
    
    if (Array.isArray(args)) {
        args = {
                    respuesta: args[0],
                }
    }

    args = applyUrlDefaults(args)

    const parsedArgs = {
                        respuesta: typeof args.respuesta === 'object'
                ? args.respuesta.id
                : args.respuesta,
                }

    return atender.definition.url
            .replace('{respuesta}', parsedArgs.respuesta.toString())
            .replace(/\/+$/, '') + queryParams(options)
}

/**
* @see \App\Http\Controllers\RespuestaWhatsappController::atender
 * @see app/Http/Controllers/RespuestaWhatsappController.php:46
 * @route '/whatsapp/respuestas/{respuesta}/atender'
 */
atender.post = (args: { respuesta: string | number | { id: string | number } } | [respuesta: string | number | { id: string | number } ] | string | number | { id: string | number }, options?: RouteQueryOptions): RouteDefinition<'post'> => ({
    url: atender.url(args, options),
    method: 'post',
})

    /**
* @see \App\Http\Controllers\RespuestaWhatsappController::atender
 * @see app/Http/Controllers/RespuestaWhatsappController.php:46
 * @route '/whatsapp/respuestas/{respuesta}/atender'
 */
    const atenderForm = (args: { respuesta: string | number | { id: string | number } } | [respuesta: string | number | { id: string | number } ] | string | number | { id: string | number }, options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
        action: atender.url(args, options),
        method: 'post',
    })

            /**
* @see \App\Http\Controllers\RespuestaWhatsappController::atender
 * @see app/Http/Controllers/RespuestaWhatsappController.php:46
 * @route '/whatsapp/respuestas/{respuesta}/atender'
 */
        atenderForm.post = (args: { respuesta: string | number | { id: string | number } } | [respuesta: string | number | { id: string | number } ] | string | number | { id: string | number }, options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
            action: atender.url(args, options),
            method: 'post',
        })
    
    atender.form = atenderForm
const RespuestaWhatsappController = { index, atender }

export default RespuestaWhatsappController