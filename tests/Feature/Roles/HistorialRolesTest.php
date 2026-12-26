<?php

use App\Models\PermissionAudit;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

uses(DatabaseTransactions::class);

beforeEach(function () {
    app(PermissionRegistrar::class)->forgetCachedPermissions();
    $this->admin = usuarioActivo();
    foreach (['roles.index', 'roles.show', 'roles.create', 'roles.edit', 'roles.delete'] as $nombre) {
        $this->admin->givePermissionTo(Permission::firstOrCreate(['name' => $nombre, 'guard_name' => 'web']));
    }
    $this->a = Permission::create(['name' => 'prueba-historial.a', 'guard_name' => 'web']);
    $this->b = Permission::create(['name' => 'prueba-historial.b', 'guard_name' => 'web']);
    $this->actingAs($this->admin);
});

function usuarioActivo(): User
{
    return User::factory()->create(['activo' => true, 'can_access_web' => true]);
}

function rolDePrueba(Permission $permiso): Role
{
    return Role::create(['name' => 'rol-historial', 'guard_name' => 'web'])->givePermissionTo($permiso);
}

it('registra la creación de un rol', function () {
    $this->post('/roles', ['name' => 'rol-historial', 'guard_name' => 'web', 'permissions' => [$this->a->id]])->assertRedirect('/roles');

    $cambio = PermissionAudit::latest('id')->first();
    expect($cambio->action)->toBe('crear')
        ->and($cambio->admin_id)->toBe($this->admin->id)
        ->and($cambio->permisos_nuevos)->toBe([$this->a->id]);
});

it('muestra los permisos agregados y quitados, y el cambio de nombre', function () {
    $rol = rolDePrueba($this->a);

    $this->put("/roles/{$rol->id}", ['name' => 'rol-renombrado', 'guard_name' => 'web', 'permissions' => [$this->b->id]])->assertRedirect('/roles');

    $this->get("/roles/historial?rol={$rol->id}")->assertOk()->assertInertia(fn(Assert $page) => $page
        ->component('admin/permisos/roles/historial', false)
        ->has('cambios.data', 1)
        ->where('cambios.data.0.agregados', ['prueba-historial.b'])
        ->where('cambios.data.0.quitados', ['prueba-historial.a'])
        ->where('cambios.data.0.autor', $this->admin->name)
        ->where('cambios.data.0.nota', 'Nombre cambiado de "rol-historial" a "rol-renombrado"'));
});

it('no registra nada si se guarda sin cambios', function () {
    $rol = rolDePrueba($this->a);

    $this->put("/roles/{$rol->id}", ['name' => $rol->name, 'guard_name' => 'web', 'permissions' => [$this->a->id]])
        ->assertRedirect('/roles');

    expect(PermissionAudit::where('target_id', $rol->id)->count())->toBe(0);
});

it('conserva el historial de un rol eliminado', function () {
    $rol = rolDePrueba($this->a);

    $this->delete("/roles/{$rol->id}")->assertRedirect('/roles');

    expect(Role::find($rol->id))->toBeNull();
    $this->get("/roles/historial?rol={$rol->id}")->assertInertia(fn(Assert $page) => $page
        ->where('cambios.data.0.accion', 'eliminar')
        ->where('cambios.data.0.quitados', ['prueba-historial.a'])
        ->where('opciones', fn($roles) => collect($roles)->contains('name', 'rol-historial (eliminado)')));
});

it('exige permiso para ver el historial', function () {
    $this->actingAs(usuarioActivo())->get('/roles/historial')->assertForbidden();
});
