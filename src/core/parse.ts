export interface JsonProperty {
  key: string;
  value: JsonValue;
}

export type JsonValue =
  | { kind: 'null' }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'number'; raw: string; value: number }
  | { kind: 'string'; value: string }
  | { kind: 'array'; elements: JsonValue[] }
  | { kind: 'object'; properties: JsonProperty[] };

export interface ParseError {
  message: string;
  line: number;
  column: number;
  offset: number;
}

export type ParseResult =
  | { ok: true; value: JsonValue }
  | { ok: false; error: ParseError };

type StackFrame =
  | { kind: 'array'; elements: JsonValue[] }
  | { kind: 'object'; properties: JsonProperty[]; pendingKey: string | null };

type ParserState = 'value' | 'object-key' | 'after-value';

const ESCAPE_MAP: Record<number, string> = {
  34: '"',  // "
  92: '\\', // \
  47: '/',  // /
  98: '\b', // b
  102: '\f', // f
  110: '\n', // n
  114: '\r', // r
  116: '\t', // t
};

function isDigit(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isHexDigit(code: number): boolean {
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 70) ||
    (code >= 97 && code <= 102)
  );
}

function formatChar(code: number): string {
  if (code < 0x20) {
    return `0x${code.toString(16).padStart(2, '0')}`;
  }
  return `'${String.fromCharCode(code)}'`;
}

/**
 * Parses JSON text into a value tree while preserving raw number literals
 * (e.g. `550.00` vs `550`, `100.0` vs `100`) and reporting 1-based line/column errors.
 */
