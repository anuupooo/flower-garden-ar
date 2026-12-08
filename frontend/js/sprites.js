/**
 * Sprite loader and multi-color botanical palette / tint cache.
 */

export const GARDEN_PALETTES = [
  {
    id: 'sakura',
    name: 'Sakura Mint',
    stem: '#2e6f40',
    stemHighlight: '#67c27c',
    leaves: ['#3ca35c', '#58c97a', '#7fe097'],
    flowerColors: ['#ff8fb8', '#ffb8d2', '#ffe0ec'],
    glow: 'rgba(255, 143, 184, 0.55)',
    vineHue: 0,
    flowerHue: 0,
    preferredFlower: 'tulip',
  },
  {
    id: 'azure',
    name: 'Azure Lily',
    stem: '#1f6b64',
    stemHighlight: '#4fd1c5',
    leaves: ['#259488', '#3ec2b2', '#7de8db'],
    flowerColors: ['#7ec8ff', '#b2e0ff', '#eef8ff'],
    glow: 'rgba(110, 200, 255, 0.55)',
    vineHue: 28,
    flowerHue: 0,
    preferredFlower: 'lily',
  },
  {
    id: 'crimson',
    name: 'Ruby Garden',
    stem: '#29572d',
    stemHighlight: '#5ea348',
    leaves: ['#337a3b', '#4ba34c', '#7bc96b'],
    flowerColors: ['#ff4769', '#ff7b93', '#ffd1dc'],
    glow: 'rgba(255, 75, 110, 0.55)',
    vineHue: -15,
    flowerHue: 0,
    preferredFlower: 'rose',
  },
  {
    id: 'sunlit',
    name: 'Sunlit Amber',
    stem: '#4d6b1f',
    stemHighlight: '#96c93d',
    leaves: ['#649927', '#89c43b', '#b8e36b'],
    flowerColors: ['#ffbe4d', '#ffe082', '#fff4cc'],
    glow: 'rgba(255, 198, 82, 0.55)',
    vineHue: -42,
    flowerHue: 45,
    preferredFlower: 'tulip',
  },
  {
    id: 'lavender',
    name: 'Lavender Mist',
    stem: '#34665c',
    stemHighlight: '#6cc4b4',
    leaves: ['#479184', '#63baaa', '#99e2d4'],
    flowerColors: ['#b78bff', '#d6bdff', '#f2e8ff'],
    glow: 'rgba(183, 139, 255, 0.55)',
    vineHue: 45,
    flowerHue: 65,
    preferredFlower: 'lily',
  },
  {
    id: 'coral',
    name: 'Coral Sunset',
    stem: '#2d6a4f',
    stemHighlight: '#52b788',
    leaves: ['#388e6c', '#52b788', '#8ce0b3'],
    flowerColors: ['#ff7f5c', '#ffb088', '#ffe3d1'],
    glow: 'rgba(255, 127, 92, 0.55)',
    vineHue: 12,
    flowerHue: 22,
    preferredFlower: 'rose',
  },
  {
    id: 'magenta',
    name: 'Berry Orchid',
    stem: '#265c4b',
    stemHighlight: '#54b898',
    leaves: ['#2e856e', '#48b093', '#84dec4'],
    flowerColors: ['#f25ce0', '#ff9cf3', '#ffd9fa'],
    glow: 'rgba(242, 92, 224, 0.55)',
    vineHue: 68,
    flowerHue: -45,
    preferredFlower: 'lily',
  },
  {
    id: 'jade',
    name: 'Emerald Gold',
    stem: '#1e6b3a',
    stemHighlight: '#4ad47a',
    leaves: ['#27964f', '#41c771', '#8bf2ae'],
    flowerColors: ['#70f0c8', '#b0ffea', '#fff3a8'],
    glow: 'rgba(112, 240, 200, 0.55)',
    vineHue: 18,
    flowerHue: 140,
    preferredFlower: 'tulip',
  },
];

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(new Error(`Failed to load sprite: ${src} (${err})`));
    img.src = src;
  });
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h, s, l) {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

/**
 * Create a hue-shifted offscreen canvas from a base image.
 */
function createHueVariant(img, hueDeg, satBoost = 1.05) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  if (Math.abs(hueDeg) < 1 && Math.abs(satBoost - 1) < 0.01) {
    return c;
  }
  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const data = imgData.data;
  const shift = ((hueDeg % 360) + 360) % 360 / 360;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 12) continue;
    const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    // Keep very dark outlines & pure highlights grounded; shift saturated hues cleanly
    if (s > 0.1 && l > 0.08 && l < 0.95) {
      const nh = (h + shift) % 1;
      const ns = Math.min(1, s * satBoost);
      const [nr, ng, nb] = hslToRgb(nh, ns, l);
      data[i] = nr;
      data[i + 1] = ng;
      data[i + 2] = nb;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return c;
}

export async function loadGardenSprites() {
  const [bow, lily, rose, tulip, vine] = await Promise.all([
    loadImage('assets/bow.png'),
    loadImage('assets/lily.png'),
    loadImage('assets/rose.png'),
    loadImage('assets/tulip.png'),
    loadImage('assets/vine.png'),
  ]);

  const flowerBases = { lily, rose, tulip };
  const variants = {
    bow: {
      default: createHueVariant(bow, 0, 1),
      mirrored: (() => {
        const c = document.createElement('canvas');
        c.width = bow.width;
        c.height = bow.height;
        const ctx = c.getContext('2d');
        ctx.translate(c.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(bow, 0, 0);
        return c;
      })(),
    },
    flowers: {},
    vines: {},
  };

  for (const pal of GARDEN_PALETTES) {
    variants.flowers[pal.id] = {
      lily: createHueVariant(flowerBases.lily, pal.flowerHue, 1.08),
      rose: createHueVariant(flowerBases.rose, pal.flowerHue, 1.08),
      tulip: createHueVariant(flowerBases.tulip, pal.flowerHue, 1.08),
    };
    variants.vines[pal.id] = createHueVariant(vine, pal.vineHue, 1.08);
  }

  return {
    raw: { bow, lily, rose, tulip, vine },
    variants,
  };
}
