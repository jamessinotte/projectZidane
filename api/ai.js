import { createHash, timingSafeEqual } from 'node:crypto';
import { extractMessages, parseExtractedPassages, triageMessages, parseTriageDraft } from '../dist/ai-filter.js';

// Fixed-purpose, authenticated endpoint. The API key never reaches the browser.
const MODEL = 'gpt-5.4-mini';
const str = {type:'string'};
const objectSchema = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const enumStr = values => ({type:'string',enum:values});
const assessmentFields = ['evidence_reason','required_access','connection_reason','zidane_pathway','targetable_function','consequence','next_step','solution_specifics','defensive_requirement','intelligence_requirement','assumptions','unknowns','evidence_confidence_reason','relevance_confidence_reason','decision_reason'];
const schemas = {
 extract: objectSchema({passages:{type:'array',items:objectSchema({title:str,quote:str,observation:str})}}),
 triage: objectSchema({...Object.fromEntries(assessmentFields.map(k=>[k,str])),relevance:enumStr(['directly relevant','strongly analogous','generally instructive','background']),evidence_level:enumStr(['low','medium','high']),relevance_level:enumStr(['low','medium','high']),suggested_decision:enumStr(['retain','defer','exclude']),profile_asset_ids:{type:'array',items:str}})
};
function digest(value){return createHash('sha256').update(value,'utf8').digest();}
let usage={start:0,count:0};
function configured(env){return Boolean(env.OPENAI_API_KEY||env.API_Key)&&typeof env.ZIDANE_AI_ACCESS_CODE==='string'&&env.ZIDANE_AI_ACCESS_CODE.length>=24;}
function authenticate(header,env){return typeof header==='string'&&header.length<=512&&timingSafeEqual(digest(header),digest(env.ZIDANE_AI_ACCESS_CODE));}
function validOrigin(req){const origin=req.headers.origin;if(!origin)return true;try{return new URL(origin).host===req.headers.host&&new URL(origin).protocol==='https:';}catch{return false;}}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method==='GET')return res.status(200).json({configured:configured(process.env),model:MODEL});
 if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return res.status(405).json({error:'Method not allowed.'});}
 if(!configured(process.env))return res.status(503).json({error:'OpenAI analysis is not enabled. The project owner must configure the API key and a separate team access code.'});
 if(!validOrigin(req)||!authenticate(req.headers['x-zidane-ai-code'],process.env))return res.status(401).json({error:'Enter the correct Zidane AI access code.'});
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({error:'Use JSON requests.'});
 let body=req.body;
 try{if(typeof body==='string')body=JSON.parse(body);if(!body||typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>30000)throw Error();}catch{return res.status(400).json({error:'Invalid or oversized request.'});}
 let messages,baseline,candidate;
 try{
  if(body.task==='extract'){messages=extractMessages(body.report,body.location);}
  else if(body.task==='triage'){
   baseline=body.baseline;candidate=baseline?.candidates?.find(c=>c.id===body.candidateId);
   messages=triageMessages(baseline,candidate);
  }else return res.status(400).json({error:'Unknown analysis task.'});
 }catch{return res.status(400).json({error:'Invalid input. Select a saved passage or paste a shorter report section.'});}
 // Instance-local burst control; not a persistent spend cap.
 const now=Date.now();if(now-usage.start>=60000)usage={start:now,count:0};
 if(usage.count>=15)return res.status(429).json({error:'Too many AI requests. Try again in a minute.'});
 usage.count++;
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
  const draft=body.task==='extract'?parseExtractedPassages(raw,body.report,body.location):parseTriageDraft(raw,baseline);
  return res.status(200).json({draft,model:MODEL});
 }catch{return res.status(502).json({error:'The AI request failed or timed out. Try again or use the local model.'});}
}
