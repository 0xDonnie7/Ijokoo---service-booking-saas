/** The salon chair. It takes the colour of the text around it. */
export const Chair = ({ className }: { className?: string }) => (
  <svg aria-hidden="true" viewBox="0 0 23 25" className={className}>
    <path fill="currentColor" d="M4 4.5a2.5 2.5 0 0 1 5 0V12h7.5a2.5 2.5 0 0 1 0 5H13v3h2.5a1.5 1.5 0 0 1 0 3h-8a1.5 1.5 0 0 1 0-3H10v-3H6.5A2.5 2.5 0 0 1 4 14.5Z" />
  </svg>
);

export const LogoMark = ({ className = "size-9" }: { className?: string }) => (
  <span className={`grid shrink-0 place-items-center rounded-[30%] bg-accent text-ink ${className}`}>
    <Chair className="w-[66%]" />
  </span>
);

export const Logo = () => (
  <span className="inline-flex items-center gap-2.5 font-display text-2xl font-bold tracking-[-0.015em]">
    <LogoMark />Ijokoo
  </span>
);
