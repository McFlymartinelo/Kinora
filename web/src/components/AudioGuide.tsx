import type { FilmDetail } from '@kinora/shared';
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { calm } from '../effects';
import { Poster } from './Poster';
import { Show } from './Show';

/** Le résumé en audioguide, dans le thème Galerie claire. */
export const AudioGuide = ({ film }: { film: FilmDetail }) => (
  <Show start="Écouter l'audioguide" align="self-start" name={`Audioguide : ${film.title}`} close="Fermer" className="guide">
    {() => <Player film={film} />}
  </Show>
);

/** Le texte en paragraphes de mots, et le numéro du premier mot de chaque phrase : la voix en dit une à la fois. */
function score(text: string) {
  const sentences: number[] = [];
  let total = 0;
  const paragraphs = text.split(/\n+/).map((part) => part.trim()).filter(Boolean).map((part) =>
    part.split(/\s+/).map((word, i, words) => {
      if (i === 0 || /[.!?…][»”")]*$/.test(words[i - 1]!)) sentences.push(total);
      return { word, rank: total++ };
    }));
  return { paragraphs, sentences, words: paragraphs.flat().map((w) => w.word), total };
}

const BARS = Array.from({ length: 38 }, (_, i) => ({
  '--duree': `${0.28 + ((i * 7) % 5) * 0.07}s`, '--avance': `${((i * 13) % 10) * -0.1}s`,
  '--haut': (0.3 + 0.7 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.31))).toFixed(2),
}) as CSSProperties);

/** Le mot en cours avance avec la voix de l'appareil si elle est allumée, sinon à une allure de lecture. */
function Player({ film }: { film: FilmDetail }) {
  const { paragraphs, sentences, words, total } = useMemo(() => score(film.overview!), [film.overview]);
  // Sans animations, le texte entier est là d'emblée ; l'écoute reste possible.
  const [at, setAt] = useState(calm() ? total : 0);
  const [wanted, setWanted] = useState(!calm());
  const [voice, setVoice] = useState(false);
  const synth = window.speechSynthesis as SpeechSynthesis | undefined;
  const [mute, setMute] = useState(!synth);
  const playing = wanted && at < total;
  const sentence = sentences.findLastIndex((start) => start <= at);

  useEffect(() => {
    if (!playing || voice) return;
    const word = words[at]!;
    const timer = setTimeout(() => setAt(at + 1), 170 + word.length * 34 + (/[.,;:!?…]$/.test(word) ? 260 : 0));
    return () => clearTimeout(timer);
  }, [at, playing, voice, words]);

  const now = useRef(at);
  useEffect(() => {
    now.current = at;
  }, [at]);
  useEffect(() => {
    if (!synth || !playing || !voice) return;
    // Après une pause, la voix reprend au mot où elle s'est arrêtée.
    const start = now.current;
    const end = sentences[sentence + 1] ?? total;
    const text = words.slice(start, end).join(' ');
    const line = new SpeechSynthesisUtterance(text);
    line.lang = 'fr-FR';
    let live = true;
    line.onboundary = (e) => {
      if (live && e.name !== 'sentence') setAt(Math.min(end - 1, start + text.slice(0, e.charIndex).split(' ').length - 1));
    };
    line.onend = () => {
      if (live) setAt(end);
      live = false;
    };
    // Pas de voix sur l'appareil : le texte continue sans elle.
    line.onerror = () => {
      if (!live) return;
      live = false;
      setMute(true);
      setVoice(false);
    };
    synth.speak(line);
    return () => {
      if (live) synth.cancel();
      live = false;
    };
  }, [playing, voice, sentence, sentences, synth, total, words]);

  // L'écran suit le texte, jusqu'à ce qu'on le fasse défiler soi-même.
  const following = useRef(true);
  const current = useRef<HTMLElement>(null);
  useEffect(() => {
    if (following.current) current.current?.scrollIntoView({ block: 'nearest' });
  }, [at]);
  const release = () => {
    following.current = false;
  };

  return (
    <>
      <div className="guide-head">
        <Poster title={film.title} path={film.posterPath} size="w185" decorative className="w-16 shrink-0" />
        <h2>{film.title}</h2>
      </div>
      <div aria-hidden="true" className="wave" data-on={playing ? '' : undefined}>{BARS.map((style, i) => <i key={i} style={style} />)}</div>
      <div className="guide-text" tabIndex={0} onWheel={release} onTouchMove={release}>
        {paragraphs.map((part, i) => (
          <p key={i}>
            {part.map(({ word, rank }) => (
              <span key={rank}><span ref={rank === at ? current : undefined} className={rank < at ? 'said' : rank === at ? 'saying' : undefined}>{word}</span> </span>
            ))}
          </p>
        ))}
      </div>
      <div className="guide-keys">
        <button type="button" onClick={() => {
          following.current = true;
          if (at >= total) setAt(0);
          setWanted(!playing);
        }}>
          {playing ? 'Pause' : at >= total ? 'Réécouter' : 'Reprendre'}
        </button>
        <button type="button" disabled={mute} onClick={() => setVoice(!voice)}>
          {mute ? 'Voix indisponible' : voice ? 'Couper la voix' : 'Activer la voix'}
        </button>
      </div>
    </>
  );
}
