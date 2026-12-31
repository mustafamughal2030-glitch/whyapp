// Group chat: ticks, voice, reply, forward, edit, typing, calls
let gReply=null,gEdit=null,gTyping=null,gInput=null,gBar=null,gCall=null,gBusy=false;
const gLabel=m=>!m?"Message":m.body||"📎 "+(m.file?.name||"File");
function gSet(r,e){gReply=r;gEdit=e;const m=r||e;gBar.classList.toggle("hidden",!m);gBar.firstChild.textContent=m?(e?"Edit: ":"Reply: ")+gLabel(m).slice(0,60):"";if(e)gInput.value=e.body;if(m)gInput.focus()}

async function chat(g){const title=page(g.name,()=>{gid=null;panel.classList.add("hidden")},[avatar(g.name,g.photo),
    btn("iconbtn","▣",()=>startCall(g,true)),btn("iconbtn","☎",()=>startCall(g,false))]);
  title.onclick=()=>info(g.id);gid=g.id;gReply=gEdit=null;const all=await members(g.id);if(gid!==g.id)return;
  const status=el("div","preview",all.length+" members");title.append(status);
  gInput=el("input","");gInput.placeholder="Message";
  gBar=el("div","hidden item");gBar.append(el("span",""),btn("iconbtn","✕",()=>{if(gEdit)gInput.value="";gSet()}));
  if(gTyping)db.removeChannel(gTyping);let last=0,off;
  gTyping=db.channel("gt:"+g.id).on("broadcast",{event:"t"},({payload})=>{status.textContent=payload.name+" typing…";clearTimeout(off);off=setTimeout(()=>status.textContent=all.length+" members",3000)}).subscribe();
  gInput.oninput=()=>{if(Date.now()-last>2000){last=Date.now();gTyping.send({type:"broadcast",event:"t",payload:{name:names[me.id]?.name}})}};
  const text=async()=>{const t=gInput.value.trim();if(!t)return;const e=gEdit,r=gReply;gInput.value="";gSet();
    if(e){ok(await db.rpc("gm_edit",{i:e.id,t}));messages()}else gSend(g,{body:t,reply_to:r?.id})};
  gInput.onkeydown=e=>{if(e.key==="Enter")text()};
  const file=async()=>{const f=await pick("");if(!f)return;if(f.size>20*1024*1024)return toast("File 20 MB se choti ho");
    if(!confirm(f.name+" bhejein?"))return;const r=gReply;gSet();gSend(g,{file:await put("g/"+g.id+"/"+me.id,f),reply_to:r?.id})};
  foot.style.flexWrap="wrap";gBar.style.flexBasis="100%";
  foot.append(gBar,btn("iconbtn","📎",file),gInput,btn("iconbtn","🎤",()=>voice(g)),btn("send","➤",text));messages()}
async function gSend(g,row){ok(await db.from("group_messages").insert({group_id:g.id,...row}));
  (await members(g.id)).forEach(m=>m.user_id!==me.id&&push(m.user_id,row.file?.call?"call":"message"));messages()}

async function voice(g){if(rec)return;let s;rec=true;
  try{s=await navigator.mediaDevices.getUserMedia({audio:true})}catch{rec=null;return toast("Mic ki permission chahiye")}
  const type=MediaRecorder.isTypeSupported("audio/mp4")?"audio/mp4":"audio/webm",parts=[],r=new MediaRecorder(s,{mimeType:type}),bar=el("div","item","● Recording…");rec=r;let keep=false;
  const stop=k=>{keep=k;clearInterval(watch);if(r.state==="recording")r.stop()},watch=setInterval(()=>bar.isConnected||stop(false),500);
  bar.style.flexBasis="100%";bar.append(btn("secondary","Cancel",()=>stop(false)),btn("greenbtn","Send",()=>stop(true)));foot.prepend(bar);
  r.ondataavailable=e=>parts.push(e.data);r.onstop=async()=>{s.getTracks().forEach(t=>t.stop());bar.remove();rec=null;
    if(keep)gSend(g,{file:await put("g/"+g.id+"/"+me.id,new File(parts,"voice."+(type==="audio/mp4"?"m4a":"webm"),{type}))})};r.start()}

