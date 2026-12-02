"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require("node:path");
const code=fs.readFileSync(path.join(__dirname,"locket-local.js"),"utf8");
const defaults=JSON.parse(fs.readFileSync(path.join(__dirname,"src/captions.json"),"utf8"));
const prefsKey="locket-local.preferences.v1",csrfKey="locket-local.form-tokens.v1",base="http://locket-local.test";
const rc={url:"https://api.revenuecat.com/v1/subscribers/test-user",headers:{"User-Agent":"Locket/5188",Authorization:"PRIVATE-TOKEN"}};
const media={url:"https://firebaseremoteconfig.googleapis.com/v1/projects/locket-4252a/namespaces/firebase:fetch",headers:{}};
const res=body=>({status:200,body:JSON.stringify(body)});
let checks=0;
class FixedDate extends Date{constructor(...args){super(...(args.length?args:["2026-12-02T18:00:00.000Z"]));}static now(){return Date.parse("2026-12-02T18:00:00.000Z");}}
function run(request,response,options={}){
 const store=options.store||{},logs=[];let output,calls=0;
 const context={$request:request,Date:FixedDate,console:{log(s){logs.push(s);}},$done(value){calls++;output=JSON.parse(JSON.stringify(value));},$persistentStore:{read(k){return store[k]||null;},write(v,k){if(options.failWrite)return false;store[k]=v;return true;}}};
 if(response!==undefined)context.$response=response;
 vm.runInNewContext(code,context,{timeout:1000});assert.equal(calls,1);
 return{output,store,logs};
}
function check(name,fn){fn();checks++;process.stdout.write("PASS "+name+"\n");}
function save(store,prefs,extra={}){
 run({url:base+"/custom"},undefined,{store});
 const csrf=JSON.parse(store[csrfKey]).slice(-1)[0].value;
 return run({url:base+"/custom/save",method:"POST",headers:{Origin:base,...extra.headers},body:new URLSearchParams({csrf,payload:JSON.stringify(prefs),...extra.fields}).toString()},undefined,{store,...extra.options});
}
check("full media updates enable the native audience picker without dropping other fields",()=>{
 const input={state:"UPDATE",templateVersion:"keep",entries:{send_to_self_only_mode:"disabled",other:"keep"}};
 const r=run(media,res(input)),body=JSON.parse(r.output.body);
 assert.equal(body.entries.send_to_self_only_mode,"always_enabled");assert.equal(body.entries.other,"keep");assert.equal(body.templateVersion,"keep");
 assert.ok(r.logs.includes("[LL11.3] self-only picker configured"));
});
check("private, all and selected-friend posts remain exactly as chosen by native Locket",()=>{
 for(const host of ["api.locketcamera.com","us-central1-locket-4252a.cloudfunctions.net"]){
  for(const audience of [{sent_to_self_only:true,sent_to_all:false,recipients:[]},{sent_to_self_only:false,sent_to_all:true,recipients:[]},{sent_to_self_only:false,sent_to_all:false,recipients:["PRIVATE-FRIEND"]}]){
   const request={url:"https://"+host+"/postMomentV2",method:"POST",headers:{Authorization:"PRIVATE-TOKEN"},body:JSON.stringify({data:{...audience,thumbnail_url:"https://example.test/PRIVATE-IMAGE",update_streak_for_yyyymmdd:{value:"20261203"}}})};
   const before=JSON.stringify(request);
   for(const raw of [undefined,JSON.stringify({privateMode:true,captions:defaults}),"broken preferences"]){
    const store=raw?{[prefsKey]:raw}:{};
    assert.deepEqual(run(request,undefined,{store}).output,{});
    assert.deepEqual(run(request,res({result:{status:431,errors:["PRIVATE-ERROR"]}}),{store}).output,{});
   }
   assert.equal(JSON.stringify(request),before);
  }
 }
});
check("legacy v11 captions survive while the old global privacy switch is retired",()=>{
 const captions=[["mine","Câu đã sửa ở v11","🫶","#112233","#445566"]];
 const store={[prefsKey]:JSON.stringify({privateMode:true,captions})};
 const page=run({url:base+"/custom"},undefined,{store}).output.response.body;
 assert.ok(page.includes("Câu đã sửa ở v11"));assert.equal(page.includes('id="privateMode"'),false);assert.equal(page.includes('getElementById(\'privateMode\')'),false);
 const entries=JSON.parse(run(media,res({state:"UPDATE",entries:{}}),{store}).output.body).entries;
 assert.equal(JSON.parse(entries.overlay_items)[0].items[0].caption.text,captions[0][1]);
 assert.equal(save(store,{captions,privateMode:true}).output.response.status,200);assert.deepEqual(JSON.parse(store[prefsKey]),{captions});
});
check("caption text cannot break out of the settings script and the editor script compiles",()=>{
 const store={[prefsKey]:JSON.stringify({captions:[["mine","</script><script>PRIVATE-XSS</script>","✨","#123456","#654321"]]})};
 const page=run({url:base+"/custom"},undefined,{store}).output.response.body;
 assert.equal(page.includes("</script><script>PRIVATE-XSS"),false);assert.ok(page.includes("\\u003c/script>"));
 assert.doesNotThrow(()=>new vm.Script(page.match(/<script>([\s\S]*?)<\/script>/)[1]));
});
check("custom caption saves replace only owned captions and preserve built-in groups",()=>{
 const store={},prefs={captions:[["custom","Câu tôi tự viết","✨","#112233","#445566"]]};
 assert.equal(save(store,prefs).output.response.status,200);assert.deepEqual(JSON.parse(store[prefsKey]),prefs);
 const keep={section:"Keep",items:[{overlay_id:"caption:standard",source:"local"}]};
 const old={section:"✨ Chú thích riêng",items:[{overlay_id:"caption:alkala_personal_old"}]};
 const entries=JSON.parse(run(media,res({state:"UPDATE",entries:{overlay_items:JSON.stringify([keep,old])}}),{store}).output.body).entries;
 const groups=JSON.parse(entries.overlay_items);assert.equal(groups[0].items.length,1);assert.equal(groups[0].items[0].caption.text,"Câu tôi tự viết");assert.deepEqual(groups[1],keep);assert.equal(groups.length,2);
});
check("settings reject cross-origin writes, expired forms and invalid caption data",()=>{
 const store={[prefsKey]:JSON.stringify({captions:defaults})},original=store[prefsKey];
 assert.equal(save(store,{captions:defaults},{headers:{Origin:"https://evil.test"}}).output.response.status,403);
 assert.equal(save(store,{captions:defaults},{fields:{csrf:"wrong"}}).output.response.status,403);
 run({url:base+"/custom"},undefined,{store});const pool=JSON.parse(store[csrfKey]),expired=pool[pool.length-1];expired.expires=FixedDate.now()-1;store[csrfKey]=JSON.stringify(pool);
 assert.equal(run({url:base+"/custom/save",method:"POST",headers:{Origin:base},body:new URLSearchParams({csrf:expired.value,payload:JSON.stringify({captions:defaults})}).toString()},undefined,{store}).output.response.status,403);
 for(const captions of [[["a","x","","#BAD","#123456"]],[defaults[0],defaults[0]],Array.from({length:33},(_,i)=>["id_"+i,"x","","#123456","#654321"])])assert.equal(save(store,{captions}).output.response.status,400);
 assert.equal(store[prefsKey],original);
});
check("two open editor tabs retain independent tokens and can both save",()=>{
 const store={};run({url:base+"/custom?v=11.3"},undefined,{store});const first=JSON.parse(store[csrfKey]).slice(-1)[0].value;
 run({url:base+"/custom?v=11.3"},undefined,{store});const second=JSON.parse(store[csrfKey]).slice(-1)[0].value;assert.notEqual(first,second);
 function submit(csrf,text){return run({url:base+"/custom/save",method:"POST",headers:{Origin:base,Accept:"application/json"},body:new URLSearchParams({csrf,payload:JSON.stringify({captions:[["mine",text,"✨","#123456","#654321"]]})}).toString()},undefined,{store}).output.response;}
 assert.equal(JSON.parse(submit(first,"Tab đầu").body).ok,true);assert.equal(JSON.parse(submit(second,"Tab sau").body).ok,true);assert.equal(JSON.parse(store[prefsKey]).captions[0][1],"Tab sau");
 assert.equal(JSON.parse(submit(first,"Không được ghi đè").body).code,"FORM_TOKEN_INVALID");assert.equal(JSON.parse(store[prefsKey]).captions[0][1],"Tab sau");
});
check("fresh token endpoint recovers expired forms and separates origin and storage errors",()=>{
 const store={};const tokenRequest={url:base+"/custom/token",headers:{Accept:"application/json",Origin:base}};
 const t=JSON.parse(run(tokenRequest,undefined,{store}).output.response.body);assert.equal(t.ok,true);
 const pool=JSON.parse(store[csrfKey]);pool.forEach(token=>token.expires=FixedDate.now()-1);store[csrfKey]=JSON.stringify(pool);
 const data={captions:[["new","Nội dung giữ nguyên","🫶","#123456","#654321"]]};
 function submit(csrf,options={}){return run({url:base+"/custom/save",method:"POST",headers:{Origin:base,Accept:"application/json",...options.headers},body:new URLSearchParams({csrf,payload:JSON.stringify(data)}).toString()},undefined,{store,...options}).output.response;}
 assert.equal(JSON.parse(submit(t.csrf).body).code,"FORM_TOKEN_EXPIRED");assert.equal(store[prefsKey],undefined);
 const fresh=JSON.parse(run(tokenRequest,undefined,{store}).output.response.body);
 assert.equal(JSON.parse(submit(fresh.csrf,{headers:{Origin:"null"}}).body).code,"FORM_ORIGIN");
 assert.equal(JSON.parse(submit(fresh.csrf,{failWrite:true}).body).code,"FORM_STORAGE");assert.equal(store[prefsKey],undefined);
 assert.equal(JSON.parse(submit(fresh.csrf,{headers:{Origin:base+":80"}}).body).ok,true);assert.deepEqual(JSON.parse(store[prefsKey]),data);
 assert.equal(JSON.parse(run({...tokenRequest,headers:{Origin:"https://evil.test",Accept:"application/json"}},undefined,{store}).output.response.body).code,"FORM_ORIGIN");
});
check("form-token storage is bounded while caption saves survive unrelated tab reloads",()=>{
 const store={};for(let i=0;i<25;i++)run({url:base+"/custom?v=11.3"},undefined,{store});assert.equal(JSON.parse(store[csrfKey]).length,16);
 assert.equal(save(store,{captions:defaults}).output.response.status,200);const original=store[prefsKey];
 run({url:base+"/custom?v=11.3"},undefined,{store});assert.equal(store[prefsKey],original);
});
check("zero custom captions keeps the native caption controls",()=>{
 const store={};save(store,{captions:[]});
 const before=store[prefsKey],page=run({url:base+"/custom"},undefined,{store}).output.response.body;
 const initial=JSON.parse(page.match(/const initial=([\s\S]*?);\nconst rows=/)[1]);
 assert.deepEqual(initial.captions,[]);assert.deepEqual(initial.defaults,defaults);assert.equal(store[prefsKey],before);
 const entries=JSON.parse(run(media,res({state:"UPDATE",entries:{}}),{store}).output.body).entries;
 const groups=JSON.parse(entries.overlay_items);assert.equal(groups.some(g=>g.section==="✨ Chú thích riêng"),false);assert.ok(groups.some(g=>g.items.some(i=>i.overlay_id==="caption:standard")));
});
check("failed settings writes never report success",()=>{
 const store={};assert.notEqual(save(store,{captions:defaults},{options:{failWrite:true}}).output.response.status,200);assert.equal(store[prefsKey],undefined);
});
check("both video branches stay at thirty seconds and all sixteen default captions remain",()=>{
 const input={state:"UPDATE",entries:{camera_video_recording:JSON.stringify({default:{maximum_duration:10000,size:720},gold:{maximum_duration:10000,video_codec:"h264"}}),feature_gates:'{"other":"disabled"}',upsell_features:'{"other":false}',unrelated:"keep"}};
 const entries=JSON.parse(run(media,res(input)).output.body).entries,recording=JSON.parse(entries.camera_video_recording);
 assert.equal(recording.default.maximum_duration,30000);assert.equal(recording.gold.maximum_duration,30000);assert.equal(recording.default.size,720);assert.equal(recording.gold.video_codec,"h264");
 assert.equal(JSON.parse(entries.camera).max_duration,30);assert.equal(JSON.parse(entries.camera_roll).max_duration,30);assert.equal(entries.video_max_duration,"30.0");
 assert.equal(JSON.parse(entries.feature_gates).camera_roll,"enabled");assert.equal(JSON.parse(entries.feature_gates).other,"disabled");assert.equal(entries.unrelated,"keep");assert.equal(JSON.parse(entries.overlay_items)[0].items.length,16);
});
check("NO_CHANGE, malformed and failed responses never become partial configuration updates",()=>{
 for(const body of [{state:"NO_CHANGE"},{state:"UPDATE",entries:null},{state:"UPDATE",entries:{camera:"bad JSON"}},{state:"UPDATE",entries:{camera_video_recording:'{"default":[]}'}}])assert.deepEqual(run(media,res(body)).output,{});
 assert.deepEqual(run(media,{status:403,body:'{"state":"UPDATE","entries":{}}'}).output,{});
 const headers={"If-None-Match":"old",Authorization:"PRIVATE-AUTH","X-Goog-Test":"keep"};assert.deepEqual(run({...media,headers}).output.headers,{Authorization:"PRIVATE-AUTH","X-Goog-Test":"keep"});
});
check("RevenueCat remains scoped to Locket and preserves unrelated subscription data and auth",()=>{
 const r=run(rc,res({subscriber:{subscriptions:{other:{keep:true}},entitlements:{Other:{keep:true}}}}));const b=JSON.parse(r.output.body).subscriber;
 assert.equal(b.entitlements.Gold.product_identifier,"locket_1600_1y");assert.equal(b.entitlements.Other.keep,true);assert.equal(b.subscriptions.other.keep,true);
 assert.deepEqual(run({...rc,headers:{"User-Agent":"OtherApp/1"}},res({subscriber:{}})).output,{});assert.deepEqual(run({...rc,headers:{...rc.headers,"If-None-Match":"old"}}).output.headers,rc.headers);
 assert.deepEqual(run(rc,{status:403,body:'{"subscriber":{}}'}).output,{});
});
check("wrong hosts and unrelated apps are untouched",()=>{
 for(const url of ["https://api.locketcamera.com/getGroupMessages","https://api.locketcamera.com/getFilters","https://api.locketcamera.com/generateFilteredImage","http://locket-local.test.evil/custom"] )assert.deepEqual(run({url}).output,{});
 assert.deepEqual(run({...media,url:media.url.replace("locket-4252a","another-app")},res({state:"UPDATE",entries:{}})).output,{});
});
check("status separates configured picker from observed UI and ignores old private counters",()=>{
 const store={"locket-local.v11.event.27":JSON.stringify({count:99,last:"2026-12-02T18:00:00.000Z"})};run(media,res({state:"UPDATE",entries:{}}),{store});const before=JSON.stringify(store);
 const page=run({url:base+"/status"},undefined,{store}).output.response.body;
 assert.ok(page.includes("Locket Local v11.3"));assert.ok(page.includes("self-only picker configured"));assert.equal(page.includes("private server confirmed"),false);assert.equal(page.includes("OBSERVED 99"),false);assert.equal(JSON.stringify(store),before);
});
check("rewritten config activates under the Firebase 12.8 ETag gate with an unchanged upstream template",()=>{
 // Model the documented SDK gate: setLastETag updates the fetch timestamp only
 // when its value changes; activate ignores fetched values older than lastApply.
 function activates(etag){let lastTag='"server-template-35"',updated=100,applied=200;if(etag!==lastTag){lastTag=etag;updated=300;}return updated>applied;}
 assert.equal(activates('"server-template-35"'),false);
 const input={...res({state:"UPDATE",templateVersion:"35",entries:{overlay_items:JSON.stringify([{section:"General",items:[{overlay_id:"caption:standard",source:"local"}]}])}}),headers:{etag:'"server-template-35"'}};
 const r=run(media,input);assert.equal(activates(r.output.headers.etag),true);
 const groups=JSON.parse(JSON.parse(r.output.body).entries.overlay_items);assert.equal(groups[0].items.length,16);assert.equal(groups[1].section,"General");
});
check("caption edits change the cache tag while identical output stays stable and transport headers match the new body",()=>{
 const store={},input={...res({state:"UPDATE",entries:{unrelated:"keep"}}),headers:{ETag:'"server-template-35"',"Content-Length":"123","Content-Encoding":"gzip","Cache-Control":"max-age=43200","Content-Type":"application/json","X-Test":"keep"}};
 const before=JSON.stringify(input),first=run(media,input,{store}).output;
 assert.equal(first.headers.ETag,undefined);assert.equal(first.headers["Content-Length"],undefined);assert.equal(first.headers["Content-Encoding"],undefined);assert.equal(first.headers["Cache-Control"],"no-store");assert.equal(first.headers["X-Test"],"keep");assert.equal(first.headers["Content-Type"],"application/json");
 assert.equal(run(media,input,{store}).output.headers.etag,first.headers.etag);
 assert.equal(save(store,{captions:[["mine","Câu vừa đổi","✨","#112233","#445566"]]}).output.response.status,200);
 const second=run(media,input,{store}).output;assert.notEqual(second.headers.etag,first.headers.etag);assert.equal(run(media,input,{store}).output.headers.etag,second.headers.etag);assert.equal(JSON.stringify(input),before);
 assert.equal(JSON.parse(JSON.parse(second.body).entries.overlay_items)[0].items[0].caption.text,"Câu vừa đổi");
 assert.deepEqual(run(media,{...res({state:"NO_CHANGE"}),headers:input.headers}).output,{});
});
check("configurations have no posting hooks and retain only media, subscription and local-editor routes",()=>{
 const optional=["locket-diagnostic.sgmodule","remote/locket-local.conf","remote/locket-local.sgmodule","remote/locket-diagnostic.sgmodule"].filter(file=>fs.existsSync(path.join(__dirname,file)));
 for(const file of ["locket-local.conf","locket-local.sgmodule",...optional]){
  const config=fs.readFileSync(path.join(__dirname,file),"utf8");assert.ok(config.includes("#!name=Locket Local v11.3"));assert.equal(config.includes("locket-private-"),false);assert.equal(config.includes("api.locketcamera.com"),false);assert.equal(config.includes("postMoment"),false);
  const scripts=config.split("\n").filter(l=>l.includes(" = type=http-"));assert.equal(scripts.length,5);
  for(const line of scripts){const pattern=new RegExp(line.match(/,pattern=(.*?),requires-body=/)[1]);assert.equal(pattern.test("https://api.locketcamera.com/postMomentV2"),false);}
  const local=new RegExp(scripts.find(l=>l.startsWith("locket-status =")).match(/,pattern=(.*?),requires-body=/)[1]);assert.equal(local.test(base+"/custom?v=11.3"),true);assert.equal(local.test(base+"/custom/token"),true);assert.equal(local.test(base+"/custom/save"),true);
  if(config.includes("script-path=https://"))assert.ok(scripts.every(l=>l.endsWith("locket-local.js?v=11.3")));
 }
 assert.equal(code.includes("function privatePost"),false);assert.equal(code.includes("generateFilteredImage"),false);assert.equal(code.includes("custom_widget_frames"),false);
});
process.stdout.write("Passed "+checks+" v11.3 checks. Native picker visibility and real self-only delivery/streaks require iPhone verification.\n");
