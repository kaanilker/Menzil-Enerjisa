import { useState } from 'react';

export function Info({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="info" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} tabIndex={0} aria-label={text} role="note">
      i
      {open && <span className="info-tip">{text}</span>}
    </span>
  );
}
