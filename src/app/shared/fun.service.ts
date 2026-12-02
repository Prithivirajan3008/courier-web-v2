import { Injectable, signal } from '@angular/core';

export interface Piece { e: string; dx: number; dy: number; r: number; left?: number; delay?: number }
export interface Burst { id: number; x: number; y: number; items: Piece[]; rain?: boolean }

@Injectable({ providedIn: 'root' })
export class FunService {
  readonly bursts = signal<Burst[]>([]);
  private seq = 0;
  private started = false;

  /** Sparkles on every primary-button click. Call once from App. */
  start(): void {
    if (this.started) return;
    this.started = true;
    document.addEventListener('click', (e) => {
      if ((e.target as HTMLElement | null)?.closest('.btn-primary')) this.burst(['✨', '⭐'], { x: e.clientX, y: e.clientY }, 5);
    });
  }

  burst(emojis: string[] = ['🎉', '📦', '✅', '✨'], at?: { x: number; y: number }, count = 14): void {
    const x = at?.x ?? window.innerWidth / 2;
    const y = at?.y ?? window.innerHeight * 0.6;
    const items = Array.from({ length: count }, (_, i) => {
      const a = Math.random() * Math.PI * 2;
      const d = 60 + Math.random() * 140;
      return { e: emojis[i % emojis.length], dx: Math.cos(a) * d, dy: Math.sin(a) * d - 60, r: (Math.random() - 0.5) * 540 };
    });
    this.add({ id: ++this.seq, x, y, items }, 1400);
  }

  rain(emojis: string[] = ['📦', '🚚', '🎉', '✨'], count = 36): void {
    const items = Array.from({ length: count }, (_, i) => ({
      e: emojis[i % emojis.length], dx: 0, dy: 0, r: (Math.random() - 0.5) * 360, left: Math.random() * 100, delay: Math.random() * 1.2,
    }));
    this.add({ id: ++this.seq, x: 0, y: 0, items, rain: true }, 3800);
  }

  private add(b: Burst, ms: number): void {
    this.bursts.update((l) => [...l, b]);
    setTimeout(() => this.bursts.update((l) => l.filter((x) => x.id !== b.id)), ms);
  }
}