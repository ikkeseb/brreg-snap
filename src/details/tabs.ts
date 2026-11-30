// The result tablist: roving tabindex, arrow keys / Home / End, and
// the ?tab= key of the selected tab. Takes the tablist element; the
// history write goes through `onSelect` so this module owns no URL.

// ?tab=<key> where key is the tab id minus its "tab-" prefix
// ('oversikt' | 'personer' | 'okonomi' | 'enheter').
const tabKey = (id: string): string => id.replace(/^tab-/, '');

export interface TabsOptions {
  // About to switch to a tab the user selected: the owner holds the
  // panel region's height here. The switch reads layout, and a page
  // measured short in between would lose its scroll position.
  beforeSelect(): void;
  // The user selected a tab (click or keyboard) and it is on screen:
  // persist its key. Last, so a write that throws (a throttled
  // history.replaceState) costs the ?tab= and nothing else.
  onSelect(key: string): void;
  // Restore the deep-linked / previously-selected tab instead of
  // always booting the first. No-op when absent or unknown, leaving
  // the HTML default selected.
  initial?: string;
}

export interface Tablist {
  // Restoring a tab (on load or via popstate) must not rewrite the
  // history entry's ?tab=, only reflect it in the UI.
  activateByKey(key: string): void;
  // Whatever is sliding in has arrived: the panels are leaving the
  // document (the search view) and must not play it again on return.
  settle(): void;
  // The dossier is being replaced: stop watching its tabs.
  dispose(): void;
}

export function setupTabs(tablistEl: HTMLElement, opts: TabsOptions): Tablist {
  const tabs = Array.from(tablistEl.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const doc = tablistEl.ownerDocument;

  // The travelling underline: where the selected tab sits, handed to
  // the stylesheet through the CSSOM. A tablist with no layout (detached
  // behind the search view, or no layout engine) keeps what it had.
  function placeInk(): void {
    const tab = tabs.find((t) => t.getAttribute('aria-selected') === 'true');
    if (!tab || tab.offsetWidth === 0) return;
    tablistEl.style.setProperty('--ink-x', `${tab.offsetLeft}px`);
    tablistEl.style.setProperty('--ink-w', `${tab.offsetWidth}px`);
    tablistEl.classList.add('tabs--ink');
  }

  const panelOf = (tab: HTMLElement): HTMLElement | null => {
    const id = tab.getAttribute('aria-controls');
    return id ? doc.getElementById(id) : null;
  };

  // Under reduced motion nothing plays, so nothing would ever take
  // `data-enter` off again, and turning motion back on would play it.
  const still = (): boolean => !!doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // False until the initial tab is in place: that one does not move.
  let ready = false;

  function activate(id: string): void {
    const from = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    const to = tabs.findIndex((t) => t.id === id);
    // A switch, not the first selection: the panel comes in from the
    // side its tab lies on and the underline travels there.
    const moved = ready && from >= 0 && to >= 0 && from !== to;
    if (moved) tablistEl.classList.add('tabs--slide');
    for (const tab of tabs) {
      const selected = tab.id === id;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      const panel = panelOf(tab);
      if (!panel) continue;
      panel.hidden = !selected;
      if (selected && moved && !still()) panel.dataset.enter = to > from ? 'next' : 'prev';
      else if (!selected) delete panel.dataset.enter;
    }
    placeInk();
  }

  function select(tab: HTMLButtonElement): void {
    opts.beforeSelect();
    activate(tab.id);
    tab.focus();
    opts.onSelect(tabKey(tab.id));
  }

  function activateByKey(key: string): void {
    const match = tabs.find((t) => tabKey(t.id) === key);
    if (match) activate(match.id);
  }

  if (opts.initial) activateByKey(opts.initial);
  ready = true;
  placeInk();

  // The font swap, a resized sidebar and the counts hiding under 340 px
  // all move the tabs.
  const Observer = doc.defaultView?.ResizeObserver;
  const observer = Observer ? new Observer(placeInk) : undefined;
  observer?.observe(tablistEl);

  for (const tab of tabs) {
    observer?.observe(tab);
    // Done once it has arrived or was cut short.
    const panel = panelOf(tab);
    for (const over of ['animationend', 'animationcancel'] as const) {
      panel?.addEventListener(over, (ev) => {
        if (ev.target === panel) delete panel.dataset.enter;
      });
    }
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (ev) => {
      const idx = tabs.indexOf(tab);
      let nextIdx: number;
      switch (ev.key) {
        case 'ArrowRight':
          nextIdx = (idx + 1) % tabs.length;
          break;
        case 'ArrowLeft':
          nextIdx = (idx - 1 + tabs.length) % tabs.length;
          break;
        case 'Home':
          nextIdx = 0;
          break;
        case 'End':
          nextIdx = tabs.length - 1;
          break;
        default:
          return;
      }
      ev.preventDefault();
      const next = tabs[nextIdx];
      if (next) select(next);
    });
  }

  return {
    activateByKey,
    settle(): void {
      for (const tab of tabs) {
        const panel = panelOf(tab);
        if (panel) delete panel.dataset.enter;
      }
    },
    dispose: () => observer?.disconnect(),
  };
}
