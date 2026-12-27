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

## Referências da reformulação do planejamento
Documentos históricos de dezembro de 2026, não são fonte de tokens nem de assets; o resultado implementado está no [Design System](../07-design-system.md#reformulação-do-planejamento-dezembro-de-2026).
- [ui-redesign-prototype.html](ui-redesign-prototype.html): protótipo navegável aprovado.
- [ui-redesign-feature-inventory.md](ui-redesign-feature-inventory.md): funcionalidades existentes antes da reformulação e propostas futuras.
- [ui-redesign-implementation-plan.md](ui-redesign-implementation-plan.md): etapas, restrições e critérios.

## Aplicação
Preservar proporção, ponto final e contraste. Não esticar, inclinar, aplicar sombras, gradientes ou contornos, nem redesenhar com texto de fonte genérica. Área livre sugerida: ao menos altura do ponto em todos os lados. Tamanho mínimo proposto para wordmark: 96px de largura; abaixo usar monograma/ícone e verificar legibilidade de fato. Ícone sem texto alternativo redundante quando adjacente ao nome; quando isolado, fornecer nome acessível. Nenhum símbolo de marca registrada até confirmação.

## Sistema visual
Conceito: The Art of Planning. Slogan: Grandes planos. Pequenos passos. Paleta, tipografia, tokens e componentes em [Design System](../07-design-system.md), fonte canônica. Grids editoriais, linhas finas, geometrias e círculos concêntricos; cores de projetos independentes. Fotografia editorial com luz natural e composição minimalista; usar apenas imagens próprias ou licenciadas. Não versionar imagens de referência sem licença. Cleo tem [identidade verbal](../13-cleo-voice.md), sem necessidade de rosto.

## Handoff
Os SVGs neste diretório são a fonte canônica. O frontend consome os arquivos diretamente via Vite; não manter cópias manuais em public ou src. A prancha é uma composição documental, não uma fonte alternativa de assets. Validar contraste, tamanho pequeno, dark mode, exportações e licenças antes de fechar #18. As fontes de interface têm distribuição local e licenças próprias em apps/web/public/fonts; não duplicá-las neste pacote. Brand board PDF e raster são saídas derivadas, não fontes independentes. Nenhum arquivo Figma ou implementação UI incluído.

## Integração inicial — FND-06

Os SVGs canônicos continuam neste diretório. A aplicação importa `logo-inverse.svg` e `app-icon.svg` via Vite, sem duplicar arquivos. O ícone é usado como favicon SVG e o wordmark negativo preserva a proporção sobre Black Cherry. Tokens de execução vivem em `apps/web/src/shared/styles/styles.css`; licenças e origem das fontes de interface estão em `apps/web/public/fonts/`. A validação visual foi confirmada pela mantenedora no PR #34, encerrando #18. Exportações adicionais serão feitas apenas quando necessárias.

## Validação técnica — FND-11

- Preservar os contornos aprovados: 7 paths no wordmark (incluindo ponto), 2 no monograma. Variantes positiva/negativa e monograma/ícone compartilham geometria. Removidas transformações identidade redundantes, sem arredondamento de curvas, sem nova dependência de SVG e sem alteração da direção visual.
- SVGs autônomos, sem fontes externas, scripts ou imagens incorporadas. Favicon SVG deriva do app-icon original e é registrado pelo entrypoint Vite. Não gerar ICO, PNG, manifest ou pacote de fontes adicional sem consumidor real. Não duplicar o asset para otimizar tamanho.
- Wordmark: mínimo de 96px de largura; a UI usa 112px no mobile e 148px no desktop. Ícone: testar 16, 32 e 48px. O teste Chrome carrega o favicon, rasteriza amostras reais e verifica conteúdo e presença do ponto final; isso não substitui julgamento humano de legibilidade. Confirmar visualmente em navegador/tela real, incluindo abas claras e escuras, antes de encerrar a issue.
- O teste de geometria verifica paths, viewBox, fills, metadados e ausência de dependências de fontes externas; a validação de contraste usa os tokens reais de shared/styles/styles.css. A tabela em Design System documenta os valores, não é uma segunda fonte de execução.
- Não há dark mode de aplicação implementado; a versão negativa é usada sobre Black Cherry. Não reivindicar auditoria WCAG completa, registro de marca ou conformidade com branding Google. O botão Google e revisão jurídica ficam como pré-requisitos do lançamento.
