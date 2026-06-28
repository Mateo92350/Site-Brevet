/* =====================================================================
   Réviser le Brevet — logique de l'application.
   Les données du programme sont chargées depuis content.js.
   ===================================================================== */

const ytWatch = (id) => `https://www.youtube.com/watch?v=${id}`;
const ytThumb = (id) => `https://img.youtube.com/vi/${id}/hqdefault.jpg`;

function resolveVideo(v) {
  if (!v) return null;
  if (typeof v === "string") {
    const o = VIDEOS[v];
    return o ? { url: ytWatch(o.id), title: o.title } : null;
  }
  if (v.lumni) return { url: v.lumni, title: v.label || "Voir sur Lumni" };
  return null;
}
/* =====================================================================
   LOGIQUE
   ===================================================================== */
const STORE_THEME = "brevet3e.theme";
const STORE_BEST = "brevet3e.best";

const $ = (sel) => document.querySelector(sel);
const views = {
  accueil: $("#view-accueil"), histoire: $("#view-histoire"), geo: $("#view-geo"),
  emc: $("#view-emc"), quiz: $("#view-quiz"), flashcards: $("#view-flashcards"), videos: $("#view-videos")
};

const state = {
  scopeId: null, scopeLabel: "", scopeCls: "",
  questions: [], index: 0, score: 0, answered: false,
  streak: 0, bestStreak: 0, mistakes: [],
  timerOn: false, timerId: null, seconds: 0
};

/* ---------- Helpers programme ---------- */
function allChapters() { return PROGRAM.flatMap((d) => d.chapters.map((c) => ({ ...c, disc: d.id, cls: d.cls }))); }
function chapterByCode(code) { return allChapters().find((c) => c.code === code); }
function totalQuestions() { return allChapters().reduce((n, c) => n + c.questions.length, 0); }

/* ---------- Navigation ---------- */
function navigate(name) {
  Object.entries(views).forEach(([key, el]) => el.classList.toggle("active", key === name));
  document.querySelectorAll(".nav-link").forEach((b) => b.classList.toggle("active", b.dataset.nav === name));
  document.querySelector(".main-nav").classList.remove("open");
  $("#burger").setAttribute("aria-expanded", "false");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.addEventListener("click", (e) => {
  const navEl = e.target.closest("[data-nav]");
  if (navEl) { e.preventDefault(); navigate(navEl.dataset.nav); return; }
  const scopeEl = e.target.closest("[data-quiz-scope]");
  if (scopeEl) { e.preventDefault(); startQuiz(scopeEl.dataset.quizScope); }
});

/* ---------- Thème ---------- */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try { localStorage.setItem(STORE_THEME, theme); } catch (_) {}
}
$("#theme-toggle").addEventListener("click", () => {
  applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
});
(function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(STORE_THEME); } catch (_) {}
  if (saved) return applyTheme(saved);
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(prefersDark ? "dark" : "light");
})();

/* ---------- Menu mobile ---------- */
$("#burger").addEventListener("click", () => {
  const nav = document.querySelector(".main-nav");
  const open = nav.classList.toggle("open");
  $("#burger").setAttribute("aria-expanded", String(open));
});

/* ---------- Meilleurs scores ---------- */
function getBest() { try { return JSON.parse(localStorage.getItem(STORE_BEST)) || {}; } catch (_) { return {}; } }
function saveBest(id, pct) {
  const best = getBest();
  if (!(id in best) || pct > best[id]) { best[id] = pct; try { localStorage.setItem(STORE_BEST, JSON.stringify(best)); } catch (_) {} }
}

