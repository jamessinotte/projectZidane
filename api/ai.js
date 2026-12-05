import {makeMessages} from '../dist/assistant.js';
import { extractMessages, parseExtractedPassages, triageMessages, parseTriageDraft } from '../dist/ai-filter.js';

// Fixed-purpose public endpoint. The API key never reaches the browser.
const MODEL = 'gpt-5.4-mini';
const str = {type:'string'};
const objectSchema = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const enumStr = values => ({type:'string',enum:values});
const assessmentFields = ['evidence_reason','required_access','connection_reason','zidane_pathway','targetable_function','consequence','next_step','solution_specifics','defensive_requirement','intelligence_requirement','assumptions','unknowns','evidence_confidence_reason','relevance_confidence_reason','decision_reason'];
const schemas = {
 ask: objectSchema({answer:str}),
 extract: objectSchema({passages:{type:'array',items:objectSchema({title:str,quote:str,observation:str})}}),
 triage: objectSchema({...Object.fromEntries(assessmentFields.map(k=>[k,str])),relevance:enumStr(['directly relevant','strongly analogous','generally instructive','background']),evidence_level:enumStr(['low','medium','high']),relevance_level:enumStr(['low','medium','high']),suggested_decision:enumStr(['retain','defer','exclude']),profile_asset_ids:{type:'array',items:str}})
};
let usage={minute:0,minuteCount:0,hour:0,hourCount:0,clients:new Map()};
function configured(env){return Boolean(env.OPENAI_API_KEY||env.API_Key);}
function validOrigin(req){
 const origin=req.headers.origin;
 // Browser cross-site request guard, not user authentication.
 if(typeof origin!=='string'||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return false;
 try{return new URL(origin).host===req.headers.host&&new URL(origin).protocol==='https:';}catch{return false;}
}
function allowRequest(req,now=Date.now()){
 const minute=Math.floor(now/60000),hour=Math.floor(now/3600000);
 if(usage.minute!==minute){usage.minute=minute;usage.minuteCount=0;usage.clients.clear();}
 if(usage.hour!==hour){usage.hour=hour;usage.hourCount=0;}
 // Vercel supplies the forwarded client IP. If absent, share a conservative bucket.
 const ip=String(req.headers['x-vercel-forwarded-for']||'unknown').split(',')[0].trim().slice(0,128)||'unknown';
 const count=usage.clients.get(ip)||0;
 if(count>=8||usage.minuteCount>=15||usage.hourCount>=120)return false;
 usage.clients.set(ip,count+1);usage.minuteCount++;usage.hourCount++;
 return true;
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method==='GET')return res.status(200).json({configured:configured(process.env),model:MODEL});
 if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return res.status(405).json({error:'Method not allowed.'});}
 if(!configured(process.env))return res.status(503).json({error:'OpenAI analysis is not enabled. The project owner must configure the server-side API key.'});
 if(!validOrigin(req))return res.status(403).json({error:'Open Zidane directly to use cloud AI.'});
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({error:'Use JSON requests.'});
 let body=req.body;
 try{if(typeof body==='string')body=JSON.parse(body);if(!body||typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>30000)throw Error();}catch{return res.status(400).json({error:'Invalid or oversized request.'});}
 let messages,baseline,candidate;
 try{
  if(body.task==='extract'){messages=extractMessages(body.report,body.location);}
  else if(body.task==='triage'){
   baseline=body.baseline;candidate=baseline?.candidates?.find(c=>c.id===body.candidateId);
   messages=triageMessages(baseline,candidate);
  }else if(body.task==='ask'){
   baseline=body.baseline;messages=makeMessages(baseline,body.candidateIds,body.question);
  }else return res.status(400).json({error:'Unknown analysis task.'});
 }catch{return res.status(400).json({error:'Invalid input. Select a saved passage or paste a shorter report section.'});}
 // Instance-local burst control; serverless instances may scale or restart.
 if(!allowRequest(req)){res.setHeader('Retry-After','60');return res.status(429).json({error:'AI usage limit reached. Try again later or use the on-device model.'});}
 try{
  const response=await fetch('https://api.openai.com/v1/responses',{
   method:'POST',headers:{Authorization:'Bearer '+(process.env.OPENAI_API_KEY||process.env.API_Key),'Content-Type':'application/json'},
   body:JSON.stringify({model:MODEL,input:messages,store:false,reasoning:{effort:'none'},max_output_tokens:2400,text:{format:{type:'json_schema',name:'zidane_'+body.task,strict:true,schema:schemas[body.task]}}}),
   signal:AbortSignal.timeout(45000)
  });
  if(!response.ok){
   const status=response.status;return res.status(status===429?429:502).json({error:status===429?'OpenAI rate limit or credit balance reached. Check the API billing dashboard.':status===401||status===403?'OpenAI rejected the API key or model access. Check the project configuration.':'OpenAI could not complete the request. Try again.'});
  }
  const result=await response.json();
  if(result.status!=='completed')return res.status(502).json({error:'OpenAI did not complete the structured response. Try a shorter passage.'});
  const raw=(result.output||[]).flatMap(item=>item.type==='message'?item.content||[]:[]).filter(item=>item.type==='output_text').map(item=>item.text).join('');
  if(!raw)return res.status(502).json({error:'No usable draft was returned.'});
  const draft=body.task==='extract'?parseExtractedPassages(raw,body.report,body.location):body.task==='triage'?parseTriageDraft(raw,baseline):JSON.parse(raw);
  if(body.task==='ask'&&(typeof draft.answer!=='string'||!draft.answer.trim()))throw Error('Empty assistant draft');
  return res.status(200).json({draft,model:MODEL});
 }catch{return res.status(502).json({error:'The AI request failed or timed out. Try again or use the local model.'});}
}
