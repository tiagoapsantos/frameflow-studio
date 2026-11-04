# Preparação para publicação

## Ficheiros elegíveis para o primeiro commit

- `.gitignore`, `README.md`, `ARCHITECTURE.md`, `PORTFOLIO.md`, `DEPENDENCIAS.md` e este ficheiro.
- `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts` e `index.html`.
- `src/`, incluindo testes, `scripts/` e os JSON de demonstração em `public/projects/`.

Esta lista corresponde a 49 ficheiros não ignorados na verificação local de 4 de novembro de 2026, incluindo os ficheiros individuais sob os diretórios acima. Rever novamente o índice antes do commit. O projeto ainda não declara uma licença própria.

## Excluir

`node_modules/`, `dist/`, `.remotion-bundle/`, `.render-jobs/`, `exports/`, `referencias-pechimpere/`, `analise-pechimpere/` e ficheiros `.frameflow` estão ignorados. Os materiais do teste de aceitação e derivados não devem ser publicados sem confirmação dos direitos. Ignorar não remove ficheiros já adicionados ao Git; confirmar o conteúdo do índice antes de qualquer commit.

## Dependências

`npm audit` completo não reportou vulnerabilidades em 4 de novembro de 2026; isto é um resultado pontual, não uma garantia. A revisão automática das licenças no lockfile encontrou licenças MIT, ISC, Apache-2.0, BSD, MPL-2.0, CC-BY-4.0 e outras, além de entradas sem licença declarada. Consultar os ficheiros de licença e obrigações de todas as dependências distribuídas. Remotion tem licença própria e condições de utilização específicas; a elegibilidade deve ser verificada para a distribuição pretendida. Não foi concluída uma revisão jurídica nem uma análise completa de dependências transitivas.

### Versões e condições

O inventário de 240 pacotes instalados, com versões e licenças declaradas, está em [DEPENDENCIAS.md](DEPENDENCIAS.md). O lockfile inclui ainda pacotes opcionais para outras plataformas não instalados neste Windows. A revisão de metadados não identifica automaticamente tudo o que será incluído no bundle nem resolve entradas sem declaração de licença.

Dois pacotes instalados não declaram licença nos seus metadados: `@remotion/compositor-win32-x64-msvc` e `@remotion/media`, ambos 4.0.540. O primeiro é dependência transitiva do renderer e inclui executáveis e bibliotecas; o segundo chega através do bundler e studio. O [manifesto oficial do media](https://github.com/remotion-dev/remotion/blob/v4.0.540/packages/media/package.json) também omite licença e os pacotes instalados não incluem LICENSE individual. Existe uma licença na raiz do repositório Remotion, mas não foi possível verificar uma declaração que resolva individualmente o âmbito de ambos. A ausência de metadados não é prova de ausência de licença, nem autorização de redistribuição. Confirmar os termos específicos junto dos titulares e determinar a inclusão efetiva antes de distribuir binários. A pesquisa direcionada no código e documentação não encontrou padrões comuns de chaves privadas ou caminhos `C:/Users`, mas não constitui uma deteção exaustiva de segredos ou dados pessoais.

O Remotion instalado é **4.0.540**; consultar a [licença oficial dessa versão](https://github.com/remotion-dev/remotion/blob/v4.0.540/LICENSE.md), pois os [termos atuais da versão 5](https://www.remotion.dev/docs/terms) são distintos. A licença 4 prevê elegibilidade gratuita para pessoas individuais e certas entidades pequenas, e licença de empresa quando não elegíveis; inclui restrições sobre derivados. Confirmar com o titular os direitos de distribuição do FrameFlow como aplicação e a licença aplicável a cada utilizador.

O FFmpeg incluído no ambiente foi compilado com `--enable-gpl` e `libx264`. A [Remotion identifica o FFmpeg distribuído como GPLv2+](https://www.remotion.dev/docs/acknowledgements) e disponibiliza origem e scripts. Para futura redistribuição de binários, analisar os componentes efetivamente empacotados, avisos e fornecimento de código-fonte correspondente, além da relação entre componentes; não presumir que todos os binários são LGPL. A licença Remotion não cobre eventuais patentes de codecs H.264, cujo enquadramento depende do uso e território. O repositório proposto não inclui esses binários.

Uma licença MIT pode ser considerada para o **código próprio**, desde que os respetivos titulares a autorizem e as licenças de terceiros permaneçam independentes; ela não transforma Remotion ou FFmpeg em MIT nem concede direitos de patentes. A compatibilidade de uma distribuição concreta exige confirmação, pelo que não foi criado `LICENSE` nem feita uma conclusão jurídica definitiva.

### Estado e checklist para o primeiro commit

Publicar apenas o código próprio e os manifests, sem os pacotes instalados, binários ou materiais privados, é uma proposta tecnicamente preparada; não foi identificada nas fontes consultadas uma proibição expressa dessa publicação. Isto não confirma direitos sobre eventual código de terceiros copiado para o projeto, nem resolve as condições de utilização das dependências pelos utilizadores. A ausência de uma licença própria não impede tecnicamente publicar, mas não concede ao público uma licença MIT.

- [ ] Confirmar autoria e direitos sobre o código e escolher explicitamente uma licença; se MIT, indicar titular/ano e manter avisos de terceiros.
- [ ] Rever a lista de candidatos acima e o diff e conteúdo do índice antes do commit; confirmar exclusão de assets privados, backups, vídeos, PSD, binários e segredos. O `.gitignore` não remove conteúdo já indexado.
- [ ] Manter `package-lock.json`, documentação e referências de licenças; explicar que instalar ou usar Remotion continua sujeito aos termos próprios.
- [ ] Para qualquer binário Windows futuro, confirmar termos individuais dos dois pacotes, inventário do bundle, avisos e código-fonte correspondente do FFmpeg, e avaliar patentes de codecs conforme o contexto.
- [ ] Reavaliar dependências e licenças ao atualizar versões; a análise refere-se à 4.0.540 e não aplica automaticamente os termos 5.0.

### Teste WebP

Em 4 de novembro de 2026, a imagem de teste «baby tux for my user page», de Fizyplankton, indicada como domínio público na [galeria de WebP da Google](https://developers.google.com/speed/webp/gallery2), foi importada pela interface, animada nos frames 0 e 239, guardada e reaberta. A exportação produziu H.264, 1080×1920, 24 FPS e 240 frames; a descodificação completa e a inspeção dos extremos passaram. O ficheiro e o projeto de teste são locais e não integram a publicação. A transparência foi observada sobre fundo preto; não foi medida quantitativamente sobre uma segunda camada colorida.
