// One family: 24 px, 1.8 px round strokes. `filled` is used for the page you are on.
const ICONS = {
  home: ["M4.5 10.7 12 4.2l7.5 6.5V18a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z", "M12 20v-4.5"],
  clubs: ["M12 3.4 19.6 7.7v8.6L12 20.6l-7.6-4.3V7.7z", "M4.4 7.7 12 12l7.6-4.3M12 12v8.6"],
  events: ["M6.5 5h11A2.5 2.5 0 0 1 20 7.5v10a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-10A2.5 2.5 0 0 1 6.5 5z", "M4 10h16M8.5 3.2v3.3M15.5 3.2v3.3"],
  campus: ["M4 20V9.5L12 4l8 5.5V20z", "M8 20v-7M12 20v-7M16 20v-7M4 20h16"],
  together: ["M8.5 11.3a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6zM2.8 19.3c.4-3.2 2.6-5 5.7-5s5.3 1.8 5.7 5z", "M15.3 5a3.2 3.2 0 0 1 0 6.2M17 14.6c2.3.5 3.8 2.2 4.2 4.7"],
  clock: ["M12 20.3a8.3 8.3 0 1 0 0-16.6 8.3 8.3 0 0 0 0 16.6z", "M12 7.4V12l3 2"],
  minus: ["", "M5 12h14"],
  close: ["", "M7 7l10 10M17 7 7 17"],
  plus: ["", "M12 5v14M5 12h14"],
  check: ["", "m5 12.5 4.5 4.5L19 7.5"],
  study: ["M7.5 3.5h6l5 5V18a2.5 2.5 0 0 1-2.5 2.5H7.5A2.5 2.5 0 0 1 5 18V6a2.5 2.5 0 0 1 2.5-2.5z", "M9 12.5h6M9 16h4"],
  chat: ["M12 4c4.7 0 8.5 3.2 8.5 7.3s-3.8 7.3-8.5 7.3c-.9 0-1.8-.1-2.6-.35L5 20l.9-3.6c-1.5-1.3-2.4-3.1-2.4-5.1C3.5 7.2 7.3 4 12 4z", "M8.5 11.3h.01M12 11.3h.01M15.5 11.3h.01"],
  me: ["M12 11.5a3.9 3.9 0 1 0 0-7.8 3.9 3.9 0 0 0 0 7.8zM4.7 20.3c.5-3.8 3.5-6 7.3-6s6.8 2.2 7.3 6z", ""],
  council: ["M12 3.3 19 5.9v5.5c0 4.3-2.9 7.7-7 9.2-4.1-1.5-7-4.9-7-9.2V5.9z", "m9 12 2.2 2.2 4-4.3"],
  bell: ["M6 16.2V11a6 6 0 0 1 12 0v5.2l1.5 1.8h-15z", "M10 20.7h4"],
  mute: ["M6 16.2V11a6 6 0 0 1 12 0v5.2l1.5 1.8h-15z", "M10 20.7h4M4 4l16 16"],
  back: ["", "M14.5 5.5 8 12l6.5 6.5"],
  next: ["", "m9.5 5.5 6.5 6.5-6.5 6.5"],
  save: ["M7.5 4h9A1.5 1.5 0 0 1 18 5.5V20l-6-4.3L6 20V5.5A1.5 1.5 0 0 1 7.5 4z", ""],
  send: ["", "M12 19V5.5M6 11l6-6 6 6"],
  search: ["M10.8 17.3a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z", "m15.5 15.5 4.5 4.5"],
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 24, filled, className }: { name: IconName; size?: number; filled?: boolean; className?: string }) {
  const [shape, detail] = ICONS[name];
  return (
    <svg aria-hidden className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
      {shape && <path d={shape} fill={filled ? "currentColor" : "none"} />}
      {detail && <path d={detail} stroke={filled && name !== "together" ? "var(--paper)" : "currentColor"} strokeWidth={name === "chat" ? 2.2 : undefined} />}
    </svg>
  );
}
