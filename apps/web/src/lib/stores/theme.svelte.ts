import { browser } from '$app/environment';

export type ThemeMode = 'dark' | 'light';

export interface AccentPreset {
  id: string;
  label: string;
  hexDark: string;
  fgDark: string;
  hexLight: string;
  fgLight: string;
  rgbDark: string;
  rgbLight: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: 'turquoise',
    label: 'Turquoise Cyan',
    hexDark: '#22d3ee',
    fgDark: '#051b22',
    hexLight: '#0891b2',
    fgLight: '#ffffff',
    rgbDark: '34, 211, 238',
    rgbLight: '8, 145, 178'
  },
  {
    id: 'teal',
    label: 'Teal Reef',
    hexDark: '#2dd4bf',
    fgDark: '#04231f',
    hexLight: '#0d9488',
    fgLight: '#ffffff',
    rgbDark: '45, 212, 191',
    rgbLight: '13, 148, 136'
  },
  {
    id: 'aqua',
    label: 'Oceanic Aqua',
    hexDark: '#38bdf8',
    fgDark: '#061f2e',
    hexLight: '#0284c7',
    fgLight: '#ffffff',
    rgbDark: '56, 189, 248',
    rgbLight: '2, 132, 199'
  },
  {
    id: 'mint',
    label: 'Seafoam Mint',
    hexDark: '#34d399',
    fgDark: '#06281c',
    hexLight: '#059669',
    fgLight: '#ffffff',
    rgbDark: '52, 211, 153',
    rgbLight: '5, 150, 105'
  }
];

function createThemeStore() {
  let mode = $state<ThemeMode>('light');
  let accent = $state<AccentPreset>(ACCENT_PRESETS[0]);

  if (browser) {
    mode = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  }

  function applyTokens() {
    if (!browser) return;
    const root = document.documentElement;
    if (mode === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
      root.style.colorScheme = 'dark';
      root.style.setProperty('--accent', accent.hexDark);
      root.style.setProperty('--accent-fg', accent.fgDark);
      root.style.setProperty('--accent-rgb', accent.rgbDark);
      root.style.setProperty('--accent-soft', `rgba(${accent.rgbDark}, 0.14)`);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#080b0e');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
      root.style.colorScheme = 'light';
      root.style.setProperty('--accent', accent.hexLight);
      root.style.setProperty('--accent-fg', accent.fgLight);
      root.style.setProperty('--accent-rgb', accent.rgbLight);
      root.style.setProperty('--accent-soft', `rgba(${accent.rgbLight}, 0.11)`);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#f7fbfc');
    }
  }

  return {
    get mode() {
      return mode;
    },
    get accent() {
      return accent;
    },
    toggleMode() {
      mode = mode === 'dark' ? 'light' : 'dark';
      if (browser) {
        try {
          localStorage.setItem('riffmesh-theme', mode);
        } catch {
          // ignore
        }
      }
      applyTokens();
    },
    setAccent(preset: AccentPreset) {
      accent = preset;
      applyTokens();
    },
    sync() {
      applyTokens();
    }
  };
}

export const themeStore = createThemeStore();
