# Carimbos e assinaturas nos contratos

A demonstração usa uma escola e uma matrícula fictícias. Os certificados foram gerados para o teste e validados localmente com âncoras temporárias. A integração externa com o GOV.BR não foi acionada.

| Etapa | Primeira página | Última página |
| --- | --- | --- |
| Prévia do editor | [Espaço manual e identificação da escola](previa-1.png) | [Campo para o GOV.BR](previa-2.png) |
| Emissão com A1 da escola | [Carimbo repetido](a1-1.png) | [Campo assinado e aviso financeiro](a1-2.png) |

## Como conferir

1. Em um contrato editável, insira o espaço para assinatura manual no corpo do texto e o campo GOV.BR após uma quebra de página. Para um Word mantido no formato original, crie primeiro uma cópia editável.
2. Selecione o carimbo A1 no rodapé de todas as páginas. Abra a prévia e confira os espaços reservados. A prévia não emite o documento nem aplica o certificado.
3. Em um ambiente de teste com o certificado da mantenedora habilitado, emita o contrato com a escola assinando primeiro. Confira o nome e o CNPJ da mantenedora, quando cadastrado, e o carimbo nas duas páginas. O leitor de PDF deve mostrar uma única assinatura institucional, que cobre o arquivo inteiro.
4. Repita com o carimbo somente na última página ou no ponto de inserção. A folha adicional de assinaturas só é necessária quando o modelo não reserva os dois lugares.

Quando o responsável assina primeiro, o sistema preserva as páginas já assinadas. Na opção de repetição, as páginas anteriores conservam a referência institucional e a aparência do A1 é aplicada no campo da última página. Os espaços manuais e GOV.BR indicam onde assinar e não confirmam a assinatura do responsável.

## Teste automatizado

Execute `cd backend && python -m pytest tests/test_contract_marks.py -q`. A suíte confere a posição dos campos, a rejeição de marcadores inválidos, as duas ordens de assinatura, a integridade do PDF e a reemissão idempotente.
