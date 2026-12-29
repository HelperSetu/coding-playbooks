/**
 * Splits a shell command line into simple commands. This is not a full shell
 * parser: it understands enough quoting, operators, substitutions, redirects
 * and heredocs to tell which program receives which arguments.
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0)
 */
'use strict';

const { heredocAt, heredocBody, hereStringAt, ansiString, closingParen } = require('./quoting.js');

const MAX_DEPTH = 8;

/**
 * With `windows`, backslash is literal and backtick is the escape character.
 * `complete` is false when a quote or substitution is never closed.
 * @returns {{complete: boolean, commands: {words: string[], redirects: string[],
 *   heredoc: string, piped: boolean, pipedTo: object|null}[]}}
 */
function parse(text, { windows = false } = {}, depth = 0) {
  const commands = [];
  const nested = [];
  const pending = []; // heredocs waiting for their body
  const blank = () => ({
    words: [], redirects: [], heredoc: '', piped: false, pipedTo: null, pipedFrom: null,
  });
  let command = blank();
  let complete = true;
  let arithmetic = false;
  let word = null;
  let quote = '';
  let redirect = false;
  let i = 0;

  const push = (ch) => {
    word = (word ?? '') + ch;
  };
  const endWord = () => {
    if (word === null) return;
    (redirect ? command.redirects : command.words).push(word);
    redirect = false;
    word = null;
  };
  const endCommand = (piped = false) => {
    endWord();
    redirect = false;
    const done = command;
    if (done.words.length === 0 && done.redirects.length === 0) return;
    command = blank();
    if (piped) {
      done.pipedTo = command;
      command.piped = true;
      command.pipedFrom = done;
    }
    commands.push(done);
  };
  const substitute = (body) => {
    if (depth >= MAX_DEPTH) return;
    const inner = parse(body, { windows }, depth + 1);
    nested.push(...inner.commands);
    complete &&= inner.complete;
  };
  const substituteAll = (body) => {
    for (const match of body.matchAll(/\$\(([^()]*)\)/g)) substitute(match[1]);
  };
  const readHeredocs = () => {
    for (const { tag, owner, expands } of pending.splice(0)) {
      const { body, end } = heredocBody(text, i, tag);
      i = end;
      owner.heredoc = body;
      if (expands) substituteAll(body);
    }
  };

  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1] ?? '';

    if (quote === "'") {
      if (ch === "'") quote = '';
      else push(ch);
      i += 1;
      continue;
    }
    if ((!windows && ch === '\\') || (windows && ch === '`')) {
      if (next === '\n') i += 2;
      else if (quote && !windows && !'$`"\\'.includes(next)) {
        push(ch);
        i += 1;
      } else {
        push(next);
        i += 2;
      }
      continue;
    }
    if (ch === '$' && next === '(') {
      const close = closingParen(text, i + 2, windows);
      complete &&= close !== -1;
      const end = close === -1 ? text.length : close;
      substitute(text.slice(i + 2, end));
      push(text.slice(i, end + 1));
      i = end + 1;
      continue;
    }
    if (!windows && ch === '`') {
      const end = text.indexOf('`', i + 1);
      complete &&= end !== -1;
      const stop = end === -1 ? text.length : end;
      substitute(text.slice(i + 1, stop));
      push(text.slice(i, stop + 1));
      i = stop + 1;
      continue;
    }
    if (quote === '"') {
      if (ch === '"') quote = '';
      else push(ch);
      i += 1;
      continue;
    }

    const hereString = ch === '@' ? hereStringAt(text, i) : null;
    if (hereString) {
      push(hereString.body);
      if (hereString.expands) substituteAll(hereString.body);
      i = hereString.end;
      continue;
    }
    if (!windows && ch === '$' && next === "'") {
      const ansi = ansiString(text, i + 2);
      complete &&= ansi.closed;
      push(ansi.body);
      i = ansi.end;
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      push('');
    } else if (ch === '#' && word === null) {
      const end = text.indexOf('\n', i);
      i = end === -1 ? text.length : end;
      continue;
    } else if (ch === ' ' || ch === '\t' || ch === '\r') {
      endWord();
    } else if (ch === '\n') {
      endCommand();
      i += 1;
      readHeredocs();
      continue;
    } else if (ch === '<' && next === '<') {
      const heredoc = arithmetic ? null : heredocAt(text, i);
      if (heredoc) {
        endWord();
        pending.push({ tag: heredoc.tag, owner: command, expands: heredoc.expands });
        i = heredoc.end;
        continue;
      }
      redirect = true;
      i += 1;
    } else if (ch === '>' || ch === '<') {
      if (word !== null && /^\d$/.test(word)) word = null;
      endWord();
      redirect = true;
      if (next === '&' || next === '>') i += 1;
    } else if (ch === '&' && next === '>') {
      endWord();
    } else if (ch === '|') {
      const or = next === '|';
      endCommand(!or);
      if (or || next === '&') i += 1;
    } else if (ch === ';' || ch === '&' || ch === '(' || ch === ')') {
      if (ch === '(' && next === '(') arithmetic = true;
      if (ch === ')' && next === ')') arithmetic = false;
      endCommand();
    } else {
      push(ch);
    }
    i += 1;
  }
  endCommand();
  return { commands: commands.concat(nested), complete: complete && quote === '' };
}

module.exports = { parse, MAX_DEPTH };
