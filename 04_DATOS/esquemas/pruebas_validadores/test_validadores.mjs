#!/usr/bin/env node
/**
 * Batería de pruebas para validar.mjs
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { validar, EsquemaNoSoportado } from '../validar.mjs';

test('Tipos primitivos', () => {
    // string
    assert.equal(validar({ type: 'string' }, 'hola').length, 0);
    const errs = validar({ type: 'string' }, 123);
    assert.equal(errs.length, 1);
    assert.equal(errs[0].palabra, 'type');
    assert.equal(errs[0].ruta, '/');

    // 1.0 es entero
    assert.equal(validar({ type: 'integer' }, 1.0).length, 0);
    assert.equal(validar({ type: 'integer' }, 1).length, 0);
    assert.equal(validar({ type: 'integer' }, 1.5).length, 1);

    // true/false no son enteros ni números
    assert.equal(validar({ type: 'integer' }, true).length, 1);
    assert.equal(validar({ type: 'number' }, false).length, 1);

    // lista de tipos
    assert.equal(validar({ type: ['string', 'null'] }, null).length, 0);
    assert.equal(validar({ type: ['string', 'null'] }, 'texto').length, 0);
    assert.equal(validar({ type: ['string', 'null'] }, 42).length, 1);
});

test('Const y enum', () => {
    // 1 y 1.0 son iguales
    assert.equal(validar({ const: 1 }, 1.0).length, 0);
    assert.equal(validar({ const: 1.0 }, 1).length, 0);

    // true != 1, false != 0
    assert.equal(validar({ const: 1 }, true).length, 1);
    assert.equal(validar({ const: true }, 1).length, 1);
    assert.equal(validar({ const: 0 }, false).length, 1);
    assert.equal(validar({ const: false }, 0).length, 1);

    // enum con objetos donde el orden de claves no importa
    const schemaEnum = { enum: [{ a: 1, b: 2.0 }] };
    assert.equal(validar(schemaEnum, { b: 2, a: 1.0 }).length, 0);
    assert.equal(validar(schemaEnum, { a: 1, b: 3 }).length, 1);
});

test('Unique items', () => {
    // 1 y 1.0 son duplicados
    assert.equal(validar({ uniqueItems: true }, [1, 1.0]).length, 1);
    // true y 1 NO son duplicados
    assert.equal(validar({ uniqueItems: true }, [true, 1]).length, 0);
    // arrays sin duplicados
    assert.equal(validar({ uniqueItems: true }, ['a', 'b', 'c']).length, 0);
    // duplicados profundos
    assert.equal(validar({ uniqueItems: true }, [{ x: 1 }, { x: 1.0 }]).length, 1);
});

test('Longitud cadenas Unicode (emojis)', () => {
    const emoji = '😀'; // 1 code point
    assert.equal(validar({ minLength: 1, maxLength: 1 }, emoji).length, 0);
    assert.equal(validar({ minLength: 2 }, emoji).length, 1);
    assert.equal(validar({ maxLength: 0 }, emoji).length, 1);
});

test('Patrón regex', () => {
    const schema = { pattern: 'abc' };
    assert.equal(validar(schema, 'xyzabcdef').length, 0);
    assert.equal(validar(schema, 'xyz').length, 1);
});

test('PrefixItems e Items', () => {
    const schema = {
        prefixItems: [{ type: 'string' }, { type: 'integer' }],
        items: false,
    };
    assert.equal(validar(schema, ['a', 1]).length, 0);
    const errs = validar(schema, ['a', 1, 'extra']);
    assert.equal(errs.length, 1);
    assert.equal(errs[0].palabra, 'items');
    assert.equal(errs[0].ruta, '/2');

    const schemaNoItems = { items: false };
    assert.equal(validar(schemaNoItems, []).length, 0);
    const errsAll = validar(schemaNoItems, [1, 2]);
    assert.equal(errsAll.length, 2);
    assert.equal(errsAll[0].ruta, '/0');
    assert.equal(errsAll[1].ruta, '/1');
});

test('Propiedades y additionalProperties', () => {
    const schema = {
        type: 'object',
        properties: {
            nombre: { type: 'string' },
        },
        patternProperties: {
            '^extra_': { type: 'integer' },
        },
        additionalProperties: false,
    };
    assert.equal(validar(schema, { nombre: 'Ana', extra_1: 10 }).length, 0);

    const errs = validar(schema, { nombre: 'Ana', otro: true });
    assert.equal(errs.length, 1);
    assert.equal(errs[0].palabra, 'additionalProperties');
    assert.equal(errs[0].ruta, '/otro');

    const errsPat = validar(schema, { extra_2: 'no_es_entero' });
    assert.equal(errsPat.length, 1);
    assert.equal(errsPat[0].palabra, 'type');
    assert.equal(errsPat[0].ruta, '/extra_2');
});

test('PropertyNames', () => {
    const schema = { propertyNames: { pattern: '^[a-z]+$' } };
    assert.equal(validar(schema, { valido: 1 }).length, 0);
    const errs = validar(schema, { INVALIDO: 1 });
    assert.equal(errs.length, 1);
    assert.equal(errs[0].ruta, '/INVALIDO');

    const schemaFalse = { propertyNames: false };
    assert.equal(validar(schemaFalse, {}).length, 0);
    const errsFalse = validar(schemaFalse, { a: 1 });
    assert.equal(errsFalse.length, 1);
    assert.equal(errsFalse[0].palabra, 'propertyNames');
});

test('DependentRequired', () => {
    const schema = {
        dependentRequired: {
            tarjeta: ['cvv', 'titular'],
        },
    };
    assert.equal(validar(schema, { efectivo: true }).length, 0);
    assert.equal(validar(schema, { tarjeta: '1234', cvv: '123', titular: 'Ana' }).length, 0);
    const errs = validar(schema, { tarjeta: '1234', cvv: '123' });
    assert.equal(errs.length, 1);
    assert.equal(errs[0].palabra, 'dependentRequired');
    assert.equal(errs[0].ruta, '/');
});

test('Límites numéricos', () => {
    const schema = {
        minimum: 10,
        maximum: 20,
        exclusiveMinimum: 10,
        exclusiveMaximum: 20,
    };
    assert.equal(validar(schema, 15).length, 0);
    assert.equal(validar(schema, 10).length, 1);
    assert.equal(validar(schema, 20).length, 1);
    assert.equal(validar(schema, 5).length, 2);
});

test('Aplicadores: allOf, anyOf, oneOf, not, if/then/else', () => {
    // allOf
    const sAll = { allOf: [{ type: 'number' }, { minimum: 10 }] };
    assert.equal(validar(sAll, 15).length, 0);
    assert.equal(validar(sAll, 5).length, 1);

    // anyOf
    const sAny = { anyOf: [{ type: 'string' }, { type: 'integer' }] };
    assert.equal(validar(sAny, 'hola').length, 0);
    assert.equal(validar(sAny, 10).length, 0);
    assert.equal(validar(sAny, 10.5).length, 1);

    // oneOf
    const sOne = { oneOf: [{ type: 'number' }, { minimum: 0 }] };
    assert.equal(validar(sOne, 10).length, 1);
    assert.equal(validar(sOne, -5).length, 0);

    // not
    const sNot = { not: { type: 'string' } };
    assert.equal(validar(sNot, 123).length, 0);
    assert.equal(validar(sNot, 'texto').length, 1);

    // if / then / else
    const sIf = {
        if: { type: 'string' },
        then: { minLength: 3 },
        else: { type: 'integer' },
    };
    assert.equal(validar(sIf, 'abc').length, 0);
    assert.equal(validar(sIf, 'a').length, 1);
    assert.equal(validar(sIf, 42).length, 0);
    assert.equal(validar(sIf, 42.5).length, 1);
});

test('Esquemas booleanos', () => {
    assert.equal(validar(true, 'cualquier_cosa').length, 0);
    const errs = validar(false, 'cualquier_cosa');
    assert.equal(errs.length, 1);
    assert.equal(errs[0].palabra, 'false');
});

test('Palabras clave no soportadas', () => {
    assert.throws(() => validar({ contains: { type: 'string' } }, ['a']), EsquemaNoSoportado);
    assert.throws(() => validar({ multipleOf: 5 }, 10), EsquemaNoSoportado);
    assert.throws(() => validar({ unevaluatedProperties: false }, {}), EsquemaNoSoportado);
    assert.throws(() => validar({ definitions: {} }, {}), EsquemaNoSoportado);
});

test('$ref local y propiedades hermanas', () => {
    const schema = {
        $defs: {
            positivo: { type: 'number', minimum: 0 },
        },
        properties: {
            num: {
                $ref: '#/$defs/positivo',
                maximum: 50,
            },
        },
    };
    assert.equal(validar(schema, { num: 25 }).length, 0);
    const errsNeg = validar(schema, { num: -5 });
    assert.equal(errsNeg.length, 1);
    assert.equal(errsNeg[0].palabra, 'minimum');
    assert.equal(errsNeg[0].ruta, '/num');

    const errsMax = validar(schema, { num: 100 });
    assert.equal(errsMax.length, 1);
    assert.equal(errsMax[0].palabra, 'maximum');
    assert.equal(errsMax[0].ruta, '/num');
});

test('$ref a fichero externo', () => {
    const auxSchema = {
        $defs: {
            coordenada: {
                type: 'object',
                properties: {
                    x: { $ref: '#/$defs/entero' },
                    y: { $ref: '#/$defs/entero' },
                },
                required: ['x', 'y'],
            },
            entero: { type: 'integer' },
        },
    };

    const mockCargador = (nombre) => {
        if (nombre === 'auxiliar.json') return auxSchema;
        throw new Error(`Fichero no encontrado: ${nombre}`);
    };

    const schemaPrincipal = {
        type: 'object',
        properties: {
            pos: { $ref: 'auxiliar.json#/$defs/coordenada' },
        },
    };

    assert.equal(validar(schemaPrincipal, { pos: { x: 10, y: 20 } }, { cargarFichero: mockCargador }).length, 0);
    const errs = validar(schemaPrincipal, { pos: { x: 10, y: 20.5 } }, { cargarFichero: mockCargador });
    assert.equal(errs.length, 1);
    assert.equal(errs[0].ruta, '/pos/y');
    assert.equal(errs[0].palabra, 'type');
});

test('$ref ciclo sin avance', () => {
    const schemaCiclo = {
        $defs: {
            A: { $ref: '#/$defs/B' },
            B: { $ref: '#/$defs/A' },
        },
        $ref: '#/$defs/A',
    };
    assert.throws(() => validar(schemaCiclo, 123), EsquemaNoSoportado);

    const schemaLoop = { $ref: '#' };
    assert.throws(() => validar(schemaLoop, 123), EsquemaNoSoportado);
});
