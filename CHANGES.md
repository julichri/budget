# Changements — réorganisation 12.7

- Mise en forme des scripts de calcul, compte, modales et rendu, en préservant les littéraux de gabarit; les fonctions de rendu sont maintenant réparties par écran et helpers partagés, en scripts classiques dans leur ordre de dépendance. `render.js` est conservé comme source de compatibilité pour les tests consommateurs et outils existants.
- Consolidation des feuilles de style historiques dans `css/base.css`, dans l’ordre de cascade initial; suppression des fichiers CSS fragmentés.
- Clarification des noms des scripts de compatibilité du badge d’hébergement et des réglages du QR de partage.
- Ajout de `package.json` et du lanceur de tests Node `tests/run.cjs`; la suite reste sans dépendance. Service worker actualisé et script Cloudflare dédupliqué.
- `data-actions.js` demeure groupé: le découpage par domaine n’a pas été entrepris afin de ne pas modifier les effets de chargement et l’ordre des fonctions sans couverture dédiée.

# Changements — réorganisation 12.7

- Mise en forme des scripts de calcul, compte, modales et rendu, en préservant les littéraux de gabarit; les fonctions de rendu sont maintenant réparties par écran et helpers partagés, en scripts classiques dans leur ordre de dépendance. `render.js` est conservé comme source de compatibilité pour les tests consommateurs et outils existants.
- Consolidation des feuilles de style historiques dans `css/base.css`, dans l’ordre de cascade initial; suppression des fichiers CSS fragmentés.
- Clarification des noms des scripts de compatibilité du badge d’hébergement et des réglages du QR de partage.
- Ajout de `package.json` et du lanceur de tests Node `tests/run.cjs`; la suite reste sans dépendance. Service worker actualisé et script Cloudflare dédupliqué.
- `data-actions.js` demeure groupé: le découpage par domaine n’a pas été entrepris afin de ne pas modifier les effets de chargement et l’ordre des fonctions sans couverture dédiée.

## Accueil v5 · règle 50/30/20

- Synthèse du foyer rendue plus compacte, en conservant le solde de fin de mois, les revenus et les dépenses.
- La règle 50/30/20 est intégrée à l’Accueil et son onglet dédié est retiré. Le module propose les vues Foyer, Julien et Carla ; les trois catégories s’ouvrent pour présenter les éléments inclus.
- En vue Foyer, les barres montrent le cumul coloré rose (Carla) et bleu (Julien), avec légende et détail par personne. Les vues individuelles emploient uniquement la couleur du membre.
- Test dédié ajouté pour les vues, les montants attribués, les détails, les couleurs et la suppression de l’ancien onglet. Cache PWA incrémenté à `a-deux-budget-reorganise-v73`.

# Changes

## Unified expense month selector

- Replaced the read-only month indicator and prompt-based **Déplacer vers un autre mois…** control with one dropdown in the expense create/edit form. It offers previous/current/next month using French month/year labels and `YYYY-MM` values, including year rollover.
- New expenses are saved to the selected month. The month shown when the form opened remains captured, and saving is blocked if global month navigation changed while the form was open.
- Editing an expense and selecting a different month reuses the existing confirmed transfer action. Existing collision refusal, date clipping, transfer of month-scoped payment data, and Supabase target-first write behavior remain in effect.
- Bumped the service-worker cache to `a-deux-budget-reorganise-v30`.
- Extended `tests/month-transfer.test.cjs` with previous/current/next month window assertions around December and January.

## Existing November expenses → December

1. Open November using the month arrows.
2. Open the expense for editing and choose December in **Mois de cette dépense**.
3. Confirm the transfer. The expense and its month-specific payment data move; dates are clipped to valid days in the target month. A duplicate identifier in December blocks the move.
4. Verify the expense in December. In production, Supabase must be connected.

No backend migration is required.

## Détail de la dette partenaire dans le Suivi

