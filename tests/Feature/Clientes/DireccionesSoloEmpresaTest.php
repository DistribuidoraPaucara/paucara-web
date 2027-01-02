<?php

use App\Models\Cliente;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

uses(DatabaseTransactions::class);

beforeEach(function () {
    app(PermissionRegistrar::class)->forgetCachedPermissions();
    $propias = Permission::firstOrCreate(['name' => 'clientes.direcciones.propias', 'guard_name' => 'web']);
    Permission::firstOrCreate(['name' => 'clientes.manage', 'guard_name' => 'web']);
    $rol = Role::firstOrCreate(['name' => 'cliente', 'guard_name' => 'web'])->givePermissionTo($propias);

    $acceso          = ['activo' => true, 'can_access_web' => true, 'can_access_mobile' => true];
    $this->dueno     = User::factory()->create($acceso)->assignRole($rol);
    $this->empresa   = User::factory()->create($acceso)->givePermissionTo('clientes.manage');
    $this->cliente   = Cliente::factory()->create(['user_id' => $this->dueno->id]);
    $this->direccion = $this->cliente->direcciones()->create(['direccion' => 'Calle 1', 'es_principal' => false]);
    $this->url       = "/api/clientes/{$this->cliente->id}/direcciones";
});

it('el cliente no agrega ni elimina sus direcciones', function () {
    Sanctum::actingAs($this->dueno);

    $this->postJson($this->url, ['direccion' => 'Calle 2'])->assertForbidden();
    $this->deleteJson("{$this->url}/{$this->direccion->id}")->assertForbidden();

    expect($this->cliente->direcciones()->pluck('direccion')->all())->toBe(['Calle 1']);
});

it('el cliente sigue viendo, corrigiendo y eligiendo la principal', function () {
    Sanctum::actingAs($this->dueno);

    $this->getJson($this->url)->assertOk();
    $this->putJson("{$this->url}/{$this->direccion->id}", ['direccion' => 'Calle 1 B'])->assertOk();
    $this->patchJson("{$this->url}/{$this->direccion->id}/principal")->assertOk();
});

it('la empresa agrega y elimina direcciones', function () {
    Sanctum::actingAs($this->empresa);

    $this->postJson($this->url, ['direccion' => 'Calle 2'])->assertCreated();
    $this->deleteJson("{$this->url}/{$this->direccion->id}")->assertOk();
});
