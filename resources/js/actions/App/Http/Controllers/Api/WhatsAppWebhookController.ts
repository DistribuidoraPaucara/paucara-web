import { queryParams, type RouteQueryOptions, type RouteDefinition, type RouteFormDefinition } from './../../../../../wayfinder'
/**
* @see \App\Http\Controllers\Api\WhatsAppWebhookController::verificar
 * @see app/Http/Controllers/Api/WhatsAppWebhookController.php:32
 * @route '/api/whatsapp/webhook'
 */
export const verificar = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: verificar.url(options),
    method: 'get',
})

verificar.definition = {
    methods: ["get","head"],
    url: '/api/whatsapp/webhook',
} satisfies RouteDefinition<["get","head"]>

/**
* @see \App\Http\Controllers\Api\WhatsAppWebhookController::verificar
 * @see app/Http/Controllers/Api/WhatsAppWebhookController.php:32
 * @route '/api/whatsapp/webhook'
 */
verificar.url = (options?: RouteQueryOptions) => {
    return verificar.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\Api\WhatsAppWebhookController::verificar
 * @see app/Http/Controllers/Api/WhatsAppWebhookController.php:32
 * @route '/api/whatsapp/webhook'
 */
verificar.get = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: verificar.url(options),
    method: 'get',
})
/**
* @see \App\Http\Controllers\Api\WhatsAppWebhookController::verificar
 * @see app/Http/Controllers/Api/WhatsAppWebhookController.php:32
 * @route '/api/whatsapp/webhook'
 */
verificar.head = (options?: RouteQueryOptions): RouteDefinition<'head'> => ({
    url: verificar.url(options),
    method: 'head',
})

    /**
* @see \App\Http\Controllers\Api\WhatsAppWebhookController::verificar
 * @see app/Http/Controllers/Api/WhatsAppWebhookController.php:32
 * @route '/api/whatsapp/webhook'
 */
    const verificarForm = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
        action: verificar.url(options),
        method: 'get',
    })

            /**
* @see \App\Http\Controllers\Api\WhatsAppWebhookController::verificar
 * @see app/Http/Controllers/Api/WhatsAppWebhookController.php:32
 * @route '/api/whatsapp/webhook'
 */
        verificarForm.get = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: verificar.url(options),
            method: 'get',
        })
            /**
* @see \App\Http\Controllers\Api\WhatsAppWebhookController::verificar
 * @see app/Http/Controllers/Api/WhatsAppWebhookController.php:32
 * @route '/api/whatsapp/webhook'
 */
        verificarForm.head = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: verificar.url({
                        [options?.mergeQuery ? 'mergeQuery' : 'query']: {
                            _method: 'HEAD',
                            ...(options?.query ?? options?.mergeQuery ?? {}),
                        }
                    }),
            method: 'get',
        })
    
    verificar.form = verificarForm
/**
* @see \App\Http\Controllers\Api\WhatsAppWebhookController::recibir
 * @see app/Http/Controllers/Api/WhatsAppWebhookController.php:46
 * @route '/api/whatsapp/webhook'
 */
export const recibir = (options?: RouteQueryOptions): RouteDefinition<'post'> => ({
    url: recibir.url(options),
    method: 'post',
})

recibir.definition = {
    methods: ["post"],
    url: '/api/whatsapp/webhook',
} satisfies RouteDefinition<["post"]>

/**
* @see \App\Http\Controllers\Api\WhatsAppWebhookController::recibir
 * @see app/Http/Controllers/Api/WhatsAppWebhookController.php:46
 * @route '/api/whatsapp/webhook'
 */
recibir.url = (options?: RouteQueryOptions) => {
    return recibir.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\Api\WhatsAppWebhookController::recibir
 * @see app/Http/Controllers/Api/WhatsAppWebhookController.php:46
 * @route '/api/whatsapp/webhook'
 */
recibir.post = (options?: RouteQueryOptions): RouteDefinition<'post'> => ({
    url: recibir.url(options),
    method: 'post',
})

    /**
* @see \App\Http\Controllers\Api\WhatsAppWebhookController::recibir
 * @see app/Http/Controllers/Api/WhatsAppWebhookController.php:46
 * @route '/api/whatsapp/webhook'
 */
    const recibirForm = (options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
        action: recibir.url(options),
        method: 'post',
    })

            /**
* @see \App\Http\Controllers\Api\WhatsAppWebhookController::recibir
 * @see app/Http/Controllers/Api/WhatsAppWebhookController.php:46
 * @route '/api/whatsapp/webhook'
 */
        recibirForm.post = (options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
            action: recibir.url(options),
            method: 'post',
        })
    
    recibir.form = recibirForm
const WhatsAppWebhookController = { verificar, recibir }

export default WhatsAppWebhookController