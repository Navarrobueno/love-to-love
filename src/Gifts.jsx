import React, { useEffect, useRef, useState } from 'react'
import { Check, Download, Printer, Share2 } from 'lucide-react'
import { anniversary } from './anniversary.mjs'
import './gifts.css'

// Converte o desenho em um Blob PNG e devolve uma promessa para o fluxo de geração.
function asPNG(canvas) {
  return new Promise((resolve, reject) => {
    // O callback recebe o arquivo pronto ou um valor nulo se a conversão falhar.
    canvas.toBlob(blob => {
      // Libera a área de desenho depois da conversão para reduzir o uso de memória em celulares.
      canvas.width = canvas.height = 0
      if (blob) resolve(blob)
      else reject(new Error('Falha ao gerar o PNG.'))
    }, 'image/png')
  })
}

// Define nomes de arquivo compatíveis com os três tipos de brinde.
const names = {
  photo: 'foto',
  print: 'poster',
  calendar: 'calendario',
}

// Seleciona a arte antes de abrir o diálogo, inclusive nos navegadores que imprimem logo após o clique.
function printGift(event) {
  const button = event.currentTarget
  const gallery = button.closest('.gifts')
  gallery.dataset.print = button.dataset.print
  // A impressão comum do navegador volta a usar o pôster ao fechar ou cancelar o diálogo.
  window.addEventListener('afterprint', () => { delete gallery.dataset.print }, { once: true })
  window.print()
}

// A largura máxima deixa pelo menos 15 mm de cada lado da folha A4 para as marcas de corte.
function Keychain({ width, setWidth }) {
  const valid = Number(width) >= 1 && Number(width) <= 180
  // A proporção do PNG é 1050 por 1485. Arredonda apenas o valor mostrado na tela.
  const height = (Number(width) * 1485 / 1050).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
  return <div className="keychain">
    <h3>Calendário para chaveiro</h3>
    <label>Largura (mm)
      <input className="st-input" name="keychainWidth" type="number" inputMode="decimal"
        min="1" max="180" step="any" required value={width} aria-invalid={!valid}
        aria-describedby="keychain-size" onChange={event => setWidth(event.target.value)} />
    </label>
    <output className="st-small" id="keychain-size">
      {valid ? 'Altura proporcional de ' + height + ' mm' : 'Informe uma largura entre 1 e 180 mm.'}
    </output>
    <p className="st-small">Meça a área interna do chaveiro. Imprima em A4 na vertical, em tamanho real (100%), sem ajustar à página. Recorte pelas marcas.</p>
    <button type="button" className="st-btn st-light" data-print="calendar" disabled={!valid} onClick={printGift}>
      <Printer size={18} /> Imprimir chaveiro
    </button>
  </div>
}

