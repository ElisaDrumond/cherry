# Cherry — Brand assets

Estado: v0.2, assets vetoriais e direção editorial aprovados pela mantenedora em 16/12/2026. Legibilidade em contexto, contraste, integração e disponibilidade de marca ainda requerem validação técnica ou jurídica. Não representa registro de marca.

![Brand board](brand-board.svg)

## Assets canônicos
- [logo.svg](logo.svg): wordmark cherry. Black Cherry, fundo transparente.
- [logo-inverse.svg](logo-inverse.svg): Porcelain, fundo transparente; usar em Black Cherry ou fundo escuro validado.
- [monogram.svg](monogram.svg): c. em itálico, fundo transparente.
- [app-icon.svg](app-icon.svg): quadrado com fundo Black Cherry e monograma Porcelain; também é a fonte para favicon SVG. Exportar ICO/PNG e outros tamanhos quando manifest/plataforma exigir, a partir desta fonte.
- [brand-board.svg](brand-board.svg): prancha vetorial revisável; PDF pode ser exportado quando houver necessidade de distribuição.

Todos os logotipos são curvas vetoriais, sem dependência de fontes no navegador. O wordmark e monograma iniciais usam contornos tipográficos GFS Didot regular/italic, © 2007 Greek Font Society (SIL OFL 1.1, https://openfontlicense.org/). Não são fontes incorporadas ou distribuídas; Bodoni Moda, Manrope e IBM Plex Mono são as fontes de interface do design system, integradas inicialmente na FND-06. Amostras textuais da prancha usam fontes de fallback e são aproximações visuais.

## Aplicação
Preservar proporção, ponto final e contraste. Não esticar, inclinar, aplicar sombras, gradientes ou contornos, nem redesenhar com texto de fonte genérica. Área livre sugerida: ao menos altura do ponto em todos os lados. Tamanho mínimo proposto para wordmark: 96px de largura; abaixo usar monograma/ícone e verificar legibilidade de fato. Ícone sem texto alternativo redundante quando adjacente ao nome; quando isolado, fornecer nome acessível. Nenhum símbolo de marca registrada até confirmação.

## Sistema visual
Conceito: The Art of Planning. Slogan: Grandes planos. Pequenos passos. Paleta, tipografia, tokens e componentes em [Design System](../07-design-system.md), fonte canônica. Grids editoriais, linhas finas, geometrias e círculos concêntricos; cores de projetos independentes. Fotografia editorial com luz natural e composição minimalista; usar apenas imagens próprias ou licenciadas. Não versionar imagens de referência sem licença. Cleo tem [identidade verbal](../13-cleo-voice.md), sem necessidade de rosto.

## Handoff
Os SVGs vivem apenas aqui como fonte canônica até integração no frontend. Ao integrar no frontend, definir pipeline/cópia de build ou mover fonte canônica, sem manter versões divergentes. Validar contraste, tamanho pequeno, dark mode, exportações e licenças antes de fechar #18. Não distribuir arquivos de fontes neste pacote. Brand board PDF e raster são saídas derivadas, não fontes independentes. Nenhum arquivo Figma ou implementação UI incluído.

## Integração inicial — FND-06

Os SVGs canônicos continuam neste diretório. A aplicação importa `logo-inverse.svg` e `app-icon.svg` via Vite, sem duplicar arquivos. O ícone é usado como favicon SVG e o wordmark negativo preserva a proporção sobre Black Cherry. Tokens de execução vivem em `apps/web/src/styles.css`; licenças e origem das fontes de interface estão em `apps/web/public/fonts/`. A validação visual real de legibilidade, tamanho pequeno e integração ainda impede fechar #18. Exportações adicionais serão feitas apenas quando necessárias.
