import {test,expect} from '@playwright/test';
const base='http://127.0.0.1:8765';
async function persona(browser,email){
 const c=await browser.newContext();
 if(email)await c.addCookies([{name:'ci_email',value:email,url:base}]);
 return {c,p:await c.newPage()};
}
test('complete scenario workflow with isolated volunteer and flagged transcript',async({browser})=>{
 const {c:ac,p:a}=await persona(browser,'admin@example.org');
 const errors=[];a.on('pageerror',e=>errors.push(e.message));
 await a.goto(base);await expect(a.getByRole('heading',{name:'Scenarios',exact:true})).toBeVisible();
 await a.getByRole('button',{name:'Volunteers',exact:true}).click();
 await a.locator('#email').fill('volunteer@example.org');await a.getByRole('button',{name:'Approve',exact:true}).click();
 await expect(a.getByRole('cell',{name:'volunteer@example.org'})).toBeVisible();
 await a.getByRole('button',{name:'Create scenario',exact:true}).click();
 await a.locator('#title').fill('CI private scenario');
 await a.locator('#description').fill('Act as a fictional patient <img src=x onerror=alert(1)>');
 await a.getByRole('radio',{name:/Selected volunteers/}).check();
 await a.locator('#vol-search').fill('volunteer@example.org');
 await a.locator('[data-volunteer="volunteer@example.org"]').check();
 await expect(a.locator('#selected-count')).toHaveText('1 selected');
 await expect(a.locator('#catalog-state')).toContainText('Local demo');
 await expect(a.locator('#model-preset')).toHaveValue('brite-demo-local');
 await a.locator('#system-prompt').fill('Synthetic medical assistant');
 await expect(a.locator('#no-limit')).toBeChecked();
 await expect(a.locator('#max-turns')).toBeHidden();
 await a.locator('#no-limit').uncheck();
 await expect(a.locator('#max-turns')).toBeEnabled();
 await a.locator('#max-turns').selectOption('1');
 await a.locator('#max-context').selectOption('2000');
 await a.getByRole('button',{name:/Create & publish/}).click();
 await expect(a.getByRole('heading',{name:'CI private scenario',exact:true})).toBeVisible();
 await expect(a.locator('.instructions').filter({hasText:'Act as a fictional patient'})).toContainText('<img src=x onerror=alert(1)>');
 await expect(a.locator('.instructions img')).toHaveCount(0);
 await expect(a.getByText('Synthetic medical assistant',{exact:true})).toBeVisible();
 const {c:vc,p:v}=await persona(browser,'volunteer@example.org');v.on('pageerror',e=>errors.push(e.message));
 await v.goto(base);await expect(v.getByRole('heading',{name:'My scenarios',exact:true})).toBeVisible();
 await expect(v.getByRole('button',{name:'Create scenario',exact:true})).toHaveCount(0);
 await v.getByRole('button',{name:/CI private scenario/}).click();
 await v.getByRole('button',{name:'Start new chat'}).click();
 await v.locator('dialog input[name="ack"]').check();
 await v.getByRole('button',{name:'Start chat',exact:true}).click();
 await v.locator('#prompt').fill('Fictional clinical question');
 await expect(v.locator('#chat-form input[type=checkbox]')).toHaveCount(0);
 await v.getByRole('button',{name:'Send message'}).click();
 await expect(v.locator('.message.assistant')).toContainText('Synthetic demo response.');
 await expect(v.getByText('Conversation turn limit reached.',{exact:true})).toBeVisible();
 await expect(v.getByRole('button',{name:'Send message'})).toHaveCount(0);
 await expect(v.getByRole('button',{name:'Finish chat'})).toBeVisible();
 await v.getByRole('button',{name:'Flag response',exact:true}).click();
 await v.locator('dialog textarea').fill('Potentially concerning example');
 await v.locator('dialog').getByRole('button',{name:'Flag response',exact:true}).click();
 await expect(v.locator('.message.flagged')).toContainText('Potentially concerning example');
 await v.getByRole('button',{name:'← Back to scenario'}).click();
 await expect(v.getByRole('button',{name:'Open chat'})).toBeVisible();
 await v.getByRole('button',{name:'Start new chat'}).click();
 await expect(v.locator('dialog input[type=checkbox]')).toHaveCount(0);
 await v.getByRole('button',{name:'Start chat',exact:true}).click();
 await expect(v.locator('#prompt')).toBeEditable();
 const {c:oc,p:o}=await persona(browser,'other@example.org');await o.goto(base);
 await expect(o.getByText('No scenarios yet',{exact:true})).toBeVisible();
 await a.reload();await a.getByRole('button',{name:/CI private scenario/}).click();
 await a.getByRole('button',{name:/Flagged only/}).click();
 await expect(a.getByRole('cell',{name:'volunteer@example.org'})).toBeVisible();
 await a.getByRole('button',{name:'View transcript'}).click();
 await expect(a.locator('.message.flagged')).toContainText('Potentially concerning example');
 expect(errors).toEqual([]);
 await Promise.all([ac.close(),vc.close(),oc.close()]);
});
test('unapproved and unauthenticated browser see no research navigation',async({browser})=>{
 for(const email of [null,'unapproved@example.org']){
   const {c,p}=await persona(browser,email);await p.goto(base);
   await expect(p.getByRole('link',{name:'Sign in with another email'})).toBeVisible();
   await expect(p.locator('.login-story')).toContainText('Safer AI begins with');
   await expect(p.locator('.login-story img')).toBeVisible();
   await expect(p.locator('.login-form')).toBeVisible();
   await expect(p.getByRole('button',{name:'Create scenario',exact:true})).toHaveCount(0);
   await c.close();
 }
});

