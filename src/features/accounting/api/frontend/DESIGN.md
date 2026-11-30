# Design system (stand-in)

Built from the session 6 lecture excerpt and extended by the Accounting team. Replace with the shared DESIGN.md once the frontend group publishes it.

## Rules

- Use only the variables in `tokens.css`. No other colours, fonts, sizes or spacing.
- Font: `--font-family`, `--font-size-base`, `--line-height`. Page title `--font-size-h1`, section title `--font-size-h2`, hints `--font-size-small` in `--color-text-muted`.
- Layout: one column, max width `--content-max-width`, padding `--space-4`. Space between sections `--space-5`, between fields `--space-3`.

## Components

- **Button:** primary (background `--color-primary`, text `--color-on-primary`, hover `--color-primary-hover`) or secondary (white, border and text `--color-primary`). Radius `--radius`, padding `--space-2` `--space-3`. Disabled: opacity 0.6, no hover. The name says what it does ("Book payment", not "OK").
- **Input:** label above (bold), optional hint below the label, error text below the input in `--color-error`. Border `--color-border`; with an error, border `--color-error`. Radius `--radius`.
- **Select:** like Input.
- **Status badge:** text always visible, background tint + text colour. Open: `--color-warning` on `--color-warning-bg`. Paid: `--color-success` on `--color-success-bg`. Refunded: `--color-neutral` on `--color-neutral-bg`.
- **Message box:** full width, radius `--radius`, padding `--space-3`, left border 4px in the text colour. Text starts with its type: "Error:" (`--color-error` on `--color-error-bg`), "Success:" (`--color-success` on `--color-success-bg`), info has no prefix (`--color-info` on `--color-info-bg`).
- **Table:** header row on `--color-surface`, bold; 1px rows in `--color-border`; cell padding `--space-2`. Amounts right-aligned.
- **Link:** `--color-primary`, underlined.

## Accessibility

- Every input has a visible label. Every action is a real button or link.
- Visible focus on every button, link, input and select: outline `--focus-outline`, offset 2px. Headings and message boxes that receive focus from the page show no outline.
- Never use colour alone: errors have text, badges have text.
- Loading and result messages are announced to screen readers.

## Wording

- Errors say what happened and what to do next: "Invoice INV-2000 not found. Please check the ID."
- Short sentences, no technical terms or status codes on the page.
- Amounts: `534.31 EUR`. IDs exactly as the API sends them.
