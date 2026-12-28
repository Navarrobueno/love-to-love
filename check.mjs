import {chromium} from 'playwright'
import {isolatedApp} from './isolated-app.mjs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
// O servidor de teste usa uma porta livre e um esquema PostgreSQL descartável.
const app=await isolatedApp()
const server=app.listen(0,'127.0.0.1')
await new Promise(resolve=>server.once('listening',resolve))
const base='http://127.0.0.1:'+server.address().port
let browser
try{
 // O Playwright abre o Edge sem janela e cria uma página com dimensões de desktop.
 browser=await chromium.launch({channel:'msedge',headless:true})
 const p=await browser.newPage({viewport:{width:1366,height:860}})
 const errors=[]
 // Acumula exceções da página para detectar falhas mesmo quando a tela parece correta.
 p.on('pageerror',e=>{console.error(e);errors.push(e)})
 await p.goto(base)
 await p.evaluate(()=>document.fonts.ready)
 // O Sharp redimensiona a captura da página inicial para a prévia do projeto.
 await sharp(await p.screenshot()).resize(800).png().toFile('preview.png')
 await p.locator('.melody').click()
 // Intercepta apenas a página de exemplo para testar o mapa e o contador com dados fixos.
 await p.route('**/api/public/sample',route=>route.fulfill({json:{page:{
 name:'Ana',partnerName:'André',photos:['/sky.svg','/sky.svg','/sky.svg'],color:'#aa3344',phrase:'Você é meu céu.',time:'21:00',offset:-3,latitude:-23.55,longitude:-46.63,startDate:'2021-12-01'
 }}}))
 await p.goto(base+'/amor/sample')
 await p.waitForSelector('canvas',{timeout:5000})
 // Compara dois instantes e verifica se o canvas do mapa contém dados gráficos.
 const initial=await p.locator('.timer').innerText()
 await p.waitForTimeout(1200)
 assert.notEqual(initial,await p.locator('.timer').innerText())
 assert.ok(await p.locator('canvas').evaluate(c=>c.toDataURL().length>50000))
 // Reutiliza a página em largura de celular para detectar rolagem horizontal.
 await p.setViewportSize({width:375,height:810})
 for(const path of ['/amor/sample','/','/entrar','/cadastro']){
 await p.goto(base+path)
 await p.waitForTimeout(350)
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path)
 }
 assert.equal(errors.length,0)
}finally{await browser?.close();server.close();await app.locals.close()}

