import { queryParams, type RouteQueryOptions, type RouteDefinition, type RouteFormDefinition, applyUrlDefaults } from './../../../../wayfinder'
/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::proximos
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:143
 * @route '/api/dias-bloqueados-entrega'
 */
export const proximos = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: proximos.url(options),
    method: 'get',
})

proximos.definition = {
    methods: ["get","head"],
    url: '/api/dias-bloqueados-entrega',
} satisfies RouteDefinition<["get","head"]>

/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::proximos
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:143
 * @route '/api/dias-bloqueados-entrega'
 */
proximos.url = (options?: RouteQueryOptions) => {
    return proximos.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::proximos
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:143
 * @route '/api/dias-bloqueados-entrega'
 */
proximos.get = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: proximos.url(options),
    method: 'get',
})
/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::proximos
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:143
 * @route '/api/dias-bloqueados-entrega'
 */
proximos.head = (options?: RouteQueryOptions): RouteDefinition<'head'> => ({
    url: proximos.url(options),
    method: 'head',
})

    /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::proximos
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:143
 * @route '/api/dias-bloqueados-entrega'
 */
    const proximosForm = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
        action: proximos.url(options),
        method: 'get',
    })

            /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::proximos
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:143
 * @route '/api/dias-bloqueados-entrega'
 */
        proximosForm.get = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: proximos.url(options),
            method: 'get',
        })
            /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::proximos
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:143
 * @route '/api/dias-bloqueados-entrega'
 */
        proximosForm.head = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: proximos.url({
                        [options?.mergeQuery ? 'mergeQuery' : 'query']: {
                            _method: 'HEAD',
                            ...(options?.query ?? options?.mergeQuery ?? {}),
                        }
                    }),
            method: 'get',
        })
    
    proximos.form = proximosForm
/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::index
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:22
 * @route '/logistica/dias-bloqueados'
 */
export const index = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: index.url(options),
    method: 'get',
})

index.definition = {
    methods: ["get","head"],
    url: '/logistica/dias-bloqueados',
} satisfies RouteDefinition<["get","head"]>

/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::index
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:22
 * @route '/logistica/dias-bloqueados'
 */
index.url = (options?: RouteQueryOptions) => {
    return index.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::index
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:22
 * @route '/logistica/dias-bloqueados'
 */
index.get = (options?: RouteQueryOptions): RouteDefinition<'get'> => ({
    url: index.url(options),
    method: 'get',
})
/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::index
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:22
 * @route '/logistica/dias-bloqueados'
 */
index.head = (options?: RouteQueryOptions): RouteDefinition<'head'> => ({
    url: index.url(options),
    method: 'head',
})

    /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::index
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:22
 * @route '/logistica/dias-bloqueados'
 */
    const indexForm = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
        action: index.url(options),
        method: 'get',
    })

            /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::index
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:22
 * @route '/logistica/dias-bloqueados'
 */
        indexForm.get = (options?: RouteQueryOptions): RouteFormDefinition<'get'> => ({
            action: index.url(options),
            method: 'get',
        })
            /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::index
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:22
 * @route '/logistica/dias-bloqueados'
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
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::store
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:56
 * @route '/logistica/dias-bloqueados'
 */
export const store = (options?: RouteQueryOptions): RouteDefinition<'post'> => ({
    url: store.url(options),
    method: 'post',
})

store.definition = {
    methods: ["post"],
    url: '/logistica/dias-bloqueados',
} satisfies RouteDefinition<["post"]>

/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::store
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:56
 * @route '/logistica/dias-bloqueados'
 */
store.url = (options?: RouteQueryOptions) => {
    return store.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::store
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:56
 * @route '/logistica/dias-bloqueados'
 */
store.post = (options?: RouteQueryOptions): RouteDefinition<'post'> => ({
    url: store.url(options),
    method: 'post',
})

    /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::store
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:56
 * @route '/logistica/dias-bloqueados'
 */
    const storeForm = (options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
        action: store.url(options),
        method: 'post',
    })

            /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::store
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:56
 * @route '/logistica/dias-bloqueados'
 */
        storeForm.post = (options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
            action: store.url(options),
            method: 'post',
        })
    
    store.form = storeForm
/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::semana
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:83
 * @route '/logistica/dias-bloqueados/semana'
 */
export const semana = (options?: RouteQueryOptions): RouteDefinition<'put'> => ({
    url: semana.url(options),
    method: 'put',
})

semana.definition = {
    methods: ["put"],
    url: '/logistica/dias-bloqueados/semana',
} satisfies RouteDefinition<["put"]>

/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::semana
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:83
 * @route '/logistica/dias-bloqueados/semana'
 */
