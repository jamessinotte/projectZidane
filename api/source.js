import {resolve4} from 'node:dns/promises';
import {request as httpsRequest} from 'node:https';
import {request as httpRequest} from 'node:http';
import {isIP} from 'node:net';

// Only fetch public, anonymous HTTP(S) documents. Pin the validated DNS result,
// validate every redirect and bound both the response size and total duration.
export function publicIPv4(ip){
 if(isIP(ip)!==4)return false;
 const [a,b,c]=ip.split('.').map(Number);
 return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===88&&c===99)||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113);
}
export function validateSourceUrl(raw){
 if(typeof raw!=='string'||raw.length>2048)throw Error('Enter a valid public website link.');
 const u=new URL(raw);
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port||!u.hostname.includes('.')||isIP(u.hostname)||u.hostname.endsWith('.local')||u.hostname.endsWith('.internal'))throw Error('Only public websites on standard HTTP(S) ports are supported.');
 u.hash='';return u;
}
// Restrict a site search and its redirects to the requested host (www is an alias).
export function sameWebsite(url,scope){
 const normalized=value=>validateSourceUrl(value).hostname.toLowerCase().replace(/^www\./,'');
 try{return normalized(url)===normalized(scope);}catch{return false;}
}
const MAX_BYTES=1500000;
async function readUrl(raw,signal,hops=0,scope=null){
 if(hops>4)throw Error('Too many redirects.');
 const u=validateSourceUrl(raw);
 if(scope&&!sameWebsite(u.href,scope))throw Error('The website redirected outside the site you selected.');
 const addresses=await Promise.race([resolve4(u.hostname),new Promise((_,reject)=>{if(signal.aborted)reject(Error('Website timed out.'));else signal.addEventListener('abort',()=>reject(Error('Website timed out.')),{once:true});})]);
 if(!addresses.length||!addresses.every(publicIPv4))throw Error('This website does not resolve to a public IPv4 address.');
 const ip=addresses[0];
 const result=await new Promise((resolve,reject)=>{
  const req=(u.protocol==='https:'?httpsRequest:httpRequest)(u,{signal,agent:false,family:4,autoSelectFamily:false,lookup:(_host,opts,cb)=>opts?.all?cb(null,[{address:ip,family:4}]):cb(null,ip,4),headers:{'User-Agent':'Zidane research source reader/1.0','Accept':'text/html, text/plain','Accept-Encoding':'identity'}},res=>{
   if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){res.destroy();return resolve({redirect:new URL(res.headers.location,u).href});}
   if(res.statusCode<200||res.statusCode>=300){res.destroy();return reject(Error('The website refused the request or is unavailable.'));}
   const type=String(res.headers['content-type']||'').toLowerCase();
   if(!/^text\/(html|plain)|^application\/xhtml\+xml/.test(type)){res.destroy();return reject(Error('Only readable HTML or plain-text websites are supported. For PDFs or blocked pages, use the pasted-text fallback.'));}
   if(res.headers['content-encoding']&&res.headers['content-encoding']!=='identity'){res.destroy();return reject(Error('The site returned unsupported compressed content.'));}
   let size=0;const chunks=[];
   res.on('data',chunk=>{size+=chunk.length;if(size>MAX_BYTES){res.destroy(Error('Website is too large to read safely.'));return;}chunks.push(chunk);});
   res.on('error',reject);res.on('end',()=>resolve({body:Buffer.concat(chunks).toString('utf8'),type,url:u.href}));
  });req.on('error',reject);req.end();
 });
 return result.redirect?readUrl(result.redirect,signal,hops+1,scope):result;
}
function decode(text){
 const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”'};
 return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(match,key)=>{
  if(key[0]==='#'){const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):parseInt(key.slice(1),10);return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):match;}
  return named[key.toLowerCase()]??match;
 });
}
export function readableDocument(body,type,url,maxSections=3){
 const html=type.includes('html');
 const title=html?decode((body.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'').replace(/<[^>]*>/g,' ')).trim().slice(0,240):'';
 let content=body;
 if(html){
  content=content.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|noscript|svg|nav|footer|header|aside|form)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ');
  const main=content.match(/<main\b[^>]*>([\s\S]*?)<\/main\s*>/i)?.[1]||content.match(/<article\b[^>]*>([\s\S]*?)<\/article\s*>/i)?.[1]||content.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i)?.[1]||content;
  content=decode(main.replace(/<\/(?:p|div|li|h[1-6]|tr|section|blockquote)>|<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,''));
 }
 content=content.replace(/\r/g,'').replace(/[^\S\n]+/g,' ').replace(/\n\s*\n/g,'\n\n').trim();
 if(content.length<40)throw Error('No readable report text was found. The website may require JavaScript or a login.');
 const sections=[];let offset=0;
 for(let i=0;i<Math.min(6,Math.max(1,maxSections))&&offset<content.length;i++){
  let end=Math.min(offset+4500,content.length);
  if(end<content.length){let cut=content.lastIndexOf('\n',end);if(cut<offset+1800)cut=content.lastIndexOf(' ',end);if(cut>offset+1800)end=cut;}
  const text=content.slice(offset,end).trim();
  if(text.length>=40)sections.push({location:'Website text, section '+(i+1)+' (automatically retrieved)',text});
  offset=end;
 }
 return {url,title:title||new URL(url).hostname,publisher:new URL(url).hostname,sections,truncated:offset<content.length};
}
let bucket={minute:0,count:0};
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST')return res.status(405).json({error:'Use POST.'});
 try{if(new URL(req.headers.origin).host!==req.headers.host||new URL(req.headers.origin).protocol!=='https:'||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))throw Error();}catch{return res.status(403).json({error:'Open Zidane directly to read a source.'});}
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({error:'Use JSON.'});
 const minute=Math.floor(Date.now()/60000);if(bucket.minute!==minute)bucket={minute,count:0};if(++bucket.count>20)return res.status(429).json({error:'Website reading limit reached. Try again later.'});
 try{
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
  if(!body||typeof body.url!=='string'||body.url.length>2048)return res.status(400).json({error:'Enter a valid public website link.'});
  const scope=body.scope==null?null:validateSourceUrl(body.scope).href;
  if(scope&&!sameWebsite(body.url,scope))return res.status(400).json({error:'Only pages on the selected website are allowed.'});
  const doc=await readUrl(body.url,AbortSignal.timeout(15000),0,scope);
  const maxSections=Number.isInteger(body.maxSections)?Math.min(6,Math.max(1,body.maxSections)):3;
  return res.status(200).json(readableDocument(doc.body,doc.type,doc.url,maxSections));
 }catch(error){return res.status(422).json({error:typeof error.message==='string'&&/^(Only|Enter|This website|Too many|The website|Website|No readable|The site)/.test(error.message)?error.message:'The website could not be read. It may be blocked or unavailable.'});}
}
