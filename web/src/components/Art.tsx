import type { SubjectId } from "@/lib/setup";

/**
 * Flat, rounded Duolingo-style drawings that fill the empty space beside the path and above empty states.
 * Decorative only (aria-hidden).
 */
export type ArtName = SubjectId | "calendar" | "upload" | "plan" | "ai" | "lesson";

export function Art({ name, className }: { name: ArtName; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      {DRAWINGS[name]}
    </svg>
  );
}

const GROUND = <ellipse cx="60" cy="108" rx="44" ry="7" fill="#E5E5E5" />;

const DRAWINGS: Record<ArtName, React.ReactNode> = {
  // open book with ABC
  english: (
    <>
      {GROUND}
      <path d="M14 34c16-6 30-4 46 6v62c-16-10-30-12-46-6z" fill="#FF9600" />
      <path d="M106 34c-16-6-30-4-46 6v62c16-10 30-12 46-6z" fill="#FFB020" />
      <path d="M20 38c13-4 25-2 37 6v50c-12-7-24-9-37-5z" fill="#fff" />
      <path d="M100 38c-13-4-25-2-37 6v50c12-7 24-9 37-5z" fill="#fff" />
      <text x="38" y="72" textAnchor="middle" fontSize="18" fontWeight="800" fill="#FF9600" fontFamily="inherit">A</text>
      <text x="82" y="72" textAnchor="middle" fontSize="18" fontWeight="800" fill="#FF9600" fontFamily="inherit">B</text>
    </>
  ),
  // hanok roof gate
  korean_history: (
    <>
      {GROUND}
      <rect x="30" y="58" width="60" height="46" rx="4" fill="#E9C9FF" />
      <rect x="50" y="72" width="20" height="32" rx="3" fill="#A45BE0" />
      <path d="M12 58c14-4 22-14 26-26h44c4 12 12 22 26 26z" fill="#CE82FF" />
      <path d="M8 58h104" stroke="#A45BE0" strokeWidth="6" strokeLinecap="round" />
      <path d="M40 30h40" stroke="#A45BE0" strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  // globe on a stand
  social: (
    <>
      {GROUND}
      <path d="M60 92v12M44 106h32" stroke="#1E9C91" strokeWidth="6" strokeLinecap="round" />
      <circle cx="60" cy="54" r="36" fill="#2EC4B6" />
      <path d="M38 36c10 2 14 10 10 18s4 14 12 12 10 8 6 16" fill="none" stroke="#A8EDE7" strokeWidth="7" strokeLinecap="round" />
      <path d="M74 26c-2 8 4 12 12 12" fill="none" stroke="#A8EDE7" strokeWidth="7" strokeLinecap="round" />
      <path d="M22 54a38 38 0 0 0 76 0" fill="none" stroke="#1E9C91" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  // bubbling flask
  science: (
    <>
      {GROUND}
      <path d="M48 14h24M52 14v30L28 92a10 10 0 0 0 9 14h46a10 10 0 0 0 9-14L68 44V14" fill="#FFF4C2" stroke="#E0A800" strokeWidth="6" strokeLinejoin="round" />
      <path d="M38 76h44l10 18a6 6 0 0 1-5 9H33a6 6 0 0 1-5-9z" fill="#FFC800" />
      <circle cx="52" cy="88" r="5" fill="#fff" />
      <circle cx="66" cy="94" r="3.5" fill="#fff" />
      <circle cx="62" cy="62" r="4" fill="#FFC800" />
      <circle cx="56" cy="50" r="3" fill="#FFC800" />
    </>
  ),
  calendar: (
    <>
      {GROUND}
      <rect x="18" y="24" width="84" height="78" rx="14" fill="#fff" stroke="#E5E5E5" strokeWidth="4" />
      <path d="M18 38a14 14 0 0 1 14-14h56a14 14 0 0 1 14 14v8H18z" fill="#FF4B4B" />
      <path d="M40 16v18M80 16v18" stroke="#3C3C3C" strokeWidth="6" strokeLinecap="round" />
      <text x="60" y="88" textAnchor="middle" fontSize="30" fontWeight="800" fill="#FF4B4B" fontFamily="inherit">D</text>
    </>
  ),
  upload: (
    <>
      {GROUND}
      <path d="M26 14h46l22 22v62a8 8 0 0 1-8 8H26a8 8 0 0 1-8-8V22a8 8 0 0 1 8-8z" fill="#fff" stroke="#E5E5E5" strokeWidth="4" />
      <path d="M72 14v22h22" fill="#E5E5E5" />
      <circle cx="56" cy="70" r="22" fill="#1CB0F6" />
      <path d="M56 82V58M46 67l10-10 10 10" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  plan: (
    <>
      {GROUND}
      <ellipse cx="38" cy="90" rx="18" ry="14" fill="#58A700" />
      <ellipse cx="38" cy="86" rx="18" ry="14" fill="#58CC02" />
      <ellipse cx="78" cy="62" rx="18" ry="14" fill="#1899D6" />
      <ellipse cx="78" cy="58" rx="18" ry="14" fill="#1CB0F6" />
      <ellipse cx="46" cy="34" rx="18" ry="14" fill="#CECECE" />
      <ellipse cx="46" cy="30" rx="18" ry="14" fill="#E5E5E5" />
      <path d="M32 86l5 5 9-10" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M78 50l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6-4.5-4 6-1z" fill="#fff" />
    </>
  ),
  ai: (
    <>
      {GROUND}
      <circle cx="60" cy="58" r="40" fill="#DDF4FF" />
      <path d="M60 22c3 18 10 26 28 30-18 4-25 12-28 30-3-18-10-26-28-30 18-4 25-12 28-30z" fill="#1CB0F6" />
      <path d="M92 76c1.5 7 4 10 11 11.5-7 1.5-9.5 4.5-11 11.5-1.5-7-4-10-11-11.5 7-1.5 9.5-4.5 11-11.5z" fill="#84D8FF" />
    </>
  ),
  lesson: (
    <>
      {GROUND}
      <rect x="22" y="20" width="76" height="84" rx="14" fill="#fff" stroke="#E5E5E5" strokeWidth="4" />
      <rect x="34" y="36" width="52" height="10" rx="5" fill="#E5E5E5" />
      <rect x="34" y="56" width="52" height="14" rx="7" fill="#D7FFB8" />
      <rect x="34" y="78" width="52" height="14" rx="7" fill="#F2F4F6" />
      <path d="M40 63l4 4 8-8" fill="none" stroke="#58CC02" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
};
