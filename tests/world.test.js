import assert from "node:assert/strict";
import { test } from "node:test";
import { box, circle, ngon } from "../src/body.js";
import { closePairs, collide } from "../src/collide.js";
import { Rod, Spring } from "../src/links.js";
import { addWalls, scenes } from "../src/scenes.js";
import { dist, dot, sub, vec } from "../src/vec.js";
import { World } from "../src/world.js";

const run = (world, seconds) => {
  for (let i = 0; i < seconds * 60; i += 1) world.step(1 / 60);
};
const near = (got, want, slack, note) =>
  assert.ok(Math.abs(got - want) <= slack, `${note ?? "value"} was ${got}, wanted about ${want}`);

test("mass and inertia of a box", () => {
  const body = box(0, 0, 4, 2, { density: 1 });
  near(body.mass, 8, 1e-9);
  near(body.inertia, (8 * (16 + 4)) / 12, 1e-9);
});

test("free fall matches the formula", () => {
  const world = new World({ gravity: 100, substeps: 20 });
  const ball = world.add(circle(0, 0, 5));
  run(world, 2);
  near(ball.pos.y, 200, 1);
  near(ball.vel.y, 200, 1e-6);
});

test("normals always point from a to b", () => {
  const shapes = [
    [circle(0, 0, 10), circle(15, 0, 10)],
    [circle(0, 0, 10), box(15, 0, 20, 20)],
    [box(0, 0, 20, 20), circle(15, 0, 10)],
    [box(0, 0, 20, 20), box(18, 3, 20, 20)],
    [box(18, 3, 20, 20), ngon(0, 0, 14, 5)],
  ];
  for (const [first, second] of shapes) {
    const { a, b, normal, points } = collide(first, second);
    assert.ok(dot(normal, sub(b.pos, a.pos)) > 0);
    assert.ok(points.every((hit) => hit.depth > 0));
  }
});

test("corners dont hit when just outside", () => {
  assert.equal(collide(box(0, 0, 20, 20), circle(18, 18, 10)), null);
  assert.ok(collide(box(0, 0, 20, 20), circle(16, 16, 10)));
});

test("broad phase finds every touching pair", () => {
  const bodies = Array.from({ length: 80 }, (_, i) => circle((i * 73) % 400, (i * 131) % 400, 18));
  const found = closePairs(bodies).filter(([a, b]) => collide(a, b)).length;
  let want = 0;
  bodies.forEach((a, i) => bodies.slice(i + 1).forEach((b) => (want += collide(a, b) ? 1 : 0)));
  assert.equal(found, want);
});

test("equal balls swap speed", () => {
  const world = new World({ gravity: 0, bounce: 1, friction: 0 });
  const a = world.add(circle(0, 0, 10, { vx: 100 }));
  const b = world.add(circle(60, 0, 10));
  run(world, 1);
  near(a.vel.x, 0, 0.01);
  near(b.vel.x, 100, 0.01);
});

test("collisions keep momentum", () => {
  const world = new World({ gravity: 0, bounce: 0.5 });
  world.add(box(0, 0, 30, 30, { vx: 200, angle: 0.4 }), ngon(90, 12, 20, 5, { vx: -50, density: 0.003 }));
  const total = () => world.bodies.reduce((sum, body) => sum + body.mass * body.vel.x, 0);
  const before = total();
  run(world, 2);
  near(total(), before, 1e-6);
});

test("tower stays standing", () => {
  const world = new World({ bounce: 0, friction: 0.6 });
  addWalls(world);
  const boxes = Array.from({ length: 8 }, (_, i) => box(480, world.height - 20 - i * 40, 40, 40));
  world.add(...boxes);
  run(world, 10);
  boxes.forEach((body, i) => {
    near(body.pos.x, 480, 3, "x");
    near(body.pos.y, world.height - 20 - i * 40, 4, "y");
  });
});

test("friction decides if a box slides", () => {
  const slide = (friction) => {
    const world = new World({ friction, bounce: 0 });
    world.add(box(0, 0, 1000, 20, { fixed: true, angle: 0.3 }));
    const body = world.add(box(0, -26, 30, 30, { angle: 0.3 }));
    run(world, 1);
    return dist(body.pos, vec(0, -26));
  };
  assert.ok(slide(0.6) < 6);
  assert.ok(slide(0.1) > 60);
});

test("pendulum keeps its energy and length", () => {
  const world = new World({ substeps: 16 });
  const ball = world.add(circle(200, 100, 10, { noSpin: true }));
  world.add(new Rod(ball, null, { to: vec(0, 100) }));
  const swing = 200 * ball.mass * world.gravity;
  const before = world.energy().total;
  run(world, 10);
  near(dist(ball.pos, vec(0, 100)), 200, 1);
  near(world.energy().total, before, swing * 0.05);
});

test("spring settles where forces match", () => {
  const world = new World();
  const ball = world.add(circle(0, 150, 10));
  world.add(new Spring(ball, null, { to: vec(0, 0), length: 100, stiffness: 20, damping: 2 }));
  run(world, 10);
  near(ball.pos.y, 100 + (ball.mass * world.gravity) / 20, 0.5);
});

test("cradle passes the hit along", () => {
  const world = scenes.cradle();
  const [first, , middle, , last] = world.bodies;
  const rest = last.pos.x;
  let far = 0;
  let wobble = 0;
  const start = middle.pos.x;
  for (let i = 0; i < 110; i += 1) {
    world.step(1 / 60);
    far = Math.max(far, last.pos.x - rest);
    wobble = Math.max(wobble, Math.abs(middle.pos.x - start));
  }
  assert.ok(far > 150, `last ball moved ${far}`);
  assert.ok(wobble < 25, `middle ball moved ${wobble}`);
  assert.ok(first);
});

test("planets stay in orbit", () => {
  const world = scenes.orbits();
  const [sun, ...planets] = world.bodies;
  const before = planets.map((planet) => dist(planet.pos, sun.pos));
  run(world, 20);
  assert.equal(world.bodies.length, 7);
  planets.forEach((planet, i) => near(dist(planet.pos, sun.pos), before[i], before[i] * 0.2, `orbit ${i}`));
});

test("every scene runs without losing bodies", () => {
  for (const [name, make] of Object.entries(scenes)) {
    const world = make();
    const count = world.bodies.length;
    run(world, 8);
    assert.equal(world.bodies.length, count, name);
    for (const body of world.bodies) {
      if (body.fixed || !world.bodies.some((other) => other.hidden)) continue;
      const inside = body.pos.x > 0 && body.pos.x < world.width && body.pos.y > 0 && body.pos.y < world.height;
      assert.ok(inside, `${name} let something out`);
    }
  }
});

test("removing a body drops its links", () => {
  const world = scenes.springs();
  world.remove(world.links[0].a);
  assert.equal(world.links.length, 5);
});
