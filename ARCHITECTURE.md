# Arquitetura

O modelo versionado em `src/projects/schema.ts` valida composições, assets relativos, camadas, grupos e keyframes. `src/engine` avalia a animação por frame; o mesmo `ProjectComposition` alimenta o Remotion Player e o renderizador. As coordenadas pertencem à composição, independentemente da dimensão do editor.

`src/editor` implementa a edição visual com Konva e histórico; `src/timeline` trata tempos inteiros e sincronização com o Player. A biblioteca e os ficheiros de imagem são guardados por origem do navegador no IndexedDB. O backup `.frameflow` versão 1 inclui projeto, imagens e referências separadas, com SHA-256 para verificar integridade, sem autenticação criptográfica.

Na exportação, o navegador envia o JSON e os bytes dos assets ao servidor Vite local. O plugin valida o pedido, cria um bundle temporário com assets relativos e usa Remotion para gerar H.264. As referências de edição não são renderizadas. O servidor aceita uma renderização de cada vez e o resultado é escrito em `exports/`.

As validações não substituem testes de distribuição: é necessário avaliar o navegador de renderização, espaço em disco, permissões e comportamento em instalações Windows limpas.

## Desktop e exportação

O processo principal Electron serve o frontend compilado por um protocolo local e valida a origem e o frame de cada pedido IPC. O preload expõe operações limitadas para iniciar, consultar e cancelar uma exportação; sandbox e isolamento de contexto mantêm-se ativos. O destino é escolhido num diálogo nativo. O projeto e os bytes PNG/WebP são validados novamente, uma tarefa é associada à janela e os recursos são copiados para um diretório temporário. A composição e os keyframes são os mesmos da versão web; as referências não são enviadas.

O build gera previamente o bundle Remotion e o validador a partir do schema existente. O renderizador usa Microsoft Edge instalado e os binários Remotion/FFmpeg locais. O Remotion 4.0.540 inicia um servidor HTTP temporário limitado a loopback para servir o bundle; não é Vite e não requer ligação à Internet. O cancelamento usa o sinal do Remotion e os temporários são removidos no fim. A exportação através da interface e a ausência de rede externa requerem validação adicional em ambiente desktop funcional.

Para futuro empacotamento Windows é necessário incluir e testar navegador Chromium compatível e binários nativos fora de arquivos que impeçam a execução, verificar licenças Remotion, FFmpeg e codecs, e testar instalações limpas e permissões. Não existe instalador ou pacote distribuível.
