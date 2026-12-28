# Executa o instalador na pasta do projeto para que o Node encontre o script e grave o .env no local esperado.
Set-Location -LiteralPath $PSScriptRoot
$Host.UI.RawUI.WindowTitle = 'Love to Love - PostgreSQL 19'
# Envia a senha ao processo Node em UTF-8 sem incluir uma marca de ordem de bytes.
$OutputEncoding = New-Object System.Text.UTF8Encoding($false)
# Só pede a senha se a configuração local ainda não existir.
while (-not (Test-Path .env)) {
  # Oculta os caracteres digitados no terminal e mantém a entrada em uma SecureString.
  $secret = Read-Host 'Digite a senha de postgres definida na instalacao e pressione Enter' -AsSecureString
  # O objeto PSCredential permite extrair o texto da senha para a entrada padrão do instalador.
  $credential = New-Object System.Management.Automation.PSCredential('postgres', $secret)
  # Envia a senha em texto pelo fluxo de entrada do Node, fora dos argumentos da linha de comando.
  $credential.GetNetworkCredential().Password | node .\setup-db.mjs
  # Libera a SecureString após o retorno do processo Node.
  $secret.Dispose()
  # Interrompe o laço no sucesso e oferece outra tentativa caso o instalador sinalize erro.
  if ($LASTEXITCODE -eq 0) { break }
  if ((Read-Host 'Falha. Tentar novamente? (s/n)') -ne 's') { exit 1 }
}
# Mantém a janela aberta por dois segundos para permitir a leitura da mensagem final.
Start-Sleep -Seconds 2
