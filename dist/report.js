// Build a readable report from saved analyst entries; this does not invent findings.
const value = input => typeof input === 'string' && input.trim() ? input.trim() : '';
const safe = input => String(input ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const fallback = input => value(input) || 'Not entered yet.';

export function clientReport(bundle) {
  const {run,baseline,records,quality} = bundle;
  const total=records.length, reviewed=quality.reviewed_candidates;
  const review = reviewed ? `${reviewed} of ${total} passages have a recorded reviewer decision. Reviewer names are self-declared.` : 'No reviewer decisions have been recorded.';
  return {
    title: `${baseline.campaign} — Zidane case report`,
    status: run.status === 'complete' ? 'Initial analysis completed' : 'Draft analysis',
    review,
    summaryChanged: quality.summary_affected_by_review_changes,
    sources: Object.values(baseline.sources).map(s=>({title:s.title,url:s.url,publisher:s.publisher,date:s.published,coverage:s.coverage,coverageNotes:s.coverage_notes})),
    questions: baseline.ruleset.questions.map((question,index)=>({question,answer:value(run.summary[String(index)])})),
    findings: records.map(item=>{
      const a=item.assessment??{}, candidate=item.candidate, latest=item.review_history.at(-1), evaluation=item.effective_evaluation;
      const awaiting = !latest && evaluation.awaiting_decision;
      const decision = awaiting ? 'Decision needed' : ({retain:'Retained',defer:'Deferred',exclude:'Excluded',unassessed:'Not assessed'}[evaluation.decision]??'Not assessed');
      const retained=decision==='Retained';
      return {title:candidate.title, decision, decisionReason:awaiting?'':value(evaluation.reason),
        review:latest?`Reviewed by ${latest.reviewer} (self-declared).`:'No review recorded.',
        sourceTitle:item.source?.title??'',sourceUrl:item.source?.url??'',location:candidate.source_location,
        quote:candidate.quote,observation:candidate.observation,sourceExplanation:value(a.evidence_reason),requiredAccess:value(a.required_access),
        connection:value(a.connection_reason),pathway:value(a.zidane_pathway),function:value(a.targetable_function),
        impact:value(a.consequence), action:value(a.next_step),specifics:value(a.solution_specifics),
        actionLabel:retained?'Recommended action':'Possible action or question',
        relevance:value(a.relevance),unknowns:value(a.unknowns),assumptions:value(a.assumptions),
        evidenceConfidence:a.evidence_confidence?.level??'unassessed',evidenceConfidenceReason:value(a.evidence_confidence?.reason),
        relevanceConfidence:a.relevance_confidence?.level??'unassessed',relevanceConfidenceReason:value(a.relevance_confidence?.reason)};
    })
  };
}

export function clientReportMarkdown(data) {
  const out=[`# ${safe(data.title)}`,'',`Status: ${safe(data.status)}. ${safe(data.review)}`,'',
    'This report is based on selected passages and analyst judgments. It does not establish that Zidane was targeted.',''];
  if(data.summaryChanged)out.push('Reviewer decisions changed. Recheck the initial case answers before using them as final.','');
  out.push('## Sources','');
  if(!data.sources.length)out.push('No source recorded.','');
  for(const source of data.sources)out.push(`- ${safe(source.title)} — ${safe(source.publisher)}; ${safe(source.date)}. ${safe(source.url)}`,'',`  Coverage: ${safe(source.coverage)}. ${safe(source.coverageNotes)}`,'');
  out.push('## Case summary','');
  for(const {question,answer} of data.questions)out.push(`### ${safe(question)}`,'',safe(fallback(answer)),'');
  out.push('## Evidence, relevance and proposed actions','');
  if(!data.findings.length)out.push('No passages added yet.','');
  for(const f of data.findings){
    out.push(`### ${safe(f.title)}`,'',`**Status:** ${safe(f.decision)}. ${safe(f.review)}`,'');
    if(f.decisionReason)out.push(`**Decision reason:** ${safe(f.decisionReason)}`,'');
    out.push(`**Source:** ${safe(f.sourceTitle)}${f.location?` — ${safe(f.location)}`:''} ${safe(f.sourceUrl)}`,'',
      '**Source passage**','',...String(f.quote??'').split('\n').map(line=>`> ${safe(line)}`),'',
      `**Observation:** ${safe(fallback(f.observation))}`,'',`**Why the source supports it:** ${safe(fallback(f.sourceExplanation))}`,'',
      `**Access involved:** ${safe(fallback(f.requiredAccess))}`,'',`**Why it might matter to Zidane:** ${safe(fallback(f.connection))}`,'',
      `**Possible path:** ${safe(fallback(f.pathway))}`,'',`**Function affected:** ${safe(fallback(f.function))}`,'',
      `**Possible impact:** ${safe(fallback(f.impact))}`,'',`**${safe(f.actionLabel)}:** ${safe(fallback(f.action))}`,'',
      `**Specific steps:** ${safe(fallback(f.specifics))}`,'',`**Unknowns:** ${safe(fallback(f.unknowns))}`,'');
    if(f.assumptions)out.push(`**Assumptions:** ${safe(f.assumptions)}`,'');
    out.push(`**Relevance:** ${safe(f.relevance||'not assessed')}. **Confidence:** source ${safe(f.evidenceConfidence)}; Zidane relevance ${safe(f.relevanceConfidence)}.`,'');
    if(f.evidenceConfidenceReason)out.push(`**Source confidence reason:** ${safe(f.evidenceConfidenceReason)}`,'');
    if(f.relevanceConfidenceReason)out.push(`**Relevance confidence reason:** ${safe(f.relevanceConfidenceReason)}`,'');
  }
  return out.join('\n');
}
