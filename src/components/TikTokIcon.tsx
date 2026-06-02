import type { SVGProps } from "react";

export function TikTokIcon({ size = 18, ...props }: SVGProps<SVGSVGElement> & { size?: number }) {
  // Simple TikTok-style note icon (SVG). Not an exact trademark logo, but a recognizable social icon.
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...props}
    >
      <path
        d="M14 3v10.1c0 2.7-2.2 4.9-4.9 4.9S4.2 15.8 4.2 13.1c0-2.7 2.2-4.9 4.9-4.9.5 0 1 .1 1.5.2v2.7c-.4-.2-.9-.3-1.5-.3-1.2 0-2.3 1-2.3 2.3s1 2.3 2.3 2.3 2.3-1 2.3-2.3V3h3.3c.5 2.6 2.5 4.4 5.1 4.6v3.1c-1.9-.1-3.8-.8-5.1-2.1v5.2c0 4-3.2 7.2-7.2 7.2S2 18.9 2 14.9 5.2 7.7 9.2 7.7c.5 0 1.1.1 1.6.2V3H14z"
        fill="currentColor"
      />
    </svg>
  );
}
