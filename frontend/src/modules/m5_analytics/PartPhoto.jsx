import { useRef, useState } from 'react';

async function preparePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error('Choose a JPG, PNG or WebP image under 12 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    for (const limit of [1200, 960, 720, 540, 400]) {
      const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', 0.82);
      if (data.length < 225000 && data.startsWith('data:image/jpeg;')) return data;
    }
    throw new Error('Choose a smaller photo.');
  } finally { bitmap.close(); }
}

export default function PartPhoto({ item, setItem }) {
  const [error, setError] = useState('');
  const input = useRef(null);
  const preview = item.photo_data || (item.status === 'LISTED' && item.photo_url);
  async function select(event) {
    const file = event.target.files[0];
    if (!file) return;
    setError('');
    const element = event.target;
    setItem(old => ({ ...old, preparing: true }));
    try {
      const data = await preparePhoto(file);
      if (input.current === element) setItem(old => ({ ...old, photo_data: data, preparing: false, image_url: '' }));
    } catch (cause) {
      if (input.current !== element) return;
      setError(cause.name === 'InvalidStateError' ? 'This image could not be read.' : cause.message);
      element.value = '';
      setItem(old => ({ ...old, preparing: false }));
    }
  }
  return <div className="part-photo full">
    {preview && <img src={preview} alt="Part preview" />}
    <div><label>Part photo
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" disabled={item.preparing} onChange={select} />
    </label>
    <small>{item.preparing ? 'Preparing photo...' : 'JPG, PNG or WebP up to 12 MB. Show the actual part and any wear.'}</small>
    {item.photo_url && !preview && <small>Photo saved. It becomes public when listed.</small>}
    {item.photo_data && <button className="link-btn" type="button" onClick={() => {
      input.current.value = '';
      setItem(old => ({ ...old, photo_data: '' }));
    }}>Undo photo selection</button>}
    {error && <p role="alert">{error}</p>}</div>
  </div>;
}
