# À deux — Budget

Application budget mobile statique (HTML/CSS/JavaScript classique) avec mode PWA.

## Structure
- `index.html` : interface, markup et chargement ordonné des scripts.
- `css/base.css` : feuille de styles consolidée; les anciens styles de surcharge sont intégrés à la suite dans leur ordre de cascade historique.
- `js/app.js`, `js/netlify-badge-compat.js` : script principal et compatibilité de masquage des badges Netlify, chargés comme scripts classiques.
- `js/share-qr-settings.js` : génération du QR code de partage de la configuration.
- `js/views/` : `shared-view-helpers.js` précède les scripts classiques par écran (`housing-view.js`, `home-view.js`, `expenses-view.js`, `suivi-view.js`, `income-view.js`, `tracking-view.js`, `settings-view.js`); modales et suivi mensuel sont partagés.
- `assets/icons/` : icônes de l’application.
- `manifest.json`, `sw.js` : installation PWA et cache hors ligne.
- `docs/` : schéma SQL et instructions Supabase.

## Base en ligne
Créer un projet Supabase, exécuter `docs/supabase_schema.sql` dans le SQL Editor, puis saisir l’URL du projet, la clé publique `anon` et le code foyer dans **Réglages**. Ne jamais utiliser la clé `service_role`. Les détails et limites de sécurité sont dans `docs/README_SUPABASE.md`.

## Déploiement
Publier le contenu de ce dossier sur un hébergement statique HTTPS (ou servir `index.html` localement). Le service worker/PWA n’est actif qu’en contexte sécurisé; l’ouverture directe `file://` reste possible pour l’application, sans service worker.

## Choisir ou déplacer le mois d’une dépense

Le formulaire de création et de modification présente un unique menu **Mois de cette dépense**, avec les mois précédent, courant et suivant par rapport au mois sélectionné à l’ouverture (noms français et année). Pour une nouvelle dépense, le choix définit le mois de sauvegarde; le mois d’ouverture reste capturé et la sauvegarde est refusée si la navigation globale change pendant que le formulaire est ouvert. Pour une dépense existante, choisir un autre mois demande confirmation puis déplace la dépense et ses champs de paiement mensuels; les dates sont ajustées au mois cible. Un identifiant déjà présent dans le mois cible bloque le transfert. En production, le déplacement et la sauvegarde dans un autre mois nécessitent une connexion Supabase.

## Tests

Lancer les 32 tests avec `npm test` (ou `node tests/run.cjs`) depuis ce dossier; le lanceur utilise uniquement Node.js, sans dépendance. Ils couvrent le transfert mensuel, le détail de dette au centime, le statut de paiement de la dette partenaire et les contrôles de statut du détail Suivi (y compris la couleur active), le jour indicatif des dépenses et le traitement des frais de logement et la réconciliation des sources de dette partenaire au centime.

Dans le détail d’une catégorie ou du total du Suivi, les filtres **Payé**, **Non payé** et **Tout** ne masquent que les lignes; les totaux affichés (payé à date, prévu, reste et dette partenaire) restent inchangés pour garder leur périmètre global. Le filtre actif est repéré par une couleur : vert pour **Payé**, orange/rouge pour **Non payé** et bleu/menthe neutre pour **Tout**. Dans le formulaire de dépense, le jour indicatif des dépenses communes est affiché en lecture seule. Pour une dépense **Multiple**, le jour indicatif est le jour source + 1, plafonné au dernier jour du mois; le jour source existant est conservé lors de l’enregistrement.

## Dette partenaire dans le Suivi des dépenses

Dans Suivi, le jaune représente uniquement les avances effectivement payées et encore non remboursées. Chaque créancier est calculé séparément : les remboursements sont affectés FIFO aux avances de ce créancier (dans l’ordre des sources renvoyées par `settlement()`), plafonnés au total de ses avances. Ainsi, les créances croisées ne s’annulent pas visuellement même si le règlement global reste net. Le jaune n’est pas ajouté aux totaux de dépenses. La part remboursée apparaît en rose du côté du débiteur.

Dans les modales Essentiels, Loisirs, Épargne et Total, les parts individuelles restent des lignes normales (à payer ou payées selon leur état). Les anciennes lignes synthétiques par dépense et badges de dette partenaire ne sont plus affichés. Le total « Dette partenaire » reste consultable dans le résumé du détail; les sources et leur historique de remboursement sont gérés dans l’onglet Remboursements.
