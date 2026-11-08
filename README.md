<div align="center">

# ✨ Mundo Encantado · YouStoryAI
### Estúdio Autônomo Multi-Agente de Animação 3D Infantil, Pós-Produção Cinematográfica & Publicação Direta no YouTube

[![React 19](https://img.shields.io/badge/React-19-38bdf8?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js / Express](https://img.shields.io/badge/Express-Serverless-10b981?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Google Gemini & Veo](https://img.shields.io/badge/Google_GenAI-Gemini_%26_Veo_3D-f59e0b?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev/)
[![YouTube Data API v3](https://img.shields.io/badge/YouTube_API-Auto_Upload-ef4444?style=for-the-badge&logo=youtube&logoColor=white)](https://developers.google.com/youtube/v3)
[![Vercel Ready](https://img.shields.io/badge/Deploy-Vercel_Ready-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://vercel.com/)

<p align="center">
  <strong>Plataforma de produção audiovisual autônoma (End-to-End) desenvolvida para o canal infantil cristão <em>Mundo Encantado</em> (público de 2 a 8 anos, 100% em Português do Brasil — PT-BR).</strong>
</p>

</div>

---

## 🎯 Visão Geral

O **Mundo Encantado (YouStoryAI)** é um estúdio completo de automação para YouTube e YouTube Shorts que transforma uma única ideia ou tema bíblico num **filme 3D estilo Disney/Pixar pronto para publicação**.

O sistema opera através de uma **arquitetura de 7 Agentes Especializados**, cobrindo desde a pesquisa de tendências virais, criação de roteiro estruturado em takes de 8 segundos, consistência física de personagens 3D, locução infantil multi-voz (WAV 24kHz), geração de vídeo em movimento (Veo / Omni Flash) ou Storyboard 3D animado, até a pós-produção broadcast a **30 FPS acelerada por GPU** e upload direto para o YouTube e Discord.

---

## 🤖 Arquitetura dos 7 Agentes Autônomos

| Agente | Função no Pipeline | Entrega Principal |
| :--- | :--- | :--- |
| **Agente 1** | **Caçador de Tendências & Ideias Virais** | Gera 6 ideias inéditas de alto CTR por sorteio com filtro anti-repetição de personagens e ganchos para os primeiros 3 segundos. |
| **Agente 2** | **Diretor de Roteiro & Consistência 3D** | Estrutura a história em takes exatos de 8s seguindo as *Regras de Ouro* (zero referências cruzadas, repetição integral do prompt físico em EN e falas em PT-BR). |
| **Agente 3** | **Diretor de Elenco & Mascote Oficial** | Garante a presença fixa do Mascote Oficial *Mundo Encantado* no Take 01 (Gancho) e no Último Take (Chamada CTA com botões 3D). |
| **Agente 4** | **Estúdio de Locução Multi-Voz PT-BR** | Sintetiza vozes distintas em WAV 24kHz (`Puck` exclusivo para o Mascote, `Zephyr` para crianças, `Charon` para Jesus/Profetas, `Kore` para narradora/mães e `Fenrir` para heróis/reis). |
| **Agente 5** | **Renderizador Visual 3D Pixar & Veo MP4** | Gera cenas 3D limpas (sem textos intrusivos) e clipes animados MP4 (`5s`, `6s` ou `8s`) + **Thumbnail Oficial em 3 Zonas** de altíssimo CTR. |
| **Agente 6** | **Especialista em Super SEO YouTube** | Cria 3 títulos magnéticos, descrição longa (>140 palavras) com lições morais, capítulos `00:00`, 15 tags de alto volume de busca e 6 hashtags. |
| **Agente 7** | **Diretor de Pós-Produção Broadcast 3D** | Monta o vídeo `.WebM` final a **30 FPS (H.264/VP8 4.5 Mbps)** com transições visuais + sonoras sincronizadas, trilha polifônica com *Auto-Ducking*, legendas animadas e marca d'água oficial. |

---

## 🎬 Modelos de Produção Suportados (100% Editáveis)

O estúdio inclui 5 formatos nativos (além da criação de novos modelos personalizados com *Gems de Competência* próprios):

1. **Modelo 1 — História Bíblica ou Moral Completa (`16:9` | 15 Takes / 120s):** Arco narrativo clássico com introdução do Mascote, desafio, milagre visual em 3D e lição moral.
2. **Modelo 2 — Vlog de Personagem Bíblico em 1ª Pessoa (`16:9` | 12 Takes / 96s):** O personagem conta a sua própria aventura olhando para a câmara estilo *POV Selfie*.
3. **Modelo 3 — Mensagem de Fé & Oração Infantil (`16:9` | 12 Takes / 96s):** Formato acolhedor com iluminação dourada suave, ideal para oração da manhã/noite.
4. **Modelo 4 — Relato Bíblico em 1ª Pessoa / Short Viral (`9:16` | 6 Takes / 48s):** Formato vertical dinâmico (< 50s) focado em retenção máxima no YouTube Shorts.
5. **Modelo 5 — Curiosidades Bíblicas Express (`9:16` | 5 Takes / 40s):** Perguntas rápidas (*"Você sabia que...?"*) com opção de Narração em Off ou Lip-Sync em 1ª Pessoa.

---

## ✨ Acabamento Cinematográfico & Broadcast (Agente 7)

Toda a pós-produção roda localmente via **HTML5 Canvas 2D acelerado por GPU + Web Audio API**, sem custo adicional de API:

- **📖 8 Transições Visuais + Efeitos Sonoros Sincronizados:**
  - *Virar Página de Livro 3D + Som Acústico de Folha (`page_turn`)*
  - *Glitch / Flash Curiosidades + Stutter Digital (`glitch_flash`)*
  - *Vento Mágico / Cortina Estelar + Som Whoosh (`starlight_curtain`)*
  - *Íris Circular de Desenho Clássico + Som Cartoon (`circle_iris`)*
  - *Clarão de Varinha Mágica + Cristal (`magic_flash`)*
  - *Zoom Impacto (`zoom_punch`)*, *Brilho Celestial (`celestial_glow_fade`)* e *Passagem Suave (`smooth_fade`)*.
- **🎵 14 Trilhas Instrumentais Polifônicas com *Studio Auto-Ducking*:**
  - A música ganha corpo nas viradas de cena e reduz automaticamente o volume em **38%** enquanto o personagem fala, mantendo a voz em PT-BR 100% cristalina.
- **💬 8 Estilos de Legendas de Alta Retenção:**
  - *Badge Pop Dourado*, *Badge Infantil Gigante*, *Neon Celeste*, *Esmeralda Kids*, *Pergaminho Bíblico*, *Shorts Impacto 3D*, *Karaokê Dourado* e *Cinema Clean*, com destaque automático de palavras emocionais e emojis contextuais.
- **🏆 Camadas de TV Infantil Profissional:**
  - **Marca d'Água Oficial ("TV Bug"):** Medalhão oficial *Mundo Encantado* no canto superior direito ou esquerdo.
  - **Iluminação Volumétrica 3D ("God Rays") + Vinheta Cacheada em GPU:** Feixes suaves de luz solar em movimento.
  - **Tarja Cinematográfica ("Lower Third"):** Apresentação elegante dos personagens em pergaminho dourado.
  - **Card 3D Animado de CTA no Último Take:** Botões interativos de **👍 LIKE** e **🔔 INSCREVER-SE** com a logo oficial do canal.
  - **Barra Dourada de Retenção:** Linha de progresso na base do vídeo guiada por uma estrela dourada.

---

## 🛡️ FinOps & Guardião Inteligente de Créditos

- **3 Modos de Economia de Renderização:**
  1. **Storyboard 3D Animado (Ultra Econômico):** Imagens 3D Pixar com movimento de câmara dinâmico (*Ken Burns 3D*) + Locução Multi-Voz PT-BR (~95% de economia).
  2. **Híbrido Inteligente (Veo + 3D):** Anima em vídeo MP4 Veo apenas os takes-chave (Abertura, Clímax e Encerramento) e usa cenas 3D nos demais.
  3. **100% Vídeo em Movimento Veo MP4:** Todos os takes gerados em vídeo animado com duração otimizada (`5s`, `6s` ou `8s`) conforme a contagem de palavras da fala.
- **Animador 3D Procedural Gratuito (Fallback Offline):** Caso o utilizador queira testar a montagem sem gastar créditos de imagem, o motor desenha cenários e bonecos 3D animados com *lip-sync* diretamente no Canvas.
- **Rotação Automática de Chaves API (Pool até 10 Chaves):** Suporte nativo para `GEMINI_API_KEYS` ou `GEMINI_API_KEY_1` a `GEMINI_API_KEY_10` com *failover* automático em caso de limite de taxa (`429`) ou esgotamento de saldo (`402`).
- **Persistência Dupla (IndexedDB + Cache em Disco):** Projetos, áudios WAV, imagens 3D e vídeos compilados ficam salvos localmente no navegador (`IndexedDB`) sem limite de 5MB do `localStorage`.

---

## 🚀 Como Executar Localmente

### 1. Pré-requisitos
- **Node.js** `v18+` ou `v20+`
- Uma chave da API **Google Gemini** ([Google AI Studio](https://aistudio.google.com/))

### 2. Instalação
```bash
git clone https://github.com/SEU-USUARIO/mundo-encantado-studio.git
cd mundo-encantado-studio
npm install
3. Configuração das Variáveis de Ambiente (.env)
Crie um ficheiro .env na raiz do projeto (baseado no .env.example):
Env
# Chave principal da API Google Gemini
GEMINI_API_KEY="SUA_CHAVE_AQUI"

# Opcional: Pool de Chaves para Rotação Automática (Load Balancing & Failover)
GEMINI_API_KEY_1="SUA_CHAVE_1"
GEMINI_API_KEY_2="SUA_CHAVE_2"

# Opcional: Google OAuth Client ID para Upload Direto no YouTube
VITE_GOOGLE_CLIENT_ID="SEU_CLIENT_ID_OAUTH.apps.googleusercontent.com"
4. Iniciar o Servidor de Desenvolvimento
Bash
npm run dev
O estúdio estará disponível em http://localhost:3000.
☁️ Deploy na Vercel (Serverless Ready)
O projeto já inclui configuração pronta para a Vercel (vercel.json + bundle Serverless em api/index.js):
Importe o repositório na Vercel.
Em Settings → Environment Variables, adicione:
GEMINI_API_KEY (e opcionalmente GEMINI_API_KEY_1, GEMINI_API_KEY_2, etc.)
VITE_GOOGLE_CLIENT_ID (para publicação direta no YouTube)
O comando de build (npm run build) compila automaticamente o frontend React/Vite para dist/ e empacota o servidor Express/GenAI para api/index.js.
📂 Estrutura do Projeto
Text
├── api/
│   └── index.js                         # Entrypoint Serverless pré-empacotado para a Vercel
├── public/
│   └── assets/aistudio/                 # Logo oficial Mundo Encantado e ativos estáticos
├── src/
│   ├── components/
│   │   ├── VideoPreviewPlayer.tsx       # Monitor 3D, Gravador WebM 30fps, Agente 7 e Publicação YouTube/Discord
│   │   ├── ModelConfigModal.tsx         # Editor de Competências (Gems), Takes e Criação de Novos Modelos
│   │   ├── StudioSettingsModal.tsx      # Gestão de Senha, Chaves e Webhook do Discord
│   │   └── StudioLoginScreen.tsx        # Ecrã de bloqueio e autenticação OAuth do Estúdio
│   ├── data/
│   │   └── initialProjects.ts           # Tipos centrais, prompt fixo do Mascote e configurações padrão
│   ├── services/
│   │   ├── agent7/
│   │   │   ├── musicCatalog.ts          # 14 Trilhas Polifônicas WebAudio + Studio Auto-Ducking
│   │   │   ├── particlesAndTransitions.ts # 8 Sistemas de Partículas 3D, Câmara Dinâmica e 8 Transições
│   │   │   ├── proceduralPuppetRenderer.ts # Animador 3D Procedural Gratuito com Lip-Sync
│   │   │   ├── sfxCatalog.ts            # Efeitos Sonoros Acústicos (Virar Página, Glitch, Sinos, Água)
│   │   │   ├── studioBroadcastOverlays.ts # Marca d'Água Oficial, God Rays, Lower Third, Card CTA e Retenção
│   │   │   └── subtitleRenderer.ts      # 8 Estilos de Legendas Animadas aceleradas por GPU
│   │   ├── agent7FinishingEngine.ts     # Barramento central do Agente 7
│   │   ├── discordWebhook.ts            # Envio automático do vídeo .WebM + pacote SEO para o Discord
│   │   ├── mediaBlobUtils.ts            # Utilitários de Blob, FinOps Veo e validação segura de JSON/API
│   │   ├── modelConfigStorage.ts        # Persistência de modelos e Gems customizados
│   │   ├── projectStorage.ts            # Banco de dados local IndexedDB para projetos pesados
│   │   └── youtubeAuth.ts               # Autenticação OAuth 2.0 e Upload Resumable YouTube Data API v3
│   └── App.tsx                          # Orquestrador principal dos 5 blocos do estúdio
├── server.ts                            # Servidor Express + Rotas de IA Gemini/Veo/TTS e rotação de chaves
├── vercel.json                          # Regras de roteamento Serverless + SPA para a Vercel
└── package.json
<div align="center">
<strong>Desenvolvido com 💛 para o canal Mundo Encantado · YouStoryAI</strong>
</div>
```
