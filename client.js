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
 *
 * Provider sections are also pinned to a fixed order, so the list stops
 * reshuffling itself: DSH's two built-in routes lead, then the providers in
 * the order the Host configuration added them, and the archive group last.
 * Only each section's display slot is set (CSS `order`), so the shipped picker
 * still owns every node it rendered.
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
    /** Persistent first-seen provider order, keyed by stable provider id. */
    const ORDER_STORAGE_KEY = 'dsh-model-group-fold:provider-order'
    /** Set once that order has been laid out from the Host configuration. */
    const ORDER_SEEDED_KEY = 'dsh-model-group-fold:provider-order-seeded'
    /** Providers the user pinned to the very top, newest pin first. */
    const TOP_STORAGE_KEY = 'dsh-model-group-fold:top-pinned-providers'
    /** The arrangement the user dragged the provider cards into, top first. */
    const MANUAL_STORAGE_KEY = 'dsh-model-group-fold:manual-order'
    /** On a provider section: it is the card being dragged right now. */
    const ATTR_DRAGGING = 'data-fold-dragging'
    /** On a provider section: it is held but not yet lifted (press in progress). */
    const ATTR_HOLDING = 'data-fold-holding'
    /** On the group container: a drag is in progress, so nothing selects. */
    const ATTR_DRAG_ACTIVE = 'data-fold-drag-active'
    /** On the group container: one frame of reading the slots, settles off. */
    const ATTR_DRAG_MEASURE = 'data-fold-drag-measure'
    /** How long the left button has to rest on a heading before a drag starts. */
    const DRAG_HOLD_MS = 320
    /** How far the pointer may travel while holding before the drag is dropped. */
    const DRAG_SLOP_PX = 6
    /**
     * How long the pick-up, the settling and the drop each take. The settle is
     * the slowest: the list may take its time to make room behind a card that
     * already answered the press. The drop is shorter than the lift so a card
     * never looks like it is still held once it has landed.
     */
    const DRAG_SETTLE_MS = 200
    const DRAG_DROP_MS = 180
    /**
     * What `ORDER_SEEDED_KEY` holds once the order was laid out by the current
     * seeding rule. Bumped whenever that rule changes, so an installation that
     * pinned an order under an older rule lays it out again from the Host
     * configuration instead of keeping a stale list for good.
     */
    const ORDER_SEED_VERSION = '3'
    /**
     * The two routes DSH itself puts first in every model list. They are not
     * "added" by anyone, so they keep the shipped priority and are pinned
     * ahead of everything the user configured.
     */
    const PINNED_FIRST = ['deepseek-account', 'deepseek-official']
    /** On a provider section: the slot it is pinned to in that fixed order. */
    const ATTR_RANK = 'data-fold-rank'
    /**
     * The slot the synthetic archive group takes. It has to stay below every
     * pinned provider, and the pinned slots grow one by one, so it sits at the
     * end of the number line instead of at a fixed position.
     */
    const ARCHIVE_ORDER = 1000000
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
    /* The Magpie view: the same menu regrouped by the suffix a model name
       carries ("GLM-5.4-Trial · ZCode" -> "ZCode"), offered next to "locate
       current model". Only providers whose name mentions Magpie are regrouped;
       every other provider is drawn exactly as the native view draws it. The
       choice is never persisted: a menu that is closed and opened again starts
       in the native grouping. */
    const ATTR_MODE = 'data-fold-magpie-mode'
    const ATTR_MODE_ACTIVE = 'data-fold-magpie-active'
    const ATTR_MODE_ROW = 'data-fold-mode-row'
    const ATTR_MAGPIE_GROUP = 'data-fold-magpie-group'
    const ATTR_MAGPIE_KEY = 'data-fold-magpie-key'
    const ATTR_MAGPIE_HIDDEN = 'data-fold-magpie-hidden'
    const ATTR_MAGPIE_SOURCE = 'data-fold-magpie-source'
    const ATTR_MAGPIE_SIGNATURE = 'data-fold-magpie-signature'
    /** On the trailing span of a Magpie heading: the suffix, drawn as a chip. */
    const ATTR_MAGPIE_SUFFIX = 'data-fold-magpie-suffix'
    /** On the trailing span of a Magpie heading: the group has no suffix. */
    const ATTR_MAGPIE_SUFFIXLESS = 'data-fold-magpie-suffixless'
    /** Providers whose name mentions Magpie are the ones the Magpie view splits. */
    const MAGPIE_PATTERN = /magpie/i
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
        pinTop: '置顶',
        pinTopHint: '固定在列表最上面',
        unpinTop: '取消置顶',
        archiveGroup: '归档折叠',
        archive: '归档折叠',
        unarchive: '取消归档折叠',
        archiveHint: '存起不用的供应商',
        showHidden: '显示被隐藏的模型',
        hideModel: '隐藏该模型',
        hideModelHint: '不再显示在列表里',
        resetAll: '全部恢复',
        resetAllHint: '清除归档与隐藏',
        magpieMode: 'Magpie 模式',
        magpieModeOn: '切回原生分组',
        magpieModeHint: '按模型名后缀分组',
        magpieModeOnHint: '回到按供应商分组',
        magpieSuffixless: '无后缀',
        magpieGroupHint: '按后缀分组的 Magpie 模型',
      },
      en: {
        locate: 'Locate current model',
        pinTop: 'Pin to top',
        pinTopHint: 'Keep it at the top of the list',
        unpinTop: 'Unpin',
        archiveGroup: 'Archived',
        archive: 'Archive',
        unarchive: 'Restore from archive',
        archiveHint: 'Put away unused providers',
        showHidden: 'Show hidden models',
        hideModel: 'Hide this model',
        hideModelHint: 'Keep it out of the list',
        resetAll: 'Reset all',
        resetAllHint: 'Clear archive and hidden models',
        magpieMode: 'Magpie mode',
        magpieModeOn: 'Back to native grouping',
        magpieModeHint: 'Group by model-name suffix',
        magpieModeOnHint: 'Group by provider again',
        magpieSuffixless: 'No suffix',
        magpieGroupHint: 'Magpie models grouped by suffix',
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
  /* The search row, the utility row and the scrolling list are all direct
     children of the surface. Keeping the surface a column flex box lets the two
     rows keep their fixed heights while only the list scrolls, so the search
     field never collapses out of the top of the menu. */
  display: flex !important;
  flex-direction: column !important;
  --dsh-fold-accent: var(--dsw-alias-state-business-primary);
  --dsh-fold-panel: var(--dsw-specific-menu);
  --dsh-fold-card: var(--dsw-alias-bg-module-platform);
  --dsh-fold-line: var(--dsw-alias-border-l1);
  --dsh-fold-edge: var(--dsw-alias-border-l2);
  --dsh-fold-text: var(--dsw-alias-label-primary);
  --dsh-fold-dim: var(--dsw-alias-label-secondary);
  --dsh-fold-faint: var(--dsw-alias-label-tertiary);
  /* The suffix chip of a Magpie heading. A sky/violet pair reads as "this is a
     tag, not a name" against both the light and the dark palette, and stays
     apart from --dsh-fold-accent, which already means "selected". */
  --dsh-fold-suffix: #5b8cff;
  --dsh-fold-suffix-bg: color-mix(in srgb, #5b8cff 16%, transparent);
  --dsh-fold-suffix-edge: color-mix(in srgb, #5b8cff 38%, transparent);
  --dsh-fold-suffixless: var(--dsw-alias-label-tertiary);
  --dsh-fold-suffixless-bg: color-mix(in srgb, var(--dsw-alias-label-tertiary) 14%, transparent);
  --dsh-fold-suffixless-edge: color-mix(in srgb, var(--dsw-alias-label-tertiary) 26%, transparent);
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
  /* scale overshoots a little on the way up, which is what makes the pick-up
     read as a lift rather than a resize; the drop (written inline) eases back
     without any overshoot, so a landed card never looks still held. */
  transition: border-color 140ms ease, scale 200ms cubic-bezier(0.2, 1.25, 0.4, 1), rotate 160ms ease, box-shadow 200ms ease, opacity 160ms ease;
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
/* The suffix that distinguishes one Magpie group from the next: a tinted chip
   right after the shared "Magpie-" prefix. It is the only coloured word in a
   heading, so a long list of groups can be scanned by suffix, and it never
   borrows --dsh-fold-accent, which already means "the selected provider". A
   group whose models carry no suffix gets the same chip in the muted text
   level instead, so "nothing here" reads as nothing rather than as a tag.
   The heading turns into a flex row here so a long suffix is cut inside the
   chip: with the heading's own ellipsis the whole chip, colour included,
   would vanish behind "Magpie-…". */
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_MAGPIE_GROUP}] > [data-menu-group-heading] {
  display: flex;
  align-items: baseline;
  gap: 2px;
}
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_MAGPIE_GROUP}] > [data-menu-group-heading] > span:first-child {
  flex: 0 0 auto;
}
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_MAGPIE_GROUP}] > [data-menu-group-heading] > [${ATTR_MAGPIE_SUFFIX}] {
  flex: 0 1 auto;
  min-width: 0;
  /* Both ends stay readable: the head says what kind of tag it is, the tail
     says which channel it is, and the middle is what gets dropped. */
  direction: rtl;
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
  padding: 0 6px;
  border: 1px solid var(--dsh-fold-suffix-edge);
  border-radius: 999px;
  background: var(--dsh-fold-suffix-bg);
  color: var(--dsh-fold-suffix);
  font-weight: 600;
  letter-spacing: 0.01em;
}
[${ATTR_SURFACE}] [id$="-models"] section[${ATTR_MAGPIE_GROUP}] > [data-menu-group-heading] > [${ATTR_MAGPIE_SUFFIXLESS}] {
  border-color: var(--dsh-fold-suffixless-edge);
  background: var(--dsh-fold-suffixless-bg);
  color: var(--dsh-fold-suffixless);
  font-weight: 500;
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
  /* The surface is a fixed-height flex column. Without this, a long list makes
     the shipped search row shrink to nothing and the utility buttons end up
     flush against the top edge with no field above them. */
  flex: 0 0 auto !important;
  height: 32px;
  min-height: 32px;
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
/* Archived providers and their synthetic archive group sit below the rest. Their
   slots come from the pinned first-seen order written on each section, so no
   rule here fixes a position. */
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
/* The utility row holds "locate current model" and the Magpie switch side by
   side, each taking half of it. */
[${ATTR_SURFACE}] [${ATTR_MODE_ROW}] {
  display: flex;
  align-items: stretch;
  flex: 0 0 auto !important;
  gap: 6px;
  margin: 0 4px 6px;
}
[${ATTR_SURFACE}] [${ATTR_MODE_ROW}] > button {
  flex: 1 1 0;
  min-width: 0;
  margin: 0;
}
[${ATTR_SURFACE}] [${ATTR_MODE}] {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  min-height: 32px;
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
[${ATTR_SURFACE}] [${ATTR_MODE}] [data-fold-mode-icon] {
  display: block;
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--dsh-fold-faint, currentColor);
}
[${ATTR_SURFACE}] [${ATTR_MODE}] > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
[${ATTR_SURFACE}] [${ATTR_MODE}]:hover {
  background: color-mix(in srgb, var(--dsh-fold-accent) 10%, transparent);
  color: var(--dsh-fold-text, inherit);
}
[${ATTR_SURFACE}] [${ATTR_MODE}]:hover [data-fold-mode-icon] {
  color: var(--dsh-fold-accent, currentColor);
}
[${ATTR_SURFACE}] [${ATTR_MODE}]:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 1px var(--dsh-fold-accent);
}
[${ATTR_SURFACE}] [${ATTR_MODE}]:active {
  background: color-mix(in srgb, var(--dsh-fold-accent) 16%, transparent);
}
[${ATTR_SURFACE}] [${ATTR_MODE}][aria-pressed="true"] {
  background: color-mix(in srgb, var(--dsh-fold-accent) 12%, transparent);
  color: var(--dsh-fold-text, inherit);
}
[${ATTR_SURFACE}] [${ATTR_MODE}][aria-pressed="true"] [data-fold-mode-icon] {
  color: var(--dsh-fold-accent, currentColor);
}
/* A provider the Magpie view regrouped keeps its own rows in place so the
   picker still owns them; the groups below hold the copies that are drawn. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_MAGPIE_HIDDEN}] {
  display: none !important;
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
  section[data-menu-group][data-fold-collapsible="1"] > [data-menu-group-heading]::after,
  [${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] {
    transition: none;
  }
  [${ATTR_SURFACE}] [${ATTR_FLASH}] > [data-menu-group-heading],
  [${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_HOLDING}] > [data-menu-group-heading] {
    animation: none;
  }
  /* Without the lift animation the card still has to say it was picked up, so
     the shadow and the accent edge stay; only the movement is taken away. */
  [${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_DRAGGING}] {
    scale: 1;
    rotate: 0deg;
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
/* A long press on a heading picks the card up. Three states, so a press is never
   silent: the card first sinks under the pointer, then lifts off the list and
   follows it, and the rest of the list dims for as long as it is held. The lift
   is drawn with the individual scale and rotate properties, so the inline
   transform that follows the pointer can stay free of any transition. */
[${ATTR_SURFACE}] [id$="-models"][${ATTR_DRAG_ACTIVE}] {
  user-select: none;
  cursor: grabbing;
  /* While one card is lifted, the list behind it steps back: the gap it leaves
     is easier to read, and the lifted card is the only bright thing on screen. */
  --dsh-fold-lifted: 1;
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_HOLDING}] {
  scale: 0.985;
  border-color: color-mix(in srgb, var(--dsh-fold-accent) 45%, var(--dsh-fold-edge));
}
/* The wait before the pick-up fills the heading from left to right, so the
   press is answered at once and the user sees how much longer to hold. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_HOLDING}] > [data-menu-group-heading] {
  cursor: grab;
  background-image: linear-gradient(90deg, color-mix(in srgb, var(--dsh-fold-accent) 22%, transparent), color-mix(in srgb, var(--dsh-fold-accent) 8%, transparent));
  background-repeat: no-repeat;
  background-size: 0% 100%;
  animation: dsh-fold-hold-fill ${DRAG_HOLD_MS}ms linear forwards;
}
@keyframes dsh-fold-hold-fill {
  to { background-size: 100% 100%; }
}
/* The lift is the part that has to read as "picked up": the card grows a little,
   leaves the surface with a wide soft shadow under it, and the edge turns
   accent. The shadow is drawn on the section itself (not a pseudo-element) so
   the clip on the card cannot cut it off. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_DRAGGING}] {
  position: relative;
  z-index: 5;
  scale: 1.035;
  border-color: color-mix(in srgb, var(--dsh-fold-accent) 75%, transparent);
  box-shadow: 0 1px 1px rgb(0 0 0 / 24%), 0 6px 12px -2px rgb(0 0 0 / 30%), 0 22px 44px -10px rgb(0 0 0 / 48%);
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_DRAGGING}] > [data-menu-group-heading] {
  cursor: grabbing;
}
[${ATTR_SURFACE}] [id$="-models"][${ATTR_DRAG_ACTIVE}] section[data-menu-group]:not([${ATTR_DRAGGING}]) {
  opacity: 0.55;
}
/* Reading the slots has to see where the cards will rest, not where they are
   mid-animation, so every settle is switched off for that one measurement. */
