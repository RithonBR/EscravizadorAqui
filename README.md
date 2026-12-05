# ⛓️ EscravizadorAQUI

> Consulta pública à **Lista Suja do Trabalho Análogo à Escravidão** — dados abertos do Ministério do Trabalho e Emprego.

---

## Sobre o projeto

O **EscravizadorAQUI** é um site estático que lê os arquivos XLSX oficiais do [Cadastro de Empregadores](https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/areas-de-atuacao/combate-ao-trabalho-escravo-e-analogo-ao-de-escravo) (MTE) diretamente no navegador, sem backend, e os apresenta como uma lista filtrável com histórico de reincidência.

Todos os dados são públicos, divulgados pelo Governo Federal com base na **Lei de Acesso à Informação — Lei nº 12.527/2011**. Este site não produz, altera ou monetiza os dados — apenas os torna mais acessíveis à população.

---

## Funcionalidades

- **Dashboard interativo** com busca por nome, CPF/CNPJ, município e UF
- **Filtro por ano** de publicação da lista (2024, 2026...)
- **Histórico de reincidência** — cruzamento automático entre os anos disponíveis
- **Status por registro:**
  - 🔴 **Na Lista** — consta na lista mais recente
  - 🟡 **Reincidente** — aparece em múltiplas listas (incluindo a atual)
  - 🟢 **Saiu da Lista Atual** — constava em edições anteriores mas não na mais recente
- **Colunas ordenáveis** por empregador, UF, município, trabalhadores, ano fiscal, status
- **Paginação** de 50 registros por página
- **Responsivo** — funciona em mobile, tablet e desktop

---

## Screenshots

### Dashboard — visão geral (Saiu da Lista Atual)
![Dashboard com registros que saíram da lista atual](img/1.png)

### Reincidentes com histórico
![Tabela filtrada mostrando reincidentes com histórico em múltiplos anos](img/2.png)

### Na Lista — lista vigente
![Tabela mostrando registros ativos na lista mais recente](img/3.png)

---

## Como rodar localmente

O site usa `fetch()` para ler os arquivos XLSX, portanto **não funciona via `file://`** — precisa de um servidor HTTP local.

**VS Code (recomendado):**
```
Instale a extensão Live Server → botão "Go Live" na barra inferior
```

**Python:**
```bash
python -m http.server 8000
# acesse http://localhost:8000
```

---

## Estrutura do projeto

```
EscravizadorAqui/
├── index.html              # Dashboard principal
├── conscientizacao.html    # Página de conscientização
├── css/
│   ├── global.css          # Navbar, layout base, responsivo
│   ├── dashboard.css       # Tabela, filtros, paginação, status
│   └── conscientizacao.css # Cards da página informativa
├── js/
│   └── dashboard.js        # Leitura XLSX, filtros, ordenação, status
├── data/
│   ├── 2024/lista_suja_2024.xlsx
│   └── 2026/lista_suja_2026.xlsx
├── fonts/
│   ├── Inter_18pt-Bold.ttf
│   └── Inter_18pt-Regular.ttf
└── img/
    └── algemas.svg
```

---

## Adicionando uma nova lista

1. Coloque o arquivo XLSX em `data/<ano>/lista_suja_<ano>.xlsx`
2. Abra `js/dashboard.js` e adicione uma linha em `ANOS_CONFIG`:

```js
const ANOS_CONFIG = [
  { ano: 2024, label: '2024', arquivo: 'data/2024/lista_suja_2024.xlsx' },
  { ano: 2026, label: '2026', arquivo: 'data/2026/lista_suja_2026.xlsx' },
  { ano: 2027, label: '2027', arquivo: 'data/2027/lista_suja_2027.xlsx' }, // novo
];
```

O cruzamento de anos, histórico e status são recalculados automaticamente.

---

## Aviso legal

As informações exibidas são provenientes do **Cadastro de Empregadores** do Ministério do Trabalho e Emprego (MTE), divulgadas como dados abertos pelo Governo Federal. Este site não possui fins comerciais e não possui relação com o governo federal.

Fonte oficial: [gov.br/trabalho-e-emprego](https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/areas-de-atuacao/combate-ao-trabalho-escravo-e-analogo-ao-de-escravo)
