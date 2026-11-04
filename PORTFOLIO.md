# FrameFlow Studio — projeto de portefólio

## Problema e solução

Criar uma animação 2D a partir de imagens estáticas exige coordenar camadas, movimentos e tempos. O FrameFlow Studio explora um fluxo local que reúne edição visual, timeline e exportação num modelo JSON reutilizável.

## Funcionalidades e tecnologia

Importação PNG/WebP transparente; posicionamento visual com React e Konva; keyframes, interpolação e grupos; referências inicial/final; biblioteca IndexedDB e backups portáteis; pré-visualização e MP4 com Remotion. Desenvolvido em React, TypeScript e Vite.

## Desafios e decisões

- Usar as mesmas coordenadas e avaliação de keyframes no editor, no Player e no renderizador.
- Preservar assets locais através de IndexedDB e backups versionados, com verificação de integridade.
- Transferir imagens para uma área temporária local acessível ao renderizador, sem depender de caminhos absolutos.
- Separar imagens de referência dos assets que aparecem no vídeo.

## Resultados e limitações

Na verificação de 4 de novembro de 2026 passaram 66 testes; TypeScript e build passaram. A importação e exportação foram exercitadas na interface num teste de aceitação, com fidelidade visual aproximada. Uma imagem WebP transparente foi importada, animada, guardada, reaberta e exportada. O protótipo ainda não tem instalador, áudio nem edição individual de filhos de grupos. O teste de aceitação utiliza materiais de terceiros que não devem ser publicados sem direitos confirmados.

## Próximos passos

Melhorar o editor e a gestão de assets, validar a distribuição Windows e aprofundar os testes de renderização e acessibilidade.

## Texto curto para portefólio

**PT:** FrameFlow Studio é um protótipo local de animação 2D que transforma imagens em vídeos através de um editor por camadas, keyframes e exportação MP4. Construído com React, TypeScript, Konva e Remotion.

**EN:** FrameFlow Studio is a local 2D animation prototype that turns images into videos using a layer editor, keyframes, and MP4 export. Built with React, TypeScript, Konva, and Remotion.
