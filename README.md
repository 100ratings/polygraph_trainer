# Polygraph Trainer

PWA de treinamento em português brasileiro para praticar o método de Bryn Reynolds e a variação para dois participantes apresentada por Andy no Keepers 12

## Executar

O aplicativo é estático, sem APIs, dependências ou servidor pago. Publique a raiz pelo GitHub Pages, branch `main`, ou sirva esta pasta por HTTP/HTTPS. No Safari do iPhone, use Compartilhar e Adicionar à Tela de Início

## Treinamento

- Duas pessoas, 64 combinações (4 distribuições × 2 perfis × 8 sequências de interlocutores)
- Uma pessoa, 8 combinações (4 distribuições × 2 perfis)
- Tutorial guiado interativo, auxílio sob demanda e treino sem dicas
- Roteiro de apresentação e dicas independentes da matemática
- Interface de foco: uma decisão por tela, avanço automático com correção guiada, dicas e histórico sob demanda, controles fixos e revelações em sequência
- Imagem mental provisória em todos os níveis (opcional nos Ajustes), respostas individuais sem confirmação e contagem individual opcional
- Mapa visual de memória, com os punhos suspensos ou os participantes e animação da inversão das posições
- Revisão adaptativa individual por cenário e famílias de erros, com intervalo mínimo de um exercício antes da repetição de um erro
- Respostas faladas em português via voz de português brasileiro do navegador, com prioridade à Luciana quando disponível, seleção e prévia nos Ajustes, com 63 trechos de áudio locais de reserva (gerados pelo sintetizador meSpeak/eSpeak, https://www.masswerk.at/mespeak/), com reprodução manual e modo opcional de perguntas e respostas
- Layout responsivo de treino, com perguntas e imagem mental lado a lado no desktop e controles acessíveis sem rolagem nas telas habituais
- Treino auditivo independente: três respostas em sequência com intervalo de 1, 2 ou 3 segundos, imagem mental opcional (desligada por padrão), uma única confirmação das quatro deduções e feedback falado pela voz selecionada, com nomes de referência e locuções locais de reserva
- Estatísticas, backup de progresso e preferências locais

## Versionamento

A versão atual é 1.0.10. Ao publicar nova versão, alinhe a constante VERSION em `app.js` e `sw.js`, os parâmetros `v` em `index.html` e `manifest.webmanifest` e a versão em `version.json`. A consulta sem cache é feita apenas na abertura real do JS e por comando manual; voltar do segundo plano não dispara a verificação. O service worker oferece fallback offline sem apagar os dados do usuário

## Testes

`node tests/engine.test.cjs`

Os testes verificam exaustivamente as 72 combinações, as quatro revelações, o intervalo de revisão, as prioridades de erros, a persistência por serialização e a comparação de versões


`node tests/focus.test.cjs` verifica os 216 fluxos de treinamento nos três níveis, retomada, mudança de assistência, correção e persistência. Para inspeção visual em tamanhos móveis e desktop, use `tests/viewport.html` (sem salvar dados). O teste opcional `tests/focus-browser.test.cjs` usa Playwright com um navegador instalado e servidor local (APP_URL).
