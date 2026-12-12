let globalVolume = 0.1; // Inicia em 10%
let soundsEnabled = true;

// Carrega preferências salvas
if (typeof window !== 'undefined') {
  const savedVol = localStorage.getItem('sound_volume');
  if (savedVol !== null) globalVolume = parseFloat(savedVol);
  const savedEnabled = localStorage.getItem('sound_enabled');
  if (savedEnabled !== null) soundsEnabled = savedEnabled !== 'false';
}

export function setGlobalVolume(vol: number) {
  globalVolume = Math.max(0, Math.min(1, vol));
  if (typeof window !== 'undefined') {
    localStorage.setItem('sound_volume', String(globalVolume));
  }
}

export function setSoundsEnabled(enabled: boolean) {
  soundsEnabled = enabled;
  if (typeof window !== 'undefined') {
    localStorage.setItem('sound_enabled', String(soundsEnabled));
  }
}

export function getGlobalVolume(): number {
  return globalVolume;
}

export function getSoundsEnabled(): boolean {
  return soundsEnabled;
}

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch((err) => console.warn('Erro ao resumir AudioContext:', err));
  }
  return audioCtx;
}

const lastPlayed: Record<string, number> = {
  click: 0,
  chime: 0,
  success: 0,
  whistle: 0,
};

const DEDUPLICATE_DELAY_MS = 150;

function canPlay(soundName: string): boolean {
  if (!soundsEnabled || globalVolume <= 0) return false;
  if (typeof document !== 'undefined' && document.hidden) return false;

  const now = Date.now();
  const lastTime = lastPlayed[soundName] || 0;
  if (now - lastTime < DEDUPLICATE_DELAY_MS) {
    return false;
  }
  lastPlayed[soundName] = now;
  return true;
}

// 1. Clique sutil de Dashboard/IDE
export function playClick() {
  if (!canPlay('click')) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(900, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.04);

  const initialVol = globalVolume * 0.12;
  gain.gain.value = initialVol;
  gain.gain.setValueAtTime(initialVol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start();
  osc.stop(ctx.currentTime + 0.05);
}

// 2. Chime suave de navegação
export function playChime() {
  if (!canPlay('chime')) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.value = 1.0;
  gain.gain.setValueAtTime(1.0, now);
  gain.connect(ctx.destination);

  const playTone = (freq: number, delay: number, dur: number, volFactor: number) => {
    const osc = ctx.createOscillator();
    const tGain = ctx.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + delay);
    
    const maxVol = globalVolume * 0.22 * volFactor;
    tGain.gain.value = 0;
    tGain.gain.setValueAtTime(0, now + delay);
    tGain.gain.linearRampToValueAtTime(maxVol, now + delay + 0.02);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
    
    osc.connect(tGain);
    tGain.connect(gain);
    
    osc.start(now + delay);
    osc.stop(now + delay + dur + 0.05);
  };

  playTone(523.25, 0, 0.22, 1);    // C5
  playTone(659.25, 0.06, 0.25, 0.8); // E5
}

// 3. Sucesso (avançar dia / conquista / contratação)
export function playSuccess() {
  if (!canPlay('success')) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.value = 1.0;
  gain.gain.setValueAtTime(1.0, now);
  gain.connect(ctx.destination);

  const playTone = (freq: number, delay: number, dur: number, volFactor: number) => {
    const osc = ctx.createOscillator();
    const tGain = ctx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + delay);
    
    const maxVol = globalVolume * 0.2 * volFactor;
    tGain.gain.value = 0;
    tGain.gain.setValueAtTime(0, now + delay);
    tGain.gain.linearRampToValueAtTime(maxVol, now + delay + 0.02);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
    
    osc.connect(tGain);
    tGain.connect(gain);
    
    osc.start(now + delay);
    osc.stop(now + delay + dur + 0.05);
  };

  playTone(523.25, 0, 0.12, 1);     // C5
  playTone(659.25, 0.05, 0.12, 0.8); // E5
  playTone(783.99, 0.1, 0.22, 0.9);  // G5
}

// 4. Apito de início/fim de jogo
export function playWhistle() {
  if (!canPlay('whistle')) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.value = 1.0;
  gain.gain.setValueAtTime(1.0, now);
  gain.connect(ctx.destination);

  const playWhistleTone = (freq: number, delay: number, dur: number) => {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const tGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + delay);
    
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq + 10, now + delay);

    const maxVol = globalVolume * 0.35;
    tGain.gain.value = 0;
    tGain.gain.setValueAtTime(0, now + delay);
    tGain.gain.linearRampToValueAtTime(maxVol, now + delay + 0.02);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);

    osc.connect(tGain);
    osc2.connect(tGain);
    tGain.connect(gain);

    osc.start(now + delay);
    osc2.start(now + delay);
    osc.stop(now + delay + dur + 0.05);
    osc2.stop(now + delay + dur + 0.05);
  };

  playWhistleTone(1800, 0, 0.1);
  playWhistleTone(1800, 0.15, 0.32);
}
