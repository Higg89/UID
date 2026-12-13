import React, { useEffect, useMemo, useRef, useState } from 'react';
import './styles.css';
import { getToken, setToken, request } from './api.js';
import { CatalogFilters, TemplateFields } from './TemplateFields.jsx';
import AccountForms from './AccountForms.jsx';
import AccountAvatar from './AccountAvatar.jsx';
const PromptEditor = React.lazy(() => import('./PromptEditor.jsx'));
const Research = React.lazy(() => import('./Research.jsx'));

const examples = [
  { id: '1', title: 'Разбор сложной темы', category: 'Обучение', technique: 'Объяснение простыми словами', description: 'Превратите сложную концепцию в понятное объяснение с примерами из жизни.', prompt: 'Объясни мне [тема] простыми словами, как будто я только начинаю изучать её. Используй аналогии из повседневной жизни и приведи 3 примера. В конце задай мне несколько вопросов для проверки понимания.', author: 'Команда Promptly', published: true },
  { id: '2', title: 'Идеи для нового проекта', category: 'Креатив', technique: 'Мозговой штурм', description: 'Найдите неожиданные направления и разверните идеи в работающие концепции.', prompt: 'Предложи 10 оригинальных идей для проекта на тему [тема]. Для каждой опиши целевую аудиторию, главную ценность и первый шаг к реализации. Избегай очевидных решений.', author: 'Команда Promptly', published: true },
  { id: '3', title: 'Текст, который цепляет', category: 'Тексты', technique: 'Ролевая модель', description: 'Создайте содержательный текст с нужным тоном и понятной структурой.', prompt: 'Ты опытный редактор. Напиши текст на тему [тема] для аудитории [аудитория]. Тон: [тон]. Используй ясную структуру, конкретные примеры и закончи текст призывом к действию.', author: 'Команда Promptly', published: true },
  { id: '4', title: 'План достижения цели', category: 'Продуктивность', technique: 'Пошаговое мышление', description: 'Разбейте амбициозную цель на последовательные и выполнимые шаги.', prompt: 'Помоги мне достичь цели [цель] за [срок]. Разбей её на этапы, предложи конкретные действия и критерии прогресса. Учитывай возможные препятствия и способы их преодоления.', author: 'Команда Promptly', published: true },
  { id: '5', title: 'Конструктивная обратная связь', category: 'Работа', technique: 'Задание контекста', description: 'Получите полезный взгляд со стороны и конкретные рекомендации по улучшению.', prompt: 'Проанализируй мою работу: [вставьте текст]. Сначала отметь сильные стороны, затем предложи конкретные улучшения. Объясни каждую рекомендацию и приведи примеры.', author: 'Команда Promptly', published: true },
  { id: '6', title: 'Личный наставник', category: 'Обучение', technique: 'Диалог', description: 'Составьте персональный маршрут обучения с учётом ваших знаний и целей.', prompt: 'Выступи моим наставником по теме [тема]. Сначала задай вопросы о моём уровне, целях и доступном времени. Затем составь персональный план обучения с практическими заданиями.', author: 'Команда Promptly', published: true },
];
const categories = ['Все', 'Обучение', 'Креатив', 'Тексты', 'Продуктивность', 'Работа'];
const blank = { title: '', category: 'Обучение', technique: '', description: '', prompt: '', result: '', tools: [], conversion_type: 'txt2txt', published: false };
function mergeItems(publicItems, mine, user) {
  const owned = mine.map(item => ({ ...item, owner: user.email }));
  const ids = new Set(owned.map(item => item.id));
  return [...owned, ...publicItems.filter(item => !ids.has(item.id))];
}
function Icon({ name, size = 20 }) { const paths = { search: <><circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/></>, plus: <path d="M12 5v14M5 12h14"/>, arrow: <path d="M5 12h14m-6-6 6 6-6 6"/>, copy: <><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>, user: <><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></>, close: <path d="m6 6 12 12M18 6 6 18"/>, spark: <path d="m12 3 1.8 5.7L19.5 10l-5.7 1.8L12 18l-1.8-6.2L4.5 10l5.7-1.3L12 3Zm6 12 .8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8L18 15Z"/>, share: <><path d="M12 15V4m-4 4 4-4 4 4"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></>, book: <><path d="M12 6c-2-2-5-2-8-1v13c3-1 6-1 8 1m0-13c2-2 5-2 8-1v13c-3-1-6-1-8 1m0-13v13"/></> }; return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>; }

