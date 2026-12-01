# Produzir vídeos verticais com o FrameFlow

Este guia descreve como foram feitos os vídeos verticais de divulgação produzidos com o FrameFlow: um fundo fixo, imagens que entram e saem pelos lados, um título que cai do topo e uma capa no fim. Os materiais desses trabalhos não fazem parte do repositório; aqui fica só o método, para o repetir com imagens novas.

## O que é preciso

- Windows com Node e as dependências instaladas (`npm ci`).
- Microsoft Edge, ou outro Chromium indicado em `REMOTION_BROWSER_EXECUTABLE`.
- As imagens em PNG, já recortadas, com transparência onde for preciso.

## Organização de uma entrega

Cada vídeo fica numa pasta própria, que nunca é reaproveitada depois de aprovada:

```
entregas/<nome-da-entrega>/
  projeto.json                         projeto FrameFlow v1
  public/projects/<id>/assets/*.png    imagens referidas em project.assets
  <id>.mp4                             vídeo final
  <id>.frameflow                       backup para reabrir na interface
  frame-*.png                          fotogramas de verificação
```

`<id>` é o `project.id` do JSON. `entregas/` está fora do Git: os materiais de cada trabalho são privados.

## Formato habitual

| | Valor |
|---|---|
| Dimensões | 1080 × 1920 |
| FPS | 30 (24 também funciona) |
| Duração | 24 s = 720 frames |

As posições e tamanhos estão em píxeis da composição. A visibilidade de cada camada define-se com `visibility: { from, to }` em frames; `to` tem de ser menor do que `durationInFrames`.

O easing de um keyframe aplica-se ao troço que **começa** nesse keyframe. `ease-out` serve para entradas (trava ao chegar) e `ease-in` para saídas (acelera ao partir).

## Estrutura que resultou bem

Exemplo com 24 s a 30 FPS. Os números são os do último trabalho e servem de ponto de partida.

| Frames | O que acontece |
|---|---|
| sempre | Fundo a 1080 × 1920 em x=0, y=0 |
| 0–51 | Créditos no fundo do ecrã (y≈1770), cada um a entrar por um lado diferente, desfasados ~18 frames |
| 38–60 | Título cai de cima (`y` de `-altura` até 90, `ease-in`), dá um pequeno ressalto (102 → 85 → 93 → 90) com 1° de rotação e fica fixo no topo |
| 60–640 | Seis imagens, uma de cada vez, cada uma com 85–110 frames |
| 640–719 | Capa entra pela direita em 20 frames e fica centrada até ao fim |

Cada imagem do bloco central segue sempre o mesmo padrão, alternando o lado:

1. Entra em 12 frames: `x` de `1080` (direita) ou `-largura` (esquerda) até à posição centrada, `ease-out`.
2. Fica parada no centro o tempo de leitura: 60–75 frames para pouco texto, 75–90 para mais texto.
3. Sai em 12 frames pelo mesmo lado por onde entrou, `ease-in`.
4. A seguinte começa no frame em que a anterior sai.

Para centrar: `x = (1080 - largura) / 2` e `y = 1170 - altura / 2`, o que deixa as imagens abaixo do título. Imagens grandes reduzem-se para caber em 1000 × 1000 mantendo a proporção.

### O que não resultou

- Faixas muito largas a atravessar o ecrã: o texto lia-se mal e havia momentos com o ecrã vazio.
- Inventar ou corrigir imagens com cortes. Se uma imagem fornecida vem cortada, usa-se como está e avisa-se o cliente.

## Passos

1. Criar a pasta da entrega e copiar as imagens para `public/projects/<id>/assets/`.
2. Escrever o `projeto.json`. O mais rápido é partir de uma entrega anterior, mudar `id`, `name`, `assets` e as camadas, e ajustar as dimensões e posições às imagens novas. O schema está em `src/projects/schema.ts`.
3. Renderizar:

   ```powershell
   node scripts/render-projeto.cjs entregas/<nome-da-entrega>
   ```

   O script não substitui um MP4 que já exista, a não ser com `--force`.
4. Criar o backup `.frameflow`, que é o que reabre o projeto com as imagens na interface (o JSON sozinho não as contém):

   ```powershell
   node scripts/criar-frameflow.cjs entregas/<nome-da-entrega>
   ```

   Este script só aceita PNG. Também não substitui um ficheiro existente sem `--force`.

## Verificação antes de entregar

- O JSON passa no schema e as camadas estão pela ordem certa.
- `ffprobe` confirma H.264, 1080 × 1920, FPS e duração esperados:

  ```powershell
  & node_modules\@remotion\compositor-win32-x64-msvc\ffprobe.exe -v error -count_frames -show_entries stream=codec_name,width,height,r_frame_rate,nb_read_frames -of compact <video>.mp4
  ```

- O vídeo descodifica até ao fim sem erros.
- Extrair fotogramas no meio de cada pausa e no fim, e ver se o texto se lê e nada fica cortado.
- O `.frameflow` abre na interface (**Importar backup**).

## Limitações

- Não há áudio.
- Não é possível editar individualmente os elementos dentro de um grupo.
- A exportação pela interface só funciona com `npm run dev`, não com `npm run preview`.
