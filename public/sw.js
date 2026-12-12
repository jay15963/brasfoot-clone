/*
 * SERVICE WORKER — Pro Manager (PWA instalável + suporte offline)
 *
 * Estratégia inspirada no CSmanager:
 * - Navegação (SPA routes): REDE primeiro; sem rede, devolve a página em cache ou a casca `./` (index.html).
 * - `assets/` (chunks Vite com hash imutável): CACHE primeiro.
 * - `Default DB.json` (banco de dados padrão): REDE primeiro sem cache HTTP, para atualizações chegarem logo;
 *   sem rede, usa o último banco salvo em cache.
 * - Demais arquivos da própria origem (ícones, manifest): stale-while-revalidate.
 *
 * Apenas GET da própria origem passa por aqui. O save do usuário vive no IndexedDB (idb-keyval).
 */
const CACHE = 'promanager-v1';

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache
          .addAll(['./', './manifest.webmanifest', './icon-192.png', './icon-512.png'])
          .catch(() => undefined),
      ),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      for (const nome of await caches.keys()) {
        if (nome !== CACHE) await caches.delete(nome);
      }
      await self.clients.claim();
    })(),
  );
});

const guardar = (evento, pedido, resposta) => {
  if (resposta && resposta.ok && resposta.type === 'basic') {
    const copia = resposta.clone();
    evento.waitUntil(
      caches
        .open(CACHE)
        .then((cache) => cache.put(pedido, copia))
        .catch(() => undefined),
    );
  }
  return resposta;
};

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return;

  // Navegação SPA: rede primeiro; offline devolve rota ou shell raiz (`./`).
  if (pedido.mode === 'navigate') {
    evento.respondWith(
      (async () => {
        try {
          const resp = await fetch(pedido);
          // Guarda a casca também sob a raiz para rotas SPA offline (ex.: /escritorio, /elenco).
          if (resp.ok && resp.type === 'basic') {
            const copiaRaiz = resp.clone();
            const raizUrl = new URL('./', self.registration.scope).href;
            evento.waitUntil(
              caches
                .open(CACHE)
                .then((c) => c.put(raizUrl, copiaRaiz))
                .catch(() => undefined),
            );
          }
          return guardar(evento, pedido, resp);
        } catch {
          return (
            (await caches.match(pedido)) ??
            (await caches.match(new URL('./', self.registration.scope).href)) ??
            Response.error()
          );
        }
      })(),
    );
    return;
  }

  // Banco padrão: rede primeiro (sem cache HTTP), fallback offline para o último guardado.
  if (url.pathname.endsWith('/Default%20DB.json') || url.pathname.endsWith('/Default DB.json')) {
    evento.respondWith(
      (async () => {
        try {
          return guardar(evento, pedido, await fetch(pedido, { cache: 'no-store' }));
        } catch {
          return (await caches.match(pedido)) ?? Response.error();
        }
      })(),
    );
    return;
  }

  // Assets com hash do Vite: cache primeiro.
  if (url.pathname.includes('/assets/')) {
    evento.respondWith(
      (async () => (await caches.match(pedido)) ?? guardar(evento, pedido, await fetch(pedido)))(),
    );
    return;
  }

  // Resto da origem (manifest, ícones, etc.): cache + revalidação em segundo plano.
  evento.respondWith(
    (async () => {
      const guardado = await caches.match(pedido);
      const rede = fetch(pedido)
        .then((r) => guardar(evento, pedido, r))
        .catch(() => undefined);
      evento.waitUntil(rede);
      return guardado ?? (await rede) ?? Response.error();
    })(),
  );
});
