/**
 * Son des notifications de l'espace : court carillon synthétisé (aucun fichier à
 * télécharger). Préférence propre à l'appareil, activée par défaut. Sans effet si
 * le navigateur bloque le son (aucun geste sur la page depuis son ouverture).
 */
const KEY = 'zayan_notification_sound';
let context: AudioContext | null = null;

export function soundEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundEnabled(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Stockage indisponible (navigation privée) : réglage valable pour cette page seulement.
  }
}

/** Ce dont le carillon a besoin d'un AudioContext (un faux suffit dans les tests). */
export type ChimeAudio = Pick<AudioContext, 'state' | 'currentTime' | 'destination' | 'resume' | 'createOscillator' | 'createGain'>;

// Délai accordé au moteur audio suspendu pour repartir. Sans geste récent sur
// la page, le navigateur ne le relance qu'au geste suivant, parfois des
// minutes plus tard : les notes programmées partiraient alors d'un coup, bien
// après la notification. Passé ce délai, on ne sonne pas.
const RESUME_GRACE_MS = 400;

function ring(audio: ChimeAudio) {
  const start = audio.currentTime;
  // Deux notes montantes (la, mi), brèves et douces.
  [880, 1318.5].forEach((frequency, i) => {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const at = start + i * 0.14;
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.18, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.45);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.5);
  });
}

/** Joue le carillon sur ce moteur, tout de suite ou pas du tout. Vrai s'il a sonné. */
export async function chimeOn(audio: ChimeAudio, clock: () => number = () => performance.now()): Promise<boolean> {
  try {
    if (audio.state !== 'running') {
      const asked = clock();
      await audio.resume();
      if (clock() - asked > RESUME_GRACE_MS) return false;
    }
    ring(audio);
    return true;
  } catch {
    return false; // son indisponible : le nombre sur la cloche suffit
  }
}

export function playChime() {
  try {
    // Un seul moteur audio pour toute la page : les navigateurs en limitent le nombre.
    context ??= new AudioContext();
    void chimeOn(context);
  } catch {
    // Pas d'audio dans ce navigateur.
  }
}

/** Dernier nombre de non-lues vu par la cloche, et de quelle boutique. */
export type ChimeState = { vendor: string; unread: number } | null;

/**
 * Sonner ou non quand le nombre de non-lues change. Seulement s'il monte dans
 * la même boutique : en changeant de boutique, le nombre de l'autre n'est
 * pas une nouvelle notification.
 */
export function nextChime(previous: ChimeState, vendor: string, unread: number): { ring: boolean; state: ChimeState } {
  return {
    ring: previous !== null && previous.vendor === vendor && unread > previous.unread,
    state: { vendor, unread },
  };
}
