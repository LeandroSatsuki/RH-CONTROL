# Nexo

Sistema de controle de custos e pessoas com operação multiempresa, histórico por competência e acesso em rede local.

## Versão de produção

Esta release disponibiliza o cliente `1.3.3` com o servidor `1.3.2`, em uma arquitetura cliente-servidor:

- **Servidor principal:** FastAPI, PostgreSQL, migrations, backup e API compartilhada.
- **Estações clientes:** aplicativo Windows Electron com frontend React.
- **Rede:** os clientes acessam o servidor pela porta TCP `8000` na rede privada.
- **Persistência:** os dados oficiais ficam somente no PostgreSQL do servidor.
- **Modo local/demo:** desativado na build de produção para impedir bases divergentes entre computadores.

O computador principal deve permanecer ligado durante o uso e ter IP fixo ou reserva de IP no roteador. A API não deve ser exposta diretamente à internet.

## Funcionalidades

- autenticação por usuário e senha, com perfis Administrador e Consultor;
- multiempresas, empresa principal, ativação/inativação e consulta pública de CNPJ;
- colaboradores por empresa, CPF/CNPJ validado, matrícula automática, endereço, contato, PIX e dados bancários;
- cargos/funções, modalidades e Centros de Resultado globais, com exclusão protegida quando houver vínculos;
- histórico salarial e movimentações auditáveis;
- férias consultivas manuais, períodos e saldo em dias, avisos não bloqueantes, histórico e relatórios;
- contratos MEI com ações pendentes, edição antes da assinatura, anexo, renovação, download, auditoria e alertas;
- lançamentos mensais de MEI, cesta básica e premiação, com elegibilidade, rascunho recuperável, confirmação e integração ao Custo/Folha;
- benefícios mensais, distribuição individual ou em lote e dependentes de plano de saúde;
- custo/folha por competência, CR e modalidade, com encargos e provisões configuráveis;
- fechamento mensal e bloqueios de pendências;
- indicadores alimentados por competências fechadas;
- relatórios operacionais e financeiros;
- Relatório Maker com modelos persistidos e filtros por competência;
- auditoria, alertas e configurações administrativas;
- backup integral agendado, validação, download e restauração;
- atualização do cliente pelo GitHub Releases e atualização segura do servidor com backup obrigatório.

## Instalação Windows

Os artefatos finais ficam em `entregas/`:

- `Nexo-Servidor-Setup-1.3.2.exe` para primeira instalação;
- `Nexo-Servidor-Atualizador-1.3.2.exe` para servidor já instalado;
- `Nexo-Cliente-Setup-1.3.3.exe` para instalação manual do cliente.

### Computador principal

1. Execute `Nexo-Servidor-Setup-1.3.2.exe` como Administrador na primeira instalação.
2. Informe uma senha para o PostgreSQL e uma senha inicial para o usuário `admin`.
3. Aguarde a confirmação de que banco, migrations, seed, API, firewall e backup foram configurados.
4. Execute também `Nexo-Cliente-Setup-1.3.3.exe` para usar o Nexo no computador principal.
5. Clique duas vezes no atalho de diagnóstico; ele solicitará permissão de Administrador:

```text
C:\Nexo\scripts\server-status.bat
```

O resultado deve mostrar `PostgreSQL 5432: True`, `API 8000: True` e `Saude da API: ok`.

### Outros computadores

1. Instale somente `Nexo-Cliente-Setup-1.3.3.exe`.
2. Na primeira abertura, informe o endereço privado mostrado pelo diagnóstico, por exemplo `http://192.168.0.10:8000`.
3. Entre com o usuário criado pelo Administrador.

`127.0.0.1` funciona apenas no próprio computador do servidor.

## Credencial inicial

- Usuário: `admin`
- Senha: definida durante a instalação do servidor

Troque e proteja essa senha após o primeiro acesso. A opção de lembrar senha usa a criptografia segura do Windows no aplicativo desktop; no navegador, apenas o nome do usuário é lembrado.

## Backup e recuperação

O instalador registra a tarefa `Nexo Backup Diario`, executada às `02:00`. Os arquivos ficam, por padrão, em `C:\Nexo\backups` e são gerados no formato customizado do PostgreSQL.

Criar um backup imediato:

```powershell
powershell -ExecutionPolicy Bypass -File C:\Nexo\scripts\server-backup.ps1
```

Restaurar um backup, com o PowerShell aberto como Administrador:

```powershell
powershell -ExecutionPolicy Bypass -File C:\Nexo\scripts\server-restore.ps1 -BackupFile "C:\Nexo\backups\nexo_AAAAMMDD_HHMMSS.dump"
```

