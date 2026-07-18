import { add, dist, dot, len, norm, scale, sub, vec } from "./vec.js";

const edgeNormal = (p, q) => norm(vec(q.y - p.y, p.x - q.x));

function circles(a, b) {
  const gap = sub(b.pos, a.pos);
  const reach = a.shape.radius + b.shape.radius;
  const far = len(gap);
  if (far >= reach) return null;
  const normal = norm(gap);
  const depth = reach - far;
  const point = add(a.pos, scale(normal, a.shape.radius - depth / 2));
  return { a, b, normal, points: [{ point, depth }] };
}

function polyCircle(poly, ball) {
  const radius = ball.shape.radius;
  let best = -Infinity;
  let edge = 0;
  poly.points.forEach((p, i) => {
    const q = poly.points[(i + 1) % poly.points.length];
    const gap = dot(sub(ball.pos, p), edgeNormal(p, q));
    if (gap > best) {
      best = gap;
      edge = i;
    }
  });
  if (best >= radius) return null;

  const p = poly.points[edge];
  const q = poly.points[(edge + 1) % poly.points.length];
  let normal = edgeNormal(p, q);
  let depth = radius - best;
  const side = sub(q, p);
  const along = dot(sub(ball.pos, p), side) / dot(side, side);
  // near a corner use the corner
  if (best > 0 && (along < 0 || along > 1)) {
    const corner = along < 0 ? p : q;
    const far = dist(corner, ball.pos);
    if (far >= radius) return null;
    normal = norm(sub(ball.pos, corner));
    depth = radius - far;
  }
  const point = sub(ball.pos, scale(normal, radius - depth / 2));
  return { a: poly, b: ball, normal, points: [{ point, depth }] };
}

function bestEdge(a, b) {
  let gap = -Infinity;
  let edge = 0;
  let normal = null;
  for (let i = 0; i < a.points.length; i += 1) {
    const p = a.points[i];
    const n = edgeNormal(p, a.points[(i + 1) % a.points.length]);
    const near = Math.min(...b.points.map((v) => dot(sub(v, p), n)));
    if (near > gap) {
      gap = near;
      edge = i;
      normal = n;
    }
  }
  return { gap, edge, normal };
}

function clip(points, side, limit) {
  const [p, q] = points;
  const dp = dot(p, side) - limit;
  const dq = dot(q, side) - limit;
  const out = [];
  if (dp <= 0) out.push(p);
  if (dq <= 0) out.push(q);
  if (dp * dq < 0) out.push(add(p, scale(sub(q, p), dp / (dp - dq))));
  return out;
}

function polys(a, b) {
  const fromA = bestEdge(a, b);
  if (fromA.gap >= 0) return null;
  const fromB = bestEdge(b, a);
  if (fromB.gap >= 0) return null;

  // small bias stops edge flipping
  const flip = fromB.gap > fromA.gap + 0.05;
  const [ref, inc, found] = flip ? [b, a, fromB] : [a, b, fromA];
  const p = ref.points[found.edge];
  const q = ref.points[(found.edge + 1) % ref.points.length];

  let against = 0;
  let lowest = Infinity;
  inc.points.forEach((v, i) => {
    const facing = dot(edgeNormal(v, inc.points[(i + 1) % inc.points.length]), found.normal);
    if (facing < lowest) {
      lowest = facing;
      against = i;
    }
  });

  const side = norm(sub(q, p));
  let hits = [inc.points[against], inc.points[(against + 1) % inc.points.length]];
  hits = clip(hits, side, dot(q, side));
  if (hits.length < 2) return null;
  hits = clip(hits, scale(side, -1), -dot(p, side));

  const points = hits
    .map((v) => ({ point: v, depth: -dot(sub(v, p), found.normal) }))
    .filter((hit) => hit.depth > 0);
  if (!points.length) return null;
  return { a, b, normal: flip ? scale(found.normal, -1) : found.normal, points };
}

export function collide(a, b) {
  const roundA = a.shape.kind === "circle";
  const roundB = b.shape.kind === "circle";
  if (roundA && roundB) return circles(a, b);
  if (roundA) return polyCircle(b, a);
  if (roundB) return polyCircle(a, b);
  return polys(a, b);
}

export function closePairs(bodies) {
  // sweep along x then check y
  const sorted = [...bodies].sort((a, b) => a.box.minX - b.box.minX);
  const pairs = [];
  let active = [];
  for (const body of sorted) {
    active = active.filter((other) => other.box.maxX >= body.box.minX);
    for (const other of active) {
      if (other.invMass + body.invMass === 0) continue;
      if (other.group && other.group === body.group) continue;
      if (other.box.maxY < body.box.minY || other.box.minY > body.box.maxY) continue;
      pairs.push([other, body]);
    }
    active.push(body);
  }
  return pairs;
}
