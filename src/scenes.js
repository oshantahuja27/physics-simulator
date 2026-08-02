import { box, circle, ngon } from "./body.js";
import { Pin, Rod, Spring } from "./links.js";
import { vec } from "./vec.js";
import { World } from "./world.js";

const COLORS = ["#e8915b", "#e3c567", "#8fb996", "#6fa8c9", "#c98bb0", "#b8a1e3"];
const color = (i) => COLORS[i % COLORS.length];

export function addWalls(world, options = {}) {
  const { width: w, height: h } = world;
  const thick = 200;
  const wall = { fixed: true, hidden: true, ...options };
  world.add(
    box(w / 2, h + thick / 2, w + thick * 2, thick, wall),
    box(w / 2, -thick / 2, w + thick * 2, thick, wall),
    box(-thick / 2, h / 2, thick, h + thick * 2, wall),
    box(w + thick / 2, h / 2, thick, h + thick * 2, wall),
  );
}

function mix() {
  const world = new World();
  addWalls(world);
  world.add(
    box(260, 300, 320, 16, { fixed: true, angle: 0.3, color: "#5b6475" }),
    box(690, 390, 320, 16, { fixed: true, angle: -0.3, color: "#5b6475" }),
  );
  for (let i = 0; i < 24; i += 1) {
    const x = 160 + (i % 8) * 60;
    const y = 40 + Math.floor(i / 8) * 55;
    if (i % 3 === 0) world.add(circle(x, y, 14 + (i % 4) * 3, { color: color(i) }));
    else if (i % 3 === 1) world.add(box(x, y, 34, 26, { color: color(i) }));
    else world.add(ngon(x, y, 20, 3 + (i % 4), { color: color(i) }));
  }
  return world;
}

function tower() {
  const world = new World({ bounce: 0, friction: 0.6 });
  addWalls(world);
  for (let i = 0; i < 9; i += 1) {
    world.add(box(620, world.height - 20 - i * 40, 40, 40, { color: color(i) }));
  }
  world.add(circle(60, 300, 26, { vx: 900, vy: -260, density: 0.003, color: "#d8dee9" }));
  return world;
}

function pyramid() {
  const world = new World({ bounce: 0, friction: 0.6 });
  addWalls(world);
  const rows = 9;
  for (let row = 0; row < rows; row += 1) {
    for (let i = 0; i < rows - row; i += 1) {
      const x = 480 + (i - (rows - row - 1) / 2) * 44;
      world.add(box(x, world.height - 16 - row * 32, 40, 32, { color: color(row) }));
    }
  }
  return world;
}

function dominoes() {
  const world = new World({ bounce: 0, friction: 0.35 });
  addWalls(world);
  for (let i = 0; i < 18; i += 1) {
    world.add(box(200 + i * 38, world.height - 40, 10, 80, { color: color(i) }));
  }
  world.add(circle(90, world.height - 70, 18, { vx: 260, density: 0.002, color: "#d8dee9" }));
  return world;
}

function cradle() {
  const world = new World({ bounce: 1, friction: 0, substeps: 16 });
  const radius = 26;
  // small gap passes hits one by one
  for (let i = 0; i < 5; i += 1) {
    const top = vec(480 + (i - 2) * (radius * 2 + 2), 120);
    const swing = i === 0 ? 0.8 : 0;
    const x = top.x - Math.sin(swing) * 260;
    const y = top.y + Math.cos(swing) * 260;
    const ball = world.add(circle(x, y, radius, { noSpin: true, color: color(i) }));
    world.add(new Rod(ball, null, { to: top, length: 260 }));
  }
  return world;
}

function doublePendulum() {
  const world = new World({ substeps: 16 });
  for (let i = 0; i < 3; i += 1) {
    // tiny offset shows the chaos
    const angle = 2.2 + i * 0.01;
    const options = { group: 1, noSpin: true, color: color(i) };
    const top = vec(480, 240);
    const a = world.add(circle(top.x + Math.sin(angle) * 120, top.y + Math.cos(angle) * 120, 12, options));
    const b = world.add(circle(a.pos.x + 110, a.pos.y, 12, options));
    world.add(new Rod(a, null, { to: top }), new Rod(a, b));
  }
  return world;
}

