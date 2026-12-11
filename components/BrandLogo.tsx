export interface BrandMarkProps {
  variant?: "adaptive" | "light" | "dark";
  inkColor?: string;
  accentColor?: string;
  accentSoftColor?: string;
  className?: string;
  title?: string;
}

export function BrandMark({
  variant = "adaptive",
  inkColor,
  accentColor,
  accentSoftColor,
  className = "h-10 w-10",
  title = "Mehar for Eyes",
}: BrandMarkProps) {
  const palette =
    variant === "light"
      ? {
          ink: "#15181E",
          accent: "#2B6CB0",
          accentSoft: "#D8ECFF",
        }
      : variant === "dark"
        ? {
            ink: "#F4F2EC",
            accent: "#7EC0FF",
            accentSoft: "rgba(90, 162, 230, 0.24)",
          }
        : {
            ink: "currentColor",
            accent: "#5AA2E6",
            accentSoft: "rgba(90, 162, 230, 0.22)",
          };

  const ink = inkColor ?? palette.ink;
  const accent = accentColor ?? palette.accent;
  const accentSoft = accentSoftColor ?? palette.accentSoft;

  return (
    <svg
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={title}
    >
      <path
        d="M12 40C20 23 32 18 48 22"
        stroke={accent}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M68 40C60 57 48 62 32 58"
        stroke={accent}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M13 40C21.5 27.5 30.5 23 40 23C49.5 23 58.5 27.5 67 40C58.5 52.5 49.5 57 40 57C30.5 57 21.5 52.5 13 40Z"
        stroke={ink}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <line
        x1="8"
        y1="40"
        x2="21"
        y2="40"
        stroke={ink}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <line
        x1="59"
        y1="40"
        x2="72"
        y2="40"
        stroke={ink}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle
        cx="40"
        cy="40"
        r="10.5"
        fill={accentSoft}
        stroke={ink}
        strokeWidth="2.6"
      />
      <circle cx="40" cy="40" r="4" fill={ink} />
      <circle cx="43.5" cy="36.5" r="1.6" fill={accent} />
    </svg>
  );
}
