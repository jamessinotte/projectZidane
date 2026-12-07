/* Project Zidane: browser-independent records, rules, review and interchange. */
export const VERSION = '1.0.0';
export const DECISIONS = ['retain', 'defer', 'exclude'];
export const RELEVANCE = ['directly relevant', 'strongly analogous', 'generally instructive', 'background'];
export const CONFIDENCE = ['unassessed', 'low', 'medium', 'high'];
export const CONNECTIONS = ['unknown', 'established', 'analogous', 'none'];
export const EVIDENCE = ['unchecked', 'supports', 'unclear', 'unsupported'];
// A small, explicit subset of MISP's category/type combinations.
export const MISP_TYPES = {'domain':'External analysis', 'ip-src':'External analysis', 'ip-dst':'External analysis', 'url':'External analysis', 'sha256':'External analysis', 'filename':'External analysis', 'text':'External analysis'};
export const CAUSES = ['interface', 'unclear source', 'missing Zidane information', 'unclear rule', 'reasonable difference in judgment'];
export const KINDS = ['profile', 'rules', 'source', 'candidate', 'baseline', 'run', 'disagreement'];
const SCALARS = new Set(['relevance', 'connection_status', 'evidence_confidence.level', 'relevance_confidence.level']);
const LISTS = new Set(['tags', 'profile_categories']);
const FIELDS = new Set([...SCALARS, ...LISTS]);
const OPS = new Set(['equals', 'in', 'contains_any', 'has_value']);
const forbidden = new Set(['__proto__', 'constructor', 'prototype']);
const own = (object, key) => Object.hasOwn(object, key);
export const clone = value => structuredClone(value);
export const now = () => new Date().toISOString();
export const newId = prefix => `${prefix}-${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`;
export const identity = value => value.trim().toLowerCase().replaceAll('ß', 'ss').replaceAll('ς', 'σ');
const text = value => typeof value === 'string';
const present = value => text(value) && value.trim().length > 0;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function requireThat(condition, message) { if (!condition) throw new Error(message); }
function safeId(value) { requireThat(present(value) && value.length <= 200 && !forbidden.has(value), 'Invalid record ID.'); return value; }
const equal = (a, b) => canonical(a) === canonical(b);

export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(', ')}]`;
  if (object(value)) return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}: ${canonical(value[k])}`).join(', ')}}`;
  requireThat(value === null || text(value) || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)), 'Records must contain finite JSON values.');
  return JSON.stringify(value);
}
export async function fingerprint(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(value)));
  return [...new Uint8Array(digest)].map(n => n.toString(16).padStart(2, '0')).join('');
}
export function validUrl(value) {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) && Boolean(url.hostname) && !url.username && !url.password; } catch { return false; }
}
export function blankAssessment() {
  return {
    evidence_status: 'unchecked', evidence_reason: '', required_access: '', profile_asset_ids: [],
    connection_status: 'unknown', connection_reason: '', zidane_pathway: '', consequence: '', next_step: '', solution_specifics: '',
    targetable_function: '', defensive_requirement: '', intelligence_requirement: '', assumptions: '', unknowns: '',
    essential_unknowns: true, relevance: 'generally instructive',
    evidence_confidence: {level: 'unassessed', reason: ''}, relevance_confidence: {level: 'unassessed', reason: ''},
    tags: [], attack_ids: [], notes: '', misp_type: '', misp_value: '', analyst_decision: '', decision_reason: '',
  };
}
export function mergedAssessment(value = {}) {
  const result = blankAssessment();
  for (const key of Object.keys(result)) if (own(value, key)) result[key] = clone(value[key]);
  return result;
}
export function validateProfile(profile) {
  requireThat(object(profile), 'The profile must be a JSON object.');
  safeId(profile.version);
  requireThat(Array.isArray(profile.assets), 'Profile assets must be a list.');
  for (const field of ['name', 'notes']) requireThat(text(profile[field] ?? ''), `Profile ${field} must be text.`);
  const seen = new Set();
  for (const asset of profile.assets) {
    requireThat(object(asset), 'Every profile entry must be an object.');
    for (const field of ['id', 'name', 'category', 'status', 'description', 'basis']) requireThat(present(asset[field]), `Every profile entry needs a nonempty ${field}.`);
    safeId(asset.id);
    requireThat(!seen.has(asset.id), 'Profile entry IDs must be unique.'); seen.add(asset.id);
    requireThat(['confirmed', 'assumption', 'absent'].includes(asset.status), 'Unknown profile status.');
  }
}
export function validateQuestions(questions) {
  requireThat(Array.isArray(questions) && questions.length === 7 && questions.every(present) && new Set(questions).size === 7, 'Provide seven distinct, nonempty summary questions.');
}
export function validateRules(ruleset) {
  requireThat(object(ruleset), 'The instruction set must be a JSON object.'); safeId(ruleset.version);
  requireThat(Array.isArray(ruleset.rules), 'Rules must be a list.');
  requireThat(typeof (ruleset.require_translation_fields ?? false) === 'boolean', 'require_translation_fields must be true or false.');
  requireThat(typeof (ruleset.analyst_decides ?? false) === 'boolean' && typeof (ruleset.allow_instructive_retention ?? false) === 'boolean', 'Rule policy flags must be true or false.');
  const seen = new Set();
  for (const rule of ruleset.rules) {
    requireThat(object(rule), 'Every rule must be an object.');
    for (const key of ['id', 'name', 'reason']) requireThat(present(rule[key]), `Every rule needs a nonempty ${key}.`);
    safeId(rule.id); requireThat(!seen.has(rule.id), 'Rule IDs must be unique.'); seen.add(rule.id);
    requireThat(DECISIONS.includes(rule.decision), 'Use retain, defer or exclude as the decision.');
    requireThat(typeof (rule.enabled ?? true) === 'boolean', 'Rule enabled must be true or false.');
    requireThat(Array.isArray(rule.all) && rule.all.length > 0, 'Every rule needs at least one condition under all.');
    for (const c of rule.all) {
      requireThat(object(c) && text(c.field) && FIELDS.has(c.field), 'Unsupported rule field.');
      requireThat(text(c.op) && OPS.has(c.op), 'Unsupported rule operator.');
      requireThat(!(LISTS.has(c.field) && ['equals', 'in'].includes(c.op)), 'List fields use contains_any or has_value.');
      requireThat(!(SCALARS.has(c.field) && c.op === 'contains_any'), 'contains_any requires a list field.');
      if (['in', 'contains_any'].includes(c.op)) requireThat(Array.isArray(c.value) && c.value.every(text), 'This operator needs a list of strings.');
      if (c.op === 'equals') requireThat(text(c.value), 'equals needs a string value.');
      if (c.op === 'has_value') requireThat(typeof c.value === 'boolean', 'has_value needs true or false.');
    }
  }
}
export function validateAssessment(a) {
  requireThat(object(a), 'The assessment must be an object.');
  for (const [field, options] of [['evidence_status', EVIDENCE], ['connection_status', CONNECTIONS], ['relevance', RELEVANCE]]) requireThat(options.includes(a[field]), `Invalid ${field}.`);
  for (const field of ['profile_asset_ids', 'tags', 'attack_ids']) requireThat(Array.isArray(a[field]) && a[field].every(text), `${field} must be a list of strings.`);
  for (const field of ['evidence_confidence', 'relevance_confidence']) requireThat(object(a[field]) && CONFIDENCE.includes(a[field].level) && text(a[field].reason), `Invalid ${field}.`);
  requireThat(typeof a.essential_unknowns === 'boolean', 'essential_unknowns must be true or false.');
  for (const key of Object.keys(blankAssessment()).filter(k => typeof blankAssessment()[k] === 'string' && !['evidence_status', 'connection_status', 'relevance'].includes(k))) requireThat(text(a[key]), `${key} must be text.`);
  requireThat(a.analyst_decision === '' || DECISIONS.includes(a.analyst_decision), 'Choose retain, defer, or exclude.');
  requireThat(!a.analyst_decision || present(a.decision_reason), 'Explain the analyst decision.');
  requireThat(Boolean(a.misp_type) === Boolean(a.misp_value.trim()), 'Choose both a MISP attribute type and a value, or leave both empty.');
  if (a.misp_type) {
    requireThat(own(MISP_TYPES, a.misp_type), 'Choose a supported MISP attribute type.');
    const value = a.misp_value.trim();
    if (a.misp_type === 'sha256') requireThat(/^[a-f0-9]{64}$/i.test(value), 'A SHA-256 value must contain exactly 64 hexadecimal characters.');
    if (a.misp_type === 'url') requireThat(validUrl(value), 'A URL attribute must be a valid HTTP or HTTPS URL.');
    if (a.misp_type === 'domain') {
      let valid = false;
      try { const u = new URL(`https://${value}/`); valid = !/[\s/@:?#]/.test(value) && u.hostname.includes('.'); } catch {}
      requireThat(valid, 'Enter a domain such as example.org, without a URL path.');
    }
    if (['ip-src','ip-dst'].includes(a.misp_type)) {
      const parts = value.split('.');
      let valid = parts.length === 4 && parts.every(p => /^\d{1,3}$/.test(p) && Number(p) <= 255);
      if (value.includes(':')) { try { const u = new URL(`http://[${value}]/`); valid = u.hostname.startsWith('['); } catch { valid = false; } }
      requireThat(valid, 'Enter a valid IPv4 or IPv6 address.');
    }
  }
}
export function retentionIssues(candidate, assessment, profile, sources, requireTranslation = false, rules = {}) {
  const a = mergedAssessment(assessment), issues = [], source = own(sources, candidate.source_id) ? sources[candidate.source_id] : null;
  const lesson = rules.allow_instructive_retention === true && a.relevance === 'generally instructive';
  if (!source || !present(source.title) || !present(source.url)) issues.push('A named source and source link or reference are required.');
  for (const [key, label] of [['source_location', 'Source location'], ['quote', 'Original passage'], ['observation', 'Reported observation']]) if (!present(candidate[key])) issues.push(`${label} is missing.`);
  if (a.evidence_status !== 'supports') issues.push('An analyst must check that the passage supports the observation.');
  for (const [key, label] of [['evidence_reason', 'Explanation of evidence support'], ['required_access', 'Required access'], ['connection_reason', 'Explanation of the profile connection'], ['zidane_pathway', 'Possible Zidane pathway'], ['consequence', 'Possible consequence'], ['next_step', 'Useful client action or question']]) if (!present(a[key])) issues.push(`${label} is missing.`);
  if (!['established', 'analogous'].includes(a.connection_status) && !(lesson && a.connection_status === 'unknown')) issues.push('The profile connection is unknown or has been ruled out.');
  if (!a.profile_asset_ids.length) issues.push('Select at least one supporting Zidane profile entry.');
  for (const id of a.profile_asset_ids) {
    const asset = profile.assets.find(p => p.id === id);
    if (!asset) issues.push(`Profile entry ${id} is not in the frozen profile.`);
    else if (asset.status !== 'confirmed' && !(lesson && asset.status === 'assumption' && present(a.assumptions) && present(a.unknowns))) issues.push(lesson?`Profile entry '${asset.name}' is ${asset.status}; establish the required company detail or clearly describe the assumption and unknown.`:`Profile entry '${asset.name}' is ${asset.status}; establish the required company detail first.`);
  }
  if (a.essential_unknowns && !(lesson && present(a.unknowns))) issues.push('An essential evidence or company detail is still unknown.');
  if (a.relevance === 'background') issues.push('Background context stays separate from retained findings.');
  if (requireTranslation) {
    if (!present(a.targetable_function)) issues.push('Name the targetable Zidane function, as required by the translation method.');
    if (!present(a.defensive_requirement) && !present(a.intelligence_requirement)) issues.push('Record a defensive requirement or an intelligence requirement for the client.');
  }
  for (const [key, label] of [['evidence_confidence', 'Evidence confidence'], ['relevance_confidence', 'Relevance confidence']]) if (a[key].level === 'unassessed' || !present(a[key].reason)) issues.push(`${label} needs a level and explanation.`);
  return issues;
}
function matches(c, a, profile) {
  const actual = c.field === 'profile_categories' ? profile.assets.filter(p => a.profile_asset_ids.includes(p.id)).map(p => p.category) : c.field.split('.').reduce((v, k) => v?.[k], a);
  if (c.op === 'equals') return actual === c.value;
  if (c.op === 'in') return c.value.includes(actual);
  if (c.op === 'contains_any') return Array.isArray(actual) && actual.some(v => c.value.includes(v));
  return (Array.isArray(actual) ? actual.length > 0 : Boolean(actual)) === c.value;
}
export function evaluate(candidate, value, profile, rules, sources) {
  validateRules(rules); const a = mergedAssessment(value); validateAssessment(a);
  const issues = retentionIssues(candidate, a, profile, sources, rules.require_translation_fields ?? false, rules);
  let decision = 'defer', reason = 'Complete the assessment and resolve the listed gaps.', matched = 'guard:incomplete', context = false;
  if (a.evidence_status === 'unsupported' && present(a.evidence_reason)) [decision, reason, matched] = ['exclude', `The source does not support the proposed observation: ${a.evidence_reason}`, 'guard:unsupported'];
  else if (a.relevance === 'background' && present(a.connection_reason)) [decision, reason, matched, context] = ['exclude', `Keep as context: ${a.connection_reason}`, 'guard:context', true];
  else if (a.connection_status === 'none' && present(a.connection_reason) && a.evidence_status === 'supports' && present(a.evidence_reason)) [decision, reason, matched] = ['exclude', `No relevant connection in the documented profile: ${a.connection_reason}`, 'guard:no-connection'];
  else if (!issues.length) {
    reason = 'No enabled rule matched; analyst follow-up is required.'; matched = 'fallback:no-match';
    for (const rule of rules.rules) if ((rule.enabled ?? true) && rule.all.every(c => matches(c, a, profile))) { [decision, reason, matched] = [rule.decision, rule.reason, rule.id]; break; }
  }
  const result = {decision, reason, matched_rule: matched, retention_issues: issues, context_only: context, rules_version: rules.version, profile_version: profile.version};
  if (!rules.analyst_decides) return result;
  if (a.analyst_decision === 'retain') requireThat(!issues.length && a.relevance !== 'background', `Cannot retain until these gaps are addressed: ${issues.join(' ')}`);
  return {...result, suggested_decision:result.decision, suggested_reason:result.reason, awaiting_decision:!a.analyst_decision,
    decision:a.analyst_decision || 'defer',
    reason:a.analyst_decision ? a.decision_reason.trim() : 'Choose and explain your decision before finishing the analysis.',
    context_only:a.analyst_decision === 'exclude' && a.relevance === 'background'};
}