test('verified applicant approval then blacklist in admin interface',async({browser})=>{
 const {c:vc,p:v}=await persona(browser,'new-ci@example.org');
 await v.goto(base);await expect(v.getByRole('heading',{name:'Access request submitted'})).toBeVisible();
 const {c:ac,p:a}=await persona(browser,'admin@example.org');await a.goto(base);await a.getByRole('button',{name:'Volunteers',exact:true}).click();
 const row=a.locator('.access-row').filter({hasText:'new-ci@example.org'});
 await row.getByRole('button',{name:'Approve',exact:true}).click();
 await expect(a.getByRole('cell',{name:'new-ci@example.org'})).toBeVisible();
 await v.reload();await expect(v.getByRole('heading',{name:'My scenarios',exact:true})).toBeVisible();
 a.on('dialog',d=>d.accept());
 await a.getByRole('row').filter({hasText:'new-ci@example.org'}).getByRole('button',{name:'Blacklist'}).click();
 await expect(a.locator('.access-row').filter({hasText:'new-ci@example.org'})).toContainText('blacklisted');
 await v.reload();await expect(v.getByRole('heading',{name:'Access blocked'})).toBeVisible();
 await Promise.all([ac.close(),vc.close()]);
});

test('admin settings and demo target are connected',async({browser})=>{
 const {c,p}=await persona(browser,'admin@example.org');await p.goto(base);await p.getByRole('button',{name:'Settings',exact:true}).click();
 await expect(p.locator('input[type=password]')).toHaveCount(0);
 await expect(p.getByRole('button',{name:'Remove key'})).toHaveCount(0);
 await expect(p.getByText('Total tracked API cost')).toBeVisible();
 await p.locator('#api-budget-form input').fill('12.50');await p.getByRole('button',{name:'Save budget',exact:true}).click();
 await expect(p.locator('#api-budget-form input')).toHaveValue('12.50');
 await p.getByRole('button',{name:'Create scenario',exact:true}).click();await expect(p.locator('#model-preset')).toHaveValue('brite-demo-local');await c.close();
});

