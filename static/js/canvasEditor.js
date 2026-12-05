/**
 * Canva-like Visual Canvas Engine + High-Fidelity Read-Only Renderer.
 * Supports drag, 8-point resize, rotation, snap guides, inline text editing,
 * undo/redo, layers, multimedia uploads, voice recording, Spotify/YouTube embeds, and love coupons.
 */

import {
  CANVAS_BG_PRESETS,
  FONT_OPTIONS,
  QUICK_TEXT_COLORS,
  STICKER_PACK,
  getDayTemplates,
  isLightHex,
  uid,
} from "./themes.js?v=2.6.0";
import { VoiceRecorder, wireAudioCard, stopAllCanvasAudio } from "./audioRecorder.js?v=2.6.0";
import { closeRgbPicker, openRgbPicker } from "./rgbPicker.js?v=2.6.0";
import { defaultQuizQuestions, renderPuzzleElement, renderQuizElement } from "./interactiveWidgets.js?v=2.6.0";
import {
  BUTTON_3D_STYLES,
  CHROME_STICKER_PACK,
  HEART_3D_SHAPES,
  getChromeSvg,
  openMiniCardPopup,
  renderButton3DElement,
  renderHeart3DElement,
} from "./chrome3d.js?v=2.6.0";
import { mountGifBrowser, openGifPickerModal } from "./gifPicker.js?v=2.6.0";

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const SAFE_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*[\d.\s,%]+\))$/;

/**
 * Sanitize rich text HTML so ONLY safe inline color spans, line breaks, and basic formatting remain.
 */
export function sanitizeRichTextHtml(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = String(html || "");

  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtml(node.textContent || "");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const tag = node.tagName.toLowerCase();
    if (tag === "br") return "<br>";

    const children = Array.from(node.childNodes).map(walk).join("");
    if (tag === "span") {
      const col = (node.style?.color || "").trim();
      if (col && SAFE_COLOR_RE.test(col)) {
        return `<span style="color:${col}">${children}</span>`;
      }
      return children;
    }
    if (tag === "font") {
      const col = (node.getAttribute("color") || node.style?.color || "").trim();
      if (col && SAFE_COLOR_RE.test(col)) {
        return `<span style="color:${col}">${children}</span>`;
      }
      return children;
    }
    if (tag === "b" || tag === "strong") return `<strong>${children}</strong>`;
    if (tag === "i" || tag === "em") return `<em>${children}</em>`;
    if (tag === "div" || tag === "p") {
      return children ? `<div>${children}</div>` : "<br>";
    }
    return children;
  };

  return Array.from(tpl.content.childNodes).map(walk).join("");
}

function rgbTriggerHtml(id, color, labelFallback = "#111114") {
  const val = color && color !== "transparent" ? color : labelFallback;
  return `
    <button type="button" class="rgb-trigger-btn" id="${id}" data-rgb-val="${escapeHtml(val)}">
      <span class="rgb-trigger-dot"><span style="background:${escapeHtml(val)}"></span></span>
      <span class="rgb-trigger-label" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap">${escapeHtml(
        color === "transparent" ? "Transparente" : val
      )}</span>
      <span style="margin-left:auto; opacity:0.6; font-size:0.72rem">RGB ▾</span>
    </button>
  `;
}

function updateRgbTriggerVisual(btn, color) {
  if (!btn) return;
  btn.dataset.rgbVal = color;
  const dot = btn.querySelector(".rgb-trigger-dot span");
  const lbl = btn.querySelector(".rgb-trigger-label");
  if (dot) dot.style.background = color === "transparent" ? "transparent" : color;
  if (lbl) lbl.textContent = color === "transparent" ? "Transparente" : color;
}

/**
 * Convert a pasted Spotify or YouTube link into a clean embed iframe URL.
 */
