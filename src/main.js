import { box, circle, ngon } from "./body.js";
import { Spring } from "./links.js";
import { draw, drawGraph } from "./render.js";
import { scenes } from "./scenes.js";

const $ = (id) => document.getElementById(id);
const canvas = $("stage");
const ctx = canvas.getContext("2d");
const graph = $("graph");
const graphCtx = graph.getContext("2d");

const STEP = 1 / 60;
const SLIDERS = ["gravity", "bounce", "friction", "drag"];
const COLORS = ["#e8915b", "#e3c567", "#8fb996", "#6fa8c9", "#c98bb0"];

let world;
let paused = false;
let tool = "drag";
let speed = 1;
let samples = [];
let grab = null;
let bank = 0;
let last = 0;
let fps = 60;

const makers = {
  ball: (x, y, options) => circle(x, y, 12 + Math.random() * 14, options),
  box: (x, y, options) => box(x, y, 26 + Math.random() * 24, 26 + Math.random() * 24, options),
  shape: (x, y, options) => ngon(x, y, 18 + Math.random() * 10, 3 + Math.floor(Math.random() * 4), options),
};

function showValue(name, value) {
  $(`${name}-value`).textContent = Number(value).toFixed(name === "gravity" ? 0 : 2);
}

function load(name) {
  world = scenes[name]();
  samples = [];
  grab = null;
  bank = 0;
  for (const slider of SLIDERS) {
    $(slider).value = world[slider];
    showValue(slider, world[slider]);
  }
  if (location.hash.slice(1) !== encodeURIComponent(name)) history.replaceState(null, "", `#${name}`);
}

function setPaused(value) {
  paused = value;
  $("pause").textContent = paused ? "play" : "pause";
}

function advance() {
  world.step(STEP);
  samples.push(world.energy());
  if (samples.length > 240) samples.shift();
}

function pointer(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) * canvas.width) / rect.width,
    y: ((event.clientY - rect.top) * canvas.height) / rect.height,
  };
}

function release() {
  if (!grab) return;
  world.links = world.links.filter((link) => link !== grab);
  grab = null;
}

canvas.addEventListener("pointerdown", (event) => {
  const point = pointer(event);
  const body = world.bodyAt(point);
  if (tool === "drag") {
    if (!body || body.fixed) return;
    canvas.setPointerCapture(event.pointerId);
    // stiffness follows weight of the body
    grab = new Spring(body, null, {
      at: body.toLocal(point),
      to: point,
      length: 0,
      stiffness: body.mass * 220,
      damping: body.mass * 18,
    });
    world.add(grab);
  } else if (tool === "erase") {
    if (body) world.remove(body);
  } else if (!body) {
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    world.add(makers[tool](point.x, point.y, { color }));
  }
});

canvas.addEventListener("pointermove", (event) => {
  if (grab) grab.fixedPoint = pointer(event);
});
canvas.addEventListener("pointerup", release);
canvas.addEventListener("pointercancel", release);

for (const name of Object.keys(scenes)) $("scene").add(new Option(name, name));
$("scene").addEventListener("change", (event) => load(event.target.value));
$("reset").addEventListener("click", () => load($("scene").value));
$("pause").addEventListener("click", () => setPaused(!paused));
$("next").addEventListener("click", () => {
  setPaused(true);
  advance();
});
$("speed").addEventListener("input", (event) => {
  speed = Number(event.target.value);
  showValue("speed", speed);
});
for (const name of SLIDERS) {
  $(name).addEventListener("input", (event) => {
    world[name] = Number(event.target.value);
    showValue(name, world[name]);
  });
}
for (const input of document.querySelectorAll("input[name=tool]")) {
  input.addEventListener("change", () => {
    tool = input.value;
  });
}

document.addEventListener("keydown", (event) => {
  if (event.target.matches("select, input[type=range]") || event.metaKey || event.ctrlKey) return;
  if (event.key === " ") {
    event.preventDefault();
    if (!event.target.matches("button")) setPaused(!paused);
    else $("pause").click();
  } else if (event.key === ".") {
    $("next").click();
  } else if (event.key === "r") {
    $("reset").click();
  }
});

function frame(now) {
  const passed = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (passed > 0) fps += (1 / passed - fps) * 0.05;
  let moving = false;
  if (!paused) {
    bank += passed * speed;
    // drop time when too slow
    for (let i = 0; bank >= STEP && i < 4; i += 1) {
      advance();
      bank -= STEP;
      moving = true;
    }
    bank = Math.min(bank, STEP);
  }

  draw(ctx, world, {
    trails: $("trails").checked,
    arrows: $("arrows").checked,
    contacts: $("contacts").checked,
    picked: grab?.a,
    moving,
  });
  drawGraph(graphCtx, samples, graph.width, graph.height);
  const count = world.bodies.filter((body) => !body.hidden).length;
  $("info").textContent = `${count} bodies  ${world.links.length} links  ${world.contacts.length} contacts  ${Math.round(fps)} fps`;
  requestAnimationFrame(frame);
}

const wanted = decodeURIComponent(location.hash.slice(1));
$("scene").value = scenes[wanted] ? wanted : "mix";
load($("scene").value);
showValue("speed", speed);
requestAnimationFrame(frame);
