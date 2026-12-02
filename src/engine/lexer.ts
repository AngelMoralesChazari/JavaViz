export type TokenType =
  | 'KEYWORD'
  | 'IDENT'
  | 'NUMBER'
  | 'STRING'
  | 'CHAR'
  | 'BOOLEAN'
  | 'NULL'
  | 'OP'
  | 'PUNCT'
  | 'EOF';

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  col: number;
}

const KEYWORDS = new Set([
  'public',
  'private',
  'protected',
  'class',
  'static',
  'void',
  'main',
  'int',
  'double',
  'float',
  'long',
  'short',
  'byte',
  'boolean',
  'char',
  'String',
  'new',
  'if',
  'else',
  'for',
  'while',
  'do',
  'break',
  'continue',
  'return',
]);

const TWO_CHAR_OPS = new Set([
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '++',
  '--',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
]);

const SINGLE_CHAR_OPS = new Set([
  '=',
  '+',
  '-',
  '*',
  '/',
  '%',
  '<',
  '>',
  '!',
  '?',
  ':',
]);

const PUNCT_CHARS = new Set(['(', ')', '{', '}', '[', ']', ';', ',', '.']);

export class LexerError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(message);
    this.line = line;
  }
}

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let col = 1;

  const len = source.length;

  const advance = (count = 1) => {
    for (let k = 0; k < count; k++) {
      if (source[i] === '\n') {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };

  while (i < len) {
    const ch = source[i];

    // Whitespace
    if (/\s/.test(ch)) {
      advance();
      continue;
    }

    // Single-line comment
    if (ch === '/' && source[i + 1] === '/') {
      while (i < len && source[i] !== '\n') {
        advance();
      }
      continue;
    }

    // Multi-line comment
    if (ch === '/' && source[i + 1] === '*') {
      const startLine = line;
      advance(2);
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) {
        advance();
      }
      if (i >= len) {
        throw new LexerError('Comentario multilínea sin cerrar (falta */)', startLine);
      }
      advance(2);
      continue;
    }

    // String literal
    if (ch === '"') {
      const startLine = line;
      const startCol = col;
      advance();
      let str = '';
      while (i < len && source[i] !== '"') {
        if (source[i] === '\n') {
          throw new LexerError('Cadena de texto sin cerrar antes del salto de línea', startLine);
        }
        if (source[i] === '\\' && i + 1 < len) {
          const next = source[i + 1];
          if (next === 'n') str += '\n';
          else if (next === 't') str += '\t';
          else str += next;
          advance(2);
        } else {
          str += source[i];
          advance();
        }
      }
      if (i >= len) {
        throw new LexerError('Cadena de texto sin cerrar (falta ")', startLine);
      }
      advance();
      tokens.push({ type: 'STRING', value: str, line: startLine, col: startCol });
      continue;
    }

    // Char literal
    if (ch === "'") {
      const startLine = line;
      const startCol = col;
      advance();
      let val = '';
      if (i < len && source[i] === '\\' && i + 1 < len) {
        const next = source[i + 1];
        val = next === 'n' ? '\n' : next === 't' ? '\t' : next;
        advance(2);
      } else if (i < len && source[i] !== "'") {
        val = source[i];
        advance();
      }
      if (i >= len || source[i] !== "'") {
        throw new LexerError("Literal de carácter mal formado (falta ')", startLine);
      }
      advance();
      tokens.push({ type: 'CHAR', value: val, line: startLine, col: startCol });
      continue;
    }

    // Number literal
    if (/[0-9]/.test(ch)) {
      const startLine = line;
      const startCol = col;
      let num = '';
      let hasDot = false;
      while (i < len && (/[0-9]/.test(source[i]) || (source[i] === '.' && !hasDot && /[0-9]/.test(source[i + 1] ?? '')))) {
        if (source[i] === '.') hasDot = true;
        num += source[i];
        advance();
      }
      // Optional f/d/L suffix
      if (i < len && /[fFdDlL]/.test(source[i])) {
        advance();
      }
      tokens.push({ type: 'NUMBER', value: num, line: startLine, col: startCol });
      continue;
    }

    // Identifier or Keyword
    if (/[a-zA-Z_$]/.test(ch)) {
      const startLine = line;
      const startCol = col;
      let ident = '';
      while (i < len && /[a-zA-Z0-9_$]/.test(source[i])) {
        ident += source[i];
        advance();
      }
      if (ident === 'true' || ident === 'false') {
        tokens.push({ type: 'BOOLEAN', value: ident, line: startLine, col: startCol });
      } else if (ident === 'null') {
        tokens.push({ type: 'NULL', value: ident, line: startLine, col: startCol });
      } else if (KEYWORDS.has(ident)) {
        tokens.push({ type: 'KEYWORD', value: ident, line: startLine, col: startCol });
      } else {
        tokens.push({ type: 'IDENT', value: ident, line: startLine, col: startCol });
      }
      continue;
    }

    // Two-character operators
    const two = source.slice(i, i + 2);
    if (TWO_CHAR_OPS.has(two)) {
      tokens.push({ type: 'OP', value: two, line, col });
      advance(2);
      continue;
    }

    // Single-character operators
    if (SINGLE_CHAR_OPS.has(ch)) {
      tokens.push({ type: 'OP', value: ch, line, col });
      advance();
      continue;
    }

    // Punctuation
    if (PUNCT_CHARS.has(ch)) {
      tokens.push({ type: 'PUNCT', value: ch, line, col });
      advance();
      continue;
    }

    throw new LexerError(`Carácter no reconocido: '${ch}'`, line);
  }

  tokens.push({ type: 'EOF', value: '', line, col });
  return tokens;
}
