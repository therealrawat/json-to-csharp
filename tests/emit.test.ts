import { describe, expect, it } from 'vitest';
import { emit, type EmitOptions } from '../src/core/emit';
import { infer, type InferOptions } from '../src/core/infer';
import { parse } from '../src/core/parse';
import expectedOrderCs from './fixtures/order.cs?raw';
import orderJson from './fixtures/order.json?raw';

const DEFAULT_EMIT_OPTIONS: EmitOptions = {
  rootClassName: 'OrderResponse',
  outputType: 'record',
  serializer: 'system-text-json',
  nullableReferenceTypes: true,
  requiredNonNull: true,
};

function generate(
  json: string,
  emitOverrides: Partial<EmitOptions> = {},
  inferOverrides: InferOptions = {}
): string {
  const parsed = parse(json);
  if (!parsed.ok) {
    throw new Error(`Invalid test JSON: ${parsed.error.message}`);
  }
  const model = infer(parsed.value, inferOverrides);
  return emit(model, { ...DEFAULT_EMIT_OPTIONS, ...emitOverrides });
}

describe('emit', () => {
  it('matches the exact golden C# output for the sample order JSON', () => {
    const actual = generate(orderJson);
    const expected = expectedOrderCs.replace(/\r\n/g, '\n').trimEnd();
    expect(actual).toBe(expected);
  });

  it('supports class vs record output', () => {
    const asClass = generate('{"id": 1, "name": "Ada"}', { outputType: 'class' });
    expect(asClass).toContain('public class OrderResponse');
    expect(asClass).not.toContain('public record');
    expect(asClass).toContain('{ get; init; }');

    const asRecord = generate('{"id": 1, "name": "Ada"}', { outputType: 'record' });
    expect(asRecord).toContain('public record OrderResponse');
    expect(asRecord).not.toContain('public class');
    expect(asRecord).toContain('{ get; init; }');
  });

  it('supports System.Text.Json vs Newtonsoft serializer attributes and usings', () => {
    const stj = generate('{"created_at": "2026-12-06T14:32:10Z"}', {
      serializer: 'system-text-json',
    });
    expect(stj).toContain('using System.Text.Json.Serialization;');
    expect(stj).not.toContain('using Newtonsoft.Json;');
    expect(stj).toContain('[JsonPropertyName("created_at")]');

    const newtonsoft = generate('{"created_at": "2026-12-06T14:32:10Z"}', {
      serializer: 'newtonsoft',
    });
    expect(newtonsoft).toContain('using Newtonsoft.Json;');
    expect(newtonsoft).not.toContain('using System.Text.Json.Serialization;');
    expect(newtonsoft).toContain('[JsonProperty("created_at")]');
  });

  it('omits unneeded usings for empty objects or primitive roots', () => {
    const emptyObj = generate('{}');
    expect(emptyObj).toBe('public record OrderResponse\n{\n}');
    expect(emptyObj).not.toContain('using ');

    const primitiveArray = generate('[1, 2, 3]');
    expect(primitiveArray).toBe('// Root type: List<int>');
    expect(primitiveArray).not.toContain('using ');
  });

  it('respects nullable reference types, required, and Guid/DateTime toggles', () => {
    const sample = '{"id": "9f1c2d7e-4a8b-4c3e-9d21-6b7a0e5f1a42", "at": "2026-12-06T14:32:10Z", "name": "ok", "note": null, "count": 1}';

    // NRT off, required off, Guid/DateTime off
    const plain = generate(
      sample,
      { nullableReferenceTypes: false, requiredNonNull: false },
      { detectGuidAndDateTime: false }
    );
    expect(plain).toContain('public string Id { get; init; }');
    expect(plain).toContain('public string At { get; init; }');
    expect(plain).toContain('public string Name { get; init; }');
    expect(plain).toContain('public string Note { get; init; }');
    expect(plain).not.toContain('required ');
    expect(plain).not.toContain('string?');

    // Value type missing in array still gets ? even when NRT is off
    const valueNullable = generate('[{"qty": 1}, {"other": "a"}]', {
      nullableReferenceTypes: false,
      requiredNonNull: false,
    });
    expect(valueNullable).toContain('public int? Qty { get; init; }');
    expect(valueNullable).toContain('public string Other { get; init; }');
  });

  it('handles C# keywords as keys, digit-prefixed keys, and key collisions', () => {
    const json = `{
      "class": "A",
      "event": "click",
      "2fa_code": "999",
      "user_name": "one",
      "userName": "two",
      "User-Name": "three"
    }`;

    const code = generate(json, { rootClassName: 'Payload', requiredNonNull: false });
    expect(code).toContain('[JsonPropertyName("class")]\n    public string @Class { get; init; }');
    expect(code).toContain('[JsonPropertyName("event")]\n    public string @Event { get; init; }');
    expect(code).toContain('[JsonPropertyName("2fa_code")]\n    public string _2faCode { get; init; }');
    expect(code).toContain('[JsonPropertyName("user_name")]\n    public string UserName { get; init; }');
    expect(code).toContain('[JsonPropertyName("userName")]\n    public string UserName2 { get; init; }');
    expect(code).toContain('[JsonPropertyName("User-Name")]\n    public string UserName3 { get; init; }');
  });

  it('handles class name collisions across nested shapes and arrays', () => {
    const json = `{
      "item": { "id": 1 },
      "items": [{ "sku": "A" }],
      "shipping": {
        "items": [{ "weight": 2.5 }]
      }
    }`;

    const code = generate(json, { rootClassName: 'Order', requiredNonNull: false });
    expect(code).toContain('public Item Item { get; init; }');
    expect(code).toContain('public List<Item2> Items { get; init; }');
    expect(code).toContain('public Shipping Shipping { get; init; }');
    expect(code).toContain('public record Item\n');
    expect(code).toContain('public record Item2\n');
    expect(code).toContain('public record Shipping\n');
    expect(code).toContain('public List<Item3> Items { get; init; }');
    expect(code).toContain('public record Item3\n');
  });

  it('escapes special characters in JSON keys inside serializer attributes', () => {
    const code = generate('{"a\\"b\\\\c": 1}', { requiredNonNull: false });
    expect(code).toContain('[JsonPropertyName("a\\"b\\\\c")]');
  });
});