// Controla a geração, a prévia e as ações de um brinde de forma independente dos demais.
function GiftCard({ type, page, index, title, children, printControls }) {
  // Mantém a URL local para a prévia e o Blob para compartilhar o mesmo arquivo.
  const [asset, setAsset] = useState(null)
  // A falha permite repetir apenas este cartão. Cada nova tentativa reinicia o efeito.
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  // Libera os botões depois que o navegador carrega a imagem da prévia.
  const [ready, setReady] = useState(false)
  // Informa quando o compartilhamento precisou recorrer ao download.
  const [message, setMessage] = useState('')
  // Reutiliza o link de download do cartão quando o aparelho não compartilha arquivos.
  const download = useRef(null)
  const filename = 'love-to-love-' + names[type] + '.png'

  // Gera uma nova arte para o tipo, página, foto ou tentativa atual.
  useEffect(() => {
    let active = true
    let url
    // Carrega o módulo de desenho sob demanda e ignora resultados de solicitações já substituídas.
    async function prepare() {
      try {
        const { renderGift } = await import('./giftFiles')
        if (!active) return
        const canvas = await renderGift(type, page, index)
        if (!active) return
        const blob = await asPNG(canvas)
        if (!active) return
        // A URL temporária permite que a prévia e o link de download usem o PNG sem enviá-lo ao servidor.
        url = URL.createObjectURL(blob)
        setAsset({ url, blob })
      } catch {
        if (active) setFailed(true)
      }
    }
    prepare()
    // Ao trocar a imagem ou desmontar o cartão, invalida a geração pendente e libera a URL local.
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [type, page, index, attempt])

  // Tenta abrir o compartilhamento nativo no clique do usuário. Se faltar suporte, baixa o PNG.
  async function share() {
    setMessage('')
    try {
      if (navigator.share && navigator.canShare) {
        // Entrega ao sistema um arquivo PNG nomeado e confere se a plataforma aceita esse formato.
        const files = [new File([asset.blob], filename, { type: 'image/png' })]
        if (navigator.canShare({ files })) {
          await navigator.share({ files })
          return
        }
      }
    } catch (error) {
      // Respeita o cancelamento da janela de compartilhamento sem iniciar um download.
      if (error.name === 'AbortError') return
    }
    download.current?.click()
    setMessage('Compartilhamento direto indisponível. Abra o PNG baixado para publicar a foto.')
  }

  return <article className={'gift-card gift-' + type}>
    <div className="gift-preview">
      {/* Exibe o erro ou a prévia. Os eventos da imagem indicam se o arquivo ficou pronto para uso. */}
      {failed ? <div>
        <p role="alert">Não foi possível criar este brinde.</p>
        <button className="st-text" onClick={() => {
          // Descarta a prévia anterior e incrementa o contador que dispara a nova geração.
          setFailed(false)
          setAsset(null)
          setAttempt(n => n + 1)
        }}>Tentar novamente</button>
      </div> : asset ?
        <img src={asset.url} alt={'Prévia de ' + title} onLoad={() => setReady(true)} onError={() => setFailed(true)} /> :
        <span role="status">Criando {title.toLowerCase()}…</span>}
    </div>
    <h2>{title}</h2>
    <p className="st-small">{children}</p>
    {ready && <div className="gift-actions">
      {type === 'photo' && <button className="st-btn" onClick={share}>
        <Share2 size={17} /> Compartilhar foto
      </button>}
      {/* O CSS de impressão isola o pôster em A4. Os demais brindes usam um link para o PNG. */}
      {type === 'print' ?
        <button className="st-btn" data-print="print" onClick={printGift}>
          <Printer size={18} /> Imprimir A4
        </button> :
        <a href={asset.url} download={filename} ref={download}
          aria-label={'Baixar ' + title.toLowerCase() + ' em PNG'}
          className={type === 'photo' ? 'st-text' : 'st-btn'}>
          <Download size={18} /> Baixar PNG
        </a>}
      {printControls}
      {message && <p className="st-small" role="status">{message}</p>}
    </div>}
  </article>
}

// Monta a mesma galeria de brindes para o painel autenticado e para a página pública.
export default function Gifts({ page }) {
  // A miniatura selecionada determina a foto do retrato e do calendário.
  const [index, setIndex] = useState(0)
  // Mantém a medida em milímetros ao trocar a foto e deixa a resolução do PNG intacta.
  const [width, setWidth] = useState('35')
  // Usa o ano local do visitante e informa o ajuste de 29 de fevereiro em anos comuns.
  const year = new Date().getFullYear()
  const adjusted = page.startDate.endsWith('02-29') && anniversary(page.startDate, year).day === 28
  return <div className="gifts st-center st-stack" style={{ '--keychain-width': Number(width) + 'mm' }}>
    <div>
      <h1>Brindes para vocês</h1>
      <p>Escolha a imagem para a foto e o calendário. O pôster usa as três fotos.</p>
    </div>
    <div className="gift-options" role="group" aria-label="Escolher foto dos brindes">
      {/* Cada botão seleciona uma foto e comunica o estado da escolha ao leitor de tela. */}
      {page.photos.map((url, i) => <button key={url} aria-pressed={index === i} onClick={() => setIndex(i)}
        aria-label={'Usar foto ' + (i + 1)}>
        <img src={url} alt="" />
        {index === i && <Check size={19} strokeWidth={3} />}
      </button>)}
    </div>
    <div className="gift-grid">
      {/* As chaves incluem o índice para recriar só o retrato e o calendário. O pôster sempre usa as três fotos. */}
      <GiftCard type="photo" title="Foto do casal" page={page} index={index} key={'photo' + index}>
        Retrato 4∶5 com a assinatura Love to Love, pronto para as redes sociais.
      </GiftCard>
      <GiftCard type="print" title="Pôster do casal" page={page} index={0}>
        Três fotos e um QR Code para sua página. Use papel A4 na vertical ou salve em PDF.
      </GiftCard>
      <GiftCard type="calendar" title="Mini calendário" page={page} index={index} key={'calendar' + index}
        printControls={<Keychain width={width} setWidth={setWidth} />}>
        Aniversário de namoro em destaque no calendário de {year}.
        {adjusted && ' Neste ano, marcamos 28/02 porque fevereiro tem 28 dias.'}
      </GiftCard>
    </div>
    <section className="gift-help">
      <h2>Como publicar a foto</h2>
      <p>No celular, toque em <strong>Compartilhar foto</strong> e escolha um aplicativo. Se ele não aparecer, use <strong>Baixar PNG</strong> e salve a imagem na galeria.</p>
      <p><strong>Instagram</strong> · Toque em +, escolha Publicação e selecione a foto na galeria.</p>
      <p><strong>Facebook</strong> · Crie uma publicação, escolha Foto/vídeo e adicione a imagem.</p>
      <p><strong>Outros aplicativos</strong> · Anexe o PNG da galeria ou da pasta Downloads.</p>
      <p>Antes de publicar, confira quem poderá ver a foto e combine com seu amor.</p>
    </section>
  </div>
}
