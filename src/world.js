import { closePairs, collide } from "./collide.js";
import { add, cross, dist, dot, perp, scale, sub, vec } from "./vec.js";

const SLOP = 0.2;
const REST_SPEED = 40;

export class World {
  constructor(options = {}) {
    this.width = options.width ?? 960;
    this.height = options.height ?? 560;
    this.gravity = options.gravity ?? 900;
    this.bounce = options.bounce ?? 0.3;
    this.friction = options.friction ?? 0.4;
    this.drag = options.drag ?? 0;
    this.attraction = options.attraction ?? 0;
    this.substeps = options.substeps ?? 6;
    this.iterations = options.iterations ?? 10;
    this.bodies = [];
    this.links = [];
    this.contacts = [];
    this.memory = new Map();
    this.time = 0;
  }

  add(...items) {
    for (const item of items) {
      if (item.solve || item.pull) this.links.push(item);
      else this.bodies.push(item);
    }
    return items[0];
  }

  remove(body) {
    this.bodies = this.bodies.filter((item) => item !== body);
    this.links = this.links.filter((link) => link.a !== body && link.b !== body);
  }

  bodyAt(point) {
    return this.bodies.findLast((body) => !body.hidden && body.contains(point)) ?? null;
  }

  step(dt) {
    const slice = dt / this.substeps;
    for (let i = 0; i < this.substeps; i += 1) this.substep(slice);
    this.time += dt;
    this.dropLost();
  }

  substep(dt) {
    const fade = Math.exp(-this.drag * dt);
    for (const body of this.bodies) {
      if (body.fixed) continue;
      body.vel = scale(vec(body.vel.x, body.vel.y + this.gravity * dt), fade);
      body.spin *= fade;
    }
    if (this.attraction) this.attract(dt);

    this.contacts = [];
    for (const [a, b] of closePairs(this.bodies)) {
      const hit = collide(a, b);
      if (hit) this.contacts.push(this.prepare(hit));
    }
    this.recall();
    for (const link of this.links) link.pull?.(dt);
    for (let i = 0; i < this.iterations; i += 1) {
      for (const link of this.links) link.solve?.(dt);
      for (const contact of this.contacts) this.solveContact(contact);
    }

    for (const body of this.bodies) {
      // fixed ones can still be driven
      body.pos = add(body.pos, scale(body.vel, dt));
      body.angle += body.spin * dt;
    }
    for (const contact of this.contacts) this.separate(contact);
    for (const body of this.bodies) body.refresh();
  }

  attract(dt) {
    for (let i = 0; i < this.bodies.length; i += 1) {
      for (let j = i + 1; j < this.bodies.length; j += 1) {
        const a = this.bodies[i];
        const b = this.bodies[j];
        const gap = sub(b.pos, a.pos);
        const far = Math.max(dot(gap, gap), 100);
        const pull = scale(gap, (this.attraction * dt) / (far * Math.sqrt(far)));
        if (!a.fixed) a.vel = add(a.vel, scale(pull, b.mass));
        if (!b.fixed) b.vel = sub(b.vel, scale(pull, a.mass));
      }
    }
  }

  prepare(contact) {
    const { a, b, normal } = contact;
    const tangent = perp(normal);
    const bounce = Math.max(a.bounce ?? this.bounce, b.bounce ?? this.bounce);
    contact.friction = Math.sqrt((a.friction ?? this.friction) * (b.friction ?? this.friction));
    contact.tangent = tangent;
    for (const hit of contact.points) {
      const ra = sub(hit.point, a.pos);
      const rb = sub(hit.point, b.pos);
      const mass = (axis) =>
        1 /
        (a.invMass +
          b.invMass +
          a.invInertia * cross(ra, axis) ** 2 +
          b.invInertia * cross(rb, axis) ** 2);
      hit.normalMass = mass(normal);
      hit.tangentMass = mass(tangent);
      hit.push = 0;
      hit.slide = 0;
      const speed = dot(sub(b.velocityAt(hit.point), a.velocityAt(hit.point)), normal);
      // slow hits dont bounce
      hit.target = speed < -REST_SPEED ? -bounce * speed : 0;
    }
    return contact;
  }

  recall() {
    // reuse last impulses so stacks settle
    const memory = new Map();
    for (const { a, b, normal, tangent, points } of this.contacts) {
      const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
      const old = this.memory.get(key) ?? [];
      memory.set(key, points);
      for (const hit of points) {
        const match = old.find((other) => dist(other.point, hit.point) < 3);
        if (!match || hit.target) continue;
        hit.push = match.push;
        hit.slide = match.slide;
        const impulse = add(scale(normal, hit.push), scale(tangent, hit.slide));
        a.push(scale(impulse, -1), hit.point);
        b.push(impulse, hit.point);
      }
    }
    this.memory = memory;
  }

  solveContact({ a, b, normal, tangent, friction, points }) {
    for (const hit of points) {
      const speed = sub(b.velocityAt(hit.point), a.velocityAt(hit.point));
      const old = hit.push;
      hit.push = Math.max(0, old + (hit.target - dot(speed, normal)) * hit.normalMass);
      const impulse = scale(normal, hit.push - old);
      a.push(scale(impulse, -1), hit.point);
      b.push(impulse, hit.point);

      const slip = sub(b.velocityAt(hit.point), a.velocityAt(hit.point));
      const limit = friction * hit.push;
      const before = hit.slide;
      const wanted = before - dot(slip, tangent) * hit.tangentMass;
      hit.slide = Math.max(-limit, Math.min(limit, wanted));
      const rub = scale(tangent, hit.slide - before);
      a.push(scale(rub, -1), hit.point);
      b.push(rub, hit.point);
    }
  }

  separate({ a, b, normal, points }) {
    const depth = Math.max(...points.map((hit) => hit.depth));
    const amount = (0.3 * Math.max(0, depth - SLOP)) / (a.invMass + b.invMass);
    a.pos = sub(a.pos, scale(normal, amount * a.invMass));
    b.pos = add(b.pos, scale(normal, amount * b.invMass));
  }

  dropLost() {
    const pad = 1500;
    for (const body of this.bodies) {
      const { x, y } = body.pos;
      const lost = x < -pad || y < -pad || x > this.width + pad || y > this.height + pad;
      if (!body.fixed && (lost || Number.isNaN(x + y))) this.remove(body);
    }
  }

  energy() {
    let kinetic = 0;
    let potential = 0;
    for (const body of this.bodies) {
      if (body.fixed) continue;
      kinetic += body.kinetic();
      potential += body.mass * this.gravity * (this.height - body.pos.y);
    }
    for (const link of this.links) potential += link.energy?.() ?? 0;
    return { kinetic, potential, total: kinetic + potential };
  }
}
