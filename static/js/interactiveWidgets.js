/**
 * Interactive 3D Canvas Widgets for ihavegotlove:
 * 1. Customizable Couple Quiz (multi-question, 3D card transitions, romantic feedback, score persistence)
 * 2. Interactive 3D Photo Puzzle (2x2, 3x3, 4x4 swap & sliding modes, 3D tile flips, peek hint, reveal reward)
 */

import { getParticles } from "./particles.js?v=2.6.0";
import { isLightHex } from "./themes.js?v=2.6.0";
import { getChromeSvg } from "./chrome3d.js?v=2.6.0";

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ==========================================================================
   1. Customizable Couple Quiz Widget
   ========================================================================== */

export function defaultQuizQuestions() {
  return [
    {
      q: "¿Qué es lo que más amo de ti?",
      options: ["Tu sonrisa", "Tu forma de abrazarme", "Tu risa contagiosa", "¡Absolutamente todo!"],
      correctIndex: 3, // -1 means "any answer is right"
      feedback: "¡Exacto! Cada pequeño detalle tuyo me enamora más cada día 💖",
    },
    {
      q: "¿Cuál sería nuestra cita ideal hoy?",
      options: ["Noche de pelis y comida rica", "Caminata bajo las estrellas", "Escapada sorpresa", "Cocinar juntos con música"],
      correctIndex: -1,
      feedback: "Cualquier plan contigo siempre es mi favorito ✨",
    },
    {
      q: "¿Cuánto te amo?",
      options: ["Mucho", "Hasta la luna", "Infinito y más allá", "Más de lo que cabe en palabras"],
      correctIndex: -1,
      feedback: "¡Respuesta correcta! Eres lo mejor que me ha pasado ♥",
    },
  ];
}

