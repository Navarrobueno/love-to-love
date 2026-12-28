import React,{useEffect,useState,useRef} from 'react'
import {Rotation_EQJ_HOR,Observer,VectorFromSphere,Spherical,RotateVector,HorizonFromVector} from 'astronomy-engine'
import {Heart,Music,Disc3,Gift} from 'lucide-react'
import {stars,lines} from './catalog.json'
import Gifts from './Gifts'
import './gift.css'

// Desenha o céu visto do local do pedido, com o zênite no centro e o norte no topo.
function Sky({page}){
 // Guarda a referência ao canvas que recebe as estrelas e os traços das constelações.
 const canvas=useRef()
 useEffect(()=>{
  // O efeito refaz o desenho quando recebe outros dados da página.
  const {startDate,time,offset,latitude,longitude}=page
  // Converte a hora civil em um instante UTC usando o deslocamento em horas registrado para o pedido.
  const date=new Date(Date.parse(startDate+'T'+time+':00Z')-offset*3600000)
  // O observador ao nível do mar define a rotação das coordenadas equatoriais J2000 para o horizonte local.
  const matrix=Rotation_EQJ_HOR(date,new Observer(latitude,longitude,0))
  // Usa o contexto 2D e desloca a origem para o centro da área de 1.200 por 1.200 pixels.
  const ctx=canvas.current.getContext('2d')
  ctx.setTransform(1,0,0,1,600,600)
  ctx.clearRect(-600,-600,1200,1200)
  // Projeta ascensão reta e declinação em graus, descartando pontos abaixo do horizonte.
  const project=([ra,dec])=>{
   // A esfera de raio unitário representa direções. A rotação fornece a altura e o azimute do astro.
   const v=VectorFromSphere(new Spherical(dec,ra,1),date)
   const {lat,lon}=HorizonFromVector(RotateVector(matrix,v),'')
   // Cada grau de distância ao zênite corresponde a seis pixels. O leste fica à esquerda para quem olha o céu.
   const a=lon*Math.PI/180,r=6*(90-lat)
   return lat<0?null:[-r*Math.sin(a),-r*Math.cos(a)]
  }
  ctx.strokeStyle='#ffdb9866'
  // Traça círculos de referência em torno do zênite e um contorno duplo junto ao horizonte.
  for(const radius of [180,360,540,548]){
   ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.stroke()
  }
  ctx.strokeStyle='#c8d9ff66'
  ctx.lineWidth=1.5
  // Interrompe o traço quando um vértice da constelação fica abaixo do horizonte.
  for(const line of lines){
   ctx.beginPath()
   let last=null
   for(const point of line){
    const pos=project(point)
    if(pos&&last){ctx.moveTo(...last);ctx.lineTo(...pos)}
    last=pos
   }
   ctx.stroke()
  }
  // A magnitude aparente controla o tamanho. Os astros de menor magnitude recebem maior destaque.
  for(const star of stars){
   const pos=project(star)
   if(!pos)continue
   ctx.fillStyle=star[2]<2?'#ffe0a9':'#fff9ee'
   ctx.beginPath();ctx.arc(...pos,Math.max(.9,5.9-star[2]),0,Math.PI*2);ctx.fill()
  }
  ctx.font='28px Georgia';ctx.textAlign='center';ctx.textBaseline='middle'
  // Distribui os quatro pontos cardeais a intervalos de 90 graus, começando no norte.
  ;['N','O','S','L'].forEach((label,i)=>ctx.fillText(label,573*Math.sin(i*Math.PI/2),-573*Math.cos(i*Math.PI/2)))
 },[page])
 return <canvas ref={canvas} width="1200" height="1200" aria-label="Estrelas e constelações acima do horizonte, com norte no topo"/>
}
// Exibe a duração do namoro desde a meia-noite local do dia indicado.
function Timer({page}){
 // Lê o relógio do dispositivo a cada atualização para evitar somar atrasos do temporizador.
 const [now,tick]=useState(Date.now)
 // Atualiza o relógio a cada segundo e libera o intervalo quando a aba da história é desmontada.
 useEffect(()=>{const id=setInterval(()=>tick(Date.now()),1000);return ()=>clearInterval(id)},[])
 // Aplica o deslocamento de fuso à referência UTC e limita o tempo decorrido a valores não negativos.
 const s=Math.max(0,Math.floor((now-Date.parse(page.startDate+'T00:00Z')+page.offset*3600000)/1000))
 // Separa dias completos e o restante em horas, minutos e segundos, com singular e plural.
 return <div className="timer">{[Math.floor(s/86400),Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60].map((v,i)=><div key={i}><strong>{String(v).padStart(2,'0')}</strong>{['dia','hora','minuto','segundo'][i]}{v===1?'':'s'}</div>)}</div>
}
// Resolve o link público e alterna entre história e brindes sem exigir uma sessão do painel.
export default function PublicPage(){
 // Um valor indefinido representa carregamento. O valor nulo indica que a página ficou indisponível.
 const [page,set]=useState()
 // O fragmento inicial permite abrir diretamente a aba de brindes.
 const [showGifts,setShowGifts]=useState(()=>location.hash==='#brindes')
 useEffect(()=>{
  // Acompanha cliques e navegação pelo histórico sem buscar os dados do casal novamente.
  function onHashChange(){
   setShowGifts(location.hash==='#brindes')
   window.scrollTo(0,0)
  }
  window.addEventListener('hashchange',onHashChange)
  // Remove o ouvinte instalado pelo efeito ao sair da página pública.
  return ()=>window.removeEventListener('hashchange',onHashChange)
 },[])
 // Busca a página pelo identificador da URL. Falhas de rede e respostas sem página usam a mesma tela.
 useEffect(()=>{fetch('/api/public/'+location.pathname.split('/')[2]).then(r=>r.json()).then(data=>set(data.page||null)).catch(()=>set(null))},[])
 if(!page)return <main className="gift">{page===null?'Página indisponível.':'Carregando…'}</main>
 return <>
  <nav className="public-tabs" aria-label="Página do casal" style={{'--accent':page.color}}>
   <a href="#historia" aria-current={!showGifts?'page':undefined}><Heart size={18} aria-hidden="true"/> Nossa história</a>
   <a href="#brindes" aria-current={showGifts?'page':undefined}><Gift size={18} aria-hidden="true"/> Brindes</a>
  </nav>
  {showGifts ? <main className="studio public-gifts" style={{'--accent':page.color}}>
   <div className="st-card"><div id="panel-gifts"><Gifts page={page}/></div></div>
  </main> : <Story page={page}/>}
 </>
}
// Organiza fotos, frase, contador, músicas e mapa na cor escolhida pelo casal.
function Story({page}){
 // Formata a data em português e fixa UTC para exibir o mesmo dia em todos os fusos.
 const date=new Date(page.startDate+'T12:00Z').toLocaleDateString('pt-BR',{dateStyle:'long',timeZone:'UTC'})
 return <main className="gift" style={{'--accent':page.color}}>
 <Heart fill="currentColor"/><h1>{page.name} <em>&</em> {page.partnerName}</h1>
 <div>Juntos desde {date}</div>
 {/* Mantém a ordem de publicação e numera as fotos no texto alternativo. */}
 <div className="memories">{page.photos.map((photo,i)=><img key={photo} src={photo} alt={'Nossa foto '+(i+1)}/>)}</div>
 <blockquote>“{page.phrase}”</blockquote>
 <Timer page={page}/>
 <nav><a href={page.playlistUrl} target="_blank" rel="noopener noreferrer"><Disc3/> Nossa playlist</a><a href={page.songUrl} target="_blank" rel="noopener noreferrer"><Music/> Nossa música</a></nav>
 <section><h2>O céu do nosso dia</h2>
 <div>{page.cityLabel && page.cityLabel + ' · '}{date} às {page.time} (UTC{page.offset>=0?'+':''}{page.offset})</div>
 <Sky page={page}/>
 <small>Mapa celeste aproximado · <a href="/catalog-license.txt">D3-Celestial / XHIP</a></small></section>
 <a href="/">Love to Love</a></main>
}

