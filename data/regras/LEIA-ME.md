# Regras com vigência

As regras da pré-crítica (lei, destino e padrões do produto) são **dado**, e não código (regra 12 do `CLAUDE.md`). Cada arquivo `*.json` desta pasta é uma lista de regras, carregada com `make regras`. O `make dev` também carrega.

## Formato

```json
[
  {
    "codigo": "paciente.cpf_ausente",
    "versao": 1,
    "contexto": "finalizar_atendimento",
    "nivel": "destino",
    "severidade": "aviso",
    "destino": null,
    "vigenteDe": "2026-01-01",
    "vigenteAte": null,
    "condicao": { "campo": "paciente.cpf", "vazio": true },
    "mensagem": "Paciente sem CPF no cadastro",
    "correcao": "Peça o CPF na recepção"
  }
]
```

| Campo | O que é |
| --- | --- |
| `codigo` | Identificador estável da regra, em minúsculas. As versões de uma regra compartilham o código |
| `versao` | Começa em 1. **Uma versão carregada não muda.** Para mudar a regra, crie a versão seguinte e informe o `vigenteAte` da anterior |
| `contexto` | Onde a regra é avaliada: `finalizar_atendimento`, `emitir_documento` ou `enviar_tiss` |
| `nivel` | `lei` (trava, ninguém desliga), `destino` (avisa ao finalizar, ninguém desliga), `padrao` (ligada até o gestor desligar) ou `opcional` (desligada até o gestor ligar). Veja a D4, a D26 e a #89 |
| `severidade` | `trava` ou `aviso`. A lei sempre trava; o destino, o padrão e o opcional sempre avisam (D26, D31) |
| `destino` | `LEDI`, `TISS`... quando a regra só vale para um destino; `null` vale para todos |
| `vigenteDe` / `vigenteAte` | Período em que a versão vale. O `vigenteAte` é inclusivo. Duas versões do mesmo código não podem valer no mesmo dia |
| `condicao` | Quando a regra **dispara**. Use `campo` com um operador (`vazio`, `igual`, `diferente`, `em`, `maior`, `menor`), combinados por `todas`, `alguma` e `nao` |
| `mensagem` / `correcao` | O que o profissional lê, **em linguagem clínica**, sem valor em dinheiro e sem código de indicador (princípio 2). A carga recusa a regra se não estiver assim |

Os campos disponíveis em cada contexto estão no serviço que avalia esse contexto. A regra é avaliada pela **data do fato**, e não pela data de hoje (D10).
