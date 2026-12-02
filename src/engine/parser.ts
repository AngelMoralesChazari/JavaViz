import { Token } from './lexer';

export type Expr =
  | { kind: 'Literal'; value: number | string | boolean | null; rawType: string; line: number }
  | { kind: 'Ident'; name: string; line: number }
  | { kind: 'ArrayAccess'; target: Expr; index: Expr; line: number }
  | { kind: 'MemberAccess'; target: Expr; member: string; line: number }
  | { kind: 'MethodCall'; object: Expr | null; method: string; args: Expr[]; line: number }
  | { kind: 'Unary'; op: string; expr: Expr; prefix: boolean; line: number }
  | { kind: 'Binary'; op: string; left: Expr; right: Expr; line: number }
  | { kind: 'Ternary'; cond: Expr; whenTrue: Expr; whenFalse: Expr; line: number }
  | { kind: 'Assign'; target: Expr; op: string; value: Expr; line: number }
  | { kind: 'Cast'; targetType: string; expr: Expr; line: number }
  | { kind: 'NewArray'; elementType: string; dimensions: Expr[]; line: number }
  | { kind: 'ArrayLiteral'; elements: Expr[]; line: number };

export type Stmt =
  | { kind: 'Block'; statements: Stmt[]; line: number }
  | {
      kind: 'VarDecl';
      varType: string;
      dimensions: number; // 0 = scalar, 1 = 1D array, 2 = 2D matrix
      name: string;
      init: Expr | null;
      line: number;
    }
  | { kind: 'ExprStmt'; expr: Expr; line: number }
  | { kind: 'If'; cond: Expr; thenBranch: Stmt; elseBranch: Stmt | null; line: number }
  | { kind: 'While'; cond: Expr; body: Stmt; line: number }
  | { kind: 'DoWhile'; body: Stmt; cond: Expr; line: number }
  | {
      kind: 'For';
      init: Stmt | null;
      cond: Expr | null;
      update: Expr | null;
      body: Stmt;
      line: number;
    }
  | {
      kind: 'ForEach';
      varType: string;
      dimensions: number;
      varName: string;
      iterable: Expr;
      body: Stmt;
      line: number;
    }
  | { kind: 'Break'; line: number }
  | { kind: 'Continue'; line: number }
  | { kind: 'Return'; value: Expr | null; line: number }
  | { kind: 'Empty'; line: number };

export class ParseError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(message);
    this.line = line;
  }
}

const PRIMITIVE_TYPES = new Set([
  'int',
  'double',
  'float',
  'long',
  'short',
  'byte',
  'boolean',
  'char',
  'String',
]);

export class Parser {
  private tokens: Token[];
  private pos = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(offset = 0): Token {
    return this.tokens[this.pos + offset] ?? this.tokens[this.tokens.length - 1];
  }

  private advance(): Token {
    const tok = this.peek();
    if (tok.type !== 'EOF') this.pos++;
    return tok;
  }

  private check(value: string): boolean {
    return this.peek().value === value;
  }

  private match(...values: string[]): Token | null {
    const tok = this.peek();
    if (values.includes(tok.value)) {
      return this.advance();
    }
    return null;
  }

  private expect(value: string, msg?: string): Token {
    const tok = this.peek();
    if (tok.value !== value) {
      throw new ParseError(
        msg ?? `Se esperaba '${value}' pero se encontró '${tok.value || 'fin de archivo'}'`,
        tok.line
      );
    }
    return this.advance();
  }

  private isTypeStart(offset = 0): boolean {
    const tok = this.peek(offset);
    return tok.type === 'KEYWORD' && PRIMITIVE_TYPES.has(tok.value);
  }

  parseProgram(): Stmt[] {
    // Check if wrapped in `public class ... { public static void main(...) { ... } }`
    if (this.check('public') || this.check('class')) {
      return this.parseClassWrapper();
    }

    const statements: Stmt[] = [];
    while (this.peek().type !== 'EOF') {
      statements.push(this.parseStatement());
    }
    return statements;
  }

