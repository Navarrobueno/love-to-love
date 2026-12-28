import React, { useEffect, useRef, useState } from 'react'
import { ArrowRight, Camera, Check, Copy, Download, ExternalLink, Gift, Link2, LogOut, Pencil, Stars } from 'lucide-react'
import { QRCodeCanvas } from 'qrcode.react'
import Gifts from './Gifts'
import { latestBirthDate } from './age.mjs'
import './studio.css'

// Traduz erros de comunicação e de leitura de JSON e preserva as mensagens de validação da API.
function errorMessage(error) {
  if (error.name === 'TimeoutError') return 'O servidor demorou para responder. Tente novamente.'
  if (error instanceof TypeError) return 'Falha na conexão. Verifique a internet e tente novamente.'
  if (error instanceof SyntaxError) return 'Resposta inválida do servidor. Tente novamente.'
  return error.message
}

// Centraliza as chamadas do painel e confere os campos necessários para avançar de tela.
async function api(path, method = 'GET', data) {
  // Nos envios com fotos, o navegador define o delimitador do formulário multipart.
  const json = data && !(data instanceof FormData)
  const response = await fetch('/api/' + path, {
    method, headers: json ? { 'Content-Type': 'application/json' } : {},
    body: json ? JSON.stringify(data) : data,
    // O envio das fotos aceita até três minutos. As demais operações têm limite de 30 segundos.
    signal: AbortSignal.timeout(path === 'page' ? 180000 : 30000),
  })
  // Somente a consulta de sessão trata 401 como visitante. No login, a mensagem precisa chegar ao formulário.
  if (response.status === 401 && path === 'me') return { user: null }
  if (response.status === 204 && path === 'logout') return
  if (response.status >= 500) {
    throw new Error('Serviço temporariamente indisponível. Tente novamente em alguns instantes.')
  }
  const result = await response.json()
  if (!response.ok) throw new Error(result?.error || 'Algo deu errado. Tente novamente.')
  if ((path === 'page' && !result?.page?.slug) ||
      (path === 'me' && result?.user === undefined) ||
      (['register', 'login'].includes(path) && !result?.user)) {
    throw new SyntaxError()
  }
  return result
}

// Associa o rótulo ao campo. A propriedade required pode ser desativada nos campos opcionais.
function Field({ label, ...props }) {
  return <label className="st-field">{label}<input className="st-input" required {...props} /></label>
}

// Mostra o erro junto ao botão e desabilita novos envios durante a operação.
function Submit({ busy, error, children }) {
  return <>
    {error && <p className="st-error" role="alert">{error}</p>}
    <button className="st-btn" disabled={busy} type="submit">
      {busy ? 'Aguarde…' : children} <ArrowRight size={19} />
    </button>
  </>
}

// Destaca as etapas já alcançadas no fluxo de cadastro, plano e personalização.
function Step({ number }) {
  return <div className="st-step">
    <span>Etapa {number} de 3</span>
    {[1,2,3].map(i => <i key={i} className={i <= number ? 'done' : ''} />)}
  </div>
}

// Compartilha o formulário de acesso e cadastro. As informações do casal aparecem apenas no cadastro.
function Account({ login, submit, ...status }) {
  // Usa a data do dispositivo para o limite de idade e ajusta o fuso antes de extrair o dia civil.
  const now = new Date()
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  return <form className="st-stack" onSubmit={e => {
    e.preventDefault()
    // Converte os campos de texto e datas em um objeto para a API e só abre o painel após autenticar.
    const data = Object.fromEntries(new FormData(e.currentTarget))
    submit(async () => {
      await api(login ? 'login' : 'register', 'POST', data)
      location.replace('/painel')
    })
  }}>
    {!login && <Step number={1} />}
    <h1>{login ? 'Entrar na sua conta' : 'A história de vocês'}</h1>
    {!login && <div className="st-pair">
      <Field name="name" label="Seu nome completo" autoComplete="name" maxLength={120} />
      {/* Explica a idade mínima quando a data excede o limite e limpa o aviso ao editar o campo. */}
      <Field name="birthDate" label="Seu nascimento (mínimo de 16 anos)" type="date"
        min="1900-01-01" max={latestBirthDate(now)} autoComplete="bday"
        onInvalid={e => {
          if (e.target.validity.rangeOverflow) e.target.setCustomValidity('Você precisa ter pelo menos 16 anos para criar uma conta.')
        }}
        onInput={e => e.target.setCustomValidity('')} />
      <Field name="partnerName" label="Nome de quem você ama" maxLength={120} />
      <Field name="partnerBirthDate" label="Nascimento dessa pessoa" type="date" min="1900-01-01" max={today} />
    </div>}
    {!login && <Field name="startDate" label="Quando começou o namoro?" type="date" min="1900-01-01" max={today} />}
    <div className={login ? 'st-stack' : 'st-pair'}>
      <Field name="email" label="Seu e-mail" type="email" autoComplete="email" maxLength={254} />
      <Field name="password" label={login ? 'Senha' : 'Crie uma senha'} type="password"
        autoComplete={login ? 'current-password' : 'new-password'} maxLength={128} minLength={login ? 1 : 8}
        placeholder={login ? '' : 'Mínimo de 8 caracteres'} />
    </div>
    {!login && <p className="st-small">Seu e-mail e as datas de nascimento ficam privados.</p>}
    <Submit {...status}>{login ? 'Entrar' : 'Criar conta'}</Submit>
    <p className="st-center">{login ? <>Ainda não tem conta? <a href="/cadastro">Criar conta</a></> :
      <>Já tem conta? <a href="/entrar">Entrar</a></>}</p>
  </form>
}

// Apresenta o plano gratuito e avança para a personalização. A opção premium ainda está indisponível.
function Plans({ next }) {
  return <div className="st-stack">
    <Step number={2} />
    <h1>Escolha seu plano</h1>
    <div className="st-plan st-stack">
      <h2>Grátis</h2>
      <p>R$ 0 · Sem cartão de crédito</p>
      <ul>
        {['3 fotos, frase e cor favorita', 'Playlist e música favorita', 'Contador ao vivo e mapa das estrelas', 'Link e QR Code para compartilhar'].map(line =>
          <li key={line}><Check size={18} />{line}</li>)}
      </ul>
      <button className="st-btn" onClick={next}>Escolher grátis <ArrowRight size={19} /></button>
    </div>
    <div className="st-row st-plan"><h2>Premium</h2><span className="st-small">Em breve</span></div>
  </div>
}

// Coleta a cidade e a hora local usadas para calcular o céu do pedido.
function Sky({ page }) {
  // Páginas anteriores à busca de cidades podem manter o local salvo enviando o identificador vazio.
  const legacy = !!page && !page.cityId
  // Separa o identificador enviado ao servidor do texto visível que pode estar em edição.
  const [cityId, setCityId] = useState(page?.cityId || '')
  const [query, setQuery] = useState(page?.cityId ? page.cityLabel : '')
  // Guarda sugestões e a mensagem de busca anunciada pelo leitor de tela.
  const [results, setResults] = useState([])
  const [notice, setNotice] = useState('')
  // Controla a abertura da lista e a opção destacada pelo teclado. O índice -1 indica ausência de destaque.
  const [focused, setFocused] = useState(false)
  const [active, setActive] = useState(-1)
  const term = query.trim()
  const search = focused && !cityId && term.length >= 2
  const expanded = search && results.length > 0

  useEffect(() => {
    // O efeito só consulta a API com a busca aberta, sem cidade escolhida e com pelo menos dois caracteres.
    if (!search) return
    let current = true
    // Aguarda uma pausa de 250 ms na digitação antes de solicitar as sugestões.
    const timer = setTimeout(async () => {
      setNotice('Buscando cidades…')
      try {
        const { cities } = await api('cities?q=' + encodeURIComponent(term))
        if (!current) return
        setResults(cities)
        setNotice(cities.length ? cities.length + ' opções disponíveis.' : 'Nenhuma cidade encontrada. Confira o nome.')
      } catch (error) {
        if (current) setNotice(errorMessage(error))
      }
    }, 250)
    return () => {
      // Descarta respostas atrasadas e cancela a consulta se o temporizador ainda não disparou.
      current = false
      clearTimeout(timer)
    }
  }, [search, query])

  useEffect(() => {
    // Mantém a opção destacada visível quando o usuário percorre as sugestões com as setas.
    if (expanded && active >= 0) document.getElementById('city-' + active)?.scrollIntoView({ block: 'nearest' })
  }, [active, expanded])

  // Confirma a sugestão selecionada, limpa a lista e libera a validação do campo.
  function choose(city) {
    setCityId(city.id)
    setQuery(city.label)
    setActive(-1)
    setResults([])
    setNotice('')
    document.getElementById('city-search').setCustomValidity('')
  }

  // Permite circular pela lista, fechar com Escape e confirmar com Enter sem enviar o formulário.
  function handleKey(e) {
    // Preserva as teclas usadas pelo método de entrada durante a composição de caracteres.
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      setFocused(false)
      setActive(-1)
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setFocused(true)
      if (results.length) {
        const last = results.length - 1
        setActive(e.key === 'ArrowDown' ? (active + 1) % results.length : active <= 0 ? last : active - 1)
      }
    }
    if (e.key === 'Enter' && expanded) {
      e.preventDefault()
      if (active >= 0) choose(results[active])
    }
  }

  return <section className="st-sky">
    <h2><Stars size={20} /> Mapa das estrelas</h2>
    <p className="st-small">Escolha onde começou o namoro para ver o céu daquele dia.</p>
    <div className="st-city">
      <label className="st-field" htmlFor="city-search">Cidade do pedido</label>
      <input type="hidden" name="cityId" value={cityId} />
      <input className="st-input" type="text" id="city-search" autoComplete="off" role="combobox"
        aria-autocomplete="list" aria-expanded={expanded} aria-controls="city-results" aria-describedby="city-hint"
        aria-activedescendant={expanded && active >= 0 ? 'city-' + active : undefined}
        placeholder="Digite o nome da cidade" value={query} required={!legacy}
        onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); setActive(-1) }}
        onKeyDown={handleKey} onChange={e => {
          // Editar o texto invalida a seleção anterior. Só páginas antigas aceitam o campo vazio.
          const value = e.target.value
          e.target.setCustomValidity(!value && legacy ? '' : 'Selecione uma cidade na lista de sugestões.')
          setQuery(value)
          setCityId('')
          setFocused(true)
          setResults([])
          setNotice('')
          setActive(-1)
        }} />
      <ul id="city-results" role="listbox" aria-label="Sugestões de cidades" hidden={!expanded}>
        {/* Evita que o campo perca o foco e feche a lista antes de processar o clique. */}
        {results.map((city, i) => <li key={city.id} role="option" id={'city-' + i}
          aria-selected={i === active} onMouseDown={e => e.preventDefault()} onClick={() => choose(city)}>
          {city.label}
        </li>)}
      </ul>
      <p className="st-small" role="status" id="city-hint">
        {search ? notice : !cityId && (legacy && !query ? 'Deixe em branco para manter o local atual.' : 'Digite ao menos duas letras e escolha uma sugestão.')}
      </p>
    </div>
    <div>
      <Field label="Hora local (opcional)" type="time" name="time" required={false} defaultValue={page?.time || '21:00'} />
      <p className="st-small">Se não lembrar a hora, usamos 21h.</p>
    </div>
    <p className="st-small">Dados de cidades de <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>
  </section>
}
// Mostra uma das três posições do álbum. A foto existente permanece até que outra seja escolhida.
function Photo({ index, src }) {
  // Guarda o arquivo escolhido e a URL temporária usada para exibir a prévia local.
  const [file, setFile] = useState()
  const [preview, setPreview] = useState()
  useEffect(() => {
    // O efeito remove a prévia ao limpar a seleção e libera cada URL ao substituí-la ou sair da tela.
    if (!file) {setPreview(null); return}
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <label className="st-photo">
    <input type="file" name="photos" accept="image/jpeg,image/png,image/webp" required={!src}
      aria-label={'Foto ' + index} onChange={e => {
        // Valida o limite de 8 MiB logo após a escolha e associa o aviso ao campo de arquivo.
        const photo = e.target.files[0]
        e.target.setCustomValidity(photo?.size > 8 * 1024 ** 2 ? 'Escolha uma foto de até 8 MB.' : '')
        e.target.reportValidity()
        setFile(photo)
      }} />
    {(preview || src) && <img src={preview || src} alt="" />}
    <span><Camera size={20} />{preview || src ? 'Trocar' : 'Foto ' + index}</span>
  </label>
}

// Paleta inicial em hexadecimal, compatível com o seletor de cor nativo.
const colors = {
  Vinho: '#691f39', Rosa: '#d7758a', Pêssego: '#ffb79a', Lavanda: '#b99ad8', Azul: '#283659', Verde: '#386657'
}

// Reúne fotos, cor, dedicatória, músicas e local do pedido para criar ou atualizar a página.
function Personalize({ page, done, cancel, submit, ...status }) {
  // Sincroniza os botões da paleta e o seletor livre com a cor que será publicada.
  const [color, setColor] = useState(page?.color || colors.Vinho)
  return <form className="st-stack" onSubmit={e => {
    e.preventDefault()
    // Captura os arquivos e demais campos no envio. Uma hora vazia usa o padrão das 21h.
    const data = new FormData(e.currentTarget)
    if (!data.get('time')) data.set('time', '21:00')
    submit(async () => {
      // O servidor recebe as três fotos em ordem ou nenhuma quando o álbum permanece intacto.
      const files = data.getAll('photos')
      data.delete('photos')
      if (files.some(file => file.size)) {
        for (const [index, file] of files.entries()) {
          if (file.size) data.append('photos', file)
          else {
            // Na troca parcial, recupera a imagem publicada para preencher a posição que o usuário manteve.
            const original = await fetch(page.photos[index], { signal: AbortSignal.timeout(30000) })
            if (!original.ok) throw new Error('Não foi possível recuperar a foto ' + (index + 1) + '. Escolha outra foto.')
            data.append('photos', await original.blob(), 'foto' + index + '.webp')
          }
        }
      }
      // Só entrega a página ao painel depois que a API confirma a publicação.
      const result = await api('page', 'PUT', data)
      done(result.page)
    })
  }}>
    {!page && <Step number={3} />}
    <h1>{page ? 'Editar página' : 'Do jeitinho de vocês'}</h1>
    <section>
      <h2>Três fotos favoritas</h2>
      <p className="st-small">JPG, PNG ou WebP · Até 8 MB e 40 MP por foto</p>
      {/* A ordem dos campos determina a posição de cada imagem no formulário multipart. */}
      <div className="st-photos">{[0,1,2].map(i => <Photo key={i} index={i+1} src={page?.photos[i]} />)}</div>
    </section>
    <section>
      <h2>Cor da página</h2>
      <div className="st-colors">
        {/* Os botões alteram a mesma cor enviada pelo campo nativo abaixo. */}
        {Object.entries(colors).map(([name, value]) => <button key={name} type="button" title={name} aria-label={name}
          aria-pressed={color === value} style={{background: value}} onClick={() => setColor(value)} />)}
        <label title="Outra cor" style={Object.values(colors).includes(color) ? {} : {background: color, outline: '2px solid', outlineOffset: 3}}>
          <input aria-label="Outra cor" type="color" name="color" value={color} onChange={e => setColor(e.target.value)} />
          <Pencil size={16} style={{background:'#fffdfb', borderRadius:5}} />
        </label>
      </div>
    </section>
    <label className="st-field">Uma frase que lembra seu amor
      <textarea className="st-input" name="phrase" defaultValue={page?.phrase} maxLength={500} rows={3} required
        placeholder="Meu lugar favorito é ao seu lado." />
    </label>
    <Field label="Link da playlist no Spotify" name="playlistUrl" type="url" defaultValue={page?.playlistUrl}
      placeholder="https://open.spotify.com/playlist/…" maxLength={2048} />
    <Field label="Link da música favorita" name="songUrl" type="url" defaultValue={page?.songUrl} maxLength={2048}
      placeholder="https://open.spotify.com/track/…" pattern="https://.+" title="Use um link HTTPS." />
    <Sky page={page} />
    <p className="st-small">Qualquer pessoa com o link poderá ver as fotos, os primeiros nomes, a data do namoro e a homenagem, além de gerar e baixar os brindes. Publique com o consentimento do casal.</p>
    <Submit {...status}>{page ? 'Salvar alterações' : 'Publicar página'}</Submit>
    {page && <button type="button" className="st-text" disabled={status.busy} onClick={cancel}>Cancelar</button>}
  </form>
}

// Exibe o endereço público e o QR Code que codifica o mesmo link.
function Share({ page, edit }) {
  const url = location.origin + '/amor/' + page.slug
  // As referências permitem exportar o canvas e selecionar o texto do link sem consultar o DOM por ID.
  const qr = useRef(null)
  const field = useRef(null)
  // Comunica ao usuário o resultado da tentativa de copiar o link.
  const [message, setMessage] = useState('')
  // Copia o endereço ou seleciona o campo para cópia manual quando o navegador bloqueia a área de transferência.
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setMessage('Link copiado!')
    } catch {
      field.current.select()
      setMessage('Copie o link selecionado acima.')
    }
  }
  // Cria um link temporário com o PNG do QR Code e inicia o download no navegador.
  function download() {
    const anchor = document.createElement('a')
    anchor.href = qr.current.toDataURL()
    anchor.download = 'love-to-love.png'
    anchor.click()
  }
  return <div className="st-center st-stack">
    <h1>Sua página está no ar!</h1>
    <p>Envie o link ou surpreenda seu amor com o QR Code.</p>
    <QRCodeCanvas value={url} size={960} marginSize={4} ref={qr} fgColor="#53192e" title="QR Code da página" />
    <input className="st-input" aria-label="Link da página" value={url} ref={field} readOnly onFocus={e => e.target.select()} />
    <div className="st-pair">
      <button className="st-btn st-light" onClick={copy}><Copy size={18} /> Copiar link</button>
      <button className="st-btn st-light" onClick={download}><Download size={18} /> Baixar QR Code</button>
    </div>
    {message && <p role="status">{message}</p>}
    <a href={url} className="st-btn">Ver página <ExternalLink size={18} /></a>
    <button className="st-text" onClick={edit}><Pencil size={16} /> Editar página</button>
  </div>
}

