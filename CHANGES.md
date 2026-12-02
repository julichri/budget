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