O processo valida o arquivo e cria um backup de segurança antes da restauração. O backup contém todas as empresas e seus vínculos, usuários, colaboradores, históricos, benefícios, contratos, movimentos, competências, configurações, auditoria, faturamento e modelos de relatório.

Boas práticas:

1. Copie periodicamente os `.dump` para mídia externa ou armazenamento corporativo protegido.
2. Mantenha ao menos uma cópia fora do computador principal.
3. Teste a restauração trimestralmente em ambiente controlado.
4. Não renomeie arquivos `.partial`; eles representam backups incompletos.

## Atualizações

No cliente Windows que oferece **Ajustes do sistema → Geral → Servidor local**, administradores podem clicar em **Atualizar servidor** na própria máquina da API. A ação consulta as releases oficiais, só aceita um pacote de servidor mais recente com integridade verificável e abre o assistente do Windows. O backup continua obrigatório. Se a API estiver indisponível ou o cliente estiver em outra máquina, use o atualizador avulso no servidor. Agende uma janela sem lançamentos e confirme a versão da API antes de atualizar as estações.

Na versão **1.3.2**, execute primeiro o `Nexo-Servidor-Atualizador-1.3.2.exe` no Windows onde a API está instalada. O assistente solicita elevação, faz backup, aplica a atualização e verifica o serviço. Não desinstale o Nexo nem o PostgreSQL. Após concluir, confira a API com `C:\Nexo\scripts\server-status.bat` e deixe os clientes atualizarem pelo aplicativo. Não há nova migração de esquema nesta versão.

Na versão anterior, o cliente **1.3.1** trouxe a revisão visual sem exigir atualização do servidor.

O cliente Electron consulta versões publicadas em GitHub Releases, baixa a nova versão em segundo plano e oferece a reinicialização. Se o usuário escolher “Depois”, a versão baixada será aplicada quando o Nexo for fechado. A versão `1.3.0` inclui diárias, adicionais e edição múltipla e exige a aplicação do atualizador do servidor correspondente **antes de atualizar os clientes**.

Em um servidor já instalado, execute `Nexo-Servidor-Atualizador-1.3.0.exe` como Administrador. Esse entregável não faz instalação inicial: ele exige `C:\Nexo\.env`, cria e valida o backup, atualiza os arquivos, aplica migrations e só conclui depois que a API responder pela tarefa automática. Use `Nexo-Servidor-Setup-1.3.0.exe` apenas para uma máquina sem servidor ou para reparo assistido.

Antes de qualquer migration, `server-update.ps1` cria e valida um backup integral. Se isso falhar, a atualização é interrompida antes de modificar o banco.

Nunca desinstale PostgreSQL nem apague `C:\Nexo` para atualizar.

## Diagnóstico

```text
C:\Nexo\scripts\server-status.bat
```

O atalho mantém a janela aberta para leitura. Use-o antes/depois de atualizar ou quando algum cliente não conseguir conectar; não é necessário executá-lo diariamente.

O diagnóstico informa:

- estado da tarefa da API;
- porta e processo da API;
- conexão PostgreSQL;
- resposta dos endpoints de saúde e setup;
- tarefa e último arquivo de backup;
- endereços privados para configurar os clientes;
- logs recentes em `C:\Nexo\logs`.

## Desenvolvimento

Pré-requisitos: Python 3.12+, Node.js 20+ e PostgreSQL 16+ ou Docker Desktop.

```powershell
.\scripts\dev-start.ps1
```

Comandos separados:

```powershell
.\scripts\dev-db.ps1
.\scripts\dev-seed.ps1

cd backend
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check .

cd ..\frontend
npm.cmd test -- --run
npm.cmd run build
```

URLs locais:

- Frontend: `http://127.0.0.1:5173`
- API: `http://127.0.0.1:8000`
- Saúde: `http://127.0.0.1:8000/health`
- OpenAPI: `http://127.0.0.1:8000/docs`

## Empacotamento

### Benefícios diários e edição múltipla — versão 1.3.0

Em Colaboradores, informe diárias opcionais de VT e alimentação. Em Lançamentos, confira o total: dias × (diária + adicional diário) + adicional total. Para edição múltipla, selecione colaboradores da mesma empresa e revise os campos marcados antes de aplicar.

O servidor requer a migração `20261218_0026`, que mantém os valores históricos. Valide o backup e atualize o servidor antes dos clientes.

### Compatibilidade e salvamento de lançamentos — versão 1.2.4

