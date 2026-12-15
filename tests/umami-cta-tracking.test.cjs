const {test} = require('bun:test');
const assert = require('node:assert/strict');
const {resolveCtaEvent: resolve, trackCtaClick, commandPrefix, sanitizePath} = require('../src/clientModules/umamiCtaTracking.js');
const check = (input, eventName, target) => assert.deepEqual(resolve({pathname:'/pricing/?email=a@b.com#secret', ...input}), {eventName, data:{path:'/pricing', target}});
test('all five events emit only the path and sanitized target', () => {
 check({href:'https://console.postgres.ai/addorg?org=secret#token'},'cta_console_click','/addorg');
 check({href:'/supabase'},'cta_supabase_click','supabase_page');
 check({href:'https://console.postgres.ai/get-started?plan=growth&email=a@b.com'},'cta_pricing_plan_click','growth');
 check({href:'/tools/explain?plan=secret'},'cta_explain_click','/tools/explain');
 check({isButton:true,action:'npx_copy',target:'npx pgai@latest plan analyze private.json --token=secret'},'cta_npx_copy','npx pgai@latest plan analyze');
});
test('priority emits exactly one event for overlapping intents', () => {
 check({isButton:true, action:'npx_copy',target:'npx pgai skills',href:'https://console.postgres.ai/get-started?plan=starter'},'cta_npx_copy','npx pgai skills');
 check({href:'https://console.postgres.ai/?partner=supabase&org=private',action:'pricing_plan',target:'dblab-2vcpu-8gib'},'cta_pricing_plan_click','dblab-2vcpu-8gib');
 check({href:'https://console.postgres.ai/?partner=supabase-oauth&org=private'},'cta_supabase_click','supabase_oauth');
 check({href:'/supabase', action:'explain'},'cta_supabase_click','supabase_page');
 check({href:'https://console.postgres.ai/',action:'explain',target:'copy_agent_prompt'},'cta_explain_click','copy_agent_prompt');
});
test('all plan attributes are allowlisted, including mailto enterprise', () => {
 for(const target of ['starter','growth','scale','enterprise','dblab-2vcpu-8gib','dblab-4vcpu-16gib','dblab-8vcpu-32gib','dblab-enterprise']) check({href:'mailto:sales@postgres.ai',action:'pricing_plan',target},'cta_pricing_plan_click',target);
 assert.equal(resolve({href:'mailto:private@example.com',action:'pricing_plan',target:'private@example.com'}),null);
});
test('public briefs and unrelated or spoofed hosts never count', () => {
 for(const href of ['https://console.postgres.ai/shared/brief/secret','https://console.postgres.ai/shared/anything?token=secret','https://console.postgres.ai.evil.test/','https://other.test/supabase','https://other.test/tools/explain','javascript:alert(1)']) assert.equal(resolve({href}),null);
 assert.equal(resolve({href:'https://console.postgres.ai/shared/brief/x',action:'pricing_plan',target:'starter'}),null);
});
test('PII, opaque IDs, arguments and untrusted targets cannot leak', () => {
 check({href:'https://console.postgres.ai/org/private-user-id?email=a@b.com#token'},'cta_console_click','/');
 for(const path of ['/people/a@b.com','/people/a%40b.com','/org/12345678-abcd-1234-abcd-123456789abc']) assert.equal(sanitizePath(path),'/');
 assert.equal(sanitizePath('/'),'/'); assert.equal(sanitizePath('/docs/monitoring/'),'/docs/monitoring');
 assert(sanitizePath('/docs/'+Array(40).fill('word').join('/')).length <= 160);
 for(const command of ['npx pgai skills --email=a@b.com','npx pgai mon sql "select secret"','npx pgai mcp install --token secret']) assert(!commandPrefix(command).includes('secret'));
 assert.equal(commandPrefix('npx evil-private-package --token foo'),null);
 assert.equal(commandPrefix('# comment\nnpx pgai mon deploy --ip-first secret'),'npx pgai mon deploy');
 assert.equal(resolve({isButton:true,action:'npx_copy',target:'private@example.com'}),null);
});
function clickControl(attrs, tagName='A', command) {
 const control={tagName,getAttribute:name=>attrs[name] || null,parentElement:{children:command ? [{tagName:'CODE',textContent:command}] : []}};
 return {target:{closest:()=>control}}; // nested SVG/span resolves to its control
}
test('delegation handles nested targets, fallback code, missing Umami and thrown errors', () => {
 const calls=[];const win={location:{pathname:'/pricing/',origin:'https://postgres.ai'},umami:{track:(...args)=>calls.push(args)}};
 const click=clickControl({href:'https://console.postgres.ai/?partner=supabase&org=private'});
 trackCtaClick(click,win);assert.deepEqual(calls,[['cta_supabase_click',{path:'/pricing',target:'supabase_oauth'}]]);
 trackCtaClick(clickControl({},'BUTTON','npx pgai mon sql --token secret'),win);
 assert.deepEqual(calls[1],['cta_npx_copy',{path:'/pricing',target:'npx pgai mon sql'}]);
 trackCtaClick(clickControl({},'BUTTON','SELECT private'),win);assert.equal(calls.length,2);
 assert.doesNotThrow(()=>trackCtaClick(click,{location:win.location}));
 assert.doesNotThrow(()=>trackCtaClick(click,{...win,umami:{track(){throw Error('offline')}}}));
 assert.doesNotThrow(()=>trackCtaClick({target:null},win));
});
