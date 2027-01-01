// The new look's line icons, one set for both apps. Drawn in the text's own colour; always beside a word or on a button with a label.
const P = {
  home: <path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></>,
  heart: <path d="M12 20.5S3.5 15.4 3.5 9.3A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.7c0 6.1-8.5 11.2-8.5 11.2z" />,
  share: <path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7" />,
  pin: <><path d="M12 21.5s7-6.2 7-11.7a7 7 0 0 0-14 0c0 5.5 7 11.7 7 11.7z" /><circle cx="12" cy="9.8" r="2.5" /></>,
  go: <path d="M20.5 3.5 3.5 10.3l7.2 3 3 7.2z" />,
  phone: <path d="M6.2 3.5h3l1.6 4.2-2.1 1.6a12 12 0 0 0 6 6l1.6-2.1 4.2 1.6v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.2 5.7a2 2 0 0 1 2-2.2z" />,
  back: <path d="M19 12H5m6-6-6 6 6 6" />,
  next: <path d="m9 5 7 7-7 7" />,
  down: <path d="m5 9 7 7 7-7" />,
  close: <path d="M5 5l14 14M19 5 5 19" />,
  sort: <path d="M7 4v16m0 0-3.5-3.5M7 20l3.5-3.5M17 20V4m0 0-3.5 3.5M17 4l3.5 3.5" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.3 2" /></>,
  camera: <><path d="M4 8h3.5l1.5-2.5h6L16.5 8H20a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13.5" r="3.5" /></>,
  install: <path d="M12 3.5v11m-4.5-4.5 4.5 4.5 4.5-4.5M4.5 16v3.5a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1V16" />,
  plus: <path d="M12 5v14M5 12h14" />,
  edit: <path d="M4 20h4L19.5 8.5l-4-4L4 16zM13 7l4 4" />,
  bin: <path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13M10 11v5.5M14 11v5.5" />,
  tag: <><path d="M3.5 12.5v-9h9l8 8-9 9z" /><circle cx="8" cy="8" r="1.3" /></>,
  star: <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z" />,
  poster: <><rect x="4.5" y="3" width="15" height="18" rx="1.5" /><path d="M8 7.5h8M8 11h8M8 14.5h4" /></>,
  rocket: <path d="M9 15 6.5 12.5C8 7 12.5 3.5 20 4c.5 7.5-3 12-8.5 13.5zM6.5 12.5H3.5l2.5-4M11.5 17.5v3l4-2.5M5 17l-1.5 3.5L7 19" />,
};

export default function LkIcon({ name, className = "" }) {
  return <svg viewBox="0 0 24 24" className={`lk-ic ${className}`} aria-hidden="true">{P[name]}</svg>;
}