- Le modal d’une catégorie (ou du total) expose les sources comptées dans le segment jaune, avec badge jaune « Dette partenaire » par ligne et ligne de total. La ventilation par catégorie et entre sources utilise une répartition au centime, de sorte que les montants listés égalent le segment de dette correspondant.
- Le segment jaune continue à reprendre `settlement().net` après remboursement : avances portant sur des dépenses attribuées à l’autre partenaire, part partenaire des dépenses communes en mode avance et ajustement logement, moins les remboursements. La dette nette est répartie entre catégories au prorata des sources dans le sens du solde.
- La dette partenaire apparaît seulement après paiement effectif : les paiements partiels/multiples génèrent une dette au prorata des montants effectivement payés, plafonnée à la dépense et arrondie au centime. Les dépenses en mode « parts » ne créent pas de dette d’avance.
- Les segments jaunes montrent le solde restant côté créancier; la part remboursée apparaît en rose côté débiteur. Le remboursement réduit le jaune sans soustraire la part de dépense attribuée à Carla de ses totaux.
- Ajout du test `settlement-paid-status.test.cjs`; cache service worker `v32`.
- Décision d'affichage : le rose décrit un flux de remboursement distinct, pas une deuxième dépense à ajouter aux totaux; les parts de dépense restent comptabilisées dans les totaux habituels des deux personnes. Les modales du créancier portent le libellé « Dette partenaire » et le montant jaune n'est pas ajouté aux totaux de dépenses de Julien.


## Filtres du détail Suivi et jours indicatifs de dépense

- Ajout des filtres **Tout** (par défaut), **Payé** et **Non payé** dans le détail Suivi. Le filtrage est limité aux lignes; les totaux payés/prévus/restants et la ventilation de dette partenaire demeurent les totaux globaux affichés avant filtrage.
- Dans le formulaire de dépense, le jour indicatif est présenté en champ désactivé/grisé pour les dépenses communes et multiples. Une dépense multiple affiche le jour source + 1; la valeur est plafonnée au dernier jour du mois (par exemple 31 en janvier reste 31). Une dépense commune reprend son jour courant. Le champ source existant est préservé à l’enregistrement.
- Cache du service worker incrémenté à `a-deux-budget-reorganise-v33`.
- Test ajouté pour la présence et le comportement par attribut du filtre statut dans le détail Suivi.


## Indicateur de sélection des filtres du détail Suivi

- Le bouton actif dans le modal détail Suivi reçoit une classe d'état dédiée tout en conservant `aria-pressed` et le filtrage existant des lignes.
- Couleurs de sélection : vert pour **Payé**, orange/rouge pour **Non payé**, et bleu/menthe neutre pour **Tout**.
- Test `suivi-status-filter.test.cjs` étendu pour vérifier l'activation des classes et les styles associés.
- Cache du service worker incrémenté à `a-deux-budget-reorganise-v34`.


## Ajustement des frais de logement dans le Suivi

- La ligne « Ajustement frais logement » est identifiée comme un coût calculé de logement, pas comme une avance/une dette partenaire.
- Elle figure dans le détail Essentiels/Logement et du total uniquement chez la personne débitrice, avec le bénéficiaire et le montant explicites. Le signe de `housingSplit().owed` détermine le débiteur.
- Elle est exclue du segment jaune, de ses sources et du détail « Dette partenaire »; le calcul général `settlement().net` reste inchangé. Le partage signé par personne s’annule sur le total foyer.
- Ajout du test `housing-adjustment-suivi.test.cjs`; cache service worker incrémenté à `a-deux-budget-reorganise-v35`.


## Réconciliation du détail de la dette partenaire

