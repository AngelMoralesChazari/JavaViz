import React from 'react';

const KEYWORDS = new Set([
  'public',
  'private',
  'protected',
  'class',
  'static',
  'void',
  'new',
  'if',
  'else',
  'for',
  'while',
  'do',
  'break',
  'continue',
  'return',
  'true',
  'false',
  'null',
]);

const TYPES = new Set([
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

const BUILTINS = new Set(['System', 'out', 'println', 'print', 'Math', 'length', 'main', 'args']);

export function highlightJavaLine(line: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let i = 0;
  const len = line.length;
  let key = 0;

  while (i < len) {
    // Single-line comment
    if (line[i] === '/' && line[i + 1] === '/') {
      nodes.push(
        <span key={key++} className="text-slate-400 dark:text-slate-500 italic">
          {line.slice(i)}
        </span>
      );
      break;
    }

    // Multi-line comment segment on this line
    if (line[i] === '/' && line[i + 1] === '*') {
      const end = line.indexOf('*/', i + 2);
      const slice = end === -1 ? line.slice(i) : line.slice(i, end + 2);
      nodes.push(
        <span key={key++} className="text-slate-400 dark:text-slate-500 italic">
          {slice}
        </span>
      );
      i += slice.length;
      continue;
    }

    // String literal
    if (line[i] === '"') {
      let j = i + 1;
      while (j < len && line[j] !== '"') {
        if (line[j] === '\\' && j + 1 < len) j += 2;
        else j++;
      }
      if (j < len) j++;
      nodes.push(
        <span key={key++} className="text-emerald-600 dark:text-emerald-400">
          {line.slice(i, j)}
        </span>
      );
      i = j;
      continue;
    }

    // Char literal
    if (line[i] === "'") {
      let j = i + 1;
      while (j < len && line[j] !== "'") {
        if (line[j] === '\\' && j + 1 < len) j += 2;
        else j++;
      }
      if (j < len) j++;
      nodes.push(
        <span key={key++} className="text-emerald-600 dark:text-emerald-400">
          {line.slice(i, j)}
        </span>
      );
      i = j;
      continue;
    }

    // Number literal
    if (/[0-9]/.test(line[i]) && (i === 0 || !/[a-zA-Z0-9_$]/.test(line[i - 1]))) {
      let j = i;
      while (j < len && /[0-9.fFdDlL]/.test(line[j])) j++;
      nodes.push(
        <span key={key++} className="text-amber-600 dark:text-amber-300 font-medium">
          {line.slice(i, j)}
        </span>
      );
      i = j;
      continue;
    }

    // Identifier / Keyword / Type
    if (/[a-zA-Z_$]/.test(line[i])) {
      let j = i;
      while (j < len && /[a-zA-Z0-9_$]/.test(line[j])) j++;
      const word = line.slice(i, j);

      if (KEYWORDS.has(word)) {
        nodes.push(
          <span key={key++} className="text-violet-600 dark:text-violet-400 font-semibold">
            {word}
          </span>
        );
      } else if (TYPES.has(word)) {
        nodes.push(
          <span key={key++} className="text-cyan-600 dark:text-cyan-300 font-semibold">
            {word}
          </span>
        );
      } else if (BUILTINS.has(word)) {
        nodes.push(
          <span key={key++} className="text-sky-600 dark:text-sky-300">
            {word}
          </span>
        );
      } else if (j < len && line[j] === '(') {
        nodes.push(
          <span key={key++} className="text-blue-600 dark:text-blue-300">
            {word}
          </span>
        );
      } else {
        nodes.push(
          <span key={key++} className="text-slate-800 dark:text-slate-100">
            {word}
          </span>
        );
      }
      i = j;
      continue;
    }

    // Operators & punctuation
    if (/[{}()[\];,.+\-*/%=<>!&|?:]/.test(line[i])) {
      nodes.push(
        <span key={key++} className="text-slate-500 dark:text-slate-400">
          {line[i]}
        </span>
      );
      i++;
      continue;
    }

    // Whitespace or other characters
    let j = i;
    while (j < len && !/[a-zA-Z0-9_$"'{ }()[\];,.+\-*/%=<>!&|?:]/.test(line[j])) {
      j++;
    }
    if (j === i) j++;
    nodes.push(<span key={key++}>{line.slice(i, j)}</span>);
    i = j;
  }

  return nodes.length > 0 ? nodes : ['\u00A0'];
}
