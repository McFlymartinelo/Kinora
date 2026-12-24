import { isOn, useEffects } from '../effects';
import { interlude, type Play, type Scene, STILL } from './Passage';
import { Taps, Weather } from './Weather';

/* Le mouvement du thème Terre du Milieu : braises et feux d'alarme, anneaux, porte de pierre et page tournée. */

export function Realm() {
  const on = useEffects();
  return (
    <>
      {/* Les feux s'allument de cime en cime quand on fait défiler ; ils sont dans terre.css. */}
      {on('feux') && <Weather className="embers" light="--feux" start={embers} />}
      {on('or') && <Taps mark={ring} />}
    </>
  );
}

const between = (min: number, max: number) => min + Math.random() * (max - min);

function embers() {
  const sparks = Array.from({ length: 70 }, () => ({
    x: Math.random(), y: Math.random(), speed: between(14, 44), phase: between(0, 6), size: between(0.7, 2),
  }));
  return (pen: CanvasRenderingContext2D, width: number, height: number, seconds: number, time: number) => {
    pen.fillStyle = '#ff9a3c';
    // Autant de braises à surface égale, du téléphone à l'ordinateur.
    for (const s of sparks.slice(0, Math.round((width * height) / 13000))) {
      s.y -= (s.speed * seconds) / height;
      if (s.y < -0.02) {
        s.y = 1.02;
        s.x = Math.random();
      }
      const x = s.x * width + Math.sin(time / 900 + s.phase) * 14;
      const glow = Math.max(0, 0.75 * Math.min(1, s.y * 1.6) * (0.6 + 0.4 * Math.sin(time / 170 + s.phase)));
      for (const [radius, alpha] of [[s.size, glow], [s.size * 3.4, glow * 0.22]] as const) {
        pen.globalAlpha = alpha;
        pen.beginPath();
        pen.arc(x, s.y * height, radius, 0, 7);
        pen.fill();
      }
    }
    pen.globalAlpha = 1;
  };
}

const ring: Parameters<typeof Taps>[0]['mark'] = (add) =>
  add('gold-ring', [
    { transform: 'scale(.2)', opacity: 0 },
    { transform: 'scale(1) rotate(60deg)', opacity: 1, offset: 0.35 },
    { transform: 'scale(1.08) rotate(110deg)', opacity: 0.9, offset: 0.6 },
    { transform: 'scale(1.35) rotate(150deg)', opacity: 0 },
  ], { duration: 900, easing: 'ease-out' });

const star = (x: number, y: number, r: number) =>
  `<path class="star" d="M${x} ${y - r}l${r / 4} ${r * 0.75} ${r * 0.75} ${r / 4}-${r * 0.75} ${r / 4}-${r / 4} ${r * 0.75}-${r / 4}-${r * 0.75}-${r * 0.75}-${r / 4} ${r * 0.75}-${r / 4}z"/>`;
const lines = (...paths: string[]) => paths.map((d) => `<path class="moonline" pathLength="1" d="${d}"/>`).join('');
/** Une arche entre deux colonnes, deux arbres et des étoiles, tracés dans la pierre au clair de lune. */
const DOOR = `<svg viewBox="0 0 300 620" preserveAspectRatio="xMidYMid slice">
<path d="M0 70h90l12 30h110l8-26h80M0 210h40l10 24M300 236h-44l-10-30M0 420h36l8 30M300 440h-50l-6 26M60 0l10 70M210 0l-8 100M0 560h110l10-24h90l12 30h78" stroke="#192223" stroke-width="2" fill="none"/>
<path d="M150 0v620" stroke="#0f1616" stroke-width="2"/>
<g stroke-width="2">${lines('M44 540V260a106 106 0 0 1 212 0V540', 'M66 540V260a84 84 0 0 1 168 0V540', 'M36 262h38M226 262h38M36 270h38M226 270h38M34 540h42M224 540h42')}</g>
<g stroke-width="1.4">${lines(
  'M55 530C40 480 70 460 55 420S70 350 55 278M55 530C70 480 40 460 55 420S40 350 55 278M245 530C230 480 260 460 245 420S260 350 245 278M245 530C260 480 230 460 245 420S230 350 245 278',
  'M108 540C112 470 100 430 108 380M108 440C96 424 90 410 92 392M108 430C122 414 126 402 124 386M192 540C188 470 200 430 192 380M192 440C204 424 210 410 208 392M192 430C178 414 174 402 176 386',
  'M108 380a22 26 0 1 1 .1 0M192 380a22 26 0 1 1 .1 0',
)}</g>
${star(62, 196, 8)}${star(92, 170, 8)}${star(150, 154, 10)}${star(208, 170, 8)}${star(238, 196, 8)}${star(150, 283, 21)}</svg>`;

