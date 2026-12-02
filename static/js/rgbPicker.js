/**
 * Full Custom RGB / RGBA Color Picker Popover
 * Features: Live preview swatch, copyable rgb()/rgba() and #hex inputs, EyeDropper (when supported),
 * R/G/B/A numeric inputs + colored sliders, 2D Saturation/Value gradient square, and Rainbow Hue bar.
 */

export function parseColorToRgba(str) {
  const s = String(str || "").trim();
  if (!s || s === "transparent") return { r: 17, g: 17, b: 20, a: 1 };

  // #rgb, #rrggbb, #rrggbbaa
  if (s.startsWith("#")) {
    let hex = s.slice(1);
    if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? +(parseInt(hex.slice(6, 8), 16) / 255).toFixed(2) : 1;
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return { r, g, b, a };
    }
  }

  // rgb(r, g, b) or rgba(r, g, b, a)
  const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (m) {
    return {
      r: Math.max(0, Math.min(255, Math.round(Number(m[1])))),
      g: Math.max(0, Math.min(255, Math.round(Number(m[2])))),
      b: Math.max(0, Math.min(255, Math.round(Number(m[3])))),
      a: m[4] !== undefined ? Math.max(0, Math.min(1, Number(m[4]))) : 1,
    };
  }

  return { r: 17, g: 17, b: 20, a: 1 };
}

export function rgbaToHex({ r, g, b }) {
  const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

export function rgbaToCss({ r, g, b, a }) {
  const rr = Math.round(r);
  const gg = Math.round(g);
  const bb = Math.round(b);
  const aa = Math.max(0, Math.min(1, Number(a)));
  if (aa >= 0.995) return rgbaToHex({ r: rr, g: gg, b: bb });
  return `rgba(${rr}, ${gg}, ${bb}, ${Number(aa.toFixed(2))})`;
}

export function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h, s, v };
}

