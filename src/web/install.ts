// «Legg til på hjemskjermen» and the service worker. Chromium offers an
// install through an event; where it never comes (iOS, Firefox, already
// installed) nothing is shown.

import { button, el } from '../lib/view/components/dom.js';
import { WEB_COPY } from '../lib/view/copy.js';

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

export function wireInstall(container: HTMLElement): void {
  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    const add = button('btn', WEB_COPY.install);
    add.addEventListener('click', () => {
      container.replaceChildren();
      void (ev as InstallPromptEvent).prompt();
    });
    container.replaceChildren(add, el('p', undefined, WEB_COPY.installWhy));
  });
  window.addEventListener('appinstalled', () => container.replaceChildren());

  // The page works without it; it is what keeps a shared link off the
  // network and opens the page offline (sw.ts).
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
