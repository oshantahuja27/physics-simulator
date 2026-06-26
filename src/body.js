import { add, cross, dot, rotate, scale, spinCross, sub, vec } from "./vec.js";

let nextId = 1;

function polygonMass(points) {
  let area = 0;
  let inertia = 0;
  let center = vec();
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    const piece = cross(p, q);
    area += piece / 2;
    center = add(center, scale(add(p, q), piece / 6));
    inertia += (piece * (dot(p, p) + dot(p, q) + dot(q, q))) / 12;
  });
  return { area, center: scale(center, 1 / area), inertia };
}

export class Body {
  constructor(shape, x, y, options = {}) {
    this.id = nextId++;
    this.shape = shape;
    this.pos = vec(x, y);
    this.angle = options.angle ?? 0;
    this.vel = vec(options.vx ?? 0, options.vy ?? 0);
    this.spin = options.spin ?? 0;
    this.bounce = options.bounce ?? null;
    this.friction = options.friction ?? null;
    this.group = options.group ?? 0;
    this.color = options.color ?? "#8ab4d8";
    this.fixed = Boolean(options.fixed);
    this.hidden = Boolean(options.hidden);
    this.trail = [];

    const density = options.density ?? 0.001;
    let area;
    let inertia;
    if (shape.kind === "circle") {
      area = Math.PI * shape.radius ** 2;
      inertia = (area * shape.radius ** 2) / 2;
    } else {
      const found = polygonMass(shape.points);
      area = found.area;
      // keep points around center of mass
      shape.points = shape.points.map((p) => sub(p, found.center));
      inertia = found.inertia - area * dot(found.center, found.center);
    }
    this.mass = area * density;
    this.inertia = inertia * density;
    this.invMass = this.fixed ? 0 : 1 / this.mass;
    this.invInertia = this.fixed || options.noSpin ? 0 : 1 / this.inertia;
    this.refresh();
  }

  refresh() {
    if (this.shape.kind === "circle") {
      const r = this.shape.radius;
      this.box = {
        minX: this.pos.x - r,
        maxX: this.pos.x + r,
        minY: this.pos.y - r,
        maxY: this.pos.y + r,
      };
      return;
    }
    this.points = this.shape.points.map((p) => add(this.pos, rotate(p, this.angle)));
    const xs = this.points.map((p) => p.x);
    const ys = this.points.map((p) => p.y);
    this.box = {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
    };
  }

  toWorld(local) {
    return add(this.pos, rotate(local, this.angle));
  }

  toLocal(point) {
    return rotate(sub(point, this.pos), -this.angle);
  }

  velocityAt(point) {
    return add(this.vel, spinCross(this.spin, sub(point, this.pos)));
  }

  push(impulse, point) {
    this.vel = add(this.vel, scale(impulse, this.invMass));
    this.spin += this.invInertia * cross(sub(point, this.pos), impulse);
  }

  contains(point) {
    if (this.shape.kind === "circle") {
      const gap = sub(point, this.pos);
      return dot(gap, gap) <= this.shape.radius ** 2;
    }
    return this.points.every((p, i) => {
      const q = this.points[(i + 1) % this.points.length];
      return cross(sub(q, p), sub(point, p)) >= 0;
    });
  }

  kinetic() {
    if (this.fixed) return 0;
    return (this.mass * dot(this.vel, this.vel) + this.inertia * this.spin ** 2) / 2;
  }
}

export const circle = (x, y, radius, options) => new Body({ kind: "circle", radius }, x, y, options);

export function box(x, y, width, height, options) {
  const w = width / 2;
  const h = height / 2;
  const points = [vec(-w, -h), vec(w, -h), vec(w, h), vec(-w, h)];
  return new Body({ kind: "poly", points }, x, y, options);
}

export function ngon(x, y, radius, sides, options) {
  const points = Array.from({ length: sides }, (_, i) => {
    const turn = (i / sides) * Math.PI * 2;
    return vec(Math.cos(turn) * radius, Math.sin(turn) * radius);
  });
  return new Body({ kind: "poly", points }, x, y, options);
}
