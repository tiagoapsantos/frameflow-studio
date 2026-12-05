# FrameFlow Studio

Protótipo local de animação 2D para Windows, construído com React, TypeScript, Vite e Remotion. O FrameFlow Studio transforma imagens estáticas em composições animadas, com edição por camadas, timeline e exportação local MP4. Os projetos JSON descrevem a composição e os seus movimentos; o Player apresenta duas demonstrações locais sem imagens externas.

Inclui importação PNG/WebP, editor visual, keyframes, grupos, referências visuais, biblioteca IndexedDB e backups portáteis. O objetivo é oferecer um fluxo acessível de animação 2D para projetos locais e de portefólio.

Este repositório é uma demonstração técnica pessoal para portefólio, não um produto comercial; não são disponibilizados instaladores ou aplicações Windows distribuídas. O código próprio ainda não tem licença declarada; as dependências mantêm os seus próprios termos.

## Começar

Requer Windows, Node.js e npm, espaço livre e um navegador compatível para o Remotion. Ambiente testado: Node.js 26.13.0 e npm 11.20.0; outras versões não foram verificadas. A renderização pode usar o Microsoft Edge instalado.

```powershell
npm install
npm run dev
```

Abrir o endereço local indicado pelo Vite, normalmente http://127.0.0.1:5173. A exportação exige essa origem local.

- `npm run check` — verificação TypeScript.
- `npm test` — testes unitários.
- `npm run build` — verificação TypeScript e build Vite.
- `npm run preview` — servir o build localmente.
- `npm run check:remotion` — gerar um bundle de verificação para o renderizador em `.remotion-bundle/`.

### Protótipo desktop Electron

- `npm run desktop` — compila e abre a versão desktop de produção sem Vite.
- `npm run desktop:dev` — inicia Vite em `127.0.0.1:5175` e abre a janela Electron; fecha o servidor quando a janela termina. A porta tem de estar livre.
- `npm run desktop:build` — cria o frontend em `dist/` e o bundle Remotion em `dist-desktop/`.
- `npm run desktop:start` — abre o frontend compilado numa janela Electron, sem servidor Vite; executa o build primeiro. É um modo de teste local, não um instalador.

O processo principal carrega a interface de produção pelo protocolo local `frameflow://app/`, com renderer isolado, sandbox, `nodeIntegration` desativado e uma ponte preload limitada a informação de ambiente por IPC. A navegação para outras origens e novas janelas é bloqueada. O modo de desenvolvimento usa Vite local e mantém o endpoint de exportação web existente.

**Limitações desta fase:** a exportação desktop necessita do Edge e dos componentes Remotion instalados localmente; a validação pela interface e o funcionamento sem rede ainda precisam de confirmação. A disponibilidade dos binários, as licenças e o empacotamento devem ser verificados antes de distribuir. Desenvolvimento, produção desktop e browser usam origens/perfis de armazenamento diferentes: projetos no IndexedDB não migram automaticamente; usa backups `.frameflow` para os transportar. Não foi criado instalador nem executável distribuível; o Electron 45 não fornece binários Windows 32-bit.

## Projetos e assets

Cada projeto incluído encontra-se em `public/projects/<id>/project.json`, com assets em `public/projects/<id>/assets/`. O seletor carrega os JSON incluídos. Na interface, seleciona uma ou várias imagens PNG/WebP: cada imagem válida cria uma camada e uma miniatura. Os bytes e dimensões originais são preservados; a escala inicial ajusta imagens grandes à composição sem alterar as proporções. Ficheiros inválidos são indicados individualmente. As referências `assets` são relativas, por exemplo `"personagem": "personagem.png"`; uma camada de imagem usa `"asset": "personagem"`.

