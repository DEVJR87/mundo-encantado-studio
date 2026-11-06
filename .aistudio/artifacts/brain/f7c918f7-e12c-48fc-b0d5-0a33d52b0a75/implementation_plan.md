# Plano de Implementação — Geração do Vídeo Completo + Agente Editor de Pós-Produção IA + YouTube (`angular-concord-513815-p6`)

Sim! Adicionamos ao plano o **Agente 7 — Editor e Polidor Cinematográfico de Pós-Produção IA**, que pega o vídeo depois de montado e aplica acabamento profissional de estúdio infantil 3D (e também permite que você peça ajustes em linguagem natural durante a revisão, como *"Deixa as legendas maiores e mais coloridas"*, *"Adiciona brilho mágico dourado e música suave de fundo"* ou *"Refaz o Take 3 com mais emoção"*).

---

## Decisões Confirmadas & Novidades do Editor de Pós-Produção IA

> [!IMPORTANT]
> O que o sistema fará automaticamente e na etapa de Revisão para deixar o vídeo muito mais bonito e bem apresentado:

1. **Agente 7 — Pós-Produção e Edição Automática IA (Acabamento Disney/Pixar)**:
   - **Legendas Dinâmicas Infantis (Estilo Karaokê / Destaque por Palavra)**: Palavras-chave ganham destaque em amarelo ouro com contorno escuro nítido para prender a atenção das crianças (ou opção de desativar/mudar estilo com 1 clique).
   - **Efeitos Visuais de Pós-Produção em Tempo Real**:
     - *Partículas Mágicas Douradas Flutuantes* (vagagalumes de luz suave e estrelinhas brilhantes em movimento).
     - *Vinheta Cinematográfica e Color Grading Quente* (realce de cores vibrantes estilo animação 3D).
     - *Transições Suaves entre os Takes de 8s* (Crossfade luminoso + efeito de câmera 3D *Ken Burns* com zoom e panorâmica dinâmica).
     - *Animação 3D de LIKE e INSCREVER-SE no Último Take*: No último take, além da cena 3D com o Mascote, o editor renderiza os botões animados pulsantes de **👍 LIKE** e **🔔 INSCREVER-SE** na tela.
   - **Trilha Sonora Instrumental Suave de Fundo (Mixada Automaticamente com a Voz)**:
     - Gera e mixa uma melodia instrumental infantil suave (volume em `15%` com *auto-ducking*, para que a locução em PT-BR fique `100%` clara e cristalina por cima da música).
   - **Comando de Edição IA na Revisão ("Pedir Ajuste à IA")**:
     - Na tela de revisão do vídeo pronto, você terá uma caixa rápida **"Pedir para a IA Editar o Vídeo"**: você pode digitar, por exemplo, *"Deixa o ritmo mais alegre, aumenta o brilho mágico e troca a fala do Take 2"* — a IA reescreve/regenera o trecho e remonta o vídeo completo automaticamente!

2. **Geração Automática do Vídeo Completo em 1 Único Clique**:
   - Ao clicar em **"Gerar Vídeo Completo e Enviar p/ Revisão"**, o sistema executa tudo sozinho:
     1. Roteiro + Fichas 3D + SEO + Prompt Thumbnail.
     2. Imagens 3D Pixar de cada Take + Thumbnail 3D.
     3. Locuções `.WAV` em PT-BR de todos os Takes.
     4. Edição de Pós-Produção IA (Música de fundo + Partículas + Transições + Legendas + Vozes) -> **Gera o arquivo de vídeo completo `.WebM` com som embutido** e abre no player `<video controls>` pronto para assistir!

3. **Correção Definitiva do Erro 403 no YouTube**:
   - Troca do projeto OAuth para **`angular-concord-513815-p6`** (onde você já ativou a *YouTube Data API v3*) + link direto inteligente caso você use outra conta no futuro.

---

## Arquitetura Completa (7 Agentes Autônomos + Estúdio de Pós-Produção IA)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                 1 CLIQUE: "GERAR VÍDEO COMPLETO PT-BR (8s/TAKE)"             │
└───────────────────────────────────────┬──────────────────────────────────────┘
                                        │
                                        ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│  AGENTES 1 a 6: Pesquisa Viral + Personagens 3D + Roteiro 8s + Vozes PT-BR   │
│                 + Cenas 3D Pixar de cada Take + Thumbnail 3D + SEO           │
└───────────────────────────────────────┬──────────────────────────────────────┘
                                        │
                                        ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│  AGENTE 7: EDITOR DE PÓS-PRODUÇÃO IA (POLIMENTO DO VÍDEO COMPLETO)           │
│                                                                              │
│  • Movimento de Câmera Dinâmico + Transições Suaves entre Takes de 8s        │
│  • Partículas Mágicas Douradas + Color Grading Vibrante Pixar                │
│  • Legendas Infantis Sincronizadas + Botões Animados LIKE / INSCREVER-SE     │
│  • Mixagem de Áudio: Vozes PT-BR (100%) + Trilha Instrumental Suave (15%)    │
│  • Pedido de Edição por Texto ("IA, edite a cena X ou mude o estilo visual") │
└───────────────────────────────────────┬──────────────────────────────────────┘
                                        │
                                        ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│               PAINEL DE REVISÃO HUMANA & PUBLICAÇÃO NO YOUTUBE               │
│                                                                              │
│  • Player <video controls> com o Vídeo Completo Editado + Áudio              │
│  • Painel "Editar Apresentação com IA" (Estilos de Legenda, Brilho, Música)  │
│  • Botão "Aprovar e Publicar no YouTube" (Projeto angular-concord-513815-p6) │
└──────────────────────────────────────────────────────────────────────────────┘
```
