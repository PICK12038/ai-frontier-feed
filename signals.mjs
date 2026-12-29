// Public headline index. Profile badge is a display hint, never a fact check.
export const accounts=['icedritual','testingcatalog','btibor91','ArtificialAnlys','kimmonismus','sama']
const strip=s=>s.replace(/<!\[CDATA\[|\]\]>/g,'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#(?:x27|39);/g,"'").replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/\s+/g,' ').trim()
export function badge(text){
 return text.match(/class="profile-card-fullname"[^>]{0,300}>[^<]{0,200}<\/a>\s*<div class="verified-icon (blue|business)"/)?.[1]||''
}
export function parse(xml,user,now){
 const rows=[]
 if(!accounts.includes(user)||xml.length>1100000)return rows
 for(const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)){
  const field=k=>strip(m[1].match(new RegExp('<'+k+'[^>]*>([\\s\\S]*?)</'+k+'>','i'))?.[1]||'')
  const time=Date.parse(field('pubDate')),href=field('link').match(/^https:\/\/(?:nitter\.gq|www\.teapawt\.org)\/(\w{1,15})\/status\/(\d{18,19})(?:#m)?$/i)
  if(!href||href[1].toLowerCase()!==user.toLowerCase()||field('dc:creator').toLowerCase()!=='@'+user.toLowerCase())continue
  if(!Number.isFinite(time)||time>now||time<now-14*86400000||Math.abs(Number(BigInt(href[2])>>22n)+1288834974657-time)>5000)continue
  const title=field('title').replace(/https?:\/\/\S+/g,'').trim()
  if(/^(?:Pinned:|R to |RT by |RT @|@)/i.test(title)||title.length<6)continue
  if(!/gpt|codex|claude|deepseek|gemini|kimi|qwen|grok|opus|openai|anthropic|llama|mistral|sonnet|astra|fable|xai|\bai\b|llm|benchmark|model|agent|reasoning|inference|训练|大模型/i.test(title))continue
  rows.push({user,id:href[2],time:new Date(time).toISOString(),title:[...title].slice(0,145).join('')})
 }
 return rows.slice(0,12)
}
export async function collectSignals(read,old,now){
 const result=[]
 for(let i=0;i<accounts.length;i+=2){
  const group=await Promise.all(accounts.slice(i,i+2).map(async user=>{
   const prev=old.find(j=>j.user===user)
   for(const host of ['nitter.gq','www.teapawt.org']){
    const url='https://'+host+'/'+user
    try{
     const xml=await read(url+'/rss')
     if(!xml.includes('<rss')||!xml.toLowerCase().includes('@'+user.toLowerCase()+'<'))continue
     let mark='',checked=0
     if(prev&&now-prev.checked<86400000){mark=prev.mark;checked=prev.checked}
     else try{const html=await read(url);if(html.toLowerCase().includes('title="@'+user.toLowerCase()+'"')){mark=badge(html);checked=now}}catch{}
     return {user,mark,checked,at:now,rows:parse(xml,user,now)}
    }catch{}
   }
   return prev&&now-prev.at<86400000?prev:{user,mark:'',checked:0,at:0,rows:[]}
  }))
  result.push(...group)
 }
 return result
}
