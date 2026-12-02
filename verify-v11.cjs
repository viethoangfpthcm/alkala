"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require("node:path");
const code=fs.readFileSync(path.join(__dirname,"locket-local.js"),"utf8");
const defaults=JSON.parse(fs.readFileSync(path.join(__dirname,"src/captions.json"),"utf8"));
const prefsKey="locket-local.preferences.v1",base="http://locket-local.test";
const rc={url:"https://api.revenuecat.com/v1/subscribers/test-user",headers:{"User-Agent":"Locket/5188",Authorization:"PRIVATE-TOKEN"}};
const media={url:"https://firebaseremoteconfig.googleapis.com/v1/projects/locket-4252a/namespaces/firebase:fetch",headers:{}};
const post={url:"https://api.locketcamera.com/postMomentV2",method:"POST",headers:{Authorization:"PRIVATE-TOKEN","Content-Type":"application/json","Content-Length":"123"},body:JSON.stringify({data:{thumbnail_url:"https://example.test/PRIVATE-IMAGE",video_url:"https://example.test/PRIVATE-VIDEO",recipients:["PRIVATE-FRIEND"],sent_to_all:true,sent_to_self_only:false,caption:"PRIVATE-CAPTION",md5:"keep",overlays:[]}})};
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
function privateStore(){return{[prefsKey]:JSON.stringify({privateMode:true,captions:defaults})};}
function check(name,fn){fn();checks++;process.stdout.write("PASS "+name+"\n");}
function save(store,prefs,extra={}){
 run({url:base+"/custom"},undefined,{store});
 const csrf=JSON.parse(store["locket-local.v11.csrf"]).value;
 return run({url:base+"/custom/save",method:"POST",headers:{Origin:base,...extra.headers},body:new URLSearchParams({csrf,payload:JSON.stringify(prefs),...extra.fields}).toString()},undefined,{store,...extra.options});
}
check("default behavior leaves posting audiences unchanged",()=>{
 assert.deepEqual(run(post).output,{});
 assert.ok(run({url:base+"/status"}).output.response.body.includes("TẮT"));
});
check("self-only mode clears all recipients and requests today's real streak update",()=>{
 const before=JSON.stringify(post),r=run(post,undefined,{store:privateStore()}),body=JSON.parse(r.output.body);
 assert.equal(body.data.sent_to_self_only,true);assert.equal(body.data.sent_to_all,false);assert.deepEqual(body.data.recipients,[]);
 assert.deepEqual(body.data.update_streak_for_yyyymmdd,{value:"20261203","@type":"type.googleapis.com/google.protobuf.Int64Value"});
 assert.equal(body.data.caption,"PRIVATE-CAPTION");assert.equal(body.data.video_url,"https://example.test/PRIVATE-VIDEO");assert.equal(body.data.md5,"keep");
 assert.equal(r.output.headers.Authorization,"PRIVATE-TOKEN");assert.equal(r.output.headers["Content-Length"],undefined);
 assert.equal(JSON.stringify(post),before);assert.ok(r.logs.includes("[LL11] private request prepared"));
});
check("self-only supports both observed Locket service hosts",()=>{
 assert.ok(run({...post,url:post.url.replace("api.locketcamera.com","us-central1-locket-4252a.cloudfunctions.net")},undefined,{store:privateStore()}).output.body);
});
check("existing streak and restoration data are preserved without fabrication",()=>{
 for(const field of ["update_streak_for_yyyymmdd","restore_streak_for_yyyymmdd"]){
  const data=JSON.parse(post.body).data;data[field]={value:"20261202","@type":"type.googleapis.com/google.protobuf.Int64Value"};
  const body=JSON.parse(run({...post,body:JSON.stringify({data})},undefined,{store:privateStore()}).output.body);
  assert.deepEqual(body.data[field],data[field]);
  if(field.startsWith("restore"))assert.equal(body.data.update_streak_for_yyyymmdd,undefined);
 }
});
check("unsupported posting versions and ambiguous payloads are blocked when private mode is active",()=>{
 const cases=[{...post,url:post.url.replace("V2","V3")},{...post,url:post.url+"?sent_to_all=true"},{...post,method:"GET"},{...post,body:"not JSON"},{...post,body:'{"thumbnail_url":"https://example.test/x"}'},{...post,headers:{"Content-Encoding":"gzip"}},{...post,headers:{"Content-Type":"text/plain"}}];
 for(const request of cases){const r=run(request,undefined,{store:privateStore()});assert.equal(r.output.response.status,409);assert.equal(r.output.body,undefined);}
});
check("additional audiences cannot survive the self-only rewrite",()=>{
 for(const key of ["group_ids","audience","visibility","sentToAll","private","recipient_groups","targets","channel_ids"]){
  const data=JSON.parse(post.body).data;data[key]=["PRIVATE-FRIEND"];
  assert.equal(run({...post,body:JSON.stringify({data})},undefined,{store:privateStore()}).output.response.status,409);
 }
 const body=JSON.parse(post.body);body.recipients=["PRIVATE-FRIEND"];
 assert.equal(run({...post,body:JSON.stringify(body)},undefined,{store:privateStore()}).output.response.status,409);
});
check("corrupt preferences fail closed instead of silently making a post public",()=>{
 for(const raw of ["not JSON","null",'{"privateMode":"true","captions":[]}',JSON.stringify({privateMode:true,captions:["bad"]})]){
  const r=run(post,undefined,{store:{[prefsKey]:raw}});assert.equal(r.output.response.status,409);
 }
});
check("responses remain unchanged and acceptance is separated from privacy confirmation",()=>{
 const response=res({result:{status:200,data:{canonical_uid:"PRIVATE-ID"}}});
 const r=run(post,response,{store:privateStore()});assert.deepEqual(r.output,{});assert.ok(r.logs.includes("[LL11] private request accepted"));assert.ok(r.logs.includes("[LL11] private confirmation missing"));
 const confirmed=run(post,res({result:{status:200,data:{sent_to_self_only:true,sent_to_all:false,recipients:[]}}}),{store:privateStore()});
 assert.ok(confirmed.logs.includes("[LL11] private server confirmed"));
 const rejected=run(post,res({result:{status:403,errors:["PRIVATE-ERROR"]}}),{store:privateStore()});assert.ok(rejected.logs.includes("[LL11] private server rejected"));assert.deepEqual(rejected.output,{});
});
check("posting diagnostics never persist photos, tokens, friend IDs or captions",()=>{
 const store=privateStore();run(post,undefined,{store});
 const diagnostics=Object.fromEntries(Object.entries(store).filter(([k])=>k.startsWith("locket-local.v11.event.")));
 assert.equal(JSON.stringify(diagnostics).includes("PRIVATE"),false);
 for(const value of Object.values(diagnostics))assert.deepEqual(Object.keys(JSON.parse(value)).sort(),["count","last"]);
});
check("settings page exposes editable defaults and no unescaped user markup",()=>{
 const store={[prefsKey]:JSON.stringify({privateMode:false,captions:[["mine","</script><script>PRIVATE-XSS</script>","✨","#123456","#654321"]]})};
 const r=run({url:base+"/custom"},undefined,{store});assert.equal(r.output.response.status,200);
 assert.equal(r.output.response.body.includes("</script><script>PRIVATE-XSS"),false);assert.ok(r.output.response.body.includes("\\u003c/script>"));
 assert.ok(r.output.response.body.includes("Thêm chú thích"));
 const inline=r.output.response.body.match(/<script>([\s\S]*?)<\/script>/)[1];
 assert.doesNotThrow(()=>new vm.Script(inline));
});
check("custom captions save locally, replace owned captions and preserve other groups",()=>{
 const store={},prefs={privateMode:true,captions:[["my_caption","Câu tôi tự viết","🫶","#112233","#445566"]]};
 const saved=save(store,prefs);assert.equal(saved.output.response.status,200);assert.deepEqual(JSON.parse(store[prefsKey]),prefs);
 const existing=[{section:"Keep",items:[{overlay_id:"caption:standard",source:"local"}]},{section:"✨ Chú thích riêng",items:[{overlay_id:"caption:alkala_personal_old"}]}];
 const mediaBody=JSON.parse(run(media,res({state:"UPDATE",entries:{overlay_items:JSON.stringify(existing)}}),{store}).output.body);
 const groups=JSON.parse(mediaBody.entries.overlay_items);assert.equal(groups[0].items.length,1);assert.equal(groups[0].items[0].caption.text,"Câu tôi tự viết");assert.deepEqual(groups[1],existing[0]);assert.equal(groups.length,2);
});
check("settings reject cross-origin writes, expired forms and invalid caption data",()=>{
 const store={};const original=JSON.stringify({privateMode:false,captions:defaults});store[prefsKey]=original;
 assert.equal(save(store,{privateMode:true,captions:defaults},{headers:{Origin:"https://evil.test"}}).output.response.status,403);
 assert.equal(store[prefsKey],original);
 assert.equal(save(store,{privateMode:true,captions:defaults},{fields:{csrf:"wrong"}}).output.response.status,403);
 run({url:base+"/custom"},undefined,{store});
 const expired=JSON.parse(store["locket-local.v11.csrf"]);expired.expires=FixedDate.now()-1;store["locket-local.v11.csrf"]=JSON.stringify(expired);
 const expiredBody=new URLSearchParams({csrf:expired.value,payload:JSON.stringify({privateMode:true,captions:defaults})}).toString();
 assert.equal(run({url:base+"/custom/save",method:"POST",headers:{Origin:base},body:expiredBody},undefined,{store}).output.response.status,403);
 assert.equal(store[prefsKey],original);
 for(const captions of [[["a","x","","#BAD","#123456"]],[defaults[0],defaults[0]],Array.from({length:33},(_,i)=>["id_"+i,"x","","#123456","#654321"])]){
  assert.equal(save(store,{privateMode:true,captions}).output.response.status,400);assert.equal(store[prefsKey],original);
 }
});
check("zero custom captions is an explicit supported choice and does not remove built-in controls",()=>{
 const store={};save(store,{privateMode:false,captions:[]});
 const entries=JSON.parse(run(media,res({state:"UPDATE",entries:{}}),{store}).output.body).entries;
 const groups=JSON.parse(entries.overlay_items);assert.equal(groups.some(g=>g.section==="✨ Chú thích riêng"),false);assert.ok(groups.some(g=>g.items.some(i=>i.overlay_id==="caption:standard")));
});
check("settings writes that fail never claim success",()=>{
 const store={};const r=save(store,{privateMode:true,captions:defaults},{options:{failWrite:true}});
 assert.notEqual(r.output.response.status,200);assert.equal(store[prefsKey],undefined);
});
check("media retains both recording branches at thirty seconds and all sixteen default captions",()=>{
 const input={state:"UPDATE",templateVersion:"keep",entries:{camera_video_recording:JSON.stringify({default:{maximum_duration:10000,size:720},gold:{maximum_duration:10000,video_codec:"h264"}}),feature_gates:'{"other":"disabled"}',upsell_features:'{"other":false}',unrelated:"keep"}};
 const body=JSON.parse(run(media,res(input)).output.body),entries=body.entries,recording=JSON.parse(entries.camera_video_recording);
 assert.equal(recording.default.maximum_duration,30000);assert.equal(recording.gold.maximum_duration,30000);assert.equal(recording.default.size,720);assert.equal(recording.gold.video_codec,"h264");
 assert.equal(JSON.parse(entries.camera).max_duration,30);assert.equal(JSON.parse(entries.camera_roll).max_duration,30);assert.equal(entries.video_max_duration,"30.0");
 assert.equal(JSON.parse(entries.feature_gates).camera_roll,"enabled");assert.equal(JSON.parse(entries.feature_gates).other,"disabled");assert.equal(entries.unrelated,"keep");assert.equal(body.templateVersion,"keep");
 assert.equal(JSON.parse(entries.overlay_items)[0].items.length,16);
});
check("malformed media config and NO_CHANGE are never replaced with partial updates",()=>{
 for(const body of [{state:"NO_CHANGE"},{state:"UPDATE",entries:null},{state:"UPDATE",entries:{camera:"bad JSON"}},{state:"UPDATE",entries:{camera_video_recording:'{"default":[]}'}}])assert.deepEqual(run(media,res(body)).output,{});
 const headers={"If-None-Match":"old",Authorization:"PRIVATE-AUTH","X-Goog-Test":"keep"};
 assert.deepEqual(run({...media,headers}).output.headers,{Authorization:"PRIVATE-AUTH","X-Goog-Test":"keep"});
});
check("RevenueCat still recognizes only Locket and preserves unrelated data and auth",()=>{
 const r=run(rc,res({subscriber:{subscriptions:{other:{keep:true}},entitlements:{Other:{keep:true}}}}));
 const b=JSON.parse(r.output.body).subscriber;assert.equal(b.entitlements.Gold.product_identifier,"locket_1600_1y");assert.equal(b.entitlements.Other.keep,true);assert.equal(b.subscriptions.other.keep,true);
 assert.deepEqual(run({...rc,headers:{"User-Agent":"OtherApp/1"}},res({subscriber:{}})).output,{});
 assert.deepEqual(run({...rc,headers:{...rc.headers,"If-None-Match":"old"}}).output.headers,rc.headers);
 assert.deepEqual(run(rc,{status:403,body:'{"subscriber":{}}'}).output,{});
});
check("wrong hosts and unsupported endpoints are untouched",()=>{
 for(const url of [post.url.replace(".com/",".com.evil.test/"),post.url.replace("https:","http:"),"https://api.locketcamera.com/getGroupMessages","https://api.locketcamera.com/generateFilteredImage","https://api.locketcamera.com/getFilters"]){
  assert.deepEqual(run({...post,url},undefined,{store:privateStore()}).output,{});
 }
 assert.deepEqual(run({...media,url:media.url.replace("locket-4252a","another-app")},res({state:"UPDATE",entries:{}})).output,{});
});
check("status reads are private, read-only and scoped to the exact local host",()=>{
 const store=privateStore();run(post,undefined,{store});const before=JSON.stringify(store);
 const r=run({url:base+"/status"},undefined,{store});assert.ok(r.output.response.body.includes("Locket Local v11"));assert.ok(r.output.response.body.includes("private request prepared"));assert.equal(r.output.response.body.includes("PRIVATE"),false);assert.equal(JSON.stringify(store),before);
 assert.deepEqual(run({url:"http://locket-local.test.evil/status"}).output,{});
});
check("configuration has no AI/account hooks and always loads posting request bodies",()=>{
 assert.equal(code.includes("generateFilteredImage"),false);assert.equal(code.includes("function aiFilters"),false);assert.equal(code.includes("custom_widget_frames"),false);
 for(const file of ["locket-local.conf","locket-local.sgmodule"]){
  const config=fs.readFileSync(path.join(__dirname,file),"utf8");assert.equal(config.includes("locket-account"),false);assert.ok(config.includes("#!name=Locket Local v11"));
  const privateLine=config.split("\n").find(l=>l.startsWith("locket-private-request ="));assert.ok(privateLine.includes("requires-body=true,max-size=-1"));
  const pattern=new RegExp(privateLine.match(/,pattern=(.*?),requires-body=/)[1]);assert.ok(pattern.test(post.url));assert.ok(pattern.test(post.url.replace("V2","V3")));assert.equal(pattern.test(post.url.replace(".com/",".com.evil.test/")),false);
  assert.ok(config.includes("us-central1-locket-4252a.cloudfunctions.net"));assert.ok(config.includes("custom/save"));
 }
});
process.stdout.write("Passed "+checks+" v11 checks. Self-only delivery and real streak updates still require iPhone verification.\n");