O formato usa `version: 1`, `id`, `name`, `composition`, `assets` e `layers`. Cada camada tem posição (`x`, `y`), dimensões, `scale`, `rotation` em graus, `opacity`, `visible`, ordem `z` e `tracks`. Grupos contêm `children` cujas coordenadas são relativas ao grupo; a ordem Z é local a cada grupo. Escala e rotação têm origem no centro da camada ou grupo. Uma janela opcional `visibility: { from, to }` inclui ambos os frames. Todos os frames são inteiros desde zero até `durationInFrames - 1`.

Uma track indica `property` e `keyframes` ordenados: `{ "frame": 0, "value": 0, "easing": "ease-out" }`. O easing pertence ao segmento que começa nesse keyframe; opções: `linear`, `ease-in`, `ease-out`, `ease-in-out`. Antes do primeiro e depois do último keyframe mantém-se o valor extremo. Várias propriedades e camadas podem animar simultaneamente. A validação identifica o caminho do erro, rejeita versões desconhecidas, frames repetidos ou fora da composição, IDs duplicados e caminhos de assets inseguros. `parseProjectJson`, `parseProject` e `serializeProject` são reutilizáveis.

### Projetos locais e backups

A biblioteca permite criar, guardar, renomear, duplicar, abrir e eliminar vários projetos independentes. A lista apresenta a data da última alteração. Alterações por guardar são indicadas na interface; trocar de projeto ou eliminar apresenta um aviso quando necessário, e a eliminação exige confirmação. Os projetos pertencem ao mesmo navegador, perfil e endereço/porta. O histórico de desfazer/refazer e a seleção da timeline reiniciam ao abrir outro projeto.

Ao atualizar uma instalação anterior, o projeto do antigo espaço único é copiado automaticamente para a biblioteca. O registo antigo é conservado intacto como recuperação, inclusive se a cópia for eliminada da lista. Limpar os dados do site ou mudar de navegador pode tornar os projetos locais indisponíveis.

**Exportar backup** cria um ficheiro local `.frameflow`, versão 1, contendo JSON, imagens originais e referências em secções independentes. O formato usa JSON e base64 com somas SHA-256 para verificar alterações acidentais ao manifesto e às imagens. **Importar backup** valida versão, integridade, formatos, dimensões e composição antes de criar um novo projeto; nunca substitui um existente. O limite é de 100 MB de imagens e 150 MB de ficheiro. Em caso de assets incluídos na aplicação, o backup copia-os e normaliza as referências na cópia portátil para que funcionem sem caminhos absolutos.
## Editor visual e extremos da animação

O modo **Base** edita valores base; propriedades animadas permanecem bloqueadas. Os modos **Frame inicial** e **Frame final** mostram respetivamente o fotograma 0 e o último fotograma da composição (239 nas demonstrações). Seleciona uma camada ou grupo de topo, arrasta-a ou usa os campos X/Y e os cantos para alterar proporcionalmente a escala. Valores negativos ou superiores às dimensões colocam elementos fora do enquadramento; quando estiverem totalmente fora, usa os campos para os voltar a colocar na área visível. As coordenadas são expressas em píxeis da composição.

Ao editar X, Y ou escala num extremo, o editor cria ou atualiza os keyframes dessa propriedade nos extremos, sem alterar a transformação base. Keyframes intermédios, valores e curvas existentes são mantidos; mudar um extremo pode alterar a animação do segmento adjacente. A escolha de interpolação é usada em tracks novas; **Aplicar interpolação** altera o easing inicial das tracks de movimento existentes. Para tracks com keyframes intermédios, a alteração global de interpolação fica bloqueada e a interface apresenta uma explicação. Opacidade continua a editar o valor base e fica bloqueada se for animada. A edição individual de filhos de grupos não está disponível; o grupo de topo move-se como unidade.

**Pré-visualizar** reproduz a mesma composição Remotion usada no editor e no MP4. A lista controla visibilidade e ordem Z. As alterações de keyframes participam em **Desfazer/Refazer** e são guardadas com o projeto no IndexedDB; o histórico dura apenas a sessão e é limpo ao importar imagens ou abrir outro projeto.
## Timeline

