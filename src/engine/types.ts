export type JavaPrimitive = number | string | boolean | null;

export interface ArrayHighlight {
  target: string; // variable name of array or matrix
  indices: number[]; // [i] for 1D, [i, j] for 2D, or [] for whole array creation
  mode: 'create' | 'read' | 'write' | 'pointer';
  label?: string;
}

export interface VariableSnapshot {
  name: string;
  type: string;
  value: JavaPrimitive;
  changed?: boolean;
}

export interface ArraySnapshot {
  name: string;
  elementType: string;
  values: JavaPrimitive[];
  length: number;
}

export interface MatrixSnapshot {
  name: string;
  elementType: string;
  values: JavaPrimitive[][];
  rows: number;
  cols: number;
}

export interface IndexPointer {
  varName: string;
  value: number;
  targetName: string;
  dimension: 0 | 1; // 0 = array index or matrix row, 1 = matrix col
}

export interface ExecutionStep {
  stepIndex: number;
  line: number; // 1-based line number in source code
  description: string;
  variables: VariableSnapshot[];
  arrays: ArraySnapshot[];
  matrices: MatrixSnapshot[];
  highlights: ArrayHighlight[];
  pointers: IndexPointer[];
  consoleOutput: string[];
  actionType: 'declare' | 'assign' | 'read' | 'loop' | 'condition' | 'print' | 'complete' | 'info';
}

export interface ExecutionResult {
  success: boolean;
  steps: ExecutionStep[];
  error?: {
    message: string;
    line?: number;
  };
}
