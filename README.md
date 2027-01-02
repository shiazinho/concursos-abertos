# Concursos Abertos

Mapa interativo dos concursos públicos com **inscrições abertas** no Brasil. Os dados vêm da
[PCI Concursos](https://www.pciconcursos.com.br/concursos/) e são atualizados automaticamente
a cada 12 horas por uma GitHub Action.

O site é 100% estático e roda no GitHub Pages, sem back-end e sem chave de API.

## O que o mapa mostra

Cada marcador representa um local com pelo menos um concurso aberto:

| Tipo       | Posição no mapa                                      | Cor     |
| ---------- | ---------------------------------------------------- | ------- |
| `cidade`   | Coordenadas da cidade informadas pela PCI            | Azul    |
| `estado`   | Centro geográfico aproximado da unidade federativa   | Âmbar   |
| `nacional` | Brasília/DF (com pequeno deslocamento para não sobrepor) | Roxo |

O mapa é limitado à América do Sul e as divisas estaduais brasileiras ficam visíveis em todos os
níveis de zoom. Os demais países do continente aparecem normalmente; o que fica fora dele é
coberto por uma máscara que se mistura ao oceano do mapa base. Os rótulos do mapa base (países,
estados e cidades do mundo inteiro) são escondidos: só aparecem nomes brasileiros, desenhados a
partir da malha do IBGE (UFs) e das próprias cidades com concursos.

Quando há muitos marcadores próximos, eles são agrupados em clusters. Ao clicar em um marcador
ou cluster, o painel lateral lista os concursos do local, com prazo de inscrição, vagas, salário,
cargos, escolaridade, banca e link para a notícia original.

Ao escolher um estado no filtro, o mapa enquadra o contorno da unidade federativa e o painel
lateral passa a listar todos os concursos daquele estado que atendem aos filtros ativos, com a
cidade (ou o próprio estado) de origem em cada cartão.

Filtros disponíveis:

- busca por órgão, cargo, organizadora, cidade ou estado, com as palavras em qualquer ordem;
- unidade federativa;
- escolaridade;
- tipo de abrangência (cidade, estado, nacional);
- **Novos Editais**: apenas concursos cujas inscrições começaram há até 7 dias.

Os filtros ficam na URL (por exemplo, `?uf=MG&escolaridade=Médio`), então o link pode ser salvo ou
compartilhado com a mesma busca.

## Stack

- [Vite](https://vite.dev/) + TypeScript
- [MapLibre GL JS](https://maplibre.org/) com o estilo [OpenFreeMap Positron](https://openfreemap.org/)
- Dados abertos da PCI Concursos
- GitHub Actions + GitHub Pages

Não é necessário token, chave de API ou cadastro para exibir o mapa.

## Desenvolvimento

Requisitos: Node.js 22.18 ou superior (os testes importam os módulos TypeScript diretamente).

```bash
npm ci
npm run dev
```

Na primeira execução, se `public/data/concursos.json` ainda não existir, o script `predev`
coleta os dados automaticamente.

Outros comandos:

```bash
npm run data       # coleta e regrava public/data/concursos.json
npm run geo        # regera as divisas estaduais e a máscara da América do Sul
npm test           # testes da normalização, dos filtros e dos arquivos geográficos
npm run typecheck  # verificação de tipos
npm run build      # gera dist/
npm run preview    # serve o build localmente
```

Os arquivos `public/data/estados-br.geojson` e
`public/data/america-do-sul-mascara.geojson` já estão versionados. O comando `npm run geo` só
é necessário para atualizá-los a partir das fontes originais.

## Formato dos dados

O arquivo `public/data/concursos.json` tem dois níveis:

```json
{
  "meta": {
    "schema_version": 1,
    "data_atual": "2026-11-11",
    "fonte": "PCI Concursos",
    "fonte_url": "https://www.pciconcursos.com.br/concursos/"
  },
  "locais": [
    {
      "id": "cidade:3550308",
      "tipo": "cidade",
      "nome": "São Paulo",
      "uf": "SP",
      "lat": -23.5548,
      "lng": -46.579,
      "concursos": [
        {
          "id": 295779,
          "concurso": "Defensoria Pública do Estado de São Paulo",
          "vagas": 70,
          "cargos": ["Defensor Público"],
          "salario_max": null,
          "escolaridade": ["Superior"],
          "data_inscricao_inicio": "2026-10-13",
          "data_inscricao_limite": "2026-11-11",
          "organizadora": "FCC",
          "link": "https://www.pciconcursos.com.br/noticias/..."
        }
      ]
    }
  ]
}
```

Regras de normalização:

- apenas concursos com `datas.situacao === "aberto"` e data final são incluídos;
- `vagas: null` | cadastro de reserva;
- `vagas: 0` | a fonte não informou a quantidade de vagas;
- `cargos: []` | "Vários Cargos" (o rótulo é exibido pela interface);
- `salario_max: null` | salário não informado;
- `escolaridade` | lista de rótulos legíveis (`Fundamental`, `Médio`, `Técnico`, `Superior`);
- concursos duplicados entre as listas de cidades e estados são removidos.

O script de coleta usa os endpoints públicos
`https://www.pciconcursos.com.br/api/w1/mapa/cidades` e
`https://www.pciconcursos.com.br/api/w1/mapa/estados`, com retentativas e validação do
resultado antes de gravar o arquivo.

## Atualização automática e deploy

Dois workflows cuidam da publicação:

- `.github/workflows/update-data.yml` roda a cada 12 horas (e manualmente) para coletar os
  dados, executar os testes e commitar `public/data/concursos.json` quando houver mudanças.
- `.github/workflows/deploy.yml` faz o build e publica `dist/` no GitHub Pages em pushes para
  `main`, execuções manuais e após a conclusão bem-sucedida da atualização de dados.

Para ativar:

1. Crie o repositório no GitHub e envie o projeto para a branch `main`.
2. Em **Settings → Pages → Build and deployment**, selecione **GitHub Actions** como fonte.
3. Em **Settings → Actions → General → Workflow permissions**, permita leitura e escrita
   (necessário para o workflow de dados commitar o JSON).
4. Rode o workflow **Atualizar dados** uma vez em **Actions** para gerar a primeira versão
   commitada, caso ainda não exista.

## Estrutura

```
scripts/            coleta, normalização e dados geográficos
  constants.mjs     endpoints, centróides das UFs e marcador nacional
  normalize.mjs     regras de negócio, deduplicação e validação
  fetch-data.mjs    CLI de coleta e gravação
  build-geo.mjs     gera divisas estaduais e máscara da América do Sul
public/data/        dados consumidos pelo site
  concursos.json    snapshot dos concursos abertos
  estados-br.geojson          divisas estaduais (IBGE)
  america-do-sul-mascara.geojson  recorte do continente (Natural Earth)
src/                front-end (mapa, filtros, painel, formatação)
tests/              testes da normalização, dos filtros e dos arquivos geográficos
.github/workflows/  atualização de dados e deploy
```

## Aviso e atribuição

Os dados e os textos dos concursos pertencem à **PCI Concursos** e aos órgãos publicadores.
Este projeto apenas organiza e exibe informações públicas; confira sempre o edital oficial
antes de se inscrever.

O mapa usa tiles e estilo do **OpenFreeMap**, com dados do **OpenStreetMap** (© colaboradores
do OpenStreetMap, ODbL). As divisas estaduais vêm das malhas territoriais do **IBGE** e o
recorte dos países da América do Sul vem do **Natural Earth** (domínio público).

## Licença

O código deste projeto está sob a licença [MIT](./LICENSE). A licença não se aplica aos dados
de terceiros.