- Le détail de la carte « Dette partenaire · mois complet » présente les sources de règlement signées et réconcilie avance Julien→Carla, avance Carla→Julien, remboursements et ajustement logement avec le total affiché. Les lignes « Remboursements » et « Ajustement logement » sont explicites; l’ajustement reste un coût logement, pas une avance ni une source jaune.
- Corrigé le calcul de part partenaire pour les dépenses individuelles interprétées via leurs parts, et le rendu de part partagée en mode avance afin que l’EDF payé par Julien compte la part Carla et que les dépenses Julien payées par Carla soient soustraites.
- Ajout du test `partner-debt-reconciliation.test.cjs` (reconciliation 513,59 €); cache service worker incrémenté à `a-deux-budget-reorganise-v37`.


## Dette partenaire · Accueil (v38)

- La carte « Dette partenaire · mois complet » inclut désormais les sources payées et les soldes à venir, nets des remboursements. Le sous-titre distingue les montants nets déjà payés et à venir.
- Le détail de carte utilise le même périmètre de mois complet et continue à réconcilier toutes les lignes avec le total. L’ajustement frais logement reste un coût logement unique et distinct des avances. Le Suivi conserve le règlement payé uniquement.
- Les versements fractionnaires sont cumulés par dépense avant arrondi; compatibilité des anciens partages COM/J conservée et testée.
- Ajout de `partner-debt-paid-upcoming.test.cjs`; cache service worker incrémenté de v37 à v38.


## Masquer la dette restante automatique dans Dépenses (v39)

- L’onglet **Dépenses** n’affiche plus les opérations de compte automatiques qui représentent la « dette restante » (rôles `remaining-*` et `default-*`).
- Les écritures de remboursement payées/reçues restent visibles. Seul le filtrage de la liste Dépenses est modifié; les calculs de règlement, la carte et le détail de dette partenaire, Suivi, totaux et projection de compte restent inchangés.
- Ajout du test `expense-hide-remaining-account-operations.test.cjs`; cache du service worker incrémenté de v38 à v39.


## Dette partenaire Suivi : afficher le non-remboursé par créancier (v40)

- Le jaune Suivi suit séparément les avances payées de Julien et de Carla, et déduit seulement les remboursements adressés à chaque créancier. Les remboursements sont affectés FIFO aux sources de dette existantes, en centimes; les soldes croisés ne se compensent donc plus dans l’affichage jaune. `settlement()` n’est pas modifié.
- Les modales de catégorie et Total n’affichent plus de lignes par dépense pour les avances payées : elles montrent des lignes synthétiques « Dette partenaire (non remboursée) » agrégées par catégorie/partenaire; les montants remboursés restent distincts en rose au débiteur. Le jaune reste informatif, hors totaux dépense. Accueil et Dépenses inchangés.
- Ajout du test `suivi-partner-debt-unreimbursed.test.cjs` pour 160 € avancés/100 € remboursés (60 € restants) et 90 € dans l’autre sens; cache service worker incrémenté de v39 à v40.


## Détail cliquable des avances non remboursées du Suivi (v41)

- Le montant jaune synthétique dans les modales de catégorie du Suivi ouvre maintenant une vue détaillée des dépenses avancées concernées : date, nom, montant complet, part partenaire, remboursement FIFO déjà imputé et solde restant. Le bouton est utilisable au clavier et identifiable visuellement comme cliquable.
- Le détail reste explicatif : les totaux jaunes n’entrent pas dans les dépenses; `settlement()`, la carte Accueil et l’onglet Dépenses ne sont pas modifiés.
- Test `suivi-partner-debt-unreimbursed.test.cjs` étendu pour vérifier le détail par dépense et sa réconciliation FIFO; cache du service worker incrémenté de v40 à v41.

