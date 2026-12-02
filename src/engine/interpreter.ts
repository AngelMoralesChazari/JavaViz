import { tokenize, LexerError } from './lexer';
import { Parser, ParseError, Expr, Stmt } from './parser';
import {
  ArrayHighlight,
  ArraySnapshot,
  ExecutionResult,
  ExecutionStep,
  IndexPointer,
  JavaPrimitive,
  MatrixSnapshot,
  VariableSnapshot,
} from './types';

type RuntimeValue =
  | { kind: 'scalar'; type: string; value: JavaPrimitive }
  | { kind: 'array'; elementType: string; values: JavaPrimitive[] }
  | { kind: 'matrix'; elementType: string; values: JavaPrimitive[][] };

class RuntimeError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(message);
    this.line = line;
  }
}

class BreakSignal {}
class ContinueSignal {}
class ReturnSignal {}

const MAX_STEPS = 2000;

function defaultValueForType(type: string): JavaPrimitive {
  switch (type) {
    case 'int':
    case 'long':
    case 'short':
    case 'byte':
    case 'double':
    case 'float':
      return 0;
    case 'boolean':
      return false;
    case 'char':
      return '\0';
    case 'String':
      return null;
    default:
      return null;
  }
}

function formatVal(val: JavaPrimitive): string {
  if (val === null) return 'null';
  if (typeof val === 'string') return `"${val}"`;
  return String(val);
}

class Interpreter {
  private scopes: Map<string, RuntimeValue>[] = [new Map()];
  private steps: ExecutionStep[] = [];
  private consoleLines: string[] = [];
  private currentLineBuffer = '';
  private pendingReads: ArrayHighlight[] = [];
  private activePointers: IndexPointer[] = [];

  private pushScope() {
    this.scopes.push(new Map());
  }

  private popScope() {
    if (this.scopes.length > 1) {
      this.scopes.pop();
    }
  }

  private declareVar(name: string, val: RuntimeValue, line: number) {
    const current = this.scopes[this.scopes.length - 1];
    if (current.has(name)) {
      throw new RuntimeError(`La variable '${name}' ya fue declarada en este ámbito`, line);
    }
    current.set(name, val);
  }

