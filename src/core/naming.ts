import type { ObjectShape } from './infer';

export const CSHARP_KEYWORDS: ReadonlySet<string> = new Set([
  'abstract',
  'as',
  'base',
  'bool',
  'break',
  'byte',
  'case',
  'catch',
  'char',
  'checked',
  'class',
  'const',
  'continue',
  'decimal',
  'default',
  'delegate',
  'do',
  'double',
  'else',
  'enum',
  'event',
  'explicit',
  'extern',
  'false',
  'finally',
  'fixed',
  'float',
  'for',
  'foreach',
  'goto',
  'if',
  'implicit',
  'in',
  'int',
  'interface',
  'internal',
  'is',
  'lock',
  'long',
  'namespace',
  'new',
  'null',
  'object',
  'operator',
  'out',
  'override',
  'params',
  'private',
  'protected',
  'public',
  'readonly',
  'ref',
  'return',
  'sbyte',
  'sealed',
  'short',
  'sizeof',
  'stackalloc',
  'static',
  'string',
  'struct',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'uint',
  'ulong',
  'unchecked',
  'unsafe',
  'ushort',
  'using',
  'virtual',
  'void',
  'volatile',
  'while',
]);

const IRREGULAR_SINGULARS: Record<string, string> = {
  children: 'child',
  people: 'person',
  men: 'man',
  women: 'woman',
};

const VALID_IDENTIFIER_REGEX = /^@?[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Splits a raw JSON key or name into alphanumeric word tokens on `_`, `-`, spaces,
 * punctuation, and camelCase/acronym boundaries.
 */
export function splitWords(raw: string): string[] {
  const chunks = raw
    .split(/[^a-zA-Z0-9]+/)
    .filter((chunk) => chunk.length > 0);

  const words: string[] = [];
  for (const chunk of chunks) {
    // Insert boundaries before:
    // 1. Uppercase letter preceded by lowercase/digit: fooBar -> foo, Bar; v2Api -> v2, Api
    // 2. Uppercase letter followed by lowercase and preceded by uppercase: XMLParser -> XML, Parser
    const spaced = chunk
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
    for (const part of spaced.split(' ')) {
      if (part.length > 0) {
        words.push(part);
      }
    }
  }

  return words;
}

function capitalizeWord(word: string): string {
  if (word.length === 0) return '';
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * Singularizes an English plural word for array-element class naming.
 */
export function singularizeWord(word: string): string {
  if (word.length <= 1) {
    return word;
  }

  const lower = word.toLowerCase();
  const irregular = IRREGULAR_SINGULARS[lower];
  if (irregular !== undefined) {
    return irregular;
  }

  // Words that naturally end in ss, us, is (e.g. address, status, basis, bus)
  if (
    lower.endsWith('ss') ||
    lower.endsWith('us') ||
    lower.endsWith('is') ||
    !lower.endsWith('s')
  ) {
    return word;
  }

  if (lower.length > 3 && lower.endsWith('ies') && !/[aeiou]ies$/.test(lower)) {
    return word.slice(0, -3) + 'y';
  }

  if (
    lower.endsWith('sses') ||
    lower.endsWith('xes') ||
    lower.endsWith('ches') ||
    lower.endsWith('shes') ||
    lower.endsWith('zes') ||
    lower.endsWith('uses')
  ) {
    return word.slice(0, -2);
  }

  return word.slice(0, -1);
}

/**
 * Prefixes C# keywords with `@` and digit-leading identifiers with `_`.
 */
export function sanitizeIdentifier(identifier: string): string {
  let result = identifier.length > 0 ? identifier : 'Property';

  if (/^[0-9]/.test(result)) {
    result = '_' + result;
  }

  if (CSHARP_KEYWORDS.has(result)) {
    result = '@' + result;
  }

  return result;
}

/**
 * Converts a JSON key to a valid PascalCase C# identifier.
 * Preserves `@` escaping for keywords and `_` prefix for digit-leading names.
 */
export function toPascalCase(key: string): string {
  const words = splitWords(key);
  if (words.length === 0) {
    return 'Property';
  }
  const combined = words.map(capitalizeWord).join('');
  return sanitizeIdentifier(combined);
}

/**
 * Converts a JSON property key to a C# property name, prefixing C# keywords
 * when the raw key itself is a reserved keyword or resolving collisions.
 */
export function toPropertyIdentifier(key: string): string {
  const trimmed = key.trim();
  if (CSHARP_KEYWORDS.has(trimmed)) {
    return '@' + capitalizeWord(trimmed);
  }
  return toPascalCase(key);
}

/**
 * Derives a base C# class/record name from an ObjectShape.
 */
export function toClassName(hintName: string, fromArray: boolean): string {
  const words = splitWords(hintName);
  if (words.length === 0) {
    return 'Item';
  }

  if (fromArray) {
    const lastIdx = words.length - 1;
    words[lastIdx] = singularizeWord(words[lastIdx]!);
  }

  const combined = words.map(capitalizeWord).join('');
  return sanitizeIdentifier(combined);
}

/**
 * Validates the user-provided "Root class" identifier.
 * Returns an inline error message or `null` if valid.
 */
export function validateRootClassName(name: string): string | null {
  if (name.length === 0) {
    return 'Root class name is required.';
  }
  if (!VALID_IDENTIFIER_REGEX.test(name)) {
    return 'Root class must start with a letter or _ and contain only letters, digits, or _.';
  }
  if (!name.startsWith('@') && CSHARP_KEYWORDS.has(name)) {
    return `'${name}' is a C# keyword. Use @${name} or choose another name.`;
  }
  return null;
}

function canonicalIdentifier(identifier: string): string {
  return identifier.startsWith('@') ? identifier.slice(1) : identifier;
}

/**
 * Resolves unique property names within an object shape (Name, Name2, ...).
 */
export function assignPropertyNames(jsonKeys: readonly string[]): string[] {
  const used = new Set<string>();
  return jsonKeys.map((key) => {
    const base = toPropertyIdentifier(key);
    let candidate = base;
    let suffix = 2;
    while (used.has(canonicalIdentifier(candidate))) {
      candidate = `${canonicalIdentifier(base)}${suffix}`;
      suffix++;
    }
    used.add(canonicalIdentifier(candidate));
    return candidate;
  });
}

/**
 * Resolves unique C# class/record names for all ObjectShapes in a TypeModel.
 * The first shape (root) receives `rootClassName`; nested shapes use their
 * property hint (singularized if from an array) with numeric suffix on collision.
 */
export function assignClassNames(
  shapes: readonly ObjectShape[],
  rootClassName: string
): Map<string, string> {
  const result = new Map<string, string>();
  const used = new Set<string>();

  shapes.forEach((shape, index) => {
    const base =
      index === 0
        ? sanitizeIdentifier(rootClassName)
        : toClassName(shape.hintName, shape.fromArray);

    let candidate = base;
    let suffix = 2;
    while (used.has(canonicalIdentifier(candidate))) {
      candidate = `${canonicalIdentifier(base)}${suffix}`;
      suffix++;
    }

    used.add(canonicalIdentifier(candidate));
    result.set(shape.id, candidate);
  });

  return result;
}