  private parseClassWrapper(): Stmt[] {
    while (this.match('public', 'private', 'protected')) {
      // skip visibility modifiers
    }
    this.expect('class', "Se esperaba 'class'");
    if (this.peek().type !== 'IDENT') {
      throw new ParseError('Se esperaba el nombre de la clase', this.peek().line);
    }
    this.advance();
    this.expect('{', "Se esperaba '{' después del nombre de la clase");

    const statements: Stmt[] = [];
    while (!this.check('}') && this.peek().type !== 'EOF') {
      // Look for `public static void main(...)` or `static void main(...)`
      if (
        this.check('public') ||
        this.check('private') ||
        this.check('protected') ||
        this.check('static') ||
        this.check('void')
      ) {
        while (this.match('public', 'private', 'protected', 'static')) {
          // skip
        }
        if (this.match('void')) {
          this.advance(); // method name (e.g. main)
          this.expect('(');
          while (!this.check(')') && this.peek().type !== 'EOF') {
            this.advance();
          }
          this.expect(')');
          const block = this.parseBlock();
          statements.push(...block.statements);
          continue;
        }
      }
      statements.push(this.parseStatement());
    }
    this.expect('}', "Se esperaba '}' al final de la clase");
    return statements;
  }

  private parseStatement(): Stmt {
    const tok = this.peek();

    if (tok.value === ';') {
      this.advance();
      return { kind: 'Empty', line: tok.line };
    }

    if (tok.value === '{') {
      return this.parseBlock();
    }

    if (tok.value === 'if') {
      return this.parseIf();
    }

    if (tok.value === 'while') {
      return this.parseWhile();
    }

    if (tok.value === 'do') {
      return this.parseDoWhile();
    }

    if (tok.value === 'for') {
      return this.parseFor();
    }

    if (tok.value === 'break') {
      this.advance();
      this.expect(';', "Se esperaba ';' después de 'break'");
      return { kind: 'Break', line: tok.line };
    }

    if (tok.value === 'continue') {
      this.advance();
      this.expect(';', "Se esperaba ';' después de 'continue'");
      return { kind: 'Continue', line: tok.line };
    }

    if (tok.value === 'return') {
      this.advance();
      let value: Expr | null = null;
      if (!this.check(';')) {
        value = this.parseExpression();
      }
      this.expect(';', "Se esperaba ';' después de 'return'");
      return { kind: 'Return', value, line: tok.line };
    }

    if (this.isTypeStart()) {
      return this.parseVarDecl();
    }

    const expr = this.parseExpression();
    this.expect(';', "Se esperaba ';' al final de la instrucción");
    return { kind: 'ExprStmt', expr, line: tok.line };
  }

  private parseBlock(): { kind: 'Block'; statements: Stmt[]; line: number } {
    const tok = this.expect('{', "Se esperaba '{'");
    const statements: Stmt[] = [];
    while (!this.check('}') && this.peek().type !== 'EOF') {
      statements.push(this.parseStatement());
    }
    this.expect('}', "Se esperaba '}' para cerrar el bloque");
    return { kind: 'Block', statements, line: tok.line };
  }

