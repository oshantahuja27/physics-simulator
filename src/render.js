import { add, scale } from "./vec.js";

const TRAIL = 160;

function trace(ctx, body) {
  ctx.beginPath();
  if (body.shape.kind === "circle") {
    ctx.arc(body.pos.x, body.pos.y, body.shape.radius, 0, Math.PI * 2);
    return;
  }
  body.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}

function drawBody(ctx, body, picked) {
  trace(ctx, body);
  ctx.fillStyle = body.color;
  ctx.fill();
  ctx.lineWidth = picked ? 2.5 : 1;
  ctx.strokeStyle = picked ? "#fff" : "rgba(0, 0, 0, 0.35)";
  ctx.stroke();
  // line shows the rotation
  if (body.shape.kind === "circle" && body.shape.radius > 6 && body.invInertia) {
    const edge = add(body.pos, scale({ x: Math.cos(body.angle), y: Math.sin(body.angle) }, body.shape.radius));
    ctx.beginPath();
    ctx.moveTo(body.pos.x, body.pos.y);
    ctx.lineTo(edge.x, edge.y);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
    ctx.stroke();
  }
}

function drawLink(ctx, link) {
  const p = link.start();
  const q = link.end();
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  if (link.kind === "spring") {
    const turns = 14;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const size = Math.hypot(dx, dy) || 1;
    for (let i = 1; i < turns; i += 1) {
      const off = i % 2 ? 7 : -7;
      const t = i / turns;
      ctx.lineTo(p.x + dx * t - (dy / size) * off, p.y + dy * t + (dx / size) * off);
    }
  }
  ctx.lineTo(q.x, q.y);
  ctx.strokeStyle = "#7d8799";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function draw(ctx, world, view) {
  ctx.clearRect(0, 0, world.width, world.height);

  for (const body of world.bodies) {
    if (!view.trails) {
      body.trail.length = 0;
      continue;
    }
    if (body.fixed) continue;
    if (view.moving) body.trail.push(body.pos);
    if (body.trail.length > TRAIL) body.trail.shift();
    ctx.beginPath();
    body.trail.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.strokeStyle = body.color;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  for (const link of world.links) drawLink(ctx, link);
  for (const body of world.bodies) {
    if (!body.hidden) drawBody(ctx, body, body === view.picked);
  }

  if (view.arrows) {
    ctx.strokeStyle = "#7fe0a5";
    ctx.lineWidth = 1.5;
    for (const body of world.bodies) {
      if (body.fixed) continue;
      const tip = add(body.pos, scale(body.vel, 0.12));
      ctx.beginPath();
      ctx.moveTo(body.pos.x, body.pos.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
    }
  }
  if (view.contacts) {
    ctx.fillStyle = "#ff6b6b";
    for (const { points } of world.contacts) {
      for (const { point } of points) ctx.fillRect(point.x - 2, point.y - 2, 4, 4);
    }
  }
}

export function drawGraph(ctx, samples, width, height) {
  ctx.clearRect(0, 0, width, height);
  const top = Math.max(1, ...samples.map((s) => Math.max(s.total, s.kinetic, s.potential)));
  for (const [name, color] of [["potential", "#6fa8c9"], ["kinetic", "#e8915b"], ["total", "#d8dee9"]]) {
    ctx.beginPath();
    samples.forEach((s, i) => ctx.lineTo((i / 240) * width, height - 3 - (s[name] / top) * (height - 6)));
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}
