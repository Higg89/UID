import React, { useState } from 'react';
import { request } from './api.js';

export default function AccountForms({ mode, user, resetToken, onProfile, onComplete }) {
  const [name, setName] = useState(user?.name ?? '');
  const [photo, setPhoto] = useState(user?.photo ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const profile = mode === 'profile';
  const reset = mode === 'reset';

  async function submit(event) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      if (profile) {
        const result = await request('/auth/profile', { method: 'PATCH', body: { name: name.trim(), photo: photo.trim() } });
        onProfile(result.user);
      } else if (reset) {
        await request('/auth/password-reset/confirm', { method: 'POST', token: null, body: { token: resetToken, password } });
        onComplete('Пароль изменён. Войдите с новым паролем.', true);
      } else {
        const { message } = await request('/auth/password-reset', { method: 'POST', token: null, body: { email: email.trim() } });
        onComplete(message);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  return <>
    <h2 id="modal-title">{profile ? 'Редактирование профиля' : reset ? 'Новый пароль' : 'Восстановление пароля'}</h2>
    <form className="form" onSubmit={submit}>
      {profile ? <>
        {user?.photo && <img className="profile-photo" src={user.photo} alt="Фото профиля" referrerPolicy="no-referrer"/>}
        <label>Имя<input required autoComplete="name" maxLength={80} value={name} onChange={e => setName(e.target.value)}/></label>
        <label>Ссылка на фото<input type="url" maxLength={500} placeholder="https://…" value={photo} onChange={e => setPhoto(e.target.value)}/></label>
      </> : reset ? <label>Новый пароль<input required type="password" autoComplete="new-password" minLength={8} maxLength={128} value={password} onChange={e => setPassword(e.target.value)}/></label>
        : <label>Электронная почта<input required type="email" autoComplete="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)}/></label>}
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="button button-dark" disabled={pending}>{profile || reset ? 'Сохранить' : 'Отправить ссылку'}</button>
    </form>
  </>;
}
