import { describe, expect, it } from 'vitest';
import {
  assignClassNames,
  assignPropertyNames,
  sanitizeIdentifier,
  singularizeWord,
  toClassName,
  toPascalCase,
  toPropertyIdentifier,
  validateRootClassName,
} from '../src/core/naming';
import type { ObjectShape } from '../src/core/infer';

describe('naming', () => {
  it('converts keys to PascalCase across _, -, spaces, and camelCase boundaries', () => {
    expect(toPascalCase('created_at')).toBe('CreatedAt');
    expect(toPascalCase('order_id')).toBe('OrderId');
    expect(toPascalCase('firstName')).toBe('FirstName');
    expect(toPascalCase('user-profile-url')).toBe('UserProfileUrl');
    expect(toPascalCase('shipping address')).toBe('ShippingAddress');
    expect(toPascalCase('XMLParser')).toBe('XmlParser');
    expect(toPascalCase('v2ApiKey')).toBe('V2ApiKey');
  });

  it('prefixes digit-leading identifiers with _ and C# keywords with @', () => {
    expect(toPascalCase('2fa_enabled')).toBe('_2faEnabled');
    expect(toPascalCase('123')).toBe('_123');
    expect(sanitizeIdentifier('class')).toBe('@class');
    expect(toPropertyIdentifier('class')).toBe('@Class');
    expect(toPropertyIdentifier('event')).toBe('@Event');
    expect(toPropertyIdentifier('namespace')).toBe('@Namespace');
    expect(toPropertyIdentifier('default')).toBe('@Default');
    expect(toPropertyIdentifier('int')).toBe('@Int');
  });

  it('singularizes array property names without mangling non-plural s-endings', () => {
    expect(singularizeWord('items')).toBe('item');
    expect(singularizeWord('categories')).toBe('category');
    expect(singularizeWord('addresses')).toBe('address');
    expect(singularizeWord('statuses')).toBe('status');
    expect(singularizeWord('boxes')).toBe('box');
    expect(singularizeWord('keys')).toBe('key');
    expect(singularizeWord('status')).toBe('status');
    expect(singularizeWord('address')).toBe('address');
    expect(singularizeWord('people')).toBe('person');

    expect(toClassName('items', true)).toBe('Item');
    expect(toClassName('order_items', true)).toBe('OrderItem');
    expect(toClassName('customer', false)).toBe('Customer');
  });

  it('resolves property key collisions with numeric suffixes', () => {
    expect(assignPropertyNames(['user_name', 'userName', 'User-Name'])).toEqual([
      'UserName',
      'UserName2',
      'UserName3',
    ]);

    expect(assignPropertyNames(['name', 'name2', 'Name'])).toEqual([
      'Name',
      'Name2',
      'Name3',
    ]);

    expect(assignPropertyNames(['class', 'Class'])).toEqual([
      '@Class',
      'Class2',
    ]);
  });

  it('resolves class name collisions with numeric suffixes', () => {
    const shapes: ObjectShape[] = [
      { id: 'shape_0', hintName: 'Root', fromArray: false, sampleCount: 1, properties: [] },
      { id: 'shape_1', hintName: 'item', fromArray: false, sampleCount: 1, properties: [] },
      { id: 'shape_2', hintName: 'items', fromArray: true, sampleCount: 1, properties: [] },
      { id: 'shape_3', hintName: 'order_response', fromArray: false, sampleCount: 1, properties: [] },
    ];

    const names = assignClassNames(shapes, 'OrderResponse');
    expect(names.get('shape_0')).toBe('OrderResponse');
    expect(names.get('shape_1')).toBe('Item');
    expect(names.get('shape_2')).toBe('Item2');
    expect(names.get('shape_3')).toBe('OrderResponse2');
  });

  it('validates root class names', () => {
    expect(validateRootClassName('OrderResponse')).toBeNull();
    expect(validateRootClassName('_MyModel2')).toBeNull();
    expect(validateRootClassName('@class')).toBeNull();

    expect(validateRootClassName('')).not.toBeNull();
    expect(validateRootClassName('123Order')).not.toBeNull();
    expect(validateRootClassName('Order Response')).not.toBeNull();
    expect(validateRootClassName('Order-Response')).not.toBeNull();
    expect(validateRootClassName('class')).not.toBeNull();
  });
});