export function emptyWorkspace() {
  return {schema: 'zidane.frontend.workspace.v1', id: newId('workspace'), created_at: now(), collections: Object.fromEntries(KINDS.map(k => [k, {}])), audit: [], imports: []};
}
export class ConflictError extends Error {}
export class Repository {
  constructor(state) { this.state = state; }
  get(kind, id) { requireThat(KINDS.includes(kind) && own(this.state.collections[kind], id), `Unknown ${kind}: ${id}`); return clone(this.state.collections[kind][id]); }
  list(kind) { requireThat(KINDS.includes(kind), 'Unknown record kind.'); return clone(Object.values(this.state.collections[kind])).sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id)); }
  save(kind, id, data, actor, action, expected = 0, immutable = false) {
    requireThat(KINDS.includes(kind), 'Unknown record kind.'); safeId(id); requireThat(present(actor), 'An analyst or reviewer name is required.'); canonical(data);
    const records = this.state.collections[kind], current = own(records, id) ? records[id] : null;
    if (immutable && current) throw new ConflictError('This version is frozen. Save a new version instead.');
    if ((current?.revision ?? 0) !== expected) throw new ConflictError('This record changed. Reload the current record before saving.');
    const at = now(), revision = expected + 1, record = {id, revision, data: clone(data), updated_at: at};
    let payload = clone(data), format = 'record-snapshot';
    if (kind === 'run' && current) {
      payload = {};
      for (const key of Object.keys(data)) if (!equal(current.data[key] ?? null, data[key])) {
        if (['assessments', 'reviews', 'summary'].includes(key)) payload[key] = Object.fromEntries(Object.entries(data[key]).filter(([k, v]) => !equal(current.data[key]?.[k] ?? null, v)));
        else payload[key] = clone(data[key]);
      }
      format = 'record-patch';
    }
    records[id] = record;
    this.state.audit.push({sequence: this.state.audit.length + 1, at, actor: actor.trim(), action, kind, subject_id: id, revision, format, payload});
    return clone(record);
  }
  audit(ids) { return clone(this.state.audit.filter(entry => !ids || ids.includes(entry.subject_id))); }
}
export function saveProfile(repo, profile, actor) { validateProfile(profile); return repo.save('profile', profile.version, profile, actor, 'profile.version.created', 0, true); }
export function saveRules(repo, rules, actor) { validateRules(rules); validateQuestions(rules.questions); requireThat(typeof (rules.questions_confirmed ?? false) === 'boolean', 'questions_confirmed must be true or false.'); return repo.save('rules', rules.version, rules, actor, 'rules.version.created', 0, true); }
export async function freezeCase(repo, campaign, name, profileVersion, ruleVersion, actor, candidateIds = null) {
  requireThat(present(campaign) && present(name), 'A case name and campaign are required.');
  let candidates;
  if (candidateIds === null) candidates = repo.list('candidate').map(r => r.data).filter(c => c.campaign === campaign);
  else {
    requireThat(Array.isArray(candidateIds) && new Set(candidateIds).size === candidateIds.length, 'Choose each passage only once.');
    candidates = candidateIds.map(id => repo.get('candidate', id).data);
    requireThat(candidates.every(c => c.campaign === campaign), 'Each passage must belong to this campaign.');
  }
  if (candidateIds === null) candidates.sort((a, b) => a.id.localeCompare(b.id));
  const sources = Object.fromEntries(repo.list('source').filter(r => candidates.some(c => c.source_id === r.id)).map(r => [r.id, r.data]));
  requireThat(candidates.every(c => own(sources, c.source_id)), 'Every candidate must reference a registered source.');
  const profile = repo.get('profile', profileVersion).data, ruleset = repo.get('rules', ruleVersion).data;
  validateProfile(profile); validateRules(ruleset); validateQuestions(ruleset.questions);
  const inputs = {campaign, profile, ruleset, sources, candidates};
  const baseline = {id: newId('case'), name: name.trim(), created_at: now(), created_by: actor, fingerprint: await fingerprint(inputs), ...inputs};
  return repo.save('baseline', baseline.id, baseline, actor, 'case.frozen', 0, true);
}
export async function createCaseFromReport(repo, input, actor) {
  requireThat(object(input) && present(input.name) && validUrl(input.url), 'Enter a case name and a valid HTTP or HTTPS source link.');
  requireThat(Array.isArray(input.passages), 'Passages must be a list.');
  for (const p of input.passages) {
    requireThat(object(p) && present(p.quote) && present(p.observation), 'Each passage needs the report’s words and an observation.');
    for (const k of ['title','location']) requireThat(text(p[k] ?? ''), `Passage ${k} must be text.`);
  }
  // Validate versions before adding any records. The UI commits this in one browser transaction.
  validateProfile(repo.get('profile', input.profileVersion).data);
  const rules = repo.get('rules', input.ruleVersion).data; validateRules(rules); validateQuestions(rules.questions);
  const campaign = input.name.trim(), sourceId = newId('source');
  const source = {id:sourceId, title:(input.sourceTitle ?? '').trim() || campaign, publisher:(input.publisher ?? '').trim() || 'Not supplied', published:(input.published ?? '').trim() || 'Unknown', url:input.url.trim(), coverage:input.passages.length?'partial':'not reviewed', coverage_notes:'Saved website link and selected findings; full report coverage is not established.', synthetic:false};
  repo.save('source', sourceId, source, actor, 'source.saved');
  const ids = input.passages.map((p, index) => {
    const id = newId('candidate');
    const candidate = {id, campaign, title:(p.title ?? '').trim() || `Passage ${index+1}`, source_id:sourceId, source_location:(p.location || '').trim(), quote:p.quote.trim(), observation:p.observation.trim(), preparer_notes:''};
    repo.save('candidate', id, candidate, actor, 'candidate.saved');
    return id;
  });
  if (!ids.length) {
    const profile = repo.get('profile', input.profileVersion).data, ruleset = rules, sources = {[sourceId]:source}, candidates = [];
    const baseline = {id:newId('case'), name:campaign, created_at:now(), created_by:actor, fingerprint:await fingerprint({campaign,profile,ruleset,sources,candidates}), campaign,profile,ruleset,sources,candidates};
    return repo.save('baseline', baseline.id, baseline, actor, 'case.frozen', 0, true);
  }
  return freezeCase(repo, campaign, campaign, input.profileVersion, input.ruleVersion, actor, ids);
}
export function createRun(repo, baselineId, name, analyst) {
  const baseline = repo.get('baseline', baselineId).data;
  requireThat(present(name), 'A run name is required.');
  const run = {id: newId('run'), name: name.trim(), baseline_id: baselineId, campaign: baseline.campaign, analyst: analyst.trim(), status: 'draft', started_at: now(), completed_at: null, elapsed_minutes: null, assessments: {}, reviews: {}, summary: {}, validation: null};
  return repo.save('run', run.id, run, analyst, 'run.created');
}
function ownedDraft(run, actor) {
  requireThat(identity(run.analyst) === identity(actor), 'Choose your own analyst run.');
  requireThat(run.status === 'draft', 'Completed analyses are frozen. Create a new run to repeat the analysis.');
}
// Append evidence by making a new snapshot for this draft. Previous snapshots,
// completed runs and other analysts' work remain unchanged.
export async function addPassagesToDraft(repo, runId, passages, actor, expected, sourceInput = null) {
  const record = repo.get('run', runId), run = record.data; ownedDraft(run, actor);
  if (record.revision !== expected) throw new ConflictError('This analysis changed. Reload before adding evidence.');
  requireThat(Array.isArray(passages) && (passages.length > 0 || sourceInput), 'Add at least one source or finding.');
  for (const p of passages) {
    requireThat(object(p) && present(p.quote) && present(p.observation), 'Each passage needs the report’s words and an observation.');
    for (const key of ['title','location']) requireThat(text(p[key] ?? ''), `Passage ${key} must be text.`);
  }
  const original = repo.get('baseline', run.baseline_id).data;
  const sources = {...original.sources};
  let sourceId = Object.keys(sources)[0], newSource = null, updatedSource = null;
  if(sourceInput){
    requireThat(validUrl(sourceInput.url), 'Enter a valid source website URL.');
    const url = new URL(sourceInput.url.trim()); url.hash='';
    sourceId=Object.keys(sources).find(id=>{try{const existing=new URL(sources[id].url);existing.hash='';return existing.href===url.href;}catch{return false;}});
    if(!sourceId){
      sourceId=newId('source');
      newSource={id:sourceId,title:(sourceInput.title??'').trim()||url.hostname+url.pathname,publisher:(sourceInput.publisher??'').trim()||url.hostname,published:'Unknown',url:sourceInput.url.trim(),coverage:passages.length?'partial':'not reviewed',coverage_notes:'Saved website link and selected findings; full coverage is not established.',synthetic:false};
      sources[sourceId]=newSource;
    }else requireThat(passages.length>0,'This source is already saved. Analyze it to add new findings.');
  }
  requireThat(sourceId, 'This case has no source. Add a source link first.');
  // Adding evidence changes only the new snapshot, not the previous frozen input.
  // A saved link with newly collected evidence is now partial coverage, never complete.
  if(!newSource && passages.length && sources[sourceId].coverage==='not reviewed'){
    const patch=s=>({...s,coverage:'partial',coverage_notes:'Selected source passages saved. Full report coverage is not established.'});
    sources[sourceId]=patch(sources[sourceId]);
    const current=repo.list('source').find(s=>s.id===sourceId);
    if(current&&current.data.coverage==='not reviewed'&&current.data.url===sources[sourceId].url)updatedSource={...current,data:patch(current.data)};
  }
  const added = passages.map((p, index) => ({id:newId('candidate'),campaign:original.campaign,title:(p.title??'').trim() || `Passage ${original.candidates.length+index+1}`,source_id:sourceId,source_location:(p.location??'').trim(),quote:p.quote.trim(),observation:p.observation.trim(),preparer_notes:''}));
  const candidates = [...original.candidates, ...added], {campaign,profile,ruleset} = original;
  const next = {...original,id:newId('case'),supersedes:original.id,created_at:now(),created_by:actor,sources,candidates,fingerprint:await fingerprint({campaign,profile,ruleset,sources,candidates})};
  await validateBaseline(next);
  if(newSource)repo.save('source',sourceId,newSource,actor,'source.saved');
  else if(updatedSource)repo.save('source',sourceId,updatedSource.data,actor,'source.coverage.updated',updatedSource.revision);
  for (const candidate of added) repo.save('candidate',candidate.id,candidate,actor,'candidate.saved');
  repo.save('baseline',next.id,next,actor,'case.evidence-added',0,true);
  run.baseline_id = next.id;
  return repo.save('run',runId,run,actor,'case.evidence-added',expected);
}
function getCandidate(baseline, id) { const candidate = baseline.candidates.find(c => c.id === id); requireThat(candidate, 'Candidate is not in this frozen case.'); return candidate; }
export function saveAssessment(repo, runId, candidateId, value, actor, expected) {
  const run = repo.get('run', runId).data; ownedDraft(run, actor);
  const b = repo.get('baseline', run.baseline_id).data, candidate = getCandidate(b, candidateId), a = mergedAssessment(value);
  validateAssessment(a); a.evaluation = evaluate(candidate, a, b.profile, b.ruleset, b.sources); a.saved_at = now();
  run.assessments[candidateId] = a;
  return repo.save('run', runId, run, actor, 'assessment.saved', expected);
}
export function saveSummary(repo, runId, answers, actor, expected) {
  const run = repo.get('run', runId).data; ownedDraft(run, actor);
  requireThat(object(answers) && Object.entries(answers).every(([k, v]) => /^[0-6]$/.test(k) && text(v)), 'Summary answers must use question indexes 0 through 6 and text values.');
  run.summary = clone(answers); return repo.save('run', runId, run, actor, 'summary.saved', expected);
}
export function completeRun(repo, runId, minutes, actor, expected) {
  const run = repo.get('run', runId).data; ownedDraft(run, actor);
  const b = repo.get('baseline', run.baseline_id).data;
  requireThat(b.candidates.every(c => own(run.assessments, c.id)), 'Save an assessment for every candidate before completing the run.');
  if (b.ruleset.analyst_decides) requireThat(b.candidates.every(c => present(run.assessments[c.id]?.analyst_decision) && present(run.assessments[c.id]?.decision_reason)), 'Choose and explain your decision for every passage before finishing.');
  requireThat(b.ruleset.questions.every((_, i) => present(run.summary[String(i)])), 'Answer all seven summary prompts; state explicit unknowns where needed.');
  requireThat(typeof minutes === 'number' && Number.isFinite(minutes) && minutes >= 0 && minutes < 1000000, 'Enter a nonnegative, finite completion time in minutes.');
  Object.assign(run, {status: 'complete', completed_at: now(), elapsed_minutes: minutes});
  return repo.save('run', runId, run, actor, 'run.completed', expected);
}
export function reviewCandidate(repo, runId, candidateId, decision, reason, reviewer, expected) {
  const run = repo.get('run', runId).data;
  requireThat(run.status === 'complete', 'Only completed runs enter review.');
  requireThat(identity(reviewer) !== identity(run.analyst), 'Use a different person to independently review this run.');
  requireThat(DECISIONS.includes(decision) && present(reason), 'A valid review decision and recorded reason are required.');
  const b = repo.get('baseline', run.baseline_id).data, candidate = getCandidate(b, candidateId), a = run.assessments[candidateId];
  requireThat(a, 'The candidate has no saved assessment.');
  const issues = retentionIssues(candidate, a, b.profile, b.sources, b.ruleset.require_translation_fields ?? false, b.ruleset);
  requireThat(decision !== 'retain' || !issues.length, `Cannot retain this record until its evidence and profile gaps are resolved in a new analysis: ${issues.join(' ')}`);
  const history = run.reviews[candidateId] ?? [], previous = history.at(-1)?.decision ?? a.evaluation.decision;
  history.push({id: newId('review'), at: now(), reviewer: reviewer.trim(), decision, reason: reason.trim(), previous_decision: previous});
  run.reviews[candidateId] = history;
  if (run.validation) { run.validation_history = [...(run.validation_history ?? []), run.validation]; run.validation = null; }
  return repo.save('run', runId, run, reviewer, 'review.recorded', expected);
}
export function saveValidation(repo, runId, values, reviewer, expected) {
  const run = repo.get('run', runId).data, b = repo.get('baseline', run.baseline_id).data;
  requireThat(run.status === 'complete' && identity(reviewer) !== identity(run.analyst), 'A different reviewer must assess a completed run.');
  requireThat(b.candidates.every(c => run.reviews[c.id]?.length), 'Review all candidates, including exclusions, before scoring the case.');
  validateMeasurements(values);
  if (run.validation) run.validation_history = [...(run.validation_history ?? []), run.validation];
  run.validation = {...clone(values), reviewer: reviewer.trim(), at: now()};
  return repo.save('run', runId, run, reviewer, 'validation.recorded', expected);
}
function validateMeasurements(values) {
  requireThat(object(values), 'Reviewer measurements must be an object.');
  for (const key of ['traceability', 'usefulness']) requireThat(Number.isInteger(values[key]) && values[key] >= 1 && values[key] <= 5 && present(values[`${key}_reason`]), 'Both reviewer scores need a 1–5 value and explanation.');
  for (const key of ['unsupported_initial', 'unsupported_remaining', 'missed_relevant', 'unanswered_questions']) requireThat(Number.isInteger(values[key]) && values[key] >= 0, 'Validation counts must be nonnegative integers.');
  requireThat(values.unanswered_questions <= 7, 'Unanswered sponsor questions must be between 0 and 7.');
  requireThat(values.unsupported_remaining <= values.unsupported_initial, 'Remaining unsupported claims cannot exceed those found initially.');
  requireThat(present(values.notes), 'Record the review scope and limitations in the notes.');
}
export function effectiveEvaluation(run, candidateId, reviewed = false) {
  const a = run.assessments[candidateId];
  if (!a) return {decision: 'unassessed', reason: 'No saved assessment.', context_only: false};
  const evaluation = clone(a.evaluation), history = run.reviews[candidateId] ?? [];
  if (reviewed && history.length) Object.assign(evaluation, {decision: history.at(-1).decision, reason: history.at(-1).reason, reviewed_by: history.at(-1).reviewer});
  return evaluation;
}
export function compareRuns(repo, leftId, rightId) {
  requireThat(leftId !== rightId, 'Choose two different analyst runs.');
  const left = repo.get('run', leftId).data, right = repo.get('run', rightId).data;
  requireThat(left.status === 'complete' && right.status === 'complete', 'Complete both independent runs before comparing them.');
  requireThat(identity(left.analyst) !== identity(right.analyst), 'Independent agreement needs two different analysts.');
  requireThat(left.baseline_id === right.baseline_id, 'Compare runs from the same frozen case, profile, rules and evidence set.');
  const b = repo.get('baseline', left.baseline_id).data, rows = []; let mappingBoth = 0, mappingAgree = 0;
  for (const c of b.candidates) {
    const a = left.assessments[c.id], d = right.assessments[c.id]; if (!a || !d) continue;
    rows.push({candidate_id: c.id, title: c.title, left: a.evaluation.decision, right: d.evaluation.decision, agrees: a.evaluation.decision === d.evaluation.decision, left_reason: a.evaluation.reason, right_reason: d.evaluation.reason, left_relevance: a.relevance, right_relevance: d.relevance});
    if (a.attack_ids.length && d.attack_ids.length) { mappingBoth++; if (equal([...new Set(a.attack_ids)].sort(), [...new Set(d.attack_ids)].sort())) mappingAgree++; }
  }
  const same = rows.filter(r => r.agrees).length;
  return {left_run: leftId, right_run: rightId, baseline_id: left.baseline_id, n: rows.length, same, agreement_percent: rows.length ? Math.round(10000 * same / rows.length) / 100 : null, missing_in_one_run: [...new Set([...Object.keys(left.assessments), ...Object.keys(right.assessments)])].filter(k => Boolean(left.assessments[k]) !== Boolean(right.assessments[k])), optional_attack_comparable: mappingBoth, optional_attack_agreement_percent: mappingBoth ? Math.round(10000 * mappingAgree / mappingBoth) / 100 : null, rows};
}
export function logDisagreement(repo, comparison, candidateId, cause, note, actor) {
  requireThat(CAUSES.includes(cause) && present(note), 'Choose a cause and explain the disagreement.');
  const current = compareRuns(repo, comparison.left_run, comparison.right_run);
  requireThat(current.rows.some(r => r.candidate_id === candidateId && !r.agrees), 'Choose a candidate whose initial decisions differ.');
  const entry = {id: newId('difference'), at: now(), left_run: current.left_run, right_run: current.right_run, baseline_id: current.baseline_id, candidate_id: candidateId, cause, note: note.trim(), reviewer: actor.trim()};
  return repo.save('disagreement', entry.id, entry, actor, 'disagreement.recorded', 0, true);
}
export function seedWorkspace(seed) {
  const state = emptyWorkspace(), repo = new Repository(state);
  for (const kind of ['profile', 'rules', 'source', 'candidate', 'baseline']) for (const data of seed[kind]) repo.save(kind, data.id ?? data.version, data, 'Setup', `${kind}.created`, 0, ['profile', 'rules', 'baseline'].includes(kind));
  return state;
}

