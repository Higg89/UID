import React, { useState } from 'react';

export default function AccountAvatar({ name, photo }) {
  const [failedPhoto, setFailedPhoto] = useState(null);
  return photo && photo !== failedPhoto
    ? <img className="account-avatar" src={photo} alt="" referrerPolicy="no-referrer" onError={() => setFailedPhoto(photo)}/>
    : <span className="account-avatar account-avatar--initial" aria-hidden="true">{(name || 'П')[0].toUpperCase()}</span>;
}
