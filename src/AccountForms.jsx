import React, { useState } from 'react';
import { request } from './api.js';

export default function AccountForms({ mode, user, resetToken, onProfile, onComplete, onLogout, onDelete }) {
  const [name, setName] = useState(user?.name ?? '');
  const [photo, setPhoto] = useState(user?.photo ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const busy = pending || deleting || readingPhoto;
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

  async function choosePhoto(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      setError('Выберите PNG или JPEG-файл.');
      return;
    }
    if (file.size > 5_000_000) {
      setError('Размер файла не должен превышать 5 МБ.');
      return;
    }
    setReadingPhoto(true);
    const url = URL.createObjectURL(file);
    const image = new Image();
    try {
      image.src = url;
      await image.decode();
      if (image.naturalWidth !== 150 || image.naturalHeight !== 150) {
        throw new Error('Фото должно иметь размер ровно 150×150 пикселей.');
      }
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 150;
      canvas.getContext('2d').drawImage(image, 0, 0);
      setPhoto(canvas.toDataURL('image/png'));
      setError('');
    } catch (err) {
      setError(err instanceof DOMException ? 'Не удалось прочитать изображение.' : err.message);
    } finally {
      URL.revokeObjectURL(url);
      setReadingPhoto(false);
    }
  }

  async function deleteAccount() {
    if (!window.confirm('Удалить аккаунт и все созданные шаблоны? Это действие нельзя отменить.')) return;
    setDeleting(true);
    setError('');
    try {
      await request('/auth/account', { method: 'DELETE' });
      onDelete();
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  }

  async function logout() {
    setPending(true);
    try {
      await onLogout();
    } finally {
      setPending(false);
    }
  }

  return <>
    <h2 id="modal-title">{profile ? 'Редактирование профиля' : reset ? 'Новый пароль' : 'Восстановление пароля'}</h2>
    <form className="form" onSubmit={submit}>
      {profile ? <>
        {photo && <img className="profile-photo" src={photo} alt="Фото профиля" referrerPolicy="no-referrer"/>}
        <label>Имя<input required autoComplete="name" maxLength={80} value={name} onChange={e => setName(e.target.value)}/></label>
        <label>Фото 150×150<input type="file" accept="image/png,image/jpeg" disabled={busy} aria-describedby="photo-hint" onChange={choosePhoto}/></label>
        <small id="photo-hint">PNG или JPEG, до 5 МБ.</small>
        {photo && <button type="button" className="button button-light" disabled={busy} onClick={() => { setPhoto(''); setError(''); }}>Убрать фото</button>}
      </> : reset ? <label>Новый пароль<input required type="password" autoComplete="new-password" minLength={8} maxLength={128} value={password} onChange={e => setPassword(e.target.value)}/></label>
        : <label>Электронная почта<input required type="email" autoComplete="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)}/></label>}
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="button button-dark" disabled={busy}>{profile || reset ? 'Сохранить' : 'Отправить ссылку'}</button>
      {profile && <div className="profile-danger"><button type="button" className="button button-light" disabled={busy} onClick={logout}>Выйти</button><button type="button" className="delete-button" disabled={busy} onClick={deleteAccount}>Удалить аккаунт</button></div>}
    </form>
  </>;
}
