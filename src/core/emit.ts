import type { InferredType, PrimitiveType, TypeModel, TypeUsage } from './infer';
import { assignClassNames, assignPropertyNames } from './naming';

export type OutputType = 'class' | 'record';
export type SerializerKind = 'system-text-json' | 'newtonsoft';

export interface EmitOptions {
  rootClassName: string;
  outputType: OutputType;
  serializer: SerializerKind;
  nullableReferenceTypes: boolean;
  requiredNonNull: boolean;
}

const VALUE_TYPES: ReadonlySet<PrimitiveType> = new Set([
  'int',
  'long',
  'decimal',
  'bool',
  'Guid',
  'DateTime',
  'DateTimeOffset',
]);

function isValueType(type: InferredType): boolean {
  return type.kind === 'primitive' && VALUE_TYPES.has(type.name);
}

function escapeCSharpString(value: string): string {
  let result = '';
  for (let i = 0; i < value.length; i++) {
    const ch = value.charAt(i);
    const code = value.charCodeAt(i);
    if (ch === '\\') {
      result += '\\\\';
    } else if (ch === '"') {
      result += '\\"';
    } else if (ch === '\n') {
      result += '\\n';
    } else if (ch === '\r') {
      result += '\\r';
    } else if (ch === '\t') {
      result += '\\t';
    } else if (ch === '\b') {
      result += '\\b';
    } else if (ch === '\f') {
      result += '\\f';
    } else if (code < 0x20) {
      result += `\\u${code.toString(16).padStart(4, '0')}`;
    } else {
      result += ch;
    }
  }
  return result;
}

function formatTypeUsage(
  usage: TypeUsage,
  classNames: ReadonlyMap<string, string>,
  nullableReferenceTypes: boolean
): string {
  let base: string;
  switch (usage.type.kind) {
    case 'primitive':
      base = usage.type.name;
      break;
    case 'object':
      base = classNames.get(usage.type.shapeId) ?? 'object';
      break;
    case 'array':
      base = `List<${formatTypeUsage(usage.type.element, classNames, nullableReferenceTypes)}>`;
      break;
  }

  const shouldAnnotateNullable =
    usage.nullable && (isValueType(usage.type) || nullableReferenceTypes);

  return shouldAnnotateNullable ? `${base}?` : base;
}

/**
 * Emits deterministic C# classes or records from an inferred TypeModel and options.
 */
export function emit(model: TypeModel, options: EmitOptions): string {
  const rootName = options.rootClassName.trim() || 'Root';
  const classNames = assignClassNames(model.shapes, rootName);

  if (model.shapes.length === 0) {
    const rootType = formatTypeUsage(
      model.root,
      classNames,
      options.nullableReferenceTypes
    );
    return `// Root type: ${rootType}`;
  }

  const lines: string[] = [];
  const hasAnyProperty = model.shapes.some((shape) => shape.properties.length > 0);

  if (hasAnyProperty) {
    if (options.serializer === 'system-text-json') {
      lines.push('using System.Text.Json.Serialization;');
    } else {
      lines.push('using Newtonsoft.Json;');
    }
  }

  const attrName =
    options.serializer === 'system-text-json'
      ? 'JsonPropertyName'
      : 'JsonProperty';

  for (const shape of model.shapes) {
    const className = classNames.get(shape.id) ?? rootName;
    const propNames = assignPropertyNames(
      shape.properties.map((prop) => prop.jsonKey)
    );

    lines.push(`public ${options.outputType} ${className}`);
    lines.push('{');

    shape.properties.forEach((prop, index) => {
      const propName = propNames[index]!;
      const escapedKey = escapeCSharpString(prop.jsonKey);
      const typeStr = formatTypeUsage(
        prop.usage,
        classNames,
        options.nullableReferenceTypes
      );
      const needsRequired =
        options.requiredNonNull &&
        !isValueType(prop.usage.type) &&
        !prop.usage.nullable;
      const requiredModifier = needsRequired ? 'required ' : '';

      lines.push(`    [${attrName}("${escapedKey}")]`);
      lines.push(`    public ${requiredModifier}${typeStr} ${propName} { get; init; }`);
    });

    lines.push('}');
  }

  return lines.join('\n');
}
