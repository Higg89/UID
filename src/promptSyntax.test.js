import { describe, expect, it } from 'vitest';
import { tokenizePrompt } from './promptSyntax';

describe('tokenizePrompt', () => {
  it('preserves all input exactly, including empty lines and trailing newline', () => {
    const input = '## Heading\n\nHello {{name}}\n';
    expect(tokenizePrompt(input).map((token) => token.content).join('')).toBe(input);
    expect(tokenizePrompt('')).toEqual([]);
  });

  it('identifies supported syntax without interpreting markup', () => {
    const input = '## Heading\n— → <tag> {{var}} CAPS ∈ ∩ ∪ ¬ ⊕ `code` +++Format\n{"key": "value", "n": 42, "ok": true}';
    const tokens = tokenizePrompt(input);
    for (const type of ['heading', 'operator', 'xml', 'variable', 'caps', 'code', 'format', 'json-key', 'json-value']) {
      expect(tokens.some((token) => token.type === type)).toBe(true);
    }
    expect(tokens.map((token) => token.content).join('')).toBe(input);
    expect(tokens).toContainEqual({ type: 'json-value', content: ' "value"' });
  });

  it('gives inline code precedence over other syntax', () => {
    expect(tokenizePrompt('`{{var}} <tag>`')).toEqual([
      { type: 'code', content: '`{{var}} <tag>`' },
    ]);
  });
});
