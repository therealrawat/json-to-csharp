import { useMemo } from 'react';
import type {
  InferredProperty,
  PrimitiveType,
  TypeModel,
  TypeUsage,
} from '../core/infer';
import { assignClassNames } from '../core/naming';

export interface InferencePanelProps {
  model: TypeModel | null;
  rootClassName: string;
  nullableReferenceTypes: boolean;
}

interface DecisionCard {
  id: string;
  badge: string;
  keyName: string;
  description: string;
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

function isValueTypeUsage(usage: TypeUsage): boolean {
  return usage.type.kind === 'primitive' && VALUE_TYPES.has(usage.type.name);
}

function isEmittedNullable(
  usage: TypeUsage,
  nullableReferenceTypes: boolean
): boolean {
  return usage.nullable && (isValueTypeUsage(usage) || nullableReferenceTypes);
}

function formatBadgeType(
  usage: TypeUsage,
  classNames: ReadonlyMap<string, string>,
  nullableReferenceTypes: boolean
): string {
  let base: string;
  if (usage.type.kind === 'primitive') {
    base = usage.type.name;
  } else if (usage.type.kind === 'object') {
    base = classNames.get(usage.type.shapeId) ?? 'object';
  } else {
    base = `List<${formatBadgeType(
      usage.type.element,
      classNames,
      nullableReferenceTypes
    )}>`;
  }
  return isEmittedNullable(usage, nullableReferenceTypes) ? `${base}?` : base;
}

function collectDecisions(
  model: TypeModel,
  rootClassName: string,
  nullableReferenceTypes: boolean
): DecisionCard[] {
  const classNames = assignClassNames(model.shapes, rootClassName || 'Root');
  const shapeById = new Map(model.shapes.map((s) => [s.id, s]));
  const cards: DecisionCard[] = [];

  const allProps: Array<{ prop: InferredProperty; shapeId: string }> = [];
  for (const shape of model.shapes) {
    for (const prop of shape.properties) {
      allProps.push({ prop, shapeId: shape.id });
    }
  }

  // 1. Guid detection
  const guidProp = allProps.find(
    ({ prop }) =>
      prop.usage.type.kind === 'primitive' && prop.usage.type.name === 'Guid'
  );
  if (guidProp) {
    cards.push({
      id: `guid-${guidProp.shapeId}-${guidProp.prop.jsonKey}`,
      badge: formatBadgeType(
        guidProp.prop.usage,
        classNames,
        nullableReferenceTypes
      ),
      keyName: guidProp.prop.jsonKey,
      description: 'matches the UUID format, so it is a Guid instead of a string.',
    });
  }

  // 2. DateTime / DateTimeOffset detection
  const dateProp = allProps.find(
    ({ prop }) =>
      prop.usage.type.kind === 'primitive' &&
      (prop.usage.type.name === 'DateTime' ||
        prop.usage.type.name === 'DateTimeOffset')
  );
  if (dateProp && dateProp.prop.usage.type.kind === 'primitive') {
    const typeName = dateProp.prop.usage.type.name;
    cards.push({
      id: `date-${dateProp.shapeId}-${dateProp.prop.jsonKey}`,
      badge: formatBadgeType(
        dateProp.prop.usage,
        classNames,
        nullableReferenceTypes
      ),
      keyName: dateProp.prop.jsonKey,
      description:
        typeName === 'DateTimeOffset'
          ? 'is an ISO 8601 timestamp with a non-zero offset.'
          : 'is an ISO 8601 timestamp.',
    });
  }

  // 3. decimal precision (prefer item/nested or first decimal property)
  const decimalProps = allProps.filter(
    ({ prop }) =>
      prop.usage.type.kind === 'primitive' && prop.usage.type.name === 'decimal'
  );
  const pickedDecimal =
    decimalProps.length > 1 ? decimalProps[decimalProps.length - 1] : decimalProps[0];
  if (pickedDecimal) {
    cards.push({
      id: `decimal-${pickedDecimal.shapeId}-${pickedDecimal.prop.jsonKey}`,
      badge: formatBadgeType(
        pickedDecimal.prop.usage,
        classNames,
        nullableReferenceTypes
      ),
      keyName: pickedDecimal.prop.jsonKey,
      description: 'has fractional or wide numeric values, so it is decimal and not double.',
    });
  }

  // 4. Missing key in merged array items
  const missingProp = allProps.find(
    ({ prop }) =>
      prop.sampleCount > 1 && prop.presentCount < prop.sampleCount
  );
  if (missingProp) {
    const missingCount =
      missingProp.prop.sampleCount - missingProp.prop.presentCount;
    cards.push({
      id: `missing-${missingProp.shapeId}-${missingProp.prop.jsonKey}`,
      badge: formatBadgeType(
        missingProp.prop.usage,
        classNames,
        nullableReferenceTypes
      ),
      keyName: missingProp.prop.jsonKey,
      description: `is missing from ${missingCount} of ${missingProp.prop.sampleCount} items, so it is nullable.`,
    });
  }

  // 5. All-null field
  const nullProp = allProps.find(({ prop }) => prop.usage.inferredFromNull);
  if (nullProp) {
    cards.push({
      id: `null-${nullProp.shapeId}-${nullProp.prop.jsonKey}`,
      badge: formatBadgeType(
        nullProp.prop.usage,
        classNames,
        nullableReferenceTypes
      ),
      keyName: nullProp.prop.jsonKey,
      description:
        'is null in your sample. It is marked nullable and assumed to be a string.',
    });
  }

  // 6. Array of objects merged into a single class
  const objArrayProp = allProps.find(
    ({ prop }) =>
      prop.usage.type.kind === 'array' &&
      prop.usage.type.element.type.kind === 'object'
  );
  if (objArrayProp && objArrayProp.prop.usage.type.kind === 'array') {
    const elem = objArrayProp.prop.usage.type.element;
    if (elem.type.kind === 'object') {
      const elemShape = shapeById.get(elem.type.shapeId);
      const elemClass = classNames.get(elem.type.shapeId) ?? 'Item';
      const count = elemShape?.sampleCount ?? 1;
      cards.push({
        id: `array-${objArrayProp.shapeId}-${objArrayProp.prop.jsonKey}`,
        badge: formatBadgeType(
          objArrayProp.prop.usage,
          classNames,
          nullableReferenceTypes
        ),
        keyName: objArrayProp.prop.jsonKey,
        description:
          count > 1
            ? `is an array of objects. All ${count} elements were merged into a single ${elemClass} class.`
            : `is an array of objects mapped to a ${elemClass} class.`,
      });
    }
  }

  // 7. Mixed / empty array fallback to List<object>
  if (cards.length < 6) {
    const fallbackArray = allProps.find(
      ({ prop }) =>
        prop.usage.type.kind === 'array' &&
        prop.usage.type.element.type.kind === 'primitive' &&
        prop.usage.type.element.type.name === 'object'
    );
    if (fallbackArray) {
      cards.push({
        id: `objarr-${fallbackArray.shapeId}-${fallbackArray.prop.jsonKey}`,
        badge: 'List<object>',
        keyName: fallbackArray.prop.jsonKey,
        description:
          'is an empty or mixed-type array, so its element type falls back to object.',
      });
    }
  }

  // 8. Int64 (long) detection
  if (cards.length < 6) {
    const longProp = allProps.find(
      ({ prop }) =>
        prop.usage.type.kind === 'primitive' && prop.usage.type.name === 'long'
    );
    if (longProp) {
      cards.push({
        id: `long-${longProp.shapeId}-${longProp.prop.jsonKey}`,
        badge: formatBadgeType(
          longProp.prop.usage,
          classNames,
          nullableReferenceTypes
        ),
        keyName: longProp.prop.jsonKey,
        description: 'exceeds 32-bit integer range, so it uses long.',
      });
    }
  }

  return cards.slice(0, 6);
}

export function InferencePanel({
  model,
  rootClassName,
  nullableReferenceTypes,
}: InferencePanelProps) {
  const stats = useMemo(() => {
    if (!model) {
      return { classes: 0, properties: 0, nullable: 0 };
    }
    let properties = 0;
    let nullable = 0;
    for (const shape of model.shapes) {
      for (const prop of shape.properties) {
        properties++;
        if (isEmittedNullable(prop.usage, nullableReferenceTypes)) {
          nullable++;
        }
      }
    }
    return {
      classes: model.shapes.length,
      properties,
      nullable,
    };
  }, [model, nullableReferenceTypes]);

  const decisions = useMemo(() => {
    if (!model) return [];
    return collectDecisions(model, rootClassName, nullableReferenceTypes);
  }, [model, rootClassName, nullableReferenceTypes]);

  if (!model || (stats.classes === 0 && decisions.length === 0)) {
    return null;
  }

  return (
    <section
      className="inference-section"
      aria-label="What the generator decided"
    >
      <div className="inference-header">
        <h2 className="inference-title">What the generator decided</h2>
        <span className="inference-stats">
          {stats.classes} {stats.classes === 1 ? 'class' : 'classes'} ·{' '}
          {stats.properties}{' '}
          {stats.properties === 1 ? 'property' : 'properties'} ·{' '}
          {stats.nullable} nullable
        </span>
      </div>

      {decisions.length > 0 && (
        <div className="inference-grid">
          {decisions.map((card) => (
            <article key={card.id} className="decision-card">
              <span className="decision-badge">{card.badge}</span>
              <p className="decision-text">
                <strong>{card.keyName}</strong> {card.description}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
