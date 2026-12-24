import { type CSSProperties, Fragment, type ReactNode, useRef } from 'react';

interface Props {
  text: string;
  className: string;
  /** Titre et ornements, avant le texte. */
  children: ReactNode;
  /** Met la première lettre en lettrine. */
  initial?: boolean;
  onWord?: (word: Element) => void;
  /** Le texte défile dans son cadre, et non avec tout l'écran : le clavier doit pouvoir l'atteindre. */
  framed?: boolean;
}

/** Un résumé qui paraît mot à mot ; `--rang` donne le tour de chaque mot (`.word`) aux styles. */
export function Told({ text, className, children, initial, onWord, framed }: Props) {
  // L'écran suit le texte, jusqu'à ce qu'on le fasse défiler soi-même.
  const following = useRef(true);
  const release = () => {
    following.current = false;
  };
  let beat = 0;
  return (
    <div className={className} tabIndex={framed ? 0 : undefined} onWheel={release} onTouchMove={release}
      onAnimationStart={(e) => {
        const word = e.target as Element;
        if (!word.classList.contains('word')) return;
        if (following.current) word.scrollIntoView({ block: 'nearest', behavior: onWord ? 'auto' : 'smooth' });
        onWord?.(word);
      }}>
      {children}
      {text.split(/\n+/).map((part, i) => {
        beat += 3;
        return (
          <p key={i}>
            {part.trim().split(/\s+/).map((word, j) => {
              const style = { '--rang': beat++ } as CSSProperties;
              const [letter] = initial && i + j === 0 ? /^[^\p{L}\p{N}]*./u.exec(word) ?? [] : [];
              return (
                <Fragment key={j}>
                  {letter
                    ? <><span className="initial">{letter}</span><span className="word" style={style}>{word.slice(letter.length)}</span></>
                    : <span className="word" style={style}>{word}</span>}{' '}
                </Fragment>
              );
            })}
          </p>
        );
      })}
    </div>
  );
}
