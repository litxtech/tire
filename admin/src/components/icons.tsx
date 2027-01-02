import type { ReactNode } from 'react';

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    dashboard: (
      <>
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </>
    ),
    compass: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m15.6 8.4-2.2 5-5 2.2 2.2-5 5-2.2Z" />
      </>
    ),
    person: (
      <>
        <circle cx="12" cy="8" r="3.6" />
        <path d="M5.2 20c0-3.6 3-6.2 6.8-6.2s6.8 2.6 6.8 6.2" />
      </>
    ),
    chat: (
      <>
        <path d="M20.5 11.5c0 4-3.8 7.2-8.5 7.2-1 0-2-.1-2.9-.4L4 20l1.4-3.6C4 15 3.5 13.3 3.5 11.5 3.5 7.5 7.3 4.3 12 4.3s8.5 3.2 8.5 7.2Z" />
        <path d="M8.6 11.6h.01M12 11.6h.01M15.4 11.6h.01" />
      </>
    ),
    whatsapp: (
      <>
        <path d="M20.5 11.5c0 4-3.8 7.2-8.5 7.2-1 0-1.95-.13-2.84-.37L4.5 20l1.6-3.4C4.7 15.2 3.5 13.5 3.5 11.5 3.5 7.5 7.3 4.3 12 4.3s8.5 3.2 8.5 7.2Z" />
        <path d="M9.3 8.7c.2-.4.7-.4 1-.1l.9.9c.2.2.2.5.1.8l-.4.7c.6 1 1.4 1.8 2.4 2.4l.7-.4c.3-.2.6-.1.8.1l.9.9c.3.3.3.8-.1 1-1 .6-2.2.5-3.4-.3-1.3-.9-2.4-2-3.3-3.3-.8-1.2-.9-2.4-.3-3.4Z" />
      </>
    ),
    bitcoin: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.4 7.5h4.1a2.3 2.3 0 0 1 0 4.6H9.4V7.5Zm0 4.6h4.6a2.3 2.3 0 0 1 0 4.6H9.4v-4.6ZM10.5 5.8v1.7M13.4 5.8v1.7M10.5 16.7v1.7M13.4 16.7v1.7" />
      </>
    ),
    official: (
      <>
        <path d="M12 3l2.1 4.6 5 .7-3.6 3.5.9 5-4.4-2.4-4.4 2.4.9-5L4.9 8.3l5-.7L12 3Z" />
        <path d="m9.4 12.6 1.8 1.8 3.4-3.6" />
      </>
    ),
    users: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c0-3.3 2.9-6 6.5-6s6.5 2.7 6.5 6" />
        <circle cx="17.5" cy="9" r="2.5" />
        <path d="M16.5 14.2c2.5.4 4.5 2.4 4.5 5" />
      </>
    ),
    device: (
      <>
        <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
        <path d="M10 5.5h4M11 18.5h2" />
      </>
    ),
    camera: (
      <>
        <path d="M4 8.5h3L8.5 6.5h7l1.5 2h3a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18v-8A1.5 1.5 0 0 1 4 8.5Z" />
        <circle cx="12" cy="13.5" r="3.2" />
      </>
    ),
    package: (
      <>
        <path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9L12 3Z" />
        <path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" />
      </>
    ),
    frames: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <circle cx="12" cy="12" r="3.5" />
        <path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3" />
      </>
    ),
    shirt: (
      <>
        <path d="M8.5 3.5 4 6l1.8 4.2 2.2-.8V20.5h8V9.4l2.2.8L20 6l-4.5-2.5a3.5 3.5 0 0 1-7 0Z" />
        <path d="M8.5 3.5a3.5 3.5 0 0 0 7 0" />
      </>
    ),
    trophy: (
      <>
        <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" />
        <path d="M8 5H5v2a3 3 0 0 0 3 3M16 5h3v2a3 3 0 0 1-3 3" />
        <path d="M12 13v5M8.5 21h7M10 18h4" />
      </>
    ),
    feed: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
    story: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2.5" />
        <path d="M7.5 3v18M16.5 3v18M4 8.5h3.5M4 15.5h3.5M16.5 8.5H20M16.5 15.5H20" />
      </>
    ),
    policy: (
      <>
        <path d="M6 3h8l4 4v14H6V3Z" />
        <path d="M14 3v4h4" />
        <path d="M9 12h6M9 16h6" />
      </>
    ),
    pricing: (
      <>
        <path d="M20.5 13.5 13.5 20.5a2 2 0 0 1-2.8 0L3 12.8V3h9.8l7.7 7.7a2 2 0 0 1 0 2.8Z" />
        <circle cx="8" cy="8" r="1.2" />
      </>
    ),
    commission: (
      <>
        <circle cx="7" cy="7" r="2.5" />
        <circle cx="17" cy="17" r="2.5" />
        <path d="M19 5 5 19" />
      </>
    ),
    /* Keşfet yüzey anahtarı (Ionicons flame-outline / business-outline karşılığı). */
    flame: (
      <path d="M12 3.2c3.2 2.8 5 5.3 5 8a5 5 0 0 1-10 0c0-1.7.8-3.1 1.9-4.3.2 1.5 1.1 2.4 2.1 2.4 1.1 0 1.7-1.1 1.4-2.7-.3-1.4-.4-2.5-.4-3.4Z" />
    ),
    agency: (
      <>
        <rect x="3.5" y="4" width="9" height="16" rx="1.5" />
        <path d="M12.5 9h6a1.5 1.5 0 0 1 1.5 1.5v9.5M3 20.5h18" />
        <path d="M6.5 8h3M6.5 12h3M6.5 16h3M15.5 13h1.5M15.5 16.5h1.5" />
      </>
    ),
    finance: (
      <>
        <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
        <path d="M2.5 10h19M6 15h4" />
      </>
    ),
    earnings: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v7l4 2" />
      </>
    ),
    kyc: (
      <>
        <path d="M12 3 5 6v5c0 4.4 3 8.3 7 10 4-1.7 7-5.6 7-10V6l-7-3Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    calls: (
      <>
        <path d="M6.5 3.5 9 3l2 4.5-2 1.5a12 12 0 0 0 6 6l1.5-2L21 15l-.5 2.5c-.3 1.4-1.6 2.3-3 2A16.5 16.5 0 0 1 4 6.5c-.3-1.4.6-2.7 2.5-3Z" />
      </>
    ),
    live: (
      <>
        <rect x="2.5" y="6" width="13" height="12" rx="2.5" />
        <path d="m15.5 10 6-3v10l-6-3" />
      </>
    ),
    recording: (
      <>
        <rect x="2.5" y="6" width="13" height="12" rx="2.5" />
        <path d="m15.5 10 6-3v10l-6-3" />
        <circle cx="9" cy="12" r="3" />
        <circle cx="9" cy="12" r="1" fill="currentColor" stroke="none" />
      </>
    ),
    reports: (
      <>
        <path d="M6 3v18M6 4h11l-1.5 4L17 12H6" />
      </>
    ),
    support: (
      <>
        <path d="M21 12a8.5 8.5 0 1 1-3.2-6.7" />
        <circle cx="12" cy="12" r="3" />
        <path d="M12 3v2M12 19v2M3 12h2M19 12h2" />
      </>
    ),
    localization: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.4 3.8 5.5 3.8 9S14.5 18.6 12 21c-2.5-2.4-3.8-5.5-3.8-9S9.5 5.4 12 3Z" />
      </>
    ),
    settings: (
      <>
        <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h10M18 18h2" />
        <circle cx="15" cy="6" r="2" />
        <circle cx="9" cy="12" r="2" />
        <circle cx="16" cy="18" r="2" />
      </>
    ),
    audit: (
      <>
        <path d="M9 4h6M9 8h6M9 12h6M9 16h4" />
        <rect x="4" y="2.5" width="16" height="19" rx="2.5" />
      </>
    ),
    ai: (
      <>
        <path d="m12 3 1.5 3.8L17.3 8.3l-3.8 1.5L12 13.6l-1.5-3.8L6.7 8.3l3.8-1.5L12 3Z" />
        <path d="m18.5 13 .9 2.2 2.1.8-2.1.8-.9 2.2-.9-2.2-2.1-.8 2.1-.8.9-2.2Z" />
        <path d="m5 14 .7 1.8 1.8.7-1.8.7L5 19l-.7-1.8L2.5 16.5l1.8-.7L5 14Z" />
      </>
    ),
    tasks: (
      <>
        <path d="M7 4h10v3a5 5 0 0 1-10 0V4Z" />
        <path d="M7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3" />
        <path d="M12 12v4M8 20h8M9 16h6v4H9z" />
      </>
    ),
    gift: (
      <>
        <rect x="3.5" y="8.5" width="17" height="4" rx="1" />
        <path d="M5 12.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7.5M12 8.5V21" />
        <path d="M12 8.5C12 6 10.5 4 8.5 4S5.8 5.4 6.4 6.8C7 8.2 9.2 8.5 12 8.5ZM12 8.5c0-2.5 1.5-4.5 3.5-4.5s2.7 1.4 2.1 2.8c-.6 1.4-2.8 1.7-5.6 1.7Z" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </>
    ),
    trash: (
      <>
        <path d="M4 7h16M10 11v6M14 11v6" />
        <path d="M6 7l1 14h10l1-14M9 7V4h6v3" />
      </>
    ),
    restore: (
      <>
        <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" />
        <path d="M3 4v5h5" />
      </>
    ),
    history: (
      <>
        <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" />
        <path d="M3 4v5h5" />
        <path d="M12 7.8v4.4l3.2 1.9" />
      </>
    ),
    close: <path d="M6 6l12 12M18 6 6 18" />,
    chevronLeft: <path d="m15 5-7 7 7 7" />,
    chevronRight: <path d="m9 5 7 7-7 7" />,
    chevronDown: <path d="m5 9 7 7 7-7" />,
    download: (
      <>
        <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" />
        <path d="M5 19h14" />
      </>
    ),
    print: (
      <>
        <path d="M7 8V4h10v4" />
        <path d="M6 17H4.5A1.5 1.5 0 0 1 3 15.5v-5A2.5 2.5 0 0 1 5.5 8h13A2.5 2.5 0 0 1 21 10.5v5a1.5 1.5 0 0 1-1.5 1.5H18" />
        <path d="M7 14h10v6H7z" />
      </>
    ),
    edit: (
      <>
        <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
        <path d="M14.5 6.5l3 3" />
      </>
    ),
    share: (
      <>
        <path d="M12 15V4M8 7.5 12 4l4 3.5" />
        <path d="M5 12v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 12a8 8 0 1 1-2.4-5.7" />
        <path d="M20 4v5h-5" />
      </>
    ),
    filter: <path d="M4 6h16l-6.2 7.2V19l-3.6-1.8v-4L4 6Z" />,
    copy: (
      <>
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M15 5.5H6a2 2 0 0 0-2 2V15" />
      </>
    ),
    check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 11v5.5M12 7.6v.4" />
      </>
    ),
    wallet: (
      <>
        <rect x="3.5" y="6" width="17" height="13" rx="2.5" />
        <path d="M3.5 9.5h17M16 14.5h2" />
      </>
    ),
    menu: <path d="M3 6h18M3 12h18M3 18h18" />,
    logout: (
      <>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <path d="M16 17l5-5-5-5M21 12H9" />
      </>
    ),
    external: (
      <>
        <path d="M14 4h6v6M20 4l-9 9" />
        <path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" />
      </>
    ),
    lock: (
      <>
        <rect x="4.5" y="10" width="15" height="10.5" rx="2.5" />
        <path d="M8 10V7.5a4 4 0 0 1 8 0V10" />
        <path d="M12 14.5v2" />
      </>
    ),
    shield: (
      <>
        <path d="M12 3 5 6v5c0 4.4 3 8.3 7 10 4-1.7 7-5.6 7-10V6l-7-3Z" />
      </>
    ),
    eye: (
      <>
        <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    eyeOff: (
      <>
        <path d="M4 4l16 16" />
        <path d="M9.9 5.8A9.5 9.5 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6.2 7.7A17.4 17.4 0 0 0 2.5 12S6 18.5 12 18.5c1 0 2-.2 2.9-.5" />
        <path d="M9.9 10a3 3 0 0 0 4.2 4.2" />
      </>
    ),
    activity: (
      <>
        <path d="M3 12h3.5l2.5-7 4.5 14 2.5-7H21" />
      </>
    ),
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2.5" />
        <path d="m3.5 7 8.5 6 8.5-6" />
      </>
    ),
    toggle: (
      <>
        <rect x="2.5" y="7" width="19" height="10" rx="5" />
        <circle cx="16" cy="12" r="3" />
      </>
    ),
    bell: (
      <>
        <path d="M6 9.5a6 6 0 0 1 12 0c0 4 1.4 5.7 2 6.5H4c.6-.8 2-2.5 2-6.5Z" />
        <path d="M10 19a2 2 0 0 0 4 0" />
      </>
    ),
    today: (
      <>
        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
        <path d="M3.5 9.5h17M8 3v4M16 3v4" />
        <circle cx="12" cy="15" r="2.2" />
      </>
    ),
    cart: (
      <>
        <circle cx="9.5" cy="19" r="1.4" />
        <circle cx="17" cy="19" r="1.4" />
        <path d="M3 4h2.2l2.1 10.4a1.5 1.5 0 0 0 1.5 1.2h8.7a1.5 1.5 0 0 0 1.5-1.2L20.5 8H6" />
      </>
    ),
    feature: (
      <>
        <path d="M12 3l1.9 4.6 4.6 1.9-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3Z" />
        <path d="M18.5 14.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z" />
      </>
    ),
    announcement: (
      <>
        <path d="M4 10v4a1.5 1.5 0 0 0 1.5 1.5H8l5.5 3.5V5L8 8.5H5.5A1.5 1.5 0 0 0 4 10Z" />
        <path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    chevronUp: <path d="m5 15 7-7 7 7" />,
    drag: (
      <>
        <circle cx="9" cy="6" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="15" cy="6" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="9" cy="18" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="15" cy="18" r="1.2" fill="currentColor" stroke="none" />
      </>
    ),
    text: <path d="M5 6h14M5 11h14M5 16h9" />,
    heading: (
      <>
        <path d="M6 5v14M18 5v14M6 12h12" />
      </>
    ),
    image: (
      <>
        <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
        <circle cx="8.5" cy="9.5" r="1.5" />
        <path d="m4 17 5-4.5 4.5 4 2.5-2.2L20 18" />
      </>
    ),
    video: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2.5" />
        <path d="m10 9.5 5 2.5-5 2.5v-5Z" />
      </>
    ),
    list: (
      <>
        <path d="M9 6h11M9 12h11M9 18h11" />
        <circle cx="4.5" cy="6" r="1.1" fill="currentColor" stroke="none" />
        <circle cx="4.5" cy="12" r="1.1" fill="currentColor" stroke="none" />
        <circle cx="4.5" cy="18" r="1.1" fill="currentColor" stroke="none" />
      </>
    ),
    quote: (
      <>
        <path d="M9.5 7c-2.8 1-4.5 3.3-4.5 6.3 0 1.9 1.3 3.2 3 3.2 1.6 0 2.8-1.1 2.8-2.7 0-1.5-1-2.5-2.4-2.6.3-1.1 1-1.9 2.2-2.5L9.5 7Z" />
        <path d="M18 7c-2.8 1-4.5 3.3-4.5 6.3 0 1.9 1.3 3.2 3 3.2 1.6 0 2.8-1.1 2.8-2.7 0-1.5-1-2.5-2.4-2.6.3-1.1 1-1.9 2.2-2.5L18 7Z" />
      </>
    ),
    cta: (
      <>
        <rect x="3" y="8" width="18" height="8" rx="4" />
        <path d="M9 12h6M13 10l2 2-2 2" />
      </>
    ),
    divider: <path d="M3 12h18M7 7h10M7 17h10" strokeDasharray="2 3" />,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] ?? paths.dashboard}
    </svg>
  );
}
