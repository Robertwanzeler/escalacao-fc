# Tática FC — Escalação & Prancheta

Aplicação web mobile-first e PWA instalável para montar escalações de futebol (**Campo 11**, **Fut7** e **Futsal**), desenhar jogadas na prancheta tática, avaliar jogadores por estrelas com Carta estilo FIFA, sortear times equilibrados e compartilhar tudo no WhatsApp.

Funciona 100% estaticamente no **GitHub Pages** (sem etapa de build) com persistência offline em `localStorage` e sincronização em tempo real por sala via **Firebase Firestore**.

---

## Funcionalidades

- **3 Modalidades & Formações Dinâmicas:**
  - **Campo 11:** `4-3-3`, `4-4-2`, `3-5-2`, `4-2-3-1`
  - **Fut7 (Society):** `2-3-1`, `3-2-1`, `2-2-2`, `3-1-2`
  - **Futsal:** `1-2-1`, `2-2`, `3-1`, `1-1-2`
- **Drag & Drop no Campo:** arraste um jogador sobre outro no gramado para trocar de posição, ou toque para editar nome, camisa, capitão (`C`) e notas.
- **Avaliação por Estrelas (1 a 5★):**
  - Métricas de linha (`Velocidade`, `Chute`, `Passe`, `Drible`, `Defesa`, `Físico`) e de goleiro (`Reflexo`, `Elasticidade`, `Manejo`, `Reposição`, `Posicionamento`, `Saída do Gol`) armazenadas separadamente — trocar um jogador entre gol e linha não apaga suas notas anteriores.
- **Salas por Link (`?sala=codigo`):** cada pelada ou time tem sua própria sala isolada no Firestore, com botão para copiar o link direto para o WhatsApp.
- **Sorteio Equilibrado (Time A vs Time B):** marque os jogadores presentes e sorteie dois times balanceados por força média e posição (separando goleiros).
- **Exportar Escalação em PNG:** gera um card em alta resolução (1080×1440) com o gramado, uniforme personalizado, capitão e força do time.
- **Backup JSON & PWA Offline:** exporte/importe seu elenco em `.json` e instale na tela inicial do celular.

---

## Estrutura do Projeto

```text
escalacao-fc/
├── index.html          # Estrutura da interface e bottom sheets
├── manifest.json       # Manifesto PWA
├── sw.js               # Service Worker para cache offline
├── firestore.rules     # Regras sugeridas para o Firebase Firestore
├── css/
│   └── styles.css      # Estilos mobile-first e temas de uniforme
├── js/
│   ├── config.js       # Modalidades, formações, uniformes e config Firebase
│   ├── state.js        # Estado, sanitização, salas e localStorage
│   ├── firebase.js     # Sincronização por sala com debounce e proteção offline
│   ├── draw.js         # Algoritmo de sorteio equilibrado
│   ├── export.js       # Geração de imagem PNG via Canvas
│   └── app.js          # Controlador da UI e Drag & Drop
└── icons/
    ├── icon.svg
    ├── icon-192.png
    └── icon-512.png
```

---

## Como Usar no GitHub Pages

1. Faça push do repositório para o GitHub.
2. Em **Settings → Pages**, selecione a branch `main` e a pasta `/ (root)`.
3. Acesse a URL publicada pelo GitHub Pages e compartilhe links de sala usando `?sala=meu-racha`.

### Configuração do Firebase (Opcional)

As credenciais atuais em `js/config.js` apontam para o projeto `escalacao-fc-73264`. Para usar seu próprio projeto Firebase:

1. Crie um projeto no [Firebase Console](https://console.firebase.google.com/), ative **Authentication (Anônimo)** e **Cloud Firestore**.
2. Substitua `CUSTOM_FIREBASE_CONFIG` em `js/config.js`.
3. Aplique as regras de segurança de `firestore.rules` na aba **Firestore Database → Rules**.
