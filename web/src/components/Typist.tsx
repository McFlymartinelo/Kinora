import type { FilmDetail } from '@kinora/shared';
import { Fragment, useEffect, useRef, useState } from 'react';
import { calm } from '../effects';
import { Show } from './Show';

/** Le résumé tapé à la machine, dans le thème Bibliothèque. */
export const Typist = ({ film }: { film: FilmDetail }) => (
  <Show start="Taper le résumé à la machine" align="self-start" name={`À la machine : ${film.title}`} close="Fermer" className="typist">
    {() => <Desk title={film.title} parts={film.overview!.split(/\n+/)} />}
  </Show>
);

function Desk({ title, parts }: { title: string; parts: string[] }) {
  const [typing, setTyping] = useState(() => !calm());
  const desk = useRef<HTMLDivElement>(null);
  useEffect(() => (typing ? type(desk.current!, () => setTyping(false)) : undefined), [typing]);
  return (
    <>
      <div className="sheet sheet-done" tabIndex={0} hidden={typing}>
        <h2>{title}</h2>
        {parts.map((part, i) => <p key={i}>{part}</p>)}
      </div>
      {typing && (
        <>
          <p className="sr-only">{parts.join(' ')}</p>
          <div ref={desk} aria-hidden="true" className="desk">
            <div className="paper">
              <div className="sheet">
                <h2><Letters text={title} /></h2>
                {parts.map((part, i) => <p key={i}><Letters text={part} /></p>)}
              </div>
            </div>
            <Machine />
          </div>
        </>
      )}
    </>
  );
}

/** Chaque lettre à part ; un mot ne se coupe qu'en dernier recours. */
const Letters = ({ text }: { text: string }) => text.trim().split(/\s+/).map((word, i) => (
  <Fragment key={i}>{i > 0 && <s> </s>}<span className="typed-word">{[...word].map((letter, j) => <s key={j}>{letter}</s>)}</span></Fragment>
));

const KEYS = ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN,.'];

function Machine() {
  return (
    <svg viewBox="0 0 430 346" className="machine">
      <path d="M0 44h430v26H0z" fill="#14100d" />
      <path d="M0 44h430v6H0z" fill="#4a4038" />
      <path d="M-14 38h26v38h-26zM418 38h26v38h-26z" fill="#d3ae57" />
      <path d="M36 66h358l26 280H10z" fill="#221b17" />
      <path d="M52 74h326l6 58H46z" fill="#312722" />
      <path d="M150 74q65 60 130 0z" fill="#0d0a08" />
      <path className="hammer" d="M215 126V40" stroke="#c9c2b4" strokeWidth="5" strokeLinecap="round" />
      <path d="M150 104h130v28H150z" fill="#312722" />
      <text x="215" y="124" fontSize="19" fill="#e0bd62">Kinora</text>
      {KEYS.map((row, j) => [...row].map((letter, i) => {
        const [x, y] = [215 + (i - (row.length - 1) / 2) * 37, 164 + j * 46];
        return (
          <g key={letter} data-key={letter}>
            <circle cx={x} cy={y + 3} r="16.5" fill="#0b0807" />
            <circle cx={x} cy={y} r="16.5" fill="#d3ae57" />
            <circle cx={x} cy={y} r="13.5" fill="#fff6e0" />
            <text x={x} y={y + 5.5} fontSize="15" fill="#241a12">{letter}</text>
          </g>
        );
      }))}
      <g data-key=" ">
        <rect x="112" y="303" width="206" height="26" rx="13" fill="#d3ae57" />
        <rect x="115" y="305" width="200" height="20" rx="10" fill="#fff6e0" />
      </g>
    </svg>
  );
}

/** Tape les lettres une à une, puis appelle `done` ; rend de quoi s'arrêter. */
function type(desk: HTMLElement, done: () => void) {
  const sheet = desk.querySelector<HTMLElement>('.sheet')!;
  const hammer = desk.querySelector('.hammer')!;
  const letters = [...sheet.querySelectorAll('s')];
  // Un long résumé se tape plus vite : une vingtaine de secondes au plus.
  const pace = Math.min(44, 16_000 / letters.length);
  let timer = 0;
  let line = -1;
  let at = 0;
  const next = () => {
    const letter = letters[at];
    if (!letter) {
      timer = window.setTimeout(done, 900);
      return;
    }
    const { offsetTop: top, offsetLeft: left } = letter;
    // La feuille monte d'une ligne, et glisse avec le chariot.
    sheet.style.transform = `translate(${30 - (60 * left) / sheet.clientWidth}px, ${sheet.offsetHeight - top - 34}px)`;
    if (line >= 0 && top > line + 4) {
      line = top;
      timer = window.setTimeout(next, pace * 6);
      return;
    }
    line = top;
    at++;
    letter.className = 'typed';
    const character = letter.textContent!.normalize('NFD')[0]!.toUpperCase();
    const key = [...desk.querySelectorAll('[data-key]')].find((el) => el.getAttribute('data-key') === (character === '’' || character === "'" ? ',' : character));
    key?.animate([{ transform: 'none' }, { transform: 'translateY(6px)' }, { transform: 'none' }], 110);
    if (character !== ' ') hammer.animate([{ transform: 'translateY(60px)' }, { transform: 'none' }, { transform: 'translateY(60px)' }], 75);
    timer = window.setTimeout(next, /[.,!?…]/.test(character) ? pace * 4 : pace);
  };
  timer = window.setTimeout(next, 500);
  return () => clearTimeout(timer);
}