export function renderQuizElement(el, { editable = false, savedInteraction = null, onInteract = null } = {}) {
  const card = document.createElement("div");
  const accent = el.accent || "#c084fc";
  const bg = el.bgColor || "";
  const inferredTheme =
    el.chromeStyle || (bg && isLightHex(bg) ? "chrome-pearl" : "chrome-obsidian");
  const isPearl = inferredTheme === "chrome-pearl";
  const accentText = isLightHex(accent) ? "#0c0d12" : "#ffffff";

  card.className = `el-quiz-card el-quiz-chrome theme-${inferredTheme}`;
  card.style.setProperty("--quiz-accent", accent);
  card.style.setProperty("--quiz-accent-text", accentText);
  if (bg && el.useCustomBg) {
    card.style.background = bg;
  }

  const questions = Array.isArray(el.questions) && el.questions.length ? el.questions : defaultQuizQuestions();
  const chromeBadgeSvg = getChromeSvg(el.chromeIcon || "chrome-heart", accent);
  const chromeTrophySvg = getChromeSvg(el.chromeIcon || "chrome-heart", accent);

  const chromeShell = () => `
    <span class="chrome-clean-specular" aria-hidden="true"></span>
    <span class="chrome-clean-glow" aria-hidden="true"></span>
  `;

  if (editable) {
    const first = questions[0];
    card.innerHTML = `
      ${chromeShell()}
      <div class="quiz-chrome-inner">
        <div class="quiz-header-row">
          <span class="quiz-pill-chrome">
            <span class="quiz-pill-svg">${chromeBadgeSvg}</span>
            <span>QUIZ DE PAREJA</span>
          </span>
          <span class="quiz-count-chip">${questions.length} pregunta${questions.length === 1 ? "" : "s"}</span>
        </div>
        <div class="quiz-title">${esc(el.title || "¿Cuánto nos conocemos?")}</div>
        <div class="quiz-q-preview">${esc(first?.q || "Escribe tu pregunta en el panel derecho...")}</div>
        <div class="quiz-opts-preview">
          ${(first?.options || [])
            .filter(Boolean)
            .slice(0, 4)
            .map(
              (opt, idx) =>
                `<div class="quiz-opt-chip ${
                  first.correctIndex === idx || first.correctIndex === -1 ? "is-correct-hint" : ""
                }">
                  <span class="quiz-opt-chip-let">${String.fromCharCode(65 + idx)}</span>
                  <span style="overflow:hidden; text-overflow:ellipsis">${esc(opt)}</span>
                </div>`
            )
            .join("")}
        </div>
        <div class="quiz-edit-hint">✦ Edita preguntas, estilo Chrome y respuestas en el panel derecho →</div>
      </div>
    `;
    return card;
  }

  // Interactive Viewer State
  let step = 0;
  let score = 0;
  let answered = false;
  const userAnswers = [];
  let finished = Boolean(savedInteraction?.completed);
  if (finished && typeof savedInteraction.score === "number") {
    score = savedInteraction.score;
  }

  const renderStep = () => {
    if (finished) {
      const pct = Math.round((score / Math.max(1, questions.length)) * 100);
      card.innerHTML = `
        ${chromeShell()}
        <div class="quiz-chrome-inner">
          <div class="quiz-result-stage">
            <div class="quiz-result-chrome-emblem">${chromeTrophySvg}</div>
            <div class="quiz-pill-chrome is-score">
              ✦ Resultado · ${score} / ${questions.length} (${pct}%)
            </div>
            <div class="quiz-title" style="margin-top:6px">${esc(
              el.rewardTitle || "¡Lo hiciste increíble, mi amor!"
            )}</div>
            <div class="quiz-feedback-box" style="display:block">${esc(
              el.rewardMessage || "Gracias por compartir cada recuerdo conmigo. ¡Te amo infinito!"
            )}</div>
            <button type="button" class="quiz-chrome-btn is-ghost quiz-replay-btn" style="margin-top:8px">
              ↺ Volver a jugar
            </button>
          </div>
        </div>
      `;
      card.querySelector(".quiz-replay-btn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        step = 0;
        score = 0;
        answered = false;
        userAnswers.length = 0;
        finished = false;
        renderStep();
      });
      return;
    }

    const q = questions[step] || questions[0];
    const opts = (q.options || []).map((o) => String(o || "").trim()).filter(Boolean);
    const bars = questions
      .map(
        (_, i) =>
          `<span class="quiz-prog-seg ${i < step ? "done" : i === step ? "current" : ""}"></span>`
      )
      .join("");

    card.innerHTML = `
      ${chromeShell()}
      <div class="quiz-chrome-inner">
        <div class="quiz-header-row">
          <span class="quiz-pill-chrome">
            <span class="quiz-pill-svg">${chromeBadgeSvg}</span>
            <span>${esc(el.title || "Quiz de Pareja")}</span>
          </span>
          <div class="quiz-prog-track" aria-label="Progreso">${bars}</div>
        </div>
        <div class="quiz-stage-anim">
          <div class="quiz-q-text">${esc(q.q)}</div>
          <div class="quiz-opts-grid">
            ${opts
              .map(
                (opt, idx) => `
              <button type="button" class="quiz-opt-btn" data-opt-idx="${idx}">
                <span class="quiz-opt-letter">${String.fromCharCode(65 + idx)}</span>
                <span class="quiz-opt-label">${esc(opt)}</span>
              </button>`
              )
              .join("")}
          </div>
          <div class="quiz-feedback-box" id="quiz-fb" style="display:none"></div>
        </div>
        <div class="quiz-footer-row">
          <span class="quiz-step-counter">${String(step + 1).padStart(2, "0")} / ${String(
      questions.length
    ).padStart(2, "0")}</span>
          <button type="button" class="quiz-chrome-btn" id="quiz-next-btn" style="display:none">
            <span>${step + 1 < questions.length ? "Siguiente →" : "Ver resultado ✦"}</span>
          </button>
        </div>
      </div>
    `;

    const fbBox = card.querySelector("#quiz-fb");
    const nextBtn = card.querySelector("#quiz-next-btn");

    card.querySelectorAll(".quiz-opt-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (answered) return;
        answered = true;
        const idx = Number(btn.dataset.optIdx);
        const isRight = q.correctIndex === -1 || q.correctIndex === idx;
        userAnswers.push({ q: q.q, chosen: opts[idx], correct: isRight });

        if (isRight) {
          score++;
          btn.classList.add("correct");
          const rect = btn.getBoundingClientRect();
          getParticles().burstHearts3D(rect.left + rect.width / 2, rect.top + rect.height / 2, 18);
        } else {
          btn.classList.add("wrong");
          const rightBtn = card.querySelector(`[data-opt-idx="${q.correctIndex}"]`);
          if (rightBtn) rightBtn.classList.add("correct");
        }

        if (fbBox) {
          fbBox.style.display = "block";
          fbBox.textContent = q.feedback || (isRight ? "¡Correcto, amor! ✦" : "¡Casi! Pero igual te amo ♥");
        }
        if (nextBtn) nextBtn.style.display = "inline-flex";
      });
    });

    nextBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      answered = false;
      if (step + 1 < questions.length) {
        step++;
        renderStep();
      } else {
        finished = true;
        const rect = card.getBoundingClientRect();
        getParticles().burstHearts3D(rect.left + rect.width / 2, rect.top + rect.height / 2, 34);
        getParticles().burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 36);
        if (onInteract) {
          onInteract(el.id, {
            type: "quiz",
            title: el.title || "Quiz de Pareja",
            score,
            total: questions.length,
            completed: true,
            answers: userAnswers,
          });
        }
        renderStep();
      }
    });
  };

  renderStep();
  return card;
}

