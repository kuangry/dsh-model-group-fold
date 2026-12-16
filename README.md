# Model group folding

A DeepSeek Harness Web plugin that makes each provider group in the composer's model menu foldable, so a relay station's model list stays closed until you open it.

## What it does

- Every provider group gets a disclosure chevron on its heading, even one holding a single model.
- A collapsed group shows how many visible models it holds next to the chevron, and the provider of the current model gets a blue-grey edge, so the active choice is findable at a glance.
- Each provider is a dark card: a single fine border, with the heading and its model rows sharing one continuous frame and the first row touching the heading; the whole menu uses three text levels and one radius scale.
- The search box shares the card surface, border and radius, and the list fades out at the bottom edge instead of hard-clipping while more groups are below.
- Click a heading to collapse or expand that group temporarily. Each time the menu is reopened it resets: only the provider of the current model is expanded, all others collapsed.
- **Right-click** a provider heading to open an action menu. Choose **Archive & fold** to store that provider in a persistent archive group at the bottom. Each archived provider starts folded and can still be expanded or collapsed with a left click on its heading; to restore one, **right-click it** and choose **Unarchive**.
- **Right-click a model** and choose **Hide this model** to hide just that model from the menu, persisted across sessions. **Right-click its provider** heading afterwards and the menu offers **Show hidden models**, which opens a menu with custom-drawn checkboxes: checked means shown, empty means hidden. Tick whichever rows you want; each click toggles one model, the menu stays open for multiple changes, and the heading shows a live shown/total count.
- The right-click menu is its own elevated surface: a fine line icon per item, the label in the middle, and a quiet second column on the right for the explanation or the count. It is pinned to the row you right-clicked, so scrolling the list carries the menu along with that row, and the menu closes once the row scrolls out of view, gets folded, or is archived. A menu that would not fit flips to the other side of the pointer instead of being clipped by the window or the model card.
- Whenever anything is archived, hidden, pinned, or dragged, the right-click menu also offers **Reset all**, which clears the archive group, every hidden model, every pin, and any arrangement you dragged, then lays the provider order out again from the order your configuration adds them in.
- While a menu is open, the arrow keys move between its items and Enter activates the highlighted one; focus is not taken away from the model menu.
- All colours come from DSH's own theme variables, so the plugin matches the native UI in both the light and the dark theme, and its interface text follows DSH's UI language (Chinese / English).
- Typing in the menu's search box opens every group, so a search still reaches every model.
- The list starts at the very top on each open instead of jumping to the active model at the bottom; a "locate current model" button above the list expands the active provider, scrolls to the checked row and pulses it briefly.
- The model-picker window is pinned to 300×400 px: choosing, folding, searching, or adding models never resizes it, and the list has no visible scrollbar.
- Model names, prices, badges, and selection behaviour stay intact; the plugin clarifies provider hierarchy and adds folding.
- Provider groups are pinned to a fixed order with the **most recently added at the top**: DSH's two built-in routes follow, then your providers in reverse order of when your configuration added them, and nothing moves again when a plugin reloads, a credential changes, or the catalog is refetched.
- **Right-click** a provider heading for one more action, **Pin to top**: a pinned provider always leads the list (the most recent pin first), and choosing **Unpin** puts it back where it belongs.
- **Press and hold the left button on a provider heading for about 0.3 s** to pick that card up, then drag it up or down to wherever you want it; letting go saves the arrangement. The press answers at once: the card sinks a little and its heading fills from left to right to show how much longer to hold. When the hold elapses the card lifts off the list (it grows, takes a shadow, and leans slightly as it travels), the rest of the list dims and makes room around it, and on release the card comes down from where the pointer left it into its new slot without any bounce. A pinned card cannot be dragged, and nothing can be dragged while a query is typed in the search box.
- Ordering only sets each card's display slot — no node is moved — and the arrow keys follow the same order. The archive group always sits last.
- Hold the pointer near the top or bottom edge while dragging to keep scrolling toward offscreen providers. Scrolling gets faster closer to the edge and stops when you leave the edge or release the card, in both native and Magpie views.
- **Magpie mode**: next to the "locate current model" button above the list there is a **Magpie mode** switch; click it to change the view.
  - It only affects **providers whose name contains `magpie`** (case-insensitive); every other provider is left exactly as it is.
  - With it on, those providers are no longer grouped by provider but by the **suffix in the model name**: every model whose suffix is `ZCode` goes into `Magpie-ZCode`, `routing group` into `Magpie-routing group`, and so on; a model with no suffix goes into `Magpie`.
  - Model names stay exactly as they were (a suffixed one still shows its suffix), each row keeps its original price badge and selection behaviour, and clicking a row still switches to that model — the row inside a group is a copy, and the plugin forwards the click to the row it was copied from.
  - These groups fold, pin to the top, can be long-press dragged and right-clicked to hide models, all by the same standard as the native view; a suffix group is not a provider, so it cannot be archived.
  - Suffix groups and ordinary providers share drag targets, and dropping preserves the previewed position. Native and Magpie views save their arrangements separately; pinned groups stay at the top.
  - The switch is not persisted: reopening the model menu always starts in the native view.

## Install

```text
# Clone, then add the local folder in DSH's plugin page or via the plugin manager
git clone https://github.com/kuangry/dsh-model-group-fold.git
```

Or add it from the DSH plugin page. Enable the bundle, then open the model menu in the composer.

## Notes

- Folding is mouse-driven: click a group heading. The arrow keys keep working as before and simply skip the models inside a collapsed group, and the search box still reaches every model.
- The plugin decorates the existing menu instead of replacing the model button, so it does not change the menu's look and does not compete with other plugins that take over the model picker. Turning the plugin off restores the plain list.
- Fold state lasts only for the current menu session; reopening the menu restores the default. Archive membership, hidden-model state, pins, any arrangement you dragged, and the provider order are persisted in localStorage.

## License

MIT