/* ---------- Rendu : Accueil ---------- */
function renderHome() {
  const subj = $("#subject-grid");
  subj.innerHTML = "";
  PROGRAM.forEach((d) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = `subject-card ${d.cls}`;
    card.dataset.nav = d.id;
    card.innerHTML = `
      <div class="subj-emoji">${d.emoji}</div>
      <h3>${d.label}</h3>
      <span class="subj-count">${d.chapters.length} chapitres</span>
      <p>${d.intro}</p>
      <span class="tile-go">Réviser →</span>`;
    subj.appendChild(card);
  });

  const tools = [
    { nav: "quiz", emoji: "❓", title: "Quiz expliqué", text: "S'entraîner avec des questions corrigées." },
    { nav: "flashcards", emoji: "🃏", title: "Flashcards", text: "Mémoriser le vocabulaire des 3 matières." },
    { nav: "videos", emoji: "🎬", title: "Vidéos Lumni", text: "Une vidéo fiable par thème du programme." }
  ];
  const tg = $("#tools-grid");
  tg.innerHTML = "";
  tools.forEach((t) => {
    const tile = document.createElement("button");
    tile.type = "button"; tile.className = "home-tile"; tile.dataset.nav = t.nav;
    tile.innerHTML = `<div class="tile-emoji">${t.emoji}</div><h3>${t.title}</h3><p>${t.text}</p><span class="tile-go">Ouvrir →</span>`;
    tg.appendChild(tile);
  });

  $("#stat-questions").textContent = totalQuestions();
  $("#stat-videos").textContent = Object.keys(VIDEOS).length;
}

/* ---------- Rendu : Chapitres (accordéons) ---------- */
const CHEVRON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>';

function renderDiscipline(discId, containerId) {
  const disc = PROGRAM.find((d) => d.id === discId);
  const container = $(containerId);
  container.innerHTML = "";
  disc.chapters.forEach((ch) => {
    const details = document.createElement("details");
    details.className = `chapter ${disc.cls}`;
    const v = resolveVideo(ch.video);
    const repere = ch.repere && ch.repere.length
      ? `<h4>Repères / dates clés</h4><ul class="key-dates">${ch.repere.map(([d, t]) => `<li><b>${d}</b><span>${t}</span></li>`).join("")}</ul>` : "";
    details.innerHTML = `
      <summary>
        <span class="ch-code">${ch.code}</span>
        <span class="ch-title">${ch.title}</span>
        ${ch.prio ? '<span class="ch-prio" title="Chapitre à réviser en priorité">★</span>' : ""}
        <span class="ch-arrow">${CHEVRON}</span>
      </summary>
      <div class="chapter-body">
        <p class="resume">${ch.resume}</p>
        ${repere}
        <h4>Notions clés</h4>
        <ul>${ch.notions.map((n) => `<li>${n}</li>`).join("")}</ul>
        <h4>Pourquoi c'est important</h4>
        <div class="why-box"><p>${ch.pourquoi}</p></div>
        <div class="chapter-actions">
          ${v ? `<a class="ch-video" href="${v.url}" target="_blank" rel="noopener">▶ ${v.title}</a>` : ""}
          <button class="ch-quiz" type="button" data-quiz-scope="${ch.code}">🎯 S'entraîner sur ce chapitre</button>
        </div>
      </div>`;
    container.appendChild(details);
  });
}

/* ---------- Rendu : Catégories du quiz ---------- */
let quizFilter = "all";
function renderCategories() {
  const grid = $("#category-grid");
  const best = getBest();
  grid.innerHTML = "";
  allChapters()
    .filter((c) => quizFilter === "all" || c.disc === quizFilter)
    .forEach((c) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = `category-card ${c.cls}`;
      card.dataset.quizScope = c.code;
      const bestTxt = c.code in best ? `Record ${best[c.code]} %` : "Jamais tenté";
      card.innerHTML = `
        <div class="cat-top"><span class="cat-badge">${c.code}</span><h3>${c.title}</h3></div>
        <div class="cat-foot"><span class="cat-count">${c.questions.length} questions</span><span class="cat-best">${bestTxt}</span></div>`;
      grid.appendChild(card);
    });
}
document.querySelectorAll("#quiz-filter .filter-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    quizFilter = pill.dataset.filter;
    document.querySelectorAll("#quiz-filter .filter-pill").forEach((p) => p.classList.toggle("active", p === pill));
    renderCategories();
  });
});

