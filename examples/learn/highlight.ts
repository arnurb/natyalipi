/**
 * A tiny JavaScript highlighter for the tutorial editor: comments, strings,
 * numbers, keywords and the `g.` sketch calls. It returns HTML for a <pre>
 * laid exactly under a transparent textarea, so every character keeps its
 * place; all text is escaped.
 */
const KEYWORDS = new Set(
  'const let var function return if else for while do of in new true false null undefined break continue switch case default typeof this'.split(' '),
);

const TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|('(?:\\.|[^'\\\n])*'?|"(?:\\.|[^"\\\n])*"?|`(?:\\.|[^`\\])*`?)|(\b\d+(?:\.\d+)?\b)|(\bg\.[A-Za-z_$][\w$]*)|([A-Za-z_$][\w$]*)/g;

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function highlight(code: string): string {
  let out = '';
  let last = 0;
  for (const m of code.matchAll(TOKEN)) {
    out += escapeHtml(code.slice(last, m.index));
    last = m.index! + m[0].length;
    const t = escapeHtml(m[0]);
    if (m[1]) out += `<span class="hl-c">${t}</span>`;
    else if (m[2]) out += `<span class="hl-s">${t}</span>`;
    else if (m[3]) out += `<span class="hl-n">${t}</span>`;
    else if (m[4]) out += `<span class="hl-g">${t}</span>`;
    else if (KEYWORDS.has(m[0])) out += `<span class="hl-k">${t}</span>`;
    else out += t;
  }
  // A trailing newline needs a character after it, or the pre is a line short of the textarea.
  return `${out + escapeHtml(code.slice(last))} `;
}
