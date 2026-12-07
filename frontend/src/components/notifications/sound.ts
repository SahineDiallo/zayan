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

export function playChime() {
  try {
    // Un seul moteur audio pour toute la page : les navigateurs en limitent le nombre.
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    const audio = context;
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
  } catch {
    // Son indisponible : le nombre sur la cloche suffit.
  }
}