  private parseVarDecl(expectSemicolon = true): Stmt {
    const typeTok = this.advance();
    let dimensions = 0;
    while (this.check('[')) {
      this.advance();
      this.expect(']', "Se esperaba ']'");
      dimensions++;
    }

    const nameTok = this.peek();
    if (nameTok.type !== 'IDENT') {
      throw new ParseError(
        `Se esperaba un nombre de variable después de '${typeTok.value}'`,
        nameTok.line
      );
    }
    this.advance();

    // Also support C-style `int arreglo[]` or `int matriz[][]`
    while (this.check('[')) {
      this.advance();
      if (this.peek().type === 'NUMBER') {
        // Helpful error if someone writes `int arreglo[5];` like C
        throw new ParseError(
          `En Java el tamaño se indica con 'new ${typeTok.value}[${this.peek().value}]', por ejemplo: ${typeTok.value}[] ${nameTok.value} = new ${typeTok.value}[${this.peek().value}];`,
          this.peek().line
        );
      }
      this.expect(']', "Se esperaba ']'");
      dimensions++;
    }

    let init: Expr | null = null;
    if (this.match('=')) {
      if (this.check('{')) {
        init = this.parseArrayLiteral();
      } else {
        init = this.parseExpression();
      }
    }

    if (expectSemicolon) {
      this.expect(';', "Se esperaba ';' al final de la declaración");
    }

    return {
      kind: 'VarDecl',
      varType: typeTok.value,
      dimensions,
      name: nameTok.value,
      init,
      line: typeTok.line,
    };
  }

  private parseArrayLiteral(): Expr {
    const startTok = this.expect('{');
    const elements: Expr[] = [];
    if (!this.check('}')) {
      do {
        if (this.check('{')) {
          elements.push(this.parseArrayLiteral());
        } else {
          elements.push(this.parseExpression());
        }
      } while (this.match(','));
    }
    this.expect('}', "Se esperaba '}' al cerrar el literal de arreglo");
    return { kind: 'ArrayLiteral', elements, line: startTok.line };
  }

  private parseIf(): Stmt {
    const tok = this.expect('if');
    this.expect('(', "Se esperaba '(' después de 'if'");
    const cond = this.parseExpression();
    this.expect(')', "Se esperaba ')' después de la condición");
    const thenBranch = this.parseStatement();
    let elseBranch: Stmt | null = null;
    if (this.match('else')) {
      elseBranch = this.parseStatement();
    }
    return { kind: 'If', cond, thenBranch, elseBranch, line: tok.line };
  }

  private parseWhile(): Stmt {
    const tok = this.expect('while');
    this.expect('(', "Se esperaba '(' después de 'while'");
    const cond = this.parseExpression();
    this.expect(')', "Se esperaba ')' después de la condición");
    const body = this.parseStatement();
    return { kind: 'While', cond, body, line: tok.line };
  }

  private parseDoWhile(): Stmt {
    const tok = this.expect('do');
    const body = this.parseStatement();
    this.expect('while', "Se esperaba 'while' después del bloque 'do'");
    this.expect('(');
    const cond = this.parseExpression();
    this.expect(')');
    this.expect(';', "Se esperaba ';' después de 'do-while'");
    return { kind: 'DoWhile', body, cond, line: tok.line };
  }

  private parseFor(): Stmt {
    const tok = this.expect('for');
    this.expect('(', "Se esperaba '(' después de 'for'");

    // Detect enhanced for-each: `for (int x : arr)` or `for (int[] fila : mat)`
    if (this.isTypeStart()) {
      const savedPos = this.pos;
      const typeTok = this.advance();
      let dims = 0;
      while (this.check('[')) {
        this.advance();
        this.expect(']');
        dims++;
      }
      if (this.peek().type === 'IDENT' && this.peek(1).value === ':') {
        const varName = this.advance().value;
        this.advance(); // ':'
        const iterable = this.parseExpression();
        this.expect(')', "Se esperaba ')' en el ciclo for-each");
        const body = this.parseStatement();
        return {
          kind: 'ForEach',
          varType: typeTok.value,
          dimensions: dims,
          varName,
          iterable,
          body,
          line: tok.line,
        };
      }
      // Not for-each, backtrack
      this.pos = savedPos;
    }

    let init: Stmt | null = null;
    if (!this.check(';')) {
      if (this.isTypeStart()) {
        init = this.parseVarDecl(false);
        this.expect(';', "Se esperaba ';' después de la inicialización del 'for'");
      } else {
        const expr = this.parseExpression();
        init = { kind: 'ExprStmt', expr, line: expr.line };
        this.expect(';', "Se esperaba ';' después de la inicialización del 'for'");
      }
    } else {
      this.advance(); // ';'
    }

    let cond: Expr | null = null;
    if (!this.check(';')) {
      cond = this.parseExpression();
    }
    this.expect(';', "Se esperaba ';' después de la condición del 'for'");

    let update: Expr | null = null;
    if (!this.check(')')) {
      update = this.parseExpression();
    }
    this.expect(')', "Se esperaba ')' para cerrar el encabezado del 'for'");

    const body = this.parseStatement();
    return { kind: 'For', init, cond, update, body, line: tok.line };
  }