export default function App() {
  const [items, setItems] = useState([]);
  const [user, setUser] = useState(null);
  const [page, setPage] = useState('catalog');
  const [query, setQuery] = useState(''); const [category, setCategory] = useState('Все');
  const [tool, setTool] = useState(''); const [conversion, setConversion] = useState('');
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('reset') ?? '');
  const [modal, setModal] = useState(resetToken ? 'reset' : null); const [selected, setSelected] = useState(null); const [form, setForm] = useState(blank); const [auth, setAuth] = useState({ name: '', email: '', password: '' }); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [favorites, setFavorites] = useState(null);
  const [favoritePending, setFavoritePending] = useState(false);
  useEffect(() => {
    let active = true;
    const url = new URL(window.location.href);
    if (new URLSearchParams(url.hash.slice(1)).has('reset')) {
      url.hash = '';
      window.history.replaceState(null, '', url);
    }
    async function init() {
      let currentUser = null;
      if (getToken()) {
        try { currentUser = (await request('/auth/me')).user; }
        catch (err) { if (err.status === 401) setToken(null); else if (active) setNotice(err.message); }
      }
      if (!active) return;
      setUser(currentUser);
      let myIds = new Set();
      try {
        const [publicData, mineData] = await Promise.all([request('/templates'), currentUser ? request('/templates/mine') : Promise.resolve({ templates: [] })]);
        myIds = new Set(mineData.templates.map(item => item.id));
        if (active) setItems(mergeItems(publicData.templates, mineData.templates, currentUser));
      } catch (err) { if (active) setNotice(err.message); }
      const id = new URLSearchParams(window.location.search).get('template');
      if (id) {
        try {
          const { template } = await request(`/templates/${encodeURIComponent(id)}`);
          if (active) { setSelected(myIds.has(template.id) ? { ...template, owner: currentUser.email } : template); setModal('detail'); }
        } catch (err) { if (active) setNotice(err.message); }
      }
    }
    init();
    return () => { active = false; };
  }, []);
  const userEmail = user?.email;
  useEffect(() => {
    if (!userEmail) return;
    let active = true;
    request('/favorites').then(({ templates }) => {
      if (active) setFavorites(new Set(templates.map(item => item.id)));
    }).catch(err => { if (active) setNotice(err.message); });
    return () => { active = false; };
  }, [userEmail]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 3000); return () => clearTimeout(timer); }, [notice]);
  const dialogRef = useRef(null);
  const previousFocus = useRef(null);
  useEffect(() => {
    if (!modal) return;
    if (!previousFocus.current) previousFocus.current = document.activeElement;
    const dialog = dialogRef.current;
    dialog?.querySelector('button, input, select, textarea')?.focus();
    const handler = e => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key !== 'Tab' || !dialog) return;
      const focusable = [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')].filter(el => el.getClientRects().length);
      if (!focusable.length) { e.preventDefault(); return; }
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [modal]);
  useEffect(() => { if (!modal && previousFocus.current) { previousFocus.current.focus(); previousFocus.current = null; } }, [modal]);
  const visible = useMemo(() => items.filter(item => {
    const inSection = page === 'account' ? item.owner === user?.email && !!user : page === 'favorites' ? item.published && favorites?.has(item.id) : item.published;
    return inSection && (category === 'Все' || item.category === category) && (!tool || item.tools?.includes(tool)) && (!conversion || item.conversion_type === conversion) && `${item.title} ${item.description} ${item.technique} ${item.prompt}`.toLowerCase().includes(query.toLowerCase().trim());
  }), [items, page, user, category, query, tool, conversion, favorites]);
  function close() { setModal(null); setError(''); setResetToken(''); }
  function navigate(next) { setPage(next); setQuery(''); setCategory('Все'); setTool(''); setConversion(''); }
  function updateForm(values) { setForm(current => ({ ...current, ...values })); }
  function create() { if (!user) { setModal('login'); setError('Войдите, чтобы создать шаблон.'); return; } setForm(blank); setSelected(null); setModal('edit'); }
  async function refreshItems(currentUser) {
    const [catalog, mine] = await Promise.all([request('/templates'), currentUser ? request('/templates/mine') : Promise.resolve({ templates: [] })]);
    setItems(mergeItems(catalog.templates, mine.templates, currentUser));
  }
  async function save(e) {
    e.preventDefault(); setError('');
    const body = Object.fromEntries(Object.keys(blank).map(key => [key, form[key]]));
    try {
      await request(selected ? `/templates/${encodeURIComponent(selected.id)}` : '/templates', { method: selected ? 'PATCH' : 'POST', body });
      await refreshItems(user);
      close(); navigate('account'); setNotice(selected ? 'Шаблон сохранён' : 'Шаблон создан');
    } catch (err) { setError(err.message); setNotice(err.message); }
  }
  async function login(e) {
    e.preventDefault(); setError('');
    try {
      const body = { email: auth.email.trim().toLowerCase(), password: auth.password, ...(modal === 'register' ? { name: auth.name.trim() } : {}) };
      const result = await request(`/auth/${modal}`, { method: 'POST', body, token: null });
      setToken(result.token); setUser(result.user); setAuth({ name: '', email: '', password: '' }); close(); setNotice('Вы вошли в аккаунт');
      try { await refreshItems(result.user); } catch (err) { setNotice(err.message); }
    } catch (err) { setError(err.message); }
  }
  async function logout() {
    try { await request('/auth/logout', { method: 'POST' }); }
    catch (err) { if (err.status !== 401) { setNotice(err.message); return; } }
    setToken(null); setUser(null); setFavorites(null); navigate('catalog');
    close();
    try { await refreshItems(null); } catch (err) { setItems([]); setNotice(err.message); }
  }
  async function toggleFavorite(item) {
    setFavoritePending(true);
    try {
      const favorite = favorites.has(item.id);
      await request(`/templates/${encodeURIComponent(item.id)}/favorite`, { method: favorite ? 'DELETE' : 'POST' });
      setFavorites(previous => {
        const next = new Set(previous);
        if (favorite) next.delete(item.id); else next.add(item.id);
        return next;
      });
      setNotice(favorite ? 'Удалено из избранного' : 'Добавлено в избранное');
    } catch (err) { setNotice(err.message); }
    finally { setFavoritePending(false); }
  }
  function saveProfile(updatedUser) {
    setUser(updatedUser);
    setItems(previous => previous.map(item => item.owner === updatedUser.email ? { ...item, author: updatedUser.name, author_photo: updatedUser.photo } : item));
    close();
    setNotice('Профиль сохранён');
  }
  function accountDeleted() {
    setToken(null); setUser(null); setFavorites(null);
    setItems(previous => previous.filter(item => item.published && item.owner !== user.email));
    setSelected(null); setForm(blank);
    close(); navigate('catalog'); setNotice('Аккаунт удалён');
  }
  function accountFormComplete(message, shouldLogout = false) {
    close();
    setNotice(message);
    if (shouldLogout) {
      setToken(null); setUser(null); setFavorites(null); setResetToken(''); navigate('catalog');
      setItems(previous => previous.filter(item => item.published));
    }
  }
  async function copy(text, message) { try { await navigator.clipboard.writeText(text); setNotice(message); } catch { setNotice('Не удалось скопировать. Проверьте доступ к буферу обмена.'); } }
  function share(item) { const url = new URL(window.location.href); url.search = ''; url.searchParams.set('template', item.id); copy(url.toString(), 'Ссылка скопирована'); }
  async function remove(item) { if (!window.confirm(`Удалить шаблон «${item.title}»?`)) return; try { await request(`/templates/${encodeURIComponent(item.id)}`, { method: 'DELETE' }); setItems(prev => prev.filter(x => x.id !== item.id)); close(); setNotice('Шаблон удалён'); } catch (err) { setNotice(err.message); } }
  const openItem = item => { setSelected(item); setModal('detail'); };
  return <div className="app">
     <header className="header"><div className="header-inner"><button className="brand" onClick={() => navigate('catalog')} aria-label="Promptly — на главную"><span className="brand-mark"><Icon name="spark" size={19}/></span>promptly<span className="brand-dot">.</span></button><nav className="nav" aria-label="Основная навигация"><button className={page === 'catalog' ? 'active' : ''} onClick={() => navigate('catalog')}>Каталог</button><button className={page === 'research' ? 'active' : ''} onClick={() => navigate('research')}>Исследования</button><button className={page === 'account' ? 'active' : ''} onClick={() => user ? navigate('account') : setModal('login')}>Мои шаблоны</button>{user && <button className={page === 'favorites' ? 'active' : ''} onClick={() => navigate('favorites')}>Избранное</button>}</nav><div className="header-actions"><button className="login-button" onClick={() => user ? setModal('profile') : setModal('login')}>{user && <AccountAvatar name={user.name} photo={user.photo}/>}<span>{user ? user.name : 'Войти'}</span></button><button className="button button-dark header-create" onClick={create}><Icon name="plus" size={17}/> Создать шаблон</button></div></div></header>
     <main>{page === 'catalog' ? <><section className="hero"><div className="hero-inner"><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-dot"/> ВАША БИБЛИОТЕКА ПРОМПТОВ</div><h1>Хороший ответ<br/>начинается с <em>вопроса.</em></h1><p>Исследуйте техники промптинга, находите вдохновение и создавайте запросы, которые работают.</p><div className="hero-actions"><button className="button button-dark" onClick={() => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })}>Исследовать каталог <Icon name="arrow" size={18}/></button><button className="button button-light" onClick={create}><Icon name="plus" size={18}/> Создать свой</button></div><div className="hero-note"><span className="avatar-stack"><i>А</i><i>М</i><i>К</i></span><span>Пространство для ваших лучших идей</span></div></div><div className="hero-art" aria-hidden="true"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-spark spark-one">✳</div><div className="art-spark spark-two">✦</div><div className="art-card back-card"><span/><span/><span/></div><div className="art-card front-card"><div className="art-card-top"><span className="art-icon">✳</span><span className="art-dots">•••</span></div><div className="art-label">ИДЕЯ → РЕЗУЛЬТАТ</div><div className="art-title">Спросите<br/>по-другому<span>.</span></div><div className="art-lines"><i/><i/><i/></div><div className="art-bottom"><span>ВАШ ПРОМПТ ГОТОВ</span><b>↗</b></div></div><div className="art-badge">✦ <span>Больше, чем<br/><b>просто запрос</b></span></div></div></div></section><section className="intro-strip"><div><span className="strip-icon"><Icon name="spark"/></span><p><b>Думайте шире</b><small>Находите новые подходы</small></p></div><div><span className="strip-icon"><Icon name="book"/></span><p><b>Учитесь на примерах</b><small>Изучайте техники промптинга</small></p></div><div><span className="strip-icon"><Icon name="share"/></span><p><b>Делитесь находками</b><small>Создавайте свою коллекцию</small></p></div></section></> : page === 'account' ? <section className="account-heading"><div><div className="eyebrow"><span className="eyebrow-dot"/> ВАШЕ ПРОСТРАНСТВО</div><h1>Мои шаблоны<span className="accent">.</span></h1><p>Создавайте, редактируйте и делитесь своими идеями.</p></div><div className="account-actions"><button className="button button-dark" onClick={create}><Icon name="plus" size={18}/> Создать шаблон</button></div></section> : null}
     {page === 'research' ? <React.Suspense fallback={<p role="status">Загружаем исследования…</p>}><Research/></React.Suspense> : <section className="catalog" id="catalog"><div className="section-heading"><div><div className="eyebrow"><span className="eyebrow-dot"/> {page === 'catalog' ? 'КОЛЛЕКЦИЯ ИДЕЙ' : page === 'favorites' ? 'СОХРАНЁННЫЕ ИДЕИ' : 'ЛИЧНАЯ КОЛЛЕКЦИЯ'}</div><h2>{page === 'catalog' ? 'Найдите свой промпт' : page === 'favorites' ? 'Избранное' : 'Ваша коллекция'}<span className="accent">.</span></h2><p>{page === 'catalog' ? 'Готовые шаблоны для задач, идей и новых открытий.' : page === 'favorites' ? 'Шаблоны других авторов, сохранённые вами.' : 'Все ваши шаблоны в одном месте.'}</p></div><span className="count">{visible.length} {visible.length === 1 ? 'шаблон' : visible.length >= 2 && visible.length <= 4 ? 'шаблона' : 'шаблонов'}</span></div><div className="filters"><div className="category-list" aria-label="Категории">{categories.map(c => <button key={c} className={category === c ? 'selected' : ''} aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>)}</div><label className="search"><Icon name="search" size={19}/><span className="sr-only">Поиск шаблонов</span><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Поиск шаблонов..."/></label></div><CatalogFilters tool={tool} conversion={conversion} onTool={setTool} onConversion={setConversion}/><div className="cards">{visible.map((item, i) => <article className="card" key={item.id}><div className="card-top"><span className={`category-tag tone-${categories.indexOf(item.category) % 5}`}>{item.category}</span><span className="card-number">{String(i + 1).padStart(2, '0')} / {String(visible.length).padStart(2, '0')}</span></div><button className="card-title" onClick={() => openItem(item)}>{item.title}</button><p className="card-description">{item.description}</p><div className="technique"><span>ТЕХНИКА</span><b>✳ &nbsp;{item.technique}</b></div><div className="card-footer"><span className="author"><AccountAvatar name={item.author} photo={item.author_photo}/><span>{item.author}{page === 'account' && <small>{item.published ? 'Опубликован' : 'Черновик'}</small>}</span></span><button className="round-button" aria-label={`Открыть ${item.title}`} onClick={() => openItem(item)}><Icon name="arrow" size={18}/></button></div></article>)}</div>{visible.length === 0 && <div className="empty"><span>✳</span><h3>Здесь пока пусто</h3><p>{page === 'account' && !query && category === 'Все' ? 'Создайте свой первый шаблон и сохраните удачную идею.' : page === 'favorites' ? 'Сохраняйте понравившиеся опубликованные шаблоны.' : 'Попробуйте изменить фильтры или поисковый запрос.'}</p>{page === 'account' && <button className="button button-dark" onClick={create}><Icon name="plus" size={18}/> Создать шаблон</button>}</div>}</section>}
    <section className="cta"><div><div className="eyebrow"><span className="eyebrow-dot"/> ЕСТЬ СВОЯ ИДЕЯ?</div><h2>Делитесь тем, что работает<span>.</span></h2><p>Создайте свой шаблон и помогите другим находить лучшие ответы.</p></div><button className="button button-dark" onClick={create}>Создать шаблон <Icon name="arrow" size={18}/></button><span className="cta-star" aria-hidden="true">✳</span></section></main><footer><div className="footer-inner"><button className="brand" onClick={() => navigate('catalog')}><span className="brand-mark"><Icon name="spark" size={17}/></span>promptly<span className="brand-dot">.</span></button><p>Искусство задавать правильные вопросы.</p><span>Сделано для любопытных ✳</span></div></footer>
    {notice && <div className="toast" role="status">{notice}</div>}
     {modal && <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}><section ref={dialogRef} className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button className="modal-close" onClick={close} aria-label="Закрыть"><Icon name="close"/></button>{(modal === 'login' || modal === 'register') && <><div className="eyebrow"><span className="eyebrow-dot"/> РАДЫ ВАС ВИДЕТЬ</div><h2 id="modal-title">{modal === 'login' ? 'С возвращением' : 'Создать аккаунт'}<span className="accent">.</span></h2><p className="modal-sub">{modal === 'login' ? 'Войдите, чтобы сохранять свои идеи.' : 'Собирайте и публикуйте свои лучшие промпты.'}</p><form onSubmit={login} className="form">{modal === 'register' && <label>Имя<input required value={auth.name} onChange={e => setAuth({ ...auth, name: e.target.value })} placeholder="Как вас зовут?"/></label>}<label>Электронная почта<input type="email" required value={auth.email} onChange={e => setAuth({ ...auth, email: e.target.value })} placeholder="hello@example.com"/></label><label>Пароль<input type="password" required minLength="8" maxLength="128" value={auth.password} onChange={e => setAuth({ ...auth, password: e.target.value })} placeholder="Не менее 8 символов"/></label>{error && <p className="error" role="alert">{error}</p>}<button className="button button-dark full" type="submit">{modal === 'login' ? 'Войти' : 'Зарегистрироваться'} <Icon name="arrow" size={18}/></button></form>{modal === 'login' && <p className="switch-auth"><button onClick={() => setModal('forgot')}>Забыли пароль?</button></p>}<p className="switch-auth">{modal === 'login' ? 'Нет аккаунта?' : 'Уже есть аккаунт?'} <button onClick={() => { setModal(modal === 'login' ? 'register' : 'login'); setError(''); }}>{modal === 'login' ? 'Зарегистрироваться' : 'Войти'}</button></p></>}
    {['profile', 'forgot', 'reset'].includes(modal) && <AccountForms key={modal} mode={modal} user={user} resetToken={resetToken} onProfile={saveProfile} onComplete={accountFormComplete} onLogout={logout} onDelete={accountDeleted}/>}{modal === 'detail' && selected && <><div className="detail-top"><span className="category-tag tone-1">{selected.category}</span><span className="detail-tech">✳ {selected.technique}</span></div><h2 id="modal-title">{selected.title}<span className="accent">.</span></h2><p className="modal-sub">{selected.description}</p>{selected.conversion_type && <p className="detail-author">{[selected.conversion_type, ...(selected.tools ?? [])].join(' · ')}</p>}<div className="prompt-box"><div className="prompt-heading"><span>ТЕКСТ ПРОМПТА</span><button onClick={() => copy(selected.prompt, 'Промпт скопирован')}><Icon name="copy" size={16}/> Копировать</button></div><p>{selected.prompt}</p></div>{selected.result && <div className="prompt-box example-result"><h3>Пример результата</h3><p>{selected.result}</p></div>}<div className="detail-author detail-author--avatar"><AccountAvatar name={selected.author} photo={selected.author_photo}/><span>Автор: <b>{selected.author}</b></span>{selected.owner === user?.email && <span> · {selected.published ? 'Опубликован' : 'Черновик'}</span>}</div><div className="detail-actions"><button className="button button-dark" onClick={() => copy(selected.prompt, 'Промпт скопирован')}><Icon name="copy" size={17}/> Скопировать</button>{selected.published && <button className="button button-light" onClick={() => share(selected)}><Icon name="share" size={17}/> Поделиться</button>}{user && selected.published && selected.owner !== user.email && <button type="button" className="button button-light" disabled={!favorites || favoritePending} onClick={() => toggleFavorite(selected)}>{favorites?.has(selected.id) ? 'Убрать из избранного' : 'В избранное'}</button>}{user && selected.owner === user.email && <><button className="button button-light" onClick={() => { setForm({ ...blank, ...selected }); setModal('edit'); }}>Редактировать</button><button className="delete-button" onClick={() => remove(selected)}>Удалить</button></>}</div></>}
    {modal === 'edit' && <><div className="eyebrow"><span className="eyebrow-dot"/> ВАША ИДЕЯ</div><h2 id="modal-title">{selected ? 'Редактировать шаблон' : 'Новый шаблон'}<span className="accent">.</span></h2><p className="modal-sub">Добавьте детали, чтобы к вашей идее было легко вернуться.</p><form className="form" onSubmit={save}><label>Название<input required maxLength="80" value={form.title} onChange={e => updateForm({ title: e.target.value })} placeholder="Например, генератор идей"/></label><div className="form-row"><label>Категория<select value={form.category} onChange={e => updateForm({ category: e.target.value })}>{categories.slice(1).map(c => <option key={c}>{c}</option>)}</select></label><label>Техника<input required maxLength="60" value={form.technique} onChange={e => updateForm({ technique: e.target.value })} placeholder="Например, ролевая модель"/></label></div><label>Краткое описание<textarea required maxLength="180" rows="2" value={form.description} onChange={e => updateForm({ description: e.target.value })} placeholder="Для чего пригодится этот шаблон?"/></label><TemplateFields form={form} update={updateForm}/><React.Suspense fallback={<p>Загрузка редактора…</p>}><PromptEditor label="Текст промпта" required maxLength={20000} rows="5" value={form.prompt} onChange={value => updateForm({ prompt: value })} placeholder="Напишите ваш запрос. Используйте {{переменная}} для переменных."/></React.Suspense><label className="check"><input type="checkbox" checked={form.published} onChange={e => updateForm({ published: e.target.checked })}/><span><b>Опубликовать в каталоге</b><small>Шаблон станет виден всем пользователям каталога.</small></span></label>{error && <p className="error" role="alert">{error}</p>}<button className="button button-dark full" type="submit">Сохранить шаблон <Icon name="arrow" size={18}/></button></form></>}
    </section></div>}
  </div>;
}