[${ATTR_SURFACE}] [id$="-models"][${ATTR_DRAG_MEASURE}] section[data-menu-group] {
  transition: none !important;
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

    /** The provider id of a group, read from a row's label wrapper. A synthetic
     *  Magpie group carries its own key instead: its rows are copies that still
     *  point at their original provider, which is not the group they sit in. */
    const providerKeyOf = (section, rows) => {
      const synthetic = section.getAttribute(ATTR_MAGPIE_KEY)
      if (synthetic !== null && synthetic !== '') return synthetic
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
     * The fixed provider order. The Host reports providers in registration
     * order, and an adapter that re-registers is deleted and re-inserted, so
     * the shipped list shuffles itself whenever a plugin reloads, a credential
     * changes, or the catalog is refetched. Every provider id is therefore
     * pinned to the slot it was first seen in and keeps it for good: the two
     * routes DSH itself puts first stay first, then the ids that have never
     * been seen are appended in the order they first appear. A provider that
     * disappears and comes back (a failed catalog load, a temporary sign-out)
     * returns to its own slot instead of being treated as new.
     *
     * The order persists in localStorage as a plain list of provider ids. If
     * storage is unavailable, orderMemory stays authoritative for the session.
     */
    let orderMemory = null
    const readOrder = () => {
      if (orderMemory !== null) return new Map(orderMemory)
      const order = new Map()
      try {
        const parsed = JSON.parse(window.localStorage.getItem(ORDER_STORAGE_KEY) ?? '[]')
        if (Array.isArray(parsed)) {
          for (const id of parsed) {
            if (typeof id === 'string' && id !== '' && !order.has(id)) order.set(id, order.size)
          }
        }
      } catch {
        // Unreadable or unavailable storage: start from the order seen now.
      }
      orderMemory = order
      return new Map(order)
    }
    const writeOrder = (order) => {
      orderMemory = new Map(order)
      try {
        window.localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify([...order.keys()]))
      } catch {
        // Persistence unavailable: orderMemory remains authoritative this session.
      }
    }

    /**
     * The providers the user pinned to the very top, newest pin first. These
     * sit above everything else, including the two built-in routes, and they
     * are kept apart from the add-order list so a re-seed cannot drop them.
     */
    let topMemory = null
    const readTop = () => {
      if (topMemory !== null) return [...topMemory]
      let ids = []
      try {
        const parsed = JSON.parse(window.localStorage.getItem(TOP_STORAGE_KEY) ?? '[]')
        if (Array.isArray(parsed)) ids = parsed.filter(id => typeof id === 'string' && id !== '')
      } catch {
        // Unreadable or unavailable storage: start empty for this session.
      }
      topMemory = [...new Set(ids)]
      return [...topMemory]
    }
    const writeTop = (ids) => {
      topMemory = [...new Set(ids)]
      try {
        window.localStorage.setItem(TOP_STORAGE_KEY, JSON.stringify(topMemory))
      } catch {
        // Persistence unavailable: topMemory remains authoritative this session.
      }
    }
    const isTopPinned = (key) => readTop().includes(key)
    /** Pin a provider to the top (newest pin first) or release it again. */
    const setTopPinned = (key, pinned) => {
      const ids = readTop().filter(id => id !== key)
      if (pinned) ids.unshift(key)
      writeTop(ids)
      refreshAllMenus()
    }

    /**
     * The arrangement the user dragged the cards into, top first. A drag writes
     * down every card that was on screen, so the list they arranged is drawn
     * back exactly as they left it; a provider added afterwards is not in it and
     * therefore keeps its automatic slot, which sits above the arrangement.
     */
    const manualMemory = new Map()
    const manualStorageKey = (magpie) => magpie ? `${MANUAL_STORAGE_KEY}:magpie` : MANUAL_STORAGE_KEY
    const readManual = (magpie = false) => {
      if (manualMemory.has(magpie)) return [...manualMemory.get(magpie)]
      let ids = []
      try {
        // Older versions stored both views together. Use that arrangement until
        // this view is dragged for the first time, then persist it separately.
        const stored = window.localStorage.getItem(manualStorageKey(magpie))
        const parsed = JSON.parse(stored ?? (magpie ? JSON.stringify(readManual()) : '[]'))
        if (Array.isArray(parsed)) ids = parsed.filter(id => typeof id === 'string' && id !== '')
      } catch {
        // Unreadable or unavailable storage: start empty for this session.
      }
      manualMemory.set(magpie, [...new Set(ids)])
      return [...manualMemory.get(magpie)]
    }
    const writeManual = (ids, magpie = false) => {
      manualMemory.set(magpie, [...new Set(ids)])
      try {
        window.localStorage.setItem(manualStorageKey(magpie), JSON.stringify(manualMemory.get(magpie)))
      } catch {
        // Persistence unavailable: manualMemory remains authoritative this session.
      }
    }

    /**
     * The slots the menu actually draws in, given the add-order list.
     *
     * Add order is stored oldest first, but the list reads newest first: a
     * provider added just now belongs at the top, where it can be found. The
     * tiers are: what the user pinned to the top (newest pin first), then every
     * provider nobody dragged (the two routes DSH ships first, then the rest in
     * reverse add order), then the arrangement the user dragged the cards into.
     * A dragged card stays where it was dropped however providers come and go;
     * an undragged one keeps following the automatic order above it. Only ids
     * the open menu actually draws get a slot.
     * @param order the add-order map (id -> first-seen slot).
     * @param keys the provider ids the open menu draws.
     */
    const rankMap = (order, keys, manual = readManual()) => {
      const present = new Set(keys)
      const ranks = new Map()
      let next = 0
      const claim = (key) => {
        if (!present.has(key) || ranks.has(key)) return
        ranks.set(key, next++)
      }
      const arranged = new Set(manual)
      for (const key of readTop()) claim(key)
      // Whatever nobody dragged keeps the automatic tiers and stays above the
      // arrangement, so a provider added later is still found at the top.
      for (const key of PINNED_FIRST) if (!arranged.has(key)) claim(key)
      for (const key of [...order.keys()].reverse()) if (!arranged.has(key)) claim(key)
      // Ids the menu draws that no list knows about (a provider seen before the
      // configuration answered) still need a slot; newest first among them too.
      for (const key of [...keys].reverse()) if (!arranged.has(key)) claim(key)
      for (const key of manual) claim(key)
      return ranks
    }
    /**
     * Add the ids that have no slot yet, keeping every slot already pinned.
     * The two built-in routes are not added by anyone, so they take the head of
     * the list whatever the Host currently reports.
     * @returns whether anything was added.
     */
    const pinInto = (order, keys) => {
      let changed = false
      const append = (key) => {
        if (key === '' || order.has(key)) return
        order.set(key, order.size)
        changed = true
      }
      for (const key of PINNED_FIRST) append(key)
      for (const key of keys) append(key)
      return changed
    }
    /**
     * Pin every provider id of the open menu that has no slot yet, then hand
     * back the whole order. `keys` is in the order the menu currently draws, so
     * a provider's slot is the position it had the first time it was seen.
     */
    const pinOrder = (keys) => {
      const order = readOrder()
      if (pinInto(order, keys)) writeOrder(order)
      return order
    }
    /**
     * While the configured order is still being read, draw from what is already
     * pinned and park the unknown ids behind it WITHOUT writing them down: the
     * configured order is about to lay the list out, and whatever the menu
     * happens to draw first must not become permanent by accident.
     */
    const provisionalOrder = (keys) => {
      const order = readOrder()
      let next = order.size
      for (const key of keys) {
        if (key === '' || order.has(key)) continue
        order.set(key, next++)
      }
      return order
    }
    /**
     * Set while the configured order has not answered yet. Only then is the
     * observed order used provisionally; afterwards every pass pins for good.
     */
    let seedPending = true
    const orderFor = (keys) => (seedPending ? provisionalOrder(keys) : pinOrder(keys))
    /**
     * Whether the configured order has already been applied once. Until it
     * has, a first menu pass can only pin whatever the Host happens to report,
     * which is exactly the order that shuffles; the configured order then
     * replaces it, once, and never again.
     */
    let seededMemory = null
    const isOrderSeeded = () => {
      if (seededMemory !== null) return seededMemory
      try {
        seededMemory = window.localStorage.getItem(ORDER_SEEDED_KEY) === ORDER_SEED_VERSION
      } catch {
        seededMemory = false
      }
      return seededMemory
    }
    const markOrderSeeded = () => {
      seededMemory = true
      try {
        window.localStorage.setItem(ORDER_SEEDED_KEY, ORDER_SEED_VERSION)
      } catch {
        // Persistence unavailable: seededMemory remains authoritative this session.
      }
    }
    /**
     * Take the order the providers were added in from the Host configuration:
     * the `providers` dict of every settings namespace that owns LLM providers
     * contributes its keys, in the order that document lists them. The first
     * time this runs it lays the whole order out from scratch — configured
     * routes in configured order, everything else (routes other plugins
     * register) behind them in the order they were first seen. After that it
     * only appends ids that are new, so a provider added later lands at the
     * end, which is where it belongs.
     * @returns whether the pinned order changed.
     */
    const seedConfiguredOrder = (keys) => {
      rememberConfiguredKeys(keys)
      if (keys.length === 0) return false
      if (isOrderSeeded()) {
        const order = readOrder()
        if (!pinInto(order, keys)) return false
        writeOrder(order)
        return true
      }
      const seen = readOrder()
      const next = new Map()
      pinInto(next, keys)
      for (const key of seen.keys()) {
        if (!next.has(key)) next.set(key, next.size)
      }
      writeOrder(next)
      markOrderSeeded()
      return true
    }
    /**
     * The configured order as last read from the Host, kept so a reset can
     * rebuild the pinned order without another settings read. Null until the
     * read has answered in this session.
     */
    let configuredKeysMemory = null
    const rememberConfiguredKeys = (keys) => { configuredKeysMemory = [...keys] }
    /**
     * Throw the pinned order away and lay it out again from the configuration
     * that was last read. `seededMemory` is cleared rather than set, so a later
     * read in a fresh session still seeds normally; here the answer is already
     * known, so the order is written immediately.
     */
    const resetOrderToConfigured = () => {
      const keys = configuredKeysMemory ?? []
      seededMemory = false
      try {
        window.localStorage.removeItem(ORDER_SEEDED_KEY)
      } catch {
        // Persistence unavailable: seededMemory remains authoritative this session.
      }
      if (keys.length === 0) {
        // Nothing to rebuild from: drop the pinned order, and the next menu
        // pass pins whatever it draws in the order it draws it.
        orderMemory = new Map()
        try {
          window.localStorage.removeItem(ORDER_STORAGE_KEY)
        } catch {
          // Persistence unavailable: orderMemory remains authoritative this session.
        }
        return
      }
      const next = new Map()
      pinInto(next, keys)
      writeOrder(next)
      markOrderSeeded()
    }
    /** The visual slot of one provider section, read back from its attribute. */
    const rankOf = (section) => {
      const rank = Number(section.getAttribute(ATTR_RANK))
      return Number.isFinite(rank) ? rank : ARCHIVE_ORDER
    }
    /** Pin a section to one slot. The list is a flex column, so CSS order is
     *  enough: no node is moved, and the shipped picker keeps every node it
     *  rendered. */
    const applyRank = (section, rank) => {
      setAttribute(section, ATTR_RANK, String(rank))
      if (section.style.order !== String(rank)) section.style.order = String(rank)
    }
    /**
     * Every model row of one menu that is actually drawn, in the order it is
     * drawn: its provider's pinned slot first, catalog order inside the
     * provider. The shipped picker walks the DOM instead, which no longer
     * matches what the user sees once the slots are pinned, so every keyboard
     * walk in this plugin goes through here.
     */
    const renderedRowsOf = (container) => {
      const rows = [...container.querySelectorAll('button[role="menuitemradio"]:not([disabled])')]
        // Archive copies are inert: the picker never rendered them, so focusing
        // one cannot move its cursor. Magpie copies are inert too, but they are
        // the only rows drawn in the Magpie view, so they stay in the walk and
        // Enter is forwarded to the row they were copied from.
        .filter(row => !row.hasAttribute(ATTR_ARCHIVE_KEY) && isRendered(row))
      return rows
        .map((row, index) => {
          const section = row.closest('[data-menu-group]')
          return { row, index, rank: section === null ? ARCHIVE_ORDER : rankOf(section) }
        })
        .toSorted((left, right) => left.rank - right.rank || left.index - right.index)
        .map(entry => entry.row)
    }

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
    /** Repaint the Magpie switch label wherever it is mounted.
     *
     * The switch text is otherwise only refreshed by run(), which is driven by
     * the MutationObserver. Since the synthetic groups are now reused instead
     * of torn down and rebuilt on every pass, toggling the mode no longer
     * produces a mutation, so run() may never fire and the caption would keep
     * showing the previous state ("Magpie 模式" above an already-Magpie list,
     * or "切回原生分组" above a native one). Sync it here at the moment the
     * mode is changed. */
    const syncModeButtons = () => {
      for (const button of document.querySelectorAll(`[${ATTR_MODE}]`)) {
        installModeButton(button)
      }
    }

    const refreshAllMenus = () => {
      syncModeButtons()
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
     * Forget every archive and hide choice, and lay the provider order out
     * again from the Host configuration. Provider ids and model ids change
     * when accounts are renamed or removed, which would otherwise leave entries
     * nobody can see and no way to reach them again; this is that escape hatch.
     * The order is rebuilt from the configuration that was last read, so a
     * reset returns to the order providers were added in rather than to
     * whatever the Host happens to report right now.
     */
    const resetAll = () => {
      writeArchived(new Set())
      writeHidden(new Set())
      writeTop([])
      writeManual([])
      writeManual([], true)
      resetOrderToConfigured()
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
        // The archive keeps the same fixed provider order as the main list, so
        // an archived provider does not jump around down here either.
        .toSorted((left, right) => rankOf(left.section) - rankOf(right.section))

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
      // The archive group always sits below every provider, whatever slot the
      // last provider is pinned to.
      applyRank(group, ARCHIVE_ORDER)
      container.appendChild(group)
    }
    /**
     * The Magpie view. `magpieMode` is deliberately never persisted: a menu that
     * is closed and opened again always starts in the native grouping, so the
     * native view stays the default the user lands on.
     */
    let magpieMode = false
    /** The copy drawn for each shipped row in the current Magpie pass. */
    let magpieCopyByOrigin = new Map()

    /** React's original rows own selection; reused copies may still be stale. */
    const checkedOriginOf = (container) => {
      const rows = [...container.querySelectorAll(':scope > [data-menu-group]')]
        .filter(section => !section.hasAttribute(ATTR_MAGPIE_GROUP)
          && !section.hasAttribute(ATTR_ARCHIVE_HEADER))
        .flatMap(rowsOf)
      return rows.find(row => row.getAttribute('aria-checked') === 'true')
        ?? rows.find(row => row.hasAttribute(ATTR_CURRENT))
        ?? null
    }

    /** The suffix a model name carries: "GLM-5.4-Trial · ZCode" -> "ZCode".
     *
     * The last segment, not everything after the first separator: a name may
     * carry several tags ("GPT-6 Astra · 1x（Astra-专属余额） · 星驰 Xingchi"),
     * where the leading ones are rate or balance notes and the trailing one is
     * the channel that actually says which group the model belongs to. Taking
     * the whole tail would split two models of the same channel apart. */
    const magpieSuffixOf = (row) => {
      const parts = modelLabelOf(row).split(/\s*·\s*/).filter(part => part.trim().length > 0)
      if (parts.length < 2) return ''
      return parts[parts.length - 1].trim()
    }

    /** Whether a provider is one the Magpie view regroups, by name or by id. */
    const isMagpieProvider = (section, rows) => {
      if (MAGPIE_PATTERN.test(providerKeyOf(section, rows))) return true
      const heading = section.querySelector(':scope > [data-menu-group-heading]')
      return heading !== null && MAGPIE_PATTERN.test(heading.textContent ?? '')
    }

    /** The stable id of one Magpie group, and the heading it is drawn with. */
    const magpieKeyOf = (suffix) => `Magpie-${suffix === '' ? '(none)' : suffix}`
    // A locale bundle that does not carry the key can hand back an empty
    // string, which would leave the suffixless group titled just "Magpie-".
    const magpieSuffixWord = (suffix) => {
      if (suffix !== '') return suffix
      const word = translate('magpieSuffixless')
      return typeof word === 'string' && word.length > 0 ? word : DICTIONARIES.zh.magpieSuffixless
    }
    const magpieLabelOf = (suffix) => `Magpie-${magpieSuffixWord(suffix)}`

    /** Drop every synthetic Magpie group and un-hide the shipped sections. */
    const clearMagpieGroups = (container, sections) => {
      for (const group of container.querySelectorAll(`:scope > section[${ATTR_MAGPIE_GROUP}]`)) group.remove()
      for (const section of sections) setAttribute(section, ATTR_MAGPIE_HIDDEN, null)
      magpieCopyByOrigin = new Map()
    }

    /**
     * Replace the Magpie providers of one menu with groups built from the
     * suffix each model name carries. The shipped sections stay exactly where
     * the picker put them and are only hidden through CSS, so React keeps every
     * row it rendered; the groups below hold inert copies that forward to them.
     */
    const installMagpieGroups = (container, sections) => {
      const forced = isForced(container)
      const checked = checkedOriginOf(container)
      const buckets = new Map()
      for (const section of sections) {
        const rows = rowsOf(section)
        if (!isProviderGroup(rows)) continue
        const sourceKey = providerKeyOf(section, rows)
        // An archived provider keeps living in the archive group; regrouping it
        // here would show the same models twice.
        if (!isMagpieProvider(section, rows) || isArchived(sourceKey)) {
          setAttribute(section, ATTR_MAGPIE_HIDDEN, null)
          continue
        }
        setAttribute(section, ATTR_MAGPIE_HIDDEN, '')
        const sourceRank = rankOf(section)
        for (const row of rows) {
          const suffix = magpieSuffixOf(row)
          const key = magpieKeyOf(suffix)
          let bucket = buckets.get(key)
          if (bucket === undefined) {
            bucket = { key, suffix, label: magpieLabelOf(suffix), rows: [], rank: sourceRank, current: false }
            buckets.set(key, bucket)
          }
          bucket.rank = Math.min(bucket.rank, sourceRank)
          bucket.rows.push({ row, sourceKey })
          if (row === checked) bucket.current = true
        }
      }

      // The groups sit where their sources sat, so turning the view on does not
      // move the Magpie models away from where they were found. A group the
      // user pinned to the top goes above every card instead (newest pin
      // first), and a group the user dragged keeps the arrangement it was
      // dropped in.
      const ordered = [...buckets.values()].toSorted((left, right) =>
        left.rank - right.rank || left.label.localeCompare(right.label))
      const old = new Map()
      for (const group of container.querySelectorAll(`:scope > section[${ATTR_MAGPIE_GROUP}]`)) {
        old.set(group.getAttribute(ATTR_MAGPIE_KEY) ?? '', group)
      }

      const copies = new Map()
      const kept = new Set()
      ordered.forEach((bucket, index) => {
        const signature = bucket.rows
          .map(({ row, sourceKey }) => `${sourceKey}:${row.getAttribute('id') ?? row.textContent ?? ''}:${isModelHidden(row) ? 'h' : 'v'}`)
          .join('|')
        const previous = old.get(bucket.key)
        let group = previous !== undefined && previous.getAttribute(ATTR_MAGPIE_SIGNATURE) === signature
          ? previous
          : null
        if (group === null) {
          previous?.remove()
          group = document.createElement('section')
          group.setAttribute('data-menu-group', '')
          group.setAttribute(ATTR_MAGPIE_GROUP, '')
          group.setAttribute(ATTR_MAGPIE_KEY, bucket.key)
          group.setAttribute(ATTR_MAGPIE_SIGNATURE, signature)
          group.setAttribute(ATTR_COLLAPSIBLE, '1')
          group.setAttribute(ATTR_PROVIDER, '')
          const heading = document.createElement('div')
          heading.setAttribute('data-menu-group-heading', '')
          makeHeadingOperable(heading)
          // Two spans, not one string: the shared prefix stays in the heading
          // text colour and the suffix that distinguishes the group is drawn as
          // a tinted chip, so a long list of groups can be scanned by suffix.
          const label = document.createElement('span')
          label.textContent = 'Magpie-'
          const suffix = document.createElement('span')
          suffix.textContent = magpieSuffixWord(bucket.suffix)
          suffix.setAttribute(ATTR_MAGPIE_SUFFIX, '')
          // A suffix too long for the chip is cut in the middle, keeping both
          // its start and its end readable: a tag like "1x（Astra-专属余额）
          // （余额不足）" is told apart by its tail as much as by its head.
          suffix.setAttribute('title', magpieSuffixWord(bucket.suffix))
          if (bucket.suffix === '') suffix.setAttribute(ATTR_MAGPIE_SUFFIXLESS, '')
          heading.appendChild(label)
          heading.appendChild(suffix)
          group.appendChild(heading)
          for (const { row, sourceKey } of bucket.rows) {
            const copy = row.cloneNode(true)
            copy.removeAttribute('id')
            copy.removeAttribute('data-highlighted')
            copy.removeAttribute(ATTR_FLASH)
            copy.setAttribute(ATTR_MAGPIE_SOURCE, sourceKey)
            // Carry the hidden state, so a model hidden in the native view also
            // stays out of its Magpie group.
            setAttribute(copy, ATTR_MODEL_HIDDEN, isModelHidden(row) ? '' : null)
            group.appendChild(copy)
          }
          // Like the shipped groups: the one holding the selected model starts
          // open, every other one starts folded.
          setAttribute(group, ATTR_INIT, '')
          setAttribute(group, ATTR_COLLAPSED, forced || bucket.current ? null : '1')
        }
        // Rebuild both directions even when the signature lets us keep the DOM.
        // React can replace a source node or change selection without changing
        // that signature; locate and click forwarding must use the current row.
        rowsOf(group).forEach((copy, index) => {
          const { row } = bucket.rows[index]
          magpieOrigins.set(copy, row)
          copies.set(row, copy)
          setAttribute(copy, 'aria-checked', row === checked ? 'true' : 'false')
          setAttribute(copy, ATTR_CURRENT, row === checked ? '' : null)
        })
        const heading = group.querySelector(':scope > [data-menu-group-heading]')
        if (heading !== null) setAttribute(heading, ATTR_COUNT, String(visibleCountOf(rowsOf(group))))
        setAttribute(group, ATTR_CURRENT, bucket.current ? '' : null)
        setAttribute(group, ATTR_COLLAPSED, forced ? null : group.getAttribute(ATTR_COLLAPSED))
        syncHeadingState(group)
        // Start at the source's automatic slot. The complete visible list is
        // ranked together below, so suffix groups and ordinary providers can
        // keep exactly the interleaved order shown during a drag.
        applyRank(group, bucket.rank + (index + 1) / 1000)
        // Only touch the DOM when the group is not already in place: an
        // unconditional appendChild is a childList mutation on every pass, which
        // re-arms the observer and spins the menu forever.
        if (group.parentElement !== container) container.appendChild(group)
        kept.add(group)
      })

      for (const group of old.values()) {
        if (!kept.has(group)) group.remove()
      }
      // Rows that were not regrouped (non-Magpie providers, archived ones) must
      // not keep a stale copy pointing at them.
      magpieCopyByOrigin = copies
    }

    const currentProviderKey = (container) => {
      const checked = checkedOriginOf(container)
      if (checked === null) return ''
      const label = checked.querySelector('[data-provider-id]')
      if (label === null) return ''
      return label.getAttribute('data-provider-id') ?? ''
    }

    /**
     * Map a cloned row back to the shipped row that owns React's focus and
     * highlight handlers. Clones are inert; only the original row can tell the
     * picker which model is highlighted. A Magpie copy is mapped straight from
     * the origin recorded when it was made; an archive copy is found by its
     * provider key and its position among that provider's rows.
     */
    const magpieOrigins = new WeakMap()

    const originalRowFor = (copy, container) => {
      const origin = magpieOrigins.get(copy)
      if (origin !== undefined) return origin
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
      const checkedRow = checkedOriginOf(container)
      const current = currentProviderKey(container)
      for (const row of container.querySelectorAll('button[role="menuitemradio"][data-fold-current]')) row.removeAttribute('data-fold-current')
      if (checkedRow !== null) setAttribute(checkedRow, 'data-fold-current', '')
      const wasSearching = container.hasAttribute(ATTR_SEARCHING)
      const wasForced = wasSearching
      const archived = readArchived()
      const hidden = readHidden()
      const surface = surfaceOf(container)
      setAttribute(container, ATTR_SEARCHING, forced ? '' : null)
      // Synthetic Magpie groups are reused across passes by their signature, so
      // they are left in the DOM and taken out of the shipped-section list. With
      // the view off there is nothing to keep, so they are dropped here.
      const sections = [...container.querySelectorAll(':scope > [data-menu-group]')]
        .filter(section => !section.hasAttribute(ATTR_ARCHIVE_HEADER) && !section.hasAttribute(ATTR_MAGPIE_GROUP))
      if (!magpieMode) clearMagpieGroups(container, sections)

      // Pin the providers this menu draws to their fixed slots before anything
      // is styled, so the first open already shows the pinned order and a
      // provider that mounts later cannot slip in ahead of an older one.
      const drawnKeys = sections
        .filter(section => isProviderGroup(rowsOf(section)))
        .map(section => providerKeyOf(section, rowsOf(section)))
      const ranks = rankMap(orderFor(drawnKeys), drawnKeys)
      for (const section of sections) {
        if (!isProviderGroup(rowsOf(section))) continue
        const key = providerKeyOf(section, rowsOf(section))
        applyRank(section, ranks.get(key) ?? ARCHIVE_ORDER)
      }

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

      // The Magpie view replaces the Magpie providers with suffix groups. The
      // archive group is installed afterwards so an archived Magpie provider
      // keeps showing up there instead of being regrouped twice.
      if (magpieMode) installMagpieGroups(container, sections)

      installArchiveGroup(container, sections, archived)
      if (magpieMode) applyMagpieArrangement(container)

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
    const installLocateButton = (locate) => {
      const button = locate ?? document.createElement('button')
      if (locate === null) {
        button.type = 'button'
        button.setAttribute(ATTR_LOCATE, '')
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
        button.append(icon, document.createElement('span'))
      }
      button.setAttribute('aria-label', translate('locate'))
      const label = button.querySelector('span')
      if (label !== null) label.textContent = translate('locate')
      return button
    }

    /** The switch that turns the Magpie grouping on and off for this menu. */
    const installModeButton = (button) => {
      const made = button ?? document.createElement('button')
      if (button === null) {
        made.type = 'button'
        made.setAttribute(ATTR_MODE, '')
        made.setAttribute('data-fold-mode-toggle', '')
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        icon.setAttribute('viewBox', '0 0 24 24')
        icon.setAttribute('aria-hidden', 'true')
        icon.setAttribute('focusable', 'false')
        icon.setAttribute('data-fold-mode-icon', '')
        const mark = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        mark.setAttribute('d', 'M4 6h16M4 12h10M4 18h13')
        mark.setAttribute('fill', 'none')
        mark.setAttribute('stroke', 'currentColor')
        mark.setAttribute('stroke-width', '1.7')
        mark.setAttribute('stroke-linecap', 'round')
        icon.appendChild(mark)
        made.append(icon, document.createElement('span'))
      }
      const on = magpieMode
      made.setAttribute('aria-pressed', on ? 'true' : 'false')
      made.setAttribute('aria-label', translate(on ? 'magpieModeOn' : 'magpieMode'))
      made.setAttribute('title', translate(on ? 'magpieModeOnHint' : 'magpieModeHint'))
      const label = made.querySelector('span')
      if (label !== null) label.textContent = translate(on ? 'magpieModeOn' : 'magpieMode')
      return made
    }

    /**
     * The utility row above the group list: "locate current model" and the
     * Magpie switch share it, each taking half. The row is rebuilt only when it
     * is missing or its buttons were detached by React; otherwise the existing
     * nodes are kept so a hover or a focus is not thrown away mid-press.
     */
    const installUtilityRow = (surface, container) => {
      let row = surface.querySelector(`[${ATTR_MODE_ROW}]`)
      if (row === null) {
        row = document.createElement('div')
        row.setAttribute(ATTR_MODE_ROW, '')
        surface.querySelector(`[${ATTR_LOCATE}]`)?.remove()
        surface.querySelector(`[${ATTR_MODE}]`)?.remove()
        row.append(
          installLocateButton(null),
          installModeButton(null),
        )
        container.parentElement.insertBefore(row, container)
        return row
      }
      const locate = row.querySelector(`[${ATTR_LOCATE}]`)
      if (locate === null) row.insertBefore(installLocateButton(null), row.firstElementChild)
      else installLocateButton(locate)
      const mode = row.querySelector(`[${ATTR_MODE}]`)
      if (mode === null) row.append(installModeButton(null))
      else installModeButton(mode)
      if (row.parentElement !== container.parentElement || row.nextElementSibling !== container) {
        container.parentElement.insertBefore(row, container)
      }
      return row
    }

    /** Resolve the selected original to its displayed row, even in a folded
     *  Magpie group. A synthetic row never overrides React's selection. */
    const checkedRowOf = (container) => {
      const origin = checkedOriginOf(container)
      if (origin === null) return null
      const copy = magpieCopyByOrigin.get(origin) ?? origin
      return { origin, copy }
    }

    /** Expand the active provider, reveal the checked row and pulse it. */
    const locateCurrent = (container) => {
      const found = checkedRowOf(container)
      if (found === null) return
      let { origin, copy } = found
      let section = copy.closest('[data-menu-group]')
      if (section === null) return
      // An archived provider's original section is hidden; unarchive it so the
      // located row actually becomes visible and can be scrolled into view.
      if (section.hasAttribute(ATTR_ARCHIVED)) {
        const key = providerKeyOf(section, rowsOf(section))
        if (key !== '') setArchived(key, false)
        decorate(container)
        const next = checkedRowOf(container)
        if (next !== null) ({ origin, copy } = next)
        section = copy.closest('[data-menu-group]') ?? section
      }
      setAttribute(section, ATTR_COLLAPSED, null)
      syncHeadingState(section)
      setAttribute(section, ATTR_FLASH, '')
      later(() => section.removeAttribute(ATTR_FLASH), 950)
      // Two frames: one to apply the expansion, one to scroll after layout.
      laterFrame(() => laterFrame(() => {
        const anchor = section.querySelector('[data-menu-group-heading]') ?? copy
        const view = container.getBoundingClientRect()
        const item = anchor.getBoundingClientRect()
        // Headings are sticky, so while the group is anywhere on screen its
        // heading is pinned at top: 0 of the scroll port and its rect reports
        // position ~0 whether the group is first or last. Measure the SECTION
        // instead so an already-visible group still scrolls flush to the top.
        const position = section.getBoundingClientRect().top - view.top
        // Pull the active provider's heading flush with the top of the list on
        // every locate. Leaving even one collapsed group's worth of space above
        // it (the old target of 40px) kept that group on screen, which is the
        // exact opposite of what "locate" is asked to do here.
        const target = 0
        const shift = position - target
        if (Math.abs(shift) > 4) {
          container.scrollTop = Math.max(0, container.scrollTop + shift)
          // The host re-centres the checked row after a scroll (or the search
          // field's focus restores its own caret position), which undoes the
          // alignment above. Re-apply it on the next frames until the list has
          // settled, then leave it alone.
          let retries = 3
          const hold = () => {
            if (pluginDisposed || retries <= 0) return
            retries -= 1
            const current = section.getBoundingClientRect().top - container.getBoundingClientRect().top
            if (Math.abs(current - target) <= 4) return
            container.scrollTop = Math.max(0, container.scrollTop + current - target)
            laterFrame(hold)
          }
          laterFrame(hold)
        }
        updateFade(container)
      }))
    }

    const SVG_NS = 'http://www.w3.org/2000/svg'
    /** Line glyphs for the right-click menu, drawn on a 16×16 grid. */
    const MENU_ICONS = {
      hide: 'M2 8s2.3-4.5 6-4.5S14 8 14 8s-2.3 4.5-6 4.5S2 8 2 8Z M3 13L13 3',
      pin: 'M8 12.5V4 M4.5 7.5L8 4l3.5 3.5 M3.5 2h9',
      unpin: 'M8 3.5V12 M4.5 8.5L8 12l3.5-3.5 M3.5 14h9',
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

    /**
     * The provider cards of one menu, top first as they are drawn right now.
     * The archive group and anything inside it are left out: they are not part
     * of the arrangement the user can drag.
     */
    const drawnProviderSections = (container) => [...container.querySelectorAll(':scope > [data-menu-group]')]
      .filter(section => !section.hasAttribute(ATTR_ARCHIVE_HEADER))
      // Both suffix groups and ordinary providers remain visible in Magpie
      // mode. Hidden origins and archived providers cannot be drop targets.
      .filter(section => !section.hasAttribute(ATTR_MAGPIE_HIDDEN)
        && !section.hasAttribute(ATTR_ARCHIVED) && isRendered(section))
      .filter(section => isProviderGroup(rowsOf(section)))
      .filter(section => providerKeyOf(section, rowsOf(section)) !== '')

    /** Rank every visible card together, using only this view's saved order. */
    const applyMagpieArrangement = (container) => {
      const visible = drawnProviderSections(container)
        .sort((left, right) => rankOf(left) - rankOf(right))
      const keys = visible.map(section => providerKeyOf(section, rowsOf(section)))
      const automatic = new Map([...keys].reverse().map((key, index) => [key, index]))
      const ranks = rankMap(automatic, keys, readManual(true))
      for (const section of visible) applyRank(section, ranks.get(providerKeyOf(section, rowsOf(section))))
    }

    /**
     * Write one arrangement straight onto the cards, without touching storage.
     * Used while a drag is in flight so the list follows the pointer; the
     * arrangement is only persisted when the drag ends. A card pinned to the
     * top keeps its own slot: it is never part of a drag.
     */
    const applyArrangement = (sections, keys) => {
      const pinned = keys.filter(isTopPinned)
      const slot = new Map([...pinned, ...keys.filter(key => !isTopPinned(key))]
        .map((key, index) => [key, index]))
      for (const section of sections) {
        const key = providerKeyOf(section, rowsOf(section))
        applyRank(section, slot.get(key) ?? ARCHIVE_ORDER)
      }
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

      const state = { disposed: false, timer: null, burst: 0, frame: true }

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
          // A card is picked up right now: its position belongs to the pointer
          // until it is dropped, so a pass must not lay the list out again.
          if (!container.hasAttribute(ATTR_DRAG_ACTIVE)) decorate(container)
          updateFade(container)
          if (surface === null) continue
          if (container.querySelector(':scope > [data-menu-group]') !== null) {
            installUtilityRow(surface, container)
          } else {
            surface.querySelector(`[${ATTR_MODE_ROW}]`)?.remove()
            surface.querySelector(`[${ATTR_LOCATE}]`)?.remove()
            surface.querySelector(`[${ATTR_MODE}]`)?.remove()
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

      // ---- Long-press drag of a provider card -------------------------------
      // A press that rests on a provider heading for DRAG_HOLD_MS picks the card
      // up; from then on the card follows the pointer, and the others part around
      // it by rewriting the CSS order of the cards (no node is ever moved, so the
      // Host's own handlers keep working). Moving more than DRAG_SLOP_PX before
      // the hold elapses means the user is scrolling or clicking, and the pending
      // pick-up is dropped.
      /** The press that may still become a drag; null when nothing is held. */
      let hold = null
      /** The drag in flight; null when no card is picked up. */
      let drag = null
      /** When a drag just ended, so its trailing click cannot fold the group. */
      let justDropped = false
      let dragScrollFrame = null
      let dragScrollTime = null

      const stopDragScroll = () => {
        if (dragScrollFrame !== null) window.cancelAnimationFrame(dragScrollFrame)
        dragScrollFrame = null
        dragScrollTime = null
      }

      /** Scroll only the menu, faster as the pointer approaches either edge. */
      const dragScrollSpeed = () => {
        if (drag === null) return 0
        const { container, lastX, lastY } = drag
        const box = container.getBoundingClientRect()
        const top = box.top + container.clientTop
        const bottom = top + container.clientHeight
        const edge = Math.min(48, container.clientHeight / 3)
        if (edge <= 0 || lastX < box.left - 32 || lastX > box.right + 32) return 0
        const maximum = Math.max(0, container.scrollHeight - container.clientHeight)
        if (lastY < top + edge && container.scrollTop > 0) {
          return -600 * Math.min(1, (top + edge - lastY) / edge)
        }
        if (lastY > bottom - edge && container.scrollTop < maximum) {
          return 600 * Math.min(1, (lastY - bottom + edge) / edge)
        }
        return 0
      }

      // Keep going while the pointer rests at an edge; mousemove alone cannot
      // reveal offscreen drop targets. Every frame also updates the lifted card
      // and the landing slot using the newly scrolled viewport coordinates.
      const scrollDrag = (time) => {
        dragScrollFrame = null
        if (drag === null || state.disposed) { stopDragScroll(); return }
        if (!drag.container.isConnected) { endDrag(false); return }
        const speed = dragScrollSpeed()
        if (speed === 0) { stopDragScroll(); return }
        const elapsed = dragScrollTime === null ? 1000 / 60 : Math.min(32, time - dragScrollTime)
        dragScrollTime = time
        const { container, sections, section } = drag
        const previous = container.scrollTop
        const maximum = Math.max(0, container.scrollHeight - container.clientHeight)
        container.scrollTop = Math.max(0, Math.min(maximum, previous + speed * elapsed / 1000))
        if (container.scrollTop === previous) { stopDragScroll(); return }
        const slots = readSlots(container, sections)
        drag.slotTop = slots.get(section) ?? drag.slotTop
        setAttribute(container, ATTR_DRAG_MEASURE, null)
        followPointer()
        moveDrag(drag.lastY)
        updateDragScroll()
      }

      const updateDragScroll = () => {
        if (dragScrollSpeed() === 0) { stopDragScroll(); return }
        if (dragScrollFrame === null) dragScrollFrame = window.requestAnimationFrame(scrollDrag)
      }

      const clearHold = () => {
        if (hold === null) return
        window.clearTimeout(hold.timer)
        setAttribute(hold.section, ATTR_HOLDING, null)
        hold = null
      }

      /** Where the dragged card sits relative to the pointer, in px. */
      const followPointer = () => {
        if (drag === null) return
        const x = Math.round(drag.lastX - drag.grabX - drag.slotLeft)
        const y = Math.round(drag.lastY - drag.grabY - drag.slotTop)
        drag.section.style.transform = `translate(${x}px, ${y}px)`
      }

      /**
       * How far the lifted card leans, in degrees. A card that is carried trails
       * behind the pointer: it leans into the direction of travel, and the base
       * lean is what the grab point asks for. The `rotate` property carries its
       * own transition, so a fast sideways move eases into a lean and a pause
       * lets it swing back, while the transform that follows the pointer stays
       * free of any easing.
       */
      const lean = (travelled) => {
        if (drag === null) return
        drag.sway = drag.sway * 0.55 + travelled * 0.45
        const angle = drag.rest + Math.max(-4, Math.min(4, drag.sway * 0.45))
        drag.section.style.rotate = `${angle.toFixed(2)}deg`
      }

      /**
       * Where the cards rest, with every transform this drag put on them taken
       * off. The settles and the lifted card both move a card away from its slot,
       * and the slots are what the next arrangement is compared against, so the
       * transforms are lifted for this one reading and put straight back.
       */
      const readSlots = (container, sections) => {
        const saved = sections.map(section => section.style.transform)
        setAttribute(container, ATTR_DRAG_MEASURE, '')
        for (const section of sections) section.style.transform = 'none'
        const tops = new Map()
        for (const section of sections) tops.set(section, section.getBoundingClientRect().top)
        sections.forEach((section, index) => { section.style.transform = saved[index] })
        return tops
      }

      /**
       * Let the cards that were not picked up travel to their new slots instead
       * of jumping there: each one is put back where it looked a moment ago and
       * then released, so the gap opens around the lifted card.
       */
      const settle = (container, sections, before, after, held) => {
        const moves = []
        for (const section of sections) {
          if (section === held) continue
          const delta = (before.get(section) ?? 0) - (after.get(section) ?? 0)
          if (delta === 0) continue
          section.style.transform = `translateY(${Math.round(delta)}px)`
          moves.push(section)
        }
        if (moves.length === 0) {
          setAttribute(container, ATTR_DRAG_MEASURE, null)
          return
        }
        laterFrame(() => {
          setAttribute(container, ATTR_DRAG_MEASURE, null)
          for (const section of moves) {
            section.style.transition = `transform ${DRAG_SETTLE_MS}ms cubic-bezier(0.2, 0, 0, 1)`
            section.style.transform = ''
          }
          later(() => {
            for (const section of moves) section.style.transition = ''
          }, DRAG_SETTLE_MS + 40)
        })
      }

      const endDrag = (commit) => {
        stopDragScroll()
        if (drag === null) return
        const { container, sections, keys, section } = drag
        drag = null
        justDropped = true
        setAttribute(container, ATTR_DRAG_ACTIVE, null)
        setAttribute(container, ATTR_DRAG_MEASURE, null)
        for (const item of sections) setAttribute(item, ATTR_DRAGGING, null)
        if (commit) {
          // Persist what is on screen top first, so the next pass draws exactly
          // the list the user just arranged; a provider added afterwards is not
          // in it and keeps its automatic slot above the arrangement.
          writeManual(keys, magpieMode)
        }
        // The card has to come down from where the pointer left it, not snap from
        // there to its slot: the slot is kept in the CSS order, so letting the
        // transform relax is what makes it land. The lean is inline for the same
        // reason, so it is handed back to the stylesheet as well.
        section.style.transition = `transform ${DRAG_DROP_MS}ms ease, scale ${DRAG_DROP_MS}ms ease, rotate ${DRAG_DROP_MS}ms ease, box-shadow ${DRAG_DROP_MS}ms ease`
        section.style.transform = ''
        section.style.rotate = ''
        refreshAllMenus()
        // The click that follows a drop belongs to the drag, not to the heading.
        later(() => { justDropped = false }, 0)
        later(() => { section.style.transition = '' }, DRAG_DROP_MS + 40)
      }

      /**
       * Put the dragged card where the pointer is: it takes the slot of the card
       * whose vertical middle it has passed, and the others close the gap. The
       * arrangement is walked in drawn order (top first), not in DOM order.
       */
      const moveDrag = (clientY) => {
        if (drag === null) return
        const { container, sections, keys, key, section } = drag
        const from = keys.indexOf(key)
        if (from < 0) return
        const before = readSlots(container, sections)
        const topOf = (id) => {
          const item = sections.find(entry => providerKeyOf(entry, rowsOf(entry)) === id)
          return item === undefined ? null : before.get(item) ?? null
        }
        let to = from
        for (let index = 0; index < keys.length; index += 1) {
          if (index === from) continue
          const top = topOf(keys[index])
          if (top === null) continue
          const item = sections.find(entry => providerKeyOf(entry, rowsOf(entry)) === keys[index])
          const height = item === undefined ? 0 : item.getBoundingClientRect().height
          if (height === 0) continue
          const middle = top + height / 2
          // Above the dragged card, crossing a middle moves the card up to that
          // card's slot; below it, crossing a middle moves it down past it.
          if (index < from && clientY < middle) { to = index; break }
          if (index > from && clientY > middle) to = index
        }
        // A regular card can move anywhere below the pinned prefix, but must
        // not preview a position that the pinned order would undo on drop.
        to = Math.max(keys.filter(isTopPinned).length, to)
        if (to === from) {
          setAttribute(container, ATTR_DRAG_MEASURE, null)
          return
        }
        const next = [...keys]
        next.splice(from, 1)
        next.splice(to, 0, key)
        drag.keys = next
        applyArrangement(sections, next)
        const after = readSlots(container, sections)
        // The lifted card's slot moved under it; the pointer has not, so the card
        // is re-seated on the pointer before the others are released.
        drag.slotTop = after.get(section) ?? drag.slotTop
        followPointer()
        settle(container, sections, before, after, section)
      }

      const beginHold = (press) => {
        clearHold()
        setAttribute(press.section, ATTR_HOLDING, '')
        const timer = window.setTimeout(() => {
          if (hold === null) return
          const { section, container, key } = hold
          hold = null
          setAttribute(section, ATTR_HOLDING, null)
          // A typed query reorders nothing: the drawn list is a search result.
          if (isForced(container)) return
          // A pinned card owns the top of the list; dragging it would only be
          // undone by the next pass, so it stays where it is.
          if (isTopPinned(key)) return
          const sections = drawnProviderSections(container)
          // The drawn order is the CSS order, not the DOM order: the cards have
          // been ranked since the menu opened.
          const drawn = [...sections].sort((left, right) => rankOf(left) - rankOf(right))
          const keys = drawn
            .map(item => providerKeyOf(item, rowsOf(item)))
            .filter(id => id !== '')
          if (!keys.includes(key)) return
          // The grab point is measured on the card at rest, before it is lifted,
          // so the card keeps the exact spot under the pointer it was pressed on.
          const box = section.getBoundingClientRect()
          const target = press.target
          const anchor = target instanceof Element ? target.closest('[data-menu-group-heading]') : null
          const anchorBox = anchor === null ? box : anchor.getBoundingClientRect()
          drag = {
            container,
            sections: drawn,
            keys,
            key,
            section,
            grabX: press.x - box.left,
            grabY: press.y - box.top,
            // The slot is where the card rests without its transform, so the
            // translate can be recomputed from the pointer alone.
            slotLeft: box.left,
            slotTop: box.top,
            lastX: press.x,
            lastY: press.y,
            // Pressing the lower part of the card leaves less of it below the
            // pointer, which is what the resting lean is meant to suggest.
            rest: Math.max(-1.4, Math.min(1.4, (press.y - (anchorBox.top + anchorBox.height / 2)) / 18)),
            sway: 0,
          }
          setAttribute(container, ATTR_DRAG_ACTIVE, '')
          setAttribute(section, ATTR_DRAGGING, '')
          applyArrangement(sections, keys)
          const slots = readSlots(container, sections)
          drag.slotTop = slots.get(section) ?? drag.slotTop
          setAttribute(container, ATTR_DRAG_MEASURE, null)
          followPointer()
          updateDragScroll()
        }, DRAG_HOLD_MS)
        hold = { ...press, timer }
      }

      const onDragMove = (event) => {
        if (drag !== null) {
          event.preventDefault()
          event.stopPropagation()
          const travelled = event.clientX - drag.lastX
          drag.lastX = event.clientX
          drag.lastY = event.clientY
          followPointer()
          lean(travelled)
          moveDrag(event.clientY)
          updateDragScroll()
          return
        }
        if (hold === null) return
        const moved = Math.hypot(event.clientX - hold.x, event.clientY - hold.y)
        if (moved > DRAG_SLOP_PX) clearHold()
      }

      const onDragEnd = (event) => {
        if (drag !== null) {
          event.preventDefault()
          event.stopPropagation()
          endDrag(true)
          return
        }
        clearHold()
      }

      // A drag must not survive losing the pointer or the window: without a
      // mouseup the card would stay stuck to a pointer that is no longer there.
      const onDragCancel = () => {
        clearHold()
        if (drag !== null) endDrag(false)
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
        const foldable = foldableOf(target)
        if (foldable === null) return
        event.preventDefault()
        if (event.button !== 0) return
        // Only a press that lands on the heading itself may pick a card up; the
        // model rows underneath stay clickable as the Host intends.
        if (target.closest('[data-menu-group-heading]') === null) return
        const { section, container } = foldable
        const key = providerKeyOf(section, rowsOf(section))
        if (key === '') return
        beginHold({ section, container, key, target, x: event.clientX, y: event.clientY })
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
          else if (row.closest(`section[${ATTR_MAGPIE_GROUP}]`) !== null) {
            original = originalRowFor(row, container) ?? row
          }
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
          const pinned = isTopPinned(key)
          const at = { clientX: event.clientX, clientY: event.clientY }
          const actions = [{
            label: translate(pinned ? 'unpinTop' : 'pinTop'),
            hint: pinned ? undefined : translate('pinTopHint'),
            icon: pinned ? 'unpin' : 'pin',
            run: () => setTopPinned(key, !pinned),
          }]
          // A suffix group is not a provider: it cannot be archived, because the
          // archive holds providers and the models would have nowhere to go.
          if (!section.hasAttribute(ATTR_MAGPIE_GROUP)) actions.push({
            label: translate(archived ? 'unarchive' : 'archive'),
            hint: archived ? undefined : translate('archiveHint'),
            icon: archived ? 'restore' : 'archive',
            run: () => setArchived(key, !archived),
          })
          const hiddenCount = hiddenCountOf(section)
          if (hiddenCount > 0) actions.push({
            label: translate('showHidden'),
            hint: String(hiddenCount),
            icon: 'list',
            run: () => openHiddenChecklist(at, section),
          })
          // Only offered when there is something to undo, so the menu stays
          // short in the common case.
          if (readArchived().size > 0 || readHidden().size > 0 || readTop().length > 0 || readManual().length > 0 || readManual(true).length > 0) actions.push({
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
          if (readArchived().size > 0 || readHidden().size > 0 || readTop().length > 0 || readManual().length > 0 || readManual(true).length > 0) actions.push({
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
        // The click that ends a drag lands on the heading; it belongs to the
        // drag, not to the fold toggle, wherever in the document it arrives.
        if (justDropped) {
          event.preventDefault()
          event.stopPropagation()
          return
        }
        if (target.closest(`[${ATTR_MODE}]`) !== null) {
          // The switch is never persisted: a menu reopened later starts native.
          magpieMode = !magpieMode
          closeContextMenu()
          refreshAllMenus()
          event.preventDefault()
          event.stopPropagation()
          return
        }
        if (target.closest(`[${ATTR_LOCATE}]`) !== null) {
          // The button lives in a utility row next to the menu card, not inside
          // it. Walking up from the button never reaches the card, so resolve
          // the container from the row's next sibling instead.
          const row = target.closest(`[${ATTR_MODE_ROW}]`)
          const container = row?.nextElementSibling
          if (container instanceof Element && container.matches('[role="menu"][id$="-models"]')) locateCurrent(container)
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

        // Rows inside a Magpie suffix group are inert copies: forward the click
        // to the shipped model row so selecting a model still works there.
        const magpieGroup = target.closest(`section[${ATTR_MAGPIE_GROUP}]`)
        if (magpieGroup !== null && target.closest('button[role="menuitemradio"]') !== null) {
          const copy = target.closest('button[role="menuitemradio"]')
          const container = magpieGroup.closest('[id$="-models"][role="menu"]')
          const row = container === null ? null : originalRowFor(copy, container)
          if (row !== null && !row.disabled) row.click()
          event.preventDefault()
          event.stopPropagation()
          return
        }

        const foldable = foldableOf(target)
        if (foldable === null) return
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
        const next = renderedRowsOf(container)[0]
        if (next !== undefined) next.focus({ preventScroll: true })
      }

      /** Walk rendered model rows only, so a folded group is skipped. */
      const onKeyDown = (event) => {
        if (event.defaultPrevented || event.isComposing) return
        const key = event.key
        const target = event.target
        if (!(target instanceof Element)) return
        // Enter/Space on a Magpie copy has to reach the shipped row: the copy is
        // inert, so React would never see the keystroke and nothing would be
        // selected.
        if (key === 'Enter' || key === ' ') {
          const copy = target.closest(`section[${ATTR_MAGPIE_GROUP}] button[role="menuitemradio"]`)
          if (copy === null) return
          const container = copy.closest('[id$="-models"][role="menu"]')
          const row = container === null ? null : originalRowFor(copy, container)
          if (row === null || row.disabled) return
          event.preventDefault()
          event.stopPropagation()
          row.click()
          return
        }
        if (key !== 'ArrowDown' && key !== 'ArrowUp') return
        const surface = target.closest('[id$="-menu"]')
        if (surface === null) return
        const container = surface.querySelector('[role="menu"][id$="-models"]')
        if (container === null) return
        // The pinned order makes the DOM order differ from the drawn one, so the
        // shipped handler can no longer be trusted to walk what the user sees;
        // this plugin owns ArrowUp/ArrowDown whenever a model list is open.
        // Archive copies are inert: they have no React fiber, so focusing one
        // cannot update the picker's highlighted index and Enter would select
        // the stale model. Skip them here; archived providers stay reachable by
        // clicking their copy or by searching.
        const rendered = renderedRowsOf(container)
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
            // This plugin's own synthetic groups are never a reason to decorate
            // again: they are rebuilt by the pass that is running now, so
            // reacting to them would loop.
            if (node.hasAttribute(ATTR_MAGPIE_GROUP) || node.hasAttribute(ATTR_ARCHIVE_HEADER)) continue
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
        // A pass that keeps re-arming itself would starve the event loop and
        // freeze the whole app. Count consecutive passes driven by the observer
        // with no frame in between; a healthy menu settles after a few, so a
        // burst that never settles stops decorating synchronously and waits for
        // the next frame instead, which keeps the app usable either way.
        state.burst = state.frame === false ? state.burst + 1 : 1
        state.frame = false
        if (state.burst > 8) {
          schedule()
          return
        }
        // The batch that opens a menu is handled before the browser paints, so
        // the list never flashes open and then collapses.
        if (immediate) run()
        else schedule()
      })
      observer.observe(document.body, { childList: true, subtree: true })
      // A frame callback is the cheapest proof that the event loop still turns.
      const markFrame = () => {
        if (state.disposed) return
        state.frame = true
        window.requestAnimationFrame(markFrame)
      }
      window.requestAnimationFrame(markFrame)

      document.addEventListener('mousedown', onMouseDown, true)
      document.addEventListener('mousemove', onDragMove, true)
      document.addEventListener('mouseup', onDragEnd, true)
      window.addEventListener('blur', onDragCancel)
      document.addEventListener('contextmenu', onContextMenu, true)
      document.addEventListener('click', onClick, true)
      document.addEventListener('keydown', onKeyDown, true)
      document.addEventListener('input', onInput, true)
      // Capture phase, because a scroll event does not bubble from the list.
      document.addEventListener('scroll', onScroll, true)
      run()

      // A handle for diagnosis from the page console; removed on disposal.
      globalThis.__dshModelGroupFold = {
        decorate: run,
        request: schedule,
        reset: resetAll,
        pin: setTopPinned,
        ranks: rankMap,
      }

      return () => {
        state.disposed = true
        pluginDisposed = true
        if (state.timer !== null) window.clearTimeout(state.timer)
        clearHold()
        stopDragScroll()
        if (drag !== null) {
          // A drag outlives nothing: leave the arrangement as it is on screen but
          // stop owning the pointer, so disposal never writes half a drag.
          setAttribute(drag.container, ATTR_DRAG_ACTIVE, null)
          setAttribute(drag.container, ATTR_DRAG_MEASURE, null)
          for (const section of drag.sections) setAttribute(section, ATTR_DRAGGING, null)
          drag = null
        }
        closeContextMenu()
        cancelPending()
        observer.disconnect()
        document.removeEventListener('mousedown', onMouseDown, true)
        document.removeEventListener('mousemove', onDragMove, true)
        document.removeEventListener('mouseup', onDragEnd, true)
        window.removeEventListener('blur', onDragCancel)
        document.removeEventListener('contextmenu', onContextMenu, true)
        document.removeEventListener('click', onClick, true)
        document.removeEventListener('keydown', onKeyDown, true)
        document.removeEventListener('input', onInput, true)
        document.removeEventListener('scroll', onScroll, true)
        for (const section of document.querySelectorAll(`[${ATTR_MODEL_HIDDEN}]`)) section.removeAttribute(ATTR_MODEL_HIDDEN)
        for (const section of document.querySelectorAll(`[${ATTR_COLLAPSIBLE}], [${ATTR_COLLAPSED}], [${ATTR_PROVIDER}], [${ATTR_ARCHIVED}], [${ATTR_ARCHIVE_HEADER}], [${ATTR_ARCHIVE_SIGNATURE}], [${ATTR_ARCHIVE_KEY}], [${ATTR_ARCHIVE_OPEN}], [${ATTR_INIT}], [${ATTR_PRESEARCH}], [${ATTR_SEARCHING}], [${ATTR_SCROLL_TOP}], [${ATTR_FLASH}], [${ATTR_CURRENT}], [${ATTR_COUNT}], [${ATTR_FADE}], [${ATTR_RANK}], [${ATTR_DRAGGING}], [${ATTR_HOLDING}]`)) {
          section.removeAttribute(ATTR_DRAGGING)
          section.removeAttribute(ATTR_HOLDING)
          // A card that was lifted when the plugin went away would otherwise keep
          // its inline transform, its lean and its growth for good.
          if (section instanceof HTMLElement) {
            section.style.removeProperty('transform')
            section.style.removeProperty('rotate')
            section.style.removeProperty('scale')
            section.style.removeProperty('transition')
          }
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
          for (const row of section.querySelectorAll('button[role="menuitemradio"][data-fold-current]')) row.removeAttribute('data-fold-current')
          section.removeAttribute(ATTR_CURRENT)
          section.removeAttribute(ATTR_COUNT)
          section.removeAttribute(ATTR_FADE)
          // The pinned slot is this plugin's own inline style, so turning the
          // plugin off has to hand the shipped order back untouched.
          section.removeAttribute(ATTR_RANK)
          if (section instanceof HTMLElement) section.style.removeProperty('order')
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
        magpieMode = false
        magpieCopyByOrigin = new Map()
        for (const section of document.querySelectorAll(`section[${ATTR_MAGPIE_GROUP}]`)) section.remove()
        for (const section of document.querySelectorAll(`[${ATTR_MAGPIE_HIDDEN}], [${ATTR_MAGPIE_SOURCE}]`)) {
          section.removeAttribute(ATTR_MAGPIE_HIDDEN)
          section.removeAttribute(ATTR_MAGPIE_SOURCE)
        }
        for (const locate of document.querySelectorAll(`[${ATTR_MODE_ROW}], [${ATTR_LOCATE}], [${ATTR_MODE}]`)) locate.remove()
        style.remove()
        if (globalThis.__dshModelGroupFold !== undefined) delete globalThis.__dshModelGroupFold
      }
    }

    /**
     * The provider ids the Host configuration lists, in the order it lists
     * them. A configuration document keeps its keys in the order they were
     * added, so walking the `providers` dict of the settings namespaces that
     * own LLM providers yields the order the user added their providers in.
     *
     * Which namespaces those are is not guessed: the Host's own configurable
     * provider directory names the settings namespace of every provider it
     * declares, and other plugins may carry a `providers` key of their own that
     * has nothing to do with models. When the directory cannot be read the
     * namespaces still have to be narrowed down somehow, and then only a `llm-`
     * prefixed namespace with a `providers` dict is taken.
     *
     * @returns the configured ids in configuration order, or null when the
     * settings read is not available here.
     */
    const configuredProviderKeys = async (ctx) => {
      const settings = ctx.get?.('remote.settings')
      if (settings === undefined || settings === null) return null
      const describe = settings.describe
      if (typeof describe !== 'function') return null
      const response = await settings.describe()
      if (response?.ok !== true) return null

      const ownerNamespaces = await llmProviderNamespaces(ctx)

      const keys = []
      for (const namespace of response.value.namespaces) {
        const ns = typeof namespace.ns === 'string' ? namespace.ns : ''
        if (ownerNamespaces !== null && !ownerNamespaces.has(ns)) continue
        if (ownerNamespaces === null && !ns.startsWith('llm-')) continue
        const providers = namespace.value?.providers
        if (providers === null || typeof providers !== 'object' || Array.isArray(providers)) continue
        keys.push(...Object.keys(providers))
      }
      return keys
    }

    /**
     * The settings namespaces that own LLM providers, according to the Host's
     * configurable provider directory. `null` means the directory could not be
     * read, which is different from "no namespace owns providers".
     * @returns a set of namespace names, or null.
     */
    const llmProviderNamespaces = async (ctx) => {
      try {
        const llm = ctx.get?.('remote.llm')
        if (llm === undefined || llm === null) return null
        const list = llm.listConfigurableProviders
        if (typeof list !== 'function') return null
        const response = await llm.listConfigurableProviders()
        if (response?.ok !== true || !Array.isArray(response.value)) return null
        const namespaces = new Set()
        for (const entry of response.value) {
          if (typeof entry?.settingsNs === 'string' && entry.settingsNs !== '') namespaces.add(entry.settingsNs)
        }
        return namespaces
      } catch {
        return null
      }
    }

    /**
     * Lay the order out from the Host configuration, once, before any menu
     * pass may pin anything for good. A menu opened while the read is still in
     * flight draws from the order already pinned and parks what it does not
     * know behind it, so the Host's registration order can never become
     * permanent by accident.
     *
     * The read is polled and bounded: the settings namespace may mount after
     * this plugin does, and a profile without it at all must not keep the
     * order provisional forever. After the deadline the observed order becomes
     * the pinned one.
     */
    const seedFromConfiguration = (ctx) => {
      let settled = false
      const timers = []
      const finish = (seeded) => {
        if (settled) return
        settled = true
        for (const id of timers) {
          window.clearTimeout(id)
          pendingTimers.delete(id)
        }
        seedPending = false
        if (!seeded) return
        const request = globalThis.__dshModelGroupFold?.request
        if (typeof request === 'function') request()
      }
      let attempts = 0
      const attempt = () => {
        if (settled) return
        attempts += 1
        void (async () => {
          try {
            const keys = await configuredProviderKeys(ctx)
            if (keys === null) {
              // Not mounted yet, or never: try again until the deadline.
              if (attempts < 15) timers.push(later(attempt, 200))
              return
            }
            finish(seedConfiguredOrder(keys))
          } catch {
            finish(false)
          }
        })()
      }
      attempt()
      timers.push(later(() => { finish(false) }, 4000))
      return () => { finish(false) }
    }

    /** Register the decoration for the lifetime of this client entry. */
    const apply = (ctx) => {
      ctx.effect(() => ctx.locale.register(LOCALE_NAMESPACE, DICTIONARIES), 'model-group-fold: dictionaries')
      // Bound once, then called per string, so a language switch mid-session is
      // picked up by the next menu that is opened.
      translate = ctx.locale.bind(LOCALE_NAMESPACE)
      ctx.effect(() => seedFromConfiguration(ctx), 'model-group-fold: configured provider order')
      ctx.effect(mount, 'model-group-fold: model menu folding')
    }

    return { inject: ['locale'], apply }
  },
})
