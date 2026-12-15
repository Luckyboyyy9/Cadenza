import * as React from "react";

interface CadenzaMarkProps {
  size?: number;
  /** Isi untuk tanda berdiri sendiri (tanpa wordmark) agar punya nama aksesibel. */
  title?: string;
  className?: string;
}

/** Tanda Cadenza: huruf C dari dua lajur lintasan + satu titik detak. */
export function CadenzaMark({
  size = 32,
  title,
  className = "",
}: CadenzaMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      className={`shrink-0 ${className}`}
    >
      {title ? <title>{title}</title> : null}
      <path
        d="M50.4 16.6A24 24 0 1 0 50.4 47.4"
        className="stroke-foreground"
        strokeWidth={7}
        strokeLinecap="round"
      />
      <path
        d="M38.5 20.7A13 13 0 1 0 38.5 43.3"
        className="stroke-foreground opacity-50"
        strokeWidth={5}
        strokeLinecap="round"
      />
      <circle cx={52} cy={32} r={5} className="fill-accent" />
    </svg>
  );
}

interface CadenzaLogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export function CadenzaLogo({
  size = 32,
  showWordmark = true,
  className = "",
}: CadenzaLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <CadenzaMark size={size} title={showWordmark ? undefined : "Cadenza"} />
      {showWordmark ? (
        <span
          style={{ fontSize: Math.round(size * 0.78) }}
          className="font-display leading-none font-extrabold tracking-[-0.045em] text-foreground lowercase"
        >
          cadenza
        </span>
      ) : null}
    </span>
  );
}