/* ==========================================================================
   2. Interactive 3D Photo Puzzle Widget
   ========================================================================== */

function createShuffledOrder(count, mode = "swap") {
  const arr = Array.from({ length: count }, (_, i) => i);
  if (mode === "slide") {
    // Perform valid sliding moves from solved state so it's ALWAYS 100% solvable!
    const n = Math.round(Math.sqrt(count));
    let blank = count - 1;
    let prev = -1;
    const moves = n * n * 14;
    for (let m = 0; m < moves; m++) {
      const r = Math.floor(blank / n);
      const c = blank % n;
      const neighbors = [];
      if (r > 0) neighbors.push((r - 1) * n + c);
      if (r < n - 1) neighbors.push((r + 1) * n + c);
      if (c > 0) neighbors.push(r * n + (c - 1));
      if (c < n - 1) neighbors.push(r * n + (c + 1));
      const filtered = neighbors.filter((x) => x !== prev);
      const pick = filtered[Math.floor(Math.random() * filtered.length)] ?? neighbors[0];
      [arr[blank], arr[pick]] = [arr[pick], arr[blank]];
      prev = blank;
      blank = pick;
    }
    return arr;
  }

  // Swap mode: Fisher-Yates ensuring not already solved
  for (let attempt = 0; attempt < 6; attempt++) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (!arr.every((v, idx) => v === idx)) break;
  }
  return arr;
}

