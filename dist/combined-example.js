// Read-only, source-based worked example. It never creates analyst or reviewer records.
import {VOLT_EXAMPLE} from './volt-example.js';
import {buildCombined} from './combined.js';
import {DEFAULT_WEIGHTS} from './intelligence.js';
const sandUrl='https://cloud.google.com/blog/topics/threat-intelligence/sandworm-disrupts-power-ukraine-operational-technology/';
const sandTitle='Sandworm Disrupts Power in Ukraine Using a Novel Attack Against Operational Technology';
const voltTitle='PRC State-Sponsored Actors Compromise and Maintain Persistent Access to U.S. Critical Infrastructure';
const counts={retain:0,defer:1,exclude:0};
function finding(campaignKey,id,title,location,observation,quote,techniques,action,unknowns){
 return {key:id,title,decision:'retain',conflict:false,entries:[{decision:'retain',validRetain:true,supported:true,awaiting:false,reviewed:false,runId:'worked-example',candidateId:id,confidence:'medium',combined:{campaignKey,location,observation,quote,techniques,action,context:[],unknowns,consequence:'General defensive lesson only; Zidane exposure is not established.'}}]};
}
const t=(id,name,reason)=>({id,name,reason});
export function combinedExample(){
 const sand={key:sandUrl,source:{title:sandTitle,url:sandUrl,coverage:'partial'},campaignKeys:['sandworm'],decision:'defer',score:0,passages:[
  finding('sandworm','EX-SW-1','Native tools and command execution','Incident summary; Appendix D (T1059 tag); Appendix E (ICS command-line mapping)','Mandiant reports misuse of native operational technology utilities and command-line activity. The publication explicitly includes the broad enterprise T1059 tag in its defensive detection appendix.','OT-level living off the land',[
   t('T1059','Command and Scripting Interpreter','Broad enterprise-level analytical mapping, supported by Mandiant’s T1059 detection tag; the source also uses a separate ICS mapping.'),
   t('T0807','Command-Line Interface (ICS)','Mandiant’s Appendix E maps the reported OT command-line behavior to T0807.')
  ],'Confirm which administrative tools are authorized and what monitoring operations staff can safely review.','Exact operational details and Zidane’s tool inventory remain unknown.'),
  finding('sandworm','EX-SW-2','Operational management access','Incident Summary; Appendix A (hardening guidance)','The report describes access to a management hypervisor supporting a victim operational environment. It does not establish Zidane’s architecture.','',[], 'Ask asset owners to document management-system ownership, trust boundaries and safe monitoring coverage.','The initial intrusion method and any comparable Zidane systems are unconfirmed.')
 ]};
 // Only a subset of the published Volt Typhoon example is needed here.
 const volt={key:VOLT_EXAMPLE.sourceUrl,source:{title:voltTitle,url:VOLT_EXAMPLE.sourceUrl,coverage:'partial'},campaignKeys:['volt typhoon'],decision:'defer',score:0,passages:VOLT_EXAMPLE.findings.filter(x=>['VTX-02','VTX-03'].includes(x.id)).map(x=>finding('volt typhoon',x.id,x.title,'Advisory page '+x.page,x.observation,x.quote,[t(x.technique,x.techniqueName,'The source describes this broad behavior; this is a preliminary analyst mapping.')],x.proposedCheck,x.unknown))};
 // Example values are illustrative, not saved report scores or independently reviewed decisions.
 const view=buildCombined({weights:DEFAULT_WEIGHTS,adversaries:[{key:'sandworm',name:'Sandworm',reportCount:1,counts},{key:'volt typhoon',name:'Volt Typhoon',reportCount:1,counts}],reports:[sand,volt]});
 view.example=true;
 const refs=(...keys)=>view.findings.filter(f=>f.entries.some(e=>keys.includes(e.candidateId))).map(f=>f.id);
 const draft={
  overview:'Both reports show that trusted administrative capabilities can be misused. The combined lesson is to investigate normal administrative access, visibility and operational management boundaries together rather than relying on malware-specific indicators. The campaigns differ in objectives and reported consequences; no shared attribution or Zidane exposure is established.',
  insights:[
   {text:'Command and scripting activity is a shared broad ATT&CK theme. The exact T1059 parent mapping is preliminary, and the Sandworm ICS-specific T0807 mapping is separate. The reports support monitoring legitimate administrative activity in its context, not assuming every command is malicious.',evidence_ids:refs('EX-SW-1','VTX-03')},
   {text:'The two cases suggest a joint intelligence requirement: understand who can administer important supporting systems and what operations staff can observe. The reports do not establish identical access methods or an actual Zidane weakness.',evidence_ids:refs('EX-SW-2','VTX-02','VTX-03')}
  ],
  actions:[
   {stage:'now',text:'Request a single inventory of administrative accounts, approved tools, management systems and responsible owners.',why:'Both campaigns make legitimate management capabilities relevant; the inventory tests whether that lesson applies to Zidane.',evidence_ids:refs('EX-SW-1','EX-SW-2','VTX-02','VTX-03')},
   {stage:'next',text:'Ask IT and operations to review available administrative-event and access logs against the approved maintenance process.',why:'This checks visibility across both report themes without presuming a specific architecture or interrupting operations.',evidence_ids:refs('EX-SW-1','VTX-03')},
   {stage:'later',text:'If comparable systems are confirmed, assess existing access governance and operational monitoring with their owners before considering mitigation investment.',why:'Investment requires actual exposure, safety requirements, control coverage and cost; source reporting alone is insufficient.',evidence_ids:refs('EX-SW-2','VTX-02')}
  ],
  uncertainties:['The source excerpts are partial, and the worked example has not received independent human review.','No confirmed Zidane exposure, account inventory, architecture, or initial Sandworm intrusion method is established.','Shared broad technique does not imply shared infrastructure, attribution, or independent corroboration.']
 };
 return {view,draft};
}
