import React, { useEffect, useState } from 'react';
import { request } from './api.js';

export default function Research() {
  const [sections, setSections] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    request('/research', { token: null }).then(({ research }) => {
      if (active) setSections(research);
    }).catch(err => {
      if (active) setError(err.message);
    });
    return () => { active = false; };
  }, []);

  return <section className="catalog research" aria-labelledby="research-title">
    <h1 id="research-title">Исследования</h1>
    <p>Подборка материалов по промпт-инжинирингу. Описания взяты из учебного списка; сверяйте выводы и ограничения с оригиналом.</p>
    {error ? <p role="alert">{error}</p> : !sections && <p role="status">Загружаем исследования…</p>}
    {sections?.map(({ category, overview, papers }) => <details key={category}>
      <summary>{category} ({papers.length})</summary>
      <p>{overview}</p>
      <ul>{papers.map(({ id, description }) => <li key={id}>
        {description}{' '}<a href={`https://arxiv.org/pdf/${id}`}>PDF на arXiv ({id})</a>
      </li>)}</ul>
    </details>)}
  </section>;
}
