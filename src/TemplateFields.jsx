import React from 'react';

const tools = ['ChatGPT', 'GigaChat', 'Nano Banana', 'Veo'];
const conversions = ['txt2txt', 'txt2img', 'img2vid'];

function Options({ values }) {
  return values.map(value => <option key={value}>{value}</option>);
}

export function CatalogFilters({ tool, conversion, onTool, onConversion }) {
  return <div className="form-row catalog-filters">
    <label>Инструмент<select value={tool} onChange={e => onTool(e.target.value)}>
      <option value="">Все инструменты</option><Options values={tools}/>
    </select></label>
    <label>Тип конвертации<select value={conversion} onChange={e => onConversion(e.target.value)}>
      <option value="">Все типы</option><Options values={conversions}/>
    </select></label>
  </div>;
}

export function TemplateFields({ form, update }) {
  const selected = form.tools ?? [];
  function toggleTool(tool, checked) {
    update({ tools: checked ? [...selected, tool] : selected.filter(value => value !== tool) });
  }
  return <>
    <fieldset className="template-tools">
      <legend>Инструменты</legend>
      {tools.map(tool => <label className="check" key={tool}>
        <input type="checkbox" checked={selected.includes(tool)} onChange={e => toggleTool(tool, e.target.checked)}/>{tool}
      </label>)}
    </fieldset>
    <label>Тип конвертации<select value={form.conversion_type ?? 'txt2txt'} onChange={e => update({ conversion_type: e.target.value })}>
      <Options values={conversions}/>
    </select></label>
    <label>Пример результата (необязательно)<textarea maxLength={1000} rows={2} value={form.result ?? ''} onChange={e => update({ result: e.target.value })}/></label>
  </>;
}