// Alterna entre as ações da página publicada e os brindes do casal.
function Published({ page, edit }) {
  // Começa no compartilhamento e monta somente o conteúdo da aba ativa.
  const [tab, setTab] = useState('share')
  return <>
    <div role="tablist" aria-label="Painel da página" className="st-tabs">
      {[['share', 'Minha página', Link2], ['gifts', 'Brindes', Gift]].map(([id, title, Icon]) =>
        <button key={id} id={'tab-' + id} role="tab" aria-selected={tab === id}
          aria-controls={'panel-' + id} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}
          onKeyDown={e => {
            // Mantém o foco e a aba ativa sincronizados ao usar setas, Home ou End.
            if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return
            e.preventDefault()
            const next = e.key === 'Home' ? 'share' : e.key === 'End' ? 'gifts' : id === 'share' ? 'gifts' : 'share'
            setTab(next)
            document.getElementById('tab-' + next).focus()
          }}>
          <Icon size={18} /> {title}
        </button>
      )}
    </div>
    <div role="tabpanel" id="panel-share" aria-labelledby="tab-share" hidden={tab !== 'share'}>
      {tab === 'share' && <Share page={page} edit={edit} />}
    </div>
    <div role="tabpanel" id="panel-gifts" aria-labelledby="tab-gifts" hidden={tab !== 'gifts'}>
      {tab === 'gifts' && <Gifts page={page} />}
    </div>
  </>
}

