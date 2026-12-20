/** Small inline icon set (Lucide-style strokes). Icons are always paired with a text label. */
const paths = {
  pohon: <><path d="M12 3v18M12 8l-5 4M12 12l5-4M7 12v3M17 8v3" /><circle cx="12" cy="5" r="2" /></>,
  daftar: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  tambah: <path d="M12 5v14M5 12h14" />,
  sambung: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  hubungan: <><circle cx="7" cy="7" r="3" /><circle cx="17" cy="17" r="3" /><path d="M9 9l6 6" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a1 1 0 0 1 1-1h9" /></>,
  send: <path d="M4 12l16-8-6 16-3-7z" />,
  check: <path d="M5 12l5 5 9-10" />,
  back: <path d="M15 5l-7 7 7 7" />,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, width = 2.2 }: { name: IconName; width?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}
