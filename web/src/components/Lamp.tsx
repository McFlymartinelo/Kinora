import { useEffects } from '../effects';

/** Lampe de lecture pendue au bandeau du thème Bibliothèque, et le chat qui y dort ; `Library.tsx` les fait bouger. */
export function Lamp() {
  return useEffects()('lampe') && (
    <>
      <span aria-hidden="true" className="glow" />
      <span aria-hidden="true" className="lamp">
        <svg viewBox="0 0 68 52">
          <path d="M34-90V14" stroke="#e0bd62" strokeWidth="3" />
          <path d="M28 12h12v8H28z" fill="#e0bd62" />
          <path d="M6 42Q8 18 34 18T62 42z" fill="#1f7a55" />
          <path d="M14 36Q18 23 32 22" stroke="#8fe0b8" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".7" />
          <path d="M4 41h60v4H4z" fill="#e0bd62" />
          <ellipse cx="34" cy="46" rx="22" ry="4.5" fill="#fff3c4" />
        </svg>
      </span>
    </>
  );
}

/** Queue et dos sont des dessins à part : animés dans un même SVG, ils seraient recalculés à chaque image. */
export function Cat() {
  return useEffects()('lampe') && (
    <span aria-hidden="true" className="cat">
      <svg viewBox="0 0 100 46" className="cat-tail" strokeWidth="8" strokeLinecap="round" fill="none">
        <path d="M76 38C96 40 98 52 90 64q-4 7-10 3" stroke="#2b2320" />
        <path d="M83 69l-3-2" stroke="#fff3da" />
      </svg>
      <svg viewBox="0 0 100 46" className="cat-back"><path d="M14 45Q10 18 42 14q40-4 44 26 0 5-5 5z" fill="#2b2320" /></svg>
      <svg viewBox="0 0 100 46">
        <path d="M8 45h34q6 0 6-4t-6-4H18z" fill="#fff3da" />
        <path d="M2 32 5 12l9 6q6-2 12 0l9-6 2 20q0 12-17 12T2 32z" fill="#2b2320" />
        <path d="M8 18l1-3 3 3zM31 18l-2-3-2 3zM17 33l2.5 2.5L22 33z" fill="#d98c7e" />
        <path className="cat-asleep" d="M8 28q4 3 7 0M24 28q4 3 7 0" stroke="#e8c163" strokeWidth="2" fill="none" strokeLinecap="round" />
        <g className="cat-awake">
          <ellipse cx="12" cy="27" rx="4" ry="4.5" fill="#e8c163" />
          <ellipse cx="28" cy="27" rx="4" ry="4.5" fill="#e8c163" />
          <path d="M12 23.5v7M28 23.5v7" stroke="#120b08" strokeWidth="2" />
        </g>
      </svg>
    </span>
  );
}
