import styles from "../home.module.css";

// Each face is drawn on a flat plane, then projected onto the same 2:1 grid.
const plane = "matrix(1 -.5 1 .5 89 111)";
const face = "M0 9Q0 0 9 0H171Q180 0 180 9V143Q180 152 171 152H9Q0 152 0 143Z";

export function SdkLayers() {
  return <svg aria-hidden="true" viewBox="0 0 560 360" className={styles.drawing} fill="none">
    <defs>
      <pattern id="isoGrid" width="44" height="22" patternUnits="userSpaceOnUse">
        <path d="M0 0 44 22M44 0 0 22" stroke="currentColor" strokeWidth=".65" opacity=".29" />
      </pattern>
      <pattern id="isoDots" width="8" height="8" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r=".9" fill="currentColor" opacity=".55" />
      </pattern>
      <pattern id="isoLines" width="5" height="5" patternUnits="userSpaceOnUse">
        <path d="M1 0V5" stroke="currentColor" />
      </pattern>
      <radialGradient id="isoFade"><stop offset=".5" stopColor="white" /><stop offset="1" stopColor="white" stopOpacity="0" /></radialGradient>
      <mask id="isoMask"><ellipse cx="258" cy="179" rx="288" ry="202" fill="url(#isoFade)" /></mask>
      <linearGradient id="isoBlue" x2="0" y2="1">
        <stop stopColor="var(--drawing-top)" /><stop offset="1" stopColor="var(--drawing-bottom)" />
      </linearGradient>
    </defs>
    <path fill="url(#isoGrid)" mask="url(#isoMask)" d="M0 0H560V360H0Z" />
    <g stroke="currentColor" opacity=".65" strokeWidth="1">
      <path d="M10 208 390 18M82 334 507 121M142 24 513 210M20 157 359 327" strokeDasharray="3 6" />
      <path d="M43 86h10m-5-5v10m-9 179h10m-5-5v10M417 40h10m-5-5v10m18 206h10m-5-5v10M333 301h10m-5-5v10" />
    </g>

    <g transform="translate(0 124)">
      <g transform={plane}>
        <path d={face} transform="translate(-6 6)" stroke="currentColor" fill="var(--drawing-edge)" />
        <path d={face} fill="var(--drawing-frost)" stroke="currentColor" />
        <path d={face} fill="url(#isoDots)" opacity=".5" />
        <g stroke="currentColor">
          <path d="M15 85h28l38 38h84M16 96h19l38 38h73M110 30v28l42 42v16M122 27v27l39 39" />
          {[[15,85],[16,96],[165,123],[146,134],[152,116],[161,93]].map(([cx,cy]) =>
            <circle key={cx} cx={cx} cy={cy} r="2.5" fill="var(--drawing-paper)" />)}
        </g>
      </g>
    </g>
    <g stroke="currentColor" strokeDasharray="3 4">
      <path d="M106 119V244M241 185V309M404 104V228M269 21V145" />
    </g>

    <g transform="translate(0 60)">
      <g transform={plane}>
        <path d={face} transform="translate(-10 10)" fill="var(--drawing-wall)" stroke="var(--drawing-wall)" />
        <path d="M0 13V145Q0 152 8 152H171L161 162H-2Q-10 162-10 154V23Z" fill="var(--drawing-wall)" />
        <path d="M0 12V145Q0 152 8 152L-2 162Q-10 162-10 154V22Z" fill="#16389b" />
        <path d={face} stroke="var(--drawing-wall)" fill="url(#isoBlue)" />
        <path d="M9 10V142H171V10Z" stroke="white" strokeOpacity=".4" strokeDasharray="2 4" />
        <path d="M22 93V127H57M121 127H158V93" stroke="white" strokeWidth="1.5" />
        <g transform="translate(63 96) scale(.67)" fill="white">
          <path d="M2 4H17V29A16 16 0 0 0 33 45H60L48.75 60H29A27 27 0 0 1 2 33Z" />
          <path d="M22 14L33 24 48 4H63L36 40H33A11 11 0 0 1 22 29Z" />
        </g>
      </g>
    </g>

    <g transform={plane}>
      <path d={face} transform="translate(-4 4)" stroke="currentColor" fill="var(--drawing-edge)" />
      <path d={face} fill="var(--drawing-paper)" stroke="currentColor" strokeWidth="1.4" />
      <path d="M0 24H180" stroke="currentColor" />
      {[12,21,30].map(x => <circle key={x} cx={x} cy="12" r="2.6" fill="currentColor" />)}
      <rect x="48" y="8" width="100" height="8" rx="4" fill="var(--drawing-frost)" />
      <rect x="15" y="38" width="55" height="10" rx="2" fill="currentColor" />
      <path d="M15 61H99M15 70H85M15 79H93M15 126H60M15 134H88" stroke="currentColor" opacity=".56" strokeWidth="3" />
      <rect x="15" y="93" width="44" height="16" rx="3" fill="var(--drawing-top)" />
      <rect x="113" y="38" width="52" height="98" rx="4" fill="var(--drawing-frost)" stroke="currentColor" />
      <path d="M118 43H160V131H118Z" fill="url(#isoLines)" opacity=".38" />
      <path d="m124 85 7-7 7 7-7 7zm12-10 11-11 10 10-11 11z" fill="var(--drawing-top)" />
    </g>

    <g stroke="currentColor" strokeWidth="1.1">
      <path d="M337 73 378 53H454M378 175 425 151H454M332 273 383 298H395" />
      {[[337,73],[378,175],[332,273]].map(([cx,cy]) =>
        <circle key={cx} cx={cx} cy={cy} r="3.5" fill="var(--drawing-paper)" strokeWidth="1.5" />)}
    </g>
    <g fill="currentColor" fontFamily="var(--font-mono)" fontSize="16" fontWeight="500">
      <text x="465" y="58">Next.js</text>
      <text x="465" y="156">SDK</text>
      <text x="405" y="303">Markdown</text>
      <text x="405" y="329">JSON · MCP</text>
    </g>
  </svg>;
}
