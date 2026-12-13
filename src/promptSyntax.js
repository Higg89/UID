// Tokens contain only text; rendering them as React children keeps markup inert.
const TOKEN_PATTERN = /`[^`\n]*`|\{\{[^{}\n]+\}\}|<\/?[A-Za-z][^<>\n]*?>|\+\+\+Format\b|"(?:\\.|[^"\\])*"(?=\s*:)|(?<=:)\s*(?:"(?:\\.|[^"\\])*"|(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)\b)|\b[A-Z][A-Z0-9_]{1,}\b|[∈∩∪¬→⊕—]/g;

export function tokenizePrompt(value = '') {
  const text = String(value ?? '');
  const tokens = [];
  const add = (type, content) => {
    if (content) tokens.push({ type, content });
  };

  for (const line of text.match(/[^\n]*\n|[^\n]+/g) || []) {
    if (/^[ \t]*-{3,}[ \t]*\r?\n?$/.test(line)) {
      add('operator', line);
      continue;
    }
    if (/^\s*##(?:\s|$)/.test(line)) {
      add('heading', line);
      continue;
    }
    TOKEN_PATTERN.lastIndex = 0;
    let index = 0;
    let match;
    while ((match = TOKEN_PATTERN.exec(line))) {
      add('text', line.slice(index, match.index));
      const content = match[0];
      let type = 'operator';
      if (content.startsWith('`')) type = 'code';
      else if (content.startsWith('{{')) type = 'variable';
      else if (content.startsWith('<')) type = 'xml';
      else if (content.startsWith('+++')) type = 'format';
      else if (line[match.index - 1] === ':') type = 'json-value';
      else if (content.startsWith('"')) type = 'json-key';
      else if (/^[A-Z]/.test(content)) type = 'caps';
      add(type, content);
      index = match.index + content.length;
    }
    add('text', line.slice(index));
  }
  return tokens;
}