function gFile(f){const n=media(f),w=el("div","");w.append(n);signed[f.path].then(u=>{if(!u||n.tagName==="A")return;const url=u+"&download="+encodeURIComponent(f.name),a=el("a","dl","⬇ Download");a.href=url;w.append(a);
  if(n.tagName==="IMG")n.onclick=e=>{e.stopPropagation();const o=el("div","over"),i=el("img","");i.src=u;o.append(i,btn("secondary","Band karein",()=>o.remove()));document.body.append(o)}});return w}

async function messages(){const g=gid;if(!g||gBusy)return;gBusy=true;try{
  const list=ok(await db.from("group_messages").select().eq("group_id",g).order("id",{ascending:false}).limit(200)).reverse(),all=await members(g);if(g!==gid)return;
  if(list.some(m=>!names[m.sender]))ok(await db.from("profiles").select().in("id",list.map(m=>m.sender))).forEach(p=>names[p.id]=p);
  if(!document.hidden)await db.rpc("gm_read",{g});
  if(g!==gid)return; // is dauran chat/screen badal gayi
  const old=new Map([...body.children].map(n=>[n.dataset.id,n])),stick=!body.children.length||body.scrollHeight-body.scrollTop-body.clientHeight<80;
  const nodes=list.map(m=>{const mine=m.sender===me.id,others=all.filter(x=>x.user_id!==me.id&&x.joined<=m.created_at),
      seen=others.length&&others.every(x=>x.read_id>=m.id),got=others.length&&others.every(x=>x.delivered_id>=m.id),
      q=m.reply_to&&list.find(x=>x.id===m.reply_to),sig=JSON.stringify([m,seen,got,q&&gLabel(q)]),o=old.get(String(m.id));if(o?.dataset.sig===sig)return o;
    const b=el("div","bubble"+(mine?" mine":""));b.dataset.id=m.id;b.dataset.sig=sig;
    if(!mine)b.append(el("div","tag",names[m.sender]?.name||"Member"));if(m.fwd)b.append(el("div","tag","Forwarded"));if(m.reply_to)b.append(el("div","quote",gLabel(q).slice(0,80)));
    if(m.file?.call)b.append(el("div","",m.body),btn("greenbtn","Join",()=>joinCall(m.file.call,m.file.video)));
    else{if(m.file)b.append(gFile(m.file));if(m.body)b.append(el("span","body",m.body))}
    const st=el("span","stamp",(m.edited?"edited ":"")+time(m.created_at));if(mine)st.append(el("span","tk"+(seen?" read":""),got||seen?"✓✓":"✓"));b.append(st);
    const re=Object.values(m.reactions);if(re.length)b.append(el("div","react",re.join(" ")));
    b.onclick=e=>{if(!e.target.closest("a,audio,video,button"))gMenu(m)};return b});
  body.replaceChildren(...nodes);if(stick)body.scrollTop=body.scrollHeight}finally{gBusy=false;if(gid&&gid!==g)messages()}}

function gMenu(m){const mine=m.sender===me.id,items=["👍","❤️","😂","😮","😢","🙏"].map(r=>[r,async()=>{ok(await db.rpc("gm_react",{i:m.id,r}));messages()}]);
  items.push(["Reply",()=>gSet(m),1]);if(!m.file?.call)items.push(["Forward",()=>gForward(m),1]);
  if(mine&&!m.file)items.push(["Edit",()=>gSet(null,m),1]);
  if(mine)items.push(["Delete",async()=>{ok(await db.from("group_messages").delete().eq("id",m.id));messages()},1]);menu(items)}
