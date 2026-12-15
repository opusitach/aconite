import type { SportId } from "@/lib/types";

type P = { size?: number };
const S = ({ size = 20, children }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

export const IconBack = (p: P) => <S {...p}><path d="M15 18l-6-6 6-6" /></S>;
export const IconNext = (p: P) => <S {...p}><path d="M5 12h14M13 6l6 6-6 6" /></S>;
export const IconChevron = (p: P) => <S {...p}><path d="M9 18l6-6-6-6" /></S>;
export const IconBell = (p: P) => (
  <S {...p}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></S>
);
export const IconBellOff = (p: P) => (
  <S {...p}><path d="M8.7 3A6 6 0 0 1 18 8c0 2.7.4 4.6 1 6" /><path d="M17 17H3s3-2 3-9c0-.7.1-1.3.3-1.9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /><path d="M2 2l20 20" /></S>
);
export const IconCheck = (p: P) => <S {...p}><path d="M5 12l5 5L20 7" /></S>;
export const IconPlus = (p: P) => <S {...p}><path d="M12 5v14M5 12h14" /></S>;
export const IconSearch = (p: P) => <S {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></S>;
export const IconGlobe = (p: P) => (
  <S {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" /></S>
);
export const IconSun = (p: P) => (
  <S {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></S>
);
export const IconCalendar = (p: P) => (
  <S {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></S>
);
export const IconEdit = (p: P) => <S {...p}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></S>;
export const IconMessage = (p: P) => <S {...p}><path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z" /></S>;

export function SportIcon({ sport, size = 22 }: { sport: SportId; size?: number }) {
  switch (sport) {
    case "football":
      return <S size={size}><circle cx="12" cy="12" r="9" /><path d="M12 7l4 3-1.5 4.5h-5L8 10z" /></S>;
    case "f1":
      return <S size={size}><path d="M5 21V4" /><path d="M5 4h13l-2.5 4.5L18 13H5" /></S>;
    case "cs2":
      return <S size={size}><circle cx="12" cy="12" r="7" /><path d="M12 2v5M12 17v5M2 12h5M17 12h5" /></S>;
    case "basketball":
      return <S size={size}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3v18M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8" /></S>;
    case "hockey":
      return <S size={size}><path d="M4 3l6 14h8a2 2 0 0 0 0-4h-5" /><ellipse cx="7" cy="19" rx="3" ry="1.5" /></S>;
    default:
      return <S size={size}><circle cx="12" cy="12" r="9" /><path d="M8 12h.01M12 12h.01M16 12h.01" /></S>;
  }
}
