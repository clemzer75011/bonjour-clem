# Bonjour Clem

Application web personnelle (PWA) pour tenir les objectifs de 2027 : pas, sommeil, séances salle et natation, temps d'écran, routines, pense-bête et agenda. Pensée pour l'iPhone, utilisable aussi sur PC.

- Fond noir, bleu glacier `#4DA3FF`, effet verre, police système d'Apple.
- Quatre écrans : Aujourd'hui, Semaine (bilan le dimanche), 2027 (grille de l'année, séries, records), Routines.
- Aucune dépendance, aucune étape de compilation : HTML, CSS et JavaScript simples.

## Comment ça marche

| Élément | Rôle |
|---|---|
| `index.html`, `styles.css`, `app.js` | L'application |
| `store.js` | Stockage : sur l'appareil, et sur Supabase si un serveur est relié dans Réglages |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installation sur l'écran d'accueil et ouverture hors ligne |
| `supabase/schema.sql` | Base de données, à coller une fois dans Supabase |
| `scriptable/BonjourClem-widget.js` | Widget d'écran d'accueil (app Scriptable) |

Les données d'Apple Santé ne sont pas lisibles par une app web. Des automatisations de l'app Raccourcis les envoient au serveur, et l'app les récupère à l'ouverture.

## Mise en route

### 1. Supabase (stockage)
1. Créer un compte sur supabase.com, puis un projet `bonjour-clem`, région Europe (Paris).
2. SQL Editor › New query : coller `supabase/schema.sql`, remplacer `CHANGE-MOI` en bas par ton code d'accès, puis Run.
3. Project Settings › API : noter l'adresse du projet (`https://xxxx.supabase.co`) et la clé `anon` publique.
4. Dans l'app : Réglages › remplir adresse, clé et code › Relier.

### 2. Raccourcis iOS
Chaque raccourci finit par l'action « Obtenir le contenu de l'URL » :
- URL : `https://xxxx.supabase.co/rest/v1/rpc/<fonction>`
- Méthode : POST
- En-têtes : `apikey` = clé anon, `Authorization` = `Bearer ` + clé anon, `Content-Type` = `application/json`
- Corps JSON : `p_secret` = ton code, plus les champs ci-dessous.

| Raccourci | Fonction | Champs | Déclenchement |
|---|---|---|---|
| Pas | `bc_ingest` | `p_steps` (somme des « Nombre de pas » d'aujourd'hui) | Automatisation toutes les heures de 8 h à 22 h, ou à l'ouverture de l'app |
| Sommeil | `bc_ingest` | `p_bed`, `p_wake` (HH:mm, échantillons « Analyse du sommeil » de la nuit) | Automatisation « Réveil » ou 9 h |
| Agenda | `bc_ingest` | `p_events` : liste de `{t, title, sub}` des événements du jour | Automatisation 6 h et à l'ouverture de l'app |
| Temps d'écran | `bc_ingest` | `p_screen_min` (« Demander une saisie », nombre de minutes) | Automatisation 22 h 30 |
| Séance | `bc_add_session` | `p_type` = `salle` ou `natation` | Widget Raccourcis, un tap |
| Pense-bête | `bc_add_todo` | `p_text` (« Dicter le texte ») | « Dis Siri, pense-bête » |

Liens directs dans l'app (pour un raccourci « Ouvrir l'URL ») : `#seance/salle`, `#seance/natation`, `#fait/ecrans`, `#ecran`.

### 3. Barre de commande
Le bouton flèche ouvre l'app Claude avec la phrase tapée ; Claude ajoute le rendez-vous au Google Agenda. Le bouton « + » ajoute directement la phrase au pense-bête.

### 4. Widget
Installer Scriptable, créer un script avec `scriptable/BonjourClem-widget.js`, remplir le bloc `CONFIG`, puis ajouter un widget Scriptable sur l'écran d'accueil.
