/*
 * Service worker do LifeOS: recebe os avisos (Web Push) e abre a tela certa no toque.
 * Não guarda páginas em cache (o app continua sempre atualizado pela rede).
 *
 * Conteúdo do aviso (JSON enviado por supabase/functions/notify):
 *   { id, kind, area, title, body, url, tag, badge }
 * `url` é um caminho interno do app ("/tarefas"); aqui vira endereço completo dentro do
 * escopo do service worker, que já inclui o caminho base (ex.: /lifeos/ no GitHub Pages).
 */
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

function appUrl(path, id) {
  var clean =
    typeof path === 'string' && path.charAt(0) === '/' && path.charAt(1) !== '/' ? path : '/';
  var url = new URL(clean.slice(1), self.registration.scope);
  // ?aviso=<id>: o app marca o aviso como lido ao abrir por ele.
  if (id) url.searchParams.set('aviso', id);
  return url.href;
}

self.addEventListener('push', function (event) {
  var data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'LifeOS', body: event.data ? event.data.text() : '' };
  }
  var scope = self.registration.scope;
  var title = data.title || 'LifeOS';
  var options = {
    body: data.body || '',
    tag: data.tag || undefined,
    lang: 'pt-BR',
    icon: scope + 'icons/icon-192.png',
    badge: scope + 'icons/badge-96.png',
    timestamp: Date.now(),
    data: { url: appUrl(data.url, data.id), path: data.url || '/', id: data.id, area: data.area },
  };

  event.waitUntil(
    (async function () {
      await self.registration.showNotification(title, options);
      if (typeof data.badge === 'number' && self.navigator && self.navigator.setAppBadge) {
        try {
          await self.navigator.setAppBadge(data.badge);
        } catch (e) {
          /* indicador no ícone é opcional */
        }
      }
      // Com o app aberto, ele mostra o próprio aviso (com o estilo da área) e atualiza o sino.
      var windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      windows.forEach(function (client) {
        client.postMessage({ type: 'lifeos:notification', notification: data });
      });
    })(),
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var info = event.notification.data || {};
  var url = info.url || self.registration.scope;
  event.waitUntil(
    (async function () {
      var windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (var i = 0; i < windows.length; i++) {
        var client = windows[i];
        if (client.url.indexOf(self.registration.scope) === 0 && 'focus' in client) {
          await client.focus();
          client.postMessage({ type: 'lifeos:navigate', path: info.path || '/', id: info.id });
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(url);
    })(),
  );
});
