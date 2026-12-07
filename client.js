/**
 * Browser half of the model-group folding bundle: every provider group of the
 * composer's model menu becomes foldable.
 *
 * The shipped picker draws one `[data-menu-group]` section per provider. A
 * section's children are the pinned heading, then one `role="menuitemradio"`
 * button per model. There is no slot between a heading and its rows, and
 * replacing the seat would redraw the picker, so this bundle decorates the
 * existing sections instead: a section is marked collapsible, and a collapsed
 * section hides its rows through one stylesheet rule. No node is replaced,
 * wrapped, or re-parented, and no text node is rewritten, so the shipped
 * component keeps ownership of everything it renders.
 *
 * Two shipped behaviours need handling. A heading is a plain `div`, so the
 * mousedown that precedes a click would blur the menu's focused row and close
 * the menu; the capture listener keeps focus where it is. And hiding rows
 * leaves them in the DOM, so the shipped keyboard handler still finds them in
 * its `menuitemradio` query and would move the highlight onto an invisible
 * row; the keydown listener therefore owns ArrowUp/ArrowDown while the model
 * pane is open and walks only the rows that are actually rendered. Focus is
 * what sets the shipped highlight state, so focusing a rendered row keeps the
 * picker's highlight, scroll-into-view, and `aria-activedescendant` in step.
 *
 * Folding is operated with the mouse on a group heading. A search query expands
 * every group, which also keeps every model reachable from the keyboard: the
 * model pane focuses its search field on open.
 */
