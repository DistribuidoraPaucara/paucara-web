<?php
// routes/roles.php

use App\Http\Controllers\RoleController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

// ⚠️ IMPORTANTE: Las rutas estáticas DEBEN ir ANTES del Route::resource()
// Nota: Este archivo se incluye dentro del middleware group de web.php, así que NO duplicamos el middleware aquí

// Rutas para vistas avanzadas de gestión de roles (Sistema C)
// TODO: Crear páginas de templates y compare
// Route::get('roles/templates', fn() => Inertia::render('admin/permisos/roles/templates'))->name('roles.templates.page');
// Route::get('roles/compare', fn() => Inertia::render('admin/permisos/roles/compare'))->name('roles.compare.page');

// Ruta adicional para crear funcionalidad (trait) para un rol existente
Route::post('roles/{role}/crear-funcionalidad', [RoleController::class, 'crearFuncionalidad'])
    ->name('roles.crear-funcionalidad')
    ->middleware('permission:roles.edit');

// Permisos agrupados por módulo con descripción (usado por AdvancedPermissionSelector)
Route::get('roles-data/permissions-grouped', [RoleController::class, 'getPermissionsGrouped'])
    ->name('roles.permissions-grouped')
    ->middleware('permission:roles.index|roles.create|roles.edit');

// Historial de cambios de permisos de los roles
Route::get('roles/historial', [RoleController::class, 'historial'])->name('roles.historial');

// Rutas de gestión de roles (esto va AL FINAL para no interferir con rutas estáticas)
Route::resource('roles', RoleController::class);

// La gestión de roles estaba en /admin/permisos/roles: los enlaces guardados siguen funcionando
Route::get('admin/permisos/roles/{resto?}', fn(?string $resto = null) => redirect('/roles' . ($resto ? "/{$resto}" : '')))
    ->where('resto', '.*');
