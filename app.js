{
const app = document.getElementById("app");
window.CONTENU = window.CONTENU || {};

// ---------- outils ----------
const st = {
  get(k, d) { try { const v = localStorage.getItem("capes:" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("capes:" + k, JSON.stringify(v)); } catch (e) {} if (window.Compte) Compte.modifie(); }
};
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// texte simple : **gras** et *italique* autorisés
// renvois aux sources : [^clé] → petit chiffre cliquable (numéro = rang de la clé dans CONTENU.<id>.refs)
let REFS = {};
const refNum = k => Object.keys(REFS).indexOf(k) + 1;
const refMark = k => { const n = refNum(k); return n ? `<button type="button" class="ref" data-ref="${esc(k)}" aria-label="Source ${n}">${n}</button>` : ""; };
const fmt = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>")
  .replace(/\s*\[\^([\w.-]+)\]/g, (m, k) => refMark(k));
// ajoute les renvois d'un bloc (src) à la fin d'un texte qui n'en a pas déjà
const withSrc = (x, src) => (!src || /\[\^/.test(x)) ? x : x + [].concat(src).map(k => `[^${k}]`).join("");
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const themeOf = id => (window.THEMES || []).find(t => t.id === id);
const color = t => t && t.disc === "histoire" ? "var(--his)" : "var(--geo)";

async function sha256(txt) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

const loading = {};
function loadTheme(t) {
  if (CONTENU[t.id]) return Promise.resolve(CONTENU[t.id]);
  if (!t.fichier) return Promise.resolve(null);
  if (!loading[t.id]) loading[t.id] = new Promise(res => {
    const s = document.createElement("script");
    s.src = "contenu/" + t.fichier + "?v=" + (window.VERSION || "");
    s.onload = () => res(CONTENU[t.id] || null);
    s.onerror = () => res(null);
    document.body.appendChild(s);
  });
  return loading[t.id];
}

function progress(id) {
  const p = st.get("prog:" + id, {});
  const n = (p.lecons ? 1 : 0) + (p.quiz != null ? 1 : 0) + (p.exos && p.exos.length ? 1 : 0);
  return { p, pct: Math.round(n / 3 * 100) };
}
function saveProg(id, patch) { st.set("prog:" + id, Object.assign(st.get("prog:" + id, {}), patch)); }

// ---------- code d'accès et compte ----------
const ouvrir = async () => { try { sessionStorage.setItem("capes:ok", window.CODE_ACCES_SHA256); } catch (e) {} route(); };
const codeOk = async v => window.crypto && crypto.subtle && (await sha256(v.trim())) === window.CODE_ACCES_SHA256;

function gate(mode) {
  const C = window.Compte;
  if (!C || !C.actif) mode = "code";
  mode = mode || "connexion";
  const titre = { connexion: "Se connecter", inscription: "Créer ton compte", code: "Entrer sans compte" }[mode];
  const champsCompte = mode === "connexion" ? `
    <label for="mail" class="note">Adresse e-mail ou pseudo</label>
    <input id="mail" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" class="champ" autofocus>
    <label for="mdp" class="note">Mot de passe</label>
    <input id="mdp" type="password" autocomplete="current-password" class="champ">` : `
    <label for="mail" class="note">Adresse e-mail</label>
    <input id="mail" type="email" autocomplete="email" inputmode="email" class="champ" ${mode !== "code" ? "autofocus" : ""}>
    <label for="pseudo" class="note">Pseudo (3 à 20 caractères : lettres, chiffres, point, tiret)</label>
    <input id="pseudo" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20" class="champ">
    <label for="mdp" class="note">Mot de passe</label>
    <input id="mdp" type="password" autocomplete="new-password" class="champ">`;
  const champCode = `
    <label for="code" class="note">Code d'accès</label>
    <input id="code" type="password" autocomplete="off" inputmode="text" ${mode === "code" ? "autofocus" : ""}>`;
  const liens = !C || !C.actif ? "" : mode === "connexion"
    ? `<p class="note"><a href="#" data-m="inscription">Première fois ? Crée ton compte</a><br><a href="#" data-m="code">Continuer sans compte (progression sur cet appareil seulement)</a></p>`
    : `<p class="note"><a href="#" data-m="connexion">J'ai déjà un compte : me connecter</a></p>`;
  app.innerHTML = `<form class="gate" id="gf">
    <h1>Espace de révision</h1>
    <p class="lead">${mode === "connexion" ? "Connecte-toi pour retrouver ta progression sur tous tes appareils." : mode === "inscription" ? "Choisis ton adresse, un pseudo et un mot de passe (6 caractères minimum). Tu pourras ensuite te connecter avec l’adresse ou le pseudo. Le code d'accès du site est demandé une seule fois." : "Entre ton code d'accès pour ouvrir tes fiches."}</p>
    ${mode !== "code" ? champsCompte : ""}${mode !== "connexion" ? champCode : ""}
    <p class="err" id="err"></p>
    <button class="btn" type="submit" id="go">${titre}</button>
    ${liens}</form>`;
  app.querySelectorAll("[data-m]").forEach(a => a.onclick = e => { e.preventDefault(); gate(a.dataset.m); });
  document.getElementById("gf").addEventListener("submit", async e => {
    e.preventDefault();
    const err = document.getElementById("err"), go = document.getElementById("go");
    if (!window.crypto || !crypto.subtle) { err.textContent = "Ce navigateur ne peut pas vérifier le code ici. Ouvre le site en https."; return; }
    const val = id => (document.getElementById(id) || {}).value || "";
    if (mode !== "connexion" && !(await codeOk(val("code")))) { err.textContent = "Code d'accès incorrect, réessaie."; return; }
    if (mode === "code") return ouvrir();
    go.disabled = true; err.textContent = ""; go.textContent = "Un instant…";
    try {
      if (mode === "connexion") await C.connexion(val("mail").trim(), val("mdp"));
      else await C.inscription(val("mail").trim(), val("mdp"), val("pseudo"));
      ouvrir();
    } catch (x) { err.textContent = x.message || "Connexion impossible. Vérifie ta connexion internet."; go.disabled = false; go.textContent = titre; }
  });
}
function pagePseudo() {
  const C = window.Compte;
  app.innerHTML = `<form class="gate" id="pf">
    <h1>Choisir un pseudo</h1>
    <p class="lead">Tu pourras te connecter avec ce pseudo ou avec ton adresse e-mail.</p>
    <label for="pseudo" class="note">Pseudo (3 à 20 caractères : lettres, chiffres, point, tiret)</label>
    <input id="pseudo" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20" class="champ" autofocus>
    <p class="err" id="err"></p>
    <button class="btn" type="submit" id="go">Enregistrer</button>
    <p class="note"><a href="#" id="ann">Annuler</a></p></form>`;
  document.getElementById("ann").onclick = e => { e.preventDefault(); route(); };
  document.getElementById("pf").addEventListener("submit", async e => {
    e.preventDefault();
    const err = document.getElementById("err"), go = document.getElementById("go");
    go.disabled = true; err.textContent = "";
    try { await C.choisirPseudo(document.getElementById("pseudo").value); route(); }
    catch (x) { err.textContent = x.message || "Enregistrement impossible."; go.disabled = false; }
  });
}
function who() {
  const el = document.getElementById("who");
  if (!el) return;
  const C = window.Compte;
  if (!unlocked() || !C || !C.actif) { el.innerHTML = ""; return; }
  el.innerHTML = C.connecte()
    ? `<span>${esc(C.pseudo() || C.email())}</span> · ${C.pseudo() ? "" : `<a href="#" id="pz">Choisir un pseudo</a> · `}<a href="#" id="out">Se déconnecter</a>`
    : `<span>Sans compte</span> · <a href="#" id="out">Se connecter</a>`;
  const pz = document.getElementById("pz");
  if (pz) pz.onclick = e => { e.preventDefault(); pagePseudo(); };
  document.getElementById("out").onclick = async e => { e.preventDefault(); if (C.connecte()) await C.envoyerMaintenant(); C.deconnexion(); try { sessionStorage.removeItem("capes:ok"); } catch (x) {} route(); };
}
// Le code est retenu pour la session seulement (onglet ouvert) ; la progression reste dans localStorage.
try { localStorage.removeItem("capes:ok"); } catch (e) {}
const unlocked = () => { try { return sessionStorage.getItem("capes:ok") === window.CODE_ACCES_SHA256; } catch (e) { return false; } };

// ---------- accueil ----------
function home() {
  document.documentElement.style.removeProperty("--c");
  const col = (disc, label) => {
    const items = THEMES.filter(t => t.disc === disc).map(t => {
      const { pct } = progress(t.id);
      const c = color(t);
      if (!t.fichier) return `<li><div class="tile off" style="--c:${c}"><span class="code">${esc(t.id.toUpperCase())}</span><span><b>${esc(t.titre)}</b><small>Bientôt : envoie ta matière</small></span></div></li>`;
      return `<li><a class="tile" style="--c:${c}" href="#${esc(t.id)}"><span class="code">${esc(t.id.toUpperCase())}</span><span><b>${esc(t.titre)}</b><small>${pct} % du parcours</small><span class="bar"><i style="width:${pct}%"></i></span></span></a></li>`;
    }).join("");
    return `<section class="col" style="--c:${disc === "histoire" ? "var(--his)" : "var(--geo)"}"><h2>${label}</h2><ul class="tlist">${items}</ul></section>`;
  };
  const ready = THEMES.filter(t => t.fichier).map(t => {
    const { pct } = progress(t.id);
    return `<li><a class="tile" style="--c:${color(t)}" href="#${esc(t.id)}"><span class="code">${esc(t.id.toUpperCase())}</span><span><b>${esc(t.titre)}</b><small>${pct} % du parcours</small><span class="bar"><i style="width:${pct}%"></i></span></span></a></li>`;
  }).join("");
  app.innerHTML = `<h1>Tes 16 thèmes</h1>
    <p class="lead">Pour chaque thème : d'abord les leçons, puis le quiz, puis les exercices (dissertation, analyse de documents).</p>
    ${ready ? `<section class="col" style="margin-bottom:28px"><h2 style="color:var(--ink)">Prêts à réviser</h2><ul class="tlist">${ready}</ul></section>` : ""}
    <div class="cols">${col("histoire", "Histoire")}${col("geographie", "Géographie")}</div>`;
}

// ---------- page d'un thème ----------
function tabs(t, cur) {
  const L = [["", "Vue d'ensemble"], ["lecons", "1. Leçons"], ["quiz", "2. Quiz"], ["exos", "3. Exercices"]]
    .concat(t.disc === "histoire" ? [["chrono", "Chronologie"]] : [["defs", "Définitions"]])
    .concat(window.CONTENU && CONTENU[t.id] && CONTENU[t.id].zoom ? [["zoom", "Zoom"]] : [])
    .concat(window.AUDIO && AUDIO[t.id] ? [["audio", "Écouter"]] : []);
  return `<nav class="tabs" aria-label="Étapes">${L.map(([k, l]) => `<a href="#${t.id}${k ? "-" + k : ""}" class="${k === cur ? "on" : ""}">${l}</a>`).join("")}</nav>`;
}
function head(t) {
  return `<a class="crumb" href="#accueil">← Tous les thèmes</a>
    <div class="hero"><h1>${esc(t.titre)}</h1><p>${t.disc === "histoire" ? "Histoire" : "Géographie"} · ${esc(t.id.toUpperCase())}</p></div>`;
}

function overview(t, c) {
  const { p } = progress(t.id);
  const nEx = (c.exercices || []).length;
  app.innerHTML = head(t) + tabs(t, "") + `
    ${c.intro ? `<p class="lead">${fmt(c.intro)}</p>` : ""}
    <div class="steps">
      <a class="step ${p.lecons ? "done" : ""}" href="#${t.id}-lecons"><span class="n">1</span><b>Leçons</b><small>${(c.lecons || []).length} chapitres à lire</small></a>
      <a class="step ${p.quiz != null ? "done" : ""}" href="#${t.id}-quiz"><span class="n">2</span><b>Quiz</b><small>${(c.quiz || []).length} questions${p.quiz != null ? ` · meilleur score ${p.quiz}/${(c.quiz || []).length}` : ""}</small></a>
      <a class="step ${p.exos && p.exos.length ? "done" : ""}" href="#${t.id}-exos"><span class="n">3</span><b>Exercices</b><small>${(p.exos || []).length}/${nEx} faits</small></a>
    </div>
    ${c.sources ? `<h2>Sources du thème</h2><ul>${c.sources.map(s => `<li>${fmt(s)}</li>`).join("")}</ul>` : ""}`;
}

function lessons(t, c) {
  const L = c.lecons || [];
  const box = (titre, html) => `<div class="box"><h4>${esc(titre)}</h4>${html}</div>`;
  const encs = l => [].concat(l.encadre || [], l.encadres || []);
  const block = (b, src) => `
      ${(b.texte || []).map(x => `<p>${fmt(withSrc(x, src))}</p>`).join("")}
      ${b.points ? `<ul>${b.points.map(x => `<li>${fmt(withSrc(x, src))}</li>`).join("")}</ul>` : ""}`;
  app.innerHTML = head(t) + tabs(t, "lecons") +
    `<nav class="box toc" aria-label="Sommaire"><h4>Sommaire de la leçon</h4><ol>${L.map((l, i) => `<li><a href="#${t.id}-lecons" data-go="l${i}">${esc(l.titre)}</a></li>`).join("")}</ol></nav>` +
    L.map((l, i) => `
    <section class="lesson" id="l${i}">
      <h2>${esc(l.titre)}</h2>
      ${block(l, l.src)}
      ${(l.parties || []).map(pt => `<h3>${esc(pt.titre)}</h3>${block(pt, pt.src || l.src)}`).join("")}
      ${l.retenir ? `<div class="box retenir"><h4>À retenir</h4><ul>${l.retenir.map(x => `<li>${fmt(x)}</li>`).join("")}</ul></div>` : ""}
      ${l.notions ? box("Notions clés", `<dl class="notions">${l.notions.map(n => `<dt>${esc(n.mot)}</dt><dd>${fmt(n.def)}</dd>`).join("")}</dl>`) : ""}
      ${l.chrono ? box("Repères", `<ol class="chrono">${l.chrono.map(d => `<li><b>${esc(d.date)}</b><span>${fmt(d.evt)}</span></li>`).join("")}</ol>`) : ""}
      ${encs(l).map(e => box(e.titre, (Array.isArray(e.texte) ? e.texte : [e.texte]).map(x => `<p>${fmt(withSrc(x, e.src))}</p>`).join(""))).join("")}
      ${l.auteurs ? box("Auteurs à citer", `<ul>${l.auteurs.map(a => `<li>${fmt(a)}</li>`).join("")}</ul>`) : ""}
    </section>`).join("") + `
    <div class="row"><button class="btn" id="fin">J'ai fini les leçons, passer au quiz</button></div>`;
  app.querySelectorAll("[data-go]").forEach(a => a.onclick = e => { e.preventDefault(); document.getElementById(a.dataset.go).scrollIntoView({ behavior: "smooth" }); });
  document.getElementById("fin").onclick = () => { saveProg(t.id, { lecons: true }); location.hash = t.id + "-quiz"; };
}

function quiz(t, c) {
  const Q = shuffle(c.quiz || []);
  let i = 0, score = 0;
  const box = () => document.getElementById("qz");
  app.innerHTML = head(t) + tabs(t, "quiz") + `<div id="qz"></div>`;
  function show() {
    if (i >= Q.length) {
      const best = Math.max(score, st.get("prog:" + t.id, {}).quiz ?? 0);
      saveProg(t.id, { quiz: best });
      box().innerHTML = `<h2>Résultat</h2><div class="score">${score}/${Q.length}</div>
        <p>${score / Q.length >= .8 ? "Très bien, tu peux passer aux exercices." : "Relis les leçons sur les points ratés, puis refais le quiz."}</p>
        <div class="row"><button class="btn ghost" id="again">Refaire le quiz</button><a class="btn" href="#${t.id}-exos">Passer aux exercices</a></div>`;
      document.getElementById("again").onclick = () => quiz(t, c);
      return;
    }
    const q = Q[i];
    box().innerHTML = `<p class="meter">Question ${i + 1} sur ${Q.length} · score ${score}</p>
      <p class="q">${fmt(q.q)}</p>
      <div class="opts">${q.choix.map((o, k) => `<button class="opt" data-k="${k}">${fmt(o)}</button>`).join("")}</div>
      <div id="after"></div>`;
    box().querySelectorAll(".opt").forEach(b => b.onclick = () => {
      const k = +b.dataset.k;
      box().querySelectorAll(".opt").forEach(x => { x.disabled = true; if (+x.dataset.k === q.bonne) x.classList.add("good"); });
      if (k === q.bonne) score++; else b.classList.add("bad");
      document.getElementById("after").innerHTML = `<div class="expl">${k === q.bonne ? "<strong>Bonne réponse.</strong> " : "<strong>Pas tout à fait.</strong> "}${fmt(q.expl || "")}</div>
        <div class="row"><button class="btn" id="nx">${i + 1 < Q.length ? "Question suivante" : "Voir mon score"}</button></div>`;
      document.getElementById("nx").onclick = () => { i++; show(); };
      document.getElementById("nx").focus();
    });
  }
  show();
}

function markExo(t, n) {
  const p = st.get("prog:" + t.id, {});
  const ex = new Set(p.exos || []); ex.add(n);
  saveProg(t.id, { exos: [...ex] });
}

function exercises(t, c) {
  const E = c.exercices || [];
  const labels = { redaction: "Méthode · rédaction", chrono: "Chronologie", cartes: "Cartes mémoire", dissertation: "Dissertation · épreuve 1", document: "Analyse de document · épreuve 2" };
  app.innerHTML = head(t) + tabs(t, "exos") + E.map((e, n) => `<section class="exo" id="ex${n}"><span class="tag">${labels[e.type] || "Exercice"}</span><h3>${esc(e.titre)}</h3>${e.consigne ? `<p>${fmt(e.consigne)}</p>` : ""}<div class="body"></div></section>`).join("");
  E.forEach((e, n) => {
    const el = document.querySelector(`#ex${n} .body`);
    ({ redaction: exRedac, chrono: exChrono, cartes: exCartes, dissertation: exDiss, document: exDoc }[e.type] || (() => {}))(el, e, () => markExo(t, n), t.id + ":" + n);
  });
}

function exChrono(el, e, done) {
  let items = shuffle(e.items.map((x, k) => ({ ...x, k })));
  const sorted = e.items.map((x, k) => k); // l'ordre du fichier est l'ordre correct
  function draw(checked) {
    el.innerHTML = `<ol class="order">${items.map((x, i) => `<li class="${checked ? (x.k === sorted[i] ? "good" : "bad") : ""}"><span>${fmt(x.evt)}${checked ? ` <b>(${esc(x.date)})</b>` : ""}</span>
      <button class="mini" data-u="${i}" aria-label="Monter">↑</button><button class="mini" data-d="${i}" aria-label="Descendre">↓</button></li>`).join("")}</ol>
      <div class="row"><button class="btn" data-check>Vérifier</button><button class="btn ghost" data-mix>Mélanger</button></div>
      ${checked ? `<p>${items.every((x, i) => x.k === sorted[i]) ? "<strong>Parfait, tout est dans l'ordre.</strong>" : "Les lignes en rouge ne sont pas à leur place. Corrige et vérifie à nouveau."}</p>` : ""}`;
    el.querySelectorAll("[data-u]").forEach(b => b.onclick = () => { const i = +b.dataset.u; if (i > 0) [items[i - 1], items[i]] = [items[i], items[i - 1]]; draw(false); });
    el.querySelectorAll("[data-d]").forEach(b => b.onclick = () => { const i = +b.dataset.d; if (i < items.length - 1) [items[i + 1], items[i]] = [items[i], items[i + 1]]; draw(false); });
    el.querySelector("[data-check]").onclick = () => { done(); draw(true); };
    el.querySelector("[data-mix]").onclick = () => { items = shuffle(items); draw(false); };
  }
  draw(false);
}

function exCartes(el, e, done) {
  const C = shuffle(e.cartes);
  let i = 0;
  function draw() {
    const c = C[i];
    el.innerHTML = `<p class="meter">Carte ${i + 1} sur ${C.length} · touche la carte pour la retourner</p>
      <div class="flip"><button class="card" aria-label="Retourner la carte"><span class="in"><span class="f">${fmt(c.recto)}</span><span class="b">${fmt(c.verso)}</span></span></button></div>
      <div class="row"><button class="btn ghost" data-p ${i === 0 ? "disabled" : ""}>Précédente</button><button class="btn" data-n>${i + 1 < C.length ? "Suivante" : "Recommencer"}</button></div>`;
    const card = el.querySelector(".card");
    card.onclick = () => card.classList.toggle("on");
    el.querySelector("[data-p]").onclick = () => { i--; draw(); };
    el.querySelector("[data-n]").onclick = () => { if (i + 1 >= C.length) { done(); i = 0; } else i++; draw(); };
  }
  draw();
}

function exDiss(el, e, done, key) {
  const k = "brouillon:" + key;
  const c = e.corrige || {};
  el.innerHTML = `<div class="doc"><strong>Sujet :</strong> ${fmt(e.sujet)}</div>
    ${e.conseils ? `<details><summary>Coups de pouce</summary><ul>${e.conseils.map(x => `<li>${fmt(x)}</li>`).join("")}</ul></details>` : ""}
    <p><label for="ta-${esc(key)}">Écris ta problématique et ton plan (enregistré automatiquement sur cet appareil) :</label></p>
    <textarea id="ta-${esc(key)}" placeholder="Problématique :&#10;I. …&#10;II. …&#10;III. …"></textarea>
    <details class="corr"><summary>Voir le corrigé</summary>
      ${c.definitions ? `<p><strong>Analyse des termes :</strong> ${fmt(c.definitions)}</p>` : ""}
      ${c.problematique ? `<p><strong>Problématique :</strong> ${fmt(c.problematique)}</p>` : ""}
      <ol class="plan">${(c.plan || []).map(pt => `<li><strong>${fmt(pt.titre)}</strong><ul>${(pt.sous || []).map(s => `<li>${fmt(s)}</li>`).join("")}</ul></li>`).join("")}</ol>
      ${c.exemples ? `<p><strong>Exemples à mobiliser :</strong> ${fmt(c.exemples)}</p>` : ""}
    </details>`;
  const ta = el.querySelector("textarea");
  ta.value = st.get(k, "");
  ta.oninput = () => st.set(k, ta.value);
  el.querySelector(".corr").addEventListener("toggle", ev => { if (ev.target.open) done(); });
}

function exRedac(el, e, done, key) {
  const k = "brouillon:" + key;
  const c = e.corrige || {};
  el.innerHTML = `${e.sujet ? `<div class="doc"><strong>Sujet :</strong> ${fmt(e.sujet)}</div>` : ""}
    ${e.conseils ? `<details><summary>Rappel de méthode</summary><ul>${e.conseils.map(x => `<li>${fmt(x)}</li>`).join("")}</ul></details>` : ""}
    <p><label for="ta-${esc(key)}">Ta réponse (enregistrée automatiquement sur cet appareil) :</label></p>
    <textarea id="ta-${esc(key)}"></textarea>
    <details class="corr"><summary>Voir le corrigé</summary>
      ${(c.texte || []).map(x => `<p>${fmt(x)}</p>`).join("")}
      ${c.points ? `<ul>${c.points.map(x => `<li>${fmt(x)}</li>`).join("")}</ul>` : ""}
    </details>`;
  const ta = el.querySelector("textarea");
  ta.value = st.get(k, "");
  ta.oninput = () => st.set(k, ta.value);
  el.querySelector(".corr").addEventListener("toggle", ev => { if (ev.target.open) done(); });
}

function exDoc(el, e, done, key) {
  const d = e.document || {};
  el.innerHTML = `<div class="doc"><strong>${esc(d.titre)}</strong>${(d.texte || []).map(x => `<p>${fmt(x)}</p>`).join("")}<p class="src">${fmt(d.source)}</p></div>
    ${(e.questions || []).map((q, i) => `<h4>${i + 1}. ${fmt(q.q)}</h4>
      <textarea style="min-height:90px" data-i="${i}" aria-label="Ta réponse à la question ${i + 1}"></textarea>
      <details><summary>Voir la correction</summary><p>${fmt(q.r)}</p></details>`).join("")}`;
  el.querySelectorAll("textarea").forEach(ta => {
    const k = "brouillon:" + key + ":" + ta.dataset.i;
    ta.value = st.get(k, "");
    ta.oninput = () => st.set(k, ta.value);
  });
  el.querySelectorAll("details").forEach(x => x.addEventListener("toggle", ev => { if (ev.target.open) done(); }));
}


// ---------- chronologie (histoire) ----------
const year = d => { const m = String(d).match(/\d{3,4}/); return m ? +m[0] : 9999; };
// résumé d'un repère : phrase de la leçon qui contient la même année et le plus de mots de l'événement
const plain = s => String(s).replace(/\[\^[^\]]+\]/g, "").replace(/\*\*/g, "").trim();
const lessonText = l => {
  const out = [], add = a => (a || []).forEach(x => out.push(typeof x === "string" ? x : (x && (x.texte || x.def || x.evt)) || ""));
  add(l.texte); add(l.points); add(l.retenir);
  (l.parties || []).forEach(p => { add([].concat(p.texte || [])); add(p.points); });
  [].concat(l.encadre || [], l.encadres || []).forEach(e => add([].concat(e.texte || [])));
  return out.join(" ");
};
const motsDe = s => plain(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter(w => w.length > 3);
function resumeDe(d, L) {
  if (d.resume) return d.resume;
  const ys = String(d.date).match(/\d{3,4}/g) || [];
  if (!ys.length) return "";
  const evt = new Set(motsDe(d.evt)), best = { s: "", sc: 0 };
  const scan = l => plain(lessonText(l)).split(/(?<=[.!?»])\s+(?=[A-ZÀ-ÖØ-Þ«0-9])/).forEach(s => {
    if (s.length < 30 || !ys.some(y => new RegExp("(^|[^0-9])" + y + "([^0-9]|$)").test(s))) return;
    const nb = (s.match(/\d{3,4}/g) || []).length, sc = motsDe(s).filter(w => evt.has(w)).length + 0.5 - 0.4 * Math.max(0, nb - 2);
    if (sc > best.sc || (sc === best.sc && s.length < best.s.length)) { best.s = s; best.sc = sc; }
  });
  if (L[d.ch]) scan(L[d.ch]);
  if (!best.s) L.forEach(scan);
  if (!best.s || plain(best.s).toLowerCase() === plain(d.evt).toLowerCase()) return "";
  return best.s.length > 260 ? best.s.slice(0, best.s.lastIndexOf(" ", 250)) + "…" : best.s;
}
// clé de tri d'un repère : `annee` (négative avant J.-C.) si elle est donnée, sinon l'année lue dans la date,
// comptée avant J.-C. si le thème a `avjc: true` ou si la date contient « av. »
const anneeTri = (d, c) => {
  if (typeof d.annee === "number") return d.annee;
  const y = year(d.date);
  return y !== 9999 && (/\bav\./.test(d.date) || (c.avjc && !/\bapr\./.test(d.date))) ? -y : y;
};
function chronoPage(t, c) {
  const seen = new Set(), items = [];
  (c.lecons || []).forEach((l, i) => (l.chrono || []).forEach(d => {
    const k = d.date + "|" + d.evt;
    if (!seen.has(k)) { seen.add(k); items.push({ date: d.date, evt: d.evt, resume: d.resume, y: anneeTri(d, c), ch: i, n: items.length }); }
  }));
  items.sort((a, b) => a.y - b.y || a.n - b.n);
  const L = c.lecons || [];
  app.innerHTML = head(t) + tabs(t, "chrono") + `
    <p class="lead">Toutes les dates des leçons, de la plus ancienne à la plus récente (${items.length} repères). Tape un mot pour filtrer.</p>
    <input class="filtre" id="flt" type="search" placeholder="Filtrer : Weimar, 1848, Algérie…" aria-label="Filtrer la chronologie">
    <ol class="frise2" id="lst">${items.map(d => { const r = resumeDe(d, L); return `<li data-q="${esc((d.date + " " + d.evt + " " + r).toLowerCase())}"><div class="fd">${esc(d.date)}</div><div class="ft">${fmt(d.evt)}</div>${r ? `<p class="fr">${fmt(r)}</p>` : ""}</li>`; }).join("")}</ol>`;
  filtre();
}
// ---------- zoom : fiches personnages et événements ----------
function zoomPage(t, c) {
  const Z = c.zoom || [];
  const fiche = f => `<details class="zf"><summary><span class="zn">${esc(f.nom)}</span>${f.date ? `<span class="zd">${esc(f.date)}</span>` : ""}</summary>
    <ul>${f.texte.map(s => `<li>${fmt(s)}</li>`).join("")}</ul>
    <p class="note">Dans : ${f.chapitres.map(esc).join(" · ")}</p></details>`;
  const part = (k, titre) => { const L = Z.filter(f => f.type === k); return L.length ? `<h2 class="zh">${titre}</h2>${L.map(fiche).join("")}` : ""; };
  app.innerHTML = head(t) + tabs(t, "zoom") + `
    <p class="lead">Une fiche par personnage ou événement important. Chaque fiche rassemble ce qu’en disent les leçons. Touche un nom pour l’ouvrir.</p>
    ${part("personnage", t.disc === "histoire" ? "Personnages" : "Auteurs et notions clés")}${part("evenement", t.disc === "histoire" ? "Événements" : "Phénomènes et événements")}`;
}
// ---------- définitions (géographie) ----------
function defsPage(t, c) {
  const seen = new Set(), items = [];
  (c.lecons || []).forEach(l => (l.notions || []).forEach(n => {
    const k = n.mot.toLowerCase();
    if (!seen.has(k)) { seen.add(k); items.push(n); }
  }));
  items.sort((a, b) => a.mot.localeCompare(b.mot, "fr", { sensitivity: "base" }));
  app.innerHTML = head(t) + tabs(t, "defs") + `
    <p class="lead">Toutes les notions des leçons, par ordre alphabétique (${items.length} définitions). Tape un mot pour filtrer.</p>
    <input class="filtre" id="flt" type="search" placeholder="Filtrer : aléa, ressource, résilience…" aria-label="Filtrer les définitions">
    <dl class="notions defs" id="lst">${items.map(n => `<div data-q="${esc((n.mot + " " + n.def).toLowerCase())}"><dt>${esc(n.mot)}</dt><dd>${fmt(n.def)}</dd></div>`).join("")}</dl>`;
  filtre();
}
function filtre() {
  const f = document.getElementById("flt"), kids = [...document.getElementById("lst").children];
  f.oninput = () => { const q = f.value.trim().toLowerCase(); kids.forEach(k => { k.hidden = q && !k.dataset.q.includes(q); }); };
}
// ---------- écouter (résumés audio) ----------
function audioPage(t, c) {
  const A = (window.AUDIO && AUDIO[t.id]) || [];
  const k = "audio:" + t.id, pos = st.get(k, {});
  app.innerHTML = head(t) + tabs(t, "audio") + `
    <p class="lead">Résumés audio du thème, un épisode par chapitre, rédigés à partir des leçons. Voix de synthèse ; ta position d’écoute est retenue.</p>
    <ol class="episodes">${A.map((e, i) => `<li><h3>${esc(e.titre)}</h3><small class="note">${esc(e.duree || "")}</small>
      <audio controls preload="none" data-i="${i}" src="audio/${esc(e.fichier)}"></audio></li>`).join("")}</ol>`;
  app.querySelectorAll("audio").forEach(a => {
    const i = a.dataset.i;
    a.addEventListener("loadedmetadata", () => { if (pos[i] && pos[i] < a.duration - 5) a.currentTime = pos[i]; });
    a.addEventListener("timeupdate", () => { if (Math.abs((pos[i] || 0) - a.currentTime) > 5) { pos[i] = Math.floor(a.currentTime); st.set(k, pos); } });
    a.addEventListener("play", () => app.querySelectorAll("audio").forEach(b => { if (b !== a) b.pause(); }));
    a.addEventListener("ended", () => { pos[i] = 0; st.set(k, pos); const nx = app.querySelector(`audio[data-i="${+i + 1}"]`); if (nx) nx.play(); });
  });
}

// ---------- bulle des sources ----------
const pop = document.createElement("div");
pop.className = "refpop"; pop.setAttribute("role", "tooltip"); pop.hidden = true;
document.body.appendChild(pop);
const hidePop = () => { pop.hidden = true; };
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest(".ref");
  if (!b) { if (!pop.contains(e.target)) hidePop(); return; }
  e.preventDefault();
  const k = b.dataset.ref;
  if (!pop.hidden && pop.dataset.k === k && pop.dataset.at === String(b.getBoundingClientRect().top)) return hidePop();
  pop.innerHTML = `<b>${refNum(k)}.</b> ${fmt(REFS[k] || "")}`;
  pop.dataset.k = k;
  pop.hidden = false;
  const r = b.getBoundingClientRect(), w = Math.min(320, window.innerWidth - 24);
  pop.style.width = w + "px";
  pop.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + "px";
  const below = r.bottom + 8, h = pop.offsetHeight;
  pop.style.top = (below + h < window.innerHeight - 8 ? below : Math.max(8, r.top - h - 8)) + "px";
  pop.dataset.at = String(r.top);
});
window.addEventListener("scroll", hidePop, { passive: true });
document.addEventListener("keydown", e => { if (e.key === "Escape") hidePop(); });

// ---------- navigation ----------
async function route() {
  hidePop();
  who();
  if (!unlocked()) return gate();
  const h = location.hash.replace("#", "");
  const [id, part] = h.split("-");
  const t = themeOf(id);
  if (!t) return home();
  document.documentElement.style.setProperty("--c", color(t));
  app.innerHTML = `<p class="note">Chargement…</p>`;
  const c = await loadTheme(t);
  REFS = (c && c.refs) || {};
  if (!c) { app.innerHTML = head(t) + `<div class="empty"><h2>Ce thème arrive bientôt</h2><p>Envoie ta matière (cours, photos de livres) pour qu'il soit rempli.</p></div>`; return; }
  ({ lecons: lessons, quiz, exos: exercises, chrono: chronoPage, defs: defsPage, zoom: zoomPage, audio: audioPage }[part] || overview)(t, c);
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
route();
}
