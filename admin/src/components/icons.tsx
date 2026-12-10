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
    users: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c0-3.3 2.9-6 6.5-6s6.5 2.7 6.5 6" />
        <circle cx="17.5" cy="9" r="2.5" />
        <path d="M16.5 14.2c2.5.4 4.5 2.4 4.5 5" />
      </>
    ),
    package: (
      <>
        <path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9L12 3Z" />
        <path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" />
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
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </>
    ),
    close: <path d="M6 6l12 12M18 6 6 18" />,
    chevronLeft: <path d="m15 5-7 7 7 7" />,
    chevronRight: <path d="m9 5 7 7-7 7" />,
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
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2.5" />
        <path d="m3.5 7 8.5 6 8.5-6" />
      </>
    ),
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
