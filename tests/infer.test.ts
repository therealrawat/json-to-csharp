import { describe, expect, it } from 'vitest';
import { infer, type InferOptions, type ObjectShape, type TypeModel } from '../src/core/infer';
import { parse } from '../src/core/parse';
import orderFixtureText from './fixtures/order.json?raw';

function inferFromJson(json: string, options?: InferOptions): TypeModel {
  const parsed = parse(json);
  if (!parsed.ok) {
    throw new Error(`Invalid test JSON at ${parsed.error.line}:${parsed.error.column}: ${parsed.error.message}`);
  }
  return infer(parsed.value, options);
}

function getProp(shape: ObjectShape, key: string) {
  const prop = shape.properties.find((p) => p.jsonKey === key);
  if (!prop) {
    throw new Error(`Property '${key}' not found on shape '${shape.hintName}'`);
  }
  return prop;
}

describe('infer', () => {
  describe('e-commerce order fixture', () => {
    it('infers 3 shapes and all 13 properties matching the spec', () => {
      const model = inferFromJson(orderFixtureText);

      expect(model.root).toEqual({
        type: { kind: 'object', shapeId: 'shape_0' },
        nullable: false,
      });
      expect(model.shapes).toHaveLength(3);

      const [rootShape, customerShape, itemShape] = model.shapes;
      expect(rootShape?.hintName).toBe('Root');
      expect(rootShape?.fromArray).toBe(false);
      expect(customerShape?.hintName).toBe('customer');
      expect(customerShape?.fromArray).toBe(false);
      expect(itemShape?.hintName).toBe('items');
      expect(itemShape?.fromArray).toBe(true);
      expect(itemShape?.sampleCount).toBe(2);

      // Root properties (6)
      expect(getProp(rootShape!, 'order_id').usage).toEqual({
        type: { kind: 'primitive', name: 'Guid' },
        nullable: false,
      });
      expect(getProp(rootShape!, 'created_at').usage).toEqual({
        type: { kind: 'primitive', name: 'DateTime' },
        nullable: false,
      });
      expect(getProp(rootShape!, 'status').usage).toEqual({
        type: { kind: 'primitive', name: 'string' },
        nullable: false,
      });
      expect(getProp(rootShape!, 'total').usage).toEqual({
        type: { kind: 'primitive', name: 'decimal' },
        nullable: false,
      });
      expect(getProp(rootShape!, 'customer').usage).toEqual({
        type: { kind: 'object', shapeId: customerShape!.id },
        nullable: false,
      });
      expect(getProp(rootShape!, 'items').usage).toEqual({
        type: {
          kind: 'array',
          element: {
            type: { kind: 'object', shapeId: itemShape!.id },
            nullable: false,
          },
        },
        nullable: false,
      });

      // Customer properties (3)
      expect(getProp(customerShape!, 'id').usage).toEqual({
        type: { kind: 'primitive', name: 'int' },
        nullable: false,
      });
      expect(getProp(customerShape!, 'email').usage).toEqual({
        type: { kind: 'primitive', name: 'string' },
        nullable: false,
      });
      const phoneProp = getProp(customerShape!, 'phone');
      expect(phoneProp.usage).toEqual({
        type: { kind: 'primitive', name: 'string' },
        nullable: true,
        inferredFromNull: true,
      });
      expect(phoneProp.nullCount).toBe(1);

      // Item properties (4)
      expect(getProp(itemShape!, 'sku').usage).toEqual({
        type: { kind: 'primitive', name: 'string' },
        nullable: false,
      });
      expect(getProp(itemShape!, 'qty').usage).toEqual({
        type: { kind: 'primitive', name: 'int' },
        nullable: false,
      });
      expect(getProp(itemShape!, 'price').usage).toEqual({
        type: { kind: 'primitive', name: 'decimal' },
        nullable: false,
      });
      const discountProp = getProp(itemShape!, 'discount');
      expect(discountProp.usage).toEqual({
        type: { kind: 'primitive', name: 'int' },
        nullable: true,
      });
      expect(discountProp.presentCount).toBe(1);
      expect(discountProp.sampleCount).toBe(2);
    });
  });

  describe('Guid and DateTime / DateTimeOffset detection', () => {
    it('detects UUIDs as Guid when enabled and string when disabled', () => {
      const json = '{"lower": "9f1c2d7e-4a8b-4c3e-9d21-6b7a0e5f1a42", "upper": "9F1C2D7E-4A8B-4C3E-9D21-6B7A0E5F1A42"}';

      const detected = inferFromJson(json, { detectGuidAndDateTime: true });
      const shape = detected.shapes[0]!;
      expect(getProp(shape, 'lower').usage.type).toEqual({ kind: 'primitive', name: 'Guid' });
      expect(getProp(shape, 'upper').usage.type).toEqual({ kind: 'primitive', name: 'Guid' });

      const disabled = inferFromJson(json, { detectGuidAndDateTime: false });
      const disabledShape = disabled.shapes[0]!;
      expect(getProp(disabledShape, 'lower').usage.type).toEqual({ kind: 'primitive', name: 'string' });
      expect(getProp(disabledShape, 'upper').usage.type).toEqual({ kind: 'primitive', name: 'string' });
    });

    it('detects DateTime vs DateTimeOffset based on offset presence and value', () => {
      const json = JSON.stringify({
        utcZ: '2026-12-06T14:32:10Z',
        utcLowerZ: '2026-12-06t14:32:10.123z',
        noOffset: '2026-12-06T14:32:10',
        dateOnly: '2026-12-06',
        zeroOffset: '2026-12-06T14:32:10+00:00',
        plusOffset: '2026-12-06T14:32:10+05:30',
        minusOffset: '2026-12-06T14:32:10.5-08:00',
        compactOffset: '2026-12-06T14:32:10+0200',
      });

      const model = inferFromJson(json);
      const shape = model.shapes[0]!;
      expect(getProp(shape, 'utcZ').usage.type).toEqual({ kind: 'primitive', name: 'DateTime' });
      expect(getProp(shape, 'utcLowerZ').usage.type).toEqual({ kind: 'primitive', name: 'DateTime' });
      expect(getProp(shape, 'noOffset').usage.type).toEqual({ kind: 'primitive', name: 'DateTime' });
      expect(getProp(shape, 'dateOnly').usage.type).toEqual({ kind: 'primitive', name: 'DateTime' });
      expect(getProp(shape, 'zeroOffset').usage.type).toEqual({ kind: 'primitive', name: 'DateTime' });
      expect(getProp(shape, 'plusOffset').usage.type).toEqual({ kind: 'primitive', name: 'DateTimeOffset' });
      expect(getProp(shape, 'minusOffset').usage.type).toEqual({ kind: 'primitive', name: 'DateTimeOffset' });
      expect(getProp(shape, 'compactOffset').usage.type).toEqual({ kind: 'primitive', name: 'DateTimeOffset' });

      const disabled = inferFromJson(json, { detectGuidAndDateTime: false });
      for (const prop of disabled.shapes[0]!.properties) {
        expect(prop.usage.type).toEqual({ kind: 'primitive', name: 'string' });
      }
    });

    it('rejects invalid calendar dates and non-ISO strings as plain string', () => {
      const json = JSON.stringify({
        badLeap: '2026-02-29',
        goodLeap: '2024-02-29',
        badMonth: '2026-13-01T00:00:00Z',
        sku: 'KB-104',
        yearOnly: '2026',
        badUuid: '9f1c2d7e-4a8b-4c3e-9d21-6b7a0e5f1a4z',
      });

      const model = inferFromJson(json);
      const shape = model.shapes[0]!;
      expect(getProp(shape, 'badLeap').usage.type).toEqual({ kind: 'primitive', name: 'string' });
      expect(getProp(shape, 'goodLeap').usage.type).toEqual({ kind: 'primitive', name: 'DateTime' });
      expect(getProp(shape, 'badMonth').usage.type).toEqual({ kind: 'primitive', name: 'string' });
      expect(getProp(shape, 'sku').usage.type).toEqual({ kind: 'primitive', name: 'string' });
      expect(getProp(shape, 'yearOnly').usage.type).toEqual({ kind: 'primitive', name: 'string' });
      expect(getProp(shape, 'badUuid').usage.type).toEqual({ kind: 'primitive', name: 'string' });
    });
  });

  describe('int vs long vs decimal', () => {
    it('classifies Int32, Int64, Int64-overflow, fractional, and exponent numbers', () => {
      const json = `{
        "intMin": -2147483648,
        "intMax": 2147483647,
        "longAbove": 2147483648,
        "longBelow": -2147483649,
        "longMax": 9223372036854775807,
        "longMin": -9223372036854775808,
        "overflowAbove": 9223372036854775808,
        "overflowBelow": -9223372036854775809,
        "whole": 100,
        "fractionalZero": 100.0,
        "trailingZeros": 550.00,
        "exponent": 1e5,
        "negExponent": 2.5E-2
      }`;

      const model = inferFromJson(json);
      const shape = model.shapes[0]!;
      expect(getProp(shape, 'intMin').usage.type).toEqual({ kind: 'primitive', name: 'int' });
      expect(getProp(shape, 'intMax').usage.type).toEqual({ kind: 'primitive', name: 'int' });
      expect(getProp(shape, 'longAbove').usage.type).toEqual({ kind: 'primitive', name: 'long' });
      expect(getProp(shape, 'longBelow').usage.type).toEqual({ kind: 'primitive', name: 'long' });
      expect(getProp(shape, 'longMax').usage.type).toEqual({ kind: 'primitive', name: 'long' });
      expect(getProp(shape, 'longMin').usage.type).toEqual({ kind: 'primitive', name: 'long' });
      expect(getProp(shape, 'overflowAbove').usage.type).toEqual({ kind: 'primitive', name: 'decimal' });
      expect(getProp(shape, 'overflowBelow').usage.type).toEqual({ kind: 'primitive', name: 'decimal' });
      expect(getProp(shape, 'whole').usage.type).toEqual({ kind: 'primitive', name: 'int' });
      expect(getProp(shape, 'fractionalZero').usage.type).toEqual({ kind: 'primitive', name: 'decimal' });
      expect(getProp(shape, 'trailingZeros').usage.type).toEqual({ kind: 'primitive', name: 'decimal' });
      expect(getProp(shape, 'exponent').usage.type).toEqual({ kind: 'primitive', name: 'decimal' });
      expect(getProp(shape, 'negExponent').usage.type).toEqual({ kind: 'primitive', name: 'decimal' });
    });
  });

  describe('nullable from missing or null keys', () => {
    it('marks all-null fields as nullable string with inferredFromNull', () => {
      const model = inferFromJson('{"middle_name": null}');
      const prop = getProp(model.shapes[0]!, 'middle_name');
      expect(prop.usage).toEqual({
        type: { kind: 'primitive', name: 'string' },
        nullable: true,
        inferredFromNull: true,
      });
    });

    it('marks keys as nullable when missing or null in some array items', () => {
      const json = `[
        {"id": 1, "note": null, "tag": "a", "meta": {"ok": true}},
        {"id": 2, "note": "hi", "meta": null},
        {"id": 3}
      ]`;
      const model = inferFromJson(json);
      const shape = model.shapes[0]!;

      expect(getProp(shape, 'id').usage).toEqual({
        type: { kind: 'primitive', name: 'int' },
        nullable: false,
      });
      expect(getProp(shape, 'note').usage).toEqual({
        type: { kind: 'primitive', name: 'string' },
        nullable: true,
      });
      expect(getProp(shape, 'tag').usage).toEqual({
        type: { kind: 'primitive', name: 'string' },
        nullable: true,
      });
      expect(getProp(shape, 'meta').usage).toEqual({
        type: { kind: 'object', shapeId: 'shape_1' },
        nullable: true,
      });
    });
  });

  describe('array merging, empty and mixed arrays, root arrays', () => {
    it('widens numeric types across array elements and object properties', () => {
      expect(inferFromJson('[1, 2, 3]').root).toEqual({
        type: {
          kind: 'array',
          element: { type: { kind: 'primitive', name: 'int' }, nullable: false },
        },
        nullable: false,
      });

      expect(inferFromJson('[1, 2147483648]').root).toEqual({
        type: {
          kind: 'array',
          element: { type: { kind: 'primitive', name: 'long' }, nullable: false },
        },
        nullable: false,
      });

      expect(inferFromJson('[100, 100.0]').root).toEqual({
        type: {
          kind: 'array',
          element: { type: { kind: 'primitive', name: 'decimal' }, nullable: false },
        },
        nullable: false,
      });

      expect(inferFromJson('[2147483648, 1.5]').root).toEqual({
        type: {
          kind: 'array',
          element: { type: { kind: 'primitive', name: 'decimal' }, nullable: false },
        },
        nullable: false,
      });
    });

    it('merges empty arrays and mixed arrays into List<object>', () => {
      expect(inferFromJson('[]').root).toEqual({
        type: {
          kind: 'array',
          element: { type: { kind: 'primitive', name: 'object' }, nullable: false },
        },
        nullable: false,
      });

      expect(inferFromJson('[1, "two", true]').root).toEqual({
        type: {
          kind: 'array',
          element: { type: { kind: 'primitive', name: 'object' }, nullable: false },
        },
        nullable: false,
      });

      expect(inferFromJson('[{"a": 1}, "text"]').root).toEqual({
        type: {
          kind: 'array',
          element: { type: { kind: 'primitive', name: 'object' }, nullable: false },
        },
        nullable: false,
      });
    });

    it('handles arrays containing null elements', () => {
      expect(inferFromJson('[null, null]').root).toEqual({
        type: {
          kind: 'array',
          element: {
            type: { kind: 'primitive', name: 'string' },
            nullable: true,
            inferredFromNull: true,
          },
        },
        nullable: false,
      });

      expect(inferFromJson('[1, null, 2]').root).toEqual({
        type: {
          kind: 'array',
          element: { type: { kind: 'primitive', name: 'int' }, nullable: true },
        },
        nullable: false,
      });
    });

    it('handles nested arrays (List<List<T>>) and empty+non-empty array merging', () => {
      expect(inferFromJson('[[1, 2], [3.5]]').root).toEqual({
        type: {
          kind: 'array',
          element: {
            type: {
              kind: 'array',
              element: { type: { kind: 'primitive', name: 'decimal' }, nullable: false },
            },
            nullable: false,
          },
        },
        nullable: false,
      });

      expect(inferFromJson('[[], [1, 2]]').root).toEqual({
        type: {
          kind: 'array',
          element: {
            type: {
              kind: 'array',
              element: { type: { kind: 'primitive', name: 'int' }, nullable: false },
            },
            nullable: false,
          },
        },
        nullable: false,
      });

      const mergedObjArrays = inferFromJson('[{"tags": []}, {"tags": ["new"]}]');
      expect(getProp(mergedObjArrays.shapes[0]!, 'tags').usage).toEqual({
        type: {
          kind: 'array',
          element: { type: { kind: 'primitive', name: 'string' }, nullable: false },
        },
        nullable: false,
      });
    });

    it('merges DateTime and DateTimeOffset to DateTimeOffset, and Guid + string to string', () => {
      const model = inferFromJson(
        JSON.stringify([
          {
            ts: '2026-12-06T14:32:10Z',
            ref: '9f1c2d7e-4a8b-4c3e-9d21-6b7a0e5f1a42',
          },
          {
            ts: '2026-12-06T14:32:10+05:30',
            ref: 'manual-ref',
          },
        ])
      );

      const shape = model.shapes[0]!;
      expect(getProp(shape, 'ts').usage.type).toEqual({
        kind: 'primitive',
        name: 'DateTimeOffset',
      });
      expect(getProp(shape, 'ref').usage.type).toEqual({
        kind: 'primitive',
        name: 'string',
      });
    });

    it('infers root array of objects with merged properties and nested shapes', () => {
      const model = inferFromJson(
        '[{"id": 1, "nested": {"x": 1}}, {"id": 2, "nested": {"x": 2.5, "y": "ok"}}]'
      );

      expect(model.root).toEqual({
        type: {
          kind: 'array',
          element: {
            type: { kind: 'object', shapeId: 'shape_0' },
            nullable: false,
          },
        },
        nullable: false,
      });
      expect(model.shapes).toHaveLength(2);
      const [rootItem, nestedShape] = model.shapes;
      expect(rootItem?.fromArray).toBe(true);
      expect(getProp(nestedShape!, 'x').usage).toEqual({
        type: { kind: 'primitive', name: 'decimal' },
        nullable: false,
      });
      expect(getProp(nestedShape!, 'y').usage).toEqual({
        type: { kind: 'primitive', name: 'string' },
        nullable: true,
      });
    });
  });
});
