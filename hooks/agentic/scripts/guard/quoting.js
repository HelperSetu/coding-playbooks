/**
 * Where quoted text, heredoc bodies and PowerShell here-strings end. An
 * apostrophe inside any of them must not hide the commands that follow.
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
 */
'use strict';

const HEREDOC = /<<-?[ \t]*(?:'([^'\n]+)'|"([^"\n]+)"|\\?([A-Za-z0-9_.-]+))/y;
const HERE_STRING = /@(['"])[ \t]*\r?\n/y;

const matchAt = (pattern, text, at) => {
  pattern.lastIndex = at;
  return pattern.exec(text);
};

/** `<<TAG` at `at`, unless it is part of `<<<`. */
function heredocAt(text, at) {
  if (text[at - 1] === '<') return null;
  const match = matchAt(HEREDOC, text, at);
  if (!match) return null;
  return {
    tag: match[1] ?? match[2] ?? match[3],
    expands: match[3] !== undefined && !match[0].includes('\\'),
    end: at + match[0].length,
  };
}

/** Lines from `from` up to the terminator line, and where reading resumes. */
function heredocBody(text, from, tag) {
  const lines = [];
  let i = from;
  while (i < text.length) {
    const end = text.indexOf('\n', i);
    const line = text.slice(i, end === -1 ? text.length : end);
    i = end === -1 ? text.length : end + 1;
    if (line.trim() === tag) break;
    lines.push(line);
  }
  return { body: lines.join('\n'), end: i };
}

/** PowerShell `@'…'@` and `@"…"@`, or null when `at` does not open one. */
function hereStringAt(text, at) {
  const open = matchAt(HERE_STRING, text, at);
  if (!open) return null;
  const from = at + open[0].length;
  const close = text.indexOf(`\n${open[1]}@`, from - 1);
  if (close === -1) return null;
  return { body: text.slice(from, Math.max(from, close)), expands: open[1] === '"', end: close + 3 };
}

/** `$'…'`, where a backslash escapes the next character. */
function ansiString(text, from) {
  let body = '';
  for (let i = from; i < text.length; i += 1) {
    if (text[i] === "'") return { body, end: i + 1, closed: true };
    if (text[i] === '\\') i += 1;
    body += text[i] ?? '';
  }
  return { body, end: text.length, closed: false };
}

/** Index of the parenthesis closing the one opened before `from`, or -1. */
function closingParen(text, from, windows) {
  const escape = windows ? '`' : '\\';
  const tags = [];
  let depth = 1;
  let quote = '';
  let arithmetic = text[from] === '(';

  for (let i = from; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (quote) {
      if (ch === escape && quote === '"') i += 1;
      else if (ch === quote) quote = '';
      continue;
    }
    const hereString = ch === '@' ? hereStringAt(text, i) : null;
    const heredoc = ch === '<' && next === '<' && !arithmetic ? heredocAt(text, i) : null;
    if (ch === escape) i += 1;
    else if (!windows && ch === '$' && next === "'") i = ansiString(text, i + 2).end - 1;
    else if (hereString) i = hereString.end - 1;
    else if (heredoc) {
      tags.push(heredoc.tag);
      i = heredoc.end - 1;
    } else if (ch === '\n' && tags.length) {
      let resume = i + 1;
      for (const tag of tags.splice(0)) resume = heredocBody(text, resume, tag).end;
      i = resume - 1;
    } else if (ch === '#' && /[\s;&|(]/.test(text[i - 1] ?? ' ')) {
      const end = text.indexOf('\n', i);
      i = (end === -1 ? text.length : end) - 1;
    } else if (ch === "'" || ch === '"') quote = ch;
    else if (ch === '(') {
      arithmetic ||= next === '(';
      depth += 1;
    } else if (ch === ')') {
      if (next === ')') arithmetic = false;
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

module.exports = { heredocAt, heredocBody, hereStringAt, ansiString, closingParen };
