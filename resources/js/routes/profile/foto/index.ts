import { queryParams, type RouteQueryOptions, type RouteDefinition, type RouteFormDefinition } from './../../../wayfinder'
/**
* @see \App\Http\Controllers\Settings\ProfileController::quitar
 * @see app/Http/Controllers/Settings/ProfileController.php:79
 * @route '/settings/profile/foto'
 */
export const quitar = (options?: RouteQueryOptions): RouteDefinition<'delete'> => ({
    url: quitar.url(options),
    method: 'delete',
})

quitar.definition = {
    methods: ["delete"],
    url: '/settings/profile/foto',
} satisfies RouteDefinition<["delete"]>

/**
* @see \App\Http\Controllers\Settings\ProfileController::quitar
 * @see app/Http/Controllers/Settings/ProfileController.php:79
 * @route '/settings/profile/foto'
 */
quitar.url = (options?: RouteQueryOptions) => {
    return quitar.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\Settings\ProfileController::quitar
 * @see app/Http/Controllers/Settings/ProfileController.php:79
 * @route '/settings/profile/foto'
 */
quitar.delete = (options?: RouteQueryOptions): RouteDefinition<'delete'> => ({
    url: quitar.url(options),
    method: 'delete',
})

    /**
* @see \App\Http\Controllers\Settings\ProfileController::quitar
 * @see app/Http/Controllers/Settings/ProfileController.php:79
 * @route '/settings/profile/foto'
 */
    const quitarForm = (options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
        action: quitar.url({
                    [options?.mergeQuery ? 'mergeQuery' : 'query']: {
                        _method: 'DELETE',
                        ...(options?.query ?? options?.mergeQuery ?? {}),
                    }
                }),
        method: 'post',
    })

            /**
* @see \App\Http\Controllers\Settings\ProfileController::quitar
 * @see app/Http/Controllers/Settings/ProfileController.php:79
 * @route '/settings/profile/foto'
 */
        quitarForm.delete = (options?: RouteQueryOptions): RouteFormDefinition<'post'> => ({
            action: quitar.url({
                        [options?.mergeQuery ? 'mergeQuery' : 'query']: {
                            _method: 'DELETE',
                            ...(options?.query ?? options?.mergeQuery ?? {}),
                        }
                    }),
            method: 'post',
        })
    
    quitar.form = quitarForm
const foto = {
    quitar,
}

export default foto