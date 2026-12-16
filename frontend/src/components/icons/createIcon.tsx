import { useId, type ComponentType, type ReactNode } from 'react';

// Cineora's own icons, drawn from the logo: solid shapes with details cut out of them, crossed
// near the bottom by the logo's horizon lines. `brand` fills them with the logo's gradient;
// otherwise they take the text colour. They accept lucide's common props, so either can be used.
export interface IconProps {
  size?: number;
  brand?: boolean;
  className?: string;
  strokeWidth?: number | string; // accepted for lucide compatibility; these are solid shapes
  'aria-hidden'?: boolean | 'true' | 'false';
}

export type IconType = ComponentType<IconProps>;

interface IconParts {
  shape: ReactNode;
  cut?: ReactNode;   // removed from the shape (real transparency)
  over?: ReactNode;  // drawn on top, after the cuts
  horizon?: number[]; // heights of the horizon lines, on the 24-unit grid
}

const HORIZON = [15.4, 18.6];

export function createIcon(name: string, { shape, cut, over, horizon = HORIZON }: IconParts): IconType {
  const Icon = ({ size = 24, brand = false, className }: IconProps) => {
    const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const paint = brand ? `url(#${id}-g)` : 'currentColor';
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true" focusable="false">
        <defs>
          <mask id={`${id}-m`} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
            <rect width="24" height="24" fill="#fff" />
            <g fill="#000" stroke="none">
              {cut}
              {horizon.map((y, i) => <rect key={y} x="0" y={y} width="24" height={i === 0 ? 0.9 : 1.2} />)}
            </g>
          </mask>
          {brand && (
            <linearGradient id={`${id}-g`} x1="0" y1="2" x2="0" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#2E9BFF" />
              <stop offset="0.5" stopColor="#7B61FF" />
              <stop offset="1" stopColor="#E04CF5" />
            </linearGradient>
          )}
        </defs>
        <g fill={paint} stroke="none" mask={`url(#${id}-m)`}>{shape}</g>
        {over && <g fill={paint} stroke="none">{over}</g>}
      </svg>
    );
  };
  Icon.displayName = name;
  return Icon;
}

// Shared pieces
export const play = (x: number, y: number, s = 1) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M-2.1-3.1v6.2a.7.7 0 0 0 1.06.6l5-3.1a.7.7 0 0 0 0-1.2l-5-3.1a.7.7 0 0 0-1.06.6z" />
);

export const sparkle = (x: number, y: number, s = 1) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M0-5c.5 2.9 2.1 4.5 5 5-2.9.5-4.5 2.1-5 5-.5-2.9-2.1-4.5-5-5 2.9-.5 4.5-2.1 5-5z" />
);