/* ---------- Rendu : Vidéos ---------- */
let videoFilter = "all";
function renderVideos() {
  const grid = $("#video-grid");
  grid.innerHTML = "";
  Object.values(VIDEOS)
    .filter((v) => videoFilter === "all" || v.disc === videoFilter)
    .forEach((v) => {
      const a = document.createElement("a");
      a.className = "video-card";
      a.href = ytWatch(v.id); a.target = "_blank"; a.rel = "noopener";
      a.innerHTML = `
        <div class="video-thumb">
          <img src="${ytThumb(v.id)}" alt="Miniature : ${v.title}" loading="lazy">
          <span class="video-badge">${v.src}</span>
        </div>
        <div class="video-info">
          <span class="v-tag">${DISC_LABEL[v.disc]} · ${v.tag}</span>
          <h3>${v.title}</h3>
          <p>${v.desc}</p>
        </div>`;
      grid.appendChild(a);
    });
}
document.querySelectorAll("#video-filter .filter-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    videoFilter = pill.dataset.video;
    document.querySelectorAll("#video-filter .filter-pill").forEach((p) => p.classList.toggle("active", p === pill));
    renderVideos();
  });
});

/* ---------- Quiz : moteur ---------- */
const quizSetup = $("#quiz-setup"), quizPlay = $("#quiz-play"), quizResult = $("#quiz-result");
function showStage(stage) { [quizSetup, quizPlay, quizResult].forEach((s) => s.classList.toggle("active", s === stage)); }

function shuffleChoices(item) {
  const order = shuffle([0, 1, 2, 3]);
  return { ...item, choices: order.map((i) => item.choices[i]), answer: order.indexOf(item.answer) };
}

function buildQuestions(scope) {
  let list, label, cls = "";
  if (scope === "all") {
    list = allChapters().flatMap((c) => c.questions.map((qq) => ({ ...qq, video: c.video, source: c.code })));
    label = "Mode défi — tout le programme";
  } else if (["histoire", "geo", "emc"].includes(scope)) {
    const disc = PROGRAM.find((d) => d.id === scope);
    cls = disc.cls;
    list = disc.chapters.flatMap((c) => c.questions.map((qq) => ({ ...qq, video: c.video, source: c.code })));
    label = `Tout ${disc.label}`;
  } else {
    const ch = chapterByCode(scope);
    cls = ch.cls;
    list = ch.questions.map((qq) => ({ ...qq, video: ch.video, source: ch.code }));
    label = `${ch.code} — ${ch.title}`;
  }
  return { list, label, cls };
}

function startQuiz(scope) {
  const { list, label, cls } = buildQuestions(scope);
  state.scopeId = scope; state.scopeLabel = label; state.scopeCls = cls;
  let questions = shuffle(list.slice());
  if (scope === "all") questions = questions.slice(0, 20);
  else if (["histoire", "geo", "emc"].includes(scope)) questions = questions.slice(0, 15);
  state.questions = questions.map(shuffleChoices);
  state.index = 0; state.score = 0; state.answered = false;
  state.streak = 0; state.bestStreak = 0; state.mistakes = [];

  state.timerOn = $("#opt-timer").checked;
  stopTimer(); state.seconds = 0;
  $("#timer-chip").hidden = !state.timerOn;
  if (state.timerOn) startTimer();

  navigate("quiz");
  showStage(quizPlay);
  renderQuestion();
}

function renderQuestion() {
  const item = state.questions[state.index];
  const total = state.questions.length;
  const num = state.index + 1;
  const pct = Math.round(((num - 1) / total) * 100);

  state.answered = false;
  $("#quiz-category-chip").textContent = state.scopeLabel;
  $("#progress-text").textContent = `Question ${num} / ${total}`;
  $("#progress-percent").textContent = `${pct} %`;
  $("#progress-fill").style.width = `${pct}%`;
  $("#live-score").textContent = state.score;
  $("#streak").textContent = `🔥 ${state.streak}`;
  $("#question-tag").textContent = item.tag;
  $("#question-text").textContent = item.text;

  const fb = $("#feedback"); fb.className = "feedback"; fb.innerHTML = "";
  const next = $("#next-button");
  next.disabled = true;
  next.textContent = num === total ? "Voir le résultat →" : "Question suivante →";

  const answers = $("#answers-grid");
  answers.innerHTML = "";
  const keys = ["A", "B", "C", "D"];
  item.choices.forEach((choice, i) => {
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "answer-button";
    btn.innerHTML = `<span class="answer-key">${keys[i]}</span><span>${choice}</span>`;
    btn.addEventListener("click", () => answerQuestion(i));
    answers.appendChild(btn);
  });
}