function gForward(m){const copy=async(bucket,path)=>{const blob=ok(await db.storage.from("social").download(m.file.path));ok(await db.storage.from(bucket).upload(path,blob,{contentType:m.file.type}));return{path,name:m.file.name,type:m.file.type}};
  menu([...myGroups.map(g=>["👥 "+g.name,async()=>{const file=m.file?await copy("social","g/"+g.id+"/"+me.id+"/"+ext(m.file)):null;ok(await db.from("group_messages").insert({group_id:g.id,body:m.body,file,fwd:true}));toast("Forward ho gaya")},1]),
    ...Object.values(people).map(p=>[p.name,async()=>{const file=m.file?await copy("media",newPath(p.id,m.file.name)):null;ok(await db.from("messages").insert({receiver:p.id,body:m.body,file,fwd:true}));push(p.id,"message");toast("Forward ho gaya");load()},1])])}

// Group call (har member doosre se seedha connect hota hai)
async function startCall(g,video){const room=crypto.randomUUID();if(await joinCall(room,video))gSend(g,{body:video?"📹 Video call":"📞 Voice call",file:{call:room,video}})}
async function joinCall(room,video){if(gCall||call){toast("Aap pehle se call par hain");return}gCall={};let stream;
  try{stream=await navigator.mediaDevices.getUserMedia({audio:true,video})}catch{gCall=null;toast("Mic/camera ki permission chahiye");return}
  const o=el("div","over"),grid=el("div","row"),peers={},ch=db.channel("call:"+room);grid.style.flexWrap="wrap";
  const tile=(s,muted)=>{const v=el("video","");v.autoplay=v.playsInline=true;v.muted=muted;v.srcObject=s;v.style.width="160px";grid.append(v);return v};
  const say=d=>ch.send({type:"broadcast",event:"s",payload:{...d,from:me.id}});
  const drop=id=>{peers[id]?.pc.close();peers[id]?.v?.remove();delete peers[id]};
  const make=id=>{drop(id);const pc=new RTCPeerConnection({iceServers:CONFIG.ice}),p=peers[id]={pc};stream.getTracks().forEach(t=>pc.addTrack(t,stream));
    pc.ontrack=e=>{p.v||=tile(e.streams[0],false)};pc.onconnectionstatechange=()=>{if(["failed","closed"].includes(pc.connectionState))drop(id)};return pc};
  const ready=async(pc,d)=>{await pc.setLocalDescription(d);if(pc.iceGatheringState!=="complete")await new Promise(r=>{pc.onicegatheringstatechange=()=>pc.iceGatheringState==="complete"&&r();setTimeout(r,3000)});return pc.localDescription.sdp};
  ch.on("broadcast",{event:"s"},async({payload:d})=>{if(d.to&&d.to!==me.id)return;
    if(d.type==="hello"){const pc=make(d.from);say({type:"offer",to:d.from,sdp:await ready(pc,await pc.createOffer())})}
    else if(d.type==="offer"){const pc=make(d.from);await pc.setRemoteDescription({type:"offer",sdp:d.sdp});say({type:"answer",to:d.from,sdp:await ready(pc,await pc.createAnswer())})}
    else if(d.type==="answer")await peers[d.from]?.pc.setRemoteDescription({type:"answer",sdp:d.sdp});else drop(d.from)}).subscribe(s=>s==="SUBSCRIBED"&&say({type:"hello"}));
  tile(stream,true);o.append(el("h2","","Group call"),grid,btn("secondary","End",async()=>{await say({type:"bye"});Object.keys(peers).forEach(drop);stream.getTracks().forEach(t=>t.stop());db.removeChannel(ch);o.remove();gCall=null}));
  o.style.zIndex=7;document.body.append(o);return true}

// Delivered, naye ticks aur incoming call
setInterval(()=>{if(!me)return;db.rpc("gm_delivered").then(()=>{});if(gid&&!document.hidden)messages()},5000);
let gLive=false;
db.auth.onAuthStateChange((ev,s)=>setTimeout(()=>{if(!s||gLive)return;gLive=true;
  db.channel("gcalls").on("postgres_changes",{event:"INSERT",schema:"public",table:"group_messages"},({new:m})=>{
    if(m.file?.call&&m.sender!==s.user.id)menu([["Group "+m.body+": Join karein",()=>joinCall(m.file.call,m.file.video),1],["Ignore",()=>{},1]])}).subscribe()}));
