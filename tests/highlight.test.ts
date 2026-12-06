import { describe, expect, it } from 'vitest';
import { highlightCSharp, highlightJson } from '../src/core/highlight';

describe('highlight', () => {
  it('tokenizes JSON keys distinctly from string values and preserves raw text', () => {
    const input = '{"order_id": "abc", "total": 550.00, "ok": true, "phone": null}';
    const tokens = highlightJson(input);

    expect(tokens.map((t) => t.text).join('')).toBe(input);
    expect(tokens.filter((t) => t.kind === 'key').map((t) => t.text)).toEqual([
      '"order_id"',
      '"total"',
      '"ok"',
      '"phone"',
    ]);
    expect(tokens.filter((t) => t.kind === 'string').map((t) => t.text)).toEqual([
      '"abc"',
    ]);
    expect(tokens.filter((t) => t.kind === 'number').map((t) => t.text)).toEqual([
      '550.00',
    ]);
    expect(tokens.filter((t) => t.kind === 'keyword').map((t) => t.text)).toEqual([
      'true',
    ]);
    expect(tokens.filter((t) => t.kind === 'null').map((t) => t.text)).toEqual([
      'null',
    ]);
  });

  it('tokenizes C# keywords, types, attributes, and strings', () => {
    const code = `using System.Text.Json.Serialization;\npublic record OrderResponse\n{\n    [JsonPropertyName("order_id")]\n    public Guid OrderId { get; init; }\n}`;
    const tokens = highlightCSharp(code);

    expect(tokens.map((t) => t.text).join('')).toBe(code);
    expect(tokens.filter((t) => t.kind === 'keyword').map((t) => t.text)).toContain('record');
    expect(tokens.filter((t) => t.kind === 'keyword').map((t) => t.text)).toContain('init');
    expect(tokens.filter((t) => t.kind === 'type').map((t) => t.text)).toEqual(
      expect.arrayContaining(['OrderResponse', 'Guid'])
    );
    expect(tokens.filter((t) => t.kind === 'attribute').map((t) => t.text)).toEqual([
      'JsonPropertyName',
    ]);
    expect(tokens.filter((t) => t.kind === 'string').map((t) => t.text)).toEqual([
      '"order_id"',
    ]);
  });
});
