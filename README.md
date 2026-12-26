# Painel SLA (CSV)

Visualizador local de indicadores de chamados e cumprimento de SLA a partir de arquivos CSV, executado integralmente no navegador.

Demo online: https://marcosmproenca.github.io/painel-sla-csv/

## O que faz

- Carrega automaticamente uma base fictícia de 48 chamados para demonstração imediata.
- Importa arquivos `.csv` locais (por seleção de arquivo ou arrastar e soltar), com suporte a vírgula (`,`) ou ponto e vírgula (`;`), campos entre aspas (RFC-4180) e UTF-8 com BOM.
- Filtra registros por período de abertura, equipe, categoria e situação (`Todos`, `Aberto`, `Resolvido`, `Dentro do SLA`, `Fora do SLA`).
- Exibe indicadores consolidados: total de chamados, resolvidos, percentual dentro do SLA, tempo médio de resolução (h) e chamados abertos.
- Apresenta gráficos em SVG puro por categoria, por equipe ou analista e distribuição por status.
- Lista os chamados em tabela ordenável e paginada com identificação visual de SLA (`No prazo`, `Estourado`, `Aberto`).
- Exporta um resumo agregado por equipe e categoria em CSV, além de oferecer o download do CSV modelo.

## Formato do CSV esperado

A primeira linha deve conter o cabeçalho. A ordem das colunas é livre.

| Coluna | Obrigatória | Exemplo | Observação |
| --- | --- | --- | --- |
| `id` | Sim | `CH-1001` | Identificador do chamado |
| `titulo` | Não | `Falha de acesso ao ERP` | Descrição curta |
| `data_abertura` | Sim | `2026-10-05` | `AAAA-MM-DD` ou `DD/MM/AAAA` |
| `data_fechamento` | Não | `2026-10-06` | Vazio quando aberto |
| `equipe` | Sim | `Sistemas` | Grupo responsável |
| `analista` | Não | `Eduarda Alves` | Responsável individual |
| `categoria` | Sim | `ERP` | Classificação do chamado |
| `prioridade` | Não | `Alta` | `Alta`, `Média` ou `Baixa` |
| `status` | Sim | `Resolvido` | `Aberto`, `Resolvido`, `Fechado` ou `Em andamento` |
| `sla_horas` | Sim | `12` | Meta em horas |
| `horas_resolucao` | Condicional | `9.5` | Obrigatória em chamados resolvidos para cálculo de SLA |

Um arquivo pronto para uso está disponível em [`samples/chamados-exemplo.csv`](samples/chamados-exemplo.csv).

## Privacidade e processamento local

A leitura do CSV, os cálculos, os filtros, os gráficos e a exportação acontecem apenas na memória do navegador via JavaScript. Nenhum arquivo ou dado é enviado para servidores externos. A aplicação não utiliza bibliotecas ou CDNs de terceiros.

## Uso local

Abra `index.html` diretamente no navegador ou sirva a pasta com qualquer servidor estático local (por exemplo, `python -m http.server 8000`).

## Limitações conhecidas

- Não há persistência de dados entre recarregamentos da página nem autenticação ou banco de dados.
- O cálculo de SLA compara diretamente `horas_resolucao` com `sla_horas` apenas em chamados resolvidos; não aplica calendário de horas úteis, feriados ou pausas de atendimento.
- Chamados abertos não têm projeção automática de vencimento com base na data atual.
- Arquivos muito grandes (acima de dezenas de milhares de linhas) podem reduzir a fluidez dependendo da memória do navegador.
- Valores em `horas_resolucao` e `sla_horas` devem usar a mesma unidade (horas).

## Licença

MIT — consulte [LICENSE](LICENSE).
