// Small brand marks for the hero's floating tiles: where the ads run (Facebook, Instagram, Messenger) and what
// you get / where it goes (WhatsApp, email, Google Sheets). Simplified drawings in each brand's colours.

export function FacebookMark({ className }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="22" fill="#1877F2" />
      <path fill="#fff" d="M26.6 46V30.4h5.2l.8-6.1h-6v-3.9c0-1.8.5-3 3-3h3.2v-5.4c-.6-.1-2.5-.2-4.6-.2-4.6 0-7.7 2.8-7.7 7.9v4.6h-5.2v6.1h5.2V46z" />
    </svg>
  );
}

export function InstagramMark({ className }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="ig-g" cx="0.3" cy="1.05" r="1.2">
          <stop offset="0" stopColor="#FFD776" />
          <stop offset="0.25" stopColor="#F9A13A" />
          <stop offset="0.5" stopColor="#E1306C" />
          <stop offset="0.8" stopColor="#C13584" />
          <stop offset="1" stopColor="#5851DB" />
        </radialGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="12" fill="url(#ig-g)" />
      <rect x="12" y="12" width="24" height="24" rx="7" fill="none" stroke="#fff" strokeWidth="3" />
      <circle cx="24" cy="24" r="5.6" fill="none" stroke="#fff" strokeWidth="3" />
      <circle cx="31.2" cy="16.8" r="1.8" fill="#fff" />
    </svg>
  );
}

export function MessengerMark({ className }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ms-g" x1="0.2" y1="1" x2="0.8" y2="0">
          <stop offset="0" stopColor="#0099FF" />
          <stop offset="0.6" stopColor="#A033FF" />
          <stop offset="1" stopColor="#FF5C87" />
        </linearGradient>
      </defs>
      <path fill="url(#ms-g)" d="M24 3C12.2 3 3 11.7 3 23.4c0 6.1 2.5 11.4 6.6 15.1v7.2l6.6-3.6c2.4.7 5 1.1 7.8 1.1 11.8 0 21-8.7 21-20.4S35.8 3 24 3z" />
      <path fill="#fff" d="m11.4 29.3 6.2-9.8c1-1.6 3.1-2 4.6-.8l4.9 3.7c.5.3 1.1.3 1.5 0l6.6-5c.9-.7 2 .4 1.4 1.3l-6.2 9.8c-1 1.6-3.1 2-4.6.8l-4.9-3.7c-.5-.3-1.1-.3-1.5 0l-6.6 5c-.9.7-2-.4-1.4-1.3z" />
    </svg>
  );
}

export function WhatsAppMark({ className }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#25D366" d="M24 3C12.4 3 3 12.4 3 24c0 3.7 1 7.3 2.8 10.4L3 45l10.9-2.8c3 1.7 6.5 2.6 10.1 2.6 11.6 0 21-9.4 21-21S35.6 3 24 3z" />
      <path fill="#fff" d="M34.4 29.6c-.5-.3-3-1.5-3.5-1.6-.5-.2-.8-.3-1.1.3-.3.5-1.3 1.6-1.6 1.9-.3.3-.6.4-1.1.1-.5-.3-2.2-.8-4.1-2.5-1.5-1.4-2.6-3-2.9-3.5-.3-.5 0-.8.2-1.1l.8-.9c.3-.3.3-.5.5-.9.2-.3.1-.7 0-.9l-1.6-3.8c-.4-1-.8-.9-1.1-.9h-.9c-.3 0-.9.1-1.3.6-.5.5-1.7 1.7-1.7 4.1s1.8 4.8 2 5.1c.3.3 3.5 5.4 8.5 7.5 1.2.5 2.1.8 2.8 1 1.2.4 2.3.3 3.1.2 1-.1 3-1.2 3.4-2.4.4-1.2.4-2.2.3-2.4-.2-.3-.5-.4-.9-.6z" />
    </svg>
  );
}

export function GmailMark({ className }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#4285F4" d="M6 40h7V23L3 15.5V37a3 3 0 0 0 3 3z" />
      <path fill="#34A853" d="M35 40h7a3 3 0 0 0 3-3V15.5L35 23z" />
      <path fill="#FBBC04" d="M35 11v12l10-7.5V12c0-3.7-4.2-5.8-7.2-3.6z" />
      <path fill="#EA4335" d="M13 23V11l11 8.3L35 11v12l-11 8.2z" />
      <path fill="#C5221F" d="M3 12v3.5L13 23V11l-2.8-2.6C7.2 6.2 3 8.3 3 12z" />
    </svg>
  );
}

export function SheetsMark({ className }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#0F9D58" d="M29 3H11a3 3 0 0 0-3 3v36a3 3 0 0 0 3 3h26a3 3 0 0 0 3-3V14z" />
      <path fill="#87CEAC" d="M29 3v8a3 3 0 0 0 3 3h8z" />
      <path fill="#fff" d="M15 22h18v14H15zm2.5 2.5v2.8h5.3v-2.8zm7.7 0v2.8h5.3v-2.8zm-7.7 5.2v3.8h5.3v-3.8zm7.7 0v3.8h5.3v-3.8z" />
    </svg>
  );
}

// ---- more marks for the home page sections (24-unit drawings) ----
export function ExcelMark({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="3.5" fill="#107C41" />
      <path d="M8.2 7.5h2.3l1.5 2.7 1.5-2.7h2.3l-2.6 4.5 2.7 4.5h-2.3L12 13.7l-1.6 2.8H8.1l2.7-4.5z" fill="#fff" />
    </svg>
  );
}

export function ClaudeMark({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <g stroke="#D97757" strokeWidth="2.3" strokeLinecap="round">
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a, i) => {
          const r = (a * Math.PI) / 180;
          const L = i % 2 ? 7.2 : 9.4;
          return <path key={a} d={`M${12 + 2.2 * Math.sin(r)} ${12 - 2.2 * Math.cos(r)}L${12 + L * Math.sin(r)} ${12 - L * Math.cos(r)}`} />;
        })}
      </g>
    </svg>
  );
}

export function ChatGPTMark({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <g stroke="#10A37F" strokeWidth="1.9" fill="none">
        {[0, 60, 120].map((a) => <ellipse key={a} cx="12" cy="12" rx="3.6" ry="8.6" transform={`rotate(${a} 12 12)`} />)}
      </g>
    </svg>
  );
}

export function PhoneMark({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="1" y="1" width="22" height="22" rx="6" fill="#34C759" />
      <path fill="#fff" d="M9.3 6.2c-.3-.6-.7-.6-1-.6h-.8c-.3 0-.7.1-1 .5-.4.4-1.3 1.3-1.3 3.1s1.4 3.6 1.5 3.8c.2.3 2.6 4.2 6.5 5.7 3.2 1.3 3.9 1 4.6 1 .7-.1 2.3-.9 2.6-1.8.3-.9.3-1.7.2-1.8l-.7-.5-2.4-1.1c-.3-.1-.6-.2-.8.2l-1.1 1.4c-.2.2-.4.3-.8.1-.4-.2-1.5-.6-2.9-1.8-1.1-1-1.8-2.1-2-2.5-.2-.4 0-.6.2-.8l.6-.7c.2-.2.2-.4.3-.6.1-.2.1-.5 0-.6z" />
    </svg>
  );
}
