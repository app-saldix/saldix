# Saldix - Declaracao sugerida de seguranca de dados da Google Play

Este arquivo e um guia para preencher a secao "Seguranca dos dados" no Play Console. A decisao final deve ser conferida por quem vai publicar o app.

## Resumo recomendado

O app armazena dados financeiros localmente no dispositivo. O desenvolvedor nao coleta automaticamente receitas, despesas, contas, cartoes ou faturas.

O usuario pode enviar voluntariamente uma mensagem de suporte por e-mail. Nesse caso, o desenvolvedor recebe os dados escritos pelo proprio usuario no e-mail.

## Coleta de dados

Resposta conservadora recomendada: Sim, o app pode coletar dados somente quando o usuario envia suporte por e-mail.

Tipos de dados possivelmente coletados nesse caso:
- Informacoes pessoais: nome, e-mail.
- Mensagens: conteudo da mensagem de suporte.
- Informacoes do app/dispositivo: plataforma informada no corpo do e-mail, por exemplo Android.

Finalidade:
- Suporte ao app.
- Comunicacoes com o usuario.
- Diagnostico de erros relatados pelo usuario.

Coleta obrigatoria ou opcional:
- Opcional. O usuario so envia se quiser usar o suporte por e-mail.

Compartilhamento:
- O app nao vende dados.
- O envio de suporte usa o aplicativo de e-mail escolhido pelo usuario. O provedor de e-mail usado pelo usuario pode processar a mensagem conforme as proprias politicas.

Dados financeiros:
- Receitas, despesas, saldos, contas, cartoes, faturas, relatorios e backups ficam no dispositivo ou em arquivos que o usuario decide criar/exportar/restaurar.
- Esses dados nao sao enviados automaticamente ao desenvolvedor.

Seguranca:
- Dados financeiros armazenados localmente.
- Senha local opcional no app.
- Arquivos exportados e backups devem ser protegidos pelo usuario.

Exclusao de dados:
- Dados locais podem ser apagados pelo usuario no app ou removidos ao desinstalar o app.
- Dados enviados ao suporte por e-mail podem ter exclusao solicitada pelo contato suporte.saldix@gmail.com.

## Declaracao financeira

Selecionar que o app possui recursos financeiros, pois organiza receitas, despesas, contas, cartoes e faturas.

Informar que o app nao oferece:
- emprestimos;
- credito;
- investimentos;
- transacoes bancarias;
- pagamentos reais;
- criptomoedas;
- consultoria financeira personalizada.