A tela verifica se a API suporta a correção de lotes confirmados antes de liberar
os campos. Servidores antigos ou incompatíveis recebem uma orientação explícita
para atualizar o servidor conectado; atualizar apenas o cliente não resolve.
Alterações ainda não salvas são identificadas como prévia, sem falsa indicação de
sucesso. Uma recusa mantém os valores digitados na tela para conferência.

O endpoint `/health` informa versão e capacidade de edição. O atualizador exige
que a API iniciada corresponda à versão do pacote e declare essa capacidade,
além de validar saúde e setup. O diagnóstico mostra a versão em execução e avisa
quando ela difere dos arquivos instalados. Os testes cobrem edição, salvamento e
reabertura dos seis tipos de lançamento, além da rejeição de APIs incompatíveis
pelo atualizador (sem executar instalação ou alterar tarefas durante os testes).

Sem novas dependências ou migrations. Atualize primeiro o servidor Windows,
valide `server-status.bat` e depois atualize os clientes. A migração Linux não faz
parte desta release.

### Inativação de MEI e contratos vigentes — versão 1.2.3

Ao inativar um MEI com contrato assinado vigente, um popup lista os contratos e
permite voltar, inativar mantendo o contrato ou inativar e rescindir. A decisão é
obrigatória também na API: chamadas sem confirmação não inativam silenciosamente.

Para rescindir, informe a data dentro da vigência e anexe o distrato (PDF, PNG ou
JPEG, até 10 MB). A competência da rescisão precisa estar aberta. A inativação e
o distrato são gravados juntos, com auditoria, sem apagar o contrato original,
seus documentos ou os custos já lançados. Reativar o cadastro não reativa o contrato.

Sem novas dependências ou migrations. Atualize primeiro o servidor Windows,
valide `server-status.bat` e depois atualize os clientes. A migração Linux não faz
parte desta release.

### Correção de lançamentos confirmados — versão 1.2.2

Freelancer, MEI, cesta básica, premiação, ajuda de custo e hospedagem podem ser
corrigidos mesmo depois de confirmados. As correções substituem os valores
anteriores no Custo/Folha, sem duplicidade, e ficam registradas na auditoria.
O fechamento da competência bloqueia a edição; reabrir o mês em Fechamento libera
as correções novamente. Permissões, validações e proteção contra alterações
concorrentes ou sobrescrita de ajustes externos continuam vigentes.

A tela também permite importar correções MEI/Freelancer em lotes confirmados e
mostra o bloqueio quando o mês está fechado. Valores zerados não ocultam os
colaboradores elegíveis. Lançamentos antigos de freelancer preservam o campo
financeiro original, sem conversão automática do histórico.

Sem novas dependências ou migrations. Atualize primeiro o servidor Windows e
valide `server-status.bat`; depois atualize os clientes. Migração Linux excluída.

### Correções de contratos e lançamentos — versão 1.2.1

- Contratos com prazo inicial de seis meses, ajustável, e apresentação dos estados
  “Finalizado” (renovado) e “Finalizado / não renovado”.
- Valores digitados nos lançamentos preservados durante salvamentos; correção de
  leitura monetária e proteção contra alterações concorrentes.
- Correção de lotes MEI já confirmados, com auditoria e sem duplicar custos;
  competências fechadas continuam bloqueadas.
- Cesta básica com aplicação de valor fixo por colaborador.
- Freelancer extra para qualquer modalidade, inclusive CLT: compõe o custo uma
  única vez, sem encargos sobre esse extra e sem alterar o salário contratual.
  Lançamentos históricos permanecem preservados.

Não há novas dependências nem migrations de banco nesta versão. A migração do
servidor para Linux não faz parte desta release. Atualize primeiro o servidor em
uma janela sem lançamentos e valide `server-status.bat`; depois atualize os clientes.

### Módulo de férias consultivas — versão 1.2.0

Disponível no menu **Férias consultivas**, com fichas manuais por empresa. Não importa
colaboradores ou movimentações e não altera folha, custos, ponto ou notificações.
Administradores mantêm as fichas; Consultores podem consultar e executar relatórios.

1. Selecione uma empresa e crie uma **Nova ficha manual**, informando nome, referência
   opcional e admissão. “Todas as empresas” permite consulta consolidada.
2. Em **Consultar → Novo lançamento**, registre férias individuais, coletivas,
   afastamentos ou faltas. Nas férias individuais, selecione o período aquisitivo;
   nos afastamentos, informe explicitamente o efeito sobre a aquisição.
3. Use **Simular períodos e avisos** para consultar o saldo na data inicial.
   Avisos de saldo insuficiente, conflitos, concessão, venda e fracionamento não
   bloqueiam o salvamento. Datas invertidas ou campos inválidos precisam ser corrigidos.
