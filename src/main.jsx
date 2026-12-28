import React, {useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowRight,Heart,Music2,Stars,Images,QrCode,Play,Pause,Check} from 'lucide-react'
import Studio from './Studio'
import './main.css'

// A primeira parte do caminho identifica a tela. A página pública lê o identificador do casal separadamente.
const path=location.pathname.split('/')[1]
// Cada item reúne ícone, título e descrição usados nos cartões da seção Como funciona.
const features=[
 [Images,'Fotos e dedicatória','Escolha três fotos, uma cor e uma frase só de vocês.'],
 [Music2,'Trilha sonora','Inclua a playlist do Spotify e a música favorita do casal.'],
 [Stars,'Mapa das estrelas','Reveja o céu do dia em que vocês começaram a namorar.'],
 [QrCode,'Link e QR Code','Compartilhe a surpresa e acompanhe o tempo juntos, segundo a segundo.']
]
// Toca uma melodia de demonstração sintetizada no navegador, sem acessar a conta de música do visitante.
function Player(){
 // O índice conta passos de meio segundo. A referência preserva o contexto de áudio entre pausas.
 const [second,set]=useState(0),[on,toggle]=useState(false),ctx=useRef()
 // Inicia o agendamento ao tocar e interrompe o intervalo quando a melodia pausa ou o componente sai da tela.
 useEffect(()=>{
  if(!on)return
  const audio=ctx.current
  // Toca uma das 24 notas usando intervalos em semitons a partir do lá de 440 Hz.
  function note(i){
   // Cada nota tem um oscilador e um controle de volume próprios para permitir a sobreposição das notas.
   const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime
   osc.frequency.value=440*2**([0,3,7,10,7,3,-2,2,5,9,5,2,-5,0,3,7,3,0,-7,-2,2,5,2,-2][i%24]/12)
   // Aumenta o volume em 50 ms e reduz o som gradualmente antes de desligar o oscilador.
   gain.gain.setValueAtTime(0,t)
   gain.gain.linearRampToValueAtTime(.09,t+.05)
   gain.gain.exponentialRampToValueAtTime(.0001,t+2.3)
   osc.connect(gain).connect(audio.destination)
   osc.start();osc.stop(t+2.4)
  }
  let pos=second
  note(pos)
  // Repete a sequência três vezes por ciclo e sincroniza as 36 barras com os 72 passos.
  const id=setInterval(()=>{pos=(pos+1)%72;set(pos);note(pos)},500)
  return ()=>clearInterval(id)
 },[on])
 return <button className="melody" aria-label={on?'Pausar melodia':'Ouvir melodia'} onClick={()=>{
 // Cria o AudioContext no primeiro clique para respeitar a exigência de interação do navegador.
 ctx.current??=new AudioContext()
 if(on)ctx.current.suspend();else ctx.current.resume()
 toggle(!on)
 }}><span>{on?<Pause size={17} fill="currentColor"/>:<Play size={17} fill="currentColor"/>}</span>
 <div><strong>Nossa música</strong><div className="waves">{Array.from({length:36},(_,i)=><i key={i} style={{height:4+16*Math.sin(i*13.7)**2,opacity:i<=second/2?1:.38}}/>)}</div></div><Heart size={18} fill="currentColor"/></button>
}
// Apresenta os recursos, o plano gratuito e os links para entrar ou iniciar o cadastro.
function Home(){
 return <div className="home">
 <header><a className="brand" href="/"><img src="/mark.svg" alt=""/>Love to Love</a>
 <nav><a href="#como">Como funciona</a><a href="#plano">Planos</a></nav>
 <div><a href="/entrar">Entrar</a><a className="pill" href="/cadastro">Criar minha página <ArrowRight size={17}/></a></div></header>
 <main>
 <section className="hero">
 <article><small>✦ &nbsp; UM PRESENTE DIGITAL PARA CASAIS</small>
 <h1>O amor de vocês,<br/>escrito nas<br/><em>estrelas.</em></h1>
 <p>Crie uma página com suas fotos, músicas e o mapa das estrelas do dia em que tudo começou.</p>
 <a className="pill" href="/cadastro">Criar minha página grátis <ArrowRight size={20}/></a>
 <div className="free"><Check size={16}/> 100% grátis <b>·</b> Sem cartão de crédito</div>
 </article>
 <figure><img src="/sky.svg" alt="Casal abraçado sob um céu de estrelas"/><span aria-hidden="true">✦</span><Player/></figure>
 </section>
 {/* Gera um cartão por recurso a partir da lista compartilhada no início do módulo. */}
 <section id="como"><h2>Como funciona</h2><div>{features.map(([Icon,title,desc])=><article key={title}><Icon/><h3>{title}</h3><p>{desc}</p></article>)}</div></section>
 <section id="plano"><h2>Plano gratuito</h2><p>Todos os recursos acima por R$ 0. Plano pago em breve.</p><a className="pill" href="/cadastro">Começar grátis <Heart size={16}/></a></section>
 </main></div>
}
// Carrega o mapa e o catálogo estelar sob demanda na rota pública.
const PublicPage=React.lazy(()=>import('./PublicPage'))
// Monta a tela correspondente à URL e exibe a página inicial para caminhos desconhecidos.
createRoot(document.querySelector('#root')).render(path==='amor'?<React.Suspense fallback="Carregando…"><PublicPage/></React.Suspense>:['entrar','cadastro','painel'].includes(path)?<Studio mode={path}/>:<Home/>)