A timeline mostra as tracks X, Y, escala, rotação e opacidade de cada camada de topo. A régua apresenta a duração em segundos; os dados e o cursor usam frames inteiros. Nas demonstrações, a duração é 10 segundos e os frames vão de 0 a 239: o limite de 10 segundos não é um frame adicional.

Seleciona a camada na timeline e desloca o playhead para editar a composição nesse frame. Os marcadores podem ser selecionados, arrastados ou movidos por número; a mesma propriedade não pode ter dois keyframes no mesmo frame. Escolhe a propriedade e usa **Adicionar no playhead** ou remove o marcador selecionado. Editar um valor no painel ou arrastar uma camada em **Frame atual** cria ou atualiza o keyframe correspondente; se uma track nova começar depois do frame 0, é criado um keyframe inicial com o valor base. A introdução, deslocação ou remoção de keyframes pode alterar a interpolação dos segmentos adjacentes, sem apagar as outras chaves. Para criar uma pausa, define o mesmo valor em dois keyframes. O período de visibilidade da camada pode ser configurado com início e fim inclusivos.

O playhead acompanha o Remotion Player em reprodução e também permite procurar um frame. Os modos de frame inicial e final continuam disponíveis. As edições de tempo e de visibilidade integram desfazer/refazer e são guardadas no projeto; o mesmo JSON é usado na exportação. A timeline edita grupos como unidades e ainda não apresenta ou edita individualmente os seus filhos.
## Referências visuais

Importa uma captura PNG, JPG ou WebP em cada espaço de referência. **Frame inicial** mostra apenas a referência inicial e **Frame final** a referência final; a transformação base e a pré-visualização não as mostram. Cada referência tem visibilidade e opacidade próprias, pode ser substituída ou removida, e é guardada com o projeto no IndexedDB. As alterações de referência participam no histórico de desfazer/refazer.

Fluxo típico: importa PNG/WebP em **Imagens locais**, seleciona e posiciona as camadas, define os movimentos na timeline ou nos modos de frame inicial/final, guarda o projeto e usa **Exportar MP4**. Guarda também um backup `.frameflow` para transportar o projeto.

A imagem é centrada e ajustada à composição preservando proporções, sem recorte nem esticamento. Se a proporção diferir, a interface indica a existência de margens. A referência é sobreposta à composição com a opacidade escolhida e não recebe cliques, permitindo editar as camadas por baixo. A 100% pode ocultar visualmente a composição. As capturas são dados de edição independentes dos assets e não são enviadas para o renderizador nem incluídas no MP4.

A lista de camadas mantém acessíveis os elementos fora do enquadramento. Seleciona-os para ajustar X/Y ou usa **Trazer para a área visível**; nos modos inicial e final o comando altera apenas os extremos de posição e preserva os keyframes intermédios. No modo base, fica bloqueado quando X ou Y têm animação.
## Arquitetura

- `src/projects`: schema versionado, validação, serialização, carregamento e resolução de assets.
- `src/engine`: avaliação independente do Player e geradores de presets que devolvem tracks editáveis.
- `src/components/ProjectComposition.tsx`: renderização genérica de camadas, comum ao Player e ao Remotion.
- `src/remotion/index.tsx`: entrada de composição Remotion com metadados derivados do projeto validado.
- `public/projects`: dados das demonstrações e diretórios de assets.

As coordenadas são expressas em píxeis da composição, independentemente do tamanho visual do Player. A demonstração avançada termina os movimentos antes do último segundo.

## Exportação local MP4

Inicia a aplicação com `npm run dev`, abre a composição e escolhe **Exportar MP4**. O processo apresenta progresso e guarda um ficheiro de nome único na pasta `exports/`. Na versão web, a exportação está disponível no servidor de desenvolvimento local em `127.0.0.1`; `npm run preview` serve apenas a interface. Na versão Electron, `npm run desktop` prepara a interface e o bundle Remotion e permite escolher o destino num diálogo nativo. O MP4 usa H.264 e as dimensões, duração e FPS definidos no JSON. As demonstrações usam 1080 × 1920, 24 FPS e 10 segundos.

