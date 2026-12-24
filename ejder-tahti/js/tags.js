/**
 * Small canvas-drawn sprites that float over the board: a unit's health, a
 * city's name plate and damage numbers. Sprites rather than DOM labels, so they
 * move with the camera for free and never fall a frame behind it.
 */

import * as THREE from '../vendor/three/three.module.min.js';

const FONT = '"Alegreya Sans", "Trebuchet MS", sans-serif';
const WOOD = '#1d0b0f';
const BONE = '#f7ecd6';

export class Tag {
  constructor(width, height, worldHeight) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.texture, transparent: true, depthTest: false, depthWrite: false,
    }));
    this.sprite.scale.set((worldHeight * width) / height, worldHeight, 1);
    this.key = '';
  }

  /** Redraw only when what it says has changed. */
  draw(key, paint) {
    if (key === this.key) return;
    this.key = key;
    const ctx = this.canvas.getContext('2d');
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    paint(ctx, this.canvas.width, this.canvas.height);
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.sprite.removeFromParent();
    this.texture.dispose();
    this.sprite.material.dispose();
  }
}

function starPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let k = 0; k < 10; k += 1) {
    const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
    const d = k % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

/** Heraldic shield with the hit points on it; gold star for a veteran. */
export function drawHealth(tag, { hp, max, color, vet, spent }) {
  tag.draw([hp, max, color, vet, spent].join(), (ctx, w) => {
    const low = hp / max;
    ctx.globalAlpha = spent ? 0.72 : 1;
    ctx.beginPath();
    ctx.moveTo(10, 14);
    ctx.lineTo(w - 10, 14);
    ctx.lineTo(w - 10, 58);
    ctx.quadraticCurveTo(w - 12, 88, w / 2, 104);
    ctx.quadraticCurveTo(12, 88, 10, 58);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = WOOD;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = low < 0.4 ? '#ffb1a3' : BONE;
    ctx.stroke();
    ctx.font = `800 54px ${FONT}`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(20,6,8,.75)';
    ctx.strokeText(hp, w / 2, 55);
    ctx.fillStyle = low < 0.4 ? '#ffc2b5' : '#ffffff';
    ctx.fillText(hp, w / 2, 55);
    if (vet) {
      starPath(ctx, w - 18, 18, 17);
      ctx.fillStyle = '#ffd257';
      ctx.strokeStyle = WOOD;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fill();
    }
  });
}

/** City name, one notch per level, and the walls as a bar. */
export function drawPlate(tag, { name, level, color, walls, full, capital, dim }) {
  tag.draw([name, level, color, walls, full, capital, dim].join(), (ctx, w) => {
    ctx.globalAlpha = dim ? 0.7 : 1;
    ctx.font = `700 40px ${FONT}`;
    const text = Math.min(w - 110, ctx.measureText(name).width);
    const width = text + 40 + (level ? 34 : 0) + (capital ? 34 : 0);
    const x = (w - width) / 2;
    ctx.beginPath();
    ctx.roundRect(x, 6, width, 54, 12);
    ctx.fillStyle = WOOD;
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x + 4, 10, width - 8, 46, 9);
    ctx.fillStyle = color ?? '#6b5a4c';
    ctx.fill();
    let cx = x + 20;
    if (capital) {
      ctx.fillStyle = '#ffd257';
      ctx.beginPath();
      ctx.moveTo(cx - 4, 22); ctx.lineTo(cx + 4, 32); ctx.lineTo(cx + 10, 18);
      ctx.lineTo(cx + 16, 32); ctx.lineTo(cx + 24, 22); ctx.lineTo(cx + 21, 45);
      ctx.lineTo(cx - 1, 45); ctx.closePath();
      ctx.fill();
      cx += 34;
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.fillText(name, cx, 34, text);
    if (level) {
      for (let k = 0; k < 3; k += 1) {
        ctx.fillStyle = k < level ? '#ffe9b0' : 'rgba(0,0,0,.35)';
        ctx.fillRect(cx + text + 10, 42 - k * 12, 18, 8);
      }
    }
    if (full && walls < full) {
      ctx.fillStyle = WOOD;
      ctx.fillRect(w / 2 - 80, 62, 160, 16);
      ctx.fillStyle = '#d8d2c6';
      ctx.fillRect(w / 2 - 77, 65, 154 * Math.max(0, walls / full), 10);
    }
  });
}

export function drawFloat(tag, text, color) {
  tag.draw(text + color, (ctx, w, h) => {
    ctx.font = `800 64px ${FONT}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(29,11,15,.9)';
    ctx.strokeText(text, w / 2, h / 2);
    ctx.fillStyle = color;
    ctx.fillText(text, w / 2, h / 2);
  });
}