export function renderPuzzleElement(el, { editable = false, savedInteraction = null, onInteract = null } = {}) {
  const wrap = document.createElement("div");
  wrap.className = "el-puzzle-card";
  const grid = Math.max(2, Math.min(4, Number(el.gridSize || 3)));
  const mode = el.mode === "slide" ? "slide" : "swap";
  const accent = el.accent || "#e11d48";
  const accentText = isLightHex(accent) ? "#111114" : "#ffffff";

  wrap.style.setProperty("--pz-accent", accent);
  wrap.style.borderColor = `${accent}44`;

  if (!el.src) {
    wrap.innerHTML = `
      <div class="el-media-placeholder" style="border-radius:16px">
        <span style="font-size:2rem">🧩</span>
        <strong>${esc(el.title || "Puzzle 3D de Foto")}</strong>
        <span>${
          editable
            ? "Sube una foto de tu pareja en el panel derecho para armar el puzzle 3D"
            : "Foto del puzzle"
        }</span>
      </div>
    `;
    return wrap;
  }

  if (editable) {
    wrap.innerHTML = `
      <div class="puzzle-topbar">
        <strong style="font-size:0.82rem">🧩 ${esc(el.title || "Puzzle 3D")}</strong>
        <span class="quiz-pill" style="background:${esc(accent)}; color:${accentText}">${grid}×${grid} · ${
      mode === "slide" ? "Deslizar" : "3D Swap"
    }</span>
      </div>
      <div class="puzzle-board-3d preview-mode" style="--pz-n:${grid}">
        ${Array.from({ length: grid * grid }, (_, idx) => {
          const r = Math.floor(idx / grid);
          const c = idx % grid;
          const bx = grid > 1 ? (c / (grid - 1)) * 100 : 0;
          const by = grid > 1 ? (r / (grid - 1)) * 100 : 0;
          return `<div class="puzzle-tile-3d" style="background-image:url('${esc(
            el.src
          )}'); background-size:${grid * 100}% ${grid * 100}%; background-position:${bx}% ${by}%"></div>`;
        }).join("")}
      </div>
    `;
    return wrap;
  }

  // Interactive 3D Viewer Puzzle
  const total = grid * grid;
  const blankPiece = total - 1;
  let solved = Boolean(savedInteraction?.completed);
  let order = solved ? Array.from({ length: total }, (_, i) => i) : createShuffledOrder(total, mode);
  let selectedSlot = null;
  let moves = savedInteraction?.moves || 0;
  let peeking = false;

  const renderPuzzle = (flippedSlots = []) => {
    wrap.innerHTML = `
      <div class="puzzle-topbar">
        <div style="display:flex; align-items:center; gap:7px; min-width:0">
          <strong style="font-size:0.84rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis">🧩 ${esc(
            el.title || "Arma nuestra foto"
          )}</strong>
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-shrink:0">
          <span class="puzzle-moves-pill">${moves} mov.</span>
          ${
            !solved
              ? `<button type="button" class="btn btn-glass btn-sm puzzle-peek-btn" style="padding:4px 8px; font-size:0.7rem">${
                  peeking ? "Ocultar" : "👁️ Pista"
                }</button>`
              : ""
          }
          <button type="button" class="btn btn-glass btn-sm puzzle-shuffle-btn" style="padding:4px 8px; font-size:0.7rem" title="Reiniciar">🔀</button>
        </div>
      </div>

      <div class="puzzle-stage-wrap">
        <div class="puzzle-board-3d ${solved ? "is-solved" : ""}" style="--pz-n:${grid}">
          ${order
            .map((pieceIdx, slotIdx) => {
              const isBlank = !solved && mode === "slide" && pieceIdx === blankPiece;
              const pr = Math.floor(pieceIdx / grid);
              const pc = pieceIdx % grid;
              const bx = grid > 1 ? (pc / (grid - 1)) * 100 : 0;
              const by = grid > 1 ? (pr / (grid - 1)) * 100 : 0;
              const isCorrect = pieceIdx === slotIdx;
              const isSel = selectedSlot === slotIdx;
              const isFlipped = flippedSlots.includes(slotIdx);
              return `
                <button type="button"
                  class="puzzle-tile-3d ${isBlank ? "is-blank" : ""} ${isCorrect && !solved ? "is-home" : ""} ${
                isSel ? "is-selected" : ""
              } ${isFlipped ? "flip-pop" : ""}"
                  data-slot="${slotIdx}"
                  style="${
                    isBlank
                      ? ""
                      : `background-image:url('${esc(el.src)}'); background-size:${grid * 100}% ${
                          grid * 100
                        }%; background-position:${bx}% ${by}%`
                  }">
                </button>`;
            })
            .join("")}
        </div>
        ${
          peeking && !solved
            ? `<div class="puzzle-peek-overlay"><img src="${esc(el.src)}" alt="Pista" /></div>`
            : ""
        }
        ${
          solved
            ? `<div class="puzzle-solved-banner" style="background:${esc(accent)}; color:${accentText}">
                ✨ ${esc(el.revealMessage || "¡Lo armaste, mi amor! Eres mi pieza favorita 💖")}
              </div>`
            : ""
        }
      </div>
    `;

    wrap.querySelector(".puzzle-peek-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      peeking = !peeking;
      renderPuzzle();
    });

    wrap.querySelector(".puzzle-shuffle-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      solved = false;
      peeking = false;
      moves = 0;
      selectedSlot = null;
      order = createShuffledOrder(total, mode);
      renderPuzzle();
    });

    if (solved) return;

    wrap.querySelectorAll(".puzzle-tile-3d").forEach((tile) => {
      tile.addEventListener("click", (e) => {
        e.stopPropagation();
        const slot = Number(tile.dataset.slot);

        if (mode === "slide") {
          const blankSlot = order.indexOf(blankPiece);
          const r1 = Math.floor(slot / grid), c1 = slot % grid;
          const r2 = Math.floor(blankSlot / grid), c2 = blankSlot % grid;
          if (Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1) {
            [order[slot], order[blankSlot]] = [order[blankSlot], order[slot]];
            moves++;
            checkSolved([slot, blankSlot]);
          }
          return;
        }

        // 3D Swap mode
        if (selectedSlot === null) {
          selectedSlot = slot;
          renderPuzzle();
        } else if (selectedSlot === slot) {
          selectedSlot = null;
          renderPuzzle();
        } else {
          const a = selectedSlot;
          const b = slot;
          [order[a], order[b]] = [order[b], order[a]];
          selectedSlot = null;
          moves++;
          checkSolved([a, b]);
        }
      });
    });
  };

  const checkSolved = (flippedSlots) => {
    const nowSolved = order.every((piece, idx) => piece === idx);
    if (nowSolved) {
      solved = true;
      peeking = false;
      const rect = wrap.getBoundingClientRect();
      getParticles().burstHearts3D(rect.left + rect.width / 2, rect.top + rect.height / 2, 38);
      getParticles().burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 48);
      if (onInteract) {
        onInteract(el.id, {
          type: "puzzle",
          title: el.title || "Puzzle 3D",
          moves,
          gridSize: grid,
          completed: true,
        });
      }
    }
    renderPuzzle(flippedSlots);
  };

  renderPuzzle();
  return wrap;
}
