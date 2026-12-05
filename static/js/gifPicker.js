/**
 * GIPHY & KLIPY GIF / Sticker Explorer (Inline Panel + Reusable Picker Modal).
 * Works immediately out of the box with curated romantic/Christmas GIFs + direct GIPHY/KLIPY link paste,
 * and unlocks unlimited live search + trending + stickers when GIPHY or KLIPY API keys are configured
 * (either via Render env vars GIPHY_API_KEY / KLIPY_API_KEY or saved locally by the user).
 */

import { api } from "./api.js?v=2.6.0";

const LS_GIPHY_KEY = "ihgl_giphy_api_key";
const LS_KLIPY_KEY = "ihgl_klipy_api_key";

const QUICK_TAGS = [
  { label: "💖 Amor", q: "love hearts" },
  { label: "🎄 Navidad", q: "christmas snow" },
  { label: "🐱 Gatitos", q: "cute cat love" },
  { label: "💋 Besos", q: "kiss couple" },
  { label: "🤗 Abrazos", q: "cute hug" },
  { label: "✨ Brillos", q: "sparkle aesthetic" },
  { label: "🎁 Regalos", q: "gift surprise" },
  { label: "🌹 Rosas", q: "rose love" },
];

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function getSavedGifKeys() {
  try {
    return {
      giphyKey: (localStorage.getItem(LS_GIPHY_KEY) || "").trim(),
      klipyKey: (localStorage.getItem(LS_KLIPY_KEY) || "").trim(),
    };
  } catch {
    return { giphyKey: "", klipyKey: "" };
  }
}