window.__ModuleLoader__.load({
  id: 'dsh-model-group-fold',
  factory(require) {
    /** Package id, used as the stylesheet's plugin tag. */
    const PACKAGE_ID = 'dsh-model-group-fold'
    /** Stylesheet identity, so a second mount never stacks a second copy. */
    const STYLE_ID = 'model-group-fold'
    /**
     * The model picker card is sized by content in the shipped UI; pin it so
     * folding, searching, or choosing a model can never resize the window.
     * The rows are then hidden without a scrollbar: only the groups that fit
     * are drawn, and the rest stay reachable by typing in the search field.
     *
     * Every provider group is highlighted so headings read as a separate tier
     * from model rows, and a fresh open starts with only the current provider
     * expanded (the rest collapsed) regardless of the previous toggles.
     */
    const MENU_WIDTH_PX = 300
    const MENU_HEIGHT_PX = 400
    /** Marks a section whose rows can be hidden. */
    const ATTR_COLLAPSIBLE = 'data-fold-collapsible'
    /** Marks a section whose rows are hidden right now. */
    const ATTR_COLLAPSED = 'data-fold-collapsed'
    /** Marks the model-picker surface so the fixed-geometry CSS can find it. */
    const ATTR_SURFACE = 'data-dsh-model-menu'
    /** Marks a provider group so every heading reads as a tier above model rows. */
    const ATTR_PROVIDER = 'data-fold-provider'
    /** Marks a group initialized this time the menu was open; its fold is now
     *  owned by the user until the menu closes and new sections mount. */
    const ATTR_INIT = 'data-fold-init'
    /** On the group container: a query is currently expanding every group. */
    const ATTR_SEARCHING = 'data-fold-searching'
    /** Remembers a group's fold state while a search temporarily opens it. */
    const ATTR_PRESEARCH = 'data-fold-pre-search'
    /** On the group container: a fresh open should scroll the list to the top,
     *  overriding the shipped picker's scroll-to-current-model on open. */
    const ATTR_SCROLL_TOP = 'data-fold-scroll-top'
    /** The locate-current-model control inserted above the group list. */
    const ATTR_LOCATE = 'data-fold-locate'
    /** Brief pulse on the row that was just located. */
    const ATTR_FLASH = 'data-fold-locate-flash'
    /** On a provider section: it is archived and parked in the archive group. */
    const ATTR_ARCHIVED = 'data-fold-archived'
    /** The synthetic heading that collects archived providers at the bottom. */
    const ATTR_ARCHIVE_HEADER = 'data-fold-archive-header'
    /** On a cloned row inside the archive group: its provider id. */
    const ATTR_ARCHIVE_KEY = 'data-fold-archive-key'
    /** On the synthetic archive group: the membership it was built for. */
    const ATTR_ARCHIVE_SIGNATURE = 'data-fold-archive-signature'
    /** The small right-click menu inserted at the document root. */
    const ATTR_CONTEXT_MENU = 'data-fold-context-menu'
    /** Persistent archive membership, keyed by stable provider id. */
    const ARCHIVE_STORAGE_KEY = 'dsh-model-group-fold:archived-providers'
    /** The synthetic group's own fold state, remembered per menu session only. */
    const ATTR_ARCHIVE_OPEN = 'data-fold-archive-open'
    /** On a model row: it is hidden from the picker at the user's request. */
    const ATTR_MODEL_HIDDEN = 'data-fold-model-hidden'
    /** Persistent hidden models, keyed by stable provider id + model id. */
    const HIDDEN_STORAGE_KEY = 'dsh-model-group-fold:hidden-models'
    /** On a provider section: it holds the model that is currently selected. */
    const ATTR_CURRENT = 'data-fold-current'
    /** On a heading: how many of its models are visible, drawn as a count. */
    const ATTR_COUNT = 'data-fold-count'
    /** On the group container: more groups exist below the visible area. */
    const ATTR_FADE = 'data-fold-fade'
    /** On the surface's own search row, so the stylesheet can restyle it. */
    const ATTR_SEARCH_ROW = 'data-fold-search-row'
    /** On a heading this plugin made operable, so disposal can undo it. */
    const ATTR_HEADING = 'data-fold-heading'
    /** Locale namespace for every string this plugin draws. */
    const LOCALE_NAMESPACE = 'modelGroupFold'

    /**
     * Every user-visible string, in the two languages DSH ships for its own
     * menus. The host flips languages at runtime, so nothing here is baked
     * into the DOM at build time; `translate` below resolves on each call.
     */
    const DICTIONARIES = {
      zh: {
        locate: '定位当前模型',
        archiveGroup: '归档折叠',
        archive: '归档折叠',
        unarchive: '取消归档折叠',
        archiveHint: '存起不用的供应商',
        showHidden: '显示被隐藏的模型',
        hideModel: '隐藏该模型',
        hideModelHint: '不再显示在列表里',
        resetAll: '全部恢复',
        resetAllHint: '清除归档与隐藏',
      },
      en: {
        locate: 'Locate current model',
        archiveGroup: 'Archived',
        archive: 'Archive',
        unarchive: 'Restore from archive',
        archiveHint: 'Put away unused providers',
        showHidden: 'Show hidden models',
        hideModel: 'Hide this model',
        hideModelHint: 'Keep it out of the list',
        resetAll: 'Reset all',
        resetAllHint: 'Clear archive and hidden models',
      },
    }
    /**
     * Resolves one key in the active language. Replaced by the host's locale
     * binding in `apply`; the fallback keeps the menu usable if that service is
     * missing, and is what the Chinese dictionary gives.
     */
    let translate = (key) => DICTIONARIES.zh[key] ?? key

    /**
     * The only visual change: a disclosure triangle on a foldable heading, and
     * hidden rows for a folded one. Row hiding targets direct `button`
     * children, which is exactly the model rows, so the heading and its sticky
     * sentinel stay untouched.
     */
    const CSS = `
/* One palette, one radius scale, three text levels, scoped to the model-picker
   surface so every other popover keeps the host app's own look.
   heading (primary) > model row (secondary) > meta such as counts and chevrons
   (tertiary). Every colour is a host theme token rather than a literal, so the
   picker follows the app's light and dark palettes (the host flips them on
   body[data-ds-dark-theme]) instead of forcing one hard-coded look. */
[${ATTR_SURFACE}] {
  --dsh-fold-accent: var(--dsw-alias-state-business-primary);
  --dsh-fold-panel: var(--dsw-specific-menu);
  --dsh-fold-card: var(--dsw-alias-bg-module-platform);
  --dsh-fold-line: var(--dsw-alias-border-l1);
  --dsh-fold-edge: var(--dsw-alias-border-l2);
  --dsh-fold-text: var(--dsw-alias-label-primary);
  --dsh-fold-dim: var(--dsw-alias-label-secondary);
  --dsh-fold-faint: var(--dsw-alias-label-tertiary);
  --dsh-fold-r-row: 6px;
  --dsh-fold-r-card: 8px;
  --dsh-fold-r-menu: 10px;
}
/* Every group heading of the model menu: one baseline, one left edge. The
   heading is a block, not a flex row, so a long provider name truncates with a
   real ellipsis; the count and the chevron are pinned to the right edge. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group] > [data-menu-group-heading] {
  box-sizing: border-box;
  position: sticky;
  top: 0;
  z-index: 1;
  display: block;
  margin: 0;
  padding: 8px 46px 8px 12px;
  border-radius: var(--dsh-fold-r-row);
  color: var(--dsh-fold-text);
  font-size: 14px;
  font-weight: 600;
  line-height: 20px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* One card per provider: a single frame, one surface, no inner fill and no
   black ring. The card edge is the only border; spacing does the grouping. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] {
  --dsh-fold-group-radius: var(--dsh-fold-r-card);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 0 !important;
  padding: 0 !important;
  margin: 0 4px 6px;
  border: 1px solid var(--dsh-fold-edge);
  border-radius: var(--dsh-fold-group-radius);
  background: var(--dsh-fold-card);
  transition: border-color 140ms ease;
  /* overflow: clip keeps scrolling and hovering inside the rounded frame, and
     creates no scroll container, so the native sticky heading still works. */
  overflow: clip;
  background-clip: padding-box;
}
/* The provider that owns the selected model is the one card with a tinted
   edge, so the current choice is findable while every group is folded. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}][${ATTR_CURRENT}] {
  border-color: color-mix(in srgb, var(--dsh-fold-accent) 60%, transparent);
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > [data-menu-group-heading] {
  min-height: 38px;
  margin: 0;
  padding: 8px 46px 8px 12px;
  border: 0;
  border-bottom: 1px solid var(--dsh-fold-line);
  border-radius: calc(var(--dsh-fold-group-radius) - 1px) calc(var(--dsh-fold-group-radius) - 1px) 0 0;
  background: transparent;
  color: var(--dsh-fold-text);
}
/* The shipped picker paints a stuck heading with its own translucent fill,
   which would let model rows show through; use the card surface instead. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > [data-menu-group-heading][data-stuck] {
  background: var(--dsh-fold-card);
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}][${ATTR_COLLAPSED}="1"] > [data-menu-group-heading] {
  border-bottom-color: transparent;
  border-bottom-left-radius: calc(var(--dsh-fold-group-radius) - 1px);
  border-bottom-right-radius: calc(var(--dsh-fold-group-radius) - 1px);
}
/* Hover, keyboard focus and the arrow-key cursor share one highlight, so a
   heading reached by Tab looks the same as one under the pointer. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > [data-menu-group-heading]:hover,
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > [data-menu-group-heading]:focus-visible {
  background: color-mix(in srgb, var(--dsh-fold-accent) 9%, transparent);
  outline: none;
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > [data-menu-group-heading][data-stuck]:hover,
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > [data-menu-group-heading][data-stuck]:focus-visible {
  background: color-mix(in srgb, var(--dsh-fold-accent) 9%, var(--dsh-fold-card));
}
/* A folded provider still says how much it holds: the visible model count sits
   just left of the chevron, in the meta text level. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_COLLAPSIBLE}] > [data-menu-group-heading]::before {
  content: attr(data-fold-count);
  position: absolute;
  right: 30px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--dsh-fold-faint);
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}
section[data-menu-group][data-fold-collapsible="1"] > [data-menu-group-heading] {
  cursor: pointer;
  user-select: none;
  transition: background-color 140ms ease;
}
/* One chevron for every foldable heading: a thin V that points down when open
   and right when folded. The archive group uses the same glyph. */
section[data-menu-group][data-fold-collapsible="1"] > [data-menu-group-heading]::after,
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] > [data-menu-group-heading]::after {
  content: "";
  position: absolute;
  right: 14px;
  top: 50%;
  width: 6px;
  height: 6px;
  margin-top: -4px;
  border-right: 1.5px solid var(--dsh-fold-faint);
  border-bottom: 1.5px solid var(--dsh-fold-faint);
  transform: rotate(45deg);
  transition: border-color 140ms ease, transform 140ms ease;
}
section[data-menu-group][data-fold-collapsible="1"] > [data-menu-group-heading]:hover::after,
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] > [data-menu-group-heading]:hover::after {
  border-color: var(--dsh-fold-dim);
}
section[data-menu-group][data-fold-collapsible="1"][data-fold-collapsed="1"] > [data-menu-group-heading]::after,
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}][${ATTR_COLLAPSED}="1"] > [data-menu-group-heading]::after {
  transform: rotate(-45deg);
}
section[data-menu-group][data-fold-collapsed="1"] > button {
  display: none;
}
/* Individually hidden models never render, even in an open group. */
[${ATTR_SURFACE}] [id$="-models"] button[role="menuitemradio"][${ATTR_MODEL_HIDDEN}] {
  display: none !important;
}
/* Fixed model-picker geometry: only the model-picker surface, tagged by the
   plugin when its model list mounts, is pinned; other dropdowns are untouched. */
[${ATTR_SURFACE}] {
  width: ${MENU_WIDTH_PX}px !important;
  min-width: ${MENU_WIDTH_PX}px !important;
  max-width: ${MENU_WIDTH_PX}px !important;
  height: ${MENU_HEIGHT_PX}px !important;
  min-height: ${MENU_HEIGHT_PX}px !important;
  max-height: ${MENU_HEIGHT_PX}px !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
  /* The host's own menu material: its translucent fill plus its blur, so the
     picker follows the app's light and dark palettes. */
  background: var(--dsh-fold-panel) !important;
  backdrop-filter: var(--dsw-menu-backdrop-filter);
}
[${ATTR_SURFACE}] [id$="-models"] {
  flex: 1 1 auto !important;
  display: flex !important;
  flex-direction: column !important;
  min-height: 0 !important;
  max-height: none !important;
  overflow-x: hidden !important;
  overflow-y: auto !important;
  scrollbar-width: none !important;
  -ms-overflow-style: none !important;
}
/* The shipped search field was a third visual language in this card. The row is
   tagged by the plugin (it is the surface's own child that holds the field), so
   it gets the same surface, edge and radius as a provider card. */
[${ATTR_SURFACE}] [${ATTR_SEARCH_ROW}] {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  height: 32px;
  margin: 0 4px 6px;
  padding: 0 10px;
  border: 1px solid var(--dsh-fold-edge);
  border-radius: var(--dsh-fold-r-row);
  background: var(--dsh-fold-card);
  transition: border-color 140ms ease;
}
[${ATTR_SURFACE}] [${ATTR_SEARCH_ROW}]:focus-within {
  border-color: color-mix(in srgb, var(--dsh-fold-accent) 60%, transparent);
}
[${ATTR_SURFACE}] [${ATTR_SEARCH_ROW}] > *:not(button) {
  padding: 0 !important;
  background: transparent !important;
  border: 0 !important;
}
/* The shipped clear button only exists while a query is typed, so its presence
   is enough to reserve room and keep the text from running under it. */
[${ATTR_SURFACE}] [${ATTR_SEARCH_ROW}]:has(> button) > *:not(button) {
  padding-right: 26px !important;
}
[${ATTR_SURFACE}] [${ATTR_SEARCH_ROW}] input[role="searchbox"] {
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
  height: auto;
  padding: 0 !important;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--dsh-fold-text);
  font-size: 13px;
  line-height: 20px;
}
[${ATTR_SURFACE}] [${ATTR_SEARCH_ROW}] input[role="searchbox"]::placeholder {
  color: var(--dsh-fold-faint);
}
/* A soft fade at the bottom of the list while more groups are below it, so a
   clipped card never looks like the end of the list. Sticky inside the scroll
   container, so it needs no positioned ancestor. */
[${ATTR_SURFACE}] [id$="-models"]::after {
  content: "";
  display: block;
  flex: none;
  height: 30px;
  margin-top: -30px;
  position: sticky;
  bottom: 0;
  pointer-events: none;
  background: linear-gradient(180deg, transparent 0%, var(--dsh-fold-panel) 88%);
  opacity: 0;
  transition: opacity 160ms ease;
}
[${ATTR_SURFACE}] [id$="-models"][${ATTR_FADE}="1"]::after {
  opacity: 1;
}
/* Archived providers and their synthetic archive group sit below the rest,
   without reordering the sections the shipped picker owns. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_ARCHIVED}],
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] {
  order: 1;
}
/* The synthetic archive group reuses the provider frame, in quieter tones. */
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] {
  --dsh-fold-group-radius: var(--dsh-fold-r-card);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 0 !important;
  padding: 0 !important;
  margin: 0 4px 6px;
  border: 1px dashed var(--dsh-fold-edge);
  border-radius: var(--dsh-fold-group-radius);
  background: color-mix(in srgb, var(--dsh-fold-card) 60%, transparent);
  overflow: clip;
}
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] > [data-menu-group-heading] {
  min-height: 38px;
  margin: 0;
  padding: 8px 46px 8px 12px;
  border: 0;
  border-bottom: 1px solid var(--dsh-fold-line);
  border-radius: calc(var(--dsh-fold-group-radius) - 1px) calc(var(--dsh-fold-group-radius) - 1px) 0 0;
  background: transparent;
  color: var(--dsh-fold-dim);
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
  cursor: pointer;
  user-select: none;
}
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] > [data-menu-group-heading][data-stuck] {
  background: var(--dsh-fold-card);
}
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}][${ATTR_COLLAPSED}="1"] > [data-menu-group-heading] {
  border-bottom-color: transparent;
  border-radius: calc(var(--dsh-fold-group-radius) - 1px);
}
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}][${ATTR_COLLAPSED}="1"] > [data-menu-group] {
  display: none;
}
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] > [data-menu-group] > [data-menu-group-heading] {
  display: block;
  box-sizing: border-box;
  min-height: 32px;
  margin: 0;
  padding: 6px 46px 6px 12px;
  border: 0;
  border-radius: 0;
  color: var(--dsh-fold-dim);
  font-size: 12px;
  font-weight: 600;
  line-height: 18px;
  cursor: pointer;
  user-select: none;
  transition: background-color 140ms ease;
}
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] > [data-menu-group] > [data-menu-group-heading]:hover,
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] > [data-menu-group] > [data-menu-group-heading]:focus-visible {
  background: color-mix(in srgb, var(--dsh-fold-accent) 9%, transparent);
  outline: none;
}
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] > [data-menu-group][${ATTR_COLLAPSED}="1"] > button[role="menuitemradio"] {
  display: none;
}
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] > [data-menu-group] > button[role="menuitemradio"] {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 30px;
  margin: 0;
  padding: 5px 20px;
  border: 0;
  border-radius: 0;
  background: transparent !important;
  color: var(--dsh-fold-dim);
  font-size: 12px;
}
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] > [data-menu-group] > button[role="menuitemradio"] + button[role="menuitemradio"] {
  border-top: 1px solid var(--dsh-fold-line);
}
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] > [data-menu-group] > button[role="menuitemradio"]:hover,
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_ARCHIVE_HEADER}] > [data-menu-group] > button[role="menuitemradio"]:focus-visible {
  background: color-mix(in srgb, var(--dsh-fold-accent) 10%, transparent) !important;
  color: var(--dsh-fold-text);
}
/* An archived provider lives only in the archive group; its original section
   stays mounted (and keeps React's handlers) but is not drawn twice. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_ARCHIVED}] {
  display: none !important;
}
/* The right-click action menu, appended to <body> so the picker's overflow
   cannot clip it. It is built from the host's own menu material and elevation,
   so it matches every other popup in the app instead of carrying its own
   palette. */
body > [${ATTR_CONTEXT_MENU}] {
  position: fixed;
  z-index: 2147483647;
  box-sizing: border-box;
  min-width: 188px;
  max-width: 280px;
  max-height: 60vh;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 4px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsh-fold-r-menu, 10px);
  background: var(--dsw-specific-menu);
  backdrop-filter: var(--dsw-menu-backdrop-filter);
  box-shadow: var(--dsw-elevation-prominent);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 18px;
  scrollbar-width: thin;
  scrollbar-color: var(--dsw-alias-scrollbar-bg-l2) transparent;
}
body > [${ATTR_CONTEXT_MENU}] button {
  display: flex;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  width: 100%;
  min-height: 30px;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--dsh-fold-r-row, 6px);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
body > [${ATTR_CONTEXT_MENU}] button:hover,
body > [${ATTR_CONTEXT_MENU}] button:focus-visible,
body > [${ATTR_CONTEXT_MENU}] button[aria-current="true"] {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
  outline: none;
}
body > [${ATTR_CONTEXT_MENU}] button:active {
  background: var(--dsw-alias-interactive-bg-active);
}
/* Icons are line glyphs in the meta colour, so the label stays the brightest
   thing in the row and the icon only comes forward on hover. */
body > [${ATTR_CONTEXT_MENU}] button svg {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--dsw-alias-label-tertiary);
  transition: color 120ms ease;
}
body > [${ATTR_CONTEXT_MENU}] button:hover svg,
body > [${ATTR_CONTEXT_MENU}] button:focus-visible svg,
body > [${ATTR_CONTEXT_MENU}] button[aria-current="true"] svg {
  color: var(--dsw-alias-label-secondary);
}
body > [${ATTR_CONTEXT_MENU}] .dsh-fold-menu-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* The explanation lives in a second, quieter column instead of lengthening the
   label, so the menu keeps one narrow measure. */
body > [${ATTR_CONTEXT_MENU}] .dsh-fold-menu-hint {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
}
body > [${ATTR_CONTEXT_MENU}] > [role="presentation"] {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin: 2px 4px 3px;
  padding: 5px 4px 7px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  cursor: default;
}
body > [${ATTR_CONTEXT_MENU}] > [role="presentation"] .dsh-fold-menu-meta {
  color: var(--dsw-alias-label-tertiary);
  font-weight: 500;
  letter-spacing: 0;
}
body > [${ATTR_CONTEXT_MENU}] button[role="menuitemcheckbox"] {
  display: flex;
  align-items: center;
  gap: 8px;
}
/* CSS-drawn checkbox: a crisp rounded square with a checkmark drawn from two
   borders, replacing the chunky unicode glyphs. */
body > [${ATTR_CONTEXT_MENU}] .dsh-fold-check {
  position: relative;
  flex: none;
  width: 14px;
  height: 14px;
  border: 1.5px solid var(--dsw-alias-label-tertiary);
  border-radius: 4px;
  transition: background-color 120ms ease, border-color 120ms ease;
}
body > [${ATTR_CONTEXT_MENU}] .dsh-fold-check.is-checked {
  border-color: var(--dsw-alias-state-business-primary);
  background: var(--dsw-alias-state-business-primary);
}
body > [${ATTR_CONTEXT_MENU}] .dsh-fold-check.is-checked::after {
  content: "";
  position: absolute;
  left: 3px;
  top: 0.5px;
  width: 4px;
  height: 7.5px;
  border: solid var(--dsw-alias-bg-layer-3);
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
[${ATTR_SURFACE}] [id$="-models"]::-webkit-scrollbar {
  display: none !important;
}
/* A quiet utility row above the model list, aligned to the same left edge as
   the provider headings and the model rows. */
[${ATTR_SURFACE}] [${ATTR_LOCATE}] {
  box-sizing: border-box;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  width: 100%;
  min-height: 32px;
  margin: 0 0 6px;
  padding: 6px 12px;
  border: 0;
  border-radius: var(--dsh-fold-r-row);
  background: transparent;
  color: var(--dsh-fold-dim, inherit);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  text-align: left;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
[${ATTR_SURFACE}] [${ATTR_LOCATE}] [data-fold-locate-icon] {
  display: block;
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--dsh-fold-faint, currentColor);
}
[${ATTR_SURFACE}] [${ATTR_LOCATE}]:hover {
  background: color-mix(in srgb, var(--dsh-fold-accent) 10%, transparent);
  color: var(--dsh-fold-text, inherit);
}
[${ATTR_SURFACE}] [${ATTR_LOCATE}]:hover [data-fold-locate-icon] {
  color: var(--dsh-fold-accent, currentColor);
}
[${ATTR_SURFACE}] [${ATTR_LOCATE}]:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 1px var(--dsh-fold-accent);
}
[${ATTR_SURFACE}] [${ATTR_LOCATE}]:active {
  background: color-mix(in srgb, var(--dsh-fold-accent) 16%, transparent);
}
[${ATTR_SURFACE}] [${ATTR_LOCATE}]:disabled {
  opacity: 0.45;
  cursor: default;
}
[${ATTR_SURFACE}] [${ATTR_FLASH}] > [data-menu-group-heading] {
  animation: dsh-fold-locate-flash 900ms ease-out;
}
@keyframes dsh-fold-locate-flash {
  0%, 100% { background: transparent; }
  15%, 55% { background: color-mix(in srgb, var(--dsh-fold-accent) 18%, transparent) !important; }
}
@media (prefers-reduced-motion: reduce) {
  [${ATTR_SURFACE}] [${ATTR_LOCATE}],
  [${ATTR_SURFACE}] [id$="-models"]::after,
  section[data-menu-group][data-fold-collapsible="1"] > [data-menu-group-heading],
  section[data-menu-group][data-fold-collapsible="1"] > [data-menu-group-heading]::after {
    transition: none;
  }
  [${ATTR_SURFACE}] [${ATTR_FLASH}] > [data-menu-group-heading] {
    animation: none;
  }
}
/* Model rows have no persistent highlight: the shipped picker keeps a
   data-highlighted row painted even after the mouse leaves, which reads as a
   leftover selection. Only hover or real keyboard focus may paint a row.
   NOTE: rows live under section[data-menu-group], so this must be a descendant
   selector, not a direct-child one. */
[${ATTR_SURFACE}] [id$="-models"] button[role="menuitemradio"] {
  background: transparent !important;
  box-shadow: none !important;
  color: var(--dsh-fold-dim);
}
[${ATTR_SURFACE}] [id$="-models"] button[role="menuitemradio"]:hover,
[${ATTR_SURFACE}] [id$="-models"] button[role="menuitemradio"]:focus-visible {
  background: color-mix(in srgb, var(--dsh-fold-accent) 10%, transparent) !important;
  color: var(--dsh-fold-text);
}
/* The selected model is the one row that stays bright, with its trailing check
   in the accent colour, so it can be found without opening every provider. */
[${ATTR_SURFACE}] [id$="-models"] button[role="menuitemradio"][aria-checked="true"] {
  color: var(--dsh-fold-text);
}
[${ATTR_SURFACE}] [id$="-models"] button[role="menuitemradio"][aria-checked="true"] > span:last-child {
  color: var(--dsh-fold-accent);
}
/* The provider heading and its model rows share the section's single frame.
   The first model touches the heading; only model-to-model separators remain. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > button[role="menuitemradio"] {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 32px;
  margin: 0;
  padding: 6px 12px;
  border: 0;
  border-radius: 0;
  background: transparent !important;
  font-size: 13px;
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > button[role="menuitemradio"] + button[role="menuitemradio"] {
  border-top: 1px solid var(--dsh-fold-line);
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > button[role="menuitemradio"]:last-of-type {
  border-bottom-left-radius: calc(var(--dsh-fold-group-radius) - 1px);
  border-bottom-right-radius: calc(var(--dsh-fold-group-radius) - 1px);
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > button[role="menuitemradio"]:hover,
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > button[role="menuitemradio"]:focus-visible {
  background: color-mix(in srgb, var(--dsh-fold-accent) 10%, transparent) !important;
}
`

    /** Write an attribute only when it differs, so a pass can stay a no-op. */
    const setAttribute = (element, name, value) => {
      if (value === null) {
        if (element.hasAttribute(name)) element.removeAttribute(name)
        return
      }
      if (element.getAttribute(name) !== value) element.setAttribute(name, value)
    }

    /**
     * Timers and frames this plugin starts. They are tracked so disposal can
     * cancel every one of them, including the delayed context-menu listeners
     * and the two-frame scroll after "locate current model".
     */
    const pendingTimers = new Set()
    const pendingFrames = new Set()
    let pluginDisposed = false
    const later = (fn, ms) => {
      const id = window.setTimeout(() => {
        pendingTimers.delete(id)
        if (!pluginDisposed) fn()
      }, ms)
      pendingTimers.add(id)
      return id
    }
    const laterFrame = (fn) => {
      const id = requestAnimationFrame(() => {
        pendingFrames.delete(id)
        if (!pluginDisposed) fn()
      })
      pendingFrames.add(id)
      return id
    }
    const cancelPending = () => {
      for (const id of pendingTimers) window.clearTimeout(id)
      pendingTimers.clear()
      for (const id of pendingFrames) cancelAnimationFrame(id)
      pendingFrames.clear()
    }

    /** Whether the element occupies layout; false for a hidden model row. */
    const isRendered = (element) => element.getClientRects().length > 0

    /** The model rows of one group, in catalog order. */
    const rowsOf = (section) => [...section.children].filter(child => child.tagName === 'BUTTON')

    /**
     * Whether a section is a provider group of the model menu. Every model row
     * wraps its label in a `data-provider-id` span, so a `MenuGroup` used by any
     * other menu is left alone instead of growing a disclosure triangle.
     */
    const isProviderGroup = (rows) => rows.some(row => row.querySelector('[data-provider-id]') !== null)

    const visibleCountOf = (rows) => rows.reduce((total, row) => total + (isModelHidden(row) ? 0 : 1), 0)

    /** The provider id of a group, read from a row's label wrapper. */
    const providerKeyOf = (section, rows) => {
      for (const row of rows) {
        const label = row.querySelector('[data-provider-id]')
        if (label !== null) {
          const id = label.getAttribute('data-provider-id')
          if (id !== null && id !== '') return id
        }
      }
      const heading = section.querySelector(':scope > [data-menu-group-heading]')
      return heading === null ? '' : (heading.textContent ?? '').trim()
    }

    /**
     * The archived provider ids persist in localStorage so "stored and unused"
     * providers stay archived across sessions. If storage is unavailable
     * (private mode, quota), memoryIds becomes authoritative for this session.
     */
    let memoryIds = null
    const readArchived = () => {
      if (memoryIds !== null) return new Set(memoryIds)
      try {
        const parsed = JSON.parse(window.localStorage.getItem(ARCHIVE_STORAGE_KEY) ?? '[]')
        return new Set(Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string') : [])
      } catch {
        memoryIds = new Set()
        return new Set(memoryIds)
      }
    }
    const writeArchived = (ids) => {
      memoryIds = new Set(ids)
      try {
        window.localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify([...ids]))
      } catch {
        // Persistence unavailable: memoryIds remains authoritative this session.
      }
    }

    /** Human-readable name of a model row, for the hidden-model checklist. */
    const modelLabelOf = (row) => {
      const label = row.querySelector('[data-provider-id][data-model-id]')
      const text = (label?.textContent ?? row.textContent ?? '').trim()
      // DSH sometimes renders "provider / model"; keep just the model name so
      // the checklist rows read cleanly.
      const parts = text.split(/\s*\/\s*/)
      return (parts.length > 1 ? parts[parts.length - 1] : text).trim()
    }

    /** Whether a provider id is archived. */
    const isArchived = (key) => readArchived().has(key)

    /**
     * Hidden models persist in localStorage as "providerId\u0000modelId" keys.
     * The ids come from the shipped `data-model-id` attribute, so a rename of
     * the visible label does not lose the preference. Storage failures fall
     * back to an in-memory set for this session.
     */
    let hiddenMemory = null
    const modelKey = (row) => {
      const label = row.querySelector('[data-provider-id][data-model-id]')
      if (label === null) return ''
      const provider = label.getAttribute('data-provider-id')
      const model = label.getAttribute('data-model-id')
      return provider === null || model === null ? '' : `${provider}\u0000${model}`
    }
    const readHidden = () => {
      if (hiddenMemory !== null) return new Set(hiddenMemory)
      try {
        const parsed = JSON.parse(window.localStorage.getItem(HIDDEN_STORAGE_KEY) ?? '[]')
        return new Set(Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string') : [])
      } catch {
        hiddenMemory = new Set()
        return new Set(hiddenMemory)
      }
    }
    const writeHidden = (ids) => {
      hiddenMemory = new Set(ids)
      try {
        window.localStorage.setItem(HIDDEN_STORAGE_KEY, JSON.stringify([...ids]))
      } catch {
        // Persistence unavailable: hiddenMemory remains authoritative this session.
      }
    }
    const isModelHidden = (row) => {
      const key = modelKey(row)
      return key !== '' && readHidden().has(key)
    }
    /** How many models of one provider are hidden right now. */
    const hiddenCountOf = (section) => rowsOf(section).filter(isModelHidden).length

    /**
     * Make a group heading operable by keyboard and say what it does. The
     * shipped heading is a plain div, so a screen reader would otherwise never
     * announce that it folds anything; `aria-expanded` is kept in step by
     * `syncHeadingState`.
     */
    const makeHeadingOperable = (heading) => {
      setAttribute(heading, ATTR_HEADING, '')
      heading.setAttribute('role', 'button')
      heading.setAttribute('tabindex', '0')
      heading.setAttribute('aria-haspopup', 'menu')
      heading.setAttribute('aria-expanded', 'true')
    }

    /** Mirror the folded state of a section onto its heading for assistive tech. */
    const syncHeadingState = (section) => {
      const heading = section.querySelector(`:scope > [data-menu-group-heading][${ATTR_HEADING}]`)
      if (heading === null) return
      heading.setAttribute('aria-expanded', section.hasAttribute(ATTR_COLLAPSED) ? 'false' : 'true')
    }

    /**
     * Bring every open model menu back in line after a persisted change: the
     * fold decoration, the bottom fade and any right-click menu pinned to a row
     * that may have just moved or disappeared.
     */
    const refreshAllMenus = () => {
      for (const container of document.querySelectorAll('[id$="-models"][role="menu"]')) {
        decorate(container)
        updateFade(container)
        repositionContextMenu()
      }
    }

    /**
     * Persist an archive change, then re-decorate every open menu so the new
     * membership is reflected without waiting for the next MutationObserver.
     */
    const setArchived = (key, archived) => {
      const ids = readArchived()
      if (archived) ids.add(key)
      else ids.delete(key)
      writeArchived(ids)
      refreshAllMenus()
    }

    /**
     * Forget every archive and hide choice. Provider ids and model ids change
     * when accounts are renamed or removed, which would otherwise leave entries
     * nobody can see and no way to reach them again; this is that escape hatch.
     */
    const resetAll = () => {
      writeArchived(new Set())
      writeHidden(new Set())
      refreshAllMenus()
    }

    /**
     * Replace the archive group for one menu. The synthetic section holds a
     * compact list of archived provider headings and their model rows, copied
     * from the shipped sections so the originals are never re-parented.
     */
    const installArchiveGroup = (container, sections, archived) => {
      const old = container.querySelector(`section[${ATTR_ARCHIVE_HEADER}]`)
      const active = sections
        .map(section => ({ section, rows: rowsOf(section), key: providerKeyOf(section, rowsOf(section)) }))
        .filter(entry => entry.key !== '' && archived.has(entry.key))

      // Show archived rows in the shipped groups while a query is typed, so
      // search still finds every model; otherwise hide them from the main list.
      for (const { section } of active) {
        // Search temporarily reveals archived providers in their original
        // group; otherwise the CSS hides them so only the archive copy shows.
        if (isForced(container)) {
          setAttribute(section, ATTR_SEARCHING, '')
          setAttribute(section, ATTR_ARCHIVED, null)
        } else {
          setAttribute(section, ATTR_SEARCHING, null)
          setAttribute(section, ATTR_ARCHIVED, '')
        }
      }

      // While a query is typed the archived providers are shown in their
      // original groups above, so the synthetic copies must be removed or
      // every archived model would appear twice in the search results.
      if (isForced(container)) {
        if (old !== null) old.remove()
        return
      }

      // Include the cloned model rows in the signature: if a provider gains or
      // loses a model, its stale copies would otherwise forward clicks by index
      // to the wrong original row.
      const signature = active
        .map(({ key, rows }) => `${key}:${rows.map(row => `${row.getAttribute('id') ?? row.textContent ?? ''}:${isModelHidden(row) ? 'h' : 'v'}`).join('|')}`)
        .join('\u0000')
      if (old !== null && old.getAttribute(ATTR_ARCHIVE_SIGNATURE) === signature) return
      if (old !== null) old.remove()
      if (active.length === 0) return

      const group = document.createElement('section')
      group.setAttribute('data-menu-group', '')
      group.setAttribute(ATTR_ARCHIVE_HEADER, '')
      group.setAttribute(ATTR_ARCHIVE_SIGNATURE, signature)
      const heading = document.createElement('div')
      heading.setAttribute('data-menu-group-heading', '')
      makeHeadingOperable(heading)
      const label = document.createElement('span')
      label.textContent = `${translate('archiveGroup')} (${active.length})`
      heading.appendChild(label)
      group.appendChild(heading)

      for (const { key, rows, section } of active) {
        const nested = document.createElement('section')
        nested.setAttribute('data-menu-group', '')
        nested.setAttribute(ATTR_ARCHIVE_KEY, key)
        nested.setAttribute(ATTR_COLLAPSIBLE, '1')
        // Archived providers start folded, so the archive group stays compact
        // until one of them is opened on purpose.
        nested.setAttribute(ATTR_COLLAPSED, '1')
        const nestedHeading = document.createElement('div')
        nestedHeading.setAttribute('data-menu-group-heading', '')
        nestedHeading.textContent = (section.querySelector('[data-menu-group-heading]')?.textContent ?? key).trim()
        makeHeadingOperable(nestedHeading)
        // A folded archived provider still says how many models it holds.
        setAttribute(nestedHeading, ATTR_COUNT, String(visibleCountOf(rows)))
        // It starts folded, and its heading has to say so.
        syncHeadingState(nested)
        nested.appendChild(nestedHeading)
        for (const row of rows) {
          const copy = row.cloneNode(true)
          copy.removeAttribute('id')
          copy.removeAttribute('data-highlighted')
          copy.removeAttribute(ATTR_FLASH)
          copy.setAttribute(ATTR_ARCHIVE_KEY, key)
          // Carry the hidden state so a row hidden in the main list also stays
          // out of the archive copy; showing it again reveals it in both.
          setAttribute(copy, ATTR_MODEL_HIDDEN, isModelHidden(row) ? '' : null)
          nested.appendChild(copy)
        }
        group.appendChild(nested)
      }

      // Archive folding is owned by the plugin across redecorations in this
      // menu, unlike shipped groups which reset on every fresh open.
      const wasOpen = container.hasAttribute(ATTR_ARCHIVE_OPEN)
      setAttribute(container, ATTR_ARCHIVE_OPEN, wasOpen ? '' : null)
      if (!wasOpen && !isForced(container)) setAttribute(group, ATTR_COLLAPSED, '1')
      else setAttribute(group, ATTR_COLLAPSED, null)
      syncHeadingState(group)
      container.appendChild(group)
    }
    const currentProviderKey = (container) => {
      const checked = container.querySelector('button[role="menuitemradio"][aria-checked="true"]')
      if (checked === null) return ''
      const label = checked.querySelector('[data-provider-id]')
      if (label === null) return ''
      return label.getAttribute('data-provider-id') ?? ''
    }

    /**
     * Map a cloned archive row back to the shipped row that owns React's
     * focus/highlight handlers. Clones are inert; only the original row can
     * tell the picker which model is highlighted.
     */
    const originalRowFor = (copy, container) => {
      const key = copy.getAttribute(ATTR_ARCHIVE_KEY) ?? ''
      const nested = copy.closest(`section[${ATTR_ARCHIVE_KEY}]`)
      if (nested === null || key === '') return null
      const index = rowsOf(nested).indexOf(copy)
      if (index < 0) return null
      const original = [...container.querySelectorAll(':scope > [data-menu-group]')]
        .find(section => !section.hasAttribute(ATTR_ARCHIVE_HEADER)
          && providerKeyOf(section, rowsOf(section)) === key)
      if (original === undefined) return null
      return rowsOf(original)[index] ?? null
    }

    /** The menu card that owns a group container. */
    const surfaceOf = (container) => container.parentElement

    /** The search field of the menu that owns a group container. */
    const searchOf = (container) => {
      const surface = surfaceOf(container)
      if (surface === null) return null
      return surface.querySelector('input[role="searchbox"]') ?? surface.querySelector('input')
    }

    /** Whether a query is typed, which opens every group. */
    const isForced = (container) => {
      const search = searchOf(container)
      return search !== null && search.value.trim() !== ''
    }

    /**
     * Tag the menu's own search row so the stylesheet can restyle it. The
     * shipped input is wrapped in an anonymous span, so the row is found by
     * walking up to the nearest div that is a direct child of the menu card.
     */
    const markSearchRow = (surface) => {
      const input = surface.querySelector('input[role="searchbox"]') ?? surface.querySelector('input')
      if (input === null) return
      // Walk up to the surface's own child that holds the field, whatever the
      // shipped input is wrapped in.
      let row = input
      while (row.parentElement !== surface) {
        const parent = row.parentElement
        if (parent === null) return
        row = parent
      }
      if (!row.matches('[id$="-models"]')) setAttribute(row, ATTR_SEARCH_ROW, '')
    }

    /**
     * Flag the list when more groups sit below the visible area, so the
     * stylesheet can fade the bottom edge instead of hard-cutting it.
     */
    const updateFade = (container) => {
      const overflow = container.scrollHeight - container.clientHeight - container.scrollTop
      setAttribute(container, ATTR_FADE, overflow > 2 ? '1' : null)
    }

    /**
     * Bring one open model menu in line with the fold policy: provider groups
     * highlighted, archived providers moved into the archive group, only the
     * active provider expanded, every other one collapsed. A query temporarily
     * opens everything so search still works.
     */
    const decorate = (container) => {
      const forced = isForced(container)
      const current = currentProviderKey(container)
      const wasSearching = container.hasAttribute(ATTR_SEARCHING)
      const wasForced = wasSearching
      const archived = readArchived()
      const hidden = readHidden()
      const surface = surfaceOf(container)
      setAttribute(container, ATTR_SEARCHING, forced ? '' : null)
      const sections = [...container.querySelectorAll(':scope > [data-menu-group]')]
        .filter(section => !section.hasAttribute(ATTR_ARCHIVE_HEADER))

      // An archived section itself is left in place but hidden: its rows are
      // moved into the synthetic archive group below, so the shipped picker
      // still owns the original section and its model-row nodes.
      for (const section of sections) {
        const rows = rowsOf(section)
        if (!isProviderGroup(rows)) continue
        const key = providerKeyOf(section, rows)
        setAttribute(section, ATTR_COLLAPSIBLE, '1')
        setAttribute(section, ATTR_PROVIDER, '')
        setAttribute(section, ATTR_ARCHIVED, archived.has(key) ? '' : null)
        // The provider holding the selected model is marked so the stylesheet
        // can tint its edge: the current choice stays findable while folded.
        setAttribute(section, ATTR_CURRENT, key !== '' && key === current ? '' : null)
        // A folded heading still reports how many models it holds.
        const heading = section.querySelector(':scope > [data-menu-group-heading]')
        if (heading !== null) {
          setAttribute(heading, ATTR_COUNT, String(visibleCountOf(rows)))
          makeHeadingOperable(heading)
        }
        // Mark each hidden model row so the stylesheet removes it. This stays
        // in the shipped DOM (only an attribute changes), so React keeps the
        // row and its click handlers intact; "show hidden" simply clears it.
        for (const row of rows) {
          setAttribute(row, ATTR_MODEL_HIDDEN, isModelHidden(row) ? '' : null)
        }
      }

      installArchiveGroup(container, sections, archived)

      for (const section of sections) {
        const rows = rowsOf(section)
        if (!isProviderGroup(rows)) continue
        const key = providerKeyOf(section, rows)
        if (!section.hasAttribute(ATTR_INIT)) {
          setAttribute(section, ATTR_INIT, '')
          // A section mounted while a query is typed must stay open so its
          // results are visible; the `continue` below would skip the forced
          // expansion, so apply it here.
          setAttribute(section, ATTR_COLLAPSED, forced || key === current ? null : '1')
          syncHeadingState(section)
          if (container.getAttribute(ATTR_SCROLL_TOP) === null) {
            setAttribute(container, ATTR_SCROLL_TOP, '')
            later(() => { container.scrollTop = 0 }, 0)
          }
          continue
        }
        if (forced) {
          if (!wasSearching) setAttribute(section, ATTR_PRESEARCH, section.hasAttribute(ATTR_COLLAPSED) ? '1' : null)
          setAttribute(section, ATTR_COLLAPSED, null)
        } else if (wasSearching || wasForced) {
          setAttribute(section, ATTR_COLLAPSED, section.hasAttribute(ATTR_PRESEARCH) ? '1' : null)
          setAttribute(section, ATTR_PRESEARCH, null)
        }
        syncHeadingState(section)
      }
    }

    /**
     Insert a "locate current model" button just above the group list. Since
     folding hides the active model in its own group, this expands that group,
     reveals the checked row, scrolls it into view and pulses it briefly.
     */
    const installLocateButton = (surface, container, locate) => {
      if (locate !== null && locate.parentElement === container.parentElement) return locate
      if (locate !== null) locate.remove()
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute(ATTR_LOCATE, '')
      button.setAttribute('aria-label', translate('locate'))
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      icon.setAttribute('viewBox', '0 0 24 24')
      icon.setAttribute('aria-hidden', 'true')
      icon.setAttribute('focusable', 'false')
      icon.setAttribute('data-fold-locate-icon', '')
      const mark = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      mark.setAttribute('d', 'M12 4v3m0 10v3M4 12h3m10 0h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z')
      mark.setAttribute('fill', 'none')
      mark.setAttribute('stroke', 'currentColor')
      mark.setAttribute('stroke-width', '1.7')
      mark.setAttribute('stroke-linecap', 'round')
      icon.appendChild(mark)
      const label = document.createElement('span')
      label.textContent = translate('locate')
      button.append(icon, label)
      container.parentElement.insertBefore(button, container)
      return button
    }

    /** Expand the active provider, reveal the checked row and pulse it. */
    const locateCurrent = (container) => {
      const checked = container.querySelector('button[role="menuitemradio"][aria-checked="true"]')
      if (checked === null) return
      let section = checked.closest('[data-menu-group]')
      if (section === null) return
      // An archived provider's original section is hidden; unarchive it so the
      // located row actually becomes visible and can be scrolled into view.
      if (section.hasAttribute(ATTR_ARCHIVED)) {
        const key = providerKeyOf(section, rowsOf(section))
        if (key !== '') setArchived(key, false)
        decorate(container)
        const visible = container.querySelector('button[role="menuitemradio"][aria-checked="true"]')
        section = visible?.closest('[data-menu-group]') ?? section
      }
      setAttribute(section, ATTR_COLLAPSED, null)
      setAttribute(section, ATTR_FLASH, '')
      later(() => section.removeAttribute(ATTR_FLASH), 950)
      // Two frames: one to apply the expansion, one to scroll after layout.
      laterFrame(() => laterFrame(() => {
        checked.scrollIntoView({ block: 'nearest' })
        updateFade(container)
      }))
    }

    const SVG_NS = 'http://www.w3.org/2000/svg'
    /** Line glyphs for the right-click menu, drawn on a 16×16 grid. */
    const MENU_ICONS = {
      hide: 'M2 8s2.3-4.5 6-4.5S14 8 14 8s-2.3 4.5-6 4.5S2 8 2 8Z M3 13L13 3',
      archive: 'M2.5 3.5h11v3h-11z M3.5 6.5v6h9v-6 M6.5 9.5h3',
      restore: 'M2.5 3.5h11v3h-11z M3.5 6.5v6h9v-6 M8 12V8.4 M6.3 10.1L8 8.4l1.7 1.7',
      list: 'M6 4.5h7 M6 8h7 M6 11.5h7 M3 4.5h1.2 M3 8h1.2 M3 11.5h1.2',
      reset: 'M3 8a5 5 0 1 0 1.6-3.7 M3 3v2.2h2.2',
    }
    /** One stroked icon element, or null for an unknown name. */
    const menuIcon = (name) => {
      const path = MENU_ICONS[name]
      if (path === undefined) return null
      const svg = document.createElementNS(SVG_NS, 'svg')
      svg.setAttribute('viewBox', '0 0 16 16')
      svg.setAttribute('fill', 'none')
      svg.setAttribute('stroke', 'currentColor')
      svg.setAttribute('stroke-width', '1.5')
      svg.setAttribute('stroke-linecap', 'round')
      svg.setAttribute('stroke-linejoin', 'round')
      svg.setAttribute('aria-hidden', 'true')
      const glyph = document.createElementNS(SVG_NS, 'path')
      glyph.setAttribute('d', path)
      svg.appendChild(glyph)
      return svg
    }

    /** The row an open right-click menu is pinned to, so it can follow the list. */
    let contextMenuAnchor = null

    /**
     * Close and remove any open right-click action menu, including the
     * document listeners and the delayed timer that installed them.
     */
    let contextMenuCleanup = null
    let contextMenuTimer = null
    const closeContextMenu = () => {
      document.querySelector(`body > [${ATTR_CONTEXT_MENU}]`)?.remove()
      contextMenuAnchor = null
      if (contextMenuTimer !== null) {
        window.clearTimeout(contextMenuTimer)
        pendingTimers.delete(contextMenuTimer)
        contextMenuTimer = null
      }
      if (contextMenuCleanup !== null) {
        contextMenuCleanup()
        contextMenuCleanup = null
      }
    }

    /**
     * The area a menu may cover: the viewport, never wider than the picker card
     * it belongs to. The card is clipped by the window, so a menu positioned
     * only against the viewport can still hang half outside what is visible.
     */
    const menuBounds = (menu) => {
      const frame = contextMenuAnchor === null ? null : contextMenuAnchor.container
      const card = frame === null ? null : frame.parentElement?.getBoundingClientRect() ?? null
      if (card === null) {
        return { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
      }
      return {
        left: Math.max(0, card.left),
        top: Math.max(0, card.top),
        right: Math.min(window.innerWidth, card.right),
        bottom: Math.min(window.innerHeight, card.bottom),
      }
    }

    /**
     * Choose left/top inside `bounds` for a menu of `width`×`height`. A menu that
     * would run past the right or bottom edge flips to the other side of the
     * pointer instead of being clipped by the window.
     */
    const clampMenu = (x, y, width, height, bounds) => {
      const margin = 4
      const left = x + width + margin > bounds.right
        ? Math.max(bounds.left + margin, x - width)
        : x
      const top = y + height + margin > bounds.bottom
        ? Math.max(bounds.top + margin, y - height)
        : y
      return {
        left: Math.min(Math.max(bounds.left + margin, left), Math.max(bounds.left + margin, bounds.right - width - margin)),
        top: Math.min(Math.max(bounds.top + margin, top), Math.max(bounds.top + margin, bounds.bottom - height - margin)),
      }
    }

    /**
     * Put the menu at the pointer and remember how far that is from its anchor
     * row, so the same offset can be reapplied while the list scrolls.
     */
    const placeContextMenu = (menu, event, anchor) => {
      const rect = menu.getBoundingClientRect()
      if (!(anchor instanceof Element)) {
        contextMenuAnchor = null
        const placed = clampMenu(event.clientX, event.clientY, rect.width, rect.height, menuBounds(menu))
        menu.style.left = `${placed.left}px`
        menu.style.top = `${placed.top}px`
        return
      }
      // The anchor is known before the menu is placed, so the card's bounds can
      // be read here; the menu would otherwise be clamped to the viewport only.
      const anchorRect = anchor.getBoundingClientRect()
      const container = anchor.closest('[id$="-models"][role="menu"]')
      const card = container === null ? null : container.parentElement?.getBoundingClientRect() ?? null
      const bounds = card === null
        ? { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
        : {
            left: Math.max(0, card.left),
            top: Math.max(0, card.top),
            right: Math.min(window.innerWidth, card.right),
            bottom: Math.min(window.innerHeight, card.bottom),
          }
      const placed = clampMenu(event.clientX, event.clientY, rect.width, rect.height, bounds)
      menu.style.left = `${placed.left}px`
      menu.style.top = `${placed.top}px`
      contextMenuAnchor = {
        element: anchor,
        container,
        dx: placed.left - anchorRect.left,
        dy: placed.top - anchorRect.top,
      }
    }

    /**
     * Move the open menu with the row it was opened on. The row scrolling out of
     * the list, or being folded away, leaves nothing to point at, so the menu
     * closes instead of floating over unrelated content.
     */
    const repositionContextMenu = () => {
      const menu = document.querySelector(`body > [${ATTR_CONTEXT_MENU}]`)
      if (menu === null) {
        contextMenuAnchor = null
        return
      }
      const anchor = contextMenuAnchor
      if (anchor === null) return
      if (!anchor.element.isConnected || !isRendered(anchor.element)) {
        closeContextMenu()
        return
      }
      const rect = anchor.element.getBoundingClientRect()
      const frame = anchor.container === null ? null : anchor.container.getBoundingClientRect()
      const outside = frame === null
        ? rect.bottom < 0 || rect.top > window.innerHeight
        : rect.bottom < frame.top + 2 || rect.top > frame.bottom - 2
      if (outside) {
        closeContextMenu()
        return
      }
      const placed = clampMenu(rect.left + anchor.dx, rect.top + anchor.dy, menu.offsetWidth, menu.offsetHeight, menuBounds(menu))
      menu.style.left = `${placed.left}px`
      menu.style.top = `${placed.top}px`
    }

    /**
     * Show an action menu at the right-click point. `actions` is an array of
     * { label, hint, icon, run } descriptors; every descriptor becomes one menu
     * item. `anchor` is the row the menu belongs to, so it can follow the list.
     */
    const openContextMenu = (event, actions, anchor) => {
      closeContextMenu()
      if (actions.length === 0) return
      const menu = document.createElement('div')
      menu.setAttribute(ATTR_CONTEXT_MENU, '')
      menu.setAttribute('role', 'menu')
      const buttons = []
      for (const item of actions) {
        const button = document.createElement('button')
        button.type = 'button'
        button.setAttribute('role', 'menuitem')
        const icon = menuIcon(item.icon ?? '')
        if (icon !== null) button.appendChild(icon)
        const label = document.createElement('span')
        label.className = 'dsh-fold-menu-label'
        label.textContent = item.label
        button.appendChild(label)
        if (item.hint !== undefined && item.hint !== '') {
          const hint = document.createElement('span')
          hint.className = 'dsh-fold-menu-hint'
          hint.textContent = item.hint
          button.appendChild(hint)
        }
        button.addEventListener('click', (click) => {
          closeContextMenu()
          item.run()
          click.preventDefault()
          click.stopPropagation()
        })
        menu.appendChild(button)
        buttons.push(button)
      }
      // The shipped picker closes on any document mousedown outside its card,
      // so a click on this detached menu must not reach that listener, and
      // must not move focus off the picker either.
      const keepFocus = (pressed) => {
        pressed.stopPropagation()
        pressed.preventDefault()
      }
      menu.addEventListener('mousedown', keepFocus, true)
      menu.addEventListener('pointerdown', keepFocus, true)
      document.body.appendChild(menu)
      placeContextMenu(menu, event, anchor)
      // Deliberately no focus() here. The shipped picker closes itself from its
      // own blur handler the moment focus leaves its card, so focusing this
      // detached menu would dismiss the model list it belongs to. Focus stays
      // where it is, and the arrow keys move a cursor instead: `aria-current`
      // marks the highlighted item and Enter activates whichever one it is on.
      let cursor = 0
      const markCursor = () => {
        buttons.forEach((button, index) => {
          if (index === cursor) button.setAttribute('aria-current', 'true')
          else button.removeAttribute('aria-current')
        })
        buttons[cursor]?.scrollIntoView({ block: 'nearest' })
      }
      markCursor()
      const onOutside = (outside) => {
        if (menu.contains(outside.target)) return
        closeContextMenu()
      }
      const onKey = (pressed) => {
        if (pressed.key === 'Escape') {
          pressed.preventDefault()
          closeContextMenu()
          return
        }
        if (pressed.key === 'ArrowDown' || pressed.key === 'ArrowUp') {
          pressed.preventDefault()
          pressed.stopPropagation()
          const step = pressed.key === 'ArrowDown' ? 1 : -1
          cursor = (cursor + step + buttons.length) % buttons.length
          markCursor()
          return
        }
        if (pressed.key === 'Enter') {
          pressed.preventDefault()
          pressed.stopPropagation()
          buttons[cursor]?.click()
        }
      }
      contextMenuCleanup = () => {
        document.removeEventListener('pointerdown', onOutside, true)
        document.removeEventListener('keydown', onKey, true)
      }
      contextMenuTimer = later(() => {
        contextMenuTimer = null
        if (contextMenuCleanup === null) return
        document.addEventListener('pointerdown', onOutside, true)
        document.addEventListener('keydown', onKey, true)
      }, 0)
    }

    /** Hide one model row, persist the choice, and refresh every open menu. */
    const hideModel = (row) => {
      const key = modelKey(row)
      if (key === '') return
      const ids = readHidden()
      ids.add(key)
      writeHidden(ids)
      refreshAllMenus()
    }

    /**
     * Toggle one model's hidden state and refresh every open menu. Used by the
     * per-provider hidden-model checklist so each tick is independent.
     */
    const setModelHidden = (row, hidden) => {
      const key = modelKey(row)
      if (key === '') return
      const ids = readHidden()
      if (hidden) ids.add(key)
      else ids.delete(key)
      writeHidden(ids)
      // The checklist's own provider may have just changed height.
      refreshAllMenus()
    }

    /**
     * Open a checklist of this provider's models with checkboxes for the
     * hidden ones. Ticking a box reveals that model; unticking hides it again.
     * The menu stays open while ticking so several models can be changed at once.
     */
    const openHiddenChecklist = (event, section) => {
      closeContextMenu()
      const rows = rowsOf(section)
      if (rows.length === 0) return
      const menu = document.createElement('div')
      menu.setAttribute(ATTR_CONTEXT_MENU, '')
      menu.setAttribute('role', 'menu')
      const heading = document.createElement('div')
      heading.setAttribute('role', 'presentation')
      const headingText = document.createElement('span')
      headingText.textContent = translate('showHidden')
      const headingMeta = document.createElement('span')
      headingMeta.className = 'dsh-fold-menu-meta'
      const showCount = () => {
        const shown = rows.reduce((total, row) => total + (isModelHidden(row) ? 0 : 1), 0)
        headingMeta.textContent = `${shown}/${rows.length}`
      }
      showCount()
      heading.append(headingText, headingMeta)
      menu.appendChild(heading)
      const keepFocus = (pressed) => {
        pressed.stopPropagation()
        pressed.preventDefault()
      }
      menu.addEventListener('mousedown', keepFocus, true)
      menu.addEventListener('pointerdown', keepFocus, true)
      const items = []
      for (const row of rows) {
        const key = modelKey(row)
        if (key === '') continue
        const item = document.createElement('button')
        item.type = 'button'
        item.setAttribute('role', 'menuitemcheckbox')
        const box = document.createElement('span')
        box.className = 'dsh-fold-check'
        box.setAttribute('aria-hidden', 'true')
        if (!isModelHidden(row)) box.classList.add('is-checked')
        const name = document.createElement('span')
        name.className = 'dsh-fold-menu-label'
        name.textContent = modelLabelOf(row)
        item.append(box, name)
        item.setAttribute('aria-checked', isModelHidden(row) ? 'false' : 'true')
        item.addEventListener('click', (click) => {
          const nowHidden = isModelHidden(row)
          setModelHidden(row, !nowHidden)
          box.classList.toggle('is-checked', nowHidden)
          item.setAttribute('aria-checked', nowHidden ? 'false' : 'true')
          showCount()
          click.preventDefault()
          click.stopPropagation()
        })
        menu.appendChild(item)
        items.push(item)
      }
      document.body.appendChild(menu)
      placeContextMenu(menu, event, section)
      // Same cursor model as the action menu: no focus(), just a marked item.
      let cursor = 0
      const markCursor = () => {
        items.forEach((item, index) => {
          if (index === cursor) item.setAttribute('aria-current', 'true')
          else item.removeAttribute('aria-current')
        })
        items[cursor]?.scrollIntoView({ block: 'nearest' })
      }
      markCursor()
      const onOutside = (outside) => {
        if (menu.contains(outside.target)) return
        closeContextMenu()
      }
      const onKey = (pressed) => {
        if (pressed.key === 'Escape') {
          pressed.preventDefault()
          closeContextMenu()
          return
        }
        if (pressed.key === 'ArrowDown' || pressed.key === 'ArrowUp') {
          if (items.length === 0) return
          pressed.preventDefault()
          pressed.stopPropagation()
          const step = pressed.key === 'ArrowDown' ? 1 : -1
          cursor = (cursor + step + items.length) % items.length
          markCursor()
          return
        }
        if (pressed.key === 'Enter' || pressed.key === ' ') {
          pressed.preventDefault()
          pressed.stopPropagation()
          items[cursor]?.click()
        }
      }
      contextMenuCleanup = () => {
        document.removeEventListener('pointerdown', onOutside, true)
        document.removeEventListener('keydown', onKey, true)
      }
      contextMenuTimer = later(() => {
        contextMenuTimer = null
        if (contextMenuCleanup === null) return
        document.addEventListener('pointerdown', onOutside, true)
        document.addEventListener('keydown', onKey, true)
      }, 0)
    }

    /** Mount the stylesheet, the observer and the delegated listeners. */
    const mount = () => {
      if (typeof document === 'undefined') return () => {}
      pluginDisposed = false
      const style = document.createElement('style')
      style.setAttribute('data-plugin', PACKAGE_ID)
      style.setAttribute('data-plugin-css', STYLE_ID)
      style.textContent = CSS
      document.head.appendChild(style)

      const state = { disposed: false, timer: null }

      /** One pass over every mounted model-menu container, including empty results. */
      const run = () => {
        if (state.disposed) return
        const containers = document.querySelectorAll('[id$="-models"][role="menu"]')
        for (const container of containers) {
          const surface = surfaceOf(container)
          if (surface !== null) {
            setAttribute(surface, ATTR_SURFACE, '')
            markSearchRow(surface)
          }
          decorate(container)
          updateFade(container)
          if (surface === null) continue
          if (container.querySelector(':scope > [data-menu-group]') !== null) {
            installLocateButton(surface, container, surface.querySelector(`[${ATTR_LOCATE}]`))
          } else {
            surface.querySelector(`[${ATTR_LOCATE}]`)?.remove()
          }
        }
      }

      const schedule = () => {
        if (state.disposed || state.timer !== null) return
        state.timer = later(() => {
          state.timer = null
          run()
        }, 24)
      }

        /** The group a foldable heading belongs to, or null. */
      const foldableOf = (element) => {
        const heading = element.closest('[data-menu-group-heading]')
        if (heading === null) return null
        const section = heading.parentElement
        if (section === null || !section.hasAttribute(ATTR_COLLAPSIBLE)) return null
        const container = section.closest('[role="menu"][id$="-models"]')
        if (container === null) return null
        return { section, container }
      }

      /** Keep the row the keyboard is on: a heading is not a focusable node. */
      const onMouseDown = (event) => {
        const target = event.target
        if (!(target instanceof Element)) return
        // The synthetic archive header has no ATTR_COLLAPSIBLE, so foldableOf
        // would miss it; keep focus in the menu there too.
        const archiveHeader = target.closest(`section[${ATTR_ARCHIVE_HEADER}]`)
        if (archiveHeader !== null) {
          if (target.closest('[data-menu-group-heading]') !== null) event.preventDefault()
          return
        }
        if (foldableOf(target) === null) return
        event.preventDefault()
      }

      /** Right-click a model row to hide it, or a provider heading for actions. */
      const onContextMenu = (event) => {
        closeContextMenu()
        const target = event.target
        if (!(target instanceof Element)) return
        if (target.closest(`[${ATTR_CONTEXT_MENU}]`) !== null) return
        const archiveHeader = target.closest(`section[${ATTR_ARCHIVE_HEADER}]`)

        // Right-click a model row: offer to hide that one model. Copies in the
        // archive are mapped back to their shipped row so hiding works there too.
        const row = target.closest('button[role="menuitemradio"]')
        if (row !== null) {
          const container = row.closest('[id$="-models"][role="menu"]')
          if (container === null) return
          let original = row
          if (archiveHeader !== null) original = originalRowFor(row, container) ?? row
          if (isModelHidden(original)) return
          openContextMenu(event, [{
            label: translate('hideModel'),
            hint: translate('hideModelHint'),
            icon: 'hide',
            run: () => hideModel(original),
          }], row)
          event.preventDefault()
          event.stopPropagation()
          return
        }

        // Right-click a provider heading: archive / unarchive plus a menu to
        // reveal any models hidden under that provider.
        if (archiveHeader === null) {
          const foldable = foldableOf(target)
          if (foldable === null) return
          const { section } = foldable
          const rows = rowsOf(section)
          const key = providerKeyOf(section, rows)
          if (key === '') return
          const archived = isArchived(key)
          const at = { clientX: event.clientX, clientY: event.clientY }
          const actions = [{
            label: translate(archived ? 'unarchive' : 'archive'),
            hint: archived ? undefined : translate('archiveHint'),
            icon: archived ? 'restore' : 'archive',
            run: () => setArchived(key, !archived),
          }]
          const hiddenCount = hiddenCountOf(section)
          if (hiddenCount > 0) actions.push({
            label: translate('showHidden'),
            hint: String(hiddenCount),
            icon: 'list',
            run: () => openHiddenChecklist(at, section),
          })
          // Only offered when there is something to undo, so the menu stays
          // short in the common case.
          if (readArchived().size > 0 || readHidden().size > 0) actions.push({
            label: translate('resetAll'),
            hint: translate('resetAllHint'),
            icon: 'reset',
            run: resetAll,
          })
          openContextMenu(event, actions, section)
        } else {
          // Right-clicking a provider inside the archive opens the same actions.
          const nested = target.closest(`section[${ATTR_ARCHIVE_HEADER}] [data-menu-group][${ATTR_ARCHIVE_KEY}]`)
          const container = archiveHeader.closest('[id$="-models"][role="menu"]')
          if (nested === null || container === null) return
          const key = nested.getAttribute(ATTR_ARCHIVE_KEY) ?? ''
          if (key === '') return
          const at = { clientX: event.clientX, clientY: event.clientY }
          const actions = [{
            label: translate('unarchive'),
            icon: 'restore',
            run: () => setArchived(key, false),
          }]
          const hiddenCount = hiddenCountOf(nested)
          if (hiddenCount > 0) actions.push({
            label: translate('showHidden'),
            hint: String(hiddenCount),
            icon: 'list',
            run: () => openHiddenChecklist(at, nested),
          })
          if (readArchived().size > 0 || readHidden().size > 0) actions.push({
            label: translate('resetAll'),
            hint: translate('resetAllHint'),
            icon: 'reset',
            run: resetAll,
          })
          openContextMenu(event, actions, nested)
        }
        event.preventDefault()
        event.stopPropagation()
      }

      /** Fold or unfold the group whose heading was clicked. */
      const onClick = (event) => {
        const target = event.target
        if (!(target instanceof Element)) return
        if (target.closest(`[${ATTR_LOCATE}]`) !== null) {
          const surface = target.closest('[id$="-menu"]')
          const container = surface?.querySelector('[role="menu"][id$="-models"]')
          if (container instanceof Element) locateCurrent(container)
          event.preventDefault()
          event.stopPropagation()
          return
        }
        const archiveHeader = target.closest(`section[${ATTR_ARCHIVE_HEADER}]`)
        const nested = archiveHeader === null
          ? null
          : target.closest(`section[${ATTR_ARCHIVE_HEADER}] [data-menu-group][${ATTR_ARCHIVE_KEY}]`)
        // A right-click menu button may be inside the header area; leave it
        // to the menu's own click handler.
        if (target.closest(`[${ATTR_CONTEXT_MENU}]`) !== null) return
        const heading = target.closest('[data-menu-group-heading]')

        // Clicking the archive group's own heading folds the whole group. This
        // is checked before foldableOf because the synthetic header is not a
        // collapsible provider section.
        if (archiveHeader !== null && heading === archiveHeader.firstElementChild) {
          const container = archiveHeader.closest('[id$="-models"][role="menu"]')
          const collapsed = !archiveHeader.hasAttribute(ATTR_COLLAPSED)
          setAttribute(archiveHeader, ATTR_COLLAPSED, collapsed ? '1' : null)
          syncHeadingState(archiveHeader)
          if (container !== null) {
            setAttribute(container, ATTR_ARCHIVE_OPEN, collapsed ? null : '')
            updateFade(container)
            repositionContextMenu()
          }
          event.preventDefault()
          event.stopPropagation()
          return
        }

        // Archived rows are inert copies: forward the click to the shipped
        // model row so selecting a model from the archive still works.
        if (nested !== null) {
          if (heading === nested.firstElementChild) {
            // Clicking a provider inside the archive only folds or unfolds it,
            // like any other provider heading. Restoring it is done from the
            // right-click menu so a click can never eject it by accident.
            const collapsed = !nested.hasAttribute(ATTR_COLLAPSED)
            setAttribute(nested, ATTR_COLLAPSED, collapsed ? '1' : null)
            syncHeadingState(nested)
            const container = archiveHeader.closest('[id$="-models"][role="menu"]')
            if (container !== null) {
              updateFade(container)
              repositionContextMenu()
            }
          } else if (target.closest('button[role="menuitemradio"]') !== null) {
            const copy = target.closest('button[role="menuitemradio"]')
            const container = archiveHeader.closest('[id$="-models"][role="menu"]')
            const row = container === null ? null : originalRowFor(copy, container)
            if (row !== null && !row.disabled) row.click()
          }
          event.preventDefault()
          event.stopPropagation()
          return
        }

        const foldable = foldableOf(target)
        if (foldable === null) return
        // While a query is typed every group is open; a toggle would be undone
        // by the next pass, so it is ignored instead of flickering.
        if (isForced(foldable.container)) return
        const { section, container } = foldable
        const collapsed = !section.hasAttribute(ATTR_COLLAPSED)
        setAttribute(section, ATTR_COLLAPSED, collapsed ? '1' : null)
        syncHeadingState(section)
        updateFade(container)
        repositionContextMenu()
        event.preventDefault()
        event.stopPropagation()
        // The row the keyboard is on may just have been hidden; hand it to a
        // row that is still drawn, or back to the search field.
        const active = document.activeElement
        if (!(active instanceof Element) || !section.contains(active) || !collapsed) return
        const search = searchOf(container)
        if (search !== null) {
          search.focus({ preventScroll: true })
          return
        }
        const next = [...container.querySelectorAll('button[role="menuitemradio"]:not([disabled])')].find(isRendered)
        if (next !== undefined) next.focus({ preventScroll: true })
      }

      /** Walk rendered model rows only, so a folded group is skipped. */
      const onKeyDown = (event) => {
        if (event.defaultPrevented || event.isComposing) return
        const key = event.key
        if (key !== 'ArrowDown' && key !== 'ArrowUp') return
        const target = event.target
        if (!(target instanceof Element)) return
        const surface = target.closest('[id$="-menu"]')
        if (surface === null) return
        const container = surface.querySelector('[role="menu"][id$="-models"]')
        if (container === null) return
        // With nothing folded or archived the shipped handler is already
        // correct, so the keystroke is left to it.
        if (container.querySelector(`[${ATTR_COLLAPSED}], [${ATTR_ARCHIVED}]`) === null) return
        // Archive copies are inert: they have no React fiber, so focusing one
        // cannot update the picker's highlighted index and Enter would select
        // the stale model. Skip them here; archived providers stay reachable by
        // clicking their copy or by searching.
        const rows = [...container.querySelectorAll('button[role="menuitemradio"]:not([disabled])')]
        const rendered = rows.filter(row => !row.hasAttribute(ATTR_ARCHIVE_KEY) && isRendered(row))
        if (rendered.length === 0) {
          event.preventDefault()
          event.stopPropagation()
          return
        }
        let at = rendered.indexOf(document.activeElement)
        if (at < 0) {
          const highlighted = rendered.find(row => row.hasAttribute('data-highlighted'))
          const checked = rendered.find(row => row.getAttribute('aria-checked') === 'true')
          const anchor = highlighted ?? checked
          if (anchor !== undefined) at = rendered.indexOf(anchor)
        }
        const step = key === 'ArrowDown' ? 1 : -1
        const next = at < 0
          ? (step > 0 ? 0 : rendered.length - 1)
          : (at + step + rendered.length) % rendered.length
        const copy = rendered[next]
        if (copy === undefined) return
        event.preventDefault()
        event.stopPropagation()
        // Focusing the row is what tells the shipped picker which row is
        // highlighted; the search field takes the keystrokes back afterwards.
        copy.focus({ preventScroll: true })
        const search = surface.querySelector('input[role="searchbox"]')
        if (search !== null && search !== document.activeElement) search.focus({ preventScroll: true })
      }

      /** A typed query reopens every group; clearing it restores the folds. */
      const onInput = (event) => {
        const target = event.target
        if (!(target instanceof HTMLInputElement)) return
        const surface = target.parentElement?.closest('[id$="-menu"]')
        if (surface === null || surface === undefined) return
        if (surface.querySelector('[role="menu"][id$="-models"]') === null) return
        schedule()
      }

      /** Scrolling the list changes whether more groups sit below the fold. */
      const onScroll = (event) => {
        if (state.disposed) return
        const target = event.target
        if (!(target instanceof Element)) return
        if (!target.matches('[id$="-models"][role="menu"]')) return
        updateFade(target)
        // A right-click menu belongs to one row, so it has to ride along with it.
        repositionContextMenu()
      }

      const observer = new MutationObserver((records) => {
        if (state.disposed) return
        let relevant = false
        let immediate = false
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (!(node instanceof Element)) continue
            if (node.matches('[data-menu-group]') || node.querySelector('[data-menu-group]') !== null) {
              immediate = true
              break
            }
          }
          if (immediate) break
          const host = record.target instanceof Element ? record.target : record.target.parentElement
          if (host !== null && host.closest('[data-menu-group]') !== null) relevant = true
        }
        if (!relevant && !immediate) return
        // The batch that opens a menu is handled before the browser paints, so
        // the list never flashes open and then collapses.
        if (immediate) run()
        else schedule()
      })
      observer.observe(document.body, { childList: true, subtree: true })

      document.addEventListener('mousedown', onMouseDown, true)
      document.addEventListener('contextmenu', onContextMenu, true)
      document.addEventListener('click', onClick, true)
      document.addEventListener('keydown', onKeyDown, true)
      document.addEventListener('input', onInput, true)
      // Capture phase, because a scroll event does not bubble from the list.
      document.addEventListener('scroll', onScroll, true)
      run()

      // A handle for diagnosis from the page console; removed on disposal.
      globalThis.__dshModelGroupFold = { decorate: run, request: schedule }

      return () => {
        state.disposed = true
        pluginDisposed = true
        if (state.timer !== null) window.clearTimeout(state.timer)
        closeContextMenu()
        cancelPending()
        observer.disconnect()
        document.removeEventListener('mousedown', onMouseDown, true)
        document.removeEventListener('contextmenu', onContextMenu, true)
        document.removeEventListener('click', onClick, true)
        document.removeEventListener('keydown', onKeyDown, true)
        document.removeEventListener('input', onInput, true)
        document.removeEventListener('scroll', onScroll, true)
        for (const section of document.querySelectorAll(`[${ATTR_MODEL_HIDDEN}]`)) section.removeAttribute(ATTR_MODEL_HIDDEN)
        for (const section of document.querySelectorAll(`[${ATTR_COLLAPSIBLE}], [${ATTR_COLLAPSED}], [${ATTR_PROVIDER}], [${ATTR_ARCHIVED}], [${ATTR_ARCHIVE_HEADER}], [${ATTR_ARCHIVE_SIGNATURE}], [${ATTR_ARCHIVE_KEY}], [${ATTR_ARCHIVE_OPEN}], [${ATTR_INIT}], [${ATTR_PRESEARCH}], [${ATTR_SEARCHING}], [${ATTR_SCROLL_TOP}], [${ATTR_FLASH}], [${ATTR_CURRENT}], [${ATTR_COUNT}], [${ATTR_FADE}]`)) {
          section.removeAttribute(ATTR_COLLAPSIBLE)
          section.removeAttribute(ATTR_COLLAPSED)
          section.removeAttribute(ATTR_PROVIDER)
          section.removeAttribute(ATTR_ARCHIVED)
          if (section.hasAttribute(ATTR_ARCHIVE_HEADER)) section.remove()
          section.removeAttribute(ATTR_ARCHIVE_HEADER)
          section.removeAttribute(ATTR_ARCHIVE_SIGNATURE)
          section.removeAttribute(ATTR_ARCHIVE_KEY)
          section.removeAttribute(ATTR_ARCHIVE_OPEN)
          section.removeAttribute(ATTR_INIT)
          section.removeAttribute(ATTR_PRESEARCH)
          section.removeAttribute(ATTR_SEARCHING)
          section.removeAttribute(ATTR_SCROLL_TOP)
          section.removeAttribute(ATTR_FLASH)
          section.removeAttribute(ATTR_CURRENT)
          section.removeAttribute(ATTR_COUNT)
          section.removeAttribute(ATTR_FADE)
        }
        // The shipped headings are only made operable for the lifetime of this
        // plugin, so every attribute this plugin added has to come back off.
        for (const heading of document.querySelectorAll(`[${ATTR_HEADING}]`)) {
          heading.removeAttribute(ATTR_HEADING)
          heading.removeAttribute('role')
          heading.removeAttribute('tabindex')
          heading.removeAttribute('aria-haspopup')
          heading.removeAttribute('aria-expanded')
        }
        closeContextMenu()
        for (const surface of document.querySelectorAll(`[${ATTR_SURFACE}]`)) {
          surface.removeAttribute(ATTR_SURFACE)
          for (const row of surface.querySelectorAll(`[${ATTR_SEARCH_ROW}]`)) row.removeAttribute(ATTR_SEARCH_ROW)
        }
        for (const locate of document.querySelectorAll(`[${ATTR_LOCATE}]`)) locate.remove()
        style.remove()
        if (globalThis.__dshModelGroupFold !== undefined) delete globalThis.__dshModelGroupFold
      }
    }

    /** Register the decoration for the lifetime of this client entry. */
    const apply = (ctx) => {
      ctx.effect(() => ctx.locale.register(LOCALE_NAMESPACE, DICTIONARIES), 'model-group-fold: dictionaries')
      // Bound once, then called per string, so a language switch mid-session is
      // picked up by the next menu that is opened.
      translate = ctx.locale.bind(LOCALE_NAMESPACE)
      ctx.effect(mount, 'model-group-fold: model menu folding')
    }

    return { inject: ['locale'], apply }
  },
})
