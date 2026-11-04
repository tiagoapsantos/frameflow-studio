# Arquitetura

O modelo versionado em `src/projects/schema.ts` valida composições, assets relativos, camadas, grupos e keyframes. `src/engine` avalia a animação por frame; o mesmo `ProjectComposition` alimenta o Remotion Player e o renderizador. As coordenadas pertencem à composição, independentemente da dimensão do editor.

`src/editor` implementa a edição visual com Konva e histórico; `src/timeline` trata tempos inteiros e sincronização com o Player. A biblioteca e os ficheiros de imagem são guardados por origem do navegador no IndexedDB. O backup `.frameflow` versão 1 inclui projeto, imagens e referências separadas, com SHA-256 para verificar integridade, sem autenticação criptográfica.

Na exportação, o navegador envia o JSON e os bytes dos assets ao servidor Vite local. O plugin valida o pedido, cria um bundle temporário com assets relativos e usa Remotion para gerar H.264. As referências de edição não são renderizadas. O servidor aceita uma renderização de cada vez e o resultado é escrito em `exports/`.

As validações não substituem testes de distribuição: é necessário avaliar o navegador de renderização, espaço em disco, permissões e comportamento em instalações Windows limpas.
