import { add, cross, dist, dot, norm, scale, sub, vec } from "./vec.js";

class Link {
  constructor(a, b, options = {}) {
    this.a = a;
    this.b = b;
    this.localA = options.at ?? vec();
    this.localB = b ? options.to ?? vec() : null;
    this.fixedPoint = b ? null : options.to;
    this.length = options.length ?? dist(this.start(), this.end());
  }

  start() {
    return this.a.toWorld(this.localA);
  }

  end() {
    return this.b ? this.b.toWorld(this.localB) : this.fixedPoint;
  }

  relative(p, q) {
    const vb = this.b ? this.b.velocityAt(q) : vec();
    return sub(vb, this.a.velocityAt(p));
  }

  apply(impulse, p, q) {
    this.a.push(scale(impulse, -1), p);
    this.b?.push(impulse, q);
  }

  softness(axis, p, q) {
    let total = 0;
    for (const [body, point] of [[this.a, p], [this.b, q]]) {
      if (body) total += body.invMass + body.invInertia * cross(sub(point, body.pos), axis) ** 2;
    }
    return total;
  }
}

export class Rod extends Link {
  constructor(a, b, options = {}) {
    super(a, b, options);
    this.kind = "rod";
    this.rope = Boolean(options.rope);
  }

  solve(dt) {
    const p = this.start();
    const q = this.end();
    const stretch = dist(p, q) - this.length;
    // ropes only pull never push
    if (this.rope && stretch < 0) return;
    const axis = norm(sub(q, p));
    const soft = this.softness(axis, p, q);
    if (!soft) return;
    const speed = dot(this.relative(p, q), axis);
    if (this.rope && speed + stretch / dt < 0) return;
    this.apply(scale(axis, -(speed + (0.1 * stretch) / dt) / soft), p, q);
  }
}

export class Pin extends Link {
  constructor(a, b, options = {}) {
    super(a, b, options);
    this.kind = "pin";
  }

  solve(dt) {
    const p = this.start();
    const q = this.end();
    const want = add(this.relative(p, q), scale(sub(q, p), 0.15 / dt));
    // both axes at once
    let k11 = 0;
    let k12 = 0;
    let k22 = 0;
    for (const [body, point] of [[this.a, p], [this.b, q]]) {
      if (!body) continue;
      const r = sub(point, body.pos);
      k11 += body.invMass + body.invInertia * r.y * r.y;
      k22 += body.invMass + body.invInertia * r.x * r.x;
      k12 -= body.invInertia * r.x * r.y;
    }
    const det = k11 * k22 - k12 * k12;
    if (!det) return;
    const impulse = vec(-(k22 * want.x - k12 * want.y) / det, -(k11 * want.y - k12 * want.x) / det);
    this.apply(impulse, p, q);
  }
}

export class Spring extends Link {
  constructor(a, b, options = {}) {
    super(a, b, options);
    this.kind = "spring";
    this.stiffness = options.stiffness ?? 40;
    this.damping = options.damping ?? 0.5;
  }

  pull(dt) {
    const p = this.start();
    const q = this.end();
    const axis = norm(sub(q, p));
    const soft = this.softness(axis, p, q);
    if (!soft) return;
    const stretch = dist(p, q) - this.length;
    const speed = dot(this.relative(p, q), axis);
    const force = -this.stiffness * stretch - this.damping * speed;
    // implicit so it cant blow up
    const blend = 1 + dt * soft * (this.damping + dt * this.stiffness);
    const impulse = (dt * (force - dt * this.stiffness * speed)) / blend;
    this.apply(scale(axis, impulse), p, q);
  }

  energy() {
    return (this.stiffness * (dist(this.start(), this.end()) - this.length) ** 2) / 2;
  }
}