export function parseEmbedUrl(rawUrl) {
  const url = (rawUrl || "").trim();
  if (!url) return null;

  // Spotify
  const spotifyMatch = url.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist|episode)\/([a-zA-Z0-9]+)/);
  if (spotifyMatch) {
    return {
      provider: "spotify",
      embedUrl: `https://open.spotify.com/embed/${spotifyMatch[1]}/${spotifyMatch[2]}?utm_source=generator&theme=0`,
    };
  }

  // YouTube
  const ytMatch =
    url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
  if (ytMatch) {
    return {
      provider: "youtube",
      embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}`,
    };
  }

  return null;
}

/**
 * Apply canvas background CSS to a .canva-board element.
 */
export function applyCanvasBackground(board, canvas) {
  board.style.width = `${canvas.width || 760}px`;
  board.style.height = `${canvas.height || 560}px`;
  board.classList.remove("pattern-dots", "pattern-stars", "pattern-grid");
  if (canvas.pattern && canvas.pattern !== "none") {
    board.classList.add(`pattern-${canvas.pattern}`);
  }
  // Remove any stale bg video before re-applying
  board.querySelector(":scope > .canva-bg-video")?.remove();

  if (canvas.bgType === "video" && canvas.bgVideo) {
    board.style.background = "#111114";
    const vid = document.createElement("video");
    vid.className = "canva-bg-video";
    vid.src = canvas.bgVideo;
    vid.autoplay = true;
    vid.loop = true;
    vid.muted = true;
    vid.playsInline = true;
    vid.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;z-index:0;";
    board.prepend(vid);
  } else if (canvas.bgType === "image" && canvas.bgImage) {
    board.style.background = `url("${canvas.bgImage}") center/cover no-repeat`;
  } else if (canvas.bgType === "solid") {
    board.style.background = canvas.bgColor || "#ffffff";
  } else {
    board.style.background =
      canvas.bgGradient || "linear-gradient(145deg, #ffffff 0%, #f5f5f7 100%)";
  }
}

/**
 * Build the DOM node for a single canvas element (shared by Editor and Viewer!).
 */
export function renderCanvasElementDOM(el, options = {}) {
  const {
    editable = false,
    selected = false,
    redeemedCoupons = [],
    onRedeemCoupon = null,
    interactions = {},
    onInteract = null,
  } = options;

  const wrapper = document.createElement("div");
  wrapper.className = `canvas-el${editable ? " editable" : ""}${selected ? " selected" : ""}`;
  wrapper.dataset.id = el.id;
  wrapper.style.left = `${el.x}px`;
  wrapper.style.top = `${el.y}px`;
  wrapper.style.width = `${el.w}px`;
  wrapper.style.height = `${el.h}px`;
  wrapper.style.zIndex = String(el.z ?? 1);
  wrapper.style.opacity = String(el.opacity ?? 1);
  wrapper.style.transform = `rotate(${el.rotation || 0}deg)`;

  if (el.type === "text") {
    const inner = document.createElement("div");
    inner.className = "el-text-inner";
    if (el.textEffect === "glow") inner.classList.add("fx-glow");
    if (el.textEffect === "float") inner.classList.add("fx-float");
    inner.style.fontFamily = `"${el.fontFamily || "Playfair Display"}", serif`;
    inner.style.fontSize = `${el.fontSize || 22}px`;
    inner.style.color = el.color || "#111111";
    inner.style.background = el.bgColor || "transparent";
    inner.style.textAlign = el.align || "center";
    inner.style.justifyContent =
      el.align === "left" ? "flex-start" : el.align === "right" ? "flex-end" : "center";
    inner.style.fontWeight = el.bold ? "700" : "400";
    inner.style.fontStyle = el.italic ? "italic" : "normal";
    inner.style.borderRadius = `${el.radius || 0}px`;

    const flow = document.createElement("div");
    flow.className = "el-text-flow";
    flow.style.width = "100%";
    if (el.richHtml) {
      flow.innerHTML = sanitizeRichTextHtml(el.richHtml);
    } else {
      flow.textContent = el.content ?? "";
    }
    inner.appendChild(flow);
    wrapper.appendChild(inner);
  } else if (el.type === "image") {
    const frame = el.frameStyle || "rounded";
    const card = document.createElement("div");
    card.className = `el-image-card frame-${frame}`;
    if (frame === "none") {
      card.style.borderRadius = `${el.radius ?? 0}px`;
    }
    if (el.src) {
      const img = document.createElement("img");
      img.src = el.src;
      img.alt = el.caption || "Recuerdo";
      if (el.filter && el.filter !== "none") img.classList.add(`filter-${el.filter}`);
      card.appendChild(img);
    } else {
      card.innerHTML = `<div class="el-media-placeholder"><span style="font-size:1.8rem">📸</span><span>${
        editable ? "Sube una foto en el panel derecho" : "Foto"
      }</span></div>`;
    }
    if (frame === "polaroid") {
      const cap = document.createElement("div");
      cap.className = "polaroid-caption";
      cap.textContent = el.caption || "";
      card.appendChild(cap);
    }
    wrapper.appendChild(card);
  } else if (el.type === "video") {
    const wrap = document.createElement("div");
    wrap.className = "el-video-wrap";
    wrap.style.borderRadius = `${el.radius ?? 16}px`;
    if (el.src) {
      const video = document.createElement("video");
      video.src = el.src;
      video.controls = true;
      video.playsInline = true;
      if (editable) video.style.pointerEvents = "none";
      wrap.appendChild(video);
    } else {
      wrap.innerHTML = `<div class="el-media-placeholder"><span style="font-size:1.8rem">🎬</span><span>${
        editable ? "Sube un video (MP4/WebM) en el panel derecho" : "Video"
      }</span></div>`;
    }
    wrapper.appendChild(wrap);
  } else if (el.type === "audio") {
    const card = document.createElement("div");
    card.className = "el-audio-card";
    card.style.background = el.bgColor || "rgba(255,255,255,0.08)";
    const accent = el.accent || "#e8c07d";
    card.innerHTML = `
      <div class="vinyl-disc" style="border-color:${escapeHtml(accent)}">
        ${
          el.cover
            ? `<img src="${escapeHtml(el.cover)}" alt="Portada" />`
            : `<div class="vinyl-center-dot" style="background:${escapeHtml(accent)}">♪</div>`
        }
      </div>
      <div class="audio-meta">
        <strong>${escapeHtml(el.title || "Nuestra canción")}</strong>
        <small>${escapeHtml(el.artist || (el.src ? "Lista para reproducir" : "Sube un audio MP3 →"))}</small>
        <div class="audio-controls-row">
          <button type="button" class="play-circle-btn" style="background:${escapeHtml(accent)}" ${
      el.src ? "" : "disabled"
    }>▶</button>
          <div class="audio-progress"><div class="audio-progress-fill" style="background:${escapeHtml(accent)}"></div></div>
          <span class="audio-time">0:00</span>
        </div>
      </div>
    `;
    wireAudioCard(card, el.src);
    wrapper.appendChild(card);
  } else if (el.type === "voice") {
    const card = document.createElement("div");
    card.className = "el-voice-card";
    const accent = el.accent || "#e58ca8";
    card.style.background = el.bgColor || "rgba(229,140,168,0.12)";
    card.style.borderColor = `${accent}66`;
    const barHeights = [35, 65, 90, 48, 82, 100, 62, 40, 88, 70, 45, 95, 60, 38, 76, 52];
    const barsHtml = barHeights
      .map(
        (h, idx) =>
          `<span style="height:${h}%; animation-delay:${(idx * 0.06).toFixed(2)}s"></span>`
      )
      .join("");
    card.innerHTML = `
      <button type="button" class="play-circle-btn" style="background:${escapeHtml(accent)}; color:#fff;" ${
      el.src ? "" : "disabled"
    }>▶</button>
      <div class="audio-meta">
        <strong>🎙️ ${escapeHtml(el.label || "Nota de voz")}</strong>
        <div class="audio-controls-row">
          <div class="voice-waves">${barsHtml}</div>
          <span class="audio-time">${el.src ? "0:00" : "Sin grabar"}</span>
        </div>
      </div>
    `;
    wireAudioCard(card, el.src);
    wrapper.appendChild(card);
  } else if (el.type === "embed") {
    const wrap = document.createElement("div");
    wrap.className = "el-embed-wrap";
    const parsed = parseEmbedUrl(el.url);
    if (parsed) {
      const iframe = document.createElement("iframe");
      iframe.src = parsed.embedUrl;
      iframe.allow =
        "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
      iframe.loading = "lazy";
      if (editable) iframe.style.pointerEvents = "none";
      wrap.appendChild(iframe);
    } else {
      wrap.innerHTML = `<div class="el-media-placeholder"><span style="font-size:1.7rem">🎧</span><span>Pega un link de Spotify o YouTube en el panel derecho</span></div>`;
    }
    wrapper.appendChild(wrap);
  } else if (el.type === "coupon") {
    const isRedeemed = redeemedCoupons.includes(el.id);
    const accent = el.accent || "#c084fc";
    const bgCol = el.bgColor || "";
    const inferredTheme =
      el.chromeStyle || (bgCol && isLightHex(bgCol) ? "chrome-pearl" : "chrome-obsidian");
    const lightAccent = isLightHex(accent);
    const iconSvg =
      el.chromeIcon === "none" ? "" : getChromeSvg(el.chromeIcon || "chrome-heart", accent);

    const card = document.createElement("div");
    card.className = `el-coupon-card el-coupon-chrome theme-${inferredTheme}${isRedeemed ? " is-redeemed" : ""}`;
    card.style.setProperty("--coupon-accent", accent);
    card.style.setProperty("--coupon-accent-text", lightAccent ? "#0c0d12" : "#ffffff");
    if (bgCol && el.useCustomBg) {
      card.style.background = bgCol;
    }

    card.innerHTML = `
      <span class="chrome-clean-specular" aria-hidden="true"></span>
      <span class="chrome-clean-glow" aria-hidden="true"></span>
      ${
        iconSvg
          ? `<div class="coupon-chrome-medallion" aria-hidden="true">${iconSvg}</div>`
          : ""
      }
      <div class="coupon-info">
        <div class="coupon-code">✦ ${escapeHtml(el.code || "VALE-AMOR")}</div>
        <div class="coupon-title">${escapeHtml(el.title || "Vale por una cita especial")}</div>
        <div class="coupon-desc">${escapeHtml(el.description || "Canjeable cuando tú quieras")}</div>
      </div>
      <div class="coupon-chrome-divider" aria-hidden="true"></div>
      <div class="coupon-chrome-stub">
        <button type="button" class="coupon-chrome-btn ${isRedeemed ? "is-redeemed" : ""}" ${
      editable || isRedeemed ? "disabled" : ""
    }>
          <span class="coupon-btn-flare" aria-hidden="true"></span>
          <span>${isRedeemed ? "✓ Canjeado" : "Canjear ✦"}</span>
        </button>
      </div>
    `;
    if (!editable && !isRedeemed && onRedeemCoupon) {
      const btn = card.querySelector("button");
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        onRedeemCoupon(el.id, btn);
      });
    }
    wrapper.appendChild(card);
  } else if (el.type === "sticker") {
    const inner = document.createElement("div");
    inner.style.width = "100%";
    inner.style.height = "100%";
    inner.style.display = "grid";
    inner.style.placeItems = "center";
    if (el.chromeShape) {
      inner.innerHTML = getChromeSvg(el.chromeShape, el.accent || "#c084fc");
    } else {
      inner.style.fontSize = `${Math.min(el.w, el.h) * 0.78}px`;
      inner.style.lineHeight = "1";
      inner.textContent = el.sticker || "✨";
    }
    wrapper.appendChild(inner);
  } else if (el.type === "button3d") {
    wrapper.appendChild(renderButton3DElement(el, { editable }));
  } else if (el.type === "heart3d") {
    wrapper.appendChild(renderHeart3DElement(el, { editable }));
  } else if (el.type === "quiz") {
    wrapper.appendChild(
      renderQuizElement(el, {
        editable,
        savedInteraction: interactions[el.id] || null,
        onInteract,
      })
    );
  } else if (el.type === "puzzle") {
    wrapper.appendChild(
      renderPuzzleElement(el, {
        editable,
        savedInteraction: interactions[el.id] || null,
        onInteract,
      })
    );
  } else if (el.type === "shape") {
    const shape = document.createElement("div");
    shape.style.width = "100%";
    shape.style.height = "100%";
    shape.style.background = el.fill || "rgba(255,255,255,0.12)";
    shape.style.border = `${el.borderWidth ?? 1}px solid ${el.borderColor || "rgba(232,192,125,0.4)"}`;
    shape.style.borderRadius =
      el.shapeKind === "circle" ? "50%" : el.shapeKind === "pill" ? "999px" : `${el.radius ?? 16}px`;
    wrapper.appendChild(shape);
  }

  // Selection handles in editor mode
  if (editable && selected) {
    ["nw", "n", "ne", "e", "se", "s", "sw", "w"].forEach((dir) => {
      const h = document.createElement("div");
      h.className = `el-handle ${dir}`;
      h.dataset.handle = dir;
      wrapper.appendChild(h);
    });
    const rot = document.createElement("div");
    rot.className = "el-handle rotate";
    rot.dataset.handle = "rotate";
    rot.title = "Arrastra para rotar";
    rot.textContent = "↻";
    wrapper.appendChild(rot);
  }

  return wrapper;
}

/**
 * Render a responsive read-only canvas for the girlfriend's view modal
 * with interactive Zoom controls (− / Ajustar / + / Acercar) and 2-finger pinch-to-zoom for mobile.
 */
export function renderReadOnlyCanvas(container, canvas, options = {}) {
  container.innerHTML = "";
  const w = canvas.width || 760;
  const h = canvas.height || 560;

  // Compact Liquid Glass zoom toolbar
  const zoomBar = document.createElement("div");
  zoomBar.className = "viewer-zoom-bar";
  zoomBar.innerHTML = `
    <div class="viewer-zoom-group">
      <span class="viewer-zoom-icon" aria-hidden="true">🔍</span>
      <button type="button" class="viewer-zoom-btn" id="vz-out" aria-label="Alejar">−</button>
      <button type="button" class="viewer-zoom-pct" id="vz-reset" title="Ajustar a pantalla">100%</button>
      <button type="button" class="viewer-zoom-btn" id="vz-in" aria-label="Acercar">+</button>
    </div>
    <button type="button" class="viewer-zoom-quick" id="vz-quick">🔍 Acercar detalle</button>
  `;

  const viewport = document.createElement("div");
  viewport.className = "viewer-zoom-viewport";

  const sizer = document.createElement("div");
  sizer.className = "viewer-zoom-sizer";

  const scaler = document.createElement("div");
  scaler.style.position = "relative";
  scaler.style.width = `${w}px`;
  scaler.style.height = `${h}px`;
  scaler.style.transformOrigin = "top left";

  const board = document.createElement("div");
  board.className = "canva-board";
  applyCanvasBackground(board, canvas);

  const sorted = [...(canvas.elements || [])].sort((a, b) => (a.z || 0) - (b.z || 0));
  sorted.forEach((el) => {
    board.appendChild(
      renderCanvasElementDOM(el, {
        editable: false,
        redeemedCoupons: options.redeemedCoupons || [],
        onRedeemCoupon: options.onRedeemCoupon || null,
        interactions: options.interactions || {},
        onInteract: options.onInteract || null,
      })
    );
  });

  const zoomHint = document.createElement("div");
  zoomHint.className = "viewer-zoom-hint";
  zoomHint.textContent = "Desliza para moverte · Pellizca con 2 dedos para zoom";
  zoomHint.style.display = "none";

  scaler.appendChild(board);
  sizer.appendChild(scaler);
  viewport.appendChild(sizer);
  container.appendChild(zoomBar);
  container.appendChild(viewport);
  container.appendChild(zoomHint);
  container.style.height = "";

  const btnOut = zoomBar.querySelector("#vz-out");
  const btnReset = zoomBar.querySelector("#vz-reset");
  const btnIn = zoomBar.querySelector("#vz-in");
  const btnQuick = zoomBar.querySelector("#vz-quick");

  let baseScale = 1;
  let zoomMult = 1; // 1 = fitted to screen, up to 2.8x detail zoom

  const applyScale = (preserveCenter = false) => {
    const availW = Math.max(200, viewport.clientWidth || container.clientWidth || window.innerWidth - 40);
    baseScale = Math.min(1, availW / w);
    const totalScale = baseScale * zoomMult;
    const scaledW = Math.ceil(w * totalScale);
    const scaledH = Math.ceil(h * totalScale);

    const prevScrollW = viewport.scrollWidth || 1;
    const prevScrollH = viewport.scrollHeight || 1;
    const cxRatio = (viewport.scrollLeft + viewport.clientWidth / 2) / prevScrollW;
    const cyRatio = (viewport.scrollTop + viewport.clientHeight / 2) / prevScrollH;

    scaler.style.transform = `scale(${totalScale})`;
    sizer.style.width = `${scaledW}px`;
    sizer.style.height = `${scaledH}px`;

    const isZoomed = zoomMult > 1.02;
    viewport.classList.toggle("is-zoomed", isZoomed);
    if (isZoomed) {
      const maxH = Math.min(scaledH + 4, Math.round(window.innerHeight * 0.66));
      viewport.style.height = `${maxH}px`;
      zoomHint.style.display = "block";
    } else {
      viewport.style.height = `${scaledH}px`;
      zoomHint.style.display = "none";
    }

    btnReset.textContent = isZoomed ? `${Math.round(zoomMult * 100)}%` : "Ajustar";
    btnQuick.textContent = isZoomed ? "⊡ Ajustar vista" : "🔍 Acercar detalle";
    btnOut.disabled = zoomMult <= 1.01;
    btnIn.disabled = zoomMult >= 2.79;

    if (preserveCenter && isZoomed) {
      viewport.scrollLeft = Math.max(0, cxRatio * scaledW - viewport.clientWidth / 2);
      viewport.scrollTop = Math.max(0, cyRatio * scaledH - viewport.clientHeight / 2);
    } else if (!isZoomed) {
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
    }
  };

  const setZoomMult = (next) => {
    zoomMult = Math.max(1, Math.min(2.8, +Number(next).toFixed(2)));
    applyScale(true);
  };

  btnOut.addEventListener("click", () => setZoomMult(zoomMult - 0.35));
  btnIn.addEventListener("click", () => setZoomMult(zoomMult + 0.35));
  btnReset.addEventListener("click", () => setZoomMult(1));
  btnQuick.addEventListener("click", () => {
    if (zoomMult > 1.05) setZoomMult(1);
    else setZoomMult(window.innerWidth <= 640 ? 1.85 : 1.5);
  });

  // 2-finger pinch-to-zoom on mobile touchscreens
  let pinchStartDist = 0;
  let pinchStartZoom = 1;
  const getTouchDist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

  const onTouchStart = (e) => {
    if (e.touches.length === 2) {
      pinchStartDist = getTouchDist(e.touches[0], e.touches[1]);
      pinchStartZoom = zoomMult;
    }
  };
  const onTouchMove = (e) => {
    if (e.touches.length === 2 && pinchStartDist > 10) {
      e.preventDefault();
      const dist = getTouchDist(e.touches[0], e.touches[1]);
      setZoomMult(pinchStartZoom * (dist / pinchStartDist));
    }
  };
  const onTouchEnd = () => {
    pinchStartDist = 0;
  };

  viewport.addEventListener("touchstart", onTouchStart, { passive: true });
  viewport.addEventListener("touchmove", onTouchMove, { passive: false });
  viewport.addEventListener("touchend", onTouchEnd, { passive: true });

  const onResize = () => applyScale(false);
  requestAnimationFrame(() => applyScale(false));
  window.addEventListener("resize", onResize, { passive: true });

  return () => {
    window.removeEventListener("resize", onResize);
    viewport.removeEventListener("touchstart", onTouchStart);
    viewport.removeEventListener("touchmove", onTouchMove);
    viewport.removeEventListener("touchend", onTouchEnd);
    stopAllCanvasAudio(container);
  };
}

/**
 * Interactive Canva-style Day Editor Controller.
 */
export class DayCanvasEditor {
  constructor({
    stageMount,
    leftMount,
    rightMount,
    day,
    calendar,
    mediaLibrary,
    onUploadFile,
    onDeleteMedia,
    onDirtyChange,
    toast,
  }) {
    this.stageMount = stageMount;
    this.leftMount = leftMount;
    this.rightMount = rightMount;
    this.day = day;
    this.calendar = calendar;
    this.mediaLibrary = mediaLibrary || [];
    this.onUploadFile = onUploadFile;
    this.onDeleteMedia = onDeleteMedia;
    this.onDirtyChange = onDirtyChange;
    this.toast = toast;

    this.selectedId = null;
    this.leftTab = "elements"; // elements | uploads | templates | stickers
    this.zoom = 1;
    this.undoStack = [];
    this.redoStack = [];
    this.recorder = new VoiceRecorder();
    this.recordTimer = null;

    this.handleKeyDown = this.handleKeyDown.bind(this);
    window.addEventListener("keydown", this.handleKeyDown);

    this.pushSnapshot();
    this.renderAll();
  }

  destroy() {
    closeRgbPicker();
    window.removeEventListener("keydown", this.handleKeyDown);
    if (this.recorder.recording) this.recorder.cleanup();
    if (this.recordTimer) clearInterval(this.recordTimer);
    stopAllCanvasAudio(this.stageMount);
  }

  setMediaLibrary(list) {
    this.mediaLibrary = list;
    if (this.leftTab === "uploads") this.renderLeftPanel();
  }

  get canvas() {
    return this.day.canvas;
  }

  get selectedElement() {
    return (this.canvas.elements || []).find((e) => e.id === this.selectedId) || null;
  }

  pushSnapshot() {
    const snap = JSON.stringify(this.day.canvas);
    if (this.undoStack[this.undoStack.length - 1] !== snap) {
      this.undoStack.push(snap);
      if (this.undoStack.length > 40) this.undoStack.shift();
      this.redoStack = [];
    }
  }

  markDirty(recordHistory = true) {
    if (recordHistory) this.pushSnapshot();
    if (this.onDirtyChange) this.onDirtyChange();
  }

  undo() {
    if (this.undoStack.length <= 1) return;
    const current = this.undoStack.pop();
    this.redoStack.push(current);
    this.day.canvas = JSON.parse(this.undoStack[this.undoStack.length - 1]);
    if (!this.selectedElement) this.selectedId = null;
    this.renderBoard();
    this.renderRightPanel();
    if (this.onDirtyChange) this.onDirtyChange();
  }

  redo() {
    if (this.redoStack.length === 0) return;
    const next = this.redoStack.pop();
    this.undoStack.push(next);
    this.day.canvas = JSON.parse(next);
    this.renderBoard();
    this.renderRightPanel();
    if (this.onDirtyChange) this.onDirtyChange();
  }

  handleKeyDown(e) {
    const tag = (e.target && e.target.tagName) || "";
    const isTyping =
      tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !isTyping) {
      e.preventDefault();
      if (e.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !isTyping) {
      e.preventDefault();
      this.redo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d" && !isTyping && this.selectedId) {
      e.preventDefault();
      this.duplicateSelected();
      return;
    }
    if (isTyping || !this.selectedId) return;

    const el = this.selectedElement;
    if (!el) return;

    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      this.deleteSelected();
    } else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 2;
      if (e.key === "ArrowUp") el.y -= step;
      if (e.key === "ArrowDown") el.y += step;
      if (e.key === "ArrowLeft") el.x -= step;
      if (e.key === "ArrowRight") el.x += step;
      this.renderBoard();
      this.markDirty();
    }
  }

  nextZ() {
    const maxZ = (this.canvas.elements || []).reduce((m, e) => Math.max(m, e.z || 1), 1);
    return maxZ + 1;
  }

  addElement(type, extra = {}) {
    const w = this.canvas.width || 760;
    const h = this.canvas.height || 560;
    let el = { id: uid(), type, rotation: 0, z: this.nextZ(), opacity: 1 };

    if (type === "text") {
      const darkCanvas = this.canvas.bgType === "solid" && !isLightHex(this.canvas.bgColor);
      el = {
        ...el,
        x: Math.round(w / 2 - 200),
        y: Math.round(h / 2 - 42),
        w: 400,
        h: 84,
        content: "Escribe tu mensaje de amor aquí...",
        fontFamily: this.calendar.settings.displayFont || "Playfair Display",
        fontSize: 28,
        color: darkCanvas ? "#ffffff" : "#111111",
        bgColor: "transparent",
        align: "center",
        bold: false,
        italic: false,
        textEffect: "none",
        radius: 12,
      };
    } else if (type === "image") {
      el = {
        ...el,
        x: Math.round(w / 2 - 125),
        y: Math.round(h / 2 - 145),
        w: 250,
        h: 290,
        src: "",
        caption: "Nuestro recuerdo ♥",
        frameStyle: "polaroid",
        filter: "none",
        radius: 14,
      };
    } else if (type === "video") {
      el = {
        ...el,
        x: Math.round(w / 2 - 190),
        y: Math.round(h / 2 - 120),
        w: 380,
        h: 240,
        src: "",
        radius: 16,
      };
    } else if (type === "audio") {
      el = {
        ...el,
        x: Math.round(w / 2 - 240),
        y: Math.round(h / 2 - 68),
        w: 480,
        h: 136,
        src: "",
        title: "Nuestra canción",
        artist: "Artista especial",
        cover: "",
        accent: "#f472b6",
        bgColor: "#18181b",
      };
    } else if (type === "voice") {
      el = {
        ...el,
        x: Math.round(w / 2 - 220),
        y: Math.round(h / 2 - 52),
        w: 440,
        h: 104,
        src: "",
        label: `Nota de voz de ${this.calendar.settings.senderName || "mí"}`,
        accent: "#e11d48",
        bgColor: "#18181b",
      };
    } else if (type === "embed") {
      el = {
        ...el,
        x: Math.round(w / 2 - 220),
        y: Math.round(h / 2 - 80),
        w: 440,
        h: 154,
        url: "",
      };
    } else if (type === "coupon") {
      el = {
        ...el,
        x: Math.round(w / 2 - 235),
        y: Math.round(h / 2 - 68),
        w: 470,
        h: 136,
        title: "Vale por un abrazo infinito",
        description: "Canjeable en cualquier momento del día o la noche",
        code: `AMOR-${String(this.day.day_number).padStart(2, "0")}`,
        chromeStyle: "chrome-obsidian",
        chromeIcon: "chrome-heart",
        accent: "#c084fc",
        bgColor: "#0e0f14",
      };
    } else if (type === "sticker") {
      el = {
        ...el,
        x: Math.round(w / 2 - 38),
        y: Math.round(h / 2 - 38),
        w: 76,
        h: 76,
        sticker: "✨",
      };
    } else if (type === "button3d") {
      el = {
        ...el,
        x: Math.round(w / 2 - 155),
        y: Math.round(h / 2 - 30),
        w: 310,
        h: 60,
        label: "Abrir cartita secreta ✦",
        buttonStyle: "liquid-glass",
        chromeIcon: "chrome-heart",
        accent: "#c084fc",
        textColor: "#ffffff",
        cardTheme: "liquid-glass-dark",
        cardBadge: "✦ CARTITA SECRETA ✦",
        cardTitle: "Un pequeño secreto para ti",
        cardMessage: "Cada momento a tu lado brilla más que mil estrellas. Te amo infinito ♥",
        cardSignature: `Con amor, ${this.calendar.settings.senderName || "yo"}`,
        cardImage: "",
      };
    } else if (type === "heart3d") {
      el = {
        ...el,
        x: Math.round(w / 2 - 155),
        y: Math.round(h / 2 - 190),
        w: 310,
        h: 380,
        chromeShape: "chrome-heart",
        cardTheme: "liquid-glass-dark",
        accent: "#c084fc",
        badge: "✦ CHROME HEART 3D ✦",
        frontTitle: `Para ${this.calendar.settings.recipientName || "ti"}`,
        frontHint: "Toca la carta para voltear ↻",
        backBadge: "♥ MI CORAZÓN ♥",
        backTitle: "Un mensaje desde mi corazón",
        backMessage: "Gracias por iluminar mi vida con tu sonrisa. Eres lo mejor que me ha pasado.",
        backSignature: `Siempre tuyo, ${this.calendar.settings.senderName || "yo"} ♥`,
        backImage: "",
      };
    } else if (type === "quiz") {
      el = {
        ...el,
        x: Math.round(w / 2 - 265),
        y: Math.round(h / 2 - 205),
        w: 530,
        h: 410,
        title: "¿Cuánto nos conocemos?",
        chromeStyle: "chrome-obsidian",
        chromeIcon: "chrome-heart",
        accent: "#c084fc",
        bgColor: "#0e0f14",
        rewardTitle: "¡Me conoces mejor que nadie! ✦",
        rewardMessage: "Gracias por cada momento juntos. ¡Te amo infinito!",
        questions: defaultQuizQuestions(),
      };
    } else if (type === "puzzle") {
      el = {
        ...el,
        x: Math.round(w / 2 - 205),
        y: Math.round(h / 2 - 210),
        w: 410,
        h: 420,
        src: "",
        title: "Arma nuestra foto 💖",
        gridSize: 3,
        mode: "swap",
        accent: "#e11d48",
        revealMessage: "¡Lo armaste, mi amor! Eres mi pieza favorita ✨",
      };
    } else if (type === "shape") {
      el = {
        ...el,
        x: Math.round(w / 2 - 150),
        y: Math.round(h / 2 - 90),
        w: 300,
        h: 180,
        shapeKind: "rect",
        fill: "#ffffff",
        borderColor: "#e4e4e7",
        borderWidth: 1.5,
        radius: 18,
      };
    }

    Object.assign(el, extra);
    this.canvas.elements.push(el);
    this.selectedId = el.id;
    this.markDirty();
    this.renderBoard();
    this.renderRightPanel();
  }

  deleteSelected() {
    if (!this.selectedId) return;
    this.canvas.elements = this.canvas.elements.filter((e) => e.id !== this.selectedId);
    this.selectedId = null;
    this.markDirty();
    this.renderBoard();
    this.renderRightPanel();
  }

  duplicateSelected() {
    const el = this.selectedElement;
    if (!el) return;
    const copy = JSON.parse(JSON.stringify(el));
    copy.id = uid();
    copy.x += 22;
    copy.y += 22;
    copy.z = this.nextZ();
    this.canvas.elements.push(copy);
    this.selectedId = copy.id;
    this.markDirty();
    this.renderBoard();
    this.renderRightPanel();
  }

  bringToFront() {
    const el = this.selectedElement;
    if (!el) return;
    el.z = this.nextZ();
    this.markDirty();
    this.renderBoard();
  }

  sendToBack() {
    const el = this.selectedElement;
    if (!el) return;
    const minZ = (this.canvas.elements || []).reduce((m, e) => Math.min(m, e.z || 1), 1);
    el.z = Math.max(0, minZ - 1);
    this.markDirty();
    this.renderBoard();
  }

  renderAll() {
    this.renderLeftPanel();
    this.renderStageShell();
    this.renderBoard();
    this.renderRightPanel();
  }

  renderLeftPanel() {
    const tabs = [
      { id: "elements", icon: "✦", label: "Elementos" },
      { id: "gifs", icon: "🎞️", label: "GIFs" },
      { id: "uploads", icon: "☁️", label: "Subidos" },
      { id: "templates", icon: "🎨", label: "Plantillas" },
      { id: "stickers", icon: "💖", label: "Stickers" },
    ];

    this.leftMount.innerHTML = `
      <div class="left-tabs">
        ${tabs
          .map(
            (t) => `
          <button type="button" class="left-tab ${this.leftTab === t.id ? "active" : ""}" data-tab="${t.id}">
            <span style="font-size:1.1rem">${t.icon}</span>
            <span>${t.label}</span>
          </button>`
          )
          .join("")}
      </div>
      <div class="studio-pane-scroll" id="canva-left-body"></div>
    `;

    this.leftMount.querySelectorAll(".left-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.leftTab = btn.dataset.tab;
        this.renderLeftPanel();
      });
    });

    const body = this.leftMount.querySelector("#canva-left-body");

    if (this.leftTab === "elements") {
      body.innerHTML = `
        <h4 class="section-title">Añadir al lienzo</h4>
        <div class="element-add-grid">
          <button type="button" class="add-el-btn" data-add="text"><span class="ic">Aa</span>Texto / Carta</button>
          <button type="button" class="add-el-btn" data-add="image"><span class="ic">📸</span>Foto / Polaroid</button>
          <button type="button" class="add-el-btn" data-open-gifs="1"><span class="ic">🎞️</span>GIF · GIPHY/KLIPY</button>
          <button type="button" class="add-el-btn" data-add="audio"><span class="ic">🎵</span>Canción / MP3</button>
          <button type="button" class="add-el-btn" data-add="voice"><span class="ic">🎙️</span>Nota de Voz</button>
          <button type="button" class="add-el-btn" data-add="video"><span class="ic">🎬</span>Video</button>
          <button type="button" class="add-el-btn" data-add="embed"><span class="ic">🎧</span>Spotify / YT</button>
          <button type="button" class="add-el-btn" data-add="button3d"><span class="ic">💎</span>Botón 3D</button>
          <button type="button" class="add-el-btn" data-add="heart3d"><span class="ic">🪩</span>Carta 3D</button>
          <button type="button" class="add-el-btn" data-add="quiz"><span class="ic">💘</span>Quiz Pareja</button>
          <button type="button" class="add-el-btn" data-add="puzzle"><span class="ic">🧩</span>Puzzle 3D</button>
          <button type="button" class="add-el-btn" data-add="coupon"><span class="ic">🎟️</span>Cupón Amor</button>
          <button type="button" class="add-el-btn" data-add="shape"><span class="ic">▢</span>Tarjeta / Forma</button>
        </div>

        <h4 class="section-title">Atajos rápidos</h4>
        <p style="font-size:0.78rem; color:var(--text-muted); line-height:1.6; margin:0">
          • <strong>Doble clic</strong> en un texto para editarlo directo en el lienzo.<br/>
          • <strong>Arrastra</strong> esquinas para redimensionar y <strong>↻</strong> para rotar.<br/>
          • <strong>Ctrl+Z / Ctrl+Y</strong> deshacer y rehacer.<br/>
          • <strong>Ctrl+D</strong> duplicar · <strong>Supr</strong> eliminar.
        </p>
      `;
      body.querySelectorAll("[data-add]").forEach((btn) => {
        btn.addEventListener("click", () => this.addElement(btn.dataset.add));
      });
      body.querySelector("[data-open-gifs]")?.addEventListener("click", () => {
        this.leftTab = "gifs";
        this.renderLeftPanel();
      });
    } else if (this.leftTab === "gifs") {
      mountGifBrowser(body, {
        compact: true,
        toast: this.toast,
        onPick: (gif) => {
          const aspect = gif.width && gif.height ? gif.width / gif.height : 1.25;
          const isSticker = gif.kind === "stickers";
          const targetW = isSticker ? 170 : 230;
          const targetH = Math.max(100, Math.min(270, Math.round(targetW / Math.max(0.45, Math.min(2.4, aspect)))));
          this.addElement("image", {
            src: gif.url,
            caption: "",
            frameStyle: isSticker ? "none" : "rounded",
            w: targetW,
            h: targetH,
          });
          this.toast("GIF añadido al lienzo ✨");
        },
        onSetAsBackground: (gif) => {
          this.canvas.bgType = "image";
          this.canvas.bgImage = gif.url;
          this.canvas.bgVideo = "";
          this.renderBoard();
          this.renderRightPanel();
          this.markDirty();
          this.toast("GIF aplicado como fondo del día ✨");
        },
      });
    } else if (this.leftTab === "uploads") {
      body.innerHTML = `
        <h4 class="section-title">Tu Biblioteca Multimedia</h4>
        <label class="btn btn-primary" style="width:100%; margin-bottom:10px; cursor:pointer">
          ⬆️ Subir Foto, Canción o Video
          <input type="file" id="lib-upload-input" accept="image/*,audio/*,video/*" style="display:none" multiple />
        </label>
        <p style="font-size:0.75rem; color:var(--text-muted); margin:0 0 10px">
          Haz clic en cualquier archivo subido para insertarlo al instante en este día.
        </p>
        <div class="media-lib-grid" id="media-lib-grid"></div>
      `;

      const input = body.querySelector("#lib-upload-input");
      input.addEventListener("change", async () => {
        const files = Array.from(input.files || []);
        for (const f of files) {
          await this.onUploadFile(f);
        }
        input.value = "";
      });

      const grid = body.querySelector("#media-lib-grid");
      if (!this.mediaLibrary.length) {
        grid.innerHTML = `<p style="grid-column:1/-1; font-size:0.8rem; color:var(--text-muted); text-align:center; padding:18px 0">Aún no has subido archivos.</p>`;
      } else {
        this.mediaLibrary.forEach((m) => {
          const item = document.createElement("div");
          item.className = "media-lib-item";
          const thumb =
            m.media_kind === "image"
              ? `<img src="${escapeHtml(m.url)}" alt="${escapeHtml(m.original_name)}" />`
              : m.media_kind === "video"
              ? "🎬"
              : m.media_kind === "voice"
              ? "🎙️"
              : "🎵";
          item.innerHTML = `
            <div class="media-lib-thumb">${thumb}</div>
            <div class="media-lib-name" title="${escapeHtml(m.original_name)}">${escapeHtml(m.original_name)}</div>
            <button type="button" class="media-del-btn" title="Eliminar archivo">×</button>
          `;
          item.addEventListener("click", (e) => {
            if (e.target.closest(".media-del-btn")) return;
            if (m.media_kind === "image") {
              this.addElement("image", { src: m.url, caption: m.original_name.replace(/\.[^.]+$/, "") });
            } else if (m.media_kind === "video") {
              this.addElement("video", { src: m.url });
            } else if (m.media_kind === "voice") {
              this.addElement("voice", { src: m.url, label: m.original_name.replace(/\.[^.]+$/, "") });
            } else {
              this.addElement("audio", {
                src: m.url,
                title: m.original_name.replace(/\.[^.]+$/, ""),
                artist: "Archivo de audio",
              });
            }
          });
          item.querySelector(".media-del-btn").addEventListener("click", async (e) => {
            e.stopPropagation();
            if (this.onDeleteMedia) await this.onDeleteMedia(m.id);
          });
          grid.appendChild(item);
        });
      }
    } else if (this.leftTab === "templates") {
      const templates = getDayTemplates(
        this.calendar.settings.recipientName || "Mi Amor",
        this.calendar.settings.senderName || "Yo"
      );
      body.innerHTML = `
        <h4 class="section-title">Plantillas Rápidas</h4>
        <p style="font-size:0.76rem; color:var(--text-muted); margin:0 0 12px">
          Elige una composición lista y luego personalízala a tu gusto.
        </p>
        <div class="theme-grid" id="tpl-list"></div>
      `;
      const list = body.querySelector("#tpl-list");
      templates.forEach((tpl) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "theme-card";
        btn.innerHTML = `
          <span style="font-size:1.7rem">${tpl.icon}</span>
          <div>
            <strong style="display:block; font-size:0.86rem">${escapeHtml(tpl.name)}</strong>
            <span style="font-size:0.74rem; color:var(--text-muted)">${escapeHtml(tpl.desc)}</span>
          </div>
        `;
        btn.addEventListener("click", () => {
          this.day.canvas = tpl.build();
          this.selectedId = null;
          this.markDirty();
          this.renderBoard();
          this.renderRightPanel();
          this.toast(`Plantilla "${tpl.name}" aplicada ✨`);
        });
        list.appendChild(btn);
      });
    } else if (this.leftTab === "stickers") {
      body.innerHTML = `
        <h4 class="section-title">🪩 Esculturas Liquid Chrome 3D</h4>
        <div class="chrome-sticker-grid">
          ${CHROME_STICKER_PACK.map(
            (cs) => `
            <button type="button" class="chrome-sticker-btn" data-chrome-st="${cs.id}" title="${escapeHtml(cs.name)}">
              ${getChromeSvg(cs.id, "#c084fc")}
            </button>`
          ).join("")}
        </div>
        <h4 class="section-title">Stickers Románticos</h4>
        <div class="sticker-grid">
          ${STICKER_PACK.map((s) => `<button type="button" class="sticker-btn" data-st="${s}">${s}</button>`).join("")}
        </div>
      `;
      body.querySelectorAll("[data-chrome-st]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.addElement("sticker", {
            chromeShape: btn.dataset.chromeSt,
            accent: "#c084fc",
            w: 112,
            h: 112,
          });
        });
      });
      body.querySelectorAll("[data-st]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.addElement("sticker", { sticker: btn.dataset.st, chromeShape: "" });
        });
      });
    }
  }

  renderStageShell() {
    this.stageMount.innerHTML = `
      <div class="canva-toolbar">
        <div class="canva-toolbar-group">
          <span style="font-family:var(--font-display); font-weight:700; font-size:1.05rem; color:var(--accent)">
            Día ${this.day.day_number}
          </span>
          <button type="button" class="btn btn-glass btn-sm" id="tb-undo" title="Deshacer (Ctrl+Z)">↶ Deshacer</button>
          <button type="button" class="btn btn-glass btn-sm" id="tb-redo" title="Rehacer (Ctrl+Y)">↷ Rehacer</button>
        </div>
        <div class="canva-toolbar-group">
          <button type="button" class="btn btn-glass btn-sm" id="tb-front" title="Traer al frente">⬆ Frente</button>
          <button type="button" class="btn btn-glass btn-sm" id="tb-back" title="Enviar atrás">⬇ Atrás</button>
          <button type="button" class="btn btn-glass btn-sm" id="tb-dup" title="Duplicar (Ctrl+D)">⧉ Duplicar</button>
          <button type="button" class="btn btn-danger btn-sm" id="tb-del" title="Eliminar (Supr)">🗑</button>
          <span style="width:1px; height:20px; background:rgba(17,17,20,0.12); margin:0 4px"></span>
          <button type="button" class="btn btn-glass btn-sm" id="tb-zoom-out" title="Alejar">−</button>
          <button type="button" class="btn btn-glass btn-sm" id="tb-zoom-val" title="Toca para ajustar a pantalla" style="min-width:52px">${Math.round(
            this.zoom * 100
          )}%</button>
          <button type="button" class="btn btn-glass btn-sm" id="tb-zoom-in" title="Acercar">+</button>
        </div>
      </div>
      <div class="canva-stage-wrap" id="canva-stage-wrap">
        <div class="canva-board-sizer" id="canva-board-sizer">
          <div class="canva-board" id="canva-board"></div>
        </div>
      </div>
      <div class="mobile-stage-zoom-pill" id="mobile-stage-zoom-pill">
        <button type="button" class="msz-btn" id="msz-out" aria-label="Alejar">−</button>
        <button type="button" class="msz-val" id="msz-fit" title="Ajustar">${Math.round(this.zoom * 100)}%</button>
        <button type="button" class="msz-btn" id="msz-in" aria-label="Acercar">+</button>
      </div>
    `;

    const autoFit = () => {
      const wrap = this.stageMount.querySelector("#canva-stage-wrap");
      if (!wrap) return;
      const pad = window.innerWidth <= 640 ? 20 : 48;
      const avail = wrap.clientWidth - pad;
      const targetW = this.canvas.width || 760;
      if (avail > 140 && avail < targetW) {
        this.zoom = Math.max(0.32, +(avail / targetW).toFixed(2));
      } else {
        this.zoom = 1;
      }
      this.applyZoom();
    };

    const setEditorZoom = (next) => {
      this.zoom = Math.max(0.3, Math.min(2.2, +Number(next).toFixed(2)));
      this.applyZoom();
    };

    this.stageMount.querySelector("#tb-undo").addEventListener("click", () => this.undo());
    this.stageMount.querySelector("#tb-redo").addEventListener("click", () => this.redo());
    this.stageMount.querySelector("#tb-front").addEventListener("click", () => this.bringToFront());
    this.stageMount.querySelector("#tb-back").addEventListener("click", () => this.sendToBack());
    this.stageMount.querySelector("#tb-dup").addEventListener("click", () => this.duplicateSelected());
    this.stageMount.querySelector("#tb-del").addEventListener("click", () => this.deleteSelected());
    this.stageMount.querySelector("#tb-zoom-out").addEventListener("click", () => setEditorZoom(this.zoom - 0.15));
    this.stageMount.querySelector("#tb-zoom-in").addEventListener("click", () => setEditorZoom(this.zoom + 0.15));
    this.stageMount.querySelector("#tb-zoom-val").addEventListener("click", autoFit);

    this.stageMount.querySelector("#msz-out").addEventListener("click", () => setEditorZoom(this.zoom - 0.2));
    this.stageMount.querySelector("#msz-in").addEventListener("click", () => setEditorZoom(this.zoom + 0.2));
    this.stageMount.querySelector("#msz-fit").addEventListener("click", autoFit);

    const stageWrap = this.stageMount.querySelector("#canva-stage-wrap");

    // Clicking empty stage background deselects
    stageWrap.addEventListener("pointerdown", (e) => {
      if (
        e.target.id === "canva-stage-wrap" ||
        e.target.id === "canva-board-sizer" ||
        e.target.id === "canva-board"
      ) {
        if (this.selectedId) {
          this.selectedId = null;
          this.renderBoard();
          this.renderRightPanel();
        }
      }
    });

    // 2-finger pinch-to-zoom on mobile editor stage
    let pinchDist = 0;
    let pinchBaseZoom = 1;
    stageWrap.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 2) {
          pinchDist = Math.hypot(
            e.touches[1].clientX - e.touches[0].clientX,
            e.touches[1].clientY - e.touches[0].clientY
          );
          pinchBaseZoom = this.zoom;
        }
      },
      { passive: true }
    );
    stageWrap.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches.length === 2 && pinchDist > 10) {
          e.preventDefault();
          const cur = Math.hypot(
            e.touches[1].clientX - e.touches[0].clientX,
            e.touches[1].clientY - e.touches[0].clientY
          );
          setEditorZoom(pinchBaseZoom * (cur / pinchDist));
        }
      },
      { passive: false }
    );
    stageWrap.addEventListener(
      "touchend",
      () => {
        pinchDist = 0;
      },
      { passive: true }
    );

    requestAnimationFrame(autoFit);
  }

  applyZoom() {
    const board = this.stageMount.querySelector("#canva-board");
    const sizer = this.stageMount.querySelector("#canva-board-sizer");
    const lbl = this.stageMount.querySelector("#tb-zoom-val");
    const mLbl = this.stageMount.querySelector("#msz-fit");
    const w = this.canvas.width || 760;
    const h = this.canvas.height || 560;
    if (board) {
      board.style.transformOrigin = "top left";
      board.style.transform = `scale(${this.zoom})`;
      board.style.margin = "0";
    }
    if (sizer) {
      sizer.style.width = `${Math.ceil(w * this.zoom)}px`;
      sizer.style.height = `${Math.ceil(h * this.zoom)}px`;
    }
    const pct = `${Math.round(this.zoom * 100)}%`;
    if (lbl) lbl.textContent = pct;
    if (mLbl) mLbl.textContent = pct;
  }

  renderBoard() {
    const board = this.stageMount.querySelector("#canva-board");
    if (!board) return;
    stopAllCanvasAudio(board);
    board.innerHTML = "";
    applyCanvasBackground(board, this.canvas);
    this.applyZoom();

    // Center snap guide lines
    const snapV = document.createElement("div");
    snapV.className = "canva-snap-line v";
    snapV.style.left = `${(this.canvas.width || 760) / 2}px`;
    const snapH = document.createElement("div");
    snapH.className = "canva-snap-line h";
    snapH.style.top = `${(this.canvas.height || 560) / 2}px`;
    board.appendChild(snapV);
    board.appendChild(snapH);

    const sorted = [...(this.canvas.elements || [])].sort((a, b) => (a.z || 0) - (b.z || 0));
    sorted.forEach((el) => {
      const node = renderCanvasElementDOM(el, {
        editable: true,
        selected: el.id === this.selectedId,
      });
      this.bindElementInteractions(node, el, board, snapV, snapH);
      board.appendChild(node);
    });
  }

  bindElementInteractions(node, el, board, snapV, snapH) {
    // Inline double-click editing for text elements (preserves partial colors!)
    if (el.type === "text") {
      node.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        const flow = node.querySelector(".el-text-flow");
        const inner = node.querySelector(".el-text-inner");
        if (!flow || !inner) return;
        flow.contentEditable = "true";
        inner.classList.add("editing");
        flow.focus();
        const saveSelection = () => {
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0 && !sel.isCollapsed && flow.contains(sel.anchorNode)) {
            this.activeSelectionRange = sel.getRangeAt(0).cloneRange();
            this.activeSelectionHost = flow;
          }
        };
        flow.addEventListener("mouseup", saveSelection);
        flow.addEventListener("keyup", saveSelection);
        flow.addEventListener("input", () => {
          el.richHtml = sanitizeRichTextHtml(flow.innerHTML);
          el.content = flow.innerText;
          const inspBox = this.rightMount.querySelector("#prop-rich-box");
          if (inspBox && document.activeElement !== inspBox) {
            inspBox.innerHTML = el.richHtml || escapeHtml(el.content);
          }
          this.markDirty(false);
        });
        const finish = () => {
          flow.contentEditable = "false";
          inner.classList.remove("editing");
          el.richHtml = sanitizeRichTextHtml(flow.innerHTML);
          el.content = flow.innerText;
          this.markDirty(true);
        };
        flow.addEventListener("blur", finish, { once: true });
      });
    }

    node.addEventListener("pointerdown", (e) => {
      // Allow clicking play button inside audio/voice elements or editing text directly
      if (e.target.closest(".play-circle-btn") || e.target.closest(".audio-progress")) return;
      if (e.target.isContentEditable) return;

      e.stopPropagation();
      const handle = e.target.dataset?.handle;

      if (this.selectedId !== el.id) {
        this.selectedId = el.id;
        this.renderBoard();
        this.renderRightPanel();
        // If user clicked a body (not handle), still allow immediate drag on the newly rendered node
        if (!handle) {
          const fresh = board.querySelector(`.canvas-el[data-id="${el.id}"]`);
          if (fresh) this.startTransform(e, fresh, el, null, board, snapV, snapH);
        }
        return;
      }

      this.startTransform(e, node, el, handle || null, board, snapV, snapH);
    });
  }

  startTransform(e, node, el, handle, board, snapV, snapH) {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { x: el.x, y: el.y, w: el.w, h: el.h, rotation: el.rotation || 0 };
    const boardW = this.canvas.width || 760;
    const boardH = this.canvas.height || 560;
    const boardRect = board.getBoundingClientRect();
    let moved = false;

    const onMove = (ev) => {
      const dx = (ev.clientX - startX) / this.zoom;
      const dy = (ev.clientY - startY) / this.zoom;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) moved = true;

      if (!handle) {
        // Dragging
        let nx = orig.x + dx;
        let ny = orig.y + dy;

        // Magnetic snap to horizontal/vertical center
        const cx = nx + el.w / 2;
        const cy = ny + el.h / 2;
        if (Math.abs(cx - boardW / 2) < 8) {
          nx = boardW / 2 - el.w / 2;
          snapV.style.display = "block";
        } else {
          snapV.style.display = "none";
        }
        if (Math.abs(cy - boardH / 2) < 8) {
          ny = boardH / 2 - el.h / 2;
          snapH.style.display = "block";
        } else {
          snapH.style.display = "none";
        }

        el.x = Math.round(nx);
        el.y = Math.round(ny);
        node.style.left = `${el.x}px`;
        node.style.top = `${el.y}px`;
      } else if (handle === "rotate") {
        const centerX = boardRect.left + (orig.x + orig.w / 2) * this.zoom;
        const centerY = boardRect.top + (orig.y + orig.h / 2) * this.zoom;
        const angle = (Math.atan2(ev.clientY - centerY, ev.clientX - centerX) * 180) / Math.PI + 90;
        el.rotation = Math.round(angle);
        if (Math.abs(el.rotation % 90) < 4) {
          el.rotation = Math.round(el.rotation / 90) * 90;
        }
        node.style.transform = `rotate(${el.rotation}deg)`;
      } else {
        // Resize handles
        let nx = orig.x;
        let ny = orig.y;
        let nw = orig.w;
        let nh = orig.h;
        if (handle.includes("e")) nw = Math.max(40, orig.w + dx);
        if (handle.includes("s")) nh = Math.max(32, orig.h + dy);
        if (handle.includes("w")) {
          const maxShift = orig.w - 40;
          const shift = Math.min(maxShift, dx);
          nx = orig.x + shift;
          nw = orig.w - shift;
        }
        if (handle.includes("n")) {
          const maxShift = orig.h - 32;
          const shift = Math.min(maxShift, dy);
          ny = orig.y + shift;
          nh = orig.h - shift;
        }
        el.x = Math.round(nx);
        el.y = Math.round(ny);
        el.w = Math.round(nw);
        el.h = Math.round(nh);
        node.style.left = `${el.x}px`;
        node.style.top = `${el.y}px`;
        node.style.width = `${el.w}px`;
        node.style.height = `${el.h}px`;
        if (el.type === "sticker") {
          const inner = node.firstElementChild;
          if (inner) inner.style.fontSize = `${Math.min(el.w, el.h) * 0.78}px`;
        }
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      snapV.style.display = "none";
      snapH.style.display = "none";
      if (moved) {
        this.markDirty();
        this.renderRightPanel();
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  /**
   * Right Properties Inspector (Context-sensitive: Selected Element OR Canvas & Door Settings)
   */
  renderRightPanel() {
    const el = this.selectedElement;
    if (!el) {
      this.renderCanvasAndDoorInspector();
      return;
    }

    const typeNames = {
      text: "Texto / Nota",
      image: "Foto / Imagen",
      video: "Video",
      audio: "Canción / Audio",
      voice: "Nota de Voz",
      embed: "Spotify / YouTube",
      coupon: "Cupón de Amor",
      button3d: "Botón 3D Liquid Glass 💎",
      heart3d: "Carta Corazón 3D Chrome 🪩",
      quiz: "Quiz de Pareja 💘",
      puzzle: "Puzzle 3D de Foto 🧩",
      sticker: "Sticker / Chrome 3D",
      shape: "Forma / Tarjeta",
    };

    let specificHtml = "";

    if (el.type === "text") {
      const baseColor = el.color || "#111114";
      const boxBg = el.bgColor || "transparent";
      const richPreview = el.richHtml ? sanitizeRichTextHtml(el.richHtml) : escapeHtml(el.content || "");
      specificHtml = `
        <div class="field">
          <label>Texto (selecciona palabras para darles color propio)</label>
          <div class="rich-text-editor-box" id="prop-rich-box" contenteditable="true" spellcheck="false" style="color:${escapeHtml(
            baseColor
          )}">${richPreview}</div>
          <div class="selection-color-bar">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px">
              <span style="font-size:0.72rem; font-weight:700; color:#111114" id="sel-color-status">
                🖌️ Resalta una parte del texto arriba
              </span>
              ${
                el.richHtml
                  ? `<button type="button" class="btn btn-glass btn-sm" id="prop-clear-rich" style="padding:3px 7px; font-size:0.68rem">Limpiar</button>`
                  : ""
              }
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="prop-sel-rgb-btn" style="width:100%">
              🎨 Color RGB para texto seleccionado
            </button>
            <div class="quick-swatches">
              ${QUICK_TEXT_COLORS.map(
                (c) =>
                  `<button type="button" class="quick-swatch" data-sel-color="${c}" style="background:${c}" title="Aplicar ${c} a la selección"></button>`
              ).join("")}
            </div>
          </div>
        </div>
        <div class="field">
          <label>Color base de todo el texto (RGB)</label>
          ${rgbTriggerHtml("prop-color-rgb", baseColor, "#111114")}
        </div>
        <div class="field">
          <label>Tipografía (Font)</label>
          <select class="select" id="prop-font">
            ${FONT_OPTIONS.map(
              (f) =>
                `<option value="${escapeHtml(f.name)}" ${el.fontFamily === f.name ? "selected" : ""}>${escapeHtml(
                  f.label
                )}</option>`
            ).join("")}
          </select>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px">
          <div class="field">
            <label>Tamaño (<span id="prop-size-lbl">${el.fontSize || 24}</span>px)</label>
            <input type="range" min="12" max="76" value="${el.fontSize || 24}" id="prop-size" />
          </div>
          <div class="field">
            <label>Alineación</label>
            <select class="select" id="prop-align">
              <option value="left" ${el.align === "left" ? "selected" : ""}>Izquierda</option>
              <option value="center" ${el.align === "center" ? "selected" : ""}>Centro</option>
              <option value="right" ${el.align === "right" ? "selected" : ""}>Derecha</option>
            </select>
          </div>
        </div>
        <div style="display:flex; gap:8px; margin-bottom:14px">
          <button type="button" class="btn btn-sm ${el.bold ? "btn-primary" : "btn-glass"}" id="prop-bold"><strong>Negrita</strong></button>
          <button type="button" class="btn btn-sm ${el.italic ? "btn-primary" : "btn-glass"}" id="prop-italic"><em>Cursiva</em></button>
        </div>
        <div class="field">
          <label>Efecto animado del texto</label>
          <select class="select" id="prop-text-fx">
            <option value="none" ${(el.textEffect || "none") === "none" ? "selected" : ""}>Sin efecto</option>
            <option value="glow" ${el.textEffect === "glow" ? "selected" : ""}>Brillo suave (Glow)</option>
            <option value="float" ${el.textEffect === "float" ? "selected" : ""}>Flotación suave</option>
          </select>
        </div>
        <div class="field">
          <label>Fondo de caja de texto (RGB)</label>
          <div class="color-control-row">
            ${rgbTriggerHtml("prop-bg-rgb", boxBg, "#ffffff")}
            <button type="button" class="btn btn-glass btn-sm" id="prop-bg-clear">∅</button>
          </div>
        </div>
        <div class="field">
          <label>Bordes redondeados (${el.radius || 0}px)</label>
          <input type="range" min="0" max="40" value="${el.radius || 0}" id="prop-radius" />
        </div>
      `;
    } else if (el.type === "image") {
      specificHtml = `
        <div class="field">
          <label>Imagen o GIF</label>
          <div style="display:flex; flex-direction:column; gap:6px">
            <label class="btn btn-primary btn-sm" style="width:100%; cursor:pointer">
              📸 Subir foto / GIF desde tu PC
              <input type="file" id="prop-img-upload" accept="image/*,.gif" style="display:none" />
            </label>
            <button type="button" class="btn btn-glass btn-sm" id="prop-img-gif-pick" style="width:100%">
              🎞️ Elegir GIF de GIPHY / KLIPY
            </button>
          </div>
        </div>
        <div class="field">
          <label>Estilo de Marco</label>
          <select class="select" id="prop-frame">
            <option value="polaroid" ${el.frameStyle === "polaroid" ? "selected" : ""}>Polaroid con texto</option>
            <option value="rounded" ${el.frameStyle === "rounded" ? "selected" : ""}>Marco redondeado</option>
            <option value="circle" ${el.frameStyle === "circle" ? "selected" : ""}>Círculo romántico</option>
            <option value="stamp" ${el.frameStyle === "stamp" ? "selected" : ""}>Sello postal vintage</option>
            <option value="none" ${el.frameStyle === "none" ? "selected" : ""}>Sin marco</option>
          </select>
        </div>
        <div class="field">
          <label>Pie de foto (Polaroid)</label>
          <input class="input" id="prop-caption" value="${escapeHtml(el.caption || "")}" placeholder="Nuestro viaje favorito..." />
        </div>
        <div class="field">
          <label>Filtro de Color</label>
          <select class="select" id="prop-filter">
            <option value="none" ${el.filter === "none" ? "selected" : ""}>Natural</option>
            <option value="warm" ${el.filter === "warm" ? "selected" : ""}>Cálido romántico</option>
            <option value="vintage" ${el.filter === "vintage" ? "selected" : ""}>Vintage película</option>
            <option value="bw" ${el.filter === "bw" ? "selected" : ""}>Blanco y negro</option>
            <option value="soft" ${el.filter === "soft" ? "selected" : ""}>Suave luminoso</option>
          </select>
        </div>
      `;
    } else if (el.type === "audio") {
      specificHtml = `
        <div class="field">
          <label>Archivo de Canción (MP3 / WAV / M4A / OGG)</label>
          <label class="btn btn-primary btn-sm" style="width:100%; cursor:pointer">
            🎵 Subir canción
            <input type="file" id="prop-audio-upload" accept="audio/*" style="display:none" />
          </label>
          ${el.src ? `<small style="color:var(--accent)">✓ Audio cargado listo para reproducir</small>` : ""}
        </div>
        <div class="field">
          <label>Título de la canción</label>
          <input class="input" id="prop-song-title" value="${escapeHtml(el.title || "")}" />
        </div>
        <div class="field">
          <label>Artista / Dedicatoria</label>
          <input class="input" id="prop-song-artist" value="${escapeHtml(el.artist || "")}" />
        </div>
        <div class="field">
          <label>Portada del vinilo (opcional)</label>
          <label class="btn btn-glass btn-sm" style="width:100%; cursor:pointer">
            🖼️ Subir portada
            <input type="file" id="prop-cover-upload" accept="image/*" style="display:none" />
          </label>
        </div>
        <div class="field">
          <label>Color de acento (RGB)</label>
          ${rgbTriggerHtml("prop-accent-rgb", el.accent || "#f472b6", "#f472b6")}
        </div>
      `;
    } else if (el.type === "voice") {
      specificHtml = `
        <div class="field">
          <label>Grabar con tu micrófono</label>
          <button type="button" class="btn ${this.recorder.recording ? "btn-danger" : "btn-rose"} btn-sm" id="prop-voice-rec" style="width:100%">
            ${this.recorder.recording ? "⏹ Detener y guardar grabación" : "🎙️ Grabar nota de voz ahora"}
          </button>
          <small id="rec-status" style="color:var(--ui-muted)">${
            el.src ? "✓ Nota de voz lista para reproducir" : "También puedes subir un audio grabado."
          }</small>
        </div>
        <div class="field">
          <label>O subir archivo de audio</label>
          <label class="btn btn-glass btn-sm" style="width:100%; cursor:pointer">
            ⬆️ Subir nota de voz
            <input type="file" id="prop-voice-upload" accept="audio/*" style="display:none" />
          </label>
        </div>
        <div class="field">
          <label>Etiqueta</label>
          <input class="input" id="prop-voice-label" value="${escapeHtml(el.label || "")}" />
        </div>
        <div class="field">
          <label>Color (RGB)</label>
          ${rgbTriggerHtml("prop-accent-rgb", el.accent || "#e11d48", "#e11d48")}
        </div>
      `;
    } else if (el.type === "video") {
      specificHtml = `
        <div class="field">
          <label>Archivo de Video (MP4 / WebM)</label>
          <label class="btn btn-primary btn-sm" style="width:100%; cursor:pointer">
            🎬 Subir video
            <input type="file" id="prop-video-upload" accept="video/*" style="display:none" />
          </label>
          ${el.src ? `<small style="color:var(--accent)">✓ Video listo</small>` : ""}
        </div>
        <div class="field">
          <label>Bordes redondeados (${el.radius ?? 16}px)</label>
          <input type="range" min="0" max="36" value="${el.radius ?? 16}" id="prop-radius" />
        </div>
      `;
    } else if (el.type === "embed") {
      specificHtml = `
        <div class="field">
          <label>Link de Spotify o YouTube</label>
          <input class="input" id="prop-embed-url" value="${escapeHtml(el.url || "")}" placeholder="https://open.spotify.com/track/..." />
          <small style="color:var(--text-muted)">Soporta canciones/playlists de Spotify y videos de YouTube.</small>
        </div>
      `;
    } else if (el.type === "coupon") {
      const cStyle = el.chromeStyle || (el.bgColor && isLightHex(el.bgColor) ? "chrome-pearl" : "chrome-obsidian");
      specificHtml = `
        <div class="field">
          <label>Acabado Chrome Clean</label>
          <select class="select" id="prop-coupon-style">
            <option value="chrome-obsidian" ${cStyle === "chrome-obsidian" ? "selected" : ""}>Chrome Obsidiana</option>
            <option value="chrome-pearl" ${cStyle === "chrome-pearl" ? "selected" : ""}>Liquid Glass Perla</option>
            <option value="chrome-silver" ${cStyle === "chrome-silver" ? "selected" : ""}>Plata Líquida Mirror</option>
          </select>
        </div>
        <div class="field">
          <label>Emblema Chrome 3D</label>
          <select class="select" id="prop-coupon-icon">
            <option value="none" ${el.chromeIcon === "none" ? "selected" : ""}>Sin emblema</option>
            ${CHROME_STICKER_PACK.map(
              (cs) =>
                `<option value="${cs.id}" ${(el.chromeIcon || "chrome-heart") === cs.id ? "selected" : ""}>${escapeHtml(
                  cs.name
                )}</option>`
            ).join("")}
          </select>
        </div>
        <div class="field">
          <label>Título del Vale</label>
          <input class="input" id="prop-coupon-title" value="${escapeHtml(el.title || "")}" />
        </div>
        <div class="field">
          <label>Descripción / Condiciones</label>
          <textarea class="textarea" id="prop-coupon-desc">${escapeHtml(el.description || "")}</textarea>
        </div>
        <div class="field">
          <label>Código del Vale</label>
          <input class="input" id="prop-coupon-code" value="${escapeHtml(el.code || "")}" />
        </div>
        <div class="field">
          <label>Reflejo / Brillo Chrome (RGB)</label>
          ${rgbTriggerHtml("prop-accent-rgb", el.accent || "#c084fc", "#c084fc")}
        </div>
        <div class="field">
          <label>Fondo personalizado (opcional RGB)</label>
          ${rgbTriggerHtml("prop-bg-rgb", el.bgColor || "#0e0f14", "#0e0f14")}
        </div>
      `;
    } else if (el.type === "button3d") {
      specificHtml = `
        <div style="margin-bottom:12px">
          <button type="button" class="btn btn-primary btn-sm" id="prop-btn3d-test" style="width:100%">
            👁️ Probar cartita emergente 3D
          </button>
        </div>
        <div class="field">
          <label>Texto del botón 3D</label>
          <input class="input" id="prop-btn3d-label" value="${escapeHtml(el.label || "")}" />
        </div>
        <div class="field">
          <label>Acabado 3D</label>
          <select class="select" id="prop-btn3d-style">
            ${BUTTON_3D_STYLES.map(
              (st) =>
                `<option value="${st.id}" ${(el.buttonStyle || "liquid-glass") === st.id ? "selected" : ""}>${escapeHtml(
                  st.name
                )}</option>`
            ).join("")}
          </select>
        </div>
        <div class="field">
          <label>Ícono Chrome 3D</label>
          <select class="select" id="prop-btn3d-icon">
            <option value="none" ${el.chromeIcon === "none" ? "selected" : ""}>Sin ícono</option>
            ${CHROME_STICKER_PACK.map(
              (cs) =>
                `<option value="${cs.id}" ${(el.chromeIcon || "chrome-heart") === cs.id ? "selected" : ""}>${escapeHtml(
                  cs.name
                )}</option>`
            ).join("")}
          </select>
        </div>
        <div class="field">
          <label>Brillo / Borde (RGB)</label>
          ${rgbTriggerHtml("prop-accent-rgb", el.accent || "#c084fc", "#c084fc")}
        </div>
        <div class="field">
          <label>Color texto del botón (RGB)</label>
          ${rgbTriggerHtml("prop-btn3d-txtcol-rgb", el.textColor || "#ffffff", "#ffffff")}
        </div>

        <hr style="border:none; border-top:1px solid var(--ui-border); margin:14px 0" />
        <h4 class="section-title">Cartita Pequeña al Abrir 💌</h4>
        <div class="field">
          <label>Estilo de la cartita</label>
          <select class="select" id="prop-btn3d-cardtheme">
            <option value="liquid-glass-dark" ${(el.cardTheme || "liquid-glass-dark") === "liquid-glass-dark" ? "selected" : ""}>Liquid Glass Neon Oscuro</option>
            <option value="chrome-obsidian" ${el.cardTheme === "chrome-obsidian" ? "selected" : ""}>Chrome Obsidiana Puro</option>
            <option value="liquid-glass-white" ${el.cardTheme === "liquid-glass-white" ? "selected" : ""}>Liquid Glass Blanco Perla</option>
          </select>
        </div>
        <div class="field">
          <label>Etiqueta superior</label>
          <input class="input" id="prop-btn3d-badge" value="${escapeHtml(el.cardBadge || "")}" />
        </div>
        <div class="field">
          <label>Título de la cartita</label>
          <input class="input" id="prop-btn3d-title" value="${escapeHtml(el.cardTitle || "")}" />
        </div>
        <div class="field">
          <label>Mensaje de la cartita</label>
          <textarea class="textarea" id="prop-btn3d-msg">${escapeHtml(el.cardMessage || "")}</textarea>
        </div>
        <div class="field">
          <label>Firma</label>
          <input class="input" id="prop-btn3d-sign" value="${escapeHtml(el.cardSignature || "")}" />
        </div>
        <div class="field">
          <label>Foto / GIF dentro de la cartita (opcional)</label>
          <div style="display:flex; gap:6px">
            <label class="btn btn-glass btn-sm" style="flex:1; cursor:pointer">
              📸 Subir
              <input type="file" id="prop-btn3d-img" accept="image/*,.gif" style="display:none" />
            </label>
            <button type="button" class="btn btn-glass btn-sm" id="prop-btn3d-gif-pick" style="flex:1">
              🎞️ GIPHY/KLIPY
            </button>
            ${el.cardImage ? `<button type="button" class="btn btn-danger btn-sm" id="prop-btn3d-img-clear">×</button>` : ""}
          </div>
        </div>
      `;
    } else if (el.type === "heart3d") {
      specificHtml = `
        <div style="margin-bottom:12px">
          <button type="button" class="btn btn-primary btn-sm" id="prop-heart3d-flip" style="width:100%">
            🔄 ${el._previewBack ? "Ver Frente (Escultura 3D)" : "Voltear para ver Reverso (Carta)"}
          </button>
        </div>
        <div class="field">
          <label>Escultura Liquid Chrome 3D</label>
          <select class="select" id="prop-heart3d-shape">
            ${HEART_3D_SHAPES.map(
              (sh) =>
                `<option value="${sh.id}" ${(el.chromeShape || "chrome-heart") === sh.id ? "selected" : ""}>${escapeHtml(
                  sh.name
                )}</option>`
            ).join("")}
          </select>
        </div>
        <div class="field">
          <label>Estilo de Cristal</label>
          <select class="select" id="prop-heart3d-theme">
            <option value="liquid-glass-dark" ${(el.cardTheme || "liquid-glass-dark") === "liquid-glass-dark" ? "selected" : ""}>Liquid Glass Neon Oscuro</option>
            <option value="chrome-obsidian" ${el.cardTheme === "chrome-obsidian" ? "selected" : ""}>Chrome Obsidiana Puro</option>
            <option value="liquid-glass-white" ${el.cardTheme === "liquid-glass-white" ? "selected" : ""}>Liquid Glass Blanco Perla</option>
          </select>
        </div>
        <div class="field">
          <label>Luz / Reflejo (RGB)</label>
          ${rgbTriggerHtml("prop-accent-rgb", el.accent || "#c084fc", "#c084fc")}
        </div>

        <hr style="border:none; border-top:1px solid var(--ui-border); margin:12px 0" />
        <h4 class="section-title">Frente de la Carta 3D</h4>
        <div class="field">
          <label>Etiqueta frontal</label>
          <input class="input" id="prop-heart3d-badge" value="${escapeHtml(el.badge || "")}" />
        </div>
        <div class="field">
          <label>Título frontal</label>
          <input class="input" id="prop-heart3d-ftitle" value="${escapeHtml(el.frontTitle || "")}" />
        </div>
        <div class="field">
          <label>Texto inferior</label>
          <input class="input" id="prop-heart3d-fhint" value="${escapeHtml(el.frontHint || "")}" />
        </div>

        <hr style="border:none; border-top:1px solid var(--ui-border); margin:12px 0" />
        <h4 class="section-title">Reverso (Al voltear la carta) 💌</h4>
        <div class="field">
          <label>Título reverso</label>
          <input class="input" id="prop-heart3d-btitle" value="${escapeHtml(el.backTitle || "")}" />
        </div>
        <div class="field">
          <label>Mensaje secreto</label>
          <textarea class="textarea" id="prop-heart3d-bmsg">${escapeHtml(el.backMessage || "")}</textarea>
        </div>
        <div class="field">
          <label>Firma</label>
          <input class="input" id="prop-heart3d-bsign" value="${escapeHtml(el.backSignature || "")}" />
        </div>
        <div class="field">
          <label>Foto / GIF en el reverso (opcional)</label>
          <div style="display:flex; gap:6px">
            <label class="btn btn-glass btn-sm" style="flex:1; cursor:pointer">
              📸 Subir
              <input type="file" id="prop-heart3d-bimg" accept="image/*,.gif" style="display:none" />
            </label>
            <button type="button" class="btn btn-glass btn-sm" id="prop-heart3d-gif-pick" style="flex:1">
              🎞️ GIPHY/KLIPY
            </button>
            ${el.backImage ? `<button type="button" class="btn btn-danger btn-sm" id="prop-heart3d-bimg-clear">×</button>` : ""}
          </div>
        </div>
      `;
    } else if (el.type === "quiz") {
      if (!Array.isArray(el.questions) || !el.questions.length) el.questions = defaultQuizQuestions();
      const qStyle = el.chromeStyle || (el.bgColor && isLightHex(el.bgColor) ? "chrome-pearl" : "chrome-obsidian");
      specificHtml = `
        <div class="field">
          <label>Acabado Chrome Clean</label>
          <select class="select" id="prop-quiz-style">
            <option value="chrome-obsidian" ${qStyle === "chrome-obsidian" ? "selected" : ""}>Chrome Obsidiana</option>
            <option value="chrome-pearl" ${qStyle === "chrome-pearl" ? "selected" : ""}>Liquid Glass Perla</option>
            <option value="chrome-neon" ${qStyle === "chrome-neon" ? "selected" : ""}>Obsidian Neon Glass</option>
          </select>
        </div>
        <div class="field">
          <label>Emblema Chrome 3D</label>
          <select class="select" id="prop-quiz-icon">
            ${CHROME_STICKER_PACK.map(
              (cs) =>
                `<option value="${cs.id}" ${(el.chromeIcon || "chrome-heart") === cs.id ? "selected" : ""}>${escapeHtml(
                  cs.name
                )}</option>`
            ).join("")}
          </select>
        </div>
        <div class="field">
          <label>Título del Quiz</label>
          <input class="input" id="prop-quiz-title" value="${escapeHtml(el.title || "")}" />
        </div>
        <div class="field">
          <label>Reflejo / Acento Chrome (RGB)</label>
          ${rgbTriggerHtml("prop-accent-rgb", el.accent || "#c084fc", "#c084fc")}
        </div>
        <div class="field">
          <label>Fondo personalizado (opcional RGB)</label>
          ${rgbTriggerHtml("prop-bg-rgb", el.bgColor || "#0e0f14", "#0e0f14")}
        </div>
        <div class="field">
          <label>Título al terminar</label>
          <input class="input" id="prop-quiz-reward-title" value="${escapeHtml(el.rewardTitle || "")}" />
        </div>
        <div class="field">
          <label>Mensaje premio final</label>
          <textarea class="textarea" id="prop-quiz-reward-msg" style="min-height:60px">${escapeHtml(
            el.rewardMessage || ""
          )}</textarea>
        </div>

        <hr style="border:none; border-top:1px solid var(--ui-border); margin:12px 0" />
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px">
          <strong style="font-size:0.74rem; text-transform:uppercase; letter-spacing:0.06em">Preguntas (${
            el.questions.length
          })</strong>
          <button type="button" class="btn btn-primary btn-sm" id="prop-quiz-add-q">＋ Pregunta</button>
        </div>
        <div id="quiz-q-editor-list" style="display:flex; flex-direction:column; gap:10px">
          ${el.questions
            .map((q, qi) => {
              const opts = [0, 1, 2, 3].map((oi) => (q.options && q.options[oi]) || "");
              return `
              <div class="quiz-q-edit-card" data-qi="${qi}">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px">
                  <strong style="font-size:0.74rem">Pregunta #${qi + 1}</strong>
                  ${
                    el.questions.length > 1
                      ? `<button type="button" class="btn btn-danger btn-sm" data-del-qi="${qi}" style="padding:2px 7px; font-size:0.7rem">🗑</button>`
                      : ""
                  }
                </div>
                <input class="input" data-q-text="${qi}" value="${escapeHtml(
                q.q || ""
              )}" placeholder="Escribe la pregunta..." style="margin-bottom:6px; font-size:0.82rem" />
                ${opts
                  .map(
                    (o, oi) =>
                      `<input class="input" data-q-opt="${qi}:${oi}" value="${escapeHtml(
                        o
                      )}" placeholder="Opción ${String.fromCharCode(65 + oi)}" style="margin-bottom:4px; padding:6px 9px; font-size:0.78rem" />`
                  )
                  .join("")}
                <select class="select" data-q-correct="${qi}" style="margin:4px 0; padding:6px 8px; font-size:0.78rem">
                  <option value="-1" ${q.correctIndex === -1 ? "selected" : ""}>💖 Todas son correctas (romántico)</option>
                  <option value="0" ${q.correctIndex === 0 ? "selected" : ""}>Correcta: Opción A</option>
                  <option value="1" ${q.correctIndex === 1 ? "selected" : ""}>Correcta: Opción B</option>
                  <option value="2" ${q.correctIndex === 2 ? "selected" : ""}>Correcta: Opción C</option>
                  <option value="3" ${q.correctIndex === 3 ? "selected" : ""}>Correcta: Opción D</option>
                </select>
                <input class="input" data-q-fb="${qi}" value="${escapeHtml(
                q.feedback || ""
              )}" placeholder="Mensaje al responder..." style="padding:6px 9px; font-size:0.76rem" />
              </div>`;
            })
            .join("")}
        </div>
      `;
    } else if (el.type === "puzzle") {
      specificHtml = `
        <div class="field">
          <label>Foto de tu pareja / pareja 📸</label>
          <label class="btn btn-primary btn-sm" style="width:100%; cursor:pointer">
            📸 Subir foto para Puzzle 3D
            <input type="file" id="prop-puzzle-upload" accept="image/*" style="display:none" />
          </label>
          ${el.src ? `<small style="color:#e11d48">✓ Foto lista para el puzzle 3D</small>` : ""}
        </div>
        <div class="field">
          <label>Título del Puzzle</label>
          <input class="input" id="prop-puzzle-title" value="${escapeHtml(el.title || "")}" />
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px">
          <div class="field">
            <label>Dificultad</label>
            <select class="select" id="prop-puzzle-grid">
              <option value="2" ${(el.gridSize || 3) === 2 ? "selected" : ""}>2×2 (Fácil)</option>
              <option value="3" ${(el.gridSize || 3) === 3 ? "selected" : ""}>3×3 (Ideal)</option>
              <option value="4" ${(el.gridSize || 3) === 4 ? "selected" : ""}>4×4 (Reto)</option>
            </select>
          </div>
          <div class="field">
            <label>Modo de juego</label>
            <select class="select" id="prop-puzzle-mode">
              <option value="swap" ${(el.mode || "swap") === "swap" ? "selected" : ""}>Intercambiar 3D</option>
              <option value="slide" ${el.mode === "slide" ? "selected" : ""}>Deslizar piezas</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label>Mensaje secreto al completarlo ✨</label>
          <textarea class="textarea" id="prop-puzzle-msg" style="min-height:64px">${escapeHtml(
            el.revealMessage || ""
          )}</textarea>
        </div>
        <div class="field">
          <label>Color de acento (RGB)</label>
          ${rgbTriggerHtml("prop-accent-rgb", el.accent || "#e11d48", "#e11d48")}
        </div>
      `;
    } else if (el.type === "sticker") {
      specificHtml = `
        <div class="field">
          <label>Escultura Liquid Chrome 3D</label>
          <div class="chrome-sticker-grid">
            ${CHROME_STICKER_PACK.map(
              (cs) => `
              <button type="button" class="chrome-sticker-btn" data-pick-chrome="${cs.id}" title="${escapeHtml(cs.name)}">
                ${getChromeSvg(cs.id, el.accent || "#c084fc")}
              </button>`
            ).join("")}
          </div>
        </div>
        ${
          el.chromeShape
            ? `<div class="field">
                <label>Brillo Chrome (RGB)</label>
                ${rgbTriggerHtml("prop-accent-rgb", el.accent || "#c084fc", "#c084fc")}
              </div>`
            : ""
        }
        <div class="field">
          <label>O elegir Emoji</label>
          <div class="sticker-grid">
            ${STICKER_PACK.slice(0, 16)
              .map((s) => `<button type="button" class="sticker-btn" data-pick-st="${s}">${s}</button>`)
              .join("")}
          </div>
        </div>
      `;
    } else if (el.type === "shape") {
      specificHtml = `
        <div class="field">
          <label>Tipo de forma</label>
          <select class="select" id="prop-shape-kind">
            <option value="rect" ${el.shapeKind === "rect" ? "selected" : ""}>Rectángulo / Tarjeta</option>
            <option value="pill" ${el.shapeKind === "pill" ? "selected" : ""}>Cápsula</option>
            <option value="circle" ${el.shapeKind === "circle" ? "selected" : ""}>Círculo / Óvalo</option>
          </select>
        </div>
        <div class="field">
          <label>Relleno (RGB)</label>
          ${rgbTriggerHtml("prop-shape-fill-rgb", el.fill || "#ffffff", "#ffffff")}
        </div>
        <div class="field">
          <label>Borde (RGB)</label>
          ${rgbTriggerHtml("prop-shape-border-rgb", el.borderColor || "#e4e4e7", "#e4e4e7")}
        </div>
        <div class="field">
          <label>Redondeo (${el.radius ?? 16}px)</label>
          <input type="range" min="0" max="60" value="${el.radius ?? 16}" id="prop-radius" />
        </div>
      `;
    }

    this.rightMount.innerHTML = `
      <div class="studio-pane-scroll">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:14px">
          <h4 class="section-title" style="margin:0">${typeNames[el.type] || "Elemento"}</h4>
          <button type="button" class="btn btn-glass btn-sm" id="prop-deselect">Listo</button>
        </div>
        ${specificHtml}
        <hr style="border:none; border-top:1px solid var(--border-subtle); margin:16px 0" />
        <div class="field">
          <label>Rotación (${el.rotation || 0}°)</label>
          <input type="range" min="-180" max="180" value="${el.rotation || 0}" id="prop-rot" />
        </div>
        <div class="field">
          <label>Opacidad (${Math.round((el.opacity ?? 1) * 100)}%)</label>
          <input type="range" min="0.1" max="1" step="0.05" value="${el.opacity ?? 1}" id="prop-opacity" />
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:10px">
          <button type="button" class="btn btn-glass btn-sm" id="prop-dup">⧉ Duplicar</button>
          <button type="button" class="btn btn-danger btn-sm" id="prop-del">🗑 Eliminar</button>
        </div>
      </div>
    `;

    const bind = (sel, evt, fn) => {
      const node = this.rightMount.querySelector(sel);
      if (node) node.addEventListener(evt, fn);
    };

    bind("#prop-deselect", "click", () => {
      this.selectedId = null;
      this.renderBoard();
      this.renderRightPanel();
    });
    bind("#prop-dup", "click", () => this.duplicateSelected());
    bind("#prop-del", "click", () => this.deleteSelected());
    bind("#prop-rot", "input", (e) => {
      el.rotation = Number(e.target.value);
      this.renderBoard();
      this.markDirty(false);
    });
    bind("#prop-rot", "change", () => this.markDirty(true));
    bind("#prop-opacity", "input", (e) => {
      el.opacity = Number(e.target.value);
      this.renderBoard();
      this.markDirty(false);
    });
    bind("#prop-opacity", "change", () => this.markDirty(true));

    // Helper to update selected DOM node directly for 120fps silky color/size drags
    const getLiveInner = () =>
      this.stageMount.querySelector(`.canvas-el[data-id="${el.id}"] .el-text-inner`);
    const getLiveFlow = () =>
      this.stageMount.querySelector(`.canvas-el[data-id="${el.id}"] .el-text-flow`);

    const syncRichFromBox = (commit = false) => {
      const box = this.rightMount.querySelector("#prop-rich-box");
      if (!box) return;
      el.richHtml = sanitizeRichTextHtml(box.innerHTML);
      el.content = box.innerText;
      const flow = getLiveFlow();
      if (flow) flow.innerHTML = el.richHtml;
      else this.renderBoard();
      this.markDirty(commit);
    };

    // Track highlighted selection inside the Inspector rich text box (or canvas inline box)
    const richBox = this.rightMount.querySelector("#prop-rich-box");
    const selStatus = this.rightMount.querySelector("#sel-color-status");
    let savedRange = null;
    let activeSpanForLiveDrag = null;

    const captureSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
      const r = sel.getRangeAt(0);
      if (richBox && richBox.contains(r.commonAncestorContainer)) {
        savedRange = r.cloneRange();
        activeSpanForLiveDrag = null;
        const txt = sel.toString().trim();
        if (selStatus) {
          selStatus.textContent = txt
            ? `✓ Seleccionado: "${txt.slice(0, 22)}${txt.length > 22 ? "…" : ""}"`
            : "🖌️ Resalta una parte del texto arriba";
        }
      }
    };

    if (richBox) {
      richBox.addEventListener("mouseup", captureSelection);
      richBox.addEventListener("keyup", captureSelection);
      richBox.addEventListener("touchend", captureSelection);
      richBox.addEventListener("input", () => {
        savedRange = null;
        activeSpanForLiveDrag = null;
        syncRichFromBox(false);
      });
      richBox.addEventListener("blur", () => this.markDirty(true));
    }

    const applyColorToSelection = (color, commit = false) => {
      if (!richBox) return;
      // If we already wrapped the selection during an active RGB slider drag, just update its color!
      if (activeSpanForLiveDrag && richBox.contains(activeSpanForLiveDrag)) {
        activeSpanForLiveDrag.style.color = color;
        syncRichFromBox(commit);
        return;
      }

      // Check current live selection or saved range
      const sel = window.getSelection();
      let rangeToUse = null;
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed && richBox.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        rangeToUse = sel.getRangeAt(0);
      } else if (savedRange && richBox.contains(savedRange.commonAncestorContainer) && !savedRange.collapsed) {
        rangeToUse = savedRange;
      }

      if (!rangeToUse) {
        this.toast("Primero resalta una palabra o parte del texto en la caja de arriba ✨");
        return;
      }

      const span = document.createElement("span");
      span.style.color = color;
      try {
        const frag = rangeToUse.extractContents();
        // Flatten any nested color spans inside fragment so the new color wins cleanly
        frag.querySelectorAll("span").forEach((s) => {
          s.style.color = color;
        });
        span.appendChild(frag);
        rangeToUse.insertNode(span);
        activeSpanForLiveDrag = span;

        // Keep savedRange synced without stealing focus from RGB picker inputs
        const newRange = document.createRange();
        newRange.selectNodeContents(span);
        savedRange = newRange.cloneRange();
        const inPickerInput = Boolean(document.activeElement?.closest(".rgb-picker-popover"));
        if (sel && !inPickerInput) {
          sel.removeAllRanges();
          sel.addRange(newRange);
        }
        syncRichFromBox(commit);
      } catch {
        this.toast("No se pudo colorear esa selección; intenta resaltar de nuevo.", true);
      }
    };

    // Selection color swatches & RGB picker button (prevent mousedown from losing text selection!)
    this.rightMount.querySelectorAll("[data-sel-color]").forEach((btn) => {
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", () => {
        activeSpanForLiveDrag = null;
        applyColorToSelection(btn.dataset.selColor, true);
      });
    });

    const selRgbBtn = this.rightMount.querySelector("#prop-sel-rgb-btn");
    if (selRgbBtn) {
      selRgbBtn.addEventListener("mousedown", (e) => e.preventDefault());
      selRgbBtn.addEventListener("click", () => {
        activeSpanForLiveDrag = null;
        openRgbPicker({
          anchorEl: selRgbBtn,
          initialColor: "#e11d48",
          title: "Color RGB · Selección",
          onChange: (css) => applyColorToSelection(css, false),
          onCommit: (css) => applyColorToSelection(css, true),
        });
      });
    }

    bind("#prop-clear-rich", "click", () => {
      el.richHtml = "";
      this.renderBoard();
      this.renderRightPanel();
      this.markDirty(true);
    });

    // Base text color RGB Picker
    const baseRgbBtn = this.rightMount.querySelector("#prop-color-rgb");
    if (baseRgbBtn) {
      baseRgbBtn.addEventListener("click", () => {
        openRgbPicker({
          anchorEl: baseRgbBtn,
          initialColor: el.color || "#111114",
          title: "RGB · Color del texto",
          onChange: (css) => {
            el.color = css;
            const inner = getLiveInner();
            if (inner) inner.style.color = css;
            if (richBox) richBox.style.color = css;
            updateRgbTriggerVisual(baseRgbBtn, css);
            this.markDirty(false);
          },
          onCommit: () => this.markDirty(true),
        });
      });
    }

    // Text box / Coupon background RGB Picker
    const bgRgbBtn = this.rightMount.querySelector("#prop-bg-rgb");
    if (bgRgbBtn) {
      bgRgbBtn.addEventListener("click", () => {
        openRgbPicker({
          anchorEl: bgRgbBtn,
          initialColor: el.bgColor && el.bgColor !== "transparent" ? el.bgColor : "#ffffff",
          title: "RGB · Fondo",
          onChange: (css) => {
            el.bgColor = css;
            if (el.type === "coupon" || el.type === "quiz") el.useCustomBg = true;
            updateRgbTriggerVisual(bgRgbBtn, css);
            if (el.type === "text") {
              const inner = getLiveInner();
              if (inner) inner.style.background = css;
            } else {
              this.renderBoard();
            }
            this.markDirty(false);
          },
          onCommit: () => this.markDirty(true),
        });
      });
    }

    // Accent RGB Picker (audio / voice / coupon)
    const accentRgbBtn = this.rightMount.querySelector("#prop-accent-rgb");
    if (accentRgbBtn) {
      accentRgbBtn.addEventListener("click", () => {
        openRgbPicker({
          anchorEl: accentRgbBtn,
          initialColor: el.accent || "#f472b6",
          title: "RGB · Color de acento",
          onChange: (css) => {
            el.accent = css;
            updateRgbTriggerVisual(accentRgbBtn, css);
            this.renderBoard();
            this.markDirty(false);
          },
          onCommit: () => this.markDirty(true),
        });
      });
    }

    // Shape Fill & Border RGB Pickers
    const shapeFillBtn = this.rightMount.querySelector("#prop-shape-fill-rgb");
    if (shapeFillBtn) {
      shapeFillBtn.addEventListener("click", () => {
        openRgbPicker({
          anchorEl: shapeFillBtn,
          initialColor: el.fill || "#ffffff",
          title: "RGB · Relleno de forma",
          onChange: (css) => {
            el.fill = css;
            updateRgbTriggerVisual(shapeFillBtn, css);
            this.renderBoard();
            this.markDirty(false);
          },
          onCommit: () => this.markDirty(true),
        });
      });
    }
    const shapeBorderBtn = this.rightMount.querySelector("#prop-shape-border-rgb");
    if (shapeBorderBtn) {
      shapeBorderBtn.addEventListener("click", () => {
        openRgbPicker({
          anchorEl: shapeBorderBtn,
          initialColor: el.borderColor || "#e4e4e7",
          title: "RGB · Borde de forma",
          onChange: (css) => {
            el.borderColor = css;
            updateRgbTriggerVisual(shapeBorderBtn, css);
            this.renderBoard();
            this.markDirty(false);
          },
          onCommit: () => this.markDirty(true),
        });
      });
    }

    bind("#prop-font", "change", (e) => {
      el.fontFamily = e.target.value;
      this.renderBoard();
      this.markDirty();
    });
    bind("#prop-size", "input", (e) => {
      el.fontSize = Number(e.target.value);
      const lbl = this.rightMount.querySelector("#prop-size-lbl");
      if (lbl) lbl.textContent = String(el.fontSize);
      const inner = getLiveInner();
      if (inner) inner.style.fontSize = `${el.fontSize}px`;
      else this.renderBoard();
      this.markDirty(false);
    });
    bind("#prop-size", "change", () => this.markDirty(true));
    bind("#prop-align", "change", (e) => {
      el.align = e.target.value;
      this.renderBoard();
      this.markDirty();
    });
    bind("#prop-bold", "click", () => {
      el.bold = !el.bold;
      this.renderBoard();
      this.renderRightPanel();
      this.markDirty();
    });
    bind("#prop-italic", "click", () => {
      el.italic = !el.italic;
      this.renderBoard();
      this.renderRightPanel();
      this.markDirty();
    });
    bind("#prop-text-fx", "change", (e) => {
      el.textEffect = e.target.value;
      this.renderBoard();
      this.markDirty(true);
    });
    bind("#prop-bg-clear", "click", () => {
      el.bgColor = "transparent";
      updateRgbTriggerVisual(bgRgbBtn, "transparent");
      const inner = getLiveInner();
      if (inner) inner.style.background = "transparent";
      else this.renderBoard();
      this.markDirty(true);
    });
    bind("#prop-radius", "input", (e) => {
      el.radius = Number(e.target.value);
      this.renderBoard();
      this.markDirty(false);
    });
    bind("#prop-radius", "change", () => this.markDirty(true));

    // Image
    bind("#prop-img-upload", "change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const uploaded = await this.onUploadFile(file, "image");
      if (uploaded) {
        el.src = uploaded.url;
        this.renderBoard();
        this.renderRightPanel();
        this.markDirty();
      }
    });
    bind("#prop-img-gif-pick", "click", () => {
      openGifPickerModal({
        title: "Elegir GIF · GIPHY / KLIPY",
        toast: this.toast,
        onSelect: (gif) => {
          el.src = gif.url;
          if (gif.kind === "stickers") el.frameStyle = "none";
          this.renderBoard();
          this.renderRightPanel();
          this.markDirty(true);
          this.toast("GIF aplicado ✨");
        },
      });
    });
    bind("#prop-frame", "change", (e) => {
      el.frameStyle = e.target.value;
      this.renderBoard();
      this.markDirty();
    });
    bind("#prop-caption", "input", (e) => {
      el.caption = e.target.value;
      this.renderBoard();
      this.markDirty(false);
    });
    bind("#prop-filter", "change", (e) => {
      el.filter = e.target.value;
      this.renderBoard();
      this.markDirty();
    });

    // Audio
    bind("#prop-audio-upload", "change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const uploaded = await this.onUploadFile(file, "audio");
      if (uploaded) {
        el.src = uploaded.url;
        if (!el.title || el.title === "Nuestra canción") {
          el.title = file.name.replace(/\.[^.]+$/, "");
        }
        this.renderBoard();
        this.renderRightPanel();
        this.markDirty();
      }
    });
    bind("#prop-cover-upload", "change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const uploaded = await this.onUploadFile(file, "image");
      if (uploaded) {
        el.cover = uploaded.url;
        this.renderBoard();
        this.markDirty();
      }
    });
    bind("#prop-song-title", "input", (e) => {
      el.title = e.target.value;
      this.renderBoard();
      this.markDirty(false);
    });
    bind("#prop-song-artist", "input", (e) => {
      el.artist = e.target.value;
      this.renderBoard();
      this.markDirty(false);
    });
    bind("#prop-accent", "input", (e) => {
      el.accent = e.target.value;
      this.renderBoard();
      this.markDirty(false);
    });

    // Voice recorder & upload
    bind("#prop-voice-rec", "click", async () => {
      const status = this.rightMount.querySelector("#rec-status");
      if (!this.recorder.recording) {
        try {
          await this.recorder.start();
          this.renderRightPanel();
          let sec = 0;
          this.recordTimer = setInterval(() => {
            sec++;
            const st = this.rightMount.querySelector("#rec-status");
            if (st) st.textContent = `🔴 Grabando... ${sec}s`;
          }, 1000);
        } catch (err) {
          this.toast(err.message || "No se pudo acceder al micrófono.", true);
        }
      } else {
        if (this.recordTimer) clearInterval(this.recordTimer);
        try {
          const file = await this.recorder.stop();
          if (status) status.textContent = "Subiendo nota de voz...";
          const uploaded = await this.onUploadFile(file, "voice");
          if (uploaded) {
            el.src = uploaded.url;
            this.markDirty();
            this.renderBoard();
            this.toast("Nota de voz guardada 🎙️");
          }
        } catch (err) {
          this.toast("Error al guardar nota de voz.", true);
        }
        this.renderRightPanel();
      }
    });
    bind("#prop-voice-upload", "change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const uploaded = await this.onUploadFile(file, "voice");
      if (uploaded) {
        el.src = uploaded.url;
        this.renderBoard();
        this.renderRightPanel();
        this.markDirty();
      }
    });
    bind("#prop-voice-label", "input", (e) => {
      el.label = e.target.value;
      this.renderBoard();
      this.markDirty(false);
    });

    // Video
    bind("#prop-video-upload", "change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const uploaded = await this.onUploadFile(file, "video");
      if (uploaded) {
        el.src = uploaded.url;
        this.renderBoard();
        this.renderRightPanel();
        this.markDirty();
      }
    });

    // Embed
    bind("#prop-embed-url", "change", (e) => {
      el.url = e.target.value.trim();
      this.renderBoard();
      this.markDirty();
    });

    // Coupon
    bind("#prop-coupon-style", "change", (e) => {
      el.chromeStyle = e.target.value;
      el.useCustomBg = false;
      this.renderBoard();
      this.markDirty(true);
    });
    bind("#prop-coupon-icon", "change", (e) => {
      el.chromeIcon = e.target.value;
      this.renderBoard();
      this.markDirty(true);
    });
    bind("#prop-coupon-title", "input", (e) => {
      el.title = e.target.value;
      this.renderBoard();
      this.markDirty(false);
    });
    bind("#prop-coupon-desc", "input", (e) => {
      el.description = e.target.value;
      this.renderBoard();
      this.markDirty(false);
    });
    bind("#prop-coupon-code", "input", (e) => {
      el.code = e.target.value;
      this.renderBoard();
      this.markDirty(false);
    });

    // Quiz bindings
    bind("#prop-quiz-style", "change", (e) => {
      el.chromeStyle = e.target.value;
      el.useCustomBg = false;
      this.renderBoard();
      this.markDirty(true);
    });
    bind("#prop-quiz-icon", "change", (e) => {
      el.chromeIcon = e.target.value;
      this.renderBoard();
      this.markDirty(true);
    });
    bind("#prop-quiz-title", "input", (e) => {
      el.title = e.target.value;
      this.renderBoard();
      this.markDirty(false);
    });
    bind("#prop-quiz-title", "change", () => this.markDirty(true));
    bind("#prop-quiz-reward-title", "input", (e) => {
      el.rewardTitle = e.target.value;
      this.markDirty(false);
    });
    bind("#prop-quiz-reward-msg", "input", (e) => {
      el.rewardMessage = e.target.value;
      this.markDirty(false);
    });
    bind("#prop-quiz-add-q", "click", () => {
      el.questions.push({
        q: "Nueva pregunta sobre nosotros...",
        options: ["Opción A", "Opción B", "Opción C", "Opción D"],
        correctIndex: -1,
        feedback: "¡Me encanta esa respuesta! 💖",
      });
      this.renderBoard();
      this.renderRightPanel();
      this.markDirty(true);
    });
    this.rightMount.querySelectorAll("[data-del-qi]").forEach((btn) => {
      btn.addEventListener("click", () => {
        el.questions.splice(Number(btn.dataset.delQi), 1);
        this.renderBoard();
        this.renderRightPanel();
        this.markDirty(true);
      });
    });
    this.rightMount.querySelectorAll("[data-q-text]").forEach((inp) => {
      inp.addEventListener("input", (e) => {
        const qi = Number(inp.dataset.qText);
        if (el.questions[qi]) el.questions[qi].q = e.target.value;
        this.renderBoard();
        this.markDirty(false);
      });
      inp.addEventListener("change", () => this.markDirty(true));
    });
    this.rightMount.querySelectorAll("[data-q-opt]").forEach((inp) => {
      inp.addEventListener("input", (e) => {
        const [qi, oi] = inp.dataset.qOpt.split(":").map(Number);
        if (el.questions[qi]) {
          if (!Array.isArray(el.questions[qi].options)) el.questions[qi].options = ["", "", "", ""];
          el.questions[qi].options[oi] = e.target.value;
        }
        this.renderBoard();
        this.markDirty(false);
      });
      inp.addEventListener("change", () => this.markDirty(true));
    });
    this.rightMount.querySelectorAll("[data-q-correct]").forEach((sel) => {
      sel.addEventListener("change", (e) => {
        const qi = Number(sel.dataset.qCorrect);
        if (el.questions[qi]) el.questions[qi].correctIndex = Number(e.target.value);
        this.renderBoard();
        this.markDirty(true);
      });
    });
    this.rightMount.querySelectorAll("[data-q-fb]").forEach((inp) => {
      inp.addEventListener("input", (e) => {
        const qi = Number(inp.dataset.qFb);
        if (el.questions[qi]) el.questions[qi].feedback = e.target.value;
        this.markDirty(false);
      });
      inp.addEventListener("change", () => this.markDirty(true));
    });

    // Puzzle 3D bindings
    bind("#prop-puzzle-upload", "change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const uploaded = await this.onUploadFile(file, "image");
      if (uploaded) {
        el.src = uploaded.url;
        this.renderBoard();
        this.renderRightPanel();
        this.markDirty(true);
      }
    });
    bind("#prop-puzzle-title", "input", (e) => {
      el.title = e.target.value;
      this.renderBoard();
      this.markDirty(false);
    });
    bind("#prop-puzzle-grid", "change", (e) => {
      el.gridSize = Number(e.target.value);
      this.renderBoard();
      this.markDirty(true);
    });
    bind("#prop-puzzle-mode", "change", (e) => {
      el.mode = e.target.value;
      this.renderBoard();
      this.markDirty(true);
    });
    bind("#prop-puzzle-msg", "input", (e) => {
      el.revealMessage = e.target.value;
      this.markDirty(false);
    });
    bind("#prop-puzzle-msg", "change", () => this.markDirty(true));

    // Button 3D Liquid Glass bindings
    bind("#prop-btn3d-test", "click", () => openMiniCardPopup(el));
    bind("#prop-btn3d-label", "input", (e) => {
      el.label = e.target.value;
      this.renderBoard();
      this.markDirty(false);
    });
    bind("#prop-btn3d-label", "change", () => this.markDirty(true));
    bind("#prop-btn3d-style", "change", (e) => {
      el.buttonStyle = e.target.value;
      if (el.buttonStyle === "white-pearl") el.textColor = "#111114";
      else if (el.textColor === "#111114") el.textColor = "#ffffff";
      this.renderBoard();
      this.renderRightPanel();
      this.markDirty(true);
    });
    bind("#prop-btn3d-icon", "change", (e) => {
      el.chromeIcon = e.target.value;
      this.renderBoard();
      this.markDirty(true);
    });
    const btn3dTxtRgb = this.rightMount.querySelector("#prop-btn3d-txtcol-rgb");
    if (btn3dTxtRgb) {
      btn3dTxtRgb.addEventListener("click", () => {
        openRgbPicker({
          anchorEl: btn3dTxtRgb,
          initialColor: el.textColor || "#ffffff",
          title: "RGB · Texto del botón 3D",
          onChange: (css) => {
            el.textColor = css;
            updateRgbTriggerVisual(btn3dTxtRgb, css);
            this.renderBoard();
            this.markDirty(false);
          },
          onCommit: () => this.markDirty(true),
        });
      });
    }
    bind("#prop-btn3d-cardtheme", "change", (e) => {
      el.cardTheme = e.target.value;
      this.markDirty(true);
    });
    bind("#prop-btn3d-badge", "input", (e) => { el.cardBadge = e.target.value; this.markDirty(false); });
    bind("#prop-btn3d-title", "input", (e) => { el.cardTitle = e.target.value; this.markDirty(false); });
    bind("#prop-btn3d-msg", "input", (e) => { el.cardMessage = e.target.value; this.markDirty(false); });
    bind("#prop-btn3d-sign", "input", (e) => { el.cardSignature = e.target.value; this.markDirty(false); });
    bind("#prop-btn3d-img", "change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const uploaded = await this.onUploadFile(file, "image");
      if (uploaded) {
        el.cardImage = uploaded.url;
        this.renderRightPanel();
        this.markDirty(true);
      }
    });
    bind("#prop-btn3d-img-clear", "click", () => {
      el.cardImage = "";
      this.renderRightPanel();
      this.markDirty(true);
    });
    bind("#prop-btn3d-gif-pick", "click", () => {
      openGifPickerModal({
        title: "GIF para la Cartita 3D",
        toast: this.toast,
        onSelect: (gif) => {
          el.cardImage = gif.url;
          this.renderRightPanel();
          this.markDirty(true);
          this.toast("GIF añadido a la cartita 3D ✨");
        },
      });
    });

    // Heart 3D Chrome Card bindings
    bind("#prop-heart3d-flip", "click", () => {
      el._previewBack = !el._previewBack;
      this.renderBoard();
      this.renderRightPanel();
    });
    bind("#prop-heart3d-shape", "change", (e) => {
      el.chromeShape = e.target.value;
      this.renderBoard();
      this.markDirty(true);
    });
    bind("#prop-heart3d-theme", "change", (e) => {
      el.cardTheme = e.target.value;
      this.renderBoard();
      this.markDirty(true);
    });
    bind("#prop-heart3d-badge", "input", (e) => { el.badge = e.target.value; this.renderBoard(); this.markDirty(false); });
    bind("#prop-heart3d-ftitle", "input", (e) => { el.frontTitle = e.target.value; this.renderBoard(); this.markDirty(false); });
    bind("#prop-heart3d-fhint", "input", (e) => { el.frontHint = e.target.value; this.renderBoard(); this.markDirty(false); });
    bind("#prop-heart3d-btitle", "input", (e) => { el.backTitle = e.target.value; this.renderBoard(); this.markDirty(false); });
    bind("#prop-heart3d-bmsg", "input", (e) => { el.backMessage = e.target.value; this.renderBoard(); this.markDirty(false); });
    bind("#prop-heart3d-bsign", "input", (e) => { el.backSignature = e.target.value; this.renderBoard(); this.markDirty(false); });
    bind("#prop-heart3d-bimg", "change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const uploaded = await this.onUploadFile(file, "image");
      if (uploaded) {
        el.backImage = uploaded.url;
        this.renderBoard();
        this.renderRightPanel();
        this.markDirty(true);
      }
    });
    bind("#prop-heart3d-bimg-clear", "click", () => {
      el.backImage = "";
      this.renderBoard();
      this.renderRightPanel();
      this.markDirty(true);
    });
    bind("#prop-heart3d-gif-pick", "click", () => {
      openGifPickerModal({
        title: "GIF para el reverso de la Carta 3D",
        toast: this.toast,
        onSelect: (gif) => {
          el.backImage = gif.url;
          this.renderBoard();
          this.renderRightPanel();
          this.markDirty(true);
          this.toast("GIF añadido al reverso 3D ✨");
        },
      });
    });

    // Sticker (Chrome SVG & Emoji)
    this.rightMount.querySelectorAll("[data-pick-chrome]").forEach((b) => {
      b.addEventListener("click", () => {
        el.chromeShape = b.dataset.pickChrome;
        el.sticker = "";
        this.renderBoard();
        this.renderRightPanel();
        this.markDirty(true);
      });
    });
    this.rightMount.querySelectorAll("[data-pick-st]").forEach((b) => {
      b.addEventListener("click", () => {
        el.sticker = b.dataset.pickSt;
        el.chromeShape = "";
        this.renderBoard();
        this.renderRightPanel();
        this.markDirty(true);
      });
    });

    // Shape
    bind("#prop-shape-kind", "change", (e) => {
      el.shapeKind = e.target.value;
      this.renderBoard();
      this.markDirty();
    });
    bind("#prop-shape-fill", "input", (e) => {
      el.fill = e.target.value;
      this.renderBoard();
      this.markDirty(false);
    });
    bind("#prop-shape-border", "input", (e) => {
      el.borderColor = e.target.value;
      this.renderBoard();
      this.markDirty(false);
    });
  }

  renderCanvasAndDoorInspector() {
    const c = this.canvas;
    const d = this.day.door;

    this.rightMount.innerHTML = `
      <div class="studio-pane-scroll">
        <h4 class="section-title">Fondo del Lienzo (Día ${this.day.day_number})</h4>
        <div class="field">
          <label>Degradados rápidos</label>
          <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:6px">
            ${CANVAS_BG_PRESETS.map(
              (p, i) =>
                `<button type="button" data-bg-preset="${i}" title="${escapeHtml(
                  p.name
                )}" style="height:34px; border-radius:9px; border:1px solid rgba(255,255,255,0.22); cursor:pointer; background:${
                  p.value
                }"></button>`
            ).join("")}
          </div>
        </div>
        <div class="field">
          <label>Color sólido (RGB)</label>
          ${rgbTriggerHtml("cv-bg-color-rgb", c.bgColor || "#ffffff", "#ffffff")}
        </div>
        <div class="field">
          <label>Fondo del día (Imagen, GIF o Video)</label>
          <div style="display:flex; gap:6px; margin-bottom:6px">
            <label class="btn btn-primary btn-sm" style="flex:1; cursor:pointer">
              🖼️ / 🎬 Subir Imagen, GIF o Video
              <input type="file" id="cv-bg-media" accept="image/*,.gif,video/*" style="display:none" />
            </label>
            ${
              c.bgImage || c.bgVideo
                ? `<button type="button" class="btn btn-danger btn-sm" id="cv-bg-img-clear">×</button>`
                : ""
            }
          </div>
          <button type="button" class="btn btn-glass btn-sm" id="cv-bg-gif-pick" style="width:100%">
            🎞️ Elegir GIF de GIPHY / KLIPY como fondo
          </button>
          ${
            c.bgVideo
              ? `<small style="color:#e11d48">✓ Video de fondo activo</small>`
              : c.bgImage
              ? `<small style="color:#111114">✓ Imagen / GIF de fondo activo</small>`
              : ""
          }
        </div>
        <div class="field">
          <label>Textura / Patrón</label>
          <select class="select" id="cv-pattern">
            <option value="none" ${c.pattern === "none" ? "selected" : ""}>Ninguno</option>
            <option value="stars" ${c.pattern === "stars" ? "selected" : ""}>Estrellitas doradas</option>
            <option value="dots" ${c.pattern === "dots" ? "selected" : ""}>Papel punteado</option>
            <option value="grid" ${c.pattern === "grid" ? "selected" : ""}>Cuadrícula suave</option>
          </select>
        </div>
        <div class="field">
          <label>Altura del lienzo (${c.height || 560}px)</label>
          <input type="range" min="460" max="820" step="20" value="${c.height || 560}" id="cv-height" />
        </div>

        <hr style="border:none; border-top:1px solid var(--border-subtle); margin:18px 0" />

        <h4 class="section-title">Portada de la Puerta #${this.day.day_number}</h4>
        <div class="field">
          <label>Subtítulo de la puerta</label>
          <input class="input" id="door-sub" value="${escapeHtml(d.subtitle || "")}" placeholder="Toca para abrir..." />
        </div>
        <div class="field">
          <label>Emoji / Ícono</label>
          <input class="input" id="door-icon" value="${escapeHtml(d.icon || "💌")}" maxlength="6" />
        </div>
        <div class="field">
          <label>Foto / GIF de portada en la puerta (opcional)</label>
          <div style="display:flex; gap:6px">
            <label class="btn btn-glass btn-sm" style="flex:1; cursor:pointer">
              📸 Subir
              <input type="file" id="door-cover-upload" accept="image/*,.gif" style="display:none" />
            </label>
            <button type="button" class="btn btn-glass btn-sm" id="door-cover-gif-pick" style="flex:1">
              🎞️ GIPHY/KLIPY
            </button>
            ${d.coverImage ? `<button type="button" class="btn btn-danger btn-sm" id="door-cover-clear">×</button>` : ""}
          </div>
        </div>

        ${
          this.day.interactions && Object.keys(this.day.interactions).length
            ? `
          <hr style="border:none; border-top:1px solid var(--ui-border); margin:16px 0" />
          <h4 class="section-title">Resultados de Juegos 💖</h4>
          ${Object.values(this.day.interactions)
            .map((it) =>
              it.type === "quiz"
                ? `<div style="padding:10px 12px; border-radius:12px; background:#fff1f5; border:1px solid #fecdd3; margin-bottom:8px; font-size:0.8rem">
                    <strong>💘 ${escapeHtml(it.title || "Quiz")}</strong><br/>
                    Puntaje: <strong>${it.score} / ${it.total}</strong>
                  </div>`
                : `<div style="padding:10px 12px; border-radius:12px; background:#f5f3ff; border:1px solid #ddd6fe; margin-bottom:8px; font-size:0.8rem">
                    <strong>🧩 ${escapeHtml(it.title || "Puzzle 3D")}</strong><br/>
                    ¡Completado en <strong>${it.moves || 0} movimientos</strong>!
                  </div>`
            )
            .join("")}
        `
            : ""
        }

        ${
          this.day.reaction
            ? `
          <hr style="border:none; border-top:1px solid var(--border-subtle); margin:18px 0" />
          <h4 class="section-title">Reacción de tu novia 💖</h4>
          <div style="padding:12px; border-radius:14px; background:rgba(229,140,168,0.12); border:1px solid rgba(229,140,168,0.35)">
            <div style="font-size:1.4rem; margin-bottom:4px">${escapeHtml(this.day.reaction.emoji)}</div>
            <div style="font-size:0.84rem; color:var(--text-primary)">${escapeHtml(
              this.day.reaction.note || "(Sin texto)"
            )}</div>
          </div>
        `
            : ""
        }
      </div>
    `;

    this.rightMount.querySelectorAll("[data-bg-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = CANVAS_BG_PRESETS[Number(btn.dataset.bgPreset)];
        c.bgType = "gradient";
        c.bgGradient = preset.value;
        this.renderBoard();
        this.markDirty();
      });
    });

    const cvBgRgbBtn = this.rightMount.querySelector("#cv-bg-color-rgb");
    cvBgRgbBtn?.addEventListener("click", () => {
      openRgbPicker({
        anchorEl: cvBgRgbBtn,
        initialColor: c.bgColor || "#ffffff",
        title: "RGB · Color fondo del día",
        onChange: (css) => {
          c.bgType = "solid";
          c.bgColor = css;
          updateRgbTriggerVisual(cvBgRgbBtn, css);
          this.renderBoard();
          this.markDirty(false);
        },
        onCommit: () => this.markDirty(true),
      });
    });

    this.rightMount.querySelector("#cv-bg-media")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const isVid = (file.type || "").startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
      const uploaded = await this.onUploadFile(file, isVid ? "video" : "image");
      if (uploaded) {
        if (isVid) {
          c.bgType = "video";
          c.bgVideo = uploaded.url;
          c.bgImage = "";
        } else {
          c.bgType = "image";
          c.bgImage = uploaded.url;
          c.bgVideo = "";
        }
        this.renderBoard();
        this.renderRightPanel();
        this.markDirty();
      }
    });

    this.rightMount.querySelector("#cv-bg-img-clear")?.addEventListener("click", () => {
      c.bgImage = "";
      c.bgVideo = "";
      c.bgType = "gradient";
      this.renderBoard();
      this.renderRightPanel();
      this.markDirty();
    });

    this.rightMount.querySelector("#cv-bg-gif-pick")?.addEventListener("click", () => {
      openGifPickerModal({
        title: "Elegir GIF de Fondo · GIPHY / KLIPY",
        toast: this.toast,
        onSelect: (gif) => {
          c.bgType = "image";
          c.bgImage = gif.url;
          c.bgVideo = "";
          this.renderBoard();
          this.renderRightPanel();
          this.markDirty();
          this.toast("GIF aplicado como fondo del día ✨");
        },
      });
    });

    this.rightMount.querySelector("#cv-pattern")?.addEventListener("change", (e) => {
      c.pattern = e.target.value;
      this.renderBoard();
      this.markDirty();
    });

    this.rightMount.querySelector("#cv-height")?.addEventListener("input", (e) => {
      c.height = Number(e.target.value);
      this.renderBoard();
      this.markDirty(false);
    });

    this.rightMount.querySelector("#door-sub")?.addEventListener("input", (e) => {
      d.subtitle = e.target.value;
      this.markDirty(false);
    });
    this.rightMount.querySelector("#door-icon")?.addEventListener("input", (e) => {
      d.icon = e.target.value;
      this.markDirty(false);
    });
    this.rightMount.querySelector("#door-cover-upload")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const uploaded = await this.onUploadFile(file, "image");
      if (uploaded) {
        d.coverImage = uploaded.url;
        this.renderRightPanel();
        this.markDirty();
      }
    });
    this.rightMount.querySelector("#door-cover-clear")?.addEventListener("click", () => {
      d.coverImage = "";
      this.renderRightPanel();
      this.markDirty();
    });
    this.rightMount.querySelector("#door-cover-gif-pick")?.addEventListener("click", () => {
      openGifPickerModal({
        title: "GIF para la Puerta del Día",
        toast: this.toast,
        onSelect: (gif) => {
          d.coverImage = gif.url;
          this.renderRightPanel();
          this.markDirty();
          this.toast("GIF aplicado a la portada de la puerta ✨");
        },
      });
    });
  }
}