// Add corrected starter cases without changing any existing case or analysis.
export async function addBriefStarterCases(state, seed) {
  const repo = new Repository(state), existing = state.collections.baseline;
  const additions = seed.baseline.filter(item => !own(existing, item.id));
  if (!additions.length) return false;
  for (const item of seed.profile) if (state.collections.profile[item.version] && !equal(state.collections.profile[item.version].data, item)) return false;
  for (const item of seed.rules) if (state.collections.rules[item.version] && !equal(state.collections.rules[item.version].data, item)) return false;
  for (const baseline of additions) await validateBaseline(baseline);
  for (const item of seed.profile) if (!state.collections.profile[item.version]) saveProfile(repo, item, 'Setup');
  for (const item of seed.rules) if (!state.collections.rules[item.version]) saveRules(repo, item, 'Setup');
  for (const kind of ['source','candidate']) for (const item of seed[kind]) if (!own(state.collections[kind], item.id)) repo.save(kind, item.id, item, 'Setup', `${kind}.starter-added`);
  for (const baseline of additions) repo.save('baseline', baseline.id, baseline, 'Setup', 'baseline.brief-added', 0, true);
  return true;
}

export function buildBundle(repo, runId, reviewed = false) {
  const record = repo.get('run', runId), run = record.data, baseline = repo.get('baseline', run.baseline_id).data;
  const records = baseline.candidates.map(c => ({candidate: c, source: baseline.sources[c.source_id], assessment: run.assessments[c.id] ?? null, initial_evaluation: effectiveEvaluation(run, c.id), effective_evaluation: effectiveEvaluation(run, c.id, reviewed), review_history: run.reviews[c.id] ?? []}));
  const counts = {}; for (const r of records) counts[r.effective_evaluation.decision] = (counts[r.effective_evaluation.decision] ?? 0) + 1;
  const changed = records.some(r => r.review_history.length && r.review_history.at(-1).decision !== r.initial_evaluation.decision);
  const validation = run.validation, applies = validation ? reviewed || !changed : null;
  let status = 'not assessed';
  if (validation) {
    const met = validation.traceability >= 4 && validation.usefulness >= 4 && validation.unsupported_remaining === 0 && validation.unanswered_questions === 0 && records.every(r => r.review_history.length);
    status = applies ? (met ? 'reviewer targets met' : 'reviewer targets not met') : 'initial output not validated; scores apply to revised reviewer decisions';
    if (!baseline.ruleset.questions_confirmed) status += '; exact sponsor questions still need confirmation';
  }
  const disagreements = repo.list('disagreement').map(r => r.data).filter(r => [r.left_run, r.right_run].includes(runId));
  return {schema: 'zidane.run.v1', generated_at: now(), reviewed_view: reviewed, decision_view: reviewed ? 'latest reviewer decisions where available' : 'initial analyst decisions', run_revision: record.revision, run, baseline, records, counts,
    quality: {reviewed_candidates: records.filter(r => r.review_history.length).length, total_candidates: records.length, target_status: status, validation_scope: validation ? 'latest reviewer decisions' : null, validation_applies_to_view: applies, summary_affected_by_review_changes: reviewed && changed, source_coverage_complete: Object.keys(baseline.sources).length > 0 && Object.values(baseline.sources).every(s => s.coverage === 'complete'), notice: 'Agreement is not correctness. Starter excerpts are not complete source coverage. No claim is made that either actor targets Zidane.'},
    disagreements, audit: repo.audit([runId, baseline.id, ...disagreements.map(d => d.id)]), imported_audit: clone(repo.state.imports.filter(i => i.run_id === runId))};
}
export const jsonText = value => `${JSON.stringify(value, null, 2)}\n`;
function csvCell(value) {
  let s = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/^[\s]*[=+@-]/u.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
}
export function csvText(bundle) {
  const fields = ['run_id','run_name','analyst','run_status','baseline_id','baseline_fingerprint','campaign','rules_version','profile_version','candidate_id','title','source_id','source_title','source_url','publisher','published','source_coverage','source_coverage_notes','source_location','quote','observation',...Object.keys(blankAssessment()),'initial_decision','initial_reason','effective_decision','effective_reason','matched_rule','context_only','retention_issues','review_history'];
  const {run, baseline: b} = bundle;
  const rows = bundle.records.map(item => {
    const c = item.candidate, s = item.source, a = item.assessment ?? {}, initial = item.initial_evaluation, final = item.effective_evaluation;
    const row = {run_id: run.id, run_name: run.name, analyst: run.analyst, run_status: run.status, baseline_id: b.id, baseline_fingerprint: b.fingerprint, campaign: b.campaign, rules_version: b.ruleset.version, profile_version: b.profile.version, candidate_id: c.id, title: c.title, source_id: s.id, source_title: s.title, source_url: s.url, publisher: s.publisher, published: s.published, source_coverage: s.coverage, source_coverage_notes: s.coverage_notes, source_location: c.source_location, quote: c.quote, observation: c.observation, initial_decision: initial.decision, initial_reason: initial.reason, effective_decision: final.decision, effective_reason: final.reason, matched_rule: initial.matched_rule, context_only: initial.context_only, retention_issues: initial.retention_issues ?? [], review_history: item.review_history};
    for (const key of Object.keys(blankAssessment())) row[key] = a[key] ?? '';
    return fields.map(k => csvCell(row[k])).join(',');
  });
  return `\uFEFF${fields.map(csvCell).join(',')}\r\n${rows.length ? `${rows.join('\r\n')}\r\n` : ''}`;
}
const mdSafe = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export function markdownText(bundle) {
  const {run, baseline: b} = bundle;
  const out = [`# ${mdSafe(b.campaign)} case study`, '', `Run: ${mdSafe(run.name)} (${run.id})`, '', `Analyst: ${mdSafe(run.analyst)} · Status: ${run.status}`, '', `Profile ${b.profile.version} · Rules ${b.ruleset.version} · Case ${b.id}`, '', `Fingerprint: ${b.fingerprint}`, '', `Decision view: ${bundle.decision_view}`, '', 'This report separates source evidence from analyst judgments. It does not establish that the campaign targets Zidane.', '', '## Decision counts', '', ...['retain','defer','exclude','unassessed'].map(d => `- ${d}: ${bundle.counts[d] ?? 0}`), '', 'Zero retained findings is valid. No fixed finding count is required.', '', '## Source coverage', ''];
  for (const s of Object.values(b.sources)) out.push(`### ${mdSafe(s.title)}`, '', mdSafe(s.url), '', `${mdSafe(s.publisher)} · ${mdSafe(s.published)}`, '', `Coverage: ${s.coverage}. ${mdSafe(s.coverage_notes)}`, '');
  out.push('## Initial analyst campaign summary', '', 'These answers are frozen initial analyst judgments; reviewer changes do not rewrite them.', '');
  if (bundle.quality.summary_affected_by_review_changes) out.push('Reviewer decisions differ from the initial analysis. Recheck these initial answers against the revised findings before using them as a final client summary.', '');
  if (!b.ruleset.questions_confirmed) out.push('The seven prompts are provisional. Replace them with the sponsor’s exact questions before sponsor validation.', '');
  b.ruleset.questions.forEach((q, i) => out.push(`### ${i + 1}. ${mdSafe(q)}`, '', mdSafe(run.summary[String(i)] || 'Unknown — the analyst has not answered this question.'), ''));
  for (const [decision, heading] of [['retain','Retained findings'],['defer','Deferred questions'],['exclude','Exclusions and background context'],['unassessed','Unassessed evidence']]) {
    out.push(`## ${heading}`, ''); const items = bundle.records.filter(i => i.effective_evaluation.decision === decision);
    if (!items.length) out.push('None.', '');
    for (const item of items) {
      const c = item.candidate, s = item.source, a = item.assessment ?? {};
      out.push(`### ${c.id} — ${mdSafe(c.title)}`, '', '**Source evidence**', '', `${mdSafe(s.title)} · ${mdSafe(c.source_location)}`, '', mdSafe(s.url), '', ...c.quote.split('\n').map(line => `> ${mdSafe(line)}`), '', `Reported observation: ${mdSafe(c.observation)}`, '', '**Analyst judgment**', '');
      for (const [key, label] of [['required_access','Required access'],['profile_asset_ids','Profile entries'],['connection_reason','Profile connection'],['zidane_pathway','Possible Zidane pathway'],['targetable_function','Targetable function'],['consequence','Possible consequence'],['next_step','Action or question'],['solution_specifics','Action details'],['defensive_requirement','Defensive requirement'],['intelligence_requirement','Intelligence requirement'],['assumptions','Assumptions'],['unknowns','Unknowns'],['relevance','Relevance'],['evidence_reason','Source support explanation'],['evidence_confidence','Evidence confidence'],['relevance_confidence','Relevance confidence'],['misp_type','MISP attribute type'],['misp_value','MISP attribute value'],['attack_ids','Optional ATT&CK IDs']]) {
        let value = a[key]; if (object(value)) value = `${value.level} — ${value.reason}`; if (Array.isArray(value)) value = value.join(', ');
        out.push(`${label}: ${mdSafe(value || 'Not recorded.')}`, '');
      }
      out.push(`Initial decision: ${item.initial_evaluation.decision}. ${mdSafe(item.initial_evaluation.reason)}`, '', `Output decision: ${item.effective_evaluation.decision}. ${mdSafe(item.effective_evaluation.reason)}`, '');
      for (const review of item.review_history) out.push(`Review ${review.at} by ${mdSafe(review.reviewer)}: ${review.previous_decision} → ${review.decision}. ${mdSafe(review.reason)}`, '');
    }
  }
  out.push('## Validation', '', bundle.quality.target_status, '', `Reviewed records: ${bundle.quality.reviewed_candidates} / ${bundle.quality.total_candidates}`, '');
  if (run.validation) out.push('Reviewer measurements apply to the latest reviewer decisions.', '', '```json', JSON.stringify(run.validation, null, 2), '```', '');
  else out.push('Reviewer measurements have not been recorded. No campaign validation results are claimed.', '');
  out.push('## Frozen company profile', '', mdSafe(b.profile.notes ?? ''), '');
  for (const a of b.profile.assets) out.push(`- ${mdSafe(a.name)} [${a.status}]: ${mdSafe(a.description)} Basis: ${mdSafe(a.basis)}`);
  out.push('', '## Limitations', '', 'This browser app checks explicit analyst records. It does not verify source support or infer a company architecture. Names are self-declared local workflow labels. Data is stored in this browser and shared only through explicit file export. Source coverage, omissions and factual correctness require human review.', '');
  return out.join('\n');
}