function bridge() {
  const world = new World({ friction: 0.6, iterations: 20 });
  addWalls(world);
  const planks = 14;
  const size = 44;
  const left = 480 - (planks * size) / 2;
  let last = null;
  for (let i = 0; i < planks; i += 1) {
    const plank = box(left + size * (i + 0.5), 300, size - 4, 12, { group: 2, density: 0.002, color: "#b08968" });
    world.add(plank);
    const at = vec(-size / 2, 0);
    if (last) world.add(new Pin(plank, last, { at, to: vec(size / 2, 0) }));
    else world.add(new Pin(plank, null, { at, to: vec(left, 300) }));
    last = plank;
  }
  world.add(new Pin(last, null, { at: vec(size / 2, 0), to: vec(left + planks * size, 300) }));
  for (let i = 0; i < 5; i += 1) world.add(box(380 + i * 50, 120, 32, 32, { color: color(i) }));
  return world;
}

function cloth() {
  const world = new World({ drag: 0.4 });
  addWalls(world);
  const cols = 20;
  const rows = 12;
  const gap = 18;
  const grid = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const dot = circle(310 + c * gap, 60 + r * gap, 4, { group: 3, noSpin: true, color: "#c98bb0" });
      grid.push(world.add(dot));
      if (c) world.add(new Rod(dot, grid[r * cols + c - 1], { rope: true }));
      if (r) world.add(new Rod(dot, grid[(r - 1) * cols + c], { rope: true }));
      if (r === 0 && c % 4 === 0) world.add(new Pin(dot, null, { to: vec(dot.pos.x, dot.pos.y) }));
    }
  }
  const last = grid[cols - 1];
  world.add(new Pin(last, null, { to: vec(last.pos.x, last.pos.y) }));
  world.add(circle(120, 200, 24, { vx: 420, vy: -200, color: "#e3c567" }));
  return world;
}

function springs() {
  const world = new World();
  addWalls(world);
  for (let i = 0; i < 6; i += 1) {
    const x = 180 + i * 120;
    const weight = world.add(box(x, 260, 50, 50, { density: 0.001 * (i + 1), color: color(i) }));
    world.add(
      new Spring(weight, null, { at: vec(0, -25), to: vec(x, 40), length: 160, stiffness: 60, damping: 0.4 }),
    );
  }
  return world;
}

function orbits() {
  const world = new World({ gravity: 0, bounce: 0.1, attraction: 60000 });
  const sun = world.add(circle(480, 280, 34, { density: 0.02, color: "#e3c567" }));
  for (let i = 0; i < 6; i += 1) {
    const far = 80 + i * 32;
    const angle = i * 2.4;
    const speed = Math.sqrt((world.attraction * sun.mass) / far);
    world.add(
      circle(480 + Math.cos(angle) * far, 280 + Math.sin(angle) * far, 4 + (i % 3) * 2, {
        vx: -Math.sin(angle) * speed,
        vy: Math.cos(angle) * speed,
        density: 0.0001,
        color: color(i),
      }),
    );
  }
  return world;
}

function pool() {
  const world = new World({ gravity: 0, bounce: 0.92, friction: 0.05, drag: 0.35 });
  addWalls(world);
  const radius = 15;
  let count = 0;
  for (let row = 0; row < 5; row += 1) {
    for (let i = 0; i <= row; i += 1) {
      const x = 620 + row * radius * 1.78;
      const y = 280 + (i - row / 2) * (radius * 2 + 1);
      world.add(circle(x, y, radius, { color: color(count++) }));
    }
  }
  world.add(circle(180, 284, radius, { vx: 1300, color: "#f4f4f4" }));
  return world;
}

function mixer() {
  const world = new World({ bounce: 0.2 });
  addWalls(world);
  for (const angle of [0, Math.PI / 2]) {
    world.add(box(480, 400, 280, 16, { fixed: true, angle, spin: 1.6, group: 4, color: "#5b6475" }));
  }
  for (let i = 0; i < 60; i += 1) {
    world.add(circle(260 + (i % 15) * 32, 40 + Math.floor(i / 15) * 34, 11 + (i % 3) * 2, { color: color(i) }));
  }
  return world;
}

export const scenes = {
  mix,
  tower,
  pyramid,
  dominoes,
  cradle,
  "double pendulum": doublePendulum,
  bridge,
  cloth,
  springs,
  orbits,
  pool,
  mixer,
};