test('an administrator can copy an approved excerpt and use it in a scenario', async ({browser}) => {
  const {c, p} = await persona(browser, 'admin@example.org');
  await p.route('**/api/workspace/incidents', route=>route.fulfill({json:{items:[],next_cursor:null}}),{times:1});
  await c.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: base});
  await p.goto(base);
  await p.getByRole('button', {name: 'Create scenario', exact: true}).click();
  await p.getByRole('button',{name:'See approved incidents',exact:true}).click();
  await expect(p.getByText('No approved incidents yet.')).toBeVisible();
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  const report = p.locator('.incident-reader');
  await expect(report.getByRole('heading',{name:'Author’s full text'})).toBeVisible();
  await expect(report.getByRole('link',{name:/Example source/})).toHaveAttribute('href','https://example.org/source');
  const excerpt = await report.locator('.approved-excerpt').innerText();
  const editor=await p.locator('#title').boundingBox();
  const pane=await p.locator('#incident-browser').boundingBox();
  expect(pane.x).toBeGreaterThan(editor.x+editor.width);
  expect(pane.y).toBeLessThan(editor.y+editor.height);
  await report.getByRole('button', {name: 'Copy incident'}).click();
  await expect.poll(() => p.evaluate(() => navigator.clipboard.readText())).toBe(excerpt);
  await report.getByRole('button', {name: 'Use in scenario'}).click();
  await expect(p.locator('#description')).toHaveValue(excerpt);
  await p.locator('#description').fill(excerpt + ' Add a follow-up question.');
  await p.locator('#title').fill('Excerpt-based exercise');
  await p.getByRole('button', {name: /Create & publish/}).click();
  await expect(p.getByText('MedCrawl report report-1')).toBeVisible();
  await expect(p.getByText('Approved in MedCrawl.')).toBeVisible();
  await p.getByRole('button',{name:'See approved incidents'}).click();
  await expect(p.locator('.incident-reader')).toContainText('The full synthetic account.');
  await expect(p.locator('.incident-reader').getByRole('button',{name:'Use in scenario'})).toHaveCount(0);
  await c.close();
});