export function saveGifKeys({ giphyKey, klipyKey }) {
  try {
    if (giphyKey !== undefined) {
      const v = giphyKey.trim();
      if (v) localStorage.setItem(LS_GIPHY_KEY, v);
      else localStorage.removeItem(LS_GIPHY_KEY);
    }
    if (klipyKey !== undefined) {
      const v = klipyKey.trim();
      if (v) localStorage.setItem(LS_KLIPY_KEY, v);
      else localStorage.removeItem(LS_KLIPY_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

let _cachedServerStatus = null;
async function getServerGifStatus() {
  if (_cachedServerStatus) return _cachedServerStatus;
  try {
    _cachedServerStatus = await api.gifsStatus();
  } catch {
    _cachedServerStatus = { giphyConfigured: false, klipyConfigured: false };
  }
  return _cachedServerStatus;
}

/**
 * Mount the full GIPHY & KLIPY browser into any container (sidebar tab or modal).
 *
 * @param {HTMLElement} container
 * @param {Object} opts
 * @param {Function} opts.onPick - called with gif item { url, previewUrl, title, provider, width, height }
 * @param {Function} [opts.onSetAsBackground] - optional secondary action to apply GIF as canvas background
 * @param {Function} [opts.toast] - optional toast callback
 * @param {boolean} [opts.compact] - true when inside narrow left sidebar
 */
export function mountGifBrowser(container, { onPick, onSetAsBackground = null, toast = null, compact = true } = {}) {
  const state = {
    q: "",
    provider: "all", // all | giphy | klipy
    kind: "gifs", // gifs | stickers
    page: 1,
    items: [],
    hasMore: false,
    mode: "curated",
    loading: false,
    showKeys: false,
    showLinkBar: false,
    serverStatus: { giphyConfigured: false, klipyConfigured: false },
    warnings: [],
  };

  let searchTimer = null;
  let reqSeq = 0;

  container.innerHTML = `
    <div class="gif-browser ${compact ? "is-compact" : "is-modal"}">
      <div class="gif-search-row">
        <input class="input gif-search-input" id="gif-q" placeholder="Buscar GIFs en GIPHY / KLIPY..." autocomplete="off" />
        <button type="button" class="btn btn-primary btn-sm gif-search-go" id="gif-go" title="Buscar">🔍</button>
      </div>

      <div class="gif-controls-bar">
        <div class="gif-seg-group" id="gif-provider-seg">
          <button type="button" class="gif-seg-btn active" data-prov="all">Todos</button>
          <button type="button" class="gif-seg-btn" data-prov="giphy">GIPHY</button>
          <button type="button" class="gif-seg-btn" data-prov="klipy">KLIPY</button>
        </div>
        <div class="gif-seg-group" id="gif-kind-seg">
          <button type="button" class="gif-seg-btn active" data-kind="gifs">GIFs</button>
          <button type="button" class="gif-seg-btn" data-kind="stickers">Stickers</button>
        </div>
      </div>

      <div class="gif-quick-tags" id="gif-quick-tags">
        ${QUICK_TAGS.map(
          (t) => `<button type="button" class="gif-tag-chip" data-tag="${escapeHtml(t.q)}">${t.label}</button>`
        ).join("")}
      </div>

      <div class="gif-utility-row">
        <button type="button" class="gif-util-btn" id="gif-toggle-link">🔗 Pegar link GIPHY / KLIPY</button>
        <button type="button" class="gif-util-btn" id="gif-toggle-keys">🔑 API Keys</button>
      </div>

      <div class="gif-collapsible" id="gif-link-box" style="display:none">
        <div style="display:flex; gap:6px">
          <input class="input" id="gif-paste-url" placeholder="https://giphy.com/gifs/... o klipy.com/..." style="font-size:0.78rem; padding:7px 10px" />
          <button type="button" class="btn btn-primary btn-sm" id="gif-paste-add">Usar</button>
        </div>
        <small style="display:block; margin-top:5px; color:var(--ui-muted); font-size:0.7rem">
          Pega cualquier enlace de GIPHY, KLIPY o URL directa <code>.gif</code> / <code>.webp</code>.
        </small>
      </div>

      <div class="gif-collapsible" id="gif-keys-box" style="display:none">
        <div class="gif-keys-hint" id="gif-keys-status"></div>
        <div class="field" style="margin-bottom:8px">
          <label style="font-size:0.7rem">KLIPY API Key (<a href="https://partner.klipy.com" target="_blank" rel="noopener noreferrer" style="color:#e11d48">Gratis en partner.klipy.com ↗</a>)</label>
          <input class="input" type="password" id="gif-klipy-key" placeholder="Pega tu KLIPY App Key..." style="font-size:0.78rem; padding:7px 10px" />
        </div>
        <div class="field" style="margin-bottom:8px">
          <label style="font-size:0.7rem">GIPHY API Key (<a href="https://developers.giphy.com" target="_blank" rel="noopener noreferrer" style="color:#e11d48">Gratis en developers.giphy.com ↗</a>)</label>
          <input class="input" type="password" id="gif-giphy-key" placeholder="Pega tu GIPHY API Key..." style="font-size:0.78rem; padding:7px 10px" />
        </div>
        <div style="display:flex; gap:6px">
          <button type="button" class="btn btn-primary btn-sm" id="gif-keys-save" style="flex:1">💾 Guardar y activar búsqueda en vivo</button>
          <button type="button" class="btn btn-glass btn-sm" id="gif-keys-clear" title="Borrar keys guardadas">Limpiar</button>
        </div>
      </div>

      <div class="gif-mode-banner" id="gif-mode-banner" style="display:none"></div>

      <div class="gif-results-grid" id="gif-results-grid">
        <div class="gif-empty-state">Cargando GIFs...</div>
      </div>

      <div class="gif-footer-bar">
        <button type="button" class="btn btn-glass btn-sm" id="gif-load-more" style="display:none; width:100%; margin-bottom:8px">
          Cargar más GIFs
        </button>
        <div class="gif-attribution">Powered by <strong>GIPHY</strong> &amp; <strong>KLIPY</strong></div>
      </div>
    </div>
  `;

  const qInput = container.querySelector("#gif-q");
  const grid = container.querySelector("#gif-results-grid");
  const banner = container.querySelector("#gif-mode-banner");
  const loadMoreBtn = container.querySelector("#gif-load-more");
  const linkBox = container.querySelector("#gif-link-box");
  const keysBox = container.querySelector("#gif-keys-box");
  const klipyInput = container.querySelector("#gif-klipy-key");
  const giphyInput = container.querySelector("#gif-giphy-key");
  const keysStatus = container.querySelector("#gif-keys-status");
  const toggleKeysBtn = container.querySelector("#gif-toggle-keys");

  const saved = getSavedGifKeys();
  klipyInput.value = saved.klipyKey;
  giphyInput.value = saved.giphyKey;

  const updateKeyBadges = () => {
    const k = getSavedGifKeys();
    const giphyOk = Boolean(k.giphyKey || state.serverStatus.giphyConfigured);
    const klipyOk = Boolean(k.klipyKey || state.serverStatus.klipyConfigured);
    const anyLive = giphyOk || klipyOk;

    toggleKeysBtn.innerHTML = anyLive
      ? `🟢 ${[giphyOk ? "GIPHY" : "", klipyOk ? "KLIPY" : ""].filter(Boolean).join(" + ")}`
      : "🔑 Conectar API Keys";

    if (keysStatus) {
      const parts = [];
      if (state.serverStatus.klipyConfigured) parts.push("KLIPY activo en servidor");
      else if (k.klipyKey) parts.push("KLIPY conectado");
      if (state.serverStatus.giphyConfigured) parts.push("GIPHY activo en servidor");
      else if (k.giphyKey) parts.push("GIPHY conectado");
      keysStatus.innerHTML = parts.length
        ? `<span style="color:#16a34a; font-weight:700">✓ ${parts.join(" · ")}</span>`
        : `<span style="color:var(--ui-muted)">Sin API Key aún: se muestra la colección rápida + pegado de links. Conecta tu key gratis para buscar millones de GIFs y Stickers.</span>`;
    }
  };

  const renderGrid = () => {
    if (state.loading && state.items.length === 0) {
      grid.innerHTML = `<div class="gif-empty-state">✨ Buscando GIFs...</div>`;
      loadMoreBtn.style.display = "none";
      return;
    }
    if (!state.items.length) {
      grid.innerHTML = `
        <div class="gif-empty-state">
          No se encontraron GIFs para "<strong>${escapeHtml(state.q)}</strong>".
          ${
            state.mode === "curated"
              ? `<br/><span style="font-size:0.74rem; color:var(--ui-muted)">Conecta tu API Key gratis de KLIPY o GIPHY arriba, o pega un link directo.</span>`
              : ""
          }
        </div>`;
      loadMoreBtn.style.display = "none";
      return;
    }

    grid.innerHTML = "";
    state.items.forEach((item) => {
      const card = document.createElement("div");
      card.className = "gif-card";
      card.title = `${item.title || "GIF"} · Clic para insertar`;
      card.innerHTML = `
        <img src="${escapeHtml(item.previewUrl || item.url)}" alt="${escapeHtml(item.title || "GIF")}" loading="lazy" />
        <span class="gif-prov-badge ${item.provider === "klipy" ? "is-klipy" : "is-giphy"}">
          ${item.provider === "klipy" ? "KLIPY" : "GIPHY"}
        </span>
        ${
          onSetAsBackground
            ? `<button type="button" class="gif-bg-quick-btn" title="Usar como fondo animado del día">🖼️ Fondo</button>`
            : ""
        }
      `;
      card.addEventListener("click", (e) => {
        if (e.target.closest(".gif-bg-quick-btn")) return;
        if (onPick) onPick({ ...item, kind: state.kind });
      });
      const bgBtn = card.querySelector(".gif-bg-quick-btn");
      if (bgBtn && onSetAsBackground) {
        bgBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          onSetAsBackground(item);
        });
      }
      grid.appendChild(card);
    });

    loadMoreBtn.style.display = state.hasMore ? "block" : "none";
    loadMoreBtn.disabled = state.loading;
    loadMoreBtn.textContent = state.loading ? "Cargando..." : "Cargar más GIFs";
  };

  const runSearch = async ({ reset = true } = {}) => {
    const seq = ++reqSeq;
    if (reset) {
      state.page = 1;
      state.items = [];
    }
    state.loading = true;
    renderGrid();

    const keys = getSavedGifKeys();
    try {
      const res = await api.searchGifs({
        q: state.q,
        provider: state.provider,
        kind: state.kind,
        page: state.page,
        limit: compact ? 16 : 24,
        giphyKey: keys.giphyKey,
        klipyKey: keys.klipyKey,
      });
      if (seq !== reqSeq) return;
      state.mode = res.mode || "curated";
      state.hasMore = Boolean(res.hasMore);
      state.warnings = res.warnings || [];
      if (reset) state.items = res.items || [];
      else state.items = [...state.items, ...(res.items || [])];

      if (state.mode === "curated") {
        banner.style.display = "flex";
        banner.innerHTML = `
          <span>✨ <strong>Galería rápida</strong> · Conecta <strong>KLIPY</strong> o <strong>GIPHY</strong> para búsqueda ilimitada.</span>
          <button type="button" class="gif-banner-btn" id="gif-open-keys-inline">Conectar</button>
        `;
        banner.querySelector("#gif-open-keys-inline")?.addEventListener("click", () => {
          state.showKeys = true;
          keysBox.style.display = "block";
          klipyInput.focus();
        });
      } else if (state.warnings.length) {
        banner.style.display = "flex";
        banner.innerHTML = `<span>⚠️ ${escapeHtml(state.warnings.join(" · "))}</span>`;
      } else {
        banner.style.display = "none";
      }
    } catch (err) {
      if (seq !== reqSeq) return;
      banner.style.display = "flex";
      banner.innerHTML = `<span>⚠️ ${escapeHtml(err.message || "Error al buscar GIFs")}</span>`;
    } finally {
      if (seq === reqSeq) {
        state.loading = false;
        renderGrid();
      }
    }
  };

  // Search events
  qInput.addEventListener("input", () => {
    state.q = qInput.value.trim();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => runSearch({ reset: true }), 360);
  });
  qInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      clearTimeout(searchTimer);
      state.q = qInput.value.trim();
      runSearch({ reset: true });
    }
  });
  container.querySelector("#gif-go").addEventListener("click", () => {
    clearTimeout(searchTimer);
    state.q = qInput.value.trim();
    runSearch({ reset: true });
  });

  // Provider toggle
  container.querySelectorAll("#gif-provider-seg .gif-seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      container.querySelectorAll("#gif-provider-seg .gif-seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.provider = btn.dataset.prov;
      runSearch({ reset: true });
    });
  });

  // Kind toggle (GIFs / Stickers)
  container.querySelectorAll("#gif-kind-seg .gif-seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      container.querySelectorAll("#gif-kind-seg .gif-seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.kind = btn.dataset.kind;
      runSearch({ reset: true });
    });
  });

  // Quick tag chips
  container.querySelectorAll(".gif-tag-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      qInput.value = chip.dataset.tag;
      state.q = chip.dataset.tag;
      runSearch({ reset: true });
    });
  });

  // Collapsible link paster
  container.querySelector("#gif-toggle-link").addEventListener("click", () => {
    state.showLinkBar = !state.showLinkBar;
    linkBox.style.display = state.showLinkBar ? "block" : "none";
    if (state.showLinkBar) container.querySelector("#gif-paste-url")?.focus();
  });

  const handlePasteUrl = async () => {
    const urlInput = container.querySelector("#gif-paste-url");
    const btn = container.querySelector("#gif-paste-add");
    const raw = (urlInput.value || "").trim();
    if (!raw) return;
    btn.disabled = true;
    btn.textContent = "...";
    try {
      const resolved = await api.resolveGifUrl(raw);
      urlInput.value = "";
      if (onPick) onPick(resolved);
      if (toast) toast("GIF enlazado añadido ✨");
    } catch (err) {
      if (toast) toast(err.message || "Enlace de GIF inválido", "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Usar";
    }
  };

  container.querySelector("#gif-paste-add").addEventListener("click", handlePasteUrl);
  container.querySelector("#gif-paste-url").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handlePasteUrl();
    }
  });

  // Collapsible API Keys panel
  toggleKeysBtn.addEventListener("click", () => {
    state.showKeys = !state.showKeys;
    keysBox.style.display = state.showKeys ? "block" : "none";
  });

  container.querySelector("#gif-keys-save").addEventListener("click", () => {
    saveGifKeys({
      klipyKey: klipyInput.value,
      giphyKey: giphyInput.value,
    });
    updateKeyBadges();
    state.showKeys = false;
    keysBox.style.display = "none";
    if (toast) toast("API Keys de GIFs guardadas ✨");
    runSearch({ reset: true });
  });

  container.querySelector("#gif-keys-clear").addEventListener("click", () => {
    klipyInput.value = "";
    giphyInput.value = "";
    saveGifKeys({ klipyKey: "", giphyKey: "" });
    updateKeyBadges();
    if (toast) toast("API Keys locales borradas");
    runSearch({ reset: true });
  });

  loadMoreBtn.addEventListener("click", () => {
    if (state.loading || !state.hasMore) return;
    state.page += 1;
    runSearch({ reset: false });
  });

  // Initialize status + initial trending/curated load
  getServerGifStatus().then((st) => {
    state.serverStatus = st;
    updateKeyBadges();
    runSearch({ reset: true });
  });
}

