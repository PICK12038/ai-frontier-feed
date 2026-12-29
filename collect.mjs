// Public metadata only. No application credentials or subscriber data.
import {writeFileSync,readFileSync} from 'node:fs'
process.env.TZ='UTC'
const now=Date.now(), stamp=new Date(now).toISOString()
const urls={
  4:'https://openai.com/news/rss.xml',
  5:'https://help.openai.com/en/articles/6825453-chatgpt-release-notes',
  6:'https://claude.com/changelog',
  7:'https://api-docs.deepseek.com/zh-cn/updates/',
  8:'https://blog.google/products-and-platforms/products/gemini/rss/',
  9:'https://help.aliyun.com/zh/model-studio/newly-released-models',
  12:'https://www.kimi.com/blog/',
  13:'https://api.github.com/repos/openai/codex/releases/latest',
  14:'https://api.github.com/repos/anthropics/claude-code/releases?per_page=8',
  15:'https://api.github.com/repos/google-gemini/gemini-cli/releases?per_page=12',
  16:'https://huggingface.co/api/daily_papers?limit=10'
}
async function read(url){
 const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(/nitter\.gq|teapawt\.org/.test(url)?11500:24000),headers:{'user-agent':'AI-Frontier-Public-Index/1.0'}})
 if(!res.ok)throw Error('HTTP '+res.status)
 const chunks=[]
 let n=0
 for await(const chunk of res.body){if((n+=chunk.length)>4000000)throw Error('limit');chunks.push(chunk)}
 return Buffer.concat(chunks).toString()
}
const clean=s=>s.replace(/[\u200b-\u200f\ufeff]/g,'').replace(/<!\[CDATA\[|\]\]>/g,'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&#(?:39|8217);/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim()
function parse(id,s){
 const arr=[]
 function add(title,path,day){
  const t=Date.parse(day)
  title=clean(title)
  if(title.length<3||title.length>170||!Number.isFinite(t)||t>now+60000||t<Date.UTC(2020,0)||path.length>600)return
  const u=new URL(path)
  if(u.protocol!=='https:'||u.username||u.password||u.port)return
  const domains={4:'openai.com',5:'help.openai.com',6:'claude.com',7:'api-docs.deepseek.com',8:'blog.google',9:'help.aliyun.com',12:'www.kimi.com',13:'github.com',14:'github.com',15:'github.com',16:'arxiv.org'}
  if(u.hostname!==domains[id])return
  arr.push({source:({4:5,13:5,14:6,15:8})[id]||id,title,time:new Date(t).toISOString(),url:path})
 }
 if(id===4||id===8){
  for(const m of s.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)){
   const get=tag=>clean(m[1].match(new RegExp('<'+tag+'[^>]*>([\\s\\S]*?)</'+tag+'>','i'))?.[1]||'')
   if(id===4&&!/gpt|codex|chatgpt|openai/i.test(get('title')))continue
   add(get('title'),get('link'),get('pubDate'))
  }
 }else if(id===16){
  for(const j of JSON.parse(s))if(/^\d{4}\.\d{4,5}$/.test(j.paper.id))add(j.paper.title,'https://arxiv.org/abs/'+j.paper.id,j.paper.publishedAt)
 }else if(id>=13){
  for(const j of [].concat(JSON.parse(s)))if(!j.draft&&!j.prerelease&&/^[\w.-]{1,48}$/.test(j.tag_name))
   add(['Codex','Claude Code','Gemini CLI'][id-13]+' 更新 · '+j.tag_name,j.html_url,j.published_at)
 }else if(id===12){
  for(const m of s.matchAll(/<a\b[^>]*href="(\/(?:en\/)?blog\/[\w-]+\/?)"[^>]*>([\s\S]{1,24000}?)<\/a>/g)){
   const t=m[2].match(/<h2[^>]*card-title[^>]*>([^<]+)/),d=m[2].match(/card-date[^>]*>(\d{4}-\d\d-\d\d)/)
   if(t&&d)add(t[1],'https://www.kimi.com'+m[1],d[1])
  }
 }else if(id===9){
  for(const block of s.replace(/\\"/g,'"').split('<div class="rkb-update" id="').slice(1)){
   const d=block.match(/<h3[^>]*>(\d{4}-\d\d-\d\d)/)
   const names=[...block.matchAll(/<h4[^>]*>(.{1,160}?)<\/h4>/gi)].map(m=>clean(m[1])).filter(t=>/^(qwen|qwq|通义千问|千问)/i.test(t))
   if(d&&names.length)add('千问更新 · '+names.join('、').slice(0,140),urls[id]+'#'+block.split('"')[0],d[1])
  }
 }else{
  let date
  for(const m of s.split('</main>')[0].matchAll(/<(h[123]|span)\b[^>]{0,500}>([\s\S]{1,4800}?)<\/\1>/g)){
   const val=clean(m[2])
   if(id===6&&m[1]==='span'&&/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(val)||id===5&&m[1]==='h1'||id===7&&m[1]==='h2'){date=val.replace(/^时间[:：]\s*/,'');continue}
   if(!date||m[1]!== (id===7?'h3':'h2'))continue
   if(id===6){const p=m[2].match(/href="(\/changelog\/[a-z0-9-]+)"/);if(p)add(val,'https://claude.com'+p[1],date)}
   if(id===7)add(val,urls[id]+'#'+encodeURIComponent(m[0].match(/ id="([\w一-龥-]+)"/)?.[1]||'时间-'+date),date)
   if(id===5)add(val,urls[id]+'#:~:text='+encodeURIComponent(val).replace(/[!'()~-]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase()),date)
  }
 }
 return arr.sort((a,b)=>b.time.localeCompare(a.time)).slice(0,id>=13&&id<=15?4:10)
}
function load(file){try{return JSON.parse(readFileSync(file))}catch{return {}}}
const old=load('index.json')
const signalsPromise=import('./signals.mjs').then(m=>m.collectSignals(read,old.signals||[],now)).catch(()=>old.signals||[])
const entries=await Promise.all(Object.entries(urls).map(async ([id,url])=>{
 try{const a=parse(+id,await read(url)); console.log(id,a.length);return a}
 catch(e){console.log(id,e.message);return []}
}))
const seen=new Set()
const stories=entries.flat().sort((a,b)=>b.time.localeCompare(a.time)).filter(j=>!seen.has(j.url)&&seen.add(j.url))
if(!stories.some(j=>j.source!==16))throw Error('No official updates')
const vendors=['openai','anthropic','deepseek','google','qwen','moonshotai','x-ai','meta-llama','mistralai','z-ai','minimax','bytedance-seed']
let models=old.models||[], modelTime=old.modelTime,changes=old.changes||[]
try{
 const catalog=JSON.parse(await read('https://openrouter.ai/api/v1/models')).data
 const live=vendors.flatMap(v=>catalog.filter(m=>m.id.startsWith(v+'/')&&/^[\w-]+\/[\w.-]{2,90}$/.test(m.id)&&m.context_length>0&&m.pricing.prompt>=0&&m.pricing.completion>=0&&m.architecture?.output_modalities?.includes('text')).sort((a,b)=>b.created-a.created).slice(0,8).map(m=>({
   id:m.id,context:m.context_length,input:+(m.pricing.prompt*1e6).toFixed(6),output:+(m.pricing.completion*1e6).toFixed(6),created:m.created,reasoning:m.supported_parameters?.includes('reasoning')||false,vision:m.architecture.input_modalities.includes('image')
 })))
 if(live.length){
  for(const m of live){
   const before=models.find(n=>n.id===m.id)
   if(before&&(before.input!==m.input||before.output!==m.output))changes.unshift({id:m.id,time:stamp,from:[before.input,before.output],to:[m.input,m.output]})
  }
  models=live;modelTime=stamp
 }
}catch(e){console.log('catalog',e.message)}
const history=[...stories,...(old.history||[])].filter((j,i,a)=>a.findIndex(r=>r.url===j.url)===i).slice(0,500)
const signals=await signalsPromise
console.log('Public RSS',signals.map(x=>x.user+' '+(x.at===now?'live':'offline')+' '+x.rows.length).join(', '))
writeFileSync('index.json',JSON.stringify({version:1,time:stamp,signals,stories,models,modelTime,changes:changes.slice(0,80),history},null,1)+'\n')
console.log('headlines',stories.length,'catalog',models.length,'vendors',new Set(models.map(v=>v.id.split('/')[0])).size)