  private parseExpression(): Expr {
    return this.parseAssignment();
  }

  private parseAssignment(): Expr {
    const left = this.parseTernary();
    const opTok = this.match('=', '+=', '-=', '*=', '/=', '%=');
    if (opTok) {
      const value = this.parseAssignment();
      return {
        kind: 'Assign',
        target: left,
        op: opTok.value,
        value,
        line: opTok.line,
      };
    }
    return left;
  }

  private parseTernary(): Expr {
    const cond = this.parseOr();
    if (this.match('?')) {
      const whenTrue = this.parseExpression();
      this.expect(':', "Se esperaba ':' en el operador ternario");
      const whenFalse = this.parseTernary();
      return { kind: 'Ternary', cond, whenTrue, whenFalse, line: cond.line };
    }
    return cond;
  }

  private parseOr(): Expr {
    let left = this.parseAnd();
    while (this.match('||')) {
      const right = this.parseAnd();
      left = { kind: 'Binary', op: '||', left, right, line: left.line };
    }
    return left;
  }

  private parseAnd(): Expr {
    let left = this.parseEquality();
    while (this.match('&&')) {
      const right = this.parseEquality();
      left = { kind: 'Binary', op: '&&', left, right, line: left.line };
    }
    return left;
  }

  private parseEquality(): Expr {
    let left = this.parseRelational();
    let opTok: Token | null;
    while ((opTok = this.match('==', '!='))) {
      const right = this.parseRelational();
      left = { kind: 'Binary', op: opTok.value, left, right, line: opTok.line };
    }
    return left;
  }

  private parseRelational(): Expr {
    let left = this.parseAdditive();
    let opTok: Token | null;
    while ((opTok = this.match('<', '<=', '>', '>='))) {
      const right = this.parseAdditive();
      left = { kind: 'Binary', op: opTok.value, left, right, line: opTok.line };
    }
    return left;
  }

  private parseAdditive(): Expr {
    let left = this.parseMultiplicative();
    let opTok: Token | null;
    while ((opTok = this.match('+', '-'))) {
      const right = this.parseMultiplicative();
      left = { kind: 'Binary', op: opTok.value, left, right, line: opTok.line };
    }
    return left;
  }

  private parseMultiplicative(): Expr {
    let left = this.parseUnary();
    let opTok: Token | null;
    while ((opTok = this.match('*', '/', '%'))) {
      const right = this.parseUnary();
      left = { kind: 'Binary', op: opTok.value, left, right, line: opTok.line };
    }
    return left;
  }

  private parseUnary(): Expr {
    // Check for cast like (int) expr or (double) expr
    if (
      this.check('(') &&
      this.isTypeStart(1) &&
      this.peek(2).value === ')'
    ) {
      const openTok = this.advance();
      const targetType = this.advance().value;
      this.advance(); // ')'
      const expr = this.parseUnary();
      return { kind: 'Cast', targetType, expr, line: openTok.line };
    }

    const opTok = this.match('!', '-', '+', '++', '--');
    if (opTok) {
      const expr = this.parseUnary();
      return { kind: 'Unary', op: opTok.value, expr, prefix: true, line: opTok.line };
    }

    return this.parsePostfix();
  }

