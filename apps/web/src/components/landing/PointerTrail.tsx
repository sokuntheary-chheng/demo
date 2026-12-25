'use client';

import { useEffect, useRef } from 'react';

interface Point {
  x: number;
  y: number;
  t: number;
}

const LIFE_MS = 1100;
const MAX_POINTS = 48;

/**
 * A soft blue trail that follows the mouse anywhere on the page and fades behind it. It draws only while the trail is
 * visible, and not at all on touch screens or when the visitor asks for less motion.
 */
export default function PointerTrail() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (!window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let frame = 0;
    const points: Point[] = [];

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (now: number) => {
      ctx.clearRect(0, 0, width, height);
      while (points.length && now - points[0].t > LIFE_MS) points.shift();
      if (points.length < 3) {
        frame = 0;
        return;
      }
      const dark = document.documentElement.dataset.theme === 'dark';
      const rgb = dark ? '125,176,255' : '37,99,235';
      const path = points.map((p, i) => {
        const before = points[Math.max(0, i - 1)];
        const after = points[Math.min(points.length - 1, i + 1)];
        const dx = after.x - before.x;
        const dy = after.y - before.y;
        const length = Math.hypot(dx, dy) || 1;
        const age = now - p.t;
        const sway = Math.sin(i * 0.55 + now / 260) * Math.min(10, 2 + age / 110);
        return { x: p.x - (dy / length) * sway, y: p.y + (dx / length) * sway, life: 1 - age / LIFE_MS };
      });

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = `rgba(${rgb},0.55)`;
      ctx.shadowBlur = dark ? 10 : 6;
      for (let i = 1; i < path.length - 1; i++) {
        const from = { x: (path[i - 1].x + path[i].x) / 2, y: (path[i - 1].y + path[i].y) / 2 };
        const to = { x: (path[i].x + path[i + 1].x) / 2, y: (path[i].y + path[i + 1].y) / 2 };
        const life = path[i].life;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.quadraticCurveTo(path[i].x, path[i].y, to.x, to.y);
        ctx.lineWidth = 0.6 + 2.2 * life;
        ctx.strokeStyle = `rgba(${rgb},${(0.6 * life).toFixed(3)})`;
        ctx.stroke();
      }

      const glint = Math.max(0, Math.sin(now / 700)) ** 3;
      if (glint > 0.05) {
        const spot = path[Math.floor((now / 14) % path.length)];
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${(0.9 * glint * spot.life).toFixed(3)})`;
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      frame = requestAnimationFrame(draw);
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const last = points[points.length - 1];
      if (last && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 6) return;
      points.push({ x: event.clientX, y: event.clientY, t: performance.now() });
      if (points.length > MAX_POINTS) points.shift();
      if (!frame) frame = requestAnimationFrame(draw);
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', resize);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-30 h-full w-full" />;
}
