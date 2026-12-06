import { describe, expect, it } from 'vitest';
import { parse, type JsonValue } from '../src/core/parse';

function expectOk(input: string): JsonValue {
  const result = parse(input);
  expect(result.ok).toBe(true);
  if (!result.ok) {
    throw new Error(`Expected parse to succeed, got error: ${result.error.message}`);
  }
  return result.value;
}

function expectErr(input: string) {
  const result = parse(input);
  expect(result.ok).toBe(false);
  if (result.ok) {
    throw new Error('Expected parse to fail, but it succeeded');
  }
  return result.error;
}

describe('parse', () => {
  describe('primitives and literals', () => {
    it('parses null, true, false, and strings', () => {
      expect(expectOk('null')).toEqual({ kind: 'null' });
      expect(expectOk('true')).toEqual({ kind: 'boolean', value: true });
      expect(expectOk('false')).toEqual({ kind: 'boolean', value: false });
      expect(expectOk('"hello"')).toEqual({ kind: 'string', value: 'hello' });
    });

    it('parses escaped characters and unicode escapes in strings', () => {
      const value = expectOk('"line1\\n\\t\\"\\\\\\/\\b\\f\\r\\u0041\\uD83D\\uDE00"');
      expect(value).toEqual({
        kind: 'string',
        value: 'line1\n\t"\\/\b\f\rA😀',
      });
    });

    it('handles surrounding whitespace including CRLF', () => {
      const value = expectOk('  \r\n\t "ok" \r\n ');
      expect(value).toEqual({ kind: 'string', value: 'ok' });
    });
  });

  describe('raw number preservation (100.0 vs 100, 550.00, overflow)', () => {
    it('distinguishes 100.0 from 100 via raw text', () => {
      const hundred = expectOk('100');
      const hundredPointZero = expectOk('100.0');

      expect(hundred).toEqual({ kind: 'number', raw: '100', value: 100 });
      expect(hundredPointZero).toEqual({ kind: 'number', raw: '100.0', value: 100 });
      if (hundred.kind === 'number' && hundredPointZero.kind === 'number') {
        expect(hundred.raw).not.toBe(hundredPointZero.raw);
        expect(hundred.raw.includes('.')).toBe(false);
        expect(hundredPointZero.raw.includes('.')).toBe(true);
      }
    });

    it('keeps trailing zeros in fractional numbers like 550.00 and 1849.50', () => {
      const value = expectOk('{"total": 1849.50, "price": 550.00}');
      expect(value).toEqual({
        kind: 'object',
        properties: [
          { key: 'total', value: { kind: 'number', raw: '1849.50', value: 1849.5 } },
          { key: 'price', value: { kind: 'number', raw: '550.00', value: 550 } },
        ],
      });
    });

    it('preserves negative, zero, exponent, and Int64-overflow raw numbers', () => {
      const value = expectOk(
        '[-0, 0, 0.0, 1e5, 1.25E-3, -42, 9223372036854775808]'
      );
      expect(value).toEqual({
        kind: 'array',
        elements: [
          { kind: 'number', raw: '-0', value: -0 },
          { kind: 'number', raw: '0', value: 0 },
          { kind: 'number', raw: '0.0', value: 0 },
          { kind: 'number', raw: '1e5', value: 100000 },
          { kind: 'number', raw: '1.25E-3', value: 0.00125 },
          { kind: 'number', raw: '-42', value: -42 },
          {
            kind: 'number',
            raw: '9223372036854775808',
            value: 9223372036854775808,
          },
        ],
      });
    });
  });

  describe('nested structures and containers', () => {
    it('parses empty objects and empty arrays', () => {
      expect(expectOk('{}')).toEqual({ kind: 'object', properties: [] });
      expect(expectOk('[]')).toEqual({ kind: 'array', elements: [] });
    });

    it('parses root arrays and mixed arrays', () => {
      const value = expectOk('[1, "two", true, null, {"nested": [100, 100.0]}]');
      expect(value).toEqual({
        kind: 'array',
        elements: [
          { kind: 'number', raw: '1', value: 1 },
          { kind: 'string', value: 'two' },
          { kind: 'boolean', value: true },
          { kind: 'null' },
          {
            kind: 'object',
            properties: [
              {
                key: 'nested',
                value: {
                  kind: 'array',
                  elements: [
                    { kind: 'number', raw: '100', value: 100 },
                    { kind: 'number', raw: '100.0', value: 100 },
                  ],
                },
              },
            ],
          },
        ],
      });
    });

    it('parses the e-commerce sample payload with nested objects and arrays', () => {
      const sample = `{
  "order_id": "9f1c2d7e-4a8b-4c3e-9d21-6b7a0e5f1a42",
  "created_at": "2026-12-06T14:32:10Z",
  "status": "paid",
  "total": 1849.50,
  "customer": {
    "id": 48213,
    "email": "meera@example.com",
    "phone": null
  },
  "items": [
    {
      "sku": "KB-104",
      "qty": 2,
      "price": 649.75,
      "discount": 50
    },
    {
      "sku": "MS-220",
      "qty": 1,
      "price": 550.00
    }
  ]
}`;
      const value = expectOk(sample);
      expect(value.kind).toBe('object');
      if (value.kind !== 'object') return;

      expect(value.properties.map((p) => p.key)).toEqual([
        'order_id',
        'created_at',
        'status',
        'total',
        'customer',
        'items',
      ]);

      const totalProp = value.properties[3];
      expect(totalProp?.value).toEqual({ kind: 'number', raw: '1849.50', value: 1849.5 });

      const itemsProp = value.properties[5];
      expect(itemsProp?.value.kind).toBe('array');
      if (itemsProp?.value.kind === 'array') {
        const secondItem = itemsProp.value.elements[1];
        expect(secondItem?.kind).toBe('object');
        if (secondItem?.kind === 'object') {
          expect(secondItem.properties[2]).toEqual({
            key: 'price',
            value: { kind: 'number', raw: '550.00', value: 550 },
          });
        }
      }
    });

    it('preserves property order including numeric keys and __proto__', () => {
      const value = expectOk('{"2": "b", "first": 1, "1": "a", "__proto__": null}');
      expect(value).toEqual({
        kind: 'object',
        properties: [
          { key: '2', value: { kind: 'string', value: 'b' } },
          { key: 'first', value: { kind: 'number', raw: '1', value: 1 } },
          { key: '1', value: { kind: 'string', value: 'a' } },
          { key: '__proto__', value: { kind: 'null' } },
        ],
      });
    });

    it('handles deeply nested objects and arrays without stack overflow', () => {
      const depth = 2500;
      const input = '{"a":'.repeat(depth) + '1' + '}'.repeat(depth);
      const result = parse(input);
      expect(result.ok).toBe(true);
      if (!result.ok) return;

      let curr: JsonValue = result.value;
      for (let i = 0; i < depth; i++) {
        expect(curr.kind).toBe('object');
        if (curr.kind !== 'object') break;
        curr = curr.properties[0]!.value;
      }
      expect(curr).toEqual({ kind: 'number', raw: '1', value: 1 });
    });
  });

  describe('invalid JSON and error positions (line & column)', () => {
    it('reports empty and whitespace-only inputs', () => {
      expect(expectErr('')).toMatchObject({ line: 1, column: 1, offset: 0 });
      expect(expectErr('  \n   ')).toMatchObject({ line: 2, column: 4 });
    });

    it('reports exact line and column for unexpected tokens across multiple lines', () => {
      const json = '{\n  "ok": true,\n  "bad": @\n}';
      const err = expectErr(json);
      expect(err.line).toBe(3);
      expect(err.column).toBe(10);
    });

    it('reports exact line and column with CRLF line endings', () => {
      const json = '{\r\n  "a": 1,\r\n  "b": [1, 2,\r\n    ]\r\n}';
      const err = expectErr(json);
      expect(err.line).toBe(4);
      expect(err.column).toBe(5);
      expect(err.message.toLowerCase()).toContain('trailing comma');
    });

    it('reports trailing comma in object at the closing brace', () => {
      const json = '{\n  "a": 1,\n}';
      const err = expectErr(json);
      expect(err.line).toBe(3);
      expect(err.column).toBe(1);
      expect(err.message.toLowerCase()).toContain('trailing comma');
    });

    it('reports missing colon in object', () => {
      const json = '{\n  "key" 123\n}';
      const err = expectErr(json);
      expect(err.line).toBe(2);
      expect(err.column).toBe(9);
      expect(err.message).toContain("':'");
    });

    it('reports unquoted object keys', () => {
      const json = '{\n  foo: 1\n}';
      const err = expectErr(json);
      expect(err.line).toBe(2);
      expect(err.column).toBe(3);
    });

    it('reports missing comma between object properties or array items', () => {
      const objErr = expectErr('{\n  "a": 1\n  "b": 2\n}');
      expect(objErr.line).toBe(3);
      expect(objErr.column).toBe(3);

      const arrErr = expectErr('[1 2]');
      expect(arrErr.line).toBe(1);
      expect(arrErr.column).toBe(4);
    });

    it('reports invalid numbers with exact position', () => {
      expect(expectErr('01')).toMatchObject({ line: 1, column: 2 });
      expect(expectErr('-')).toMatchObject({ line: 1, column: 2 });
      expect(expectErr('12.')).toMatchObject({ line: 1, column: 4 });
      expect(expectErr('1e+')).toMatchObject({ line: 1, column: 4 });
      expect(expectErr('+1')).toMatchObject({ line: 1, column: 1 });
      expect(expectErr('.5')).toMatchObject({ line: 1, column: 1 });
    });

    it('reports invalid string escapes and unescaped control characters', () => {
      const badEscape = expectErr('{"a": "hi\\x20"}');
      expect(badEscape.line).toBe(1);
      expect(badEscape.column).toBe(11);

      const badUnicode = expectErr('{"a": "\\u12Z4"}');
      expect(badUnicode.line).toBe(1);
      expect(badUnicode.column).toBe(12);

      const unescapedNewline = expectErr('{\n  "a": "hello\nworld"\n}');
      expect(unescapedNewline.line).toBe(2);
      expect(unescapedNewline.column).toBe(14);

      const unterminated = expectErr('{\n  "a": "abc');
      expect(unterminated.line).toBe(2);
      expect(unterminated.column).toBe(12);
    });

    it('reports invalid literals and trailing characters after root value', () => {
      expect(expectErr('tru')).toMatchObject({ line: 1, column: 4 });
      expect(expectErr('nulx')).toMatchObject({ line: 1, column: 4 });
      expect(expectErr('{"a": 1}\n{"b": 2}')).toMatchObject({ line: 2, column: 1 });
      expect(expectErr('123abc')).toMatchObject({ line: 1, column: 4 });
    });

    it('reports unterminated objects and arrays', () => {
      const objErr = expectErr('{\n  "a": 1');
      expect(objErr.line).toBe(2);
      expect(objErr.column).toBe(9);

      const arrErr = expectErr('[1, 2');
      expect(arrErr.line).toBe(1);
      expect(arrErr.column).toBe(6);
    });
  });
});