4. Consulte os períodos, edite lançamentos ou cancele registros incorretos.
   Cancelamentos preservam os dados no histórico; cada alteração guarda os estados
   anterior e posterior, seus períodos, avisos, autor e revisão. Edições concorrentes
   retornam conflito em vez de sobrescrever os dados de outra máquina.
5. Execute os relatórios sob demanda: mapa, aquisitivos, concessivos, vencidas e
   avos/saldo insuficientes. A exportação Excel contém a página exibida (até 100 linhas).
   O histórico individual também é carregado sob demanda, em páginas de 20 alterações.

Regras simplificadas da especificação: 2,5 dias por mês completo de aniversário,
sem arredondamento de frações; datas dos lançamentos são inclusivas; suspensões
adiam os marcos pelos dias corridos únicos, sem duplicar sobreposições. Reinício e
perda entram em vigor **no dia seguinte ao término informado**, conforme confirmado.
Coletivas só reiniciam o primeiro período quando o saldo disponível é insuficiente.
Faltas não reduzem o saldo. Reservas futuras e dias vendidos entram no saldo disponível;
uma reserva futura não apaga férias já vencidas. O aviso de fracionamento usa como
referência o [art. 134 da CLT](https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm),
sem substituir análise trabalhista nem automatizar enquadramentos de afastamentos.

A migração `20261014_0025` cria apenas `vacation_dossiers`, `vacation_events` e
`vacation_history`, sem reescrever tabelas anteriores. Para homologar, aplique
`python -m alembic upgrade head` **somente no banco de desenvolvimento configurado**
e execute backend e frontend normalmente. Não requer novas dependências.
Para disponibilizar em produção, atualize primeiro o servidor e depois os clientes,
usando o atualizador com backup obrigatório. A atualização reinicia a API: reserve
uma breve janela sem usuários lançando dados. Valide `server-status.bat` ao concluir.
Os instaladores 1.1.0 já existentes não contêm este módulo.

Validação da 1.2.0: 35 testes de backend e 28 de frontend aprovados; lint e build
verificados; migração aditiva testada em PostgreSQL 16; backup/restauração em base
isolada preservando 22 tabelas e 21 registros fictícios, incluindo o histórico de férias.

### Comandos de empacotamento

Os exemplos abaixo usam a versão 1.3.0. Não substitua os artefatos de versões anteriores.

```powershell
cd frontend
npm.cmd run desktop:build

cd ..
.\scripts\build-server-package.ps1 -Version 1.3.0
.\scripts\build-separated-installers.ps1 -Version 1.3.0
```

Antes da entrega, valide hashes e tamanhos:

```powershell
Get-FileHash .\entregas\Nexo-Servidor-Setup-1.3.0.exe -Algorithm SHA256
Get-FileHash .\entregas\Nexo-Servidor-Atualizador-1.3.0.exe -Algorithm SHA256
Get-FileHash .\entregas\Nexo-Cliente-Setup-1.3.0.exe -Algorithm SHA256
```

## Estrutura

```text
backend/        FastAPI, SQLAlchemy, Alembic, serviços e testes
frontend/       React, Vite, Electron e testes do modo de dados
installer/      definição NSIS do instalador do servidor
scripts/        desenvolvimento, instalação, atualização e recuperação
deploy/         instruções operacionais do servidor
entregas/       artefatos gerados, não versionados como fonte
```

## Segurança

- senhas são armazenadas por hash Argon2 no servidor;
- tokens JWT expiram conforme a configuração da API;
- rotas administrativas exigem perfil Administrador;
- segredos ficam em `.env`, que não deve ser versionado;
- senha lembrada no desktop é protegida pelo cofre criptográfico do Windows;
- CORS é restrito às origens configuradas;
- a porta `8000` é liberada apenas nos perfis de rede Domain/Private;
- backups contêm dados pessoais e devem ter acesso restrito;
- para acesso externo, use VPN ou proxy HTTPS administrado. Não publique a porta `8000` na internet.

## Estado de validação 1.0.0

- testes automatizados do backend e frontend aprovados;
- lint e build de produção aprovados;
- migrations aplicadas em PostgreSQL 16;
- backup real criado e validado com `pg_restore --list`;
- restauração real executada com contagens de todas as tabelas preservadas;
- ausência da API não ativa armazenamento local silenciosamente na produção;
- atualização do servidor protegida por backup obrigatório.

Consulte [deploy/SERVIDOR.md](deploy/SERVIDOR.md) para a operação técnica do computador principal.