const URL_NAMESPACE = '6ba7b811-9dad-11d1-80b4-00c04fd430c8';
export async function uuid5(namespace, name) {
  const ns = Uint8Array.from(namespace.replaceAll('-', '').match(/../g).map(v => parseInt(v, 16))), encoded = new TextEncoder().encode(name), all = new Uint8Array(ns.length + encoded.length);
  all.set(ns); all.set(encoded, ns.length);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', all)).slice(0, 16); hash[6] = (hash[6] & 15) | 80; hash[8] = (hash[8] & 63) | 128;
  const hex = [...hash].map(n => n.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
// MISP export requires a completed analysis and eligible retained findings.
export function mispReadiness(bundle) {
  const {run, baseline:b}=bundle;
  const reviewed=bundle.records.filter(i=>i.review_history.length).length;
  const retained=bundle.records.filter(i=>i.effective_evaluation.decision==='retain');
  const reviewedRetained=retained.filter(i=>i.review_history.length).length;
  const issues=[];
  if(run.status!=='complete')issues.push('Finish the analysis first.');
  if(!bundle.reviewed_view)issues.push('Use the latest saved decisions for MISP export.');
  if(!retained.length)issues.push('No retained findings to export yet.');
  if(retained.some(i=>retentionIssues(i.candidate,i.assessment,b.profile,b.sources,b.ruleset.require_translation_fields??false,b.ruleset).length))issues.push('A retained finding still has evidence or profile gaps. Resolve it in a new analysis.');
  return {ready:issues.length===0,reviewed,total:bundle.records.length,retained:retained.length,reviewedRetained,analystOnlyRetained:retained.length-reviewedRetained,issues};
}
const mispTag=name=>({name,colour:'#4C829F',exportable:true});
const mispHeading=value=>String(value??'').replace(/[\r\n]+/g,' ').trim().slice(0,250);
const mispMarkdownValue=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('@[','@\\[').replaceAll('![','!\\[').replace(/\r\n?/g,'\n').split('\n').map(line=>'> '+line).join('\n');
export function validateMispImport(payload) {
  // Check the documented new-event import subset; instance-local IDs are assigned by MISP.
  const e=payload?.Event, uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  const timestamp=v=>typeof v==='string'&&/^\d+$/.test(v);
  requireThat(e&&uuid(e.uuid)&&present(e.info)&&e.info.length<=256&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&timestamp(e.timestamp),'Invalid MISP event metadata.');
  requireThat(e.distribution==='0'&&e.published===false&&e.threat_level_id==='4'&&e.sharing_group_id==='0'&&e.disable_correlation===true,'MISP export must remain private, unpublished analytical intelligence.');
  requireThat(['0','1','2'].includes(e.analysis)&&Array.isArray(e.Attribute)&&e.Attribute.length>0&&e.attribute_count===String(e.Attribute.length),'Invalid MISP attribute count or analysis status.');
  const ids=new Set([e.uuid]);const checkId=id=>{requireThat(uuid(id)&&!ids.has(id),'Duplicate or invalid MISP UUID.');ids.add(id);};
  const tags=items=>{requireThat(Array.isArray(items)&&items.every(t=>present(t.name)&&/^#[0-9A-Fa-f]{6}$/.test(t.colour)&&typeof t.exportable==='boolean'),'Invalid MISP tags.');};
  tags(e.Tag);
  for(const a of e.Attribute){
    checkId(a.uuid);requireThat(present(a.value)&&timestamp(a.timestamp)&&a.distribution==='5'&&a.sharing_group_id==='0'&&a.to_ids===false&&a.disable_correlation===true,'Invalid or detection-enabled MISP attribute.');
    requireThat((a.category==='Other'&&a.type==='text')||(a.category==='External analysis'&&(a.type==='link'||own(MISP_TYPES,a.type))),'Unsupported MISP category/type pair.');
    if(a.type==='link'||a.type==='url')requireThat(validUrl(a.value),'MISP source reference is not a valid HTTP(S) link.');
    if(a.Tag)tags(a.Tag);
  }
  requireThat(Array.isArray(e.EventReport)&&e.EventReport.length>0,'The MISP event is missing its readable report.');
  for(const r of e.EventReport){checkId(r.uuid);requireThat(present(r.name)&&r.name.length<=256&&present(r.content)&&timestamp(r.timestamp)&&r.distribution==='5'&&r.sharing_group_id==='0'&&r.deleted===false,'Invalid MISP EventReport.');}
  return true;
}
// Shared tags indicate reviewed analytical context, never confirmed exposure.
export function zidaneProfileContext(profile,assessment){
 const ids=new Set(assessment?.profile_asset_ids??[]);
 return (profile?.assets??[]).filter(p=>ids.has(p.id)&&['confirmed','assumption'].includes(p.status)).map(p=>{
  const value=String(p.id).trim().toLowerCase().replace(/[^a-z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,100);
  return {id:p.id,name:p.name,status:p.status,tag:'zidane:'+(p.status==='confirmed'?'confirmed-context':'conditional-context')+'="'+value+'"'};
 }).filter(p=>!p.tag.endsWith('=""'));
}
export async function mispPayload(bundle) {
  const {run, baseline: b} = bundle;
  requireThat(run.status === 'complete', 'Complete the analyst run before preparing a MISP event.');
  requireThat(bundle.reviewed_view, 'Use the latest saved decisions before preparing a MISP event.');
  const retained = bundle.records.filter(i => i.effective_evaluation.decision === 'retain');
  requireThat(retained.length > 0, 'There are no retained findings to share. Normal case exports still support an empty result.');
  for (const i of retained) requireThat(!retentionIssues(i.candidate, i.assessment, b.profile, b.sources, b.ruleset.require_translation_fields ?? false, b.ruleset).length, 'A retained finding does not meet the evidence and profile requirements.');
  const eventId = await uuid5(URL_NAMESPACE, `zidane:assessment:${run.id}`), attributes = [];
  const reviewedRetained=retained.filter(i=>i.review_history.length).length;
  const reviewStatus=reviewedRetained===retained.length?'reviewed-findings':reviewedRetained===0?'analyst-retained':'mixed-review-status';
  const latestTime=[run.completed_at,...bundle.records.flatMap(i=>i.review_history.map(r=>r.at))].filter(Boolean).sort().at(-1), date = new Date(latestTime);
  requireThat(Number.isFinite(date.getTime()), 'The assessment timestamp is invalid.'); const stamp = String(Math.floor(date.getTime() / 1000));
  async function attribute(key, label, value, cid = 'ZIDANE') {
    if (value == null || value === '' || (Array.isArray(value) && !value.length)) return;
    const rendered = text(value) ? value : JSON.stringify(value);
    attributes.push({uuid: await uuid5(eventId, `${cid}:${key}`), category: 'Other', type: 'text', value: `[${cid}] ${label}\n${rendered}`, comment: `${cid} | ${label}`, to_ids: false, distribution: '5', timestamp: stamp, disable_correlation: true});
  }
  await attribute('provenance', 'Assessment provenance and limits', {fictional_company: true, run_id: run.id, baseline_id: b.id, baseline_fingerprint: b.fingerprint, profile_version: b.profile.version, rules_version: b.ruleset.version, analyst: run.analyst, questions_confirmed: b.ruleset.questions_confirmed ?? false, review_status:reviewStatus, independently_reviewed_retained:reviewedRetained, analyst_only_retained:retained.length-reviewedRetained, notice: 'Retained analytical findings, not evidence that this actor targets Zidane. Analyst-only findings are not independently verified. The frozen initial summary is not included. Event date is completion or latest review; analysis remains ongoing.'});
  for (const sid of [...new Set(retained.map(i => i.source.id))].sort()) {
    const source = b.sources[sid];
    // Apply only explicit frozen source grades; ungraded records remain unknown.
    const reliability=['a','b','c','d','e','f'].includes(source.source_reliability)?source.source_reliability:'f';
    const credibility=['1','2','3','4','5','6'].includes(source.information_credibility)?source.information_credibility:'6';
    attributes.push({uuid: await uuid5(eventId, `source:${sid}`), category: 'External analysis', type: 'link', value: source.url, comment: `Source reference ${sid}; report link, not an indicator of compromise.`, to_ids: false, distribution: '5', timestamp: stamp, disable_correlation: true, Tag:[{name:`admiralty-scale:source-reliability="${reliability}"`},{name:`admiralty-scale:information-credibility="${credibility}"`}]});
    await attribute(`source:${sid}`, 'Source metadata and coverage', source);
  }
  const labels = {required_access: 'Analyst judgment: required access', profile_asset_ids: 'Analyst judgment: supporting profile entries', connection_reason: 'Analyst judgment: connection to Zidane', zidane_pathway: 'Analyst judgment: possible Zidane pathway', targetable_function: 'Analyst judgment: targetable function', consequence: 'Analyst judgment: possible consequence', next_step: 'Analyst judgment: client action or question', solution_specifics: 'Analyst judgment: action details', defensive_requirement: 'Analyst judgment: defensive requirement', intelligence_requirement: 'Analyst judgment: intelligence requirement', assumptions: 'Analyst judgment: assumptions', unknowns: 'Analyst judgment: unknowns', relevance: 'Analyst judgment: relevance', evidence_reason: 'Analyst judgment: evidence support explanation', evidence_confidence: 'Analyst judgment: evidence confidence', relevance_confidence: 'Analyst judgment: relevance confidence', tags: 'Analyst categories', attack_ids: 'Optional analyst ATT&CK mappings'};
  for (const i of retained) {
    const c = i.candidate, a = i.assessment;
    await attribute('source-location', 'Source evidence: reference and location', {source_id: c.source_id, location: c.source_location}, c.id);
    await attribute('quote', 'Source evidence: original passage', c.quote, c.id);
    await attribute('observation', 'Source evidence: reported observation', c.observation, c.id);
    if (a.misp_type || a.misp_value) {
      const checked = mergedAssessment(a); validateAssessment(checked);
      attributes.push({uuid:await uuid5(eventId, `${c.id}:misp-attribute`), category:MISP_TYPES[checked.misp_type], type:checked.misp_type, value:checked.misp_value.trim(), comment:`${c.id} | Analyst-entered attribute; verify against the cited source.`, to_ids:false, distribution:'5', timestamp:stamp, disable_correlation:true});
    }
    for (const [key, label] of Object.entries(labels)) await attribute(key, label, a[key], c.id);
    await attribute('profile', 'Frozen supporting profile entries', b.profile.assets.filter(p => a.profile_asset_ids.includes(p.id)), c.id);
    await attribute('decision', 'Analyst decision and optional review history', {initial: i.initial_evaluation, latest:i.effective_evaluation, review_status:i.review_history.length?'independently reviewed':'analyst-assessed; not independently reviewed', review_history: i.review_history}, c.id);
  }
  const campaignTag=b.campaign.toLowerCase().replace(/[^a-z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,100);
  const techniqueIds=[...new Set(retained.flatMap(i=>(i.assessment.attack_ids??[]).filter(id=>/^T\d{4}(?:\.\d{3})?$/.test(id)&&String(i.assessment.notes??'').includes('ATT&CK '+id+':'))))].sort();
  const profileContexts=retained.flatMap(i=>zidaneProfileContext(b.profile,i.assessment));
  const profileTags=[...new Set(profileContexts.map(p=>p.tag))].sort();
  const paragraphs=['# Project Zidane — retained threat intelligence','This is an analytical assessment for a fictional program, not an incident or a confirmed exposure. Only eligible retained findings appear below, with their actual review status. No second reviewer is required. Source and assessment confidence are separate from threat severity.','## Retained findings ('+retained.length+')'];
  for(const i of retained){
    const a=i.assessment,c=i.candidate;
    const sourceId=await uuid5(eventId,`source:${i.source.id}`);
    const observationId=await uuid5(eventId,`${c.id}:observation`);
    paragraphs.push('### '+mispHeading(c.id).replace(/[^a-zA-Z0-9_.-]/g,'-'), '**Finding**\n'+mispMarkdownValue(c.title), '**Review status**\n'+mispMarkdownValue(i.review_history.length?'Independently reviewed by '+i.review_history.at(-1).reviewer:'Analyst-assessed; not independently reviewed'), '**Source reference**\n@[attribute]('+sourceId+')\n'+mispMarkdownValue(i.source.title+' — '+c.source_location), '**Observed behavior (not a Zidane incident)**\n@[attribute]('+observationId+')\n'+mispMarkdownValue(c.observation), '**Defensive relevance**\n'+mispMarkdownValue(a.connection_reason), '**Recommended action**\n'+mispMarkdownValue(a.next_step));
    for(const [label,val] of [['Implementation specifics',a.solution_specifics],['Remaining unknowns',a.unknowns],['Assumptions',a.assumptions],['Reviewer rationale',i.review_history.at(-1)?.reason]])if(present(val))paragraphs.push('**'+label+'**\n'+mispMarkdownValue(val));
    paragraphs.push('**Confidence**\n'+mispMarkdownValue('Evidence: '+a.evidence_confidence.level+'; relevance: '+a.relevance_confidence.level));
  }
  if(profileContexts.length)paragraphs.push('## Shared Zidane context',...Array.from(new Map(profileContexts.map(p=>[p.tag,p])).values()).map(p=>mispMarkdownValue(p.name+' — '+(p.status==='confirmed'?'documented scenario context':'conditional assumption')+'; not evidence of exposure.')));
  paragraphs.push('## Scope and provenance',mispMarkdownValue('Case: '+b.name+' | Profile: '+b.profile.version+' | Rules: '+b.ruleset.version+' | Source coverage: '+(Object.values(b.sources).every(s=>s.coverage==='complete')?'complete as recorded':'incomplete')+'. Deferred and excluded findings remain in the local audit; the initial case summary is not exported.'));
  const eventReport={uuid:await uuid5(eventId,'reviewed-executive-report'),name:'Zidane — retained findings and recommendations',content:paragraphs.join('\n\n'),distribution:'5',sharing_group_id:'0',timestamp:stamp,deleted:false};
  const payload={Event:{uuid:eventId,info:mispHeading('Project Zidane analytical assessment — '+b.campaign+' (fictional program)'),date:date.toISOString().slice(0,10),timestamp:stamp,distribution:'0',sharing_group_id:'0',published:false,analysis:'1',threat_level_id:'4',disable_correlation:true,attribute_count:String(attributes.length),Attribute:attributes.map(a=>({...a,sharing_group_id:'0',deleted:false,...(a.Tag?{Tag:a.Tag.map(t=>mispTag(t.name))}:{})})),EventReport:[eventReport],Tag:['zidane:context="fictional-company"','zidane:workflow="'+reviewStatus+'"','zidane:triage="retain"',...(campaignTag?['zidane:campaign="'+campaignTag+'"']:[]),...techniqueIds.map(id=>'zidane:attack-technique="'+id+'"'),...profileTags].map(mispTag)}};
  validateMispImport(payload);
  return payload;
}

export async function validateBaseline(baseline) {
  requireThat(object(baseline), 'Missing frozen case.'); safeId(baseline.id);
  requireThat(present(baseline.name) && present(baseline.campaign) && Array.isArray(baseline.candidates) && object(baseline.sources), 'Invalid frozen case structure.');
  validateProfile(baseline.profile); validateRules(baseline.ruleset); validateQuestions(baseline.ruleset.questions);
  const seen = new Set();
  for (const c of baseline.candidates) {
    safeId(c.id); requireThat(!seen.has(c.id), 'Duplicate candidate in the frozen case.'); seen.add(c.id);
    requireThat(own(baseline.sources, c.source_id), 'A candidate is missing its frozen source.');
    for (const field of ['title','campaign','source_id','source_location','quote','observation']) requireThat(text(c[field]), `Candidate ${field} must be text.`);
  }
  for (const [key, s] of Object.entries(baseline.sources)) { safeId(key); requireThat(object(s) && s.id === key && present(s.title) && validUrl(s.url), 'Invalid source reference in the frozen case.'); }
  const expected = await fingerprint({campaign: baseline.campaign, profile: baseline.profile, ruleset: baseline.ruleset, sources: baseline.sources, candidates: baseline.candidates});
  requireThat(baseline.fingerprint === expected, 'This case does not match its input fingerprint. Import the original unmodified case export.');
}
function installSnapshot(repo, baseline, actor) {
  const existing = repo.list('baseline').find(r => r.id === baseline.id);
  if (existing) requireThat(existing.data.fingerprint === baseline.fingerprint, 'A different frozen case already uses this ID.');
  else repo.save('baseline', baseline.id, baseline, actor, 'case.imported', 0, true);
  for (const [kind, values] of [['profile',[baseline.profile]],['rules',[baseline.ruleset]],['source',Object.values(baseline.sources)],['candidate',baseline.candidates]]) {
    const presentIds = new Set(repo.list(kind).map(r => r.id));
    for (const data of values) { const id = data.id ?? data.version; if (!presentIds.has(id)) repo.save(kind, id, data, actor, `${kind}.imported`, 0, ['profile','rules'].includes(kind)); }
  }
}
export async function importInterchange(repo, input, actor) {
  requireThat(object(input), 'Choose a JSON case or analysis export.');
  requireThat(['zidane.case.v1','zidane.run.v1'].includes(input.schema), 'This is not a Zidane case or analysis JSON export.');
  await validateBaseline(input.baseline);
  if (input.schema === 'zidane.case.v1') { installSnapshot(repo, input.baseline, actor); return {case_id: input.baseline.id, run_id: null}; }
  const run = input.run; requireThat(object(run), 'Missing analyst run.'); safeId(run.id);
  requireThat(run.baseline_id === input.baseline.id && ['draft','complete'].includes(run.status) && present(run.name) && present(run.analyst), 'Invalid run identity or status.');
  requireThat(object(run.assessments) && object(run.reviews) && object(run.summary), 'Invalid run assessments, reviews or summary.');
  requireThat(Object.entries(run.summary).every(([key,value]) => /^[0-6]$/.test(key) && text(value)), 'Invalid imported summary answers.');
  const candidateIds = new Set(input.baseline.candidates.map(c => c.id));
  for (const [id, a] of Object.entries(run.assessments)) {
    requireThat(candidateIds.has(id), 'An assessment is not part of the frozen case.'); validateAssessment(mergedAssessment(a));
    const c = input.baseline.candidates.find(c => c.id === id), outcome = evaluate(c, a, input.baseline.profile, input.baseline.ruleset, input.baseline.sources);
    requireThat(a.evaluation && equal(a.evaluation, outcome), 'An imported initial decision does not match the saved inputs and rules.');
  }
  for (const [id, history] of Object.entries(run.reviews)) {
    requireThat(candidateIds.has(id) && run.assessments[id] && Array.isArray(history), 'Invalid imported review history.');
    let previous = run.assessments[id].evaluation.decision;
    for (const review of history) {
      requireThat(DECISIONS.includes(review.decision) && present(review.reason) && present(review.reviewer) && identity(review.reviewer) !== identity(run.analyst) && review.previous_decision === previous && Number.isFinite(Date.parse(review.at)), 'Invalid reviewer decision or history.');
      if (review.decision === 'retain') requireThat(!retentionIssues(input.baseline.candidates.find(c => c.id === id), run.assessments[id], input.baseline.profile, input.baseline.sources, input.baseline.ruleset.require_translation_fields ?? false, input.baseline.ruleset).length, 'An imported review bypasses retention requirements.');
      previous = review.decision;
    }
  }
  if (run.status === 'complete') {
    requireThat(input.baseline.candidates.every(c => run.assessments[c.id]) && input.baseline.ruleset.questions.every((_, i) => present(run.summary[String(i)])) && Number.isFinite(Date.parse(run.completed_at)), 'A completed imported run is missing assessments, summary answers or completion time.');
    if (input.baseline.ruleset.analyst_decides) requireThat(input.baseline.candidates.every(c => present(run.assessments[c.id]?.analyst_decision) && present(run.assessments[c.id]?.decision_reason)), 'A completed imported run is missing an analyst decision.');
    requireThat(typeof run.elapsed_minutes === 'number' && Number.isFinite(run.elapsed_minutes) && run.elapsed_minutes >= 0, 'Invalid imported completion duration.');
  }
  if (run.validation != null) {
    validateMeasurements(run.validation);
    requireThat(run.status === 'complete' && input.baseline.candidates.every(c => run.reviews[c.id]?.length) && present(run.validation.reviewer) && identity(run.validation.reviewer) !== identity(run.analyst) && Number.isFinite(Date.parse(run.validation.at)), 'Invalid imported reviewer measurements or review scope.');
  }
  const existing = repo.list('run').find(r => r.id === run.id);
  requireThat(!existing || equal(existing.data, run), 'This run ID already has different saved content. Import it into another browser workspace to preserve both versions.');
  installSnapshot(repo, input.baseline, actor);
  if (!existing) {
    repo.save('run', run.id, run, actor, 'run.imported');
    repo.state.imports.push({imported_at: now(), run_id: run.id, original_audit: clone(input.audit ?? []), original_imports: clone(input.imported_audit ?? [])});
  }
  return {case_id: input.baseline.id, run_id: run.id};
}
export function caseInterchange(baseline) { return {schema: 'zidane.case.v1', generated_at: now(), baseline: clone(baseline), notice: 'Neutral frozen inputs only. No analyst decisions are included.'}; }
export async function validateWorkspace(state) {
  requireThat(object(state) && state.schema === 'zidane.frontend.workspace.v1' && object(state.collections) && Array.isArray(state.audit) && Array.isArray(state.imports), 'Choose a complete Zidane browser-workspace backup.');
  canonical(state); safeId(state.id);
  for (const kind of KINDS) {
    requireThat(object(state.collections[kind]), `Missing ${kind} records.`);
    for (const [id, record] of Object.entries(state.collections[kind])) { safeId(id); requireThat(record.id === id && Number.isInteger(record.revision) && record.revision > 0 && object(record.data), 'Invalid workspace record.'); }
  }
  const repo = new Repository(state);
  for (const r of repo.list('profile')) validateProfile(r.data);
  for (const r of repo.list('rules')) { validateRules(r.data); validateQuestions(r.data.questions); }
  for (const r of repo.list('source')) {
    const s=r.data;requireThat(s.id===r.id && present(s.title) && present(s.publisher) && validUrl(s.url) && text(s.coverage_notes) && ['not reviewed','partial','complete'].includes(s.coverage), 'Invalid source record in the backup.');
  }
  for (const r of repo.list('candidate')) {
    const c=r.data;requireThat(c.id===r.id && present(c.title) && present(c.campaign) && text(c.source_id) && own(state.collections.source,c.source_id), 'Invalid candidate source reference in the backup.');
    for(const field of ['source_location','quote','observation'])requireThat(text(c[field]), 'Invalid evidence text in the backup.');
  }
  for (const r of repo.list('baseline')) await validateBaseline(r.data);
  // Reuse interchange checks in an isolated temporary workspace; never trust saved
  // decisions or silently mutate the existing browser workspace during validation.
  const scratch = new Repository(emptyWorkspace());
  for (const r of repo.list('run')) await importInterchange(scratch, {schema:'zidane.run.v1', run:r.data, baseline:repo.get('baseline',r.data.baseline_id).data, audit:[]}, 'Backup validation');
  return true;
}