/**
 * Open a sleek floating modal to pick a GIF / Sticker from GIPHY or KLIPY
 * (used for Canvas Background, Photo/GIF element, 3D Mini-Card, 3D Heart Back, Door Cover).
 */
export function openGifPickerModal({ title = "Elegir GIF · GIPHY / KLIPY", onSelect, toast = null } = {}) {
  document.querySelector(".gif-picker-backdrop")?.remove();

  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop gif-picker-backdrop";
  backdrop.innerHTML = `
    <div class="modal-card gif-picker-modal">
      <div class="gif-picker-modal-head">
        <div>
          <h3 style="margin:0; font-size:1.1rem; font-family:var(--font-display)">🎞️ ${escapeHtml(title)}</h3>
          <p style="margin:2px 0 0; font-size:0.76rem; color:var(--ui-muted)">
            Se inserta directo por enlace rápido sin ocupar espacio ni sobrecargar el servidor.
          </p>
        </div>
        <button type="button" class="btn btn-glass btn-sm" id="gif-modal-close">✕</button>
      </div>
      <div id="gif-modal-body" style="margin-top:12px"></div>
    </div>
  `;

  const close = () => {
    backdrop.remove();
    window.removeEventListener("keydown", onEsc);
  };
  const onEsc = (e) => {
    if (e.key === "Escape") close();
  };
  window.addEventListener("keydown", onEsc);

  backdrop.querySelector("#gif-modal-close").addEventListener("click", close);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });

  document.body.appendChild(backdrop);

  mountGifBrowser(backdrop.querySelector("#gif-modal-body"), {
    compact: false,
    toast,
    onPick: (gif) => {
      if (onSelect) onSelect(gif);
      close();
    },
  });
}
