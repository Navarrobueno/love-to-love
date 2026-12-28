# Love to Love

O Love to Love transforma três fotos, uma dedicatória e a trilha sonora de um casal em uma página compartilhável. Um contador acompanha o tempo de namoro e um mapa mostra o céu do dia em que tudo começou.

## Como funciona

1. Crie uma conta, informe os nomes e as datas de nascimento e escolha o plano gratuito. O titular precisa ter 16 anos completos.
2. Escolha três fotos, uma cor, uma frase, uma playlist do Spotify e um link para a música favorita.
3. Busque a cidade do pedido. O sistema calcula o fuso daquela data e usa 21h se o horário ficar em branco.
4. Publique a página e compartilhe o link ou o QR Code. A edição mantém o mesmo endereço.

### Brindes

Quem recebe o link pode abrir a aba **Brindes** sem criar uma conta. A geração acontece no navegador.

| Brinde | Como usar |
| --- | --- |
| Foto do casal | Escolha uma das fotos para gerar um PNG de 1080 × 1350 px com a assinatura Love to Love. Compartilhe pelo sistema ou baixe o arquivo. |
| Pôster A4 | Imprima ou salve em PDF com a cor do casal, ilustrações, três fotos, frase e QR Code. |
| Calendário para chaveiro | Meça a área interna do chaveiro e ajuste a largura. A altura acompanha a proporção da imagem. O padrão é 35 × 49,5 mm. |

Para o chaveiro, escolha papel A4 na vertical e **escala de 100%**. Desative o ajuste à página e recorte pelas marcas. O coração indica o aniversário no ano atual. Em anos comuns, o aniversário de 29 de fevereiro aparece no dia 28.

## Instalação local

O front-end usa React e Vite. O servidor Express serve os arquivos compilados e acessa PostgreSQL pelo driver pg. Ambiente testado em Windows com Node.js 24.11.1, npm 11 e PostgreSQL 19.

```powershell
git clone https://github.com/Navarrobueno/love-to-love.git
cd love-to-love
npm ci
```

### Configuração do PostgreSQL

Para uma instalação nova no Windows, com PostgreSQL em 127.0.0.1 na porta 5432, execute no PowerShell da pasta do projeto.

```powershell
.\setup-db.ps1
```

Digite a senha do administrador postgres na janela local. O instalador cria o usuário love_app, o banco love_to_love e um arquivo .env com a credencial da aplicação. Os nomes precisam estar disponíveis. Se o .env já existir, o script não inicia a configuração.

Para configurar manualmente, crie um banco dedicado e um usuário com permissão para criar tabelas e esquemas. Copie [.env.example](.env.example) para .env e preencha as variáveis PGHOST, PGPORT, PGUSER, PGPASSWORD e PGDATABASE. Mantenha o arquivo .env privado.

### Executar

```powershell
npm run dev
```

Abra [localhost na porta 3001](http://localhost:3001). O servidor cria as tabelas na primeira inicialização. O comando compila o front-end uma vez. Após alterar a interface, execute npm run build e atualize a página. Para iniciar uma versão já compilada, use npm start.

## Testes

Use um banco de desenvolvimento. Os testes criam esquemas temporários e os removem ao terminar. Os dois testes de navegador precisam de Microsoft Edge instalado e do front-end compilado.

```powershell
npm test
npm run build
node check.mjs
node check-gifts.mjs
```

O primeiro comando verifica a API, a idade mínima, as cidades e o calendário. Os testes de navegador verificam o mapa, a navegação, o acesso sem login, a leitura do QR Code e o tamanho das impressões.

## Privacidade e hospedagem

- Qualquer pessoa com o link pode ver e baixar fotos e brindes. A página expõe primeiros nomes, data do namoro, frase, links musicais, horário e dados geográficos do mapa. Publique com o consentimento do casal.
- E-mail e datas de nascimento ficam fora da página pública. O servidor converte as fotos para WebP e remove os metadados EXIF.
- Sair da conta não desativa o link. A interface ainda não oferece revogação do link nem exclusão da conta.
- Use HTTPS, armazenamento persistente e backups privados na hospedagem. Defina COOKIE_SECURE=true, preserve o cabeçalho Host e revise os limites por IP se houver proxy.
- O QR Code usa o endereço aberto no navegador. Para compartilhamento externo, gere os arquivos pelo domínio definitivo. Evite registrar links pessoais completos nos logs.

## Dados e créditos

O mapa usa [Astronomy Engine](https://github.com/cosinekitty/astronomy) e dados de [D3-Celestial](https://github.com/ofrohn/d3-celestial), com o catálogo XHIP de Anderson e Francis (2012) e traçados baseados na IAU. Veja a [licença do catálogo](public/catalog-license.txt). Para regenerar src/catalog.json, execute `node catalog.cjs`. A projeção mostra estrelas de magnitude inferior a 5,6 acima do horizonte geométrico. O contador parte da meia-noite da data do namoro.

A busca local usa dados de [GeoNames](https://download.geonames.org/export/dump/) sob [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). O projeto seleciona campos, traduz países e ordena resultados. Para atualizar cities.json.gz, extraia cities500.txt e salve admin1CodesASCII.txt como regions.txt na mesma pasta. Execute `node build-cities.mjs caminho-da-pasta`.
