import { useEffect, useRef } from "react";
import type { TreeIndex } from "@exile/shared";

interface View { x: number; y: number; scale: number }

// Interactive passive tree. Edges are drawn straight (the export's arc data is ignored for now).
export default function TreeCanvas({ idx, allocated, focusSkill, onNodeClick }: { idx: TreeIndex; allocated: Set<number>; focusSkill?: number; onNodeClick?: (skill: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const view = useRef<View | null>(null);
  const draw = useRef<() => void>(() => {});
  const onNodeClickRef = useRef(onNodeClick);
  onNodeClickRef.current = onNodeClick;

  draw.current = () => {
    const c = ref.current, v = view.current;
    if (!c || !v) return;
    const ctx = c.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    const css = getComputedStyle(c);
    const dim = css.getPropertyValue("--line"), hot = css.getPropertyValue("--accent"), bg = css.getPropertyValue("--bg");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height);
    const sx = (x: number) => x * v.scale + v.x, sy = (y: number) => y * v.scale + v.y;
    const nodes = idx.data.nodes;
    ctx.lineWidth = 1; ctx.strokeStyle = dim; ctx.beginPath();
    const lit: [TreeNodeLike, TreeNodeLike][] = [];
    for (const e of idx.data.edges) {
      const a = nodes[String(e.from)], b = nodes[String(e.to)];
      if (a?.x === undefined || b?.x === undefined) continue;
      if (a.skill !== undefined && b.skill !== undefined && allocated.has(a.skill) && allocated.has(b.skill)) { lit.push([a, b]); continue; }
      ctx.moveTo(sx(a.x), sy(a.y!)); ctx.lineTo(sx(b.x), sy(b.y!));
    }
    ctx.stroke();
    ctx.strokeStyle = hot; ctx.lineWidth = 2.5; ctx.beginPath();
    for (const [a, b] of lit) { ctx.moveTo(sx(a.x!), sy(a.y!)); ctx.lineTo(sx(b.x!), sy(b.y!)); }
    ctx.stroke();
    for (const n of Object.values(nodes)) {
      if (n.x === undefined || n.skill === undefined) continue;
      const on = allocated.has(n.skill);
      const r = (n.isKeystone ? 9 : n.isNotable || n.isJewelSocket ? 6 : 3.2) * Math.max(0.5, Math.min(v.scale * 4, 2));
      ctx.fillStyle = on ? hot : dim;
      ctx.beginPath(); ctx.arc(sx(n.x), sy(n.y!), on ? r * 1.2 : r, 0, 7); ctx.fill();
    }
    const focused = focusSkill === undefined ? undefined : idx.byHash.get(focusSkill);
    if (focused?.x !== undefined && focused.y !== undefined) {
      ctx.strokeStyle = hot; ctx.lineWidth = 2; ctx.beginPath();
      ctx.arc(sx(focused.x), sy(focused.y), 15, 0, Math.PI * 2); ctx.stroke();
    }
  };

  useEffect(() => {
    const c = ref.current!;
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = c.clientWidth, h = c.clientHeight;
      c.width = w * dpr; c.height = h * dpr;
      const { min_x, max_x, min_y, max_y } = idx.data;
      const scale = Math.min(w / (max_x - min_x), h / (max_y - min_y)) * 0.95;
      view.current ??= { scale, x: w / 2 - ((min_x + max_x) / 2) * scale, y: h / 2 - ((min_y + max_y) / 2) * scale };
      draw.current();
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(c);

    // Pan with one pointer, pinch with two, wheel to zoom.
    const pts = new Map<number, { x: number; y: number }>();
    const origins = new Map<number, { x: number; y: number }>();
    const moved = new Set<number>();
    let lastDist = 0;
    const zoomAt = (px: number, py: number, f: number) => {
      const v = view.current!; const s = Math.min(Math.max(v.scale * f, 0.005), 1.5); f = s / v.scale;
      v.x = px - (px - v.x) * f; v.y = py - (py - v.y) * f; v.scale = s; draw.current();
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      c.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      origins.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      moved.delete(e.pointerId);
      lastDist = 0;
    };
    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const prev = { ...p }; p.x = e.offsetX; p.y = e.offsetY;
      const origin = origins.get(e.pointerId);
      if (origin && Math.hypot(p.x - origin.x, p.y - origin.y) > 5) moved.add(e.pointerId);
      if (pts.size === 1) { view.current!.x += p.x - prev.x; view.current!.y += p.y - prev.y; draw.current(); }
      else if (pts.size === 2) {
        const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (lastDist) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / lastDist);
        lastDist = d;
      }
    };
    const up = (e: PointerEvent) => {
      if (pts.size === 1 && !moved.has(e.pointerId)) {
        const v = view.current!;
        let nearest: { skill: number; distance: number } | undefined;
        for (const node of idx.byHash.values()) {
          if (node.x === undefined || node.y === undefined || node.skill === undefined) continue;
          const distance = Math.hypot(node.x * v.scale + v.x - e.offsetX, node.y * v.scale + v.y - e.offsetY);
          const radius = Math.max(8, Math.min(16, (node.isKeystone ? 9 : node.isNotable ? 6 : 3.2) * Math.max(v.scale * 4, 0.5) + 5));
          if (distance <= radius && (!nearest || distance < nearest.distance)) nearest = { skill: node.skill, distance };
        }
        if (nearest) onNodeClickRef.current?.(nearest.skill);
      }
      pts.delete(e.pointerId);
      origins.delete(e.pointerId);
      moved.delete(e.pointerId);
      lastDist = 0;
    };
    const cancel = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      origins.delete(e.pointerId);
      moved.delete(e.pointerId);
      lastDist = 0;
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); };
    c.addEventListener("pointerdown", down); c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", cancel);
    c.addEventListener("wheel", wheel, { passive: false });
    return () => { ro.disconnect(); c.removeEventListener("pointerdown", down); c.removeEventListener("pointermove", move); c.removeEventListener("pointerup", up); c.removeEventListener("pointercancel", cancel); c.removeEventListener("wheel", wheel); };
  }, [idx]);

  useEffect(() => { draw.current(); }, [allocated, focusSkill]);

  useEffect(() => {
    if (focusSkill === undefined) return;
    const node = idx.byHash.get(focusSkill), c = ref.current, v = view.current;
    if (!node || node.x === undefined || node.y === undefined || !c || !v) return;
    const scale = Math.min(Math.max(v.scale * 2.4, 0.12), 0.7);
    v.scale = scale;
    v.x = c.clientWidth / 2 - node.x * scale;
    v.y = c.clientHeight / 2 - node.y * scale;
    draw.current();
  }, [idx, focusSkill]);

  return <canvas ref={ref} className="tree" role="img" aria-label="Passive tree. Click nodes to allocate, drag to pan, scroll or pinch to zoom." />;
}
type TreeNodeLike = TreeIndex["data"]["nodes"][string];
