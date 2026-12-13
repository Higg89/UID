// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import PromptEditor from './PromptEditor.jsx';

afterEach(cleanup);

describe('PromptEditor', () => {
  it('inserts examples and replaces the selection with a highlighted snippet', async () => {
    function Controlled() {
      const [value, setValue] = useState('');
      return <PromptEditor value={value} onChange={setValue} maxLength={300}/>;
    }
    render(<Controlled />);
    const input = screen.getByLabelText('Prompt');
    const load = screen.getByRole('button', { name: 'Загрузить пример' });
    fireEvent.click(load);
    expect(input.value).toContain('## Задача');
    expect(load.disabled).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(input));
    input.select();
    fireEvent.click(screen.getByRole('button', { name: 'Разделитель' }));
    expect(input.value).toBe('\n---\n');
    expect(document.querySelector('.prompt-editor__token--operator').textContent).toBe('---\n');
  });
  it('renders accessible labels, descriptions and inert highlighted text', () => {
    const value = '## Heading\nHello {{name}} <img src=x> `code`';
    const { container } = render(<PromptEditor id="prompt" label="Your prompt" description="Enter a prompt" aria-describedby="hint" value={value} required />);
    const input = screen.getByLabelText('Your prompt');
    expect(input.id).toBe('prompt');
    expect(input.getAttribute('aria-describedby')).toBe('hint prompt-description');
    expect(input.required).toBe(true);
    expect(input.getAttribute('spellcheck')).toBe('false');
    const overlay = container.querySelector('.prompt-editor__overlay');
    expect(overlay.getAttribute('aria-hidden')).toBe('true');
    expect(overlay.textContent).toBe(value);
    expect(overlay.querySelector('img')).toBeNull();
    expect(overlay.querySelector('.prompt-editor__token--variable').textContent).toBe('{{name}}');
  });

  it('updates a controlled value and forwards the change event', () => {
    const onChange = vi.fn();
    function Controlled() {
      const [value, setValue] = useState('');
      return <PromptEditor value={value} onChange={(next, event) => { onChange(next, event); setValue(next); }} />;
    }
    const { container } = render(<Controlled />);
    const input = screen.getByLabelText('Prompt');
    fireEvent.change(input, { target: { value: 'Hello {{world}}' } });
    expect(onChange).toHaveBeenCalledWith('Hello {{world}}', expect.anything());
    expect(input.value).toBe('Hello {{world}}');
    expect(container.querySelector('.prompt-editor__overlay').textContent).toBe(input.value);
  });

  it('synchronizes scrolling and forwards the scroll callback', () => {
    const onScroll = vi.fn();
    const { container } = render(<PromptEditor onScroll={onScroll} className="custom" />);
    const input = screen.getByLabelText('Prompt');
    input.scrollTop = 45;
    input.scrollLeft = 12;
    fireEvent.scroll(input);
    const overlay = container.querySelector('.prompt-editor__overlay');
    expect(overlay.scrollTop).toBe(45);
    expect(overlay.scrollLeft).toBe(12);
    expect(onScroll).toHaveBeenCalledOnce();
    expect(container.firstChild.className).toContain('custom');
    expect(input.id).toMatch(/^prompt-editor-/);
    expect(input.hasAttribute('aria-describedby')).toBe(false);
    fireEvent.change(input, { target: { value: 'no handler' } });
  });
});
