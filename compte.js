// Compte et sauvegarde en ligne de la progression (Supabase, API REST, sans bibliothèque).
// La session est gardée dans sessionStorage : il faut se reconnecter à chaque nouvelle session du navigateur.
(function () {
  const URL_ = (window.SUPABASE_URL || "").replace(/\/+$/, "");
  const KEY = window.SUPABASE_ANON_KEY || "";
  const actif = !!(URL_ && KEY);
  const SK = "capes:sess";
  const PREFIX = "capes:";
  const EXCLU = ["capes:ok", "capes:sess"];

  const lireSess = () => { try { return JSON.parse(sessionStorage.getItem(SK) || "null"); } catch (e) { return null; } };
  const ecrireSess = s => { try { s ? sessionStorage.setItem(SK, JSON.stringify(s)) : sessionStorage.removeItem(SK); } catch (e) {} };

  function garder(r) {
    const s = { access: r.access_token, refresh: r.refresh_token, exp: Date.now() + (r.expires_in || 3600) * 1000, id: r.user && r.user.id, email: r.user && r.user.email };
    ecrireSess(s); return s;
  }

  async function auth(chemin, corps) {
    const r = await fetch(URL_ + "/auth/v1/" + chemin, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(corps) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(traduire(j.msg || j.error_description || j.message || j.error || ("Erreur " + r.status)));
    return j;
  }

  function traduire(m) {
    const t = String(m);
    if (/invalid login credentials/i.test(t)) return "Adresse ou mot de passe incorrect.";
    if (/already registered|already exists/i.test(t)) return "Un compte existe déjà avec cette adresse. Connecte-toi.";
    if (/password should be at least|weak/i.test(t)) return "Mot de passe trop court (6 caractères minimum).";
    if (/email not confirmed/i.test(t)) return "Adresse pas encore confirmée : ouvre le mail reçu, ou désactive la confirmation dans Supabase.";
    if (/signups? not allowed|disabled/i.test(t)) return "La création de compte est fermée.";
    if (/valid email|invalid email|unable to validate email/i.test(t)) return "Adresse e-mail invalide.";
    return t;
  }

  async function rpc(nom, args) {
    const r = await fetch(URL_ + "/rest/v1/rpc/" + nom, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(args) });
    if (r.status === 404) throw new Error("La connexion par pseudo n'est pas encore activée sur le serveur. Utilise ton adresse e-mail.");
    if (!r.ok) throw new Error("Vérification du pseudo impossible (" + r.status + ").");
    return r.json();
  }
  const PSEUDO_OK = /^[a-z0-9._-]{3,20}$/;
  const normPseudo = p => String(p || "").trim().toLowerCase();
  function verifPseudo(p) {
    if (!PSEUDO_OK.test(p)) throw new Error("Pseudo invalide : 3 à 20 caractères, lettres sans accent, chiffres, point, tiret ou tiret bas.");
  }

  async function lirePseudo(s) {
    try {
      const r = await fetch(URL_ + "/rest/v1/pseudos?select=pseudo&user_id=eq." + encodeURIComponent(s.id), { headers: { apikey: KEY, Authorization: "Bearer " + s.access } });
      if (!r.ok) return "";
      const j = await r.json();
      return (j[0] && j[0].pseudo) || "";
    } catch (e) { return ""; }
  }
  async function ecrirePseudo(s, p) {
    const r = await fetch(URL_ + "/rest/v1/pseudos", {
      method: "POST",
      headers: { apikey: KEY, Authorization: "Bearer " + s.access, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ user_id: s.id, pseudo: p })
    });
    if (r.status === 409) throw new Error("Ce pseudo est déjà pris. Choisis-en un autre.");
    if (r.status === 404) throw new Error("Les pseudos ne sont pas encore activés sur le serveur.");
    if (!r.ok) throw new Error("Enregistrement du pseudo impossible (" + r.status + ").");
    const m = Object.assign(lireSess() || {}, { pseudo: p }); ecrireSess(m);
  }

  async function jeton() {
    let s = lireSess();
    if (!s) return null;
    if (Date.now() > s.exp - 60000) {
      try { const p = s.pseudo; s = garder(Object.assign({ user: { id: s.id, email: s.email } }, await auth("token?grant_type=refresh_token", { refresh_token: s.refresh }))); if (p) { s.pseudo = p; ecrireSess(s); } }
      catch (e) { ecrireSess(null); return null; }
    }
    return s;
  }

  // ---- données locales ----
  function local() {
    const o = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX) && !EXCLU.includes(k)) o[k] = localStorage.getItem(k);
    }
    return o;
  }
  const parse = v => { try { return JSON.parse(v); } catch (e) { return v; } };

  // Fusion : on ne perd jamais une progression faite sur l'un des appareils.
  function fusion(a, b) {
    const out = Object.assign({}, b, a);
    for (const k of Object.keys(b)) {
      if (!(k in a)) continue;
      const x = parse(a[k]), y = parse(b[k]);
      if (k.startsWith(PREFIX + "prog:") && x && y && typeof x === "object" && typeof y === "object") {
        const m = Object.assign({}, y, x);
        m.lecons = !!(x.lecons || y.lecons) || undefined;
        if (x.quiz != null || y.quiz != null) m.quiz = Math.max(x.quiz ?? 0, y.quiz ?? 0);
        const ex = [...new Set([...(x.exos || []), ...(y.exos || [])])];
        if (ex.length) m.exos = ex;
        if (!m.lecons) delete m.lecons;
        out[k] = JSON.stringify(m);
      } else if (typeof x === "string" && typeof y === "string") {
        out[k] = JSON.stringify(x.length >= y.length ? x : y);
      }
    }
    return out;
  }

  async function lireDistant(s) {
    const r = await fetch(URL_ + "/rest/v1/progression?select=data&user_id=eq." + encodeURIComponent(s.id), { headers: { apikey: KEY, Authorization: "Bearer " + s.access } });
    if (!r.ok) throw new Error("Lecture de la progression impossible (" + r.status + ").");
    const j = await r.json();
    return (j[0] && j[0].data) || {};
  }

  let envoi = null, enCours = false, encore = false;
  // On n'envoie rien tant que la progression en ligne n'a pas été lue et fusionnée (pour ne jamais l'écraser).
  const LU = "capes:lu";
  const lu = () => { try { return sessionStorage.getItem(LU) === "1"; } catch (e) { return false; } };
  async function pousser() {
    if (!lu()) { const s = await jeton(); if (s) await apresConnexion(s); return; }
    if (enCours) { encore = true; return; }
    enCours = true;
    try {
      const s = await jeton();
      if (!s) return;
      const r = await fetch(URL_ + "/rest/v1/progression", {
        method: "POST",
        headers: { apikey: KEY, Authorization: "Bearer " + s.access, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ user_id: s.id, data: local(), updated_at: new Date().toISOString() })
      });
      etat(r.ok ? "ok" : "err");
    } catch (e) { etat("err"); }
    finally { enCours = false; if (encore) { encore = false; pousser(); } }
  }

  function etat(e) {
    const el = document.getElementById("who");
    if (el) el.dataset.etat = e;
  }

  async function apresConnexion(s) {
    let distant;
    try { distant = await lireDistant(s); }
    catch (e) { console.warn(e); setTimeout(() => etat("err"), 300); return; } // connecté quand même ; la sauvegarde réessaiera

    try { sessionStorage.setItem(LU, "1"); } catch (e) {}
    const m = fusion(local(), distant);
    for (const [k, v] of Object.entries(m)) { try { localStorage.setItem(k, v); } catch (e) {} }
    await pousser();
  }

  window.Compte = {
    actif,
    connecte: () => !!lireSess(),
    email: () => (lireSess() || {}).email || "",
    pseudo: () => (lireSess() || {}).pseudo || "",
    // identifiant : adresse e-mail ou pseudo
    async connexion(identifiant, mdp) {
      let email = String(identifiant || "").trim();
      if (!email.includes("@")) {
        const p = normPseudo(email);
        if (!p) throw new Error("Entre ton adresse e-mail ou ton pseudo.");
        email = await rpc("email_du_pseudo", { p });
        if (!email) throw new Error("Pseudo ou mot de passe incorrect.");
      }
      let s;
      try { s = garder(await auth("token?grant_type=password", { email, password: mdp })); }
      catch (e) { if (!String(identifiant).includes("@") && /incorrect/.test(e.message)) throw new Error("Pseudo ou mot de passe incorrect."); throw e; }
      s.pseudo = await lirePseudo(s); ecrireSess(s);
      await apresConnexion(s);
      return s;
    },
    async inscription(email, mdp, pseudo) {
      const p = normPseudo(pseudo);
      verifPseudo(p);
      if (!(await rpc("pseudo_libre", { p }))) throw new Error("Ce pseudo est déjà pris. Choisis-en un autre.");
      const r = await auth("signup", { email, password: mdp, data: { pseudo: p } });
      if (!r.access_token) throw new Error("Compte créé, mais la confirmation par e-mail est activée : ouvre le mail reçu, puis connecte-toi.");
      const s = garder(r);
      await ecrirePseudo(s, p);
      await apresConnexion(s);
      return s;
    },
    // pour un compte créé avant les pseudos
    async choisirPseudo(pseudo) {
      const p = normPseudo(pseudo);
      verifPseudo(p);
      const s = await jeton();
      if (!s) throw new Error("Reconnecte-toi d'abord.");
      if (p !== (s.pseudo || "") && !(await rpc("pseudo_libre", { p }))) throw new Error("Ce pseudo est déjà pris. Choisis-en un autre.");
      await ecrirePseudo(s, p);
      return p;
    },
    deconnexion() { ecrireSess(null); try { sessionStorage.removeItem("capes:ok"); sessionStorage.removeItem(LU); } catch (e) {} },
    // appelé à chaque modification de la progression
    modifie() { if (!actif || !lireSess()) return; clearTimeout(envoi); envoi = setTimeout(pousser, 1500); },
    envoyerMaintenant: pousser
  };
  window.addEventListener("pagehide", () => { if (actif && lireSess() && envoi) { clearTimeout(envoi); pousser(); } });
})();