## Update · trésorerie restante et champ date d’effet
- Suppression du champ « Date d’effet » de l’en-tête et du code d’initialisation associé; les règles CSS et l’identifiant de cache PWA ont été ajustés. Les calculs qui utilisent la notion de date effective pour la courbe de Suivi restent inchangés (nom local clarifié).
- Ajout à l’Accueil d’un encadré donnant, pour Julien et Carla et pour le foyer, les revenus restant à recevoir, les dépenses restant à sortir et le solde prévisionnel du mois.
- Revenus restants : montants des revenus actifs du mois non marqués reçus. Dépenses restantes : part de la personne (fonction `shares`) moins ses paiements enregistrés (fonction `ownPaid`), plafonnée à zéro. Calculs effectués au centime.
- Les tests de l’ancien encadré de dette sur l’Accueil ont été remplacés par des assertions sur la nouvelle carte et un test de calcul avec revenus reçus/en attente et dépenses payées, à parts et multiples.

## Accueil v4 · solde de fin de mois et nouvelle hiérarchie

- Refonte de l’Accueil : synthèse foyer en tête, puis une carte Julien et une carte Carla côte à côte sur grand écran, empilées sur mobile.
- Le solde de fin de mois (chaque personne et foyer) est calculé sur le total des revenus mensuels moins le total des dépenses mensuelles, sans dépendre des montants restant à recevoir/payer.
- Les cartes par personne détaillent revenus totaux, déjà reçus et à recevoir, dépenses totales, déjà payées et restant à payer, ainsi que le solde signé avec couleur positive/négative. Les montants totaux restent cliquables pour le détail.
- Conservés les autres contenus existants de l’Accueil; aucun sélecteur de personne, carte Dette partenaire / Remboursement ni Date d’effet n’est réintroduit.
- Test ajouté/étendu pour vérifier l’équation du solde Julien, Carla et foyer, notamment avec revenus déjà reçus et dépenses déjà payées. Cache PWA incrémenté à `a-deux-budget-reorganise-v72`.

## Récurrence à l’édition (v77)

- Les récurrences historiques (champs `recurrence`/`recurrenceStart`) combinées à `activeMonths: []` étaient masquées comme « Aucune récurrence » dans les formulaires d’édition; le modal ne reprenait aucun mois et l’enregistrement pouvait effacer l’ancien rythme. Même les mois calculés par l’ancien rendu ne représentaient pas la cadence réelle lorsque l’intervalle traversait l’année.
- Le formulaire restitue maintenant fréquence, mois de départ et fin, pré-remplit la sélection mensuelle dans le modal et conserve les données historiques si les mois ne sont pas touchés. Une sélection modifiée est enregistrée au format courant (`activeMonths`). La génération et l’affichage des anciens rythmes sont corrigés sans changer le format existant.
- Test de régression : affichage édition, valeurs modales cochées, conservation à l’enregistrement, conversion après changement et génération sur changement d’année/date de fin. Cache PWA incrémenté de `v76` à `v77`.
- Comparaison v3–v8 : code modal et génération identiques; régression introduite dans la version antérieure à v3 qui est conservée dans tous ces archives, pas par la règle 50/30/20, le réordonnancement des onglets ni la refonte Accueil.

## Historique compact et commandes de récurrence (v78)

- Suivi : l’historique des soldes saisis est maintenant regroupé par date décroissante, avec les personnes affichées en lignes compactes (Julien bleu, Carla rose). La date et le montant ne sont modifiables qu’après activation du crayon; Valider/Annuler et Supprimer (avec confirmation) apparaissent dans ce mode. Les fonctions de sauvegarde et le modèle de données existants sont conservés.
- Dépenses : chaque dépense reprend la même synthèse de récurrence que Revenus, y compris l’affichage des règles historiques avec `activeMonths` vide.
- Modales de récurrence Revenus/Dépenses : le bouton « Supprimer la récurrence », uniquement lorsque la règle existe, supprime cadence et date de fin après confirmation; les mois déjà générés restent inchangés.
- Tests Suivi et récurrence étendus; cache du service worker incrémenté de v77 à v78.