semana.url = (options?: RouteQueryOptions) => {
    return semana.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::semana
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:83
 * @route '/logistica/dias-bloqueados/semana'
 */
semana.put = (options?: RouteQueryOptions): RouteDefinition<'put'> => ({
    url: semana.url(options),
    method: 'put',
})

    /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::semana
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:83
 * @route '/logistica/dias-bloqueados/semana'
 */
    const semanaForm = (options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
        action: semana.url({
                    [options?.mergeQuery ? 'mergeQuery' : 'query']: {
                        _method: 'PUT',
                        ...(options?.query ?? options?.mergeQuery ?? {}),
                    }
                }),
        method: 'post',
    })

            /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::semana
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:83
 * @route '/logistica/dias-bloqueados/semana'
 */
        semanaForm.put = (options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
            action: semana.url({
                        [options?.mergeQuery ? 'mergeQuery' : 'query']: {
                            _method: 'PUT',
                            ...(options?.query ?? options?.mergeQuery ?? {}),
                        }
                    }),
            method: 'post',
        })
    
    semana.form = semanaForm
/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::avisar
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:117
 * @route '/logistica/dias-bloqueados/avisar'
 */
export const avisar = (options?: RouteQueryOptions): RouteDefinition<'post'> => ({
    url: avisar.url(options),
    method: 'post',
})

avisar.definition = {
    methods: ["post"],
    url: '/logistica/dias-bloqueados/avisar',
} satisfies RouteDefinition<["post"]>

/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::avisar
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:117
 * @route '/logistica/dias-bloqueados/avisar'
 */
avisar.url = (options?: RouteQueryOptions) => {
    return avisar.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::avisar
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:117
 * @route '/logistica/dias-bloqueados/avisar'
 */
avisar.post = (options?: RouteQueryOptions): RouteDefinition<'post'> => ({
    url: avisar.url(options),
    method: 'post',
})

    /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::avisar
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:117
 * @route '/logistica/dias-bloqueados/avisar'
 */
    const avisarForm = (options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
        action: avisar.url(options),
        method: 'post',
    })

            /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::avisar
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:117
 * @route '/logistica/dias-bloqueados/avisar'
 */
        avisarForm.post = (options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
            action: avisar.url(options),
            method: 'post',
        })
    
    avisar.form = avisarForm
/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::destroy
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:109
 * @route '/logistica/dias-bloqueados/{bloqueo}'
 */
export const destroy = (args: { bloqueo: number | { id: number } } | [bloqueo: number | { id: number } ] | number | { id: number }, options?: RouteQueryOptions): RouteDefinition<'delete'> => ({
    url: destroy.url(args, options),
    method: 'delete',
})

destroy.definition = {
    methods: ["delete"],
    url: '/logistica/dias-bloqueados/{bloqueo}',
} satisfies RouteDefinition<["delete"]>

/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::destroy
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:109
 * @route '/logistica/dias-bloqueados/{bloqueo}'
 */
destroy.url = (args: { bloqueo: number | { id: number } } | [bloqueo: number | { id: number } ] | number | { id: number }, options?: RouteQueryOptions) => {
    if (typeof args === 'string' || typeof args === 'number') {
        args = { bloqueo: args }
    }

            if (typeof args === 'object' && !Array.isArray(args) && 'id' in args) {
            args = { bloqueo: args.id }
        }
    
    if (Array.isArray(args)) {
        args = {
                    bloqueo: args[0],
                }
    }

    args = applyUrlDefaults(args)

    const parsedArgs = {
                        bloqueo: typeof args.bloqueo === 'object'
                ? args.bloqueo.id
                : args.bloqueo,
                }

    return destroy.definition.url
            .replace('{bloqueo}', parsedArgs.bloqueo.toString())
            .replace(/\/+$/, '') + queryParams(options)
}

/**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::destroy
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:109
 * @route '/logistica/dias-bloqueados/{bloqueo}'
 */
destroy.delete = (args: { bloqueo: number | { id: number } } | [bloqueo: number | { id: number } ] | number | { id: number }, options?: RouteQueryOptions): RouteDefinition<'delete'> => ({
    url: destroy.url(args, options),
    method: 'delete',
})

    /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::destroy
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:109
 * @route '/logistica/dias-bloqueados/{bloqueo}'
 */
    const destroyForm = (args: { bloqueo: number | { id: number } } | [bloqueo: number | { id: number } ] | number | { id: number }, options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
        action: destroy.url(args, {
                    [options?.mergeQuery ? 'mergeQuery' : 'query']: {
                        _method: 'DELETE',
                        ...(options?.query ?? options?.mergeQuery ?? {}),
                    }
                }),
        method: 'post',
    })

            /**
* @see \App\Http\Controllers\DiaBloqueadoEntregaController::destroy
 * @see app/Http/Controllers/DiaBloqueadoEntregaController.php:109
 * @route '/logistica/dias-bloqueados/{bloqueo}'
 */
        destroyForm.delete = (args: { bloqueo: number | { id: number } } | [bloqueo: number | { id: number } ] | number | { id: number }, options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
            action: destroy.url(args, {
                        [options?.mergeQuery ? 'mergeQuery' : 'query']: {
                            _method: 'DELETE',
                            ...(options?.query ?? options?.mergeQuery ?? {}),
                        }
                    }),
            method: 'post',
        })
    
    destroy.form = destroyForm
const DiaBloqueadoEntregaController = { proximos, index, store, semana, avisar, destroy }

export default DiaBloqueadoEntregaController