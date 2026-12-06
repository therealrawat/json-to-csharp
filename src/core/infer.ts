import type { JsonValue } from './parse';

export type PrimitiveType =
  | 'string'
  | 'int'
  | 'long'
  | 'decimal'
  | 'bool'
  | 'Guid'
  | 'DateTime'
  | 'DateTimeOffset'
  | 'object';

export type InferredType =
  | { kind: 'primitive'; name: PrimitiveType }
  | { kind: 'object'; shapeId: string }
  | { kind: 'array'; element: TypeUsage };

export interface TypeUsage {
  type: InferredType;
  nullable: boolean;
  inferredFromNull?: boolean;
}

export interface InferredProperty {
  jsonKey: string;
  usage: TypeUsage;
  presentCount: number;
  sampleCount: number;
  nullCount: number;
}

export interface ObjectShape {
  id: string;
  hintName: string;
  fromArray: boolean;
  sampleCount: number;
  properties: InferredProperty[];
}

export interface InferOptions {
  detectGuidAndDateTime?: boolean;
}

export interface TypeModel {
  root: TypeUsage;
  shapes: ObjectShape[];
}

interface DraftProperty {
  jsonKey: string;
  usage: DraftUsage;
  presentCount: number;
  nullCount: number;
}

interface DraftShape {
  hintName: string;
  fromArray: boolean;
  sampleCount: number;
  properties: DraftProperty[];
}

type DraftType =
  | { kind: 'null' }
  | { kind: 'primitive'; name: PrimitiveType }
  | { kind: 'object'; shape: DraftShape }
  | { kind: 'array'; element: DraftUsage; isEmpty: boolean };

interface DraftUsage {
  type: DraftType;
  nullable: boolean;
}

const INT32_MIN = -2147483648n;
const INT32_MAX = 2147483647n;
const INT64_MIN = -9223372036854775808n;
const INT64_MAX = 9223372036854775807n;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ISO8601_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})(?:[Tt]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d+))?)?(?:([Zz])|([+-])([01]\d|2[0-3]):?([0-5]\d)?)?)?$/;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) {
    return false;
  }
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}

function detectStringType(value: string, detectGuidAndDateTime: boolean): PrimitiveType {
  if (!detectGuidAndDateTime) {
    return 'string';
  }

  if (UUID_REGEX.test(value)) {
    return 'Guid';
  }

  const match = ISO8601_REGEX.exec(value);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return 'string';
    }

    const offsetSign = match[9];
    if (offsetSign !== undefined) {
      const offsetHours = Number(match[10]);
      const offsetMinutes = match[11] !== undefined ? Number(match[11]) : 0;
      if (offsetHours === 0 && offsetMinutes === 0) {
        return 'DateTime';
      }
      return 'DateTimeOffset';
    }

    return 'DateTime';
  }

  return 'string';
}

function inferNumberType(raw: string): PrimitiveType {
  if (raw.includes('.') || raw.includes('e') || raw.includes('E')) {
    return 'decimal';
  }

  const intVal = BigInt(raw);
  if (intVal >= INT32_MIN && intVal <= INT32_MAX) {
    return 'int';
  }
  if (intVal >= INT64_MIN && intVal <= INT64_MAX) {
    return 'long';
  }
  return 'decimal';
}

function isNumericPrimitive(name: PrimitiveType): boolean {
  return name === 'int' || name === 'long' || name === 'decimal';
}

function isStringDerivedPrimitive(name: PrimitiveType): boolean {
  return (
    name === 'string' ||
    name === 'Guid' ||
    name === 'DateTime' ||
    name === 'DateTimeOffset'
  );
}

function mergePrimitives(a: PrimitiveType, b: PrimitiveType): PrimitiveType {
  if (a === b) {
    return a;
  }

  if (a === 'object' || b === 'object') {
    return 'object';
  }

  if (isNumericPrimitive(a) && isNumericPrimitive(b)) {
    if (a === 'decimal' || b === 'decimal') {
      return 'decimal';
    }
    return 'long';
  }

  if (isStringDerivedPrimitive(a) && isStringDerivedPrimitive(b)) {
    if (
      (a === 'DateTime' && b === 'DateTimeOffset') ||
      (a === 'DateTimeOffset' && b === 'DateTime')
    ) {
      return 'DateTimeOffset';
    }
    return 'string';
  }

  return 'object';
}

function mergeShapes(a: DraftShape, b: DraftShape): DraftShape {
  const totalSamples = a.sampleCount + b.sampleCount;
  const propMap = new Map<string, DraftProperty>();
  const orderedKeys: string[] = [];

  for (const prop of a.properties) {
    propMap.set(prop.jsonKey, {
      jsonKey: prop.jsonKey,
      usage: prop.usage,
      presentCount: prop.presentCount,
      nullCount: prop.nullCount,
    });
    orderedKeys.push(prop.jsonKey);
  }

  for (const propB of b.properties) {
    const existing = propMap.get(propB.jsonKey);
    if (existing) {
      existing.usage = mergeUsages(existing.usage, propB.usage);
      existing.presentCount += propB.presentCount;
      existing.nullCount += propB.nullCount;
    } else {
      propMap.set(propB.jsonKey, {
        jsonKey: propB.jsonKey,
        usage: {
          type: propB.usage.type,
          nullable: true,
        },
        presentCount: propB.presentCount,
        nullCount: propB.nullCount,
      });
      orderedKeys.push(propB.jsonKey);
    }
  }

  const properties: DraftProperty[] = orderedKeys.map((key) => {
    const prop = propMap.get(key)!;
    if (prop.presentCount < totalSamples) {
      return {
        ...prop,
        usage: { ...prop.usage, nullable: true },
      };
    }
    return prop;
  });

  return {
    hintName: a.hintName,
    fromArray: a.fromArray || b.fromArray,
    sampleCount: totalSamples,
    properties,
  };
}

function mergeUsages(a: DraftUsage, b: DraftUsage): DraftUsage {
  const nullable = a.nullable || b.nullable;

  if (a.type.kind === 'null' && b.type.kind === 'null') {
    return { type: { kind: 'null' }, nullable: true };
  }
  if (a.type.kind === 'null') {
    return { type: b.type, nullable: true };
  }
  if (b.type.kind === 'null') {
    return { type: a.type, nullable: true };
  }

  if (a.type.kind === 'primitive' && b.type.kind === 'primitive') {
    return {
      type: {
        kind: 'primitive',
        name: mergePrimitives(a.type.name, b.type.name),
      },
      nullable,
    };
  }

  if (a.type.kind === 'object' && b.type.kind === 'object') {
    return {
      type: {
        kind: 'object',
        shape: mergeShapes(a.type.shape, b.type.shape),
      },
      nullable,
    };
  }

  if (a.type.kind === 'array' && b.type.kind === 'array') {
    if (a.type.isEmpty && b.type.isEmpty) {
      return {
        type: {
          kind: 'array',
          element: { type: { kind: 'primitive', name: 'object' }, nullable: false },
          isEmpty: true,
        },
        nullable,
      };
    }
    if (a.type.isEmpty) {
      return { type: b.type, nullable };
    }
    if (b.type.isEmpty) {
      return { type: a.type, nullable };
    }
    return {
      type: {
        kind: 'array',
        element: mergeUsages(a.type.element, b.type.element),
        isEmpty: false,
      },
      nullable,
    };
  }

  return {
    type: { kind: 'primitive', name: 'object' },
    nullable,
  };
}

