import type { Shelf, ShelfCopy } from '@kinora/shared';
import { Canvas, type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, Euler, type Group, type InstancedMesh, Matrix4,
  type PerspectiveCamera, Quaternion, SRGBColorSpace, type Texture, TextureLoader, Vector3,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { spineColors } from '../shelves';
import { useTheme } from '../theme';
import { tint } from './Poster';

// Dimensions réelles, en centimètres.
const THICKNESS = 1.35;
const PITCH = 1.5;
const DEPTH = 13.5;
const ROW_HEIGHT = 21;
const PLANK = 1.4;
const FRONT = DEPTH / 2;
const caseHeight = (c: ShelfCopy) => (c.format === 'dvd' ? 19 : 17.1);
/** Une seule image pour toutes les tranches ; 2048 px passent sur tous les téléphones. */
const ATLAS = 2048;
const SPINE_RATIO = 13;

interface Slot {
  copy: ShelfCopy;
  x: number;
  y: number;
  height: number;
}

function layout(shelf: Shelf) {
  const longest = Math.max(12, ...shelf.rows.map((r) => Math.max(r.capacity, r.copies.length)));
  const width = longest * PITCH + 1;
  const height = shelf.rows.length * (ROW_HEIGHT + PLANK) + PLANK;
  const floor = (row: number) => height / 2 - (row + 1) * (ROW_HEIGHT + PLANK);
  const slots = shelf.rows.flatMap((row, r) =>
    row.copies.map((copy, i): Slot => ({
      copy,
      x: -width / 2 + 0.5 + (i + 0.5) * PITCH,
      y: floor(r) + caseHeight(copy) / 2,
      height: caseHeight(copy),
    })),
  );
  const planks = [height / 2 - PLANK / 2, ...shelf.rows.map((_, r) => floor(r) - PLANK / 2)];
  return { width, height, slots, planks };
}

type Layout = ReturnType<typeof layout>;
interface Unit extends Layout {
  shelf: Shelf;
  /** Milieu du meuble, dans la pile entière. */
  y: number;
}

/** Les étagères posées les unes sur les autres, la première en haut, chacune sous son enseigne. */
function stack(shelves: Shelf[], layouts: Layout[]) {
  const furniture = layouts.reduce((sum, l) => sum + l.height, 0);
  // Plus la pile est haute, plus elle est vue de loin : l'enseigne grandit pour rester lisible.
  const sign = shelves.length > 1 ? Math.min(12, Math.max(6, furniture * 0.03)) : 0;
  const height = furniture + sign * shelves.length;
  let top = height / 2;
  const units = layouts.map((l, i): Unit => {
    const y = top - sign - l.height / 2;
    top -= sign + l.height;
    return { ...l, shelf: shelves[i]!, y };
  });
  return { units, sign, height, width: Math.max(...layouts.map((l) => l.width)) };
}

function drawSpine(ctx: CanvasRenderingContext2D, copy: ShelfCopy, x: number, y: number, w: number, h: number) {
  const { bg, fg, band } = spineColors(copy);
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = band;
  ctx.fillRect(x, y, w, h * 0.04);
  ctx.save();
  ctx.translate(x + w / 2, y + h * 0.52);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = fg;
  ctx.font = `600 ${w * 0.62}px 'Bricolage Grotesque Variable', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const max = h * 0.86;
  let title = copy.title;
  if (ctx.measureText(title).width > max) {
    while (title && ctx.measureText(`${title}…`).width > max) title = title.slice(0, -1);
    title = `${title.trimEnd()}…`;
  }
  ctx.fillText(title, 0, 0);
  ctx.restore();
}

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Taille de case la plus nette qui laisse tenir toutes les tranches. */
function atlasGrid(count: number) {
  let w = 56;
  while (w > 4 && Math.floor(ATLAS / w) * Math.floor(ATLAS / (w * SPINE_RATIO)) < count) w--;
  return { w, h: w * SPINE_RATIO, columns: Math.floor(ATLAS / w) };
}

function useFontsReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const done = () => alive && setReady(true);
    document.fonts.load("600 20px 'Bricolage Grotesque Variable'").then(done, done);
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

function useDisposed<T extends { dispose(): void }>(value: T): T {
  useEffect(() => () => value.dispose(), [value]);
  return value;
}

/** Toutes les tranches en un seul maillage : un appel de dessin, quel que soit leur nombre. */
function Spines({ slots, hidden }: { slots: Slot[]; hidden: number | null }) {
  const fonts = useFontsReady();
  const invalidate = useThree((s) => s.invalidate);
  const grid = useMemo(() => atlasGrid(slots.length), [slots.length]);
  const texture = useDisposed(useMemo(() => {
    const rows = Math.ceil(slots.length / grid.columns);
    // Hauteur juste nécessaire : une petite étagère occupe peu de mémoire.
    return canvasTexture(ATLAS, Math.max(1, rows) * grid.h, (ctx) =>
      slots.forEach(({ copy }, i) =>
        drawSpine(ctx, copy, (i % grid.columns) * grid.w, Math.floor(i / grid.columns) * grid.h, grid.w, grid.h)));
  }, [slots, grid, fonts]));
  const geometry = useDisposed(useMemo(() => {
    const rows = Math.max(1, Math.ceil(slots.length / grid.columns));
    const position = new Float32Array(slots.length * 12);
    const uv = new Float32Array(slots.length * 8);
    const index: number[] = [];
    slots.forEach(({ copy, x, y, height }, i) => {
      const w = copy.id === hidden ? 0 : THICKNESS / 2;
      const h = copy.id === hidden ? 0 : height / 2;
      const z = FRONT + 0.03;
      position.set([x - w, y - h, z, x + w, y - h, z, x + w, y + h, z, x - w, y + h, z], i * 12);
      const u0 = ((i % grid.columns) * grid.w) / ATLAS;
      const u1 = u0 + grid.w / ATLAS;
      const v1 = 1 - Math.floor(i / grid.columns) / rows;
      const v0 = v1 - 1 / rows;
      uv.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 8);
      const o = i * 4;
      index.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('uv', new BufferAttribute(uv, 2));
    g.setIndex(index);
    return g;
  }, [slots, hidden, grid]));
  useEffect(() => invalidate(), [texture, geometry, invalidate]);
  return <mesh geometry={geometry}><meshBasicMaterial map={texture} /></mesh>;
}

function Cases({ slots, hidden, onSelect }: { slots: Slot[]; hidden: number | null; onSelect: (id: number) => void }) {
  const mesh = useRef<InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    const m = mesh.current!;
    const matrix = new Matrix4();
    const color = new Color();
    slots.forEach(({ copy, x, y, height }, i) => {
      const size = copy.id === hidden ? 0 : 1;
      matrix.makeScale(THICKNESS * size, height * size, DEPTH * size).setPosition(x, y, 0);
      m.setMatrixAt(i, matrix);
      m.setColorAt(i, color.set(spineColors(copy).bg));
    });
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor!.needsUpdate = true;
    m.computeBoundingSphere();
    invalidate();
  }, [slots, hidden, invalidate]);
  const click = (e: ThreeEvent<MouseEvent>) => {
    // Un glissement qui finit sur un boîtier fait tourner la vue, il ne le choisit pas.
    if (e.delta > 6 || e.instanceId === undefined) return;
    e.stopPropagation();
    onSelect(slots[e.instanceId]!.copy.id);
  };
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, slots.length]} onClick={click}>
      <boxGeometry />
      <meshLambertMaterial />
    </instancedMesh>
  );
}

/** Planches, montants et fond du meuble. */
const LIGHT = ['#c3c9d4', '#adb4c1', '#e2e6ec'] as const;
const WOOD = {
  salle: ['#4a5364', '#3a4250', '#1c222c'], videoclub: LIGHT, galerie: LIGHT, bibliotheque: ['#b0733f', '#8a5528', '#3d210e'],
  galaxie: ['#3b4258', '#2b3145', '#10131d'], noel: ['#8c2230', '#6e1824', '#123d30'],
  dune: ['#c07a3c', '#945323', '#6b3614'], terre: ['#5a4a2c', '#43371f', '#1d2620'],
} as const;

function Furniture({ width, height, planks }: Pick<Layout, 'width' | 'height' | 'planks'>) {
  const box = useDisposed(useMemo(() => new BoxGeometry(), []));
  const depth = DEPTH + 2;
  const [plank, side, back] = WOOD[useTheme()];
  return (
    <group>
      {planks.map((y) => (
        <mesh key={y} geometry={box} position={[0, y, -0.4]} scale={[width, PLANK, depth]}><meshLambertMaterial color={plank} /></mesh>
      ))}
      {[-1, 1].map((edge) => (
        <mesh key={edge} geometry={box} position={[(edge * (width + PLANK)) / 2, 0, -0.4]} scale={[PLANK, height, depth]}><meshLambertMaterial color={side} /></mesh>
      ))}
      <mesh geometry={box} position={[0, 0, -FRONT - 1.2]} scale={[width, height, 0.4]}><meshLambertMaterial color={back} /></mesh>
    </group>
  );
}

const SIGN_TEXT = {
  salle: '#ffffff', videoclub: '#14181f', galerie: '#14181f', bibliotheque: '#ffffff',
  galaxie: '#ffe81f', noel: '#ffffff', dune: '#ffffff', terre: '#ecbf55',
} as const;

/** Enseigne au nom de l'étagère, au-dessus de son meuble. */
function Sign({ label, width, height, y }: { label: string; width: number; height: number; y: number }) {
  const fonts = useFontsReady();
  const theme = useTheme();
  const invalidate = useThree((s) => s.invalidate);
  const full = width + 2 * PLANK;
  const texture = useDisposed(useMemo(() => {
    const h = 128;
    const w = Math.min(ATLAS, Math.round((h * full) / height));
    return canvasTexture(w, h, (ctx) => {
      ctx.fillStyle = WOOD[theme][1];
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = SIGN_TEXT[theme];
      ctx.font = "700 76px 'Bricolage Grotesque Variable', sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, w / 2, h / 2, w * 0.92);
    });
  }, [label, full, height, theme, fonts]));
  useEffect(() => invalidate(), [texture, invalidate]);
  return (
    <group position-y={y}>
      <mesh position-z={-0.4} scale={[full, height, DEPTH + 2]}><boxGeometry /><meshLambertMaterial color={WOOD[theme][1]} /></mesh>
      <mesh position-z={FRONT + 0.65} scale={[full, height, 1]}><planeGeometry /><meshBasicMaterial map={texture} /></mesh>
    </group>
  );
}

const loader = new TextureLoader();
function usePoster(copy: ShelfCopy): Texture | null {
  const [texture, setTexture] = useState<Texture | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let alive = true;
    let current: Texture | undefined;
    const show = (t: Texture) => {
      if (!alive) return t.dispose();
      current = t;
      setTexture(t);
      invalidate();
    };
    const drawn = () => show(canvasTexture(256, 324, (ctx) => {
      ctx.fillStyle = tint(copy.title);
      ctx.fillRect(0, 0, 256, 324);
      ctx.fillStyle = '#fff';
      ctx.font = "700 30px 'Bricolage Grotesque Variable', sans-serif";
      const lines: string[] = [];
      for (const word of copy.title.split(' ')) {
        const line = `${lines.at(-1) ?? ''} ${word}`.trim();
        if (lines.length && ctx.measureText(line).width <= 216) lines[lines.length - 1] = line;
        else lines.push(word);
      }
      lines.slice(0, 7).forEach((line, i, all) => ctx.fillText(line, 20, 300 - (all.length - 1 - i) * 36, 216));
    }));
    if (!copy.posterPath) drawn();
    else
      loader.load(`/api/images/w342${copy.posterPath}`, (t) => {
        t.colorSpace = SRGBColorSpace;
        // L'affiche (2:3) est plus haute que la jaquette : on rogne au lieu de déformer.
        t.repeat.y = (2 / 3) / (DEPTH / caseHeight(copy));
        t.offset.y = (1 - t.repeat.y) / 2;
        show(t);
      }, undefined, drawn);
    return () => {
      alive = false;
      current?.dispose();
    };
  }, [copy.id, copy.title, copy.posterPath, invalidate]);
  return texture;
}

// La tranche passe à gauche et l'affiche fait face, légèrement tournée.
const HELD = new Quaternion().setFromEuler(new Euler(0.06, -1.15, 0));

/** Le boîtier choisi sort de l'étagère et vient devant l'œil, où que soit la caméra. */
function HeldCase({ slot }: { slot: Slot }) {
  const { copy, x, y, height } = slot;
  const group = useRef<Group>(null);
  const progress = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0);
  const poster = usePoster(copy);
  const spine = useDisposed(useMemo(
    () => canvasTexture(64, 64 * SPINE_RATIO, (ctx) => drawSpine(ctx, copy, 0, 0, 64, 64 * SPINE_RATIO)), [copy]));
  const target = useThree((s) => s.controls) as OrbitControls | null;
  useFrame(({ camera, invalidate }, delta) => {
    if (progress.current < 1) {
      // Après une pause du rendu, le premier écart de temps peut être énorme.
      progress.current = Math.min(1, progress.current + Math.min(delta, 0.05) / 0.5);
      invalidate();
    }
    const t = 1 - (1 - progress.current) ** 3;
    const cam = camera as PerspectiveCamera;
    const distance = cam.position.distanceTo(target?.target ?? new Vector3()) * 0.35;
    const visible = 2 * distance * Math.tan((cam.fov * Math.PI) / 360);
    const scale = Math.min((0.72 * visible) / height, (0.68 * visible * cam.aspect) / DEPTH);
    const held = new Vector3(0, 0, -distance).applyQuaternion(cam.quaternion).add(cam.position);
    const g = group.current!;
    g.position.set(x, y, 0).lerp(held, t);
    g.quaternion.identity().slerp(cam.quaternion.clone().multiply(HELD), t);
    g.scale.setScalar(1 + (scale - 1) * t);
  });
  return (
    <group ref={group}>
      <mesh scale={[THICKNESS, height, DEPTH]}><boxGeometry /><meshLambertMaterial color={spineColors(copy).bg} /></mesh>
      <mesh position={[0, 0, FRONT + 0.03]} scale={[THICKNESS, height, 1]}><planeGeometry /><meshBasicMaterial map={spine} /></mesh>
      {poster && (
        <mesh position={[THICKNESS / 2 + 0.03, 0, 0]} rotation-y={Math.PI / 2} scale={[DEPTH * 0.97, height * 0.98, 1]}>
          <planeGeometry /><meshBasicMaterial map={poster} />
        </mesh>
      )}
    </group>
  );
}

/** `view` : partie de la pile à cadrer, soit toute la pile, soit une seule étagère. */
function Controls({ width, height, view }: { width: number; height: number; view: { width: number; height: number; y: number } }) {
  const { camera, gl, size, invalidate, set } = useThree();
  const controls = useMemo(() => new OrbitControls(camera), [camera]);
  useEffect(() => {
    controls.connect(gl.domElement);
    controls.enableDamping = true;
    controls.minAzimuthAngle = -1.3;
    controls.maxAzimuthAngle = 1.3;
    controls.minPolarAngle = 0.5;
    controls.maxPolarAngle = 2.1;
    const changed = () => {
      // La vue reste sur le meuble, même après un grand déplacement à deux doigts.
      controls.target.clamp(new Vector3(-width / 2, -height / 2, -5), new Vector3(width / 2, height / 2, 5));
      invalidate();
    };
    controls.addEventListener('change', changed);
    set({ controls });
    return () => {
      controls.removeEventListener('change', changed);
      controls.disconnect();
    };
  }, [controls, gl, invalidate, set, width, height]);
  // Recadre à l'ouverture, au changement d'étagère ou d'orientation.
  const aspect = size.width / size.height;
  useEffect(() => {
    const cam = camera as PerspectiveCamera;
    const half = Math.tan((cam.fov * Math.PI) / 360);
    const distance = (w: number, h: number) => Math.max((h + 6) / 2 / half, (w + 8) / 2 / half / aspect) + DEPTH;
    const fit = distance(view.width, view.height);
    // Même de près, on peut reculer jusqu'à revoir toute la pile.
    const furthest = distance(width, height) * 1.5;
    controls.maxDistance = furthest;
    controls.minDistance = 30;
    controls.target.set(0, view.y, 0);
    cam.position.set(fit * 0.24, view.y + fit * 0.1, fit * 0.96);
    cam.far = furthest * 3;
    cam.updateProjectionMatrix();
    controls.update();
    invalidate();
  }, [controls, camera, width, height, view.width, view.height, view.y, aspect, invalidate]);
  useFrame(() => void controls.update());
  return null;
}

/** Un meuble et ses boîtiers. Chacun a sa propre image de tranches : elles restent nettes quel que soit le nombre d'étagères. */
function ShelfUnit({ shelf, y, sign, selected, onSelect }: {
  shelf: Shelf; y: number; sign: number; selected: number | null; onSelect: (id: number) => void;
}) {
  const { width, height, slots, planks } = useMemo(() => layout(shelf), [shelf]);
  const hidden = slots.some((s) => s.copy.id === selected) ? selected : null;
  return (
    <group position-y={y}>
      <Furniture width={width} height={height} planks={planks} />
      {sign > 0 && <Sign label={shelf.label} width={width} height={sign} y={(height + sign) / 2} />}
      {slots.length > 0 && (
        <>
          <Cases key={slots.length} slots={slots} hidden={hidden} onSelect={onSelect} />
          <Spines slots={slots} hidden={hidden} />
        </>
      )}
    </group>
  );
}

/** Toutes les étagères empilées ; `focus` en cadre une seule. */
export default function Shelf3D({ shelves, focus, selected, onSelect }: {
  shelves: Shelf[]; focus: number | null; selected: number | null; onSelect: (id: number | null) => void;
}) {
  const { units, sign, width, height } = useMemo(() => stack(shelves, shelves.map(layout)), [shelves]);
  const count = units.reduce((n, u) => n + u.slots.length, 0);
  const focused = units.find((u) => u.shelf.id === focus);
  const view = focused ? { width: focused.width, height: focused.height + sign, y: focused.y + sign / 2 } : { width, height, y: 0 };
  const held = units.flatMap((u) => u.slots.map((s) => ({ ...s, y: s.y + u.y }))).find((s) => s.copy.id === selected);
  const name = shelves.length > 1 ? `${shelves.length} étagères empilées` : shelves[0]!.label;
  return (
    // Le rendu est à la demande : rien n'est calculé tant que rien ne bouge.
    <Canvas flat frameloop="demand" dpr={[1, 1.75]} camera={{ fov: 40, near: 1 }} gl={{ antialias: true, powerPreference: 'low-power' }}
      onPointerMissed={() => selected !== null && onSelect(null)}
      role="img" aria-label={`${name} en 3D : ${count} boîtiers. La liste ci-dessous permet de les choisir.`}>
      <ambientLight intensity={1.6} />
      <directionalLight position={[30, 60, 90]} intensity={2} />
      {units.map((u) => <ShelfUnit key={u.shelf.id} shelf={u.shelf} y={u.y} sign={sign} selected={selected} onSelect={onSelect} />)}
      {held && <HeldCase key={held.copy.id} slot={held} />}
      <Controls width={width} height={height} view={view} />
    </Canvas>
  );
}
