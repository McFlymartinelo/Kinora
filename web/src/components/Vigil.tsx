import type { FilmDetail } from '@kinora/shared';
import { useEffect, useRef } from 'react';
import { calm } from '../effects';
import { Show } from './Show';
import { Told } from './Told';

/** Le résumé raconté devant la cheminée, dans le thème Noël. */
export const Vigil = ({ film }: { film: FilmDetail }) => (
  <Show start="Raconter au coin du feu" align="self-start" name={`La veillée : ${film.title}`} close="Fermer" className="vigil">
    {() => (
      <>
        <div aria-hidden="true" className="fire-glow" />
        <Told text={film.overview!} className="vigil-text" framed>
          <h2 className="font-display">{film.title}</h2>
        </Told>
        <Hearth />
      </>
    )}
  </Show>
);

const BAUBLES = [['#ffd166', 30], ['#ff6b5e', 90], ['#7fd0ff', 300], ['#8be28b', 362], ['#ff6b5e', -40], ['#ffd166', 430]] as const;
const SOCKS = [['#c22a3a', 28], ['#1f7a55', 300], ['#c22a3a', 346]] as const;

/** Cheminée de 392 × 300 ; son mur et son manteau continuent de chaque côté sur un écran large. */
function Hearth() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => burn(canvas.current!), []);
  return (
    <div aria-hidden="true" className="hearth">
      <svg viewBox="0 0 392 300">
        <pattern id="briques" width="80" height="40" patternUnits="userSpaceOnUse">
          <path d="M0 0h80v40H0z" fill="#5b2a1c" />
          <path d="M8 10h42M48 30h42M-32 30h42" stroke="#6f3624" strokeWidth="7" strokeLinecap="round" />
        </pattern>
        <path d="M-1500 20h3392v280h-3392zM84 290h224V160q0-58-112-58T84 160z" fill="url(#briques)" fillRule="evenodd" />
        <path d="M84 290V160q0-58 112-58t112 58v130" fill="none" stroke="#8f4a31" strokeWidth="12" />
        <path d="M-1500 286h3392v14h-3392z" fill="#33150c" />
      </svg>
      <canvas ref={canvas} width="392" height="300" />
      <svg viewBox="0 0 392 300">
        <g stroke="#3a1a0c" strokeWidth="2">
          <rect x="128" y="262" width="136" height="20" rx="10" fill="#7a4524" />
          <rect x="142" y="246" width="112" height="19" rx="9" fill="#8d5330" transform="rotate(-6 198 255)" />
        </g>
        <path d="M-1500 8h3392v16h-3392z" fill="#8d5330" />
        <path d="M-1500 2h3392v8h-3392z" fill="#1f7a55" />
        {BAUBLES.map(([color, x]) => <circle key={x} cx={x} cy="10" r="5" fill={color} />)}
        {SOCKS.map(([color, x]) => (
          <g key={x} className="sock">
            <path d={`M${x} 24h24v30q0 6 10 8 12 4 8 14-4 8-20 6-24-2-22-22z`} fill={color} />
            <path d={`M${x - 3} 20h30v11h-30z`} fill="#fff" />
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Flammes en boules de lumière qui montent ; une seule image si les animations sont réduites. */
function burn(canvas: HTMLCanvasElement) {
  const pen = canvas.getContext('2d')!;
  pen.globalCompositeOperation = 'lighter';
  const flames = Array.from({ length: 46 }, () => ({ age: Math.random(), x: (Math.random() - 0.5) * 124, size: 0.6 + Math.random() * 0.6 }));
  const still = calm();
  let frame = 0;
  let last = 0;
  const tick = (time: number) => {
    if (!still) frame = requestAnimationFrame(tick);
    if (last && time - last < 30) return;
    const seconds = Math.min(100, time - last) / 1000;
    last = time;
    pen.clearRect(0, 0, 392, 300);
    for (const f of flames) {
      f.age += seconds * 1.15;
      if (f.age > 1) {
        f.age = 0;
        f.x = (Math.random() - 0.5) * 124;
      }
      const x = 196 + f.x * (1 - f.age * 0.75) + Math.sin(time / 140 + f.size * 9) * 6 * f.age;
      const y = 256 - f.age * 150 * f.size;
      const radius = (1 - f.age) * 36 * f.size + 3;
      const light = pen.createRadialGradient(x, y, 0, x, y, radius);
      light.addColorStop(0, `rgb(255 ${190 - f.age * 130} ${70 - f.age * 60} / ${0.75 * (1 - f.age)})`);
      light.addColorStop(1, 'rgb(255 60 0 / 0)');
      pen.fillStyle = light;
      pen.beginPath();
      pen.arc(x, y, radius, 0, 7);
      pen.fill();
    }
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