function answerQuestion(choiceIndex) {
  if (state.answered) return;
  const item = state.questions[state.index];
  const correct = choiceIndex === item.answer;
  const buttons = [...$("#answers-grid").querySelectorAll(".answer-button")];
  state.answered = true;

  buttons.forEach((btn, i) => {
    btn.disabled = true;
    if (i === item.answer) btn.classList.add("correct");
    else if (i === choiceIndex) btn.classList.add("wrong");
  });

  if (correct) {
    state.score += 1; state.streak += 1; state.bestStreak = Math.max(state.bestStreak, state.streak);
  } else {
    state.streak = 0;
    state.mistakes.push({ text: item.text, correct: item.choices[item.answer], chosen: item.choices[choiceIndex] });
  }
  $("#live-score").textContent = state.score;
  $("#streak").textContent = `🔥 ${state.streak}`;

  const v = resolveVideo(item.video);
  const fb = $("#feedback");
  fb.className = `feedback show ${correct ? "good" : "bad"}`;
  fb.innerHTML = `
    <div class="feedback-head">${correct ? "✅ Bonne réponse !" : "❌ Mauvaise réponse"}</div>
    <p>${item.explanation}</p>
    ${v ? `<a class="fb-video" href="${v.url}" target="_blank" rel="noopener">▶ Revoir en vidéo : ${v.title}</a>` : ""}`;
  $("#next-button").disabled = false;
}

function goNext() {
  if (state.index === state.questions.length - 1) return showResults();
  state.index += 1;
  renderQuestion();
}

function showResults() {
  stopTimer();
  const total = state.questions.length;
  const pct = Math.round((state.score / total) * 100);
  const best = getBest();
  const prev = best[state.scopeId];
  saveBest(state.scopeId, pct);

  $("#result-percent").textContent = `${pct} %`;
  $("#result-message").textContent = resultMessage(pct);
  let detail = `${state.score} bonne${state.score > 1 ? "s" : ""} réponse${state.score > 1 ? "s" : ""} sur ${total}. Meilleure série : 🔥 ${state.bestStreak}.`;
  if (state.timerOn) detail += ` Temps : ${formatTime(state.seconds)}.`;
  $("#result-detail").textContent = detail;
  $("#result-best").textContent = (prev === undefined || pct > prev) ? "🎉 Nouveau record !" : `Ton record : ${best[state.scopeId]} %.`;

  const ring = $("#ring-fg");
  const circ = 2 * Math.PI * 52;
  ring.style.strokeDasharray = String(circ);
  ring.style.strokeDashoffset = String(circ);
  ring.style.stroke = pct >= 75 ? "var(--green)" : pct >= 50 ? "var(--gold)" : "var(--red)";
  requestAnimationFrame(() => { ring.style.strokeDashoffset = String(circ * (1 - pct / 100)); });

  const reviewBlock = $("#review-block"), reviewList = $("#review-list");
  reviewBlock.hidden = false;
  if (state.mistakes.length) {
    reviewList.innerHTML = state.mistakes.map((m) => `
      <div class="review-item">
        <div class="ri-q">${m.text}</div>
        <div class="ri-a">Ta réponse : ${m.chosen} — Bonne réponse : <b>${m.correct}</b></div>
      </div>`).join("");
  } else {
    reviewList.innerHTML = `<div class="review-item" style="border-left-color:var(--green)"><div class="ri-q">Sans-faute ! 🏅 Aucune erreur à revoir.</div></div>`;
  }
  showStage(quizResult);
}

