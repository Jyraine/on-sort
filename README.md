# On sort ?

Le site de Mathieu et Laura pour choisir leurs sorties en Île-de-France : on swipe chacun de son côté, et ce qui plaît aux deux arrive dans « À faire ». Chaque lundi matin, de nouvelles sorties sont ajoutées automatiquement.

Tout est en HTML, CSS et JavaScript, sans outil de compilation. La page est servie par GitHub Pages, les choix (swipes, dates prévues, goûts) sont stockés dans Supabase. Les deux sont gratuits pour cet usage.

## Comment ça marche
| Élément | Où |
| --- | --- |
| La liste des sorties | `data/activities.json`, mise à jour chaque lundi par la tâche planifiée de Claude |
| Le récap de la semaine | `data/recap.json` |
| Swipes, dates prévues, sorties faites, goûts communs | Supabase (tables `swipes`, `plans`, `prefs`) |
| Images des sorties | l'aperçu officiel de la page propre à chaque sortie (champ `page` : fiche Allociné, page du théâtre ou du musée), récupéré une fois via Microlink puis gardé dans la table `previews` |
| Qui peut se connecter | la table `members` de Supabase |

## Ajouter une personne
1. Supabase, **Table Editor**, table `members`, **Insert row** : son adresse e-mail et son prénom.
2. Elle ouvre le site, saisit son adresse et un mot de passe, puis clique sur **Créer mon compte**.
3. Elle confirme son adresse avec le lien reçu par e-mail, puis se connecte.

## Installer sur l'iPhone
Ouvre le site dans **Safari**, touche **Partager**, puis **Sur l'écran d'accueil**.

## À savoir
- **Pause de Supabase** : un projet gratuit sans activité pendant une semaine est mis en pause. Le workflow `.github/workflows/supabase-reveil.yml` lit la base tous les 2 jours pour l'éviter. S'il échoue, GitHub t'envoie un e-mail : relance le projet depuis le tableau de bord Supabase (« Resume project »).
- **Images** : l'offre gratuite de Microlink permet 25 recherches par jour ; le site en utilise au plus 20 par jour et par téléphone, et chaque image n'est cherchée qu'une fois. Quand une page n'a pas d'aperçu, la sortie garde son illustration.
- **Calendrier** : le bouton « Ajouter » télécharge un fichier `.ics` que l'iPhone ouvre dans Calendrier, avec un rappel 3 h avant.

## Fichiers
| Fichier | Rôle |
| --- | --- |
| `index.html` | Le site entier |
| `config.js` | Adresse et clé publique du projet Supabase |
| `schema.sql` | Tables et règles d'accès (à exécuter une fois dans Supabase) |
| `data/` | Sorties et récap de la semaine |
| `manifest.webmanifest`, `icon-*.png`, `apple-touch-icon.png` | Installation sur l'écran d'accueil |
