const SIZE = 5;
const paletteEl = document.getElementById("palette");
const modeEl = document.getElementById("mode");
const toastEl = document.getElementById("toast");
let colours = [];   // [{ hex: "#RRGGBB", locked: false }]
let toastTimer;

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const randomHex = () =>
  "#" + rand(0, 0xffffff).toString(16).padStart(6, "0").toUpperCase();

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const channel = (n) => {
    const k = (n + h / 30) % 12;
    const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, "0");
  };
  return ("#" + channel(0) + channel(8) + channel(4)).toUpperCase();
}

function hueOf(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  if (max === r) return 60 * (((g - b) / d + 6) % 6);
  if (max === g) return 60 * ((b - r) / d + 2);
  return 60 * ((r - g) / d + 4);
}

// Pick black or white text using WCAG luminance
function textColour(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.179 ? "#000000" : "#FFFFFF";
}

function makeColour(mode, index, baseHue) {
  if (mode === "random") return randomHex();

  const offsets = {
    analogous: [-40, -20, 0, 20, 40],
    complementary: [0, 0, 180, 180, 0],
    triadic: [0, 120, 240, 0, 120],
    monochrome: [0, 0, 0, 0, 0],
  };
  const lightness = mode === "monochrome"
    ? 20 + index * 15 + rand(-4, 4)
    : rand(35, 75);

  return hslToHex(baseHue + offsets[mode][index], rand(50, 85), lightness);
}

function generate() {
  const mode = modeEl.value;
  const anchor = colours.find((c) => c.locked);
  const baseHue = anchor ? hueOf(anchor.hex) : rand(0, 359);

  colours = Array.from({ length: SIZE }, (_, i) =>
    colours[i]?.locked
      ? colours[i]
      : { hex: makeColour(mode, i, baseHue), locked: false }
  );
  render();
}

function render() {
  // Create the swatches once, then only update them
  while (paletteEl.children.length < SIZE) {
    const el = document.createElement("section");
    el.className = "swatch";
    el.innerHTML = `
      <button type="button" class="hex" title="Copy HEX"></button>
      <button type="button" class="rgb" title="Copy RGB"></button>
      <button type="button" class="lock"></button>`;
    paletteEl.appendChild(el);
  }

  colours.forEach((colour, i) => {
    const el = paletteEl.children[i];
    el.style.backgroundColor = colour.hex;
    el.style.color = textColour(colour.hex);
    el.querySelector(".hex").textContent = colour.hex;
    el.querySelector(".rgb").textContent = `rgb(${hexToRgb(colour.hex).join(", ")})`;

    const lock = el.querySelector(".lock");
    lock.textContent = colour.locked ? "🔒 Locked" : "🔓 Lock";
    lock.setAttribute("aria-pressed", colour.locked);
  });
  save();
}
function save() {
  try {
    localStorage.setItem("palette", JSON.stringify(colours));
  } catch { /* storage unavailable */ }
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem("palette"));
    const valid = Array.isArray(saved) && saved.length === SIZE &&
      saved.every((c) => /^#[0-9A-F]{6}$/.test(c.hex));
    if (valid) return saved;
  } catch { /* ignore bad data */ }
  return null;
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1500);
}

async function copy(text, label) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    // Fallback for older or restricted browsers
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    ok = document.execCommand("copy");
    area.remove();
  }
  showToast(ok ? `Copied ${label}` : `Copy manually:\n${text}`);
}
paletteEl.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const index = [...paletteEl.children].indexOf(button.parentElement);

  if (button.classList.contains("lock")) {
    colours[index].locked = !colours[index].locked;
    render();
  } else {
    copy(button.textContent, button.textContent);
  }
});

document.getElementById("generate").addEventListener("click", generate);
modeEl.addEventListener("change", generate);

document.getElementById("copyAll").addEventListener("click", () => {
  const lines = colours.map((c, i) => `  --colour-${i + 1}: ${c.hex};`);
  copy(`:root {\n${lines.join("\n")}\n}`, "CSS variables");
});

document.addEventListener("keydown", (event) => {
  if (event.code === "Space" && !event.target.closest("button, select")) {
    event.preventDefault();
    generate();
  }
});

const saved = load();
if (saved) {
  colours = saved;
  render();
} else {
  generate();
}