export function parse(input: string): ParseResult {
  const len = input.length;
  let offset = 0;
  let line = 1;
  let column = 1;

  function makeError(message: string): ParseError {
    return { message, line, column, offset };
  }

  function skipWhitespace(): void {
    while (offset < len) {
      const code = input.charCodeAt(offset);
      if (code === 32 || code === 9) {
        offset++;
        column++;
      } else if (code === 10) {
        offset++;
        line++;
        column = 1;
      } else if (code === 13) {
        offset++;
        if (offset < len && input.charCodeAt(offset) === 10) {
          offset++;
        }
        line++;
        column = 1;
      } else {
        break;
      }
    }
  }

  function parseString(): string | ParseError {
    // Caller ensures input[offset] === '"'
    offset++;
    column++;

    let result = '';
    let chunkStart = offset;

    while (offset < len) {
      const code = input.charCodeAt(offset);

      if (code === 34) {
        result += input.slice(chunkStart, offset);
        offset++;
        column++;
        return result;
      }

      if (code === 92) {
        result += input.slice(chunkStart, offset);
        offset++;
        column++;

        if (offset >= len) {
          return makeError('Unterminated escape sequence in string');
        }

        const esc = input.charCodeAt(offset);
        const mapped = ESCAPE_MAP[esc];
        if (mapped !== undefined) {
          result += mapped;
          offset++;
          column++;
        } else if (esc === 117) {
          // \uXXXX
          offset++;
          column++;
          let codeUnit = 0;
          for (let i = 0; i < 4; i++) {
            if (offset >= len) {
              return makeError('Incomplete Unicode escape sequence in string');
            }
            const hexCode = input.charCodeAt(offset);
            if (!isHexDigit(hexCode)) {
              return makeError(
                `Invalid hexadecimal digit ${formatChar(hexCode)} in Unicode escape sequence`
              );
            }
            codeUnit = (codeUnit << 4) | parseInt(input.charAt(offset), 16);
            offset++;
            column++;
          }
          result += String.fromCharCode(codeUnit);
        } else {
          return makeError(`Invalid escape sequence '\\${String.fromCharCode(esc)}' in string`);
        }

        chunkStart = offset;
        continue;
      }

      if (code < 0x20) {
        return makeError(
          `Unescaped control character (${formatChar(code)}) in string`
        );
      }

      offset++;
      column++;
    }

    return makeError('Unterminated string');
  }

  function parseNumber(): JsonValue | ParseError {
    const startOffset = offset;

    if (input.charCodeAt(offset) === 45) {
      // '-'
      offset++;
      column++;
      if (offset >= len || !isDigit(input.charCodeAt(offset))) {
        return makeError("Expected digit after '-' in number");
      }
    }

    if (input.charCodeAt(offset) === 48) {
      // '0'
      offset++;
      column++;
      if (offset < len && isDigit(input.charCodeAt(offset))) {
        return makeError('Leading zeros are not allowed in JSON numbers');
      }
    } else {
      // '1'..'9'
      while (offset < len && isDigit(input.charCodeAt(offset))) {
        offset++;
        column++;
      }
    }

    // Optional fractional part
    if (offset < len && input.charCodeAt(offset) === 46) {
      // '.'
      offset++;
      column++;
      if (offset >= len || !isDigit(input.charCodeAt(offset))) {
        return makeError('Expected digit after decimal point in number');
      }
      while (offset < len && isDigit(input.charCodeAt(offset))) {
        offset++;
        column++;
      }
    }

    // Optional exponent part
    if (offset < len) {
      const expChar = input.charCodeAt(offset);
      if (expChar === 101 || expChar === 69) {
        // 'e' or 'E'
        offset++;
        column++;
        if (offset < len) {
          const sign = input.charCodeAt(offset);
          if (sign === 43 || sign === 45) {
            offset++;
            column++;
          }
        }
        if (offset >= len || !isDigit(input.charCodeAt(offset))) {
          return makeError('Expected digit in number exponent');
        }
        while (offset < len && isDigit(input.charCodeAt(offset))) {
          offset++;
          column++;
        }
      }
    }

    const raw = input.slice(startOffset, offset);
    return {
      kind: 'number',
      raw,
      value: Number(raw),
    };
  }

  function parseLiteral(expected: string, value: JsonValue): JsonValue | ParseError {
    for (let i = 0; i < expected.length; i++) {
      if (offset >= len) {
        return makeError(`Unexpected end of JSON input while parsing '${expected}'`);
      }
      if (input.charCodeAt(offset) !== expected.charCodeAt(i)) {
        return makeError(
          `Unexpected character ${formatChar(input.charCodeAt(offset))} while parsing '${expected}'`
        );
      }
      offset++;
      column++;
    }
    return value;
  }

  const stack: StackFrame[] = [];
  let root: JsonValue | undefined;
  let state: ParserState = 'value';

  function attachValue(val: JsonValue): void {
    const top = stack[stack.length - 1];
    if (!top) {
      root = val;
    } else if (top.kind === 'array') {
      top.elements.push(val);
    } else {
      top.properties.push({ key: top.pendingKey ?? '', value: val });
      top.pendingKey = null;
    }
  }

  while (true) {
    skipWhitespace();

    if (state === 'value') {
      if (offset >= len) {
        const top = stack[stack.length - 1];
        if (top?.kind === 'array' && top.elements.length > 0) {
          return { ok: false, error: makeError("Unexpected end of JSON input after ',' in array") };
        }
        if (top?.kind === 'object') {
          return { ok: false, error: makeError('Unexpected end of JSON input after property colon') };
        }
        return { ok: false, error: makeError('Unexpected end of JSON input') };
      }

      const code = input.charCodeAt(offset);

      if (code === 123) {
        // '{'
        offset++;
        column++;
        skipWhitespace();
        if (offset < len && input.charCodeAt(offset) === 125) {
          offset++;
          column++;
          attachValue({ kind: 'object', properties: [] });
          state = 'after-value';
        } else {
          stack.push({ kind: 'object', properties: [], pendingKey: null });
          state = 'object-key';
        }
        continue;
      }

      if (code === 91) {
        // '['
        offset++;
        column++;
        skipWhitespace();
        if (offset < len && input.charCodeAt(offset) === 93) {
          offset++;
          column++;
          attachValue({ kind: 'array', elements: [] });
          state = 'after-value';
        } else {
          stack.push({ kind: 'array', elements: [] });
          state = 'value';
        }
        continue;
      }

      if (code === 34) {
        // '"'
        const str = parseString();
        if (typeof str !== 'string') {
          return { ok: false, error: str };
        }
        attachValue({ kind: 'string', value: str });
        state = 'after-value';
        continue;
      }

      if (code === 45 || isDigit(code)) {
        const num = parseNumber();
        if ('message' in num) {
          return { ok: false, error: num };
        }
        attachValue(num);
        state = 'after-value';
        continue;
      }

      if (code === 116) {
        // 't'
        const lit = parseLiteral('true', { kind: 'boolean', value: true });
        if ('message' in lit) {
          return { ok: false, error: lit };
        }
        attachValue(lit);
        state = 'after-value';
        continue;
      }

      if (code === 102) {
        // 'f'
        const lit = parseLiteral('false', { kind: 'boolean', value: false });
        if ('message' in lit) {
          return { ok: false, error: lit };
        }
        attachValue(lit);
        state = 'after-value';
        continue;
      }

      if (code === 110) {
        // 'n'
        const lit = parseLiteral('null', { kind: 'null' });
        if ('message' in lit) {
          return { ok: false, error: lit };
        }
        attachValue(lit);
        state = 'after-value';
        continue;
      }

      if (code === 93) {
        const top = stack[stack.length - 1];
        if (top?.kind === 'array' && top.elements.length > 0) {
          return { ok: false, error: makeError('Trailing comma in array is not allowed') };
        }
      }

      return {
        ok: false,
        error: makeError(`Unexpected character ${formatChar(code)}`),
      };
    }

    if (state === 'object-key') {
      if (offset >= len) {
        return {
          ok: false,
          error: makeError('Unexpected end of JSON input: expected property name'),
        };
      }

      const code = input.charCodeAt(offset);
      if (code === 125) {
        // '}' after ',' or unclosed object
        return {
          ok: false,
          error: makeError('Trailing comma in object is not allowed'),
        };
      }

      if (code !== 34) {
        return {
          ok: false,
          error: makeError(`Expected property name string, got ${formatChar(code)}`),
        };
      }

      const key = parseString();
      if (typeof key !== 'string') {
        return { ok: false, error: key };
      }

      const top = stack[stack.length - 1];
      if (!top || top.kind !== 'object') {
        return { ok: false, error: makeError('Internal parser error: expected object frame') };
      }
      top.pendingKey = key;

      skipWhitespace();
      if (offset >= len) {
        return {
          ok: false,
          error: makeError("Unexpected end of JSON input: expected ':' after property name"),
        };
      }

      const colon = input.charCodeAt(offset);
      if (colon !== 58) {
        return {
          ok: false,
          error: makeError(`Expected ':' after property name, got ${formatChar(colon)}`),
        };
      }

      offset++;
      column++;
      state = 'value';
      continue;
    }

    // state === 'after-value'
    const top = stack[stack.length - 1];
    if (!top) {
      break;
    }

    if (offset >= len) {
      const container = top.kind === 'array' ? 'array' : 'object';
      const closing = top.kind === 'array' ? "']'" : "'}'";
      return {
        ok: false,
        error: makeError(`Unterminated ${container}: expected ',' or ${closing}`),
      };
    }

    const code = input.charCodeAt(offset);
    if (code === 44) {
      // ','
      offset++;
      column++;
      state = top.kind === 'array' ? 'value' : 'object-key';
      continue;
    }

    if (top.kind === 'array' && code === 93) {
      // ']'
      offset++;
      column++;
      stack.pop();
      attachValue({ kind: 'array', elements: top.elements });
      continue;
    }

    if (top.kind === 'object' && code === 125) {
      // '}'
      offset++;
      column++;
      stack.pop();
      attachValue({ kind: 'object', properties: top.properties });
      continue;
    }

    const expected = top.kind === 'array' ? "']'" : "'}'";
    return {
      ok: false,
      error: makeError(
        `Expected ',' or ${expected} in ${top.kind}, got ${formatChar(code)}`
      ),
    };
  }

  skipWhitespace();
  if (offset < len) {
    return {
      ok: false,
      error: makeError(
        `Unexpected character ${formatChar(input.charCodeAt(offset))} after JSON value`
      ),
    };
  }

  if (root === undefined) {
    return { ok: false, error: makeError('Unexpected end of JSON input') };
  }

  return { ok: true, value: root };
}