/** Millisecondes : la porte se dessine, `shut` passe, puis elle s'ouvre. Au retour, elle se ferme et s'efface. */
const OPENING = { shut: 700, swing: 620 };
const CLOSING = { shut: 330, fade: 320 };

/** Joue la porte dans `veil` ; `covered` est appelé quand elle cache tout l'écran. */
function door(veil: HTMLElement, play: Play, opening: boolean, covered: () => void) {
  const gate = document.createElement('div');
  gate.className = 'gate';
  gate.innerHTML = `<div class="leaf">${DOOR}</div><div class="leaf">${DOOR}</div>`;
  veil.append(gate);
  const leaves = [...gate.children];
  const swing = (options: KeyframeAnimationOptions) =>
    leaves.map((leaf, i) => play(leaf, [{ transform: 'none' }, { transform: `rotateY(${i ? 96 : -96}deg)` }], options))[0]!;
  play(veil, STILL, { duration: opening ? OPENING.shut : CLOSING.shut }).finished.then(covered, () => {});
  if (!opening) {
    swing({ duration: CLOSING.shut, easing: 'cubic-bezier(.5,0,.6,1)', direction: 'reverse' });
    return play(gate, [{ opacity: 1 }, { opacity: 0 }], { duration: CLOSING.fade, delay: CLOSING.shut });
  }
  play(gate, [{ opacity: 0 }, { opacity: 1 }], { duration: 240 });
  for (const line of gate.querySelectorAll('.moonline'))
    play(line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 520, delay: 90, easing: 'ease-in-out' });
  for (const point of gate.querySelectorAll('.star')) play(point, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 430 });
  return swing({ duration: OPENING.swing, delay: OPENING.shut, easing: 'cubic-bezier(.6,0,.4,1)' });
}

/** Films derrière la porte de pierre, onglets tournés comme les pages d'un livre. */
export const middlePassage: Scene = {
  allows: (move) => isOn(move === 'onglet' ? 'page' : 'porte'),
  run({ move, veil, copy, page, play, free }) {
    if (move === 'onglet') {
      const shade = document.createElement('div');
      shade.className = 'page-shade';
      const sheet = document.createElement('div');
      sheet.className = 'page-turn';
      sheet.append(copy);
      veil.append(shade, sheet);
      const options = { duration: 760, easing: 'cubic-bezier(.45,0,.35,1)' };
      play(shade, [{ opacity: 1 }, { opacity: 0 }], options);
      return {
        end: play(sheet, [
          { transform: 'rotateY(0) skewY(0)' }, { transform: 'rotateY(-48deg) skewY(-2.5deg)', offset: 0.5 }, { transform: 'rotateY(-93deg) skewY(0)' },
        ], options),
      };
    }
    veil.classList.add('overall');
    const opening = move === 'fiche';
    // La copie est transparente par endroits : la nouvelle page attend que la porte la cache.
    play(page, [{ opacity: 0 }, { opacity: 0 }], { duration: opening ? OPENING.shut : CLOSING.shut, fill: 'none' });
    return {
      end: door(veil, play, opening, () => {
        copy.style.visibility = 'hidden';
        // Jusqu'ici, le voile évite un appui sur une page encore cachée.
        free();
      }),
    };
  },
};

/** La porte s'ouvre sur un autre thème, sans changer de page. */
export const passGate = (arrive: () => void) => interlude((veil, play, covered) => door(veil, play, true, covered), arrive);