O navegador envia o projeto e os bytes dos assets importados (incluindo os recuperados do IndexedDB) apenas ao servidor local. O servidor valida o projeto e as referências, limita o pedido a 100 MB, cria uma área temporária dentro de `.render-jobs/` e copia os assets para o bundle Remotion. A área é removida no fim; o vídeo só é movido para `exports/` após renderização concluída. O servidor aceita pedidos do endereço local e da mesma origem. O processo suporta uma exportação de cada vez e exige espaço em disco suficiente. O Remotion usa o Microsoft Edge instalado no Windows, se disponível; em alternativa pode descarregar um navegador compatível ou utilizar `REMOTION_BROWSER_EXECUTABLE` para indicar um executável. As dependências locais de renderização vêm dos pacotes Remotion.

A transparência das imagens é composta sobre as restantes camadas antes da codificação; o MP4 H.264 final não conserva canal alfa. Projetos e assets podem ser transferidos através do backup portátil `.frameflow`. PNG e WebP reais foram testados com importação, animação e exportação; o WebP também foi guardado e reaberto na interface.
## Roadmap

1. **Concluído:** fundação, Player, motor JSON versionado, keyframes, grupos, presets, demonstrações, importação PNG/WebP e gravação local no navegador.
2. **Concluído:** biblioteca local com múltiplos projetos e backups portáteis versionados; gestão avançada de assets permanece futura.
3. **Em curso:** editor visual e timeline inicial concluídos; faltam edição avançada e edição individual de elementos em grupos.
4. **Produção:** exportação MP4 local inicial concluída; faltam empacotamento para Windows e testes de distribuição.

## Limitações e publicação

O produto é um protótipo: não existe instalador Windows, áudio ou edição individual de filhos de grupos. Na web, a exportação requer o servidor de desenvolvimento local e não funciona em `npm run preview`. A exportação desktop usa Edge instalado e componentes Remotion locais; o processo de renderização usa um servidor HTTP temporário restrito a localhost, sem Vite nem acesso à Internet necessário. A distribuição offline ainda não está preparada. O armazenamento IndexedDB depende do perfil e da origem do navegador; recomenda-se manter backups. A reprodução de aceitação usa materiais de terceiros que não estão incluídos nas demonstrações públicas e exige confirmação de direitos antes de qualquer publicação. A reprodução não é uma correspondência exata.

A licença do Remotion não é MIT: consulta os termos incluídos no pacote e verifica a elegibilidade para o uso e distribuição pretendidos. As condições podem variar conforme a entidade e a utilização. Ver [arquitetura](ARCHITECTURE.md) e [portefólio](PORTFOLIO.md).








A exportação Electron usa uma tarefa de cada vez, valida o projeto e as imagens no processo principal, apresenta progresso e oferece cancelamento. O vídeo é criado numa pasta temporária junto ao destino e os recursos temporários são removidos ao terminar. As referências visuais não são exportadas. A renderização offline requer o Microsoft Edge, os binários locais do Remotion e espaço livre suficiente; ainda não existe empacotamento ou instalador.

## Pacote portátil experimental

`npm run desktop:portable` gera um pacote pessoal x64 em `release-desktop/`, ignorado pelo Git. O build requer previamente o Chromium headless compatível instalado localmente pelo Remotion. O pacote contém Electron, renderer Remotion, Chromium headless e os binários Remotion/FFmpeg; os executáveis nativos ficam fora do ASAR. Chromium inclui `LICENSE.headless_shell`; Electron, Remotion e FFmpeg têm licenças e condições próprias, que devem ser revistas antes de qualquer distribuição. O código próprio continua sem licença declarada. A abertura, exportação e operação sem Internet do pacote ainda exigem validação independente.
