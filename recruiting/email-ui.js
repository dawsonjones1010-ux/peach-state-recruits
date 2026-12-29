/* Shared editor for the public Email Coach and the signed-in recruiting workspace. */
(function(){
 'use strict';const E=window.PSREmail,U=window.PSRUI,{esc,$,$$}=U;
 const LOCAL_KEY='psr_email_draft_v2';
 const clone=x=>JSON.parse(JSON.stringify(x||{}));
 const textField=(name,label,value='',type='text',extra='')=>`<label class="ec-field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
 function mount(root,opts={}){
  const programs=opts.programs||[],saved=opts.saved||[],drafts=opts.drafts||[],params=opts.params||new URLSearchParams();
  let draft=drafts.find(x=>x.id===params.get('draft'))||null;const prior=draft?.template_context||{};let profile=clone(opts.profile||{});profile.metrics=profile.metrics||{};
  let measurement=clone(prior.measurement||{});let details=Object.assign({reason:'',update:'',schedule:'',travelTeam:'',measureSource:'',hsCoach:'',clubCoach:'',gpaScale:'',questionnaire:false,videoChecked:false,eventMode:'event',researchUrl:''},prior.details||{});
  if(prior.profile)profile=clone(prior.profile);
  const bySlug=params.get('school')?programs.find(p=>p.slug===params.get('school')):null;let initial=bySlug?.id||draft?.program_id||params.get('program')||saved[0]?.program_id;let selected=programs.find(p=>p.id===initial)||null;
  let kind=draft?.kind||params.get('kind')||'introduction';if(!E.KINDS[kind])kind='introduction';
  let imported=false;const standalone=!!opts.standalone;
  if(standalone&&params.get('from')==='level'){
   try{const data=JSON.parse(sessionStorage.getItem('psr_email_handoff_v2')||'null');if(data?.version===2&&Date.now()-Date.parse(data.created_at)<3600000){profile=Object.assign(profile,data.profile,{metrics:Object.assign({},profile.metrics,data.profile.metrics)});measurement=clone(data.measurement);imported=true;}sessionStorage.removeItem('psr_email_handoff_v2');}catch(_){}
  }
  const initialSaved=saved.find(s=>s.program_id===selected?.id)||{};
  let subject=draft?.subject||'',body=draft?.body||'',manual=!!draft,busy=false,generatedForSchool=prior.generatedForSchool||selected?.name||prior.schoolName||'';
  const options=Object.entries(E.KINDS).map(([k,v])=>`<option value="${k}" ${kind===k?'selected':''}>${v}</option>`).join('');
  const sLabel=p=>p.name+' · '+p.level+(p.state?' · '+p.state:'');
  let step=draft?'out':1;
  // Roster fact (official roster count at the player's position), only for schools with a roster check.
  const EV=window.PSREvidence;let evidence={},wantFact=params.get('fact')==='1'||!!(prior.details&&prior.details.rosterFact);
  const evRec=()=>selected&&evidence[selected.slug]||null;
  const moreMenu=opts.api
    ? `<details class="ec-more"><summary>More</summary><button type="button" class="ec-button" id="ecSave">Save to my drafts</button><button type="button" class="ec-button" id="ecSent">I already sent it: log in tracker</button><button type="button" class="ec-button" id="ecEml">Download draft (.eml)</button></details>`
    : `<details class="ec-more"><summary>More</summary><button type="button" class="ec-button" id="ecSaveLocal">Save draft on this device</button><button type="button" class="ec-button" id="ecRestore">Restore device draft</button><button type="button" class="ec-button" id="ecClear">Clear device draft</button><button type="button" class="ec-button" id="ecEml">Download draft (.eml)</button><p class="ec-help">Device drafts are optional and readable by anyone using this browser. For account-based drafts and reminders, use <a href="my-recruiting.html#emails">My Recruiting</a>.</p></details>`;
  const accountRow=standalone?'':(opts.api
    ?'<div class="ec-account-actions"><button type="button" class="ec-button" id="ecSave">Save to my drafts</button><button type="button" class="ec-button" id="ecSent">I already sent it: log in tracker</button></div>'
    :'<div class="ec-account-actions"><button type="button" class="ec-button" id="ecSaveLocal">Save draft on this device</button><button type="button" class="ec-button" id="ecRestore">Restore device draft</button><button type="button" class="ec-button" id="ecClear">Clear device draft</button></div><p class="ec-help">Device drafts are optional and readable by anyone using this browser. For account-based drafts and reminders, use <a href="my-recruiting.html#emails">My Recruiting</a>.</p>');
  // Standalone: 3-step wizard. My Recruiting (not standalone) keeps the full form visible.
  root.innerHTML=`<div class="ec-workspace${standalone?' ec-is-wizard':''}">
   <div class="ec-topline"><div><span class="ec-kicker">Write with a purpose</span><h2>Email Coach</h2><p>A personal message. Your real details. A clear next step.</p></div><a href="find-my-level.html">Compare my metrics</a></div>
   ${imported?'<p class="ec-notice" role="status">Your Find My Level measurements were brought over on this device. No assigned-level claim was added. Add your name, school and video below.</p>':''}
   ${standalone?`<div class="ec-progress" id="ecProgress" aria-label="Form progress"><ol><li data-ec-dot="1">School</li><li data-ec-dot="2">You</li><li data-ec-dot="3">Purpose</li></ol><p class="ec-progress-label" id="ecProgressLabel"></p></div>`:''}
   <div class="ec-layout"><div class="ec-context"><form id="emailContext" autocomplete="off">
    <section class="ec-panel" data-ec-step="1"><div class="ec-section-title"><span>01</span><h3>School</h3></div>
     <label class="ec-field">School<input name="school" list="ecSchoolList" placeholder="Search a school or type its full name" value="${esc(selected?sLabel(selected):prior.schoolName||'')}"><datalist id="ecSchoolList">${programs.filter(p=>p.record_status!=='hidden').map(p=>`<option value="${esc(sLabel(p))}"></option>`).join('')}</datalist></label>
     <div id="ecOfficial" class="ec-official"></div>
     <div class="ec-grid2">${textField('coach','Coach name',initialSaved.coach_name||prior.coachName||'','text','maxlength="100"')}${textField('to','Coach email',draft?.to_email||initialSaved.coach_email||'','email','maxlength="160"')}</div>
     <label class="ec-field">Why this school specifically?<textarea name="reason" rows="3" maxlength="1500" placeholder="A real academic program, coaching conversation or campus detail that matters to you.">${esc(details.reason)}</textarea><small>Use something you checked. The tool will not invent praise, roster needs or school facts.</small></label>
     <details class="ec-details"><summary>Add more details</summary>
     ${textField('researchUrl','Official page you researched',details.researchUrl,'url','placeholder="https://…"')}
     <label class="ec-check"><input name="questionnaire" type="checkbox" ${details.questionnaire?'checked':''}> I completed this school’s recruiting questionnaire</label></details>
    </section>
    <section class="ec-panel" data-ec-step="2"><div class="ec-section-title"><span>02</span><h3>You</h3></div><div class="ec-grid2">
     ${textField('first_name','First name',profile.first_name||'','text','maxlength="60"')}${textField('last_name','Last name',profile.last_name||'','text','maxlength="60"')}
     ${textField('grad_year','Graduation year',profile.grad_year||'','number','min="2024" max="2045" step="1"')}
     <label class="ec-field">Primary position<select name="primary_position"><option value="">Choose</option>${['P','C','1B','2B','SS','3B','LF','CF','RF'].map(p=>`<option ${profile.primary_position===p?'selected':''}>${p}</option>`).join('')}</select></label>
    </div>
    ${textField('video_url','Skills video URL',profile.video_url||'','url','placeholder="https://youtube.com/…"')}<label class="ec-check"><input name="videoChecked" type="checkbox" ${details.videoChecked?'checked':''}> I checked that this video opens without a sign-in</label>
    <details class="ec-details"><summary>Add more details</summary><div class="ec-grid2">
     ${textField('high_school','High school',profile.high_school||'')}${textField('travelTeam','Travel team (optional)',details.travelTeam,'text','placeholder="e.g. your travel team, 17U"')}${textField('contact_email','Player email',profile.contact_email||'','email')}
     ${textField('phone','Player phone',profile.phone||'','tel')}${textField('gpa','GPA',profile.gpa??'','number','min="0" max="10" step="0.01"')}
     ${textField('gpaScale','GPA scale / weighting',details.gpaScale,'text','placeholder="e.g. 3.8 on 4.0, unweighted"')}${textField('intended_major','Intended major',profile.intended_major||'')}
    </div>
    <label class="ec-field">Where coaches can see you play next (recommended)<textarea name="schedule" rows="2" maxlength="1500" placeholder="e.g. PG WWBA Jupiter, Oct 22–26, your team name, #14">${esc(details.schedule)}</textarea><small>Event, dates, team and jersey number. Add only confirmed events.</small></label>
    <p class="ec-help">Only enter metrics you actually recorded. Nothing is labeled verified by this tool.</p><div class="ec-grid2">
     ${textField('height_in','Height in inches (optional)',profile.height_in??'','number','min="48" max="90" step="1"')}${textField('weight_lb','Weight in pounds (optional)',profile.weight_lb??'','number','min="70" max="400" step="1"')}${textField('sat','SAT (optional)',profile.sat??'','number','min="400" max="1600" step="1"')}${textField('act','ACT (optional)',profile.act??'','number','min="1" max="36" step="1"')}
     <label class="ec-field">Throws<select name="throws"><option value="">Not entered</option>${['R','L'].map(s=>`<option ${profile.throws===s?'selected':''}>${s}</option>`).join('')}</select></label><label class="ec-field">Bats<select name="bats"><option value="">Not entered</option>${['R','L','S'].map(s=>`<option ${profile.bats===s?'selected':''}>${s}</option>`).join('')}</select></label>
     ${[['fb_velo','Peak fastball (mph)'],['game_fb','Typical game fastball (mph)'],['exit_velo','Max exit velocity (mph)'],['sixty','60-yard dash (seconds)'],['if_velo','Infield throw (mph)'],['of_velo','Outfield throw (mph)'],['c_velo','Catcher arm (mph)'],['pop','Best pop time to 2B (seconds)']].map(([k,l])=>textField('m_'+k,l,profile.metrics?.[k]??'','number','min="0" step="0.01"')).join('')}
     ${textField('measurement_date','Measurement date',measurement.date||'','date')}${textField('measureSource','Where measured (optional)',details.measureSource,'text','placeholder="e.g. Perfect Game showcase"')}${textField('hsCoach','HS coach name + phone or email (optional)',details.hsCoach)}${textField('clubCoach','Travel coach name + phone or email (optional)',details.clubCoach)}${textField('profile_url','Profile URL (optional)',profile.profile_url||'','url')}
    </div></details></section>
    <section class="ec-panel" data-ec-step="3"><div class="ec-section-title"><span>03</span><h3>Purpose</h3></div><label class="ec-field">What are you sending?<select name="kind">${options}</select></label>
     <label class="ec-field" id="ecUpdateField">What is new?<textarea name="update" rows="3" maxlength="2000" placeholder="A new video, dated measurement, result, grade or event. Include context.">${esc(details.update)}</textarea><small>For updates and follow-ups. A real reason to write beats “just checking in.”</small></label>
     <div id="ecEventFields"><div class="ec-grid2">${textField('eventTitle','Event or camp name',prior.event?.title||'')}${textField('eventDate','Event date',prior.event?.start_date||'','date')}${textField('eventWhere','Location',prior.event?.city||'')}<label class="ec-field">Event type<select name="eventMode"><option value="event">Tournament / game / showcase</option><option value="camp" ${details.eventMode==='camp'?'selected':''}>Camp I plan to attend</option></select></label></div></div>
     <button type="button" class="ec-button primary" id="ecGenerate">Build my draft</button><p class="ec-help">Generation happens on your device. No AI API or email account connection is required. Nothing is sent automatically.</p>
    </section>
    ${standalone?`<div class="ec-step-nav" id="ecStepNav"><button type="button" class="ec-button" id="ecBack">Back</button><button type="button" class="ec-button primary" id="ecNext">Continue</button></div>`:''}
    </form></div>
   <div class="ec-output" data-ec-step="out"><section class="ec-panel ec-editor"><div class="ec-editor-heading"><div><span class="ec-kicker">Your message</span><h3>Make it sound like you.</h3></div><span id="ecEdited" class="ec-tag">Template draft</span></div>
    <div id="ecCommunication" class="ec-communication"></div>
    <label class="ec-field">Subject<input id="ecSubject" name="subject" maxlength="240" value="${esc(subject)}"><small>Grad year, position, school or team, and one strong metric. Example: "2028 C/OF | Your High School | Pop time 2.0".</small></label>
    <div id="ecSubjectOptions" class="ec-subject-options"></div>
    <label class="ec-field">Message<textarea id="ecBody" name="body" rows="12">${esc(body)}</textarea></label>
    <div class="ec-stats"><span id="ecWordCount"></span><span id="ecSubjectCount"></span></div>
    <div id="ecReview"></div>
    <div class="ec-export-actions"><button type="button" class="ec-button primary" id="ecOpen">Open in email app</button><button type="button" class="ec-button" id="ecCopy">Copy</button>${standalone?'': '<button type="button" class="ec-button" id="ecEml">Download draft (.eml)</button>'}</div>
    <p class="ec-help">You send it yourself. Nothing is sent or tracked automatically. Copy and a downloadable .eml are in More if your email app cannot open a long message.</p>
    ${standalone?moreMenu:accountRow}
    ${standalone?`<p><button type="button" class="ec-text-btn" id="ecEditSteps">Back to edit details</button></p>`:''}
    <p id="ecStatus" class="ec-status" role="status"></p>
   </section>${standalone?'':`<details class="ec-panel ec-sources"><summary>Why these email recommendations?</summary><p>Built from NCSA email education, Keep Playing Baseball’s player-to-coach guidance and ABCA coach interviews. Current communication dates come from NCAA sources. No source endorses this tool.</p>${(window.PSRResearch?.sources||[]).filter(x=>['NCSA_EMAIL','KPB_EMAIL','ABCA','NCAA_DI','NCAA_DII'].includes(x.id)).map(x=>`<p><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a><small>${esc(x.use)} ${esc(x.limit)}</small></p>`).join('')}<p class="ec-help">Research checked November 20, 2026. Readiness checks assess draft completeness, not recruiting ability or likelihood of a reply.</p></details>`}
    ${drafts.length?`<section class="ec-panel"><h3>Your saved drafts</h3>${drafts.filter(d=>d.status==='draft').map(d=>`<p><a href="#emails?draft=${esc(d.id)}">${esc(d.subject||'Untitled draft')}</a><button type="button" class="ec-delete" data-ec-delete="${esc(d.id)}" aria-label="Delete saved draft">Delete</button></p>`).join('')}</section>`:''}
   </div></div></div>`;
  const form=$('#emailContext',root),field=n=>form.elements.namedItem(n),value=n=>field(n)?.value.trim()||'',status=m=>{const el=$('#ecStatus',root);if(el&&el.textContent!==m)el.textContent=m;};
  function showStep(n){
   if(!standalone)return;
   step=n;
   $$('[data-ec-step]',root).forEach(el=>{el.hidden=String(el.dataset.ecStep)!==String(n);});
   const ctx=$('.ec-context',root);if(ctx)ctx.hidden=n==='out';
   const nav=$('#ecStepNav',root);
   if(nav)nav.hidden=n==='out';
   const back=$('#ecBack',root),next=$('#ecNext',root);
   if(back)back.hidden=n===1||n==='out';
   if(next){next.hidden=n==='out'||n===3;next.textContent=n===1||n===2?'Continue':'';}
   const label=$('#ecProgressLabel',root);
   const names={1:'School',2:'You',3:'Purpose',out:'Your email'};
   if(label)label.textContent=n==='out'?'Your email':'Step '+(n)+' of 3 · '+(names[n]||'');
   $$('[data-ec-dot]',root).forEach(li=>{
     const d=+li.dataset.ecDot;
     li.classList.toggle('is-on',n!=='out'&&d===n);
     li.classList.toggle('is-done',n==='out'||(typeof n==='number'&&d<n));
   });
   const bar=$('#ecProgress',root);
   if(bar)bar.classList.toggle('is-done',n==='out');
   if($('#ecEventFields',root))refresh();
  }
  const context=()=>{
   for(const k of ['first_name','last_name','high_school','contact_email','phone','video_url','profile_url','primary_position','intended_major','throws','bats'])profile[k]=value(k);
   profile.grad_year=value('grad_year')?Number(value('grad_year')):null;profile.gpa=value('gpa')?Number(value('gpa')):null;
   for(const k of ['height_in','weight_lb','sat','act'])profile[k]=value(k)?Number(value(k)):null;
   $$('[name^="m_"]',form).forEach(el=>{const k=el.name.slice(2);if(el.value==='')delete profile.metrics[k];else profile.metrics[k]=Number(el.value);});
   measurement.date=value('measurement_date');{const r=evRec();details.rosterFact=wantFact&&r&&EV?EV.emailFact(EV.outlook(r,profile.grad_year,profile.primary_position)):'';}for(const k of ['reason','update','schedule','travelTeam','measureSource','hsCoach','clubCoach','gpaScale','eventMode','researchUrl'])details[k]=value(k);
   details.questionnaire=field('questionnaire').checked;details.videoChecked=field('videoChecked').checked;kind=value('kind');
   return {profile,program:selected||{name:value('school')},details,measurement,coachName:value('coach'),kind,event:{title:value('eventTitle'),start_date:value('eventDate'),city:value('eventWhere')},lastSentOn:(opts.comms||[]).filter(c=>c.program_id===selected?.id&&c.direction==='sent').sort((a,b)=>b.occurred_on.localeCompare(a.occurred_on))[0]?.occurred_on,generatedForSchool,otherPrograms:saved.map(s=>programs.find(p=>p.id===s.program_id)).filter(Boolean)};
  };
  const current=()=>({subject:$('#ecSubject',root).value,body:$('#ecBody',root).value,to:value('to')});
  function sourceLinks(){const links=selected?[['Official baseball staff',selected.staff_url||selected.athletics_url],['Recruiting questionnaire',selected.questionnaire_url],['Official roster',selected.roster_url]]:[];$('#ecOfficial',root).innerHTML=links.filter(([,u])=>E.url(u)).map(([label,u])=>`<a href="${esc(E.url(u))}" target="_blank" rel="noopener">${label}</a>`).join('')||'<p class="ec-help">Find the recruiting coordinator or appropriate coach on the official athletics staff page. Enter the address yourself; no contacts are guessed.</p>';
   const r=evRec();if(r&&EV){$('#ecOfficial',root).insertAdjacentHTML('beforeend',`<div class="ec-fact"><label><input type="checkbox" id="ecFact" ${wantFact?'checked':''}> Add one fact from their official ${r.season} roster</label><small>Counts players at your position on the roster page. It never claims an opening.</small></div>`);$('#ecFact',root).onchange=e=>{wantFact=e.target.checked;};}}
  function refresh(){const c=context(),d=current(),r=E.inspect(d,c);$('#ecWordCount',root).textContent=r.words+' words';$('#ecSubjectCount',root).textContent=r.subjectCharacters+' subject characters';$('#ecEdited',root).textContent=manual?'Your edited draft':'Template draft';$('#ecEventFields',root).hidden=kind!=='event_invite';{const u=$('#ecUpdateField',root);if(u)u.hidden=kind==='introduction'||kind==='event_invite';}
   const comm=E.communication(selected?.level,profile.grad_year),commEl=$('#ecCommunication',root);commEl.textContent=comm.text;commEl.classList.toggle('is-shutdown',comm.calendar?.type==='shutdown');
   if(comm.calendar?.source){const a=document.createElement('a');a.href=comm.calendar.source;a.textContent=' Official NCAA calendar';a.target='_blank';a.rel='noopener';commEl.appendChild(a);}
   const missing=r.checks.filter(x=>!x.ok);
   const list=missing.length?`<ul>${missing.map(x=>`<li class="ec-missing"><span aria-hidden="true">○</span>${esc(x.label)}${x.blocking?'<b>Needs attention</b>':''}</li>`).join('')}</ul>`:'';
   $('#ecReview',root).innerHTML=`<div class="ec-review"><h4>${r.blocking.length?'Before you send':(missing.length?'A few optional items left':'Core details are present')}</h4>${missing.length?`<p>${missing.length} item${missing.length===1?'':'s'} still missing · no reply prediction</p>${list}`:'<p>Core details are present · no reply prediction</p>'}${r.warnings.length?`<details><summary>${r.warnings.length} editing / context notes</summary><ul>${r.warnings.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:''}</div>`;
   return {c,d,r};
  }
  function generate(force=false){const c=context();if(!form.reportValidity())return false;const result=E.build(kind,c);if(c.details.rosterFact&&window.PSR&&window.PSR.track)window.PSR.track('email_fact_added',selected&&selected.slug||'');generatedForSchool=c.program.name;$('#ecSubject',root).value=result.subject;$('#ecBody',root).value=result.body;manual=false;
   $('#ecSubjectOptions',root).innerHTML=E.subjectOptions(kind,c).map((s,i)=>`<button type="button" data-ec-subject="${i}" title="${esc(s)}">${i===0?'Simple':i===1?'With measurement':'Purpose first'}</button>`).join('');$$('[data-ec-subject]',root).forEach(b=>b.onclick=()=>{$('#ecSubject',root).value=E.subjectOptions(kind,context())[+b.dataset.ecSubject];manual=true;refresh();});refresh();status('Draft built. Edit it and read it aloud before sending.');return true;}
  // A coach email needs who it's from: name, grad year and position. Say exactly what's missing, next to the field.
  function requireYou(){
   const need=[['first_name','your first name'],['last_name','your last name'],['grad_year','your graduation year'],['primary_position','your position']];
   const yr=+value('grad_year');
   const miss=need.filter(([k])=>!value(k)||(k==='grad_year'&&(yr<2024||yr>2045)));
   need.forEach(([k])=>{const el=field(k);if(!el)return;const bad=miss.some(m=>m[0]===k);el.setAttribute('aria-invalid',bad?'true':'false');const lab=el.closest('label');if(lab)lab.classList.toggle('ec-bad',bad);});
   let box=$('#ecYouErr',root);
   if(!miss.length){if(box)box.remove();return true;}
   if(!box){box=document.createElement('p');box.id='ecYouErr';box.className='ec-err';box.setAttribute('role','alert');const sec=$('[data-ec-step="2"]',root);if(sec)sec.insertBefore(box,sec.children[1]||null);}
   box.textContent='Add '+miss.map(m=>m[1]).join(', ').replace(/, ([^,]*)$/,' and $1')+' so the coach knows who is writing.';
   if(standalone&&step!==2)showStep(2);
   const first=field(miss[0][0]);if(first)first.focus();
   return false;
  }
  $('#ecGenerate',root).onclick=async()=>{if(!requireYou())return;if(window.PSR&&window.PSR.track)window.PSR.track('email_drafted',kind);if(manual&&!await U.confirmDialog('Replace your edited subject and message with a fresh draft?',{confirmLabel:'Replace draft'}))return;if(generate(true)&&standalone)showStep('out');};
  field('school').onchange=()=>{const typed=value('school');selected=programs.find(p=>sLabel(p)===typed)||programs.filter(p=>p.name===typed).length===1&&programs.find(p=>p.name===typed)||null;const s=saved.find(s=>s.program_id===selected?.id)||{};field('to').value=s.coach_email||'';field('coach').value=s.coach_name||'';details.questionnaire=false;field('questionnaire').checked=false;field('reason').value='';field('researchUrl').value='';sourceLinks();refresh();if(manual||$('#ecBody',root).value)status('School changed. Review the recipient and rebuild or edit the message for this school.');};
  form.oninput=()=>{refresh();if($('#ecBody',root).value)status('Details changed. Your edited message is preserved; rebuild when ready.');};form.onchange=()=>refresh();form.onsubmit=e=>e.preventDefault();
  $('#ecBody',root).oninput=$('#ecSubject',root).oninput=()=>{manual=true;refresh();};
  $('#ecCopy',root).onclick=async()=>{const d=current();await U.copy('Subject: '+d.subject+'\n\n'+d.body,'Draft copied');status('Copied. Review the recipient, links and facts in your email app.');};
  const emlBtn=$('#ecEml',root);if(emlBtn)emlBtn.onclick=()=>U.download('coach-email-draft.eml',E.eml(current()),'message/rfc822');
  $('#ecOpen',root).onclick=()=>{const {d,r}=refresh();if(!form.reportValidity())return;if(r.blocking.length){status('Finish: '+r.blocking.map(x=>x.label).join(', ')+'.');$('#ecReview',root).scrollIntoView({block:'nearest'});return;}
   U.openDialog(`<div class="ec-send-review"><h2>One last review</h2><p><b>To:</b> ${esc(d.to)}</p><p><b>Subject:</b> ${esc(d.subject)}</p><p>Confirm the coach and school are correct, your metrics are accurate and your links open. This opens your own email app; it does not send.</p><a class="ec-button primary" href="${esc(E.mailto(d))}" id="ecConfirmOpen">Open my email app</a><button class="ec-button" type="button" id="ecCancelOpen">Keep editing</button></div>`,dialog=>{$('#ecCancelOpen',dialog).onclick=()=>dialog.close();$('#ecConfirmOpen',dialog).onclick=()=>{if(window.PSR&&window.PSR.track)window.PSR.track('email_opened');dialog.close();status('Email app requested. If it did not open, copy the message or download the .eml draft. Mark it sent only after you actually send.');};});};
  async function save(){const c=context(),d=current();if(!form.reportValidity())throw new Error('Check the highlighted fields');const row={program_id:selected?.id||null,kind,camp_id:draft?.camp_id||null,to_email:d.to||null,subject:d.subject,body:d.body,status:'draft',template_context:{version:2,profile:c.profile,details:c.details,measurement:c.measurement,event:c.event,coachName:c.coachName,schoolName:c.program.name,generatedForSchool}};
   draft=draft?await opts.api.table('email_drafts').update(draft.id,row):await opts.api.table('email_drafts').insert(row);return draft;
  }
  if(opts.api){$('#ecSave',root).onclick=async()=>{if(busy)return;busy=true;try{await save();status('Saved to your private drafts.');if(opts.onSaved)await opts.onSaved(draft);}catch(error){status('Could not save: '+error.message+'. If template_context is missing, apply the Email Coach migration.');}finally{busy=false;}};
   $('#ecSent',root).onclick=()=>{if(!selected?.id){status('Choose a directory school before logging this email.');return;}const now=new Date(),day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');U.openDialog(`<form id="ecSentForm"><h2>Log an email you sent</h2><p>Only log after you sent it from your email account.</p>${textField('sentOn','Sent on',day,'date','required max="'+day+'"')}${textField('followOn','Next follow-up',(window.PSRLogic&&PSRLogic.defaultFollowUpOn(day))||'','date')}<p class="ec-help">Defaults to 10 days after you sent the first email. Nothing is sent automatically — this is only a reminder in My Recruiting, and you can add it to your calendar. When it's due, draft the follow-up here. Follow up with a useful update, and respect a coach’s requested timing.</p><p id="ecLogError" role="status"></p><div class="ec-export-actions"><button class="ec-button primary" type="submit">Log sent email</button><button class="ec-button" id="ecCancelSent" type="button">Cancel</button></div></form>`,dialog=>{const sentInp=dialog.querySelector('[name=sentOn]'),fuInp=dialog.querySelector('[name=followOn]');if(sentInp&&fuInp&&window.PSRLogic){sentInp.addEventListener('change',()=>{const prev=PSRLogic.defaultFollowUpOn(fuInp.dataset.fromSent||day),next=PSRLogic.defaultFollowUpOn(sentInp.value);if(!fuInp.value||fuInp.value===prev){fuInp.value=next;fuInp.dataset.fromSent=sentInp.value;}});fuInp.dataset.fromSent=day;} $('#ecCancelSent',dialog).onclick=()=>dialog.close();$('#ecSentForm',dialog).onsubmit=async e=>{e.preventDefault();if(busy)return;const on=e.target.elements.namedItem('sentOn').value,follow=e.target.elements.namedItem('followOn').value;if(follow&&follow<on){$('#ecLogError',dialog).textContent='Follow-up cannot precede the sent date.';return;}busy=true;try{await save();await opts.api.logEmailSent(draft.id,on,follow,value('coach'));dialog.close();status('Sent email logged.');if(opts.onSent)await opts.onSent(selected.id);}catch(error){$('#ecLogError',dialog).textContent='Could not log: '+error.message;}finally{busy=false;}};});};
   $$('[data-ec-delete]',root).forEach(b=>b.onclick=async()=>{if(!await U.confirmDialog('Delete this saved draft?',{confirmLabel:'Delete draft'}))return;try{await opts.api.table('email_drafts').remove(b.dataset.ecDelete);b.closest('p').remove();status('Draft deleted.');}catch(error){status(error.message);}});
  }else{
   $('#ecSaveLocal',root).onclick=()=>{try{const c=context();localStorage.setItem(LOCAL_KEY,JSON.stringify({version:2,context:c,draft:current(),saved_at:new Date().toISOString()}));status('Saved on this device. Use Clear device draft on a shared computer.');}catch(_){status('Browser storage is blocked or full. Copy or download your draft instead.');}};
   $('#ecRestore',root).onclick=async()=>{try{const stored=JSON.parse(localStorage.getItem(LOCAL_KEY)||'null');if(!stored||stored.version!==2){status('No device draft found.');return;}if((manual||$('#ecBody',root).value)&&!await U.confirmDialog('Replace this editor with your saved device draft?',{confirmLabel:'Restore draft'}))return;const c=stored.context;const apiopts={...opts,profile:c.profile,drafts:[{id:'device',program_id:c.program?.id,kind:c.kind,to_email:stored.draft.to,subject:stored.draft.subject,body:stored.draft.body,template_context:{profile:c.profile,details:c.details,measurement:c.measurement,event:c.event,coachName:c.coachName,schoolName:c.program?.name}}],params:new URLSearchParams('draft=device')};mount(root,apiopts);}catch(_){status('The saved draft is unreadable. Build a new one or clear the saved copy.');}};
   $('#ecClear',root).onclick=()=>{try{localStorage.removeItem(LOCAL_KEY);status('Saved device draft removed. The open editor is still available.');}catch(_){status('Browser storage is unavailable.');}};
  }
  if(standalone){
   $('#ecNext',root).onclick=()=>{if(step===1)showStep(2);else if(step===2){if(requireYou())showStep(3);}};
   $('#ecBack',root).onclick=()=>{if(step===2)showStep(1);else if(step===3)showStep(2);};
   const edit=$('#ecEditSteps',root);if(edit)edit.onclick=()=>showStep(3);
  }
  sourceLinks();
  if(EV)fetch('data/school-evidence-v1.json?v=10').then(r=>r.ok?r.json():null).then(d=>{if(d&&d.schools){evidence=d.schools;sourceLinks();}}).catch(()=>{});
  if(!standalone&&!draft)generate();
  else refresh();
  if(standalone)showStep(step);
  return {context,current,refresh};
 }
 window.PSREmailUI={mount};
})();
