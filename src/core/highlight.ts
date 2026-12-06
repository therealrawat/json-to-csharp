export type TokenKind =
  | 'key'
  | 'string'
  | 'number'
  | 'boolean'
  | 'null'
  | 'keyword'
  | 'type'
  | 'attribute'
  | 'comment'
  | 'punctuation'
  | 'plain';

export interface HighlightToken {
  kind: TokenKind;
  text: string;
}

const CSHARP_HIGHLIGHT_KEYWORDS = new Set([
  'using',
  'public',
  'private',
  'protected',
  'internal',
  'class',
  'record',
  'struct',
  'interface',
  'required',
  'get',
  'init',
  'set',
  'namespace',
  'new',
  'null',
  'true',
  'false',
]);

const CSHARP_BUILTIN_TYPES = new Set([
  'string',
  'int',
  'long',
  'decimal',
  'bool',
  'object',
  'void',
  'Guid',
  'DateTime',
  'DateTimeOffset',
  'List',
]);

/**
 * Tokenizes JSON text into syntax-highlighting tokens.
 * Distinguishes object property keys from string values.
 */
export function highlightJson(text: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  const len = text.length;
  let i = 0;

  while (i < len) {
    const ch = text.charAt(i);

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      const start = i;
      while (i < len) {
        const c = text.charAt(i);
        if (c !== ' ' && c !== '\t' && c !== '\n' && c !== '\r') break;
        i++;
      }
      tokens.push({ kind: 'plain', text: text.slice(start, i) });
      continue;
    }

    // String (either key or string literal)
    if (ch === '"') {
      const start = i;
      i++;
      while (i < len) {
        const c = text.charAt(i);
        if (c === '\\') {
          i += 2;
          continue;
        }
        if (c === '"') {
          i++;
          break;
        }
        if (c === '\n' || c === '\r') {
          break;
        }
        i++;
      }
      const rawStr = text.slice(start, i);

      // Look ahead past horizontal whitespace to see if followed by ':'
      let j = i;
      while (j < len && (text.charAt(j) === ' ' || text.charAt(j) === '\t')) {
        j++;
      }
      const isKey = j < len && text.charAt(j) === ':';
      tokens.push({ kind: isKey ? 'key' : 'string', text: rawStr });
      continue;
    }

    // Number
    if (ch === '-' || (ch >= '0' && ch <= '9')) {
      const start = i;
      if (ch === '-') i++;
      while (i < len) {
        const c = text.charAt(i);
        if (
          (c >= '0' && c <= '9') ||
          c === '.' ||
          c === 'e' ||
          c === 'E' ||
          c === '+' ||
          c === '-'
        ) {
          i++;
        } else {
          break;
        }
      }
      tokens.push({ kind: 'number', text: text.slice(start, i) });
      continue;
    }

    // Keywords: true, false, null
    if (text.startsWith('true', i) && !isAlphaNum(text.charAt(i + 4))) {
      tokens.push({ kind: 'keyword', text: 'true' });
      i += 4;
      continue;
    }
    if (text.startsWith('false', i) && !isAlphaNum(text.charAt(i + 5))) {
      tokens.push({ kind: 'keyword', text: 'false' });
      i += 5;
      continue;
    }
    if (text.startsWith('null', i) && !isAlphaNum(text.charAt(i + 4))) {
      tokens.push({ kind: 'null', text: 'null' });
      i += 4;
      continue;
    }

    // Punctuation
    if ('{}[],:'.includes(ch)) {
      tokens.push({ kind: 'punctuation', text: ch });
      i++;
      continue;
    }

    // Fallback (invalid characters)
    tokens.push({ kind: 'plain', text: ch });
    i++;
  }

  return tokens;
}

function isAlphaNum(ch: string): boolean {
  return (
    (ch >= 'a' && ch <= 'z') ||
    (ch >= 'A' && ch <= 'Z') ||
    (ch >= '0' && ch <= '9') ||
    ch === '_'
  );
}

function isIdentStart(ch: string): boolean {
  return (
    (ch >= 'a' && ch <= 'z') ||
    (ch >= 'A' && ch <= 'Z') ||
    ch === '_' ||
    ch === '@'
  );
}

/**
 * Tokenizes generated C# code into syntax-highlighting tokens.
 */
export function highlightCSharp(text: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  const len = text.length;
  let i = 0;

  let expectTypeDeclName = false;

  while (i < len) {
    const ch = text.charAt(i);

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      const start = i;
      while (i < len) {
        const c = text.charAt(i);
        if (c !== ' ' && c !== '\t' && c !== '\n' && c !== '\r') break;
        i++;
      }
      tokens.push({ kind: 'plain', text: text.slice(start, i) });
      continue;
    }

    // Line comment
    if (ch === '/' && text.charAt(i + 1) === '/') {
      const start = i;
      while (i < len && text.charAt(i) !== '\n') {
        i++;
      }
      tokens.push({ kind: 'comment', text: text.slice(start, i) });
      continue;
    }

    // String literal
    if (ch === '"') {
      const start = i;
      i++;
      while (i < len) {
        const c = text.charAt(i);
        if (c === '\\') {
          i += 2;
          continue;
        }
        if (c === '"') {
          i++;
          break;
        }
        i++;
      }
      tokens.push({ kind: 'string', text: text.slice(start, i) });
      continue;
    }

    // Identifier or keyword
    if (isIdentStart(ch)) {
      const start = i;
      i++;
      while (i < len && isAlphaNum(text.charAt(i))) {
        i++;
      }
      const word = text.slice(start, i);

      if (expectTypeDeclName) {
        expectTypeDeclName = false;
        tokens.push({ kind: 'type', text: word });
        continue;
      }

      if (CSHARP_HIGHLIGHT_KEYWORDS.has(word)) {
        tokens.push({ kind: 'keyword', text: word });
        if (word === 'class' || word === 'record' || word === 'struct') {
          expectTypeDeclName = true;
        }
        continue;
      }

      if (word === 'JsonPropertyName' || word === 'JsonProperty') {
        tokens.push({ kind: 'attribute', text: word });
        continue;
      }

      if (CSHARP_BUILTIN_TYPES.has(word)) {
        tokens.push({ kind: 'type', text: word });
        continue;
      }

      // Heuristic: PascalCase identifier followed by property name or '>' in generics is a custom type
      let j = i;
      while (j < len && (text.charAt(j) === ' ' || text.charAt(j) === '\t')) {
        j++;
      }
      const nextCh = text.charAt(j);
      if (
        nextCh === '>' ||
        (nextCh === '?' &&
          (text.charAt(j + 1) === '>' || text.charAt(j + 1) === ' '))
      ) {
        tokens.push({ kind: 'type', text: word });
        continue;
      }

      // Check if followed by an identifier (e.g. `Customer Customer`)
      if (isIdentStart(nextCh)) {
        tokens.push({ kind: 'type', text: word });
        continue;
      }

      tokens.push({ kind: 'plain', text: word });
      continue;
    }

    // Punctuation
    if ('{}[]()<>;,.?'.includes(ch)) {
      tokens.push({ kind: 'punctuation', text: ch });
      i++;
      continue;
    }

    tokens.push({ kind: 'plain', text: ch });
    i++;
  }

  return tokens;
}