## v11 · propagation et navigation mobile
- Les entêtes sticky de date/total et le bouton flottant restent dégagés de la navigation fixe et de la zone de sécurité mobile.
- Les modifications des dépenses et revenus récurrents se propagent aux occurrences futures non réglées, reçues/payées, sans modifier les mois passés; la suppression de la récurrence retire les occurrences futures non réglées. Les occurrences payées/reçues restent conservées.
- Les suppressions directes d’une dépense ou d’un revenu récurrent gardent une confirmation et suppriment aussi les occurrences futures non réglées.
- Identité partagée des occurrences via `recurrenceSourceId`; cache du service worker incrémenté.

## 12.7.x — Solde du jour du Suivi
- Les champs « Solde aujourd’hui » de la simulation Suivi sont reconstruits depuis le dernier solde réel individuel enregistré, en rejouant uniquement les revenus reçus et dépenses payées/comptabilisées de cette personne entre la date du solde et aujourd’hui.
- Convention d’ancrage : les flux datés le jour du solde sont exclus (le solde réel saisi représente déjà le solde constaté ce jour-là) ; les dates strictement postérieures sont incluses. Les lignes construites par les helpers Suivi existants préservent la ventilation partagée et les dates de paiement.
- Une saisie manuelle reste prioritaire ; le bouton +/− continue de modifier le champ via son événement de saisie.
- Ajout d’un test de régression du recalage par personne, incluant flux de date d’ancrage, flux futurs et opérations non payées.

## Suivi · dates d’affichage et ordre chronologique (v83)

- Les dépenses « chacun sa part » affichent, tant qu’une part reste impayée, la plus ancienne date prévisionnelle des parts impayées; lorsque les deux parts sont payées, elles reprennent la date payée la plus tardive.
- Pour une dépense individuelle à paiements multiples encore partiellement impayée, la ligne est placée à `max(date prévisionnelle, demain)` si le solde actuel de la personne propriétaire (ou du payeur par défaut) est positif. Le solde est celui reconstitué à date dans la projection des comptes Suivi. Lorsque ce solde est nul/négatif — ou qu’il ne reste rien à payer — la date affichée est la dernière date de paiement connue. Une date prévisionnelle absente aboutit à demain pour une dépense non réglée.
- Interprétation explicite de « J+1 » : demain au calendrier (et non le jour suivant dans le même mois), donc le 1er du mois suivant au dernier jour du mois. La date prévisionnelle d’un paiement multiple est reportée à demain si elle est passée; une date future reste inchangée.
- Le tri des lignes comparait déjà les dates ISO complètes, mais le rendu des groupes suivait uniquement l’ordre reçu et n’imposait pas lui-même l’ordre chronologique. À l’approche d’un changement de mois, les libellés compacts (« Le 1 ») pouvaient ainsi sembler mal placés. Le rendu des groupes trie maintenant explicitement leur clé date complète; les totaux restent calculés sur les lignes du groupe.
- Ajout de tests de régression pour les paiements partagés, paiements multiples, absence de date, passage de mois, ordre des groupes et totaux. Cache du service worker incrémenté à v83.


## Ordre strict des groupes Jour de prélèvement (v83)

- Cause constatée : le rendu des groupes reprenait l’ordre des lignes en entrée et ne garantissait pas à lui seul un ordre chronologique, bien que le tri des lignes utilise déjà les dates ISO complètes. La liste Dépenses correspond au mois sélectionné (mois affiché en en-tête), mais une échéance effective « demain » au dernier jour du mois peut tomber le 1er du mois suivant; l’ordre est donc celui des dates complètes, pas celui du seul numéro du jour.
- Le rendu des groupes Jour de prélèvement regroupe par clé date complète (`YYYY-MM-DD`) puis trie explicitement les groupes par cette clé. Deux dates ayant le même numéro de jour (p. ex. 1er décembre et 1er janvier) demeurent distinctes; les dépenses sans date valide restent à la fin. Le tri préalable des lignes continue de suivre les dates effectives.
- Test de régression ajouté pour fournir des lignes désordonnées, vérifier les clés complètes et l’ordre chronologique, y compris deux « Le 1 » autour du passage de mois. Cache du service worker conservé à v83.