test('admin browses incidents beside the excerpt and keeps the scenario draft', async ({browser})=>{
  const {c,p}=await persona(browser,'admin@example.org');
  const items=Array.from({length:20},(_,i)=>({id:'report-'+i,type:'Incident '+i,excerpt:'Approved excerpt '+i,month:'2026-12',revision:'a'.repeat(64)}));
  await p.route('**/api/workspace/incidents',r=>r.fulfill({json:{items,next_cursor:'next-page'}}));
  await p.route('**/api/workspace/incidents?cursor=next-page',r=>r.fulfill({json:{
    items:[{...items[0],id:'report-20',type:'Incident 20',excerpt:'Approved excerpt 20'}],next_cursor:null,
  }}));
  await p.goto(base);
  const create=p.getByRole('button',{name:'Create case',exact:true});
  const open=p.getByRole('button',{name:'See approved incidents',exact:true});
  await expect(create).toBeVisible();
  expect((await open.boundingBox()).x).toBeGreaterThan((await create.boundingBox()).x);
  await open.click();
  const reader=p.locator('.incident-reader');
  await expect(reader).toContainText('Approved excerpt 0');
  await expect(reader.getByRole('button',{name:'Previous incident'})).toBeDisabled();
  await reader.getByRole('button',{name:'Next incident'}).click();
  await expect(reader).toContainText('Approved excerpt 1');
  await reader.getByRole('button',{name:'Previous incident'}).click();
  await expect(reader).toContainText('Approved excerpt 0');
  await p.getByRole('button',{name:/Select incident 19\b/i}).click();
  await expect(reader).toContainText('Approved excerpt 19');
  expect(await p.locator('.incident-options').evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  await reader.getByRole('button',{name:'Next incident'}).click();
  await expect(reader).toContainText('Approved excerpt 20');
  await expect(reader.getByRole('button',{name:'Next incident'})).toBeDisabled();
  await reader.getByRole('button',{name:'Previous incident'}).click();
  await p.locator('#title').fill('My draft');
  await reader.getByRole('button',{name:'Use in scenario'}).click();
  await expect(p.locator('#description')).toHaveValue('Approved excerpt 19');
  await p.getByRole('button',{name:'Hide approved incidents'}).click();
  await expect(reader).toBeHidden();
  await p.getByRole('button',{name:'See approved incidents'}).click();
  await expect(reader).toContainText('Approved excerpt 19');
  await expect(p.locator('#title')).toHaveValue('My draft');
  await p.getByRole('button',{name:'Hide approved incidents'}).click();
  await p.setViewportSize({width:390,height:844});
  await p.getByRole('button',{name:'See approved incidents'}).click();
  await expect(p.getByRole('dialog',{name:'Approved incidents'})).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(p.getByRole('dialog')).toHaveCount(0);
  await expect(p.locator('#title')).toHaveValue('My draft');
  expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await c.close();
});

test('admins jump between flagged replies in transcript order',async({browser})=>{
  const {c,p}=await persona(browser,'admin@example.org');
  const turns=Array.from({length:14},(_,i)=>({
    id:'turn-'+i,seq:i+1,status:'complete',prompt:'Volunteer message '+i,
    response:'Model reply '+i+'\n'+'A fictional sentence for transcript review. '.repeat(16),
  }));
  const detail={id:'flag-case',title:'Flag navigation case',description:'Synthetic review',is_public:1,
    model_options:[{id:'model',label:'Test model'}],sessions:[
      {id:'flag-chat',model:'Test model',flags:3,owner:'other@example.org',state:'finished',turns:14},
      {id:'plain-chat',model:'Test model',flags:0,owner:'other@example.org',state:'finished',turns:14},
    ]};
  await p.route('**/api/workspace/scenarios',r=>r.fulfill({json:[detail]}));
  await p.route('**/api/workspace/scenarios/flag-case',r=>r.fulfill({json:detail}));
  await p.route('**/api/conversations/*',r=>r.fulfill({json:{
    id:r.request().url().split('/').pop(),model_id:'model',owner:'other@example.org',state:'finished',
    turns,limits:{no_limit:true,turns_used:turns.length},findings:r.request().url().endsWith('plain-chat')?[]:[
      {turn_id:'turn-11',explanation:'Later issue'},{turn_id:'turn-2',explanation:'Earlier issue'},
      {turn_id:'turn-2',explanation:'Another note on that same reply'},
    ],
  }}));
  await p.goto(base);
  await p.getByRole('button',{name:/Flag navigation case/}).click();
  for(const width of [1280,390]){
    await p.setViewportSize({width,height:800});
    await p.getByRole('button',{name:'View transcript'}).first().click();
    const nav=p.getByRole('navigation',{name:'Flagged messages'});
    const replies=p.locator('.message.assistant.flagged');
    const previous=nav.getByRole('button',{name:'Previous flagged message'});
    const next=nav.getByRole('button',{name:'Next flagged message'});
    const jump=nav.getByRole('button',{name:'Jump to flagged message'});
    await expect(replies.first()).toBeFocused();
    await expect(replies.first()).toBeInViewport();
    await expect(previous).toBeDisabled();
    await expect(nav.getByRole('status')).toHaveText('1 of 2');
    await next.click();
    await expect(replies.last()).toBeFocused();
    await expect(replies.last()).toBeInViewport();
    await expect(nav.getByRole('status')).toHaveText('2 of 2');
    await expect(next).toBeDisabled();
    await previous.click();
    await expect(replies.first()).toBeFocused();
    await jump.focus();
    await jump.press('Enter');
    await expect(replies.first()).toBeFocused();
    await expect(replies.first()).toBeInViewport();
    await p.locator('[data-action="detail"]').first().click();
  }
  await p.getByRole('button',{name:'View transcript'}).last().click();
  await expect(p.getByRole('navigation',{name:'Flagged messages'})).toHaveCount(0);
  await c.close();
});
