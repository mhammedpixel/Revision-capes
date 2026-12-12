# Site de révision CAPES histoire-géographie 2027

Site statique (HTML, CSS, JavaScript, sans build) publié sur GitHub Pages. Tout est en français, pensé d'abord pour le téléphone.

## Fichiers

- `index.html`, `style.css`, `app.js` : le moteur du site. On n'y touche pas pour ajouter du contenu.
- `contenu/themes.js` : la liste des 16 thèmes et l'empreinte SHA-256 du code d'accès.
- `contenu/<id>-<nom>.js` : un fichier par thème rédigé (ex. `g3-environnement.js`).

## Ajouter ou compléter un thème

1. Créer `contenu/<id>-<nom>.js` sur le modèle de `g3-environnement.js` : `CONTENU.<id> = { intro, lecons, quiz, exercices, sources }`.
2. Dans `contenu/themes.js`, remplir le champ `fichier` du thème. Tant qu'il est vide, l'accueil affiche « Bientôt ».

### Format

- `lecons` : liste de chapitres `{ titre, texte: [paragraphes], points?: [..], parties?: [{titre, texte, points?}], retenir?: [..], notions?: [{mot, def}], chrono?: [{date, evt}], auteurs?: [..], encadre?: {titre, texte}, encadres?: [{titre, texte}] }`. Un sommaire est généré automatiquement.
- Chronologie : l'onglet range les `chrono` par année. Avant J.-C., mettre `avjc: true` dans `CONTENU.<id>` (thème entièrement avant notre ère) ou écrire « av. J.-C. » dans la date ; un repère peut aussi porter `annee` (nombre, négatif avant J.-C.) pour forcer le classement (ex. Rome, qui mêle les deux ères).
- `quiz` : liste de `{ q, choix: [..], bonne: index (à partir de 0), expl }`. Vrai ou faux : `choix: ["Vrai", "Faux"]`.
- `exercices` : liste d'objets avec un `type` :
  - `chrono` : `items: [{date, evt}]` **dans l'ordre correct** (le site les mélange).
  - `cartes` : `cartes: [{recto, verso}]`.
  - `dissertation` : `sujet`, `conseils?`, `corrige: { definitions?, problematique?, plan: [{titre, sous: [..]}], exemples? }`.
  - `document` : `document: {titre, texte: [..], source}`, `questions: [{q, r}]`.
  - `redaction` (exercice de méthode : « Fais une intro pour ce sujet ») : `titre`, `sujet`, `consigne?`, `conseils?: [..]`, `corrige: { texte: [..], points?: [..] }`. La réponse tapée est gardée sur l'appareil.
- `zoom` (onglet « Zoom ») : `CONTENU.<id>.zoom = [{type: "personnage"|"evenement", nom, date?, texte: [phrases tirées des leçons], chapitres: [titres]}]`, ajouté en fin de fichier entre `// ZOOM-DEBUT` et `// ZOOM-FIN`. Uniquement des phrases reprises des leçons, rien d'inventé. L'onglet n'apparaît que si `zoom` existe.
- Dans les textes : `**gras**` et `*italique*` seulement. Pas de HTML.
- Renvois aux sources (comme sur HAL) : `refs: { r1: "Auteur, *Titre*, éditeur, chap. …, § …", r2: "Notes de cours de M’hammed." }` dans `CONTENU.<id>`, et `[^r1]` à la fin d'un paragraphe ou d'un point. Le site affiche un petit chiffre (rang de la clé dans `refs`) ; un appui ouvre une bulle avec la référence. Un `src: "r1"` (ou `["r1","r2"]`) sur une leçon, une partie ou un encadré ajoute le renvoi à tous ses paragraphes qui n'en ont pas.

## Règles de contenu

- Ne rédiger qu'à partir des sources fournies par M'hammed (cours, photos de livres) et de celles qu'il autorise. Citer la source dans `sources`.
- Paraphraser, ne pas recopier de longs passages des manuels.
- Ne jamais inventer de document historique, même pour s'entraîner : un exercice `document` utilise uniquement un extrait authentique tiré des sources fournies, avec sa référence dans `source`.
- Ne pas inventer de contenu pour les thèmes vides.

## Code d'accès

Le code n'est pas stocké en clair : `CODE_ACCES_SHA256` contient son empreinte. Pour le changer : `echo -n "nouveaucode" | sha256sum`, puis coller le résultat. Cette protection décourage les curieux mais ne chiffre pas le contenu : les fichiers restent lisibles par quelqu'un qui connaît leur adresse.

## Publication

Demander l'accord de M'hammed avant toute création de dépôt ou publication.

## Cache des navigateurs

À chaque publication, changer le numéro `window.VERSION` et les `?v=` dans `index.html` (même valeur partout), pour que les téléphones chargent les nouveaux fichiers au lieu de la copie en cache.

## Audio

- `audio/<id>-NN.mp3` : résumés oraux (un par chapitre), voix de synthèse Kokoro `ff_siwis`, rédigés uniquement à partir des leçons. Les textes sources sont dans les fichiers du projet (`audio/scripts/`).
- `audio/audio.js` : `window.AUDIO = { <id>: [{titre, duree, fichier}] }`. L'onglet « Écouter » n'apparaît que si le thème y figure.
