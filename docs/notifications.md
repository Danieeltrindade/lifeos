# Notificações e app instalável

Como o LifeOS vira app na Tela de Início do iPhone e envia avisos. O design de referência está
no canvas **LifeOS Monocromático › página Notificações**.

## Como funciona

```
pg_cron (a cada 5 min) ──► função notify (Supabase Edge Function)
                              │  1. public.notification_snapshot(user)  ← dados com o RLS do usuário
                              │  2. motor de avisos (o mesmo testado no app)
                              │  3. grava em public.notifications (o "sino")
                              └► 4. Web Push (VAPID) ──► serviço de push da Apple/Google ──► celular
```

- **App instalável (PWA):** `public/manifest.webmanifest`, ícones em `public/icons/` (o relógio
  atual) e `public/sw.js` (recebe o aviso, mostra, abre a tela certa no toque).
- **Motor de avisos:** `src/modules/notifications/` — catálogo dos 23 avisos, regras (silêncio,
  limite diário, um aviso por assunto) e a cifragem Web Push (RFC 8291/8292, sem dependências).
  Testado com Vitest; copiado para `supabase/functions/_shared/lifeos` por `npm run notify:sync`
  (o `npm run check` falha se a cópia estiver desatualizada).
- **Banco:** migration `20261218120000_notifications.sql` — `push_subscriptions` (aparelhos),
  `notification_preferences`, `notifications` (central de avisos, 30 dias) e a função
  `notification_snapshot`, que só a chave de serviço executa. Testes: `supabase/tests/database/10_notifications.test.sql`.
- **No app:** sino com os não lidos (barra lateral e topo no celular), aviso com o estilo da área
  quando o app está aberto, Configurações › Notificações (ativar, testar, escolher o que receber,
  horários, silêncio e limite) e "Lembrar-me" nas tarefas e nos eventos do calendário.

### Limites do iPhone (Apple)

- Só o app **instalado na Tela de Início** recebe avisos (iOS/iPadOS 16.4 ou mais recente). No
  Safari comum, Configurações mostra o passo a passo da instalação.
- O visual do aviso é do iOS: mesmo ícone, sem cores e sem botões. Por isso o título sempre
  começa pela área (“Calendário · em 10 min”) e o toque abre a tela certa.
- O site precisa estar publicado em **HTTPS** (Vercel, GitHub Pages ou domínio próprio).
  `localhost` no computador não serve para o celular.

## Passo a passo (uma vez)

Tudo abaixo é feito por você. Nada aqui apaga dados.

### 1. Banco

```bash
npm run db:push
npm run db:types   # opcional: regenera os tipos a partir do banco
```

### 2. Chaves VAPID

```bash
npm run notify:vapid
```

O comando mostra a chave **pública** (vai no `.env` do app como `VITE_VAPID_PUBLIC_KEY` e nas
variáveis do site publicado) e o comando para guardar o par nos **segredos da função**. A chave
privada nunca vai para o `.env`, para o Git ou para o navegador.

### 3. Segredos e publicação da função

```bash
npx --yes supabase@2 secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:seu-email@exemplo.com
npx --yes supabase@2 secrets set NOTIFY_CRON_SECRET=<uma senha longa aleatória>
npm run functions:deploy
```

`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` já existem em toda função do Supabase.

### 4. Agendamento

1. Supabase › Database › Extensions: ligue **pg_cron** e **pg_net**.
2. Abra `supabase/snippets/notificacoes-agendamento.sql`, troque os dois valores entre `< >`
   **no SQL Editor** (não salve o arquivo com eles) e rode.

### 5. Site publicado com a chave pública

- **Vercel:** em Settings › Environment Variables, adicione `VITE_VAPID_PUBLIC_KEY` e publique.
- **GitHub Pages:** veja abaixo.

### 6. No iPhone

1. Abra o site no **Safari** › Compartilhar › **Adicionar à Tela de Início**.
2. Abra o LifeOS pelo ícone › Configurações › Notificações › **Ativar notificações** ›
   Permitir. Um aviso de teste chega em seguida.

## GitHub Pages (opcional)

O workflow `.github/workflows/pages.yml` só publica quando você manda (Actions › “Publicar no
GitHub Pages” › Run workflow). Antes:

1. Settings › Pages › Source: **GitHub Actions**.
2. Settings › Secrets and variables › Actions › **Variables**: `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_VAPID_PUBLIC_KEY` (todos públicos).
3. Supabase › Authentication › URL Configuration: adicione
   `https://<usuario>.github.io/<repositorio>` e as rotas `/entrar` e `/redefinir-senha` dele.

O build usa `VITE_BASE_PATH=/<repositorio>/`, copia o `index.html` para `404.html` (para abrir
rotas internas direto) e põe a Content-Security-Policy numa `<meta>` (`VITE_CSP_META=true`),
já que o Pages não envia cabeçalhos próprios. Diferença em relação à Vercel: não há proteção
contra o site ser exibido dentro de outro (frame-ancestors), que só existe como cabeçalho.
No plano gratuito do GitHub, o Pages exige repositório público (o código; os dados continuam
protegidos no Supabase).

## Verificação

```bash
npm run check           # tipos, lint, formato, cópia do motor, testes e build
npm run functions:test  # testes da função (Deno, fetch falso)
npm run db:test:local   # migrations + pgTAP num PostgreSQL local
```

Para acompanhar no Supabase: Edge Functions › notify › Logs, e as consultas no fim do snippet
de agendamento.