  private parsePostfix(): Expr {
    let expr = this.parsePrimary();

    while (true) {
      if (this.match('[')) {
        const index = this.parseExpression();
        this.expect(']', "Se esperaba ']'");
        expr = { kind: 'ArrayAccess', target: expr, index, line: expr.line };
      } else if (this.match('.')) {
        const memberTok = this.peek();
        if (memberTok.type !== 'IDENT' && memberTok.type !== 'KEYWORD') {
          throw new ParseError("Se esperaba un nombre de propiedad o método después de '.'", memberTok.line);
        }
        this.advance();
        if (this.match('(')) {
          const args: Expr[] = [];
          if (!this.check(')')) {
            do {
              args.push(this.parseExpression());
            } while (this.match(','));
          }
          this.expect(')', "Se esperaba ')' después de los argumentos");
          expr = {
            kind: 'MethodCall',
            object: expr,
            method: memberTok.value,
            args,
            line: memberTok.line,
          };
        } else {
          expr = { kind: 'MemberAccess', target: expr, member: memberTok.value, line: memberTok.line };
        }
      } else {
        const postOp = this.match('++', '--');
        if (postOp) {
          expr = { kind: 'Unary', op: postOp.value, expr, prefix: false, line: postOp.line };
        } else {
          break;
        }
      }
    }

    return expr;
  }

  private parsePrimary(): Expr {
    const tok = this.peek();

    if (tok.type === 'NUMBER') {
      this.advance();
      return {
        kind: 'Literal',
        value: tok.value.includes('.') ? parseFloat(tok.value) : parseInt(tok.value, 10),
        rawType: tok.value.includes('.') ? 'double' : 'int',
        line: tok.line,
      };
    }

    if (tok.type === 'STRING') {
      this.advance();
      return { kind: 'Literal', value: tok.value, rawType: 'String', line: tok.line };
    }

    if (tok.type === 'CHAR') {
      this.advance();
      return { kind: 'Literal', value: tok.value, rawType: 'char', line: tok.line };
    }

    if (tok.type === 'BOOLEAN') {
      this.advance();
      return { kind: 'Literal', value: tok.value === 'true', rawType: 'boolean', line: tok.line };
    }

    if (tok.type === 'NULL') {
      this.advance();
      return { kind: 'Literal', value: null, rawType: 'null', line: tok.line };
    }

    if (tok.value === 'new') {
      this.advance();
      if (!this.isTypeStart()) {
        throw new ParseError("Se esperaba un tipo después de 'new' (ej. new int[5])", tok.line);
      }
      const elemType = this.advance().value;
      const dimensions: Expr[] = [];
      let emptyDims = 0;

      while (this.match('[')) {
        if (this.check(']')) {
          this.advance();
          emptyDims++;
        } else {
          const sizeExpr = this.parseExpression();
          this.expect(']', "Se esperaba ']'");
          dimensions.push(sizeExpr);
        }
      }

      if (emptyDims > 0 && this.check('{')) {
        return this.parseArrayLiteral();
      }

      if (dimensions.length === 0) {
        throw new ParseError("Se esperaba el tamaño del arreglo, ej. new int[5]", tok.line);
      }

      return { kind: 'NewArray', elementType: elemType, dimensions, line: tok.line };
    }

    if (tok.value === '(') {
      this.advance();
      const expr = this.parseExpression();
      this.expect(')', "Se esperaba ')'");
      return expr;
    }

    if (tok.type === 'IDENT') {
      this.advance();
      if (this.match('(')) {
        const args: Expr[] = [];
        if (!this.check(')')) {
          do {
            args.push(this.parseExpression());
          } while (this.match(','));
        }
        this.expect(')', "Se esperaba ')'");
        return { kind: 'MethodCall', object: null, method: tok.value, args, line: tok.line };
      }
      return { kind: 'Ident', name: tok.value, line: tok.line };
    }

    throw new ParseError(
      `Token inesperado '${tok.value || 'fin de archivo'}' en expresión`,
      tok.line
    );
  }
}
