import { browser } from '$app/environment';
import type { RiffmeshSample } from '@riffmesh/commons-client';

export function formatAudioTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type.toLowerCase();
    return !['range', 'checkbox', 'radio', 'button', 'submit'].includes(type);
  }
  return false;
}

function createPlayerStore() {
  let currentSample = $state<RiffmeshSample | null>(null);
  let isPlaying = $state(false);
  let isBuffering = $state(false);
  let currentTime = $state(0);
  let duration = $state(0);
  let studioQueue = $state<RiffmeshSample[]>([]);

  let audioEl: HTMLAudioElement | null = null;
  let synthTimer: number | null = null;
  let synthCtx: AudioContext | null = null;

  function stopSynth() {
    if (synthTimer !== null) {
      window.clearInterval(synthTimer);
      synthTimer = null;
    }
  }

  function startSynthPreview(sample: RiffmeshSample) {
    stopSynth();
    if (!browser) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!synthCtx) synthCtx = new AudioCtx();
      if (synthCtx.state === 'suspended') synthCtx.resume().catch(() => {});

      const playTone = (freq: number) => {
        if (!synthCtx) return;
        const now = synthCtx.currentTime;
        const osc = synthCtx.createOscillator();
        const gain = synthCtx.createGain();
        osc.type = sample.type === 'ambience' ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.09, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
        osc.connect(gain);
        gain.connect(synthCtx.destination);
        osc.start(now);
        osc.stop(now + 0.75);
      };

      const notes =
        sample.type === 'loop'
          ? [146.83, 174.61, 220.0, 261.63]
          : sample.type === 'sfx'
          ? [523.25, 659.25, 783.99]
          : [220.0, 261.63, 329.63, 392.0];
      let step = 0;
      playTone(notes[0]);
      synthTimer = window.setInterval(() => {
        step = (step + 1) % notes.length;
        playTone(notes[step]);
        currentTime += 0.6;
        if (currentTime >= duration) {
          stopSynth();
          isPlaying = false;
          currentTime = 0;
        }
      }, 600);
    } catch {
      // ignore audio context blocks
    }
  }

  function ensureAudioEl(): HTMLAudioElement | null {
    if (!browser) return null;
    if (!audioEl) {
      audioEl = new Audio();
      audioEl.preload = 'metadata';
      audioEl.addEventListener('timeupdate', () => {
        if (audioEl) currentTime = audioEl.currentTime;
      });
      audioEl.addEventListener('loadedmetadata', () => {
        if (audioEl && Number.isFinite(audioEl.duration)) {
          duration = audioEl.duration;
        }
      });
      audioEl.addEventListener('waiting', () => {
        isBuffering = true;
      });
      audioEl.addEventListener('playing', () => {
        isBuffering = false;
      });
      audioEl.addEventListener('ended', () => {
        isPlaying = false;
        isBuffering = false;
        currentTime = 0;
      });
    }
    return audioEl;
  }

  return {
    get currentSample() {
      return currentSample;
    },
    get isPlaying() {
      return isPlaying;
    },
    get isBuffering() {
      return isBuffering;
    },
    get currentTime() {
      return currentTime;
    },
    get duration() {
      return duration;
    },
    get studioQueue() {
      return studioQueue;
    },
    playSample(sample: RiffmeshSample) {
      if (currentSample?.id === sample.id) {
        this.togglePlay();
        return;
      }

      stopSynth();
      const el = ensureAudioEl();
      el?.pause();

      currentSample = sample;
      duration = sample.durationSec;
      currentTime = 0;
      isPlaying = true;

      if (sample.audioUrl && el) {
        isBuffering = true;
        el.src = sample.audioUrl;
        el.play().catch(() => {
          isBuffering = false;
          isPlaying = false;
        });
      } else {
        isBuffering = false;
        startSynthPreview(sample);
      }
    },
    togglePlay() {
      if (!currentSample) return;
      const el = ensureAudioEl();
      if (isPlaying) {
        el?.pause();
        stopSynth();
        isPlaying = false;
        isBuffering = false;
      } else {
        isPlaying = true;
        if (currentSample.audioUrl && el) {
          el.play().catch(() => {
            isPlaying = false;
          });
        } else {
          startSynthPreview(currentSample);
        }
      }
    },
    seek(sec: number) {
      if (!currentSample) return;
      const clamped = Math.max(0, Math.min(duration || currentSample.durationSec, sec));
      currentTime = clamped;
      if (currentSample.audioUrl && audioEl) {
        audioEl.currentTime = clamped;
      }
    },
    stop() {
      audioEl?.pause();
      stopSynth();
      isPlaying = false;
      isBuffering = false;
      currentSample = null;
      currentTime = 0;
    },
    addToStudioQueue(sample: RiffmeshSample) {
      if (!studioQueue.some((s) => s.id === sample.id)) {
        studioQueue = [...studioQueue, sample];
      }
      if (browser) {
        try {
          localStorage.setItem('riffmesh-studio-queue', JSON.stringify(studioQueue));
        } catch {
          // ignore
        }
      }
    }
  };
}

export const playerStore = createPlayerStore();
