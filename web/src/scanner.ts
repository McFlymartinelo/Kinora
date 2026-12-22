import { isValidEan } from '@kinora/shared';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

// Servi par Kinora : par défaut, la bibliothèque irait le chercher sur un CDN.
prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } });

export type CameraProblem = 'insecure' | 'denied' | 'missing' | 'busy';
export class CameraError extends Error {
  constructor(readonly problem: CameraProblem) {
    super(problem);
  }
}

const PAUSE_MS = 80;

export interface Scan {
  stop(): void;
  /** Absent si l'appareil n'a pas de lampe pilotable. */
  setTorch?: (on: boolean) => Promise<void>;
}

/** Ouvre la caméra arrière et appelle `onCode` une seule fois, avec un code sûr. */
export async function startScan(video: HTMLVideoElement, onCode: (ean: string) => void, ignored?: string): Promise<Scan> {
  if (!navigator.mediaDevices) throw new CameraError('insecure');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    throw new CameraError(name === 'NotAllowedError' ? 'denied' : name === 'NotFoundError' ? 'missing' : 'busy');
  }
  const track = stream.getVideoTracks()[0]!;
  let stopped = false;
  const stop = () => {
    stopped = true;
    for (const t of stream.getTracks()) t.stop();
    video.srcObject = null;
  };
  // `torch` et `focusMode` ne sont pas décrits par les types du DOM.
  const can = (track.getCapabilities?.() ?? {}) as { torch?: boolean; focusMode?: string[] };
  const apply = (set: object) => track.applyConstraints({ advanced: [set as MediaTrackConstraintSet] });
  if (can.focusMode?.includes('continuous')) void apply({ focusMode: 'continuous' }).catch(() => {});

  video.srcObject = stream;
  // Refusé si la page est quittée entre-temps ; la boucle attend alors l'image.
  await video.play().catch(() => {});
  void read(video, () => stopped, ignored).then(
    (ean) => {
      stop();
      if (ean) onCode(ean);
    },
    (err) => {
      console.error('Lecture impossible :', err);
      stop();
    },
  );
  return { stop, setTorch: can.torch ? (on) => apply({ torch: on }) : undefined };
}

async function read(video: HTMLVideoElement, stopped: () => boolean, ignored?: string): Promise<string | null> {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  let previous = '';
  while (!stopped()) {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      context.drawImage(video, 0, 0);
      const found = await readBarcodes(context.getImageData(0, 0, canvas.width, canvas.height), {
        formats: ['EAN13', 'UPCA'],
        maxNumberOfSymbols: 1,
      });
      const code = found[0]?.text ?? '';
      // Deux lectures identiques de suite : un reflet peut produire un faux code valide.
      if (code && code === previous && code !== ignored && isValidEan(code)) return stopped() ? null : code;
      previous = code;
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
  return null;
}
