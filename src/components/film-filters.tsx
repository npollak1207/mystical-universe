/**
 * Hidden SVG <defs> that power the hand-drawn "boiling" ink outline used by
 * the `.sketch` utility. Three turbulence/displacement filters with different
 * seeds; CSS cycles between them on a stepped keyframe to recreate the
 * frame-to-frame line "boil" of classic cel animation.
 */
export function FilmFilters() {
  const seeds = [2, 7, 13];
  return (
    <svg
      aria-hidden
      focusable="false"
      width="0"
      height="0"
      style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}
    >
      <defs>
        {seeds.map((seed, i) => (
          <filter key={i} id={`boil-${i}`}>
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.018"
              numOctaves={2}
              seed={seed}
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="4.5"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        ))}
      </defs>
    </svg>
  );
}
