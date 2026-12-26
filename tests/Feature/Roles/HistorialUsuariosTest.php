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
    $activo      = ['activo' => true, 'can_access_web' => true];
    $this->admin = User::factory()->create($activo);
    foreach (['usuarios.index', 'usuarios.show', 'usuarios.create', 'usuarios.edit', 'usuarios.delete'] as $nombre) {
        $this->admin->givePermissionTo(Permission::firstOrCreate(['name' => $nombre, 'guard_name' => 'web']));
    }
    $this->permiso = Permission::create(['name' => 'prueba-historial.a', 'guard_name' => 'web']);
    $this->rolA    = Role::create(['name' => 'historial-a', 'guard_name' => 'web']);
    $this->rolB    = Role::create(['name' => 'historial-b', 'guard_name' => 'web']);
    $this->usuario = User::factory()->create($activo)->assignRole($this->rolA);
    $this->actingAs($this->admin);

    $this->datos = fn(array $cambios = []) => [
        'name'        => $this->usuario->name,
        'usernick'    => $this->usuario->usernick ?? 'usuario-historial',
        'email'       => $this->usuario->email,
        'roles'       => [$this->rolA->id],
        'permissions' => [],
        ...$cambios,
    ];
});

it('registra los roles y permisos directos que cambian', function () {
    $this->put("/usuarios/{$this->usuario->id}", ($this->datos)(['roles' => [$this->rolB->id], 'permissions' => [$this->permiso->id]]))
        ->assertRedirect('/usuarios');

    $this->get("/usuarios/historial?usuario={$this->usuario->id}")->assertOk()->assertInertia(fn(Assert $page) => $page
        ->component('usuarios/historial', false)
        ->has('cambios.data', 1)
        ->where('cambios.data.0.rolesAgregados', ['historial-b'])
        ->where('cambios.data.0.rolesQuitados', ['historial-a'])
        ->where('cambios.data.0.agregados', ['prueba-historial.a'])
        ->where('cambios.data.0.autor', $this->admin->name));
});

it('no registra nada si los accesos no cambian', function () {
    $this->put("/usuarios/{$this->usuario->id}", ($this->datos)(['name' => 'Otro nombre']))->assertRedirect('/usuarios');

    expect($this->usuario->fresh()->name)->toBe('Otro nombre')
        ->and(PermissionAudit::where('target_type', 'usuario')->count())->toBe(0);
});

it('registra los accesos al crear y eliminar un usuario', function () {
    $this->post('/usuarios', [
        'name' => 'Nuevo', 'usernick' => 'nuevo-historial', 'email' => 'nuevo-historial@example.com',
        'password' => 'clave-de-prueba', 'password_confirmation' => 'clave-de-prueba', 'roles' => [$this->rolA->id],
    ])->assertRedirect('/usuarios');
    $nuevo = User::where('usernick', 'nuevo-historial')->firstOrFail();

    $this->delete("/usuarios/{$nuevo->id}")->assertRedirect('/usuarios');

    $cambios = PermissionAudit::where('target_id', $nuevo->id)->where('target_type', 'usuario')->orderBy('id')->get();
    expect($cambios->pluck('action')->all())->toBe(['crear', 'eliminar'])
        ->and($cambios[0]->roles_nuevos)->toBe(['historial-a'])
        ->and($cambios[1]->roles_anteriores)->toBe(['historial-a']);
});

it('conserva los cambios y el nombre del autor cuando se elimina al autor', function () {
    $this->put("/usuarios/{$this->usuario->id}", ($this->datos)(['roles' => []]))->assertRedirect('/usuarios');
    $autor = $this->admin->name;

    $otro = User::factory()->create(['activo' => true, 'can_access_web' => true])->givePermissionTo('usuarios.show');
    $this->admin->delete();

    $this->actingAs($otro)->get("/usuarios/historial?usuario={$this->usuario->id}")->assertInertia(fn(Assert $page) => $page
        ->has('cambios.data', 1)
        ->where('cambios.data.0.autor', $autor));
});

it('exige permiso para ver el historial de usuarios', function () {
    $this->actingAs($this->usuario)->get('/usuarios/historial')->assertForbidden();
});
