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
