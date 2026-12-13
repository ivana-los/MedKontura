# UX pass for the final presentation — what changed and why

Design references used: OHIF Viewer, 3D Slicer (Segment Editor), RadiAnt, Horos/OsiriX (labelled toolbars,
mode banner, undo), Google/Gmail ("Врати" toast), Nielsen heuristics #1 (visibility of status), #3 (user control / undo),
#5 (error prevention), #6 (recognition over recall).

## 1. Contour actions moved next to the tools
- New **contour bar** directly under the view tools: `Уреди контура [E]` → while editing: `Назад / Напред`, `Нова контура [D]`,
  `Исчисти слајс`, `Врати на AI`, `Готово`. Before, these sat below the fold of the right panel (at 860px height "Готово" was not even visible).
- If no contour exists yet, the same bar offers `Генерирај контура со AI`.
- Edit mode is now unmistakable: pulsing blue frame around the scan, bottom banner "Уредување · слајс N" with the mouse hint and a `Готово` button, tinted toolbar.

## 2. Icons + words instead of guessing
- Tools are labelled (Контраст / Помести / Зум) with captions per group. The Zoom *tool* and zoom-in button no longer share the same icon.
- `Врати` (which only reset contrast and looked like "undo my contour") → `⟲ Оригинал` with tooltip. The contour one is `Врати на AI`.
- Window presets show which one is active. "Контури" eye now sits in the Приказ group.
- Right panel / header buttons: `Зачувај` (disk), `Извези ▾` (instead of cryptic "Маски" / "PNG" with a plain description of each), statuses all have icons (not colour only).

## 3. Safety nets a doctor expects
- **Undo / redo** (Ctrl+Z / Ctrl+Shift+Z) for every edit — drag, add point, delete point, new contour, clear slice, reset to AI. Previously only a destructive "Врати сè".
- **Toasts with "Врати"** for: save, approve, reject, clear slice, reset. Save previously gave no feedback at all.
- **Confirmations** for: delete a saved result, regenerate over unapproved edits, leaving with unsaved changes (+ browser unload guard).
- Unsaved-changes indicator in the header.

## 4. Orientation / trust
- Patient name + ID + study date always visible in the header (before: hidden inside a collapsed panel).
- R / L markers on the image; the organ descriptions already use radiological convention.
- "Next step" sentence for every state in the right panel; panel reordered to workflow (organ → generate → result → decision → saved → metrics).
- Organ list: visible checkboxes (what was a hidden multi-select), status text per row.
- Metrics: "check these slices" are now real chips; empty "accuracy" heading hidden.
- Help popover (mouse + keyboard cheat sheet) replaces the grey 11px line that was unreadable on black.
- Upload: 3-step strip; remaining English strings translated (upload, errors).

## 5. Bugs found on the way
- `--t-line-strong` and `--t-hover` CSS variables were referenced but never defined → hover states and the upload dropzone border were invisible. Defined for both themes.
- While drawing a new contour the existing contour vanished. It now stays visible.
- `<html lang>` was `en`.

## Not done (ideas for the pitch / next sprint)
- Jump to previous/next slice that has a contour; interpolate between edited slices.
- Brush / eraser tool in addition to point editing.
- Onboarding tour on first launch; per-user saved layout.
- Backend: persist "rejected" (currently UI-only), and show who approved and when (audit trail).
- Real keyboard / screen-reader pass; tested here on 1280, 1440, 1920 widths in light and dark only.