function inferDraft(
  value: JsonValue,
  hintName: string,
  fromArray: boolean,
  detectGuidAndDateTime: boolean
): DraftUsage {
  switch (value.kind) {
    case 'null':
      return { type: { kind: 'null' }, nullable: true };

    case 'boolean':
      return { type: { kind: 'primitive', name: 'bool' }, nullable: false };

    case 'number':
      return {
        type: { kind: 'primitive', name: inferNumberType(value.raw) },
        nullable: false,
      };

    case 'string':
      return {
        type: {
          kind: 'primitive',
          name: detectStringType(value.value, detectGuidAndDateTime),
        },
        nullable: false,
      };

    case 'array': {
      if (value.elements.length === 0) {
        return {
          type: {
            kind: 'array',
            element: { type: { kind: 'primitive', name: 'object' }, nullable: false },
            isEmpty: true,
          },
          nullable: false,
        };
      }

      let mergedElement = inferDraft(
        value.elements[0]!,
        hintName,
        true,
        detectGuidAndDateTime
      );
      for (let i = 1; i < value.elements.length; i++) {
        const nextElement = inferDraft(
          value.elements[i]!,
          hintName,
          true,
          detectGuidAndDateTime
        );
        mergedElement = mergeUsages(mergedElement, nextElement);
      }

      return {
        type: {
          kind: 'array',
          element: mergedElement,
          isEmpty: false,
        },
        nullable: false,
      };
    }

    case 'object': {
      const propMap = new Map<string, DraftProperty>();
      const orderedKeys: string[] = [];

      for (const prop of value.properties) {
        const usage = inferDraft(
          prop.value,
          prop.key,
          false,
          detectGuidAndDateTime
        );
        const isNull = prop.value.kind === 'null';
        const existing = propMap.get(prop.key);
        if (existing) {
          existing.usage = mergeUsages(existing.usage, usage);
          if (isNull) {
            existing.nullCount += 1;
          }
        } else {
          propMap.set(prop.key, {
            jsonKey: prop.key,
            usage,
            presentCount: 1,
            nullCount: isNull ? 1 : 0,
          });
          orderedKeys.push(prop.key);
        }
      }

      const shape: DraftShape = {
        hintName,
        fromArray,
        sampleCount: 1,
        properties: orderedKeys.map((k) => propMap.get(k)!),
      };

      return {
        type: { kind: 'object', shape },
        nullable: false,
      };
    }
  }
}

function finalizeModel(rootDraft: DraftUsage): TypeModel {
  const shapes: ObjectShape[] = [];
  let nextId = 0;

  function finalizeUsage(draft: DraftUsage): TypeUsage {
    if (draft.type.kind === 'null') {
      return {
        type: { kind: 'primitive', name: 'string' },
        nullable: true,
        inferredFromNull: true,
      };
    }

    if (draft.type.kind === 'primitive') {
      return {
        type: { kind: 'primitive', name: draft.type.name },
        nullable: draft.nullable,
      };
    }

    if (draft.type.kind === 'array') {
      return {
        type: {
          kind: 'array',
          element: finalizeUsage(draft.type.element),
        },
        nullable: draft.nullable,
      };
    }

    // Object shape: reserve spot in pre-order so parent appears before children
    const draftShape = draft.type.shape;
    const id = `shape_${nextId++}`;
    const shapeIndex = shapes.length;
    const finalizedShape: ObjectShape = {
      id,
      hintName: draftShape.hintName,
      fromArray: draftShape.fromArray,
      sampleCount: draftShape.sampleCount,
      properties: [],
    };
    shapes.push(finalizedShape);

    finalizedShape.properties = draftShape.properties.map((prop) => ({
      jsonKey: prop.jsonKey,
      usage: finalizeUsage(prop.usage),
      presentCount: prop.presentCount,
      sampleCount: draftShape.sampleCount,
      nullCount: prop.nullCount,
    }));
    shapes[shapeIndex] = finalizedShape;

    return {
      type: { kind: 'object', shapeId: id },
      nullable: draft.nullable,
    };
  }

  const root = finalizeUsage(rootDraft);
  return { root, shapes };
}

/**
 * Infers a C# type model from a parsed JSON value tree.
 */
export function infer(value: JsonValue, options: InferOptions = {}): TypeModel {
  const detectGuidAndDateTime = options.detectGuidAndDateTime ?? true;
  const rootDraft = inferDraft(value, 'Root', false, detectGuidAndDateTime);
  return finalizeModel(rootDraft);
}