  private getVar(name: string, line: number): RuntimeValue {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const val = this.scopes[i].get(name);
      if (val !== undefined) return val;
    }
    throw new RuntimeError(`Variable no declarada: '${name}'`, line);
  }

  private setVar(name: string, val: RuntimeValue, line: number) {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      if (this.scopes[i].has(name)) {
        this.scopes[i].set(name, val);
        return;
      }
    }
    throw new RuntimeError(`Variable no declarada: '${name}'`, line);
  }

  private getAllVars(): Map<string, RuntimeValue> {
    const merged = new Map<string, RuntimeValue>();
    for (const scope of this.scopes) {
      for (const [k, v] of scope.entries()) {
        merged.set(k, v);
      }
    }
    return merged;
  }

  private emitStep(
    line: number,
    description: string,
    actionType: ExecutionStep['actionType'],
    highlights: ArrayHighlight[] = [],
    changedVar?: string
  ) {
    if (this.steps.length >= MAX_STEPS) {
      throw new RuntimeError(
        `Se alcanzó el límite máximo de ${MAX_STEPS} pasos. Verifica si hay un ciclo infinito.`,
        line
      );
    }

    const allVars = this.getAllVars();
    const variables: VariableSnapshot[] = [];
    const arrays: ArraySnapshot[] = [];
    const matrices: MatrixSnapshot[] = [];

    for (const [name, entry] of allVars.entries()) {
      if (entry.kind === 'scalar') {
        variables.push({
          name,
          type: entry.type,
          value: entry.value,
          changed: changedVar === name,
        });
      } else if (entry.kind === 'array') {
        arrays.push({
          name,
          elementType: entry.elementType,
          values: [...entry.values],
          length: entry.values.length,
        });
      } else if (entry.kind === 'matrix') {
        matrices.push({
          name,
          elementType: entry.elementType,
          values: entry.values.map((row) => [...row]),
          rows: entry.values.length,
          cols: entry.values[0]?.length ?? 0,
        });
      }
    }

    const combinedHighlights = [...this.pendingReads, ...highlights];
    this.pendingReads = [];

    const consoleSnapshot = [...this.consoleLines];
    if (this.currentLineBuffer.length > 0) {
      consoleSnapshot.push(this.currentLineBuffer);
    }

    this.steps.push({
      stepIndex: this.steps.length,
      line,
      description,
      variables,
      arrays,
      matrices,
      highlights: combinedHighlights,
      pointers: [...this.activePointers],
      consoleOutput: consoleSnapshot,
      actionType,
    });

    this.activePointers = [];
  }

  run(statements: Stmt[]): ExecutionStep[] {
    for (const stmt of statements) {
      try {
        this.execStmt(stmt);
      } catch (e) {
        if (e instanceof ReturnSignal) break;
        throw e;
      }
    }

    const lastLine =
      this.steps.length > 0 ? this.steps[this.steps.length - 1].line : 1;
    this.emitStep(lastLine, 'Ejecución finalizada correctamente.', 'complete');
    return this.steps;
  }

  private execStmt(stmt: Stmt): void {
    switch (stmt.kind) {
      case 'Empty':
        return;

      case 'Block': {
        this.pushScope();
        try {
          for (const s of stmt.statements) {
            this.execStmt(s);
          }
        } finally {
          this.popScope();
        }
        return;
      }

      case 'VarDecl': {
        this.execVarDecl(stmt);
        return;
      }

      case 'ExprStmt': {
        const res = this.evalExpr(stmt.expr);
        // Only emit if evalExpr didn't already emit a step (e.g. assign, print, unary inc/dec)
        if (
          stmt.expr.kind !== 'Assign' &&
          !(stmt.expr.kind === 'Unary' && (stmt.expr.op === '++' || stmt.expr.op === '--')) &&
          !(
            stmt.expr.kind === 'MethodCall' &&
            stmt.expr.method === 'println' ||
            (stmt.expr.kind === 'MethodCall' && stmt.expr.method === 'print')
          )
        ) {
          this.emitStep(
            stmt.line,
            `Se evalúa la expresión (resultado: ${formatVal(
              typeof res === 'object' && res !== null ? null : (res as JavaPrimitive)
            )})`,
            'read'
          );
        }
        return;
      }

      case 'If': {
        const condVal = Boolean(this.evalExpr(stmt.cond));
        this.emitStep(
          stmt.line,
          `Condición if: se evalúa como ${condVal ? 'verdadero (true)' : 'falso (false)'}`,
          'condition'
        );
        if (condVal) {
          this.execStmt(stmt.thenBranch);
        } else if (stmt.elseBranch) {
          this.execStmt(stmt.elseBranch);
        }
        return;
      }

      case 'While': {
        while (true) {
          const condVal = Boolean(this.evalExpr(stmt.cond));
          this.emitStep(
            stmt.line,
            `Ciclo while: la condición es ${condVal ? 'verdadera (continúa)' : 'falsa (termina)'}`,
            'loop'
          );
          if (!condVal) break;
          try {
            this.execStmt(stmt.body);
          } catch (e) {
            if (e instanceof BreakSignal) break;
            if (e instanceof ContinueSignal) continue;
            throw e;
          }
        }
        return;
      }

      case 'DoWhile': {
        while (true) {
          try {
            this.execStmt(stmt.body);
          } catch (e) {
            if (e instanceof BreakSignal) break;
            if (e instanceof ContinueSignal) {
              // fall through to condition
            } else {
              throw e;
            }
          }
          const condVal = Boolean(this.evalExpr(stmt.cond));
          this.emitStep(
            stmt.line,
            `Ciclo do-while: la condición es ${condVal ? 'verdadera (repite)' : 'falsa (termina)'}`,
            'loop'
          );
          if (!condVal) break;
        }
        return;
      }

      case 'For': {
        this.pushScope();
        try {
          if (stmt.init) {
            this.execStmt(stmt.init);
          }
          while (true) {
            if (stmt.cond) {
              const condVal = Boolean(this.evalExpr(stmt.cond));
              this.emitStep(
                stmt.line,
                `Ciclo for: condición es ${condVal ? 'verdadera (entra al bloque)' : 'falsa (sale del ciclo)'}`,
                'loop'
              );
              if (!condVal) break;
            }
            try {
              this.execStmt(stmt.body);
            } catch (e) {
              if (e instanceof BreakSignal) break;
              if (!(e instanceof ContinueSignal)) throw e;
            }
            if (stmt.update) {
              this.evalExpr(stmt.update);
            }
          }
        } finally {
          this.popScope();
        }
        return;
      }

      case 'ForEach': {
        const iterableVal = this.evalExpr(stmt.iterable);
        if (
          typeof iterableVal !== 'object' ||
          iterableVal === null ||
          !('kind' in iterableVal)
        ) {
          throw new RuntimeError('El ciclo for-each requiere un arreglo o matriz', stmt.line);
        }

        const iterableName =
          stmt.iterable.kind === 'Ident' ? stmt.iterable.name : 'colección';

        if (iterableVal.kind === 'array') {
          this.pushScope();
          try {
            this.declareVar(
              stmt.varName,
              { kind: 'scalar', type: stmt.varType, value: defaultValueForType(stmt.varType) },
              stmt.line
            );
            for (let idx = 0; idx < iterableVal.values.length; idx++) {
              const elem = iterableVal.values[idx];
              this.setVar(
                stmt.varName,
                { kind: 'scalar', type: stmt.varType, value: elem },
                stmt.line
              );
              this.activePointers.push({
                varName: `${stmt.varName} [${idx}]`,
                value: idx,
                targetName: iterableName,
                dimension: 0,
              });
              this.emitStep(
                stmt.line,
                `For-each: '${stmt.varName}' toma el valor ${formatVal(elem)} (índice ${idx})`,
                'loop',
                [{ target: iterableName, indices: [idx], mode: 'read' }],
                stmt.varName
              );
              try {
                this.execStmt(stmt.body);
              } catch (e) {
                if (e instanceof BreakSignal) break;
                if (!(e instanceof ContinueSignal)) throw e;
              }
            }
          } finally {
            this.popScope();
          }
        } else if (iterableVal.kind === 'matrix') {
          this.pushScope();
          try {
            this.declareVar(
              stmt.varName,
              { kind: 'array', elementType: stmt.varType, values: [] },
              stmt.line
            );
            for (let r = 0; r < iterableVal.values.length; r++) {
              const row = iterableVal.values[r];
              this.setVar(
                stmt.varName,
                { kind: 'array', elementType: stmt.varType, values: [...row] },
                stmt.line
              );
              this.emitStep(
                stmt.line,
                `For-each: '${stmt.varName}' toma la fila ${r} de '${iterableName}'`,
                'loop',
                [{ target: iterableName, indices: [r], mode: 'read' }]
              );
              try {
                this.execStmt(stmt.body);
              } catch (e) {
                if (e instanceof BreakSignal) break;
                if (!(e instanceof ContinueSignal)) throw e;
              }
            }
          } finally {
            this.popScope();
          }
        }
        return;
      }

      case 'Break':
        this.emitStep(stmt.line, "Se ejecuta 'break': sale del ciclo actual", 'loop');
        throw new BreakSignal();

      case 'Continue':
        this.emitStep(stmt.line, "Se ejecuta 'continue': pasa a la siguiente iteración", 'loop');
        throw new ContinueSignal();

      case 'Return':
        this.emitStep(stmt.line, "Se ejecuta 'return': finaliza el método", 'complete');
        throw new ReturnSignal();
    }
  }

  private execVarDecl(stmt: Extract<Stmt, { kind: 'VarDecl' }>) {
    if (stmt.dimensions === 0) {
      let val: JavaPrimitive = defaultValueForType(stmt.varType);
      if (stmt.init) {
        const evaluated = this.evalExpr(stmt.init);
        if (typeof evaluated === 'object' && evaluated !== null) {
          throw new RuntimeError(`No se puede asignar un arreglo a una variable '${stmt.varType}'`, stmt.line);
        }
        val = this.coerceType(evaluated as JavaPrimitive, stmt.varType);
      }
      this.declareVar(stmt.name, { kind: 'scalar', type: stmt.varType, value: val }, stmt.line);
      this.emitStep(
        stmt.line,
        `Se declara ${stmt.varType} ${stmt.name} = ${formatVal(val)}`,
        'declare',
        [],
        stmt.name
      );
      return;
    }

    if (stmt.dimensions === 1) {
      let values: JavaPrimitive[] = [];
      if (stmt.init) {
        if (stmt.init.kind === 'ArrayLiteral') {
          values = stmt.init.elements.map((el) => {
            const v = this.evalExpr(el);
            return this.coerceType(v as JavaPrimitive, stmt.varType);
          });
        } else if (stmt.init.kind === 'NewArray') {
          if (stmt.init.dimensions.length !== 1) {
            throw new RuntimeError(`Se esperaba 1 dimensión para '${stmt.name}'`, stmt.line);
          }
          const size = Number(this.evalExpr(stmt.init.dimensions[0]));
          if (!Number.isInteger(size) || size < 0) {
            throw new RuntimeError(`Tamaño de arreglo inválido: ${size}`, stmt.line);
          }
          if (size > 50) {
            throw new RuntimeError(`Tamaño máximo permitido para visualización es 50 (recibido ${size})`, stmt.line);
          }
          values = Array.from({ length: size }, () => defaultValueForType(stmt.varType));
        } else {
          const evaluated = this.evalExpr(stmt.init);
          if (typeof evaluated === 'object' && evaluated !== null && 'kind' in evaluated && evaluated.kind === 'array') {
            values = [...evaluated.values];
          } else {
            throw new RuntimeError(`Inicialización inválida para el arreglo '${stmt.name}'`, stmt.line);
          }
        }
      }
      this.declareVar(
        stmt.name,
        { kind: 'array', elementType: stmt.varType, values },
        stmt.line
      );
      this.emitStep(
        stmt.line,
        `Se crea el arreglo '${stmt.name}' de tipo ${stmt.varType}[] con longitud ${values.length}`,
        'declare',
        [{ target: stmt.name, indices: [], mode: 'create' }]
      );
      return;
    }

    if (stmt.dimensions === 2) {
      let values: JavaPrimitive[][] = [];
      if (stmt.init) {
        if (stmt.init.kind === 'ArrayLiteral') {
          values = stmt.init.elements.map((rowExpr) => {
            if (rowExpr.kind !== 'ArrayLiteral') {
              throw new RuntimeError(`Cada fila de la matriz '${stmt.name}' debe ser un literal { ... }`, stmt.line);
            }
            return rowExpr.elements.map((el) => {
              const v = this.evalExpr(el);
              return this.coerceType(v as JavaPrimitive, stmt.varType);
            });
          });
        } else if (stmt.init.kind === 'NewArray') {
          if (stmt.init.dimensions.length !== 2) {
            throw new RuntimeError(`Se esperaban 2 dimensiones para la matriz '${stmt.name}'`, stmt.line);
          }
          const rows = Number(this.evalExpr(stmt.init.dimensions[0]));
          const cols = Number(this.evalExpr(stmt.init.dimensions[1]));
          if (!Number.isInteger(rows) || rows < 0 || !Number.isInteger(cols) || cols < 0) {
            throw new RuntimeError(`Dimensiones inválidas para matriz: [${rows}][${cols}]`, stmt.line);
          }
          if (rows > 20 || cols > 20) {
            throw new RuntimeError(`Tamaño máximo de matriz para visualización es 20x20`, stmt.line);
          }
          values = Array.from({ length: rows }, () =>
            Array.from({ length: cols }, () => defaultValueForType(stmt.varType))
          );
        }
      }
      this.declareVar(
        stmt.name,
        { kind: 'matrix', elementType: stmt.varType, values },
        stmt.line
      );
      const rCount = values.length;
      const cCount = values[0]?.length ?? 0;
      this.emitStep(
        stmt.line,
        `Se crea la matriz '${stmt.name}' de ${rCount} filas × ${cCount} columnas`,
        'declare',
        [{ target: stmt.name, indices: [], mode: 'create' }]
      );
      return;
    }

    throw new RuntimeError('Solo se soportan arreglos de 1D y matrices de 2D', stmt.line);
  }

  private coerceType(val: JavaPrimitive, targetType: string): JavaPrimitive {
    if (val === null) return null;
    if (targetType === 'int' || targetType === 'long' || targetType === 'short' || targetType === 'byte') {
      return Math.trunc(Number(val));
    }
    if (targetType === 'double' || targetType === 'float') {
      return Number(val);
    }
    if (targetType === 'boolean') {
      return Boolean(val);
    }
    if (targetType === 'String') {
      return String(val);
    }
    if (targetType === 'char') {
      return String(val).charAt(0) || '\0';
    }
    return val;
  }

  private evalExpr(expr: Expr): JavaPrimitive | RuntimeValue {
    switch (expr.kind) {
      case 'Literal':
        return expr.value;

      case 'Ident': {
        const v = this.getVar(expr.name, expr.line);
        if (v.kind === 'scalar') return v.value;
        return v;
      }

      case 'ArrayAccess': {
        const idxRaw = this.evalExpr(expr.index);
        const idx = Number(idxRaw);
        if (!Number.isInteger(idx)) {
          throw new RuntimeError(`El índice debe ser un número entero (recibido: ${idxRaw})`, expr.line);
        }

        // Check if 2D matrix access: `mat[i][j]`
        if (expr.target.kind === 'ArrayAccess') {
          const rowIdxRaw = this.evalExpr(expr.target.index);
          const rowIdx = Number(rowIdxRaw);
          const matName = expr.target.target.kind === 'Ident' ? expr.target.target.name : '';
          const matVal = this.evalExpr(expr.target.target);

          if (typeof matVal !== 'object' || matVal === null || !('kind' in matVal) || matVal.kind !== 'matrix') {
            throw new RuntimeError(`'${matName}' no es una matriz`, expr.line);
          }
          if (rowIdx < 0 || rowIdx >= matVal.values.length) {
            throw new RuntimeError(
              `Índice de fila fuera de rango: ${rowIdx} (filas válidas: 0 a ${matVal.values.length - 1})`,
              expr.line
            );
          }
          const row = matVal.values[rowIdx];
          if (idx < 0 || idx >= row.length) {
            throw new RuntimeError(
              `Índice de columna fuera de rango: ${idx} (columnas válidas: 0 a ${row.length - 1})`,
              expr.line
            );
          }

          if (matName) {
            this.pendingReads.push({ target: matName, indices: [rowIdx, idx], mode: 'read' });
            if (expr.target.index.kind === 'Ident') {
              this.activePointers.push({
                varName: expr.target.index.name,
                value: rowIdx,
                targetName: matName,
                dimension: 0,
              });
            }
            if (expr.index.kind === 'Ident') {
              this.activePointers.push({
                varName: expr.index.name,
                value: idx,
                targetName: matName,
                dimension: 1,
              });
            }
          }
          return row[idx];
        }

        // 1D array access or 2D row access
        const arrName = expr.target.kind === 'Ident' ? expr.target.name : '';
        const targetVal = this.evalExpr(expr.target);
        if (typeof targetVal !== 'object' || targetVal === null || !('kind' in targetVal)) {
          throw new RuntimeError(`'${arrName}' no es un arreglo`, expr.line);
        }

        if (targetVal.kind === 'array') {
          if (idx < 0 || idx >= targetVal.values.length) {
            throw new RuntimeError(
              `Índice fuera de rango: ${idx} en '${arrName}' (índices válidos: 0 a ${targetVal.values.length - 1})`,
              expr.line
            );
          }
          if (arrName) {
            this.pendingReads.push({ target: arrName, indices: [idx], mode: 'read' });
            if (expr.index.kind === 'Ident') {
              this.activePointers.push({
                varName: expr.index.name,
                value: idx,
                targetName: arrName,
                dimension: 0,
              });
            }
          }
          return targetVal.values[idx];
        }

        if (targetVal.kind === 'matrix') {
          if (idx < 0 || idx >= targetVal.values.length) {
            throw new RuntimeError(
              `Índice de fila fuera de rango: ${idx} en '${arrName}'`,
              expr.line
            );
          }
          return {
            kind: 'array',
            elementType: targetVal.elementType,
            values: targetVal.values[idx],
          };
        }

        throw new RuntimeError(`Operación [] inválida`, expr.line);
      }

      case 'MemberAccess': {
        const targetVal = this.evalExpr(expr.target);
        if (expr.member === 'length') {
          if (typeof targetVal === 'object' && targetVal !== null && 'kind' in targetVal) {
            if (targetVal.kind === 'array') return targetVal.values.length;
            if (targetVal.kind === 'matrix') return targetVal.values.length;
          }
          if (typeof targetVal === 'string') return targetVal.length;
        }
        throw new RuntimeError(`Propiedad desconocida '.${expr.member}'`, expr.line);
      }

      case 'MethodCall': {
        return this.evalMethodCall(expr);
      }

      case 'Cast': {
        const val = this.evalExpr(expr.expr) as JavaPrimitive;
        return this.coerceType(val, expr.targetType);
      }

      case 'Unary': {
        if (expr.op === '++' || expr.op === '--') {
          const delta = expr.op === '++' ? 1 : -1;
          return this.applyIncrement(expr.expr, delta, expr.prefix, expr.line);
        }
        const val = this.evalExpr(expr.expr) as JavaPrimitive;
        if (expr.op === '!') return !Boolean(val);
        if (expr.op === '-') return -Number(val);
        if (expr.op === '+') return +Number(val);
        throw new RuntimeError(`Operador unario desconocido '${expr.op}'`, expr.line);
      }

      case 'Binary': {
        if (expr.op === '&&') {
          const l = Boolean(this.evalExpr(expr.left));
          return l ? Boolean(this.evalExpr(expr.right)) : false;
        }
        if (expr.op === '||') {
          const l = Boolean(this.evalExpr(expr.left));
          return l ? true : Boolean(this.evalExpr(expr.right));
        }

        const left = this.evalExpr(expr.left) as JavaPrimitive;
        const right = this.evalExpr(expr.right) as JavaPrimitive;

        switch (expr.op) {
          case '+':
            if (typeof left === 'string' || typeof right === 'string') {
              return String(left) + String(right);
            }
            return Number(left) + Number(right);
          case '-':
            return Number(left) - Number(right);
          case '*':
            return Number(left) * Number(right);
          case '/': {
            const divisor = Number(right);
            if (divisor === 0) {
              throw new RuntimeError('División por cero', expr.line);
            }
            if (Number.isInteger(left) && Number.isInteger(divisor)) {
              return Math.trunc(Number(left) / divisor);
            }
            return Number(left) / divisor;
          }
          case '%':
            return Number(left) % Number(right);
          case '==':
            return left === right;
          case '!=':
            return left !== right;
          case '<':
            return Number(left) < Number(right);
          case '<=':
            return Number(left) <= Number(right);
          case '>':
            return Number(left) > Number(right);
          case '>=':
            return Number(left) >= Number(right);
          default:
            throw new RuntimeError(`Operador desconocido '${expr.op}'`, expr.line);
        }
      }

      case 'Ternary': {
        const cond = Boolean(this.evalExpr(expr.cond));
        return cond ? this.evalExpr(expr.whenTrue) : this.evalExpr(expr.whenFalse);
      }

      case 'Assign': {
        return this.evalAssign(expr);
      }

      default:
        throw new RuntimeError('Expresión no soportada', expr.line);
    }
  }

  private evalAssign(expr: Extract<Expr, { kind: 'Assign' }>): JavaPrimitive {
    const rhs = this.evalExpr(expr.value) as JavaPrimitive;

    if (expr.target.kind === 'Ident') {
      const name = expr.target.name;
      const existing = this.getVar(name, expr.line);
      if (existing.kind !== 'scalar') {
        throw new RuntimeError(`No se puede asignar un valor escalar a '${name}'`, expr.line);
      }
      const nextVal = this.computeCompound(existing.value, rhs, expr.op, existing.type, expr.line);
      this.setVar(name, { kind: 'scalar', type: existing.type, value: nextVal }, expr.line);
      this.emitStep(
        expr.line,
        `Se actualiza ${name} = ${formatVal(nextVal)}`,
        'assign',
        [],
        name
      );
      return nextVal;
    }

    if (expr.target.kind === 'ArrayAccess') {
      // Check if 2D matrix write: `mat[i][j] = val`
      if (expr.target.target.kind === 'ArrayAccess') {
        const rowIdx = Number(this.evalExpr(expr.target.target.index));
        const colIdx = Number(this.evalExpr(expr.target.index));
        const matExpr = expr.target.target.target;
        if (matExpr.kind !== 'Ident') {
          throw new RuntimeError('Destino de asignación inválido', expr.line);
        }
        const matName = matExpr.name;
        const matVal = this.getVar(matName, expr.line);
        if (matVal.kind !== 'matrix') {
          throw new RuntimeError(`'${matName}' no es una matriz`, expr.line);
        }
        if (rowIdx < 0 || rowIdx >= matVal.values.length) {
          throw new RuntimeError(`Índice de fila fuera de rango: ${rowIdx}`, expr.line);
        }
        if (colIdx < 0 || colIdx >= matVal.values[rowIdx].length) {
          throw new RuntimeError(`Índice de columna fuera de rango: ${colIdx}`, expr.line);
        }

        const prev = matVal.values[rowIdx][colIdx];
        const nextVal = this.computeCompound(prev, rhs, expr.op, matVal.elementType, expr.line);
        matVal.values[rowIdx][colIdx] = nextVal;

        if (expr.target.target.index.kind === 'Ident') {
          this.activePointers.push({
            varName: expr.target.target.index.name,
            value: rowIdx,
            targetName: matName,
            dimension: 0,
          });
        }
        if (expr.target.index.kind === 'Ident') {
          this.activePointers.push({
            varName: expr.target.index.name,
            value: colIdx,
            targetName: matName,
            dimension: 1,
          });
        }

        this.emitStep(
          expr.line,
          `Se asigna ${matName}[${rowIdx}][${colIdx}] = ${formatVal(nextVal)}`,
          'assign',
          [{ target: matName, indices: [rowIdx, colIdx], mode: 'write' }]
        );
        return nextVal;
      }

      // 1D array write: `arr[i] = val`
      const idx = Number(this.evalExpr(expr.target.index));
      if (expr.target.target.kind !== 'Ident') {
        throw new RuntimeError('Destino de asignación inválido', expr.line);
      }
      const arrName = expr.target.target.name;
      const arrVal = this.getVar(arrName, expr.line);
      if (arrVal.kind !== 'array') {
        throw new RuntimeError(`'${arrName}' no es un arreglo`, expr.line);
      }
      if (idx < 0 || idx >= arrVal.values.length) {
        throw new RuntimeError(
          `Índice fuera de rango: ${idx} en '${arrName}' (0 a ${arrVal.values.length - 1})`,
          expr.line
        );
      }

      const prev = arrVal.values[idx];
      const nextVal = this.computeCompound(prev, rhs, expr.op, arrVal.elementType, expr.line);
      arrVal.values[idx] = nextVal;

      if (expr.target.index.kind === 'Ident') {
        this.activePointers.push({
          varName: expr.target.index.name,
          value: idx,
          targetName: arrName,
          dimension: 0,
        });
      }

      this.emitStep(
        expr.line,
        `Se asigna ${arrName}[${idx}] = ${formatVal(nextVal)}`,
        'assign',
        [{ target: arrName, indices: [idx], mode: 'write' }]
      );
      return nextVal;
    }

    throw new RuntimeError('Destino de asignación inválido', expr.line);
  }

  private computeCompound(
    prev: JavaPrimitive,
    rhs: JavaPrimitive,
    op: string,
    targetType: string,
    line: number
  ): JavaPrimitive {
    let raw: JavaPrimitive;
    switch (op) {
      case '=':
        raw = rhs;
        break;
      case '+=':
        raw = typeof prev === 'string' || typeof rhs === 'string'
          ? String(prev) + String(rhs)
          : Number(prev) + Number(rhs);
        break;
      case '-=':
        raw = Number(prev) - Number(rhs);
        break;
      case '*=':
        raw = Number(prev) * Number(rhs);
        break;
      case '/=':
        if (Number(rhs) === 0) throw new RuntimeError('División por cero', line);
        raw = Number(prev) / Number(rhs);
        break;
      case '%=':
        raw = Number(prev) % Number(rhs);
        break;
      default:
        throw new RuntimeError(`Operador de asignación desconocido '${op}'`, line);
    }
    return this.coerceType(raw, targetType);
  }

  private applyIncrement(
    target: Expr,
    delta: number,
    prefix: boolean,
    line: number
  ): JavaPrimitive {
    if (target.kind === 'Ident') {
      const existing = this.getVar(target.name, line);
      if (existing.kind !== 'scalar') {
        throw new RuntimeError(`No se puede incrementar '${target.name}'`, line);
      }
      const prev = Number(existing.value);
      const next = prev + delta;
      this.setVar(target.name, { kind: 'scalar', type: existing.type, value: next }, line);
      this.emitStep(
        line,
        `Se ${delta > 0 ? 'incrementa' : 'decrementa'} ${target.name} a ${next}`,
        'assign',
        [],
        target.name
      );
      return prefix ? next : prev;
    }

    if (target.kind === 'ArrayAccess' && target.target.kind === 'Ident') {
      const arrName = target.target.name;
      const idx = Number(this.evalExpr(target.index));
      const arrVal = this.getVar(arrName, line);
      if (arrVal.kind !== 'array') {
        throw new RuntimeError(`'${arrName}' no es un arreglo`, line);
      }
      if (idx < 0 || idx >= arrVal.values.length) {
        throw new RuntimeError(`Índice fuera de rango: ${idx}`, line);
      }
      const prev = Number(arrVal.values[idx]);
      const next = prev + delta;
      arrVal.values[idx] = next;
      this.emitStep(
        line,
        `Se ${delta > 0 ? 'incrementa' : 'decrementa'} ${arrName}[${idx}] a ${next}`,
        'assign',
        [{ target: arrName, indices: [idx], mode: 'write' }]
      );
      return prefix ? next : prev;
    }

    throw new RuntimeError('Operación ++/-- inválida', line);
  }

  private evalMethodCall(expr: Extract<Expr, { kind: 'MethodCall' }>): JavaPrimitive {
    // System.out.println / System.out.print
    if (
      expr.object &&
      expr.object.kind === 'MemberAccess' &&
      expr.object.member === 'out' &&
      expr.object.target.kind === 'Ident' &&
      expr.object.target.name === 'System'
    ) {
      const text =
        expr.args.length > 0
          ? String(this.evalExpr(expr.args[0]) ?? 'null')
          : '';
      if (expr.method === 'println') {
        const fullLine = this.currentLineBuffer + text;
        this.consoleLines.push(fullLine);
        this.currentLineBuffer = '';
        this.emitStep(expr.line, `Consola imprime: "${fullLine}"`, 'print');
        return null;
      }
      if (expr.method === 'print') {
        this.currentLineBuffer += text;
        this.emitStep(expr.line, `Consola escribe: "${text}"`, 'print');
        return null;
      }
    }

    // Math.*
    if (expr.object && expr.object.kind === 'Ident' && expr.object.name === 'Math') {
      const args = expr.args.map((a) => Number(this.evalExpr(a)));
      switch (expr.method) {
        case 'max':
          return Math.max(args[0], args[1]);
        case 'min':
          return Math.min(args[0], args[1]);
        case 'abs':
          return Math.abs(args[0]);
        case 'pow':
          return Math.pow(args[0], args[1]);
        case 'sqrt':
          return Math.sqrt(args[0]);
        case 'floor':
          return Math.floor(args[0]);
        case 'ceil':
          return Math.ceil(args[0]);
        case 'round':
          return Math.round(args[0]);
        case 'random':
          return Number(Math.random().toFixed(2));
      }
    }

    // String.valueOf
    if (
      expr.object &&
      expr.object.kind === 'Ident' &&
      expr.object.name === 'String' &&
      expr.method === 'valueOf'
    ) {
      return String(this.evalExpr(expr.args[0]));
    }

    throw new RuntimeError(`Método no soportado: ${expr.method}()`, expr.line);
  }
}

export function executeJavaCode(source: string): ExecutionResult {
  try {
    const tokens = tokenize(source);
    const parser = new Parser(tokens);
    const ast = parser.parseProgram();
    const interpreter = new Interpreter();
    const steps = interpreter.run(ast);
    return { success: true, steps };
  } catch (err) {
    if (err instanceof LexerError || err instanceof ParseError || err instanceof RuntimeError) {
      return {
        success: false,
        steps: [],
        error: {
          message: err.message,
          line: err.line,
        },
      };
    }
    return {
      success: false,
      steps: [],
      error: {
        message: err instanceof Error ? err.message : 'Error inesperado al ejecutar el código',
      },
    };
  }
}