// Coordena autenticação, escolha do plano, edição e compartilhamento conforme a rota e a sessão.
export default function Studio({ mode }) {
  // A rota do painel primeiro consulta a sessão. As demais rotas já identificam o formulário inicial.
  const [stage, setStage] = useState(mode === 'painel' ? 'loading' : mode)
  // Mantém a versão publicada para restaurá-la ao cancelar uma edição.
  const [page, setPage] = useState(null)
  // Compartilha o estado de envio e o aviso de erro entre os formulários e o comando de sair.
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Troca a etapa, limpa avisos da etapa anterior e retorna ao topo da tela.
  function change(next) {
    setError('')
    setStage(next)
    window.scrollTo(0,0)
  }
  useEffect(() => {
    // O efeito consulta a sessão somente no painel e ignora a resposta se a tela já foi desmontada.
    if (mode !== 'painel') return
    let active = true
    // Encaminha visitantes para o login e abre o plano ou o compartilhamento para quem já entrou.
    api('me').then(result => {
      if (!active) return
      if (!result?.user) return location.replace('/entrar')
      setPage(result.page)
      change(result.page ? 'share' : 'plans')
    }).catch(err => { if (active) setError(errorMessage(err)) })
    return () => { active = false }
  }, [mode])
  // Executa uma operação por vez, trata erros e reativa os controles mesmo se a API falhar.
  async function submit(action) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  const status = { submit, busy, error }
  const inside = ['plans','edit','share'].includes(stage)
  return <div className="studio">
    <header className="st-row st-top">
      <a href="/" className="st-logo"><img src="/mark.svg" alt="" />Love to Love</a>
      {/* Após encerrar a sessão no servidor, substitui a entrada atual do histórico pela página inicial. */}
      {inside && <button className="st-text" disabled={busy} onClick={() => submit(async () => {
        await api('logout', 'POST')
        location.replace('/')
      })}><LogOut size={17}/> Sair</button>}
    </header>
    <main className="st-card" style={{maxWidth: stage === 'entrar' ? 550 : undefined}}>
      {stage === 'loading' && !error && <p role="status">Carregando…</p>}
      {['cadastro','entrar'].includes(stage) && <Account login={stage === 'entrar'} {...status} />}
      {stage === 'plans' && <Plans next={() => change('edit')} />}
      {/* Cancelar preserva a página publicada. Salvar atualiza a cópia local antes de abrir o compartilhamento. */}
      {stage === 'edit' && <Personalize page={page} {...status} cancel={() => change('share')}
        done={updated => {setPage(updated); change('share')}} />}
      {stage === 'share' && <Published page={page} edit={() => change('edit')} />}
      {['loading','plans','share'].includes(stage) && error && <p role="alert" className="st-error">
        {error} {stage === 'loading' && <a href="/painel">Recarregar painel</a>}
      </p>}
    </main>
  </div>
}