export function hsvToRgb(h, s, v) {
  h = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let rp = 0, gp = 0, bp = 0;
  if (h < 60) [rp, gp, bp] = [c, x, 0];
  else if (h < 120) [rp, gp, bp] = [x, c, 0];
  else if (h < 180) [rp, gp, bp] = [0, c, x];
  else if (h < 240) [rp, gp, bp] = [0, x, c];
  else if (h < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

let activePopover = null;

export function closeRgbPicker() {
  if (activePopover) {
    activePopover.cleanup();
    activePopover = null;
  }
}

/**
 * Open a sleek floating RGB/RGBA Color Picker anchored near `anchorEl`.
 * Calls `onChange(cssColor, rgbaObj)` live while dragging, and `onCommit(cssColor, rgbaObj)` on release/close.
 */
export function openRgbPicker({ anchorEl, initialColor = "#111114", title = "RGB Color Picker", onChange, onCommit }) {
  closeRgbPicker();

  let rgba = parseColorToRgba(initialColor);
  let hsv = rgbToHsv(rgba.r, rgba.g, rgba.b);

  const pop = document.createElement("div");
  pop.className = "rgb-picker-popover";
  // Prevent clicks inside popover from clearing text selections in contenteditable boxes!
  pop.addEventListener("mousedown", (e) => {
    const tag = e.target.tagName;
    if (tag !== "INPUT") e.preventDefault();
  });

  pop.innerHTML = `
    <div class="rgb-picker-header">
      <strong>${title}</strong>
      <button type="button" class="rgb-close-btn" title="Cerrar">✕</button>
    </div>

    <div class="rgb-top-row">
      <div class="rgb-preview-wrap">
        <div class="rgb-preview-swatch" id="rgb-preview"></div>
      </div>
      <div class="rgb-code-fields">
        <div class="rgb-code-row">
          <button type="button" class="rgb-copy-btn" id="rgb-copy-rgb" title="Copiar RGB">❐</button>
          <input type="text" class="input rgb-code-input" id="rgb-str-input" />
        </div>
        <div class="rgb-code-row">
          <button type="button" class="rgb-copy-btn" id="rgb-copy-hex" title="Copiar HEX">❐</button>
          <input type="text" class="input rgb-code-input" id="rgb-hex-input" />
          ${
            typeof window.EyeDropper === "function"
              ? `<button type="button" class="rgb-copy-btn" id="rgb-eyedropper" title="Cuentagotas">💉</button>`
              : ""
          }
        </div>
      </div>
    </div>

    <div class="rgb-sliders">
      <div class="rgb-slider-row">
        <span class="rgb-ch-label">R</span>
        <input type="number" min="0" max="255" class="input rgb-num" id="rgb-num-r" />
        <input type="range" min="0" max="255" class="rgb-range rgb-range-r" id="rgb-rng-r" />
      </div>
      <div class="rgb-slider-row">
        <span class="rgb-ch-label">G</span>
        <input type="number" min="0" max="255" class="input rgb-num" id="rgb-num-g" />
        <input type="range" min="0" max="255" class="rgb-range rgb-range-g" id="rgb-rng-g" />
      </div>
      <div class="rgb-slider-row">
        <span class="rgb-ch-label">B</span>
        <input type="number" min="0" max="255" class="input rgb-num" id="rgb-num-b" />
        <input type="range" min="0" max="255" class="rgb-range rgb-range-b" id="rgb-rng-b" />
      </div>
      <div class="rgb-slider-row">
        <span class="rgb-ch-label">A</span>
        <input type="number" min="0" max="1" step="0.01" class="input rgb-num" id="rgb-num-a" />
        <input type="range" min="0" max="1" step="0.01" class="rgb-range rgb-range-a" id="rgb-rng-a" />
      </div>
    </div>

    <div class="rgb-sv-square" id="rgb-sv-square">
      <div class="rgb-sv-white"></div>
      <div class="rgb-sv-black"></div>
      <div class="rgb-sv-thumb" id="rgb-sv-thumb"></div>
    </div>

    <div class="rgb-hue-bar" id="rgb-hue-bar">
      <div class="rgb-hue-thumb" id="rgb-hue-thumb"></div>
    </div>
  `;

  document.body.appendChild(pop);

  // Position cleanly inside viewport
  const positionPopover = () => {
    const pw = pop.offsetWidth || 312;
    const ph = pop.offsetHeight || 440;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw <= 600 || !anchorEl) {
      pop.style.left = `${Math.max(10, (vw - pw) / 2)}px`;
      pop.style.top = `${Math.max(14, (vh - ph) / 2)}px`;
      return;
    }
    const rect = anchorEl.getBoundingClientRect();
    let left = rect.left - pw - 12;
    if (left < 12) left = rect.right + 12;
    if (left + pw > vw - 12) left = Math.max(12, vw - pw - 12);
    let top = rect.top - 40;
    if (top + ph > vh - 12) top = Math.max(12, vh - ph - 12);
    if (top < 12) top = 12;
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  };
  positionPopover();

  const els = {
    preview: pop.querySelector("#rgb-preview"),
    rgbStr: pop.querySelector("#rgb-str-input"),
    hexStr: pop.querySelector("#rgb-hex-input"),
    numR: pop.querySelector("#rgb-num-r"),
    numG: pop.querySelector("#rgb-num-g"),
    numB: pop.querySelector("#rgb-num-b"),
    numA: pop.querySelector("#rgb-num-a"),
    rngR: pop.querySelector("#rgb-rng-r"),
    rngG: pop.querySelector("#rgb-rng-g"),
    rngB: pop.querySelector("#rgb-rng-b"),
    rngA: pop.querySelector("#rgb-rng-a"),
    svSquare: pop.querySelector("#rgb-sv-square"),
    svThumb: pop.querySelector("#rgb-sv-thumb"),
    hueBar: pop.querySelector("#rgb-hue-bar"),
    hueThumb: pop.querySelector("#rgb-hue-thumb"),
  };

  const syncUI = (emit = false, commit = false) => {
    const css = rgbaToCss(rgba);
    const hex = rgbaToHex(rgba);
    const pureHue = hsvToRgb(hsv.h, 1, 1);

    els.preview.style.background = `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${rgba.a})`;
    if (document.activeElement !== els.rgbStr) {
      els.rgbStr.value =
        rgba.a >= 0.995
          ? `rgb(${rgba.r}, ${rgba.g}, ${rgba.b})`
          : `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${Number(rgba.a.toFixed(2))})`;
    }
    if (document.activeElement !== els.hexStr) els.hexStr.value = hex;

    els.numR.value = rgba.r; els.rngR.value = rgba.r;
    els.numG.value = rgba.g; els.rngG.value = rgba.g;
    els.numB.value = rgba.b; els.rngB.value = rgba.b;
    els.numA.value = Number(rgba.a.toFixed(2)); els.rngA.value = Number(rgba.a.toFixed(2));

    els.rngR.style.background = `linear-gradient(90deg, rgb(0,${rgba.g},${rgba.b}), rgb(255,${rgba.g},${rgba.b}))`;
    els.rngG.style.background = `linear-gradient(90deg, rgb(${rgba.r},0,${rgba.b}), rgb(${rgba.r},255,${rgba.b}))`;
    els.rngB.style.background = `linear-gradient(90deg, rgb(${rgba.r},${rgba.g},0), rgb(${rgba.r},${rgba.g},255))`;
    els.rngA.style.background = `linear-gradient(90deg, rgba(${rgba.r},${rgba.g},${rgba.b},0), rgb(${rgba.r},${rgba.g},${rgba.b}))`;

    els.svSquare.style.backgroundColor = `rgb(${pureHue.r}, ${pureHue.g}, ${pureHue.b})`;
    els.svThumb.style.left = `${(hsv.s * 100).toFixed(1)}%`;
    els.svThumb.style.top = `${((1 - hsv.v) * 100).toFixed(1)}%`;
    els.svThumb.style.background = hex;

    els.hueThumb.style.left = `${((hsv.h / 360) * 100).toFixed(1)}%`;

    if (emit && onChange) onChange(css, { ...rgba });
    if (commit && onCommit) onCommit(css, { ...rgba });
  };

  const setFromRgb = (emit = true, commit = false) => {
    hsv = rgbToHsv(rgba.r, rgba.g, rgba.b);
    syncUI(emit, commit);
  };

  const setFromHsv = (emit = true, commit = false) => {
    const rgb = hsvToRgb(hsv.h, hsv.s, hsv.v);
    rgba.r = rgb.r;
    rgba.g = rgb.g;
    rgba.b = rgb.b;
    syncUI(emit, commit);
  };

  // Channel sliders & numeric inputs
  const bindChannel = (ch, numEl, rngEl, isAlpha = false) => {
    const applyVal = (v, commit = false) => {
      const n = Number(v);
      if (Number.isNaN(n)) return;
      rgba[ch] = isAlpha ? Math.max(0, Math.min(1, n)) : Math.max(0, Math.min(255, Math.round(n)));
      setFromRgb(true, commit);
    };
    rngEl.addEventListener("input", (e) => applyVal(e.target.value, false));
    rngEl.addEventListener("change", (e) => applyVal(e.target.value, true));
    numEl.addEventListener("input", (e) => applyVal(e.target.value, false));
    numEl.addEventListener("change", (e) => applyVal(e.target.value, true));
  };
  bindChannel("r", els.numR, els.rngR, false);
  bindChannel("g", els.numG, els.rngG, false);
  bindChannel("b", els.numB, els.rngB, false);
  bindChannel("a", els.numA, els.rngA, true);

  // RGB & HEX string inputs
  els.rgbStr.addEventListener("change", (e) => {
    rgba = parseColorToRgba(e.target.value);
    setFromRgb(true, true);
  });
  els.hexStr.addEventListener("input", (e) => {
    const val = e.target.value.trim();
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val)) {
      const parsed = parseColorToRgba(val);
      rgba.r = parsed.r; rgba.g = parsed.g; rgba.b = parsed.b;
      setFromRgb(true, false);
    }
  });
  els.hexStr.addEventListener("change", (e) => {
    const parsed = parseColorToRgba(e.target.value);
    rgba.r = parsed.r; rgba.g = parsed.g; rgba.b = parsed.b;
    setFromRgb(true, true);
  });

  // Copy buttons
  pop.querySelector("#rgb-copy-rgb")?.addEventListener("click", () => {
    navigator.clipboard?.writeText(els.rgbStr.value).catch(() => {});
  });
  pop.querySelector("#rgb-copy-hex")?.addEventListener("click", () => {
    navigator.clipboard?.writeText(els.hexStr.value).catch(() => {});
  });

  // EyeDropper
  pop.querySelector("#rgb-eyedropper")?.addEventListener("click", async () => {
    try {
      const ed = new window.EyeDropper();
      const res = await ed.open();
      if (res?.sRGBHex) {
        const parsed = parseColorToRgba(res.sRGBHex);
        rgba.r = parsed.r; rgba.g = parsed.g; rgba.b = parsed.b;
        setFromRgb(true, true);
      }
    } catch {}
  });

  // 2D Saturation-Value drag
  const handleSV = (e, commit = false) => {
    const rect = els.svSquare.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    hsv.s = x;
    hsv.v = 1 - y;
    setFromHsv(true, commit);
  };
  els.svSquare.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    handleSV(e, false);
    const onMove = (ev) => handleSV(ev, false);
    const onUp = (ev) => {
      handleSV(ev, true);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });

  // Rainbow Hue bar drag
  const handleHue = (e, commit = false) => {
    const rect = els.hueBar.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    hsv.h = x * 360;
    setFromHsv(true, commit);
  };
  els.hueBar.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    handleHue(e, false);
    const onMove = (ev) => handleHue(ev, false);
    const onUp = (ev) => {
      handleHue(ev, true);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });

  // Close behavior
  const onDocDown = (e) => {
    if (!pop.contains(e.target) && (!anchorEl || !anchorEl.contains(e.target))) {
      closeRgbPicker();
    }
  };
  const onKey = (e) => {
    if (e.key === "Escape") closeRgbPicker();
  };
  setTimeout(() => {
    document.addEventListener("pointerdown", onDocDown);
    document.addEventListener("keydown", onKey);
  }, 20);

  const cleanup = () => {
    document.removeEventListener("pointerdown", onDocDown);
    document.removeEventListener("keydown", onKey);
    pop.remove();
  };

  pop.querySelector(".rgb-close-btn").addEventListener("click", closeRgbPicker);

  syncUI(false, false);
  activePopover = { cleanup };
  return cleanup;
}