function resultMessage(pct) {
  if (pct < 50) return "À retravailler 💪";
  if (pct < 75) return "Bon début, continue !";
  if (pct < 90) return "Très bien 👏";
  if (pct < 100) return "Excellent, prêt(e) pour le Brevet !";
  return "Parfait, sans-faute ! 🏆";
}

/* ---------- Chrono ---------- */
function startTimer() {
  $("#timer-chip").textContent = `⏱ ${formatTime(state.seconds)}`;
  state.timerId = setInterval(() => { state.seconds += 1; $("#timer-chip").textContent = `⏱ ${formatTime(state.seconds)}`; }, 1000);
}
function stopTimer() { if (state.timerId) { clearInterval(state.timerId); state.timerId = null; } }
function formatTime(s) { return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; }

/* ---------- Flashcards ---------- */
const flash = { filter: "all", list: [], pos: 0 };
function flashPool() { return FLASHCARDS.filter((f) => flash.filter === "all" || f[0] === flash.filter); }
function rebuildFlash() { flash.list = shuffle(flashPool().slice()); flash.pos = 0; renderFlashcard(); }
function renderFlashcard() {
  const card = $("#flashcard");
  card.classList.remove("flipped");
  if (!flash.list.length) return;
  const [cat, term, def] = flash.list[flash.pos];
  $("#flash-cat").textContent = DISC_LABEL[cat];
  $("#flash-front-text").textContent = term;
  $("#flash-back-text").textContent = def;
  $("#flash-count").textContent = `${flash.pos + 1} / ${flash.list.length}`;
}
function flipCard() { $("#flashcard").classList.toggle("flipped"); }
function nextCard(step) { if (!flash.list.length) return; flash.pos = (flash.pos + step + flash.list.length) % flash.list.length; renderFlashcard(); }
$("#flashcard").addEventListener("click", flipCard);
$("#flashcard").addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); flipCard(); } });
$("#flash-next").addEventListener("click", () => nextCard(1));
$("#flash-prev").addEventListener("click", () => nextCard(-1));
$("#flash-shuffle").addEventListener("click", rebuildFlash);
document.querySelectorAll("#flash-filter .filter-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    flash.filter = pill.dataset.flash;
    document.querySelectorAll("#flash-filter .filter-pill").forEach((p) => p.classList.toggle("active", p === pill));
    rebuildFlash();
  });
});

/* ---------- Raccourcis clavier ---------- */
document.addEventListener("keydown", (e) => {
  if (views.quiz.classList.contains("active") && quizPlay.classList.contains("active")) {
    if (["1", "2", "3", "4"].includes(e.key) && !state.answered) {
      const b = $("#answers-grid").querySelectorAll(".answer-button")[Number(e.key) - 1];
      if (b) b.click();
    } else if (e.key === "Enter" && state.answered) { goNext(); }
  }
  if (views.flashcards.classList.contains("active")) {
    if (e.key === "ArrowRight") nextCard(1);
    else if (e.key === "ArrowLeft") nextCard(-1);
  }
});

/* ---------- Boutons quiz ---------- */
$("#next-button").addEventListener("click", goNext);
$("#quit-button").addEventListener("click", () => { stopTimer(); renderCategories(); showStage(quizSetup); });
$("#restart-button").addEventListener("click", () => startQuiz(state.scopeId));
$("#change-category-button").addEventListener("click", () => { renderCategories(); showStage(quizSetup); });

/* ---------- Utilitaires ---------- */
function shuffle(items) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function validate() {
  const all = allChapters().flatMap((c) => c.questions);
  const bad = all.find((x) => x.choices.length !== 4 || x.answer < 0 || x.answer > 3 || !x.explanation);
  if (bad) console.warn("Question à vérifier :", bad);
  console.info(`${all.length} questions · ${allChapters().length} chapitres · ${Object.keys(VIDEOS).length} vidéos.`);
}

/* ---------- Initialisation ---------- */
renderHome();
renderDiscipline("histoire", "#histoire-chapters");
renderDiscipline("geo", "#geo-chapters");
renderDiscipline("emc", "#emc-chapters");
renderCategories();
renderVideos();
rebuildFlash();
showStage(quizSetup);
validate();
