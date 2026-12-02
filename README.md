# À deux — Budget

Application budget mobile statique (HTML/CSS/JavaScript classique) avec mode PWA.

## Structure
- `index.html` : interface, markup et chargement ordonné des scripts.
- `css/base.css` et `css/overrides/` : styles extraits par contexte (test, suivi, synthèse, dépenses) et chargés dans l’ordre de cascade d’origine.
- `js/app.js`, `js/ui-compat.js` : script principal et compatibilité UI, chargés comme scripts classiques.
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

Lancer les tests avec `for f in tests/*.cjs; do node "$f"; done` depuis ce dossier. Ils couvrent le transfert mensuel, le détail de dette au centime, le statut de paiement de la dette partenaire et les contrôles de statut du détail Suivi (y compris la couleur active), le jour indicatif des dépenses et le traitement des frais de logement.

Dans le détail d’une catégorie ou du total du Suivi, les filtres **Payé**, **Non payé** et **Tout** ne masquent que les lignes; les totaux affichés (payé à date, prévu, reste et dette partenaire) restent inchangés pour garder leur périmètre global. Le filtre actif est repéré par une couleur : vert pour **Payé**, orange/rouge pour **Non payé** et bleu/menthe neutre pour **Tout**. Dans le formulaire de dépense, le jour indicatif des dépenses communes est affiché en lecture seule. Pour une dépense **Multiple**, le jour indicatif est le jour source + 1, plafonné au dernier jour du mois; le jour source existant est conservé lors de l’enregistrement.

## Dette partenaire dans le Suivi des dépenses

Le détail d’une catégorie ou du total affiche les sources de la part jaune **Dette partenaire**, ventilées par catégorie, ainsi que son total. Cette dette apparaît uniquement lorsque le paiement effectif est enregistré : les paiements partiels/multiples ne génèrent que la part partenaire effectivement payée, plafonnée au montant de la dépense et arrondie au centime. Une avance non payée ne crée donc aucune dette jaune. Les dépenses partagées en mode « parts » ne sont pas des avances.

Le remboursement réduit le jaune restant côté créancier; la part remboursée figure séparément en rose côté débiteur. Le rose décrit le flux de remboursement, pas une dépense supplémentaire : les parts de dépense restent dans les totaux habituels, y compris la part de Carla qu’elle ait remboursé ou non. Le montant jaune affiché dans les modales de Julien est libellé « Dette partenaire » et n’est pas ajouté à ses totaux de dépenses.


### Ajustement des frais de logement dans le Suivi

L’« Ajustement frais logement » est un coût de logement calculé depuis l’onglet Logement, et non une avance de dépenses. Dans le détail **Essentiels / Logement** (ou le détail total), la ligne apparaît uniquement chez la personne débitrice, avec son montant absolu et la personne bénéficiaire. Elle n’est pas une ligne de dette partenaire jaune. Les montants d’ajustement opposés restent signés dans les totaux individuels d’Essentiels et s’annulent sur le total du foyer; le règlement global demeure inchangé.
