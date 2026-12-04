// Complete MITRE ATT&CK v20.1 catalogs, released November 5, 2026.
// The browser downloads MITRE's official STIX bundles once per domain and caches a
// compact, filtered catalog. No bundled selection is presented as exhaustive.
export const ATTACK_VERSION='20.1';
export const ATTACK_DOMAINS=[
 {id:'enterprise-attack',label:'Enterprise — computers, accounts and networks'},
 {id:'ics-attack',label:'Industrial control systems — operational equipment'},
 {id:'mobile-attack',label:'Mobile — phones and tablets'}
];
const base='https://raw.githubusercontent.com/mitre-attack/attack-stix-data/master/';
const cacheKey=id=>'zidane.attack.v'+ATTACK_VERSION+'.'+id;
const codePattern=/^T\d{4}(?:\.\d{3})?$/;
const tacticPattern=/^TA\d{4}$/;
const normalizeText=str=>String(str??'').replace(/\[[^\]]+\]\([^)]*\)/g,s=>s.slice(1,s.indexOf(']'))).replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
const externalCode=object=>{
 const refs=object.external_references??[];
 return refs.find(r=>r.external_id&&(/mitre-attack|mitre-ics-attack|mitre-mobile-attack/.test(r.source_name??'')))?.external_id??refs.find(r=>r.external_id)?.external_id??'';
};
export function parseAttackBundle(bundle,domain){
 if(!bundle||!Array.isArray(bundle.objects))throw new Error('MITRE returned an unexpected catalog format.');
 const current=bundle.objects.filter(o=>o&&!o.revoked&&!o.x_mitre_deprecated);
 const tactics=current.filter(o=>o.type==='x-mitre-tactic').map(o=>({
  id:externalCode(o),name:o.name,shortname:o.x_mitre_shortname,
  description:normalizeText(o.description).slice(0,220)
 })).filter(t=>t.shortname&&tacticPattern.test(t.id)).sort((a,b)=>a.name.localeCompare(b.name));
 const tacticNames=new Map(tactics.map(t=>[t.shortname,t.name]));
 const listed=current.filter(o=>o.type==='attack-pattern').map(o=>{
  const id=externalCode(o);
  return {id,name:String(o.name??''),description:normalizeText(o.description).slice(0,420),
   tactics:[...new Set((o.kill_chain_phases??[]).map(p=>p.phase_name).filter(p=>tacticNames.has(p)))],
   subtechnique:Boolean(o.x_mitre_is_subtechnique),
   url:codePattern.test(id)?'https://attack.mitre.org/techniques/'+id.replace('.','/')+'/':''};
 }).filter(t=>codePattern.test(t.id)&&t.name);
 // Some sub-techniques inherit their parent's tactic membership rather than
 // declaring it explicitly. Keep them even when the source has no tactic field.
 const byCode=new Map(listed.map(t=>[t.id,t]));
 for(const technique of byCode.values()){
  if(technique.subtechnique&&!technique.tactics.length)
   technique.tactics=[...(byCode.get(technique.id.split('.')[0])?.tactics??[])];
 }
 const techniques=[...byCode.values()].sort((a,b)=>a.id.localeCompare(b.id));
 if(tactics.length<10||techniques.length<70)throw new Error('MITRE catalog was incomplete. Please try again.');
 return {domain,version:ATTACK_VERSION,tactics,techniques};
}
const inMemory=new Map();
const pending=new Map();
export function getAttackCatalog(domain){return inMemory.get(domain)??null;}
export async function loadAttackCatalog(domain){
 if(!ATTACK_DOMAINS.some(d=>d.id===domain))throw new Error('Unknown ATT&CK domain.');
 if(inMemory.has(domain))return inMemory.get(domain);
 if(pending.has(domain))return pending.get(domain);
 const promise=(async()=>{
  try{
   const cached=localStorage.getItem(cacheKey(domain));
   if(cached){const parsed=JSON.parse(cached);if(parsed.version===ATTACK_VERSION&&Array.isArray(parsed.techniques)&&parsed.techniques.length>=70&&Array.isArray(parsed.tactics)){inMemory.set(domain,parsed);return parsed;}}
  }catch{}
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),40000);
  let response;
  try{
   response=await fetch(base+domain+'/'+domain+'-'+ATTACK_VERSION+'.json',{signal:controller.signal,cache:'force-cache'});
  }catch(error){throw new Error('The official ATT&CK catalog could not be downloaded. Check your connection and try again.');}
  finally{clearTimeout(timeout);}
  if(!response.ok)throw new Error('MITRE catalog request failed (HTTP '+response.status+').');
  const full=await response.json();
  const catalog=parseAttackBundle(full,domain);
  inMemory.set(domain,catalog);
  try{localStorage.setItem(cacheKey(domain),JSON.stringify(catalog));}catch{} // Storage may be full or disabled.
  return catalog;
 })();
 pending.set(domain,promise);
 try{return await promise;}finally{pending.delete(domain);}
}
export function techniqueById(catalog,id){return catalog?.techniques.find(t=>t.id===id)??null;}
export function listTacticTechniques(catalog,tacticId,search=''){
 if(!catalog)return[];
 const tactic=catalog.tactics.find(t=>t.id===tacticId);
 const query=search.trim().toLowerCase();
 return catalog.techniques.filter(t=>(!tactic||t.tactics.includes(tactic.shortname))&&(!query||[t.id,t.name,t.description].some(v=>v.toLowerCase().includes(query))));
}
