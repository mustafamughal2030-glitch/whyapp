const $=id=>document.getElementById(id), db=supabase.createClient(CONFIG.url,CONFIG.key,{global:{fetch:e2eFetch}});
let me,current,people={},msgs=[],pc,stream,call;
const toast=s=>{$("toast").textContent=s;$("toast").classList.remove("hidden");setTimeout(()=>$("toast").classList.add("hidden"),3500)};
const ok=r=>{if(r.error){toast(r.error.message);throw r.error}return r.data};
const time=d=>new Date(d).toLocaleString([], {day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});

// Login
const creds=()=>({email:$("email").value.trim(),password:$("password").value});
const show=r=>{const m=r.error?.message||"",c=creds();$("authError").textContent=!m?"":(!c.email||!c.password)?"Email aur password likhein":/Invalid login/i.test(m)?"Email ya password galat hai":/already registered/i.test(m)?"Is email ka account pehle se hai, Log in karein":/at least 6/i.test(m)?"Password kam az kam 6 characters ka ho":m};
$("login").onclick=async()=>show(await db.auth.signInWithPassword(creds()));
$("password").onkeydown=e=>{if(e.key==="Enter")$("login").click()};
$("signup").onclick=async()=>{const r=await db.auth.signUp({...creds(),options:{emailRedirectTo:location.href}});show(r);if(!r.error)toast("Email check karke account confirm karein")};
$("google").onclick=async()=>show(await db.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.href}}));
$("forgot").onclick=async e=>{e.preventDefault();const r=await db.auth.resetPasswordForEmail(creds().email,{redirectTo:location.href});show(r);if(!r.error)toast("Reset link email kar diya")};
db.auth.onAuthStateChange((ev,s)=>setTimeout(async()=>{
  if(ev==="PASSWORD_RECOVERY"){const p=prompt("Naya password (kam az kam 6 characters)");if(p&&!(await db.auth.updateUser({password:p})).error)toast("Password badal gaya")}
  // Isi browser mein account badal gaya ya logout hua: purana data saaf karne ke liye reload
  if(me&&(ev==="SIGNED_OUT"||(s&&s.user.id!==me.id)))return location.reload();
  if(s&&!me){me=s.user;start()}
}));

async function start(){
  $("auth").classList.add("hidden");$("app").classList.remove("hidden");
  db.channel("live")
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:"receiver=eq."+me.id},()=>load())
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"signals",filter:"receiver=eq."+me.id},p=>signal(p.new))
   .on("postgres_changes",{event:"UPDATE",schema:"public",table:"messages",filter:"sender=eq."+me.id},()=>load())
   .subscribe();
  beat();setInterval(beat,15000);
  const mine=ok(await db.from("profiles").select().eq("id",me.id))[0];
  const nick=!mine||mine.name.startsWith("new-")?await nickname():mine.name;
  $("myNick").textContent="Aap ka nickname: @"+nick;
  await load();
  // App band thi aur call aa rahi thi
  const r=ok(await db.from("signals").select().eq("receiver",me.id).gt("created_at",new Date(Date.now()-45000).toISOString()).order("id",{ascending:false}).limit(1));
  if(r[0]?.data.type==="offer")signal(r[0]);
}
document.addEventListener("visibilitychange",()=>{if(me&&!document.hidden)load()});

function nickname(){
  $("nickScreen").classList.remove("hidden");$("nickInput").focus();
  return new Promise(done=>$("nickForm").onsubmit=async e=>{e.preventDefault();const n=$("nickInput").value.trim().toLowerCase();
    const r=await db.rpc("set_nick",{n});
    if(r.error)return $("nickError").textContent=r.error.code==="23505"?"Yeh nickname kisi aur ne le liya hai":/bad nickname/.test(r.error.message)?"Sirf a-z, 0-9 aur _ (3 se 20)":r.error.message;
    const saved=ok(await db.from("profiles").select().eq("id",me.id))[0];
    if(saved?.name!==n)return $("nickError").textContent="Nickname save nahi hua (profile nahi mili)";
    $("nickScreen").classList.add("hidden");done(n)});
}

// Messages
async function load(){
  msgs=ok(await db.from("messages").select().order("id",{ascending:false}).limit(1000)).reverse();
  const ids=[...new Set(msgs.map(m=>m.sender===me.id?m.receiver:m.sender))].filter(i=>!people[i]);
  if(ids.length)ok(await db.from("profiles").select().in("id",ids)).forEach(p=>people[p.id]=p);
  render();receipts();
}
const viewing=()=>!document.hidden&&current&&(innerWidth>720||$("app").classList.contains("inchat"));
async function receipts(){
  const now=new Date().toISOString(),mine=msgs.filter(m=>m.receiver===me.id);
  if(mine.some(m=>m.delivered_at===null)){mine.forEach(m=>m.delivered_at||=now);await db.rpc("mark_delivered")}
  if(viewing()&&mine.some(m=>m.sender===current&&m.read_at===null)){mine.forEach(m=>{if(m.sender===current)m.read_at||=now});await db.rpc("mark_read",{f:current})}
}
// Online / last seen
async function beat(){
  if(!document.hidden)await db.rpc("touch");
  const ids=Object.keys(people);
  if(ids.length)(await db.from("profiles").select().in("id",ids)).data?.forEach(p=>people[p.id]=p);
  status();await load();
}
function status(){const p=people[current];if(!p)return;const t=p.last_seen&&new Date(p.last_seen);
  $("headStatus").textContent=!t?"@"+p.name:Date.now()-t<45000?"online":"last seen "+time(t)}
function tick(m){const e=el("span","tk"+(m.read_at?" read":""),m.delivered_at||m.read_at?"✓✓":"✓");return e}
const thread=id=>msgs.filter(m=>(m.sender===me.id&&m.receiver===id)||(m.sender===id&&m.receiver===me.id));
function el(tag,cls,text){const e=document.createElement(tag);e.className=cls;if(text)e.textContent=text;return e}
function render(){
  const q=$("search").value.toLowerCase(), last=id=>thread(id).at(-1);
  $("chatlist").replaceChildren(...Object.values(people).filter(p=>p.name.toLowerCase().includes(q))
   .sort((a,b)=>(last(b.id)?.id||0)-(last(a.id)?.id||0)).map(p=>{
    const row=el("div","chatrow"+(p.id===current?" selected":"")),meta=el("div","chatmeta");
    meta.append(el("div","chatname",p.name),el("div","preview",last(p.id)?.body||"Start a conversation"));
    row.append(el("div","avatar",p.name[0].toUpperCase()),meta);row.onclick=()=>open_(p.id);return row}));
  if(!current)return;
  const box=$("messages"),stick=box.dataset.id!==current||box.scrollHeight-box.scrollTop-box.clientHeight<80;let day="";
  box.replaceChildren(...thread(current).flatMap(m=>{const d=new Date(m.created_at),k=d.toDateString(),out=[];
    if(k!==day){day=k;out.push(el("div","day",k===new Date().toDateString()?"Today":d.toLocaleDateString([], {day:"numeric",month:"long",year:"numeric"})))}
    const mine=m.sender===me.id,b=el("div","bubble"+(mine?" mine":""),m.body),st=el("span","stamp",d.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}));
    if(mine)st.append(tick(m));b.append(st);out.push(b);return out}));
  if(stick)box.scrollTop=box.scrollHeight;box.dataset.id=current;
}
function open_(id){current=id;const p=people[id];$("app").classList.add("inchat");$("welcome").classList.add("hidden");$("chatPanel").classList.remove("hidden");$("headName").textContent=p.name;status();$("headAvatar").textContent=p.name[0].toUpperCase();render();load()}
$("search").oninput=render;
$("back").onclick=()=>$("app").classList.remove("inchat");
$("newChat").onclick=()=>{$("app").classList.remove("inchat");$("friend").focus()};
$("startForm").onsubmit=async e=>{e.preventDefault();const nick=$("friend").value.trim().replace(/^@/,"");if(!nick)return toast("Dost ka nickname likhein");
  const p=ok(await db.rpc("find_user",{e:nick}))[0];
  if(!p)return toast("User nahi mila: dost pehle login karke nickname rakhe");
  if(p.id===me.id)return toast("Yeh aap ka apna nickname hai, dost ka likhein");
  people[p.id]=p;$("friend").value="";open_(p.id);$("messageInput").focus()};
$("composer").onsubmit=async e=>{e.preventDefault();const body=$("messageInput").value.trim(),to=current;if(!body||!to)return;
  ok(await db.from("messages").insert({receiver:to,body}));$("messageInput").value="";push(to,"message");load()};
$("emoji").onclick=()=>$("messageInput").value+="😊";

// Notifications
const push=(to,type)=>db.functions.invoke("push",{body:{to,type}});
const sw=navigator.serviceWorker?.register("sw.js");
$("bell").onclick=async()=>{
  if(!("PushManager"in window)||await Notification.requestPermission()!=="granted")return toast("Notification allow nahi hui (iPhone: pehle Add to Home Screen)");
  await sw;const reg=await navigator.serviceWorker.ready;
  const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:CONFIG.vapid});
  ok(await db.from("push_subs").upsert({endpoint:sub.endpoint,sub:sub.toJSON()}));toast("Notifications on");
};
$("logout").onclick=async()=>{const s=await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
  if(s){await db.from("push_subs").delete().eq("endpoint",s.endpoint);await s.unsubscribe()}await db.auth.signOut({scope:"local"});location.reload()};

// Voice / video calls (WebRTC)
const send=async(to,data)=>ok(await db.from("signals").insert({receiver:to,data}));
async function peer(video){
  stream=await navigator.mediaDevices.getUserMedia({audio:true,video}).catch(e=>{toast("Mic/camera ki permission chahiye");throw e});
  pc=new RTCPeerConnection({iceServers:CONFIG.ice});
  stream.getTracks().forEach(t=>pc.addTrack(t,stream));$("local").srcObject=stream;
  pc.ontrack=e=>$("remote").srcObject=e.streams[0];
  pc.onconnectionstatechange=()=>{if(pc?.connectionState==="connected")$("callName").textContent="Connected";if(pc?.connectionState==="failed"){toast("Call connect nahi hui (TURN server check karein)");end(true)}};
}
// ICE candidates jama hone ka intezar, phir ek hi dafa bhejo
const gathered=()=>new Promise(r=>{if(pc.iceGatheringState==="complete")return r();pc.onicegatheringstatechange=()=>pc.iceGatheringState==="complete"&&r();setTimeout(r,3000)});
const ui=(text,incoming)=>{$("callName").textContent=text;$("accept").classList.toggle("hidden",!incoming);$("call").classList.remove("hidden")};
async function dial(video){
  if(call||!current)return;call={id:current};ui("Calling "+people[current].name+"…");
  try{await peer(video);await pc.setLocalDescription(await pc.createOffer());await gathered();
    if(!call)return;await send(call.id,{type:"offer",video,sdp:pc.localDescription.sdp});push(call.id,"call");
    const c=call;setTimeout(()=>{if(call===c&&!pc?.remoteDescription){toast("Koi jawab nahi");end(true)}},45000);
  }catch{end()}
}
async function signal(s){
  const d=s.data;
  if(d.type==="offer"){
    if(call){if(call.id!==s.sender)send(s.sender,{type:"end"});return}
    call={id:s.sender,offer:d};
    if(!people[s.sender]){const p=ok(await db.from("profiles").select().eq("id",s.sender))[0];if(p)people[p.id]=p}
    ui((people[s.sender]?.name||"Someone")+(d.video?" — video call":" — voice call"),true);
  }else if(call?.id===s.sender){
    if(d.type==="answer")await pc.setRemoteDescription({type:"answer",sdp:d.sdp});else end();
  }
}
$("accept").onclick=async()=>{$("accept").classList.add("hidden");
  try{await peer(call.offer.video);await pc.setRemoteDescription({type:"offer",sdp:call.offer.sdp});
    await pc.setLocalDescription(await pc.createAnswer());await gathered();await send(call.id,{type:"answer",sdp:pc.localDescription.sdp})}catch{end(true)}};
function end(tell){if(tell&&call)send(call.id,{type:"end"});pc?.close();stream?.getTracks().forEach(t=>t.stop());pc=stream=call=null;$("local").srcObject=$("remote").srcObject=null;$("call").classList.add("hidden")}
$("hang").onclick=()=>end(true);$("videoCall").onclick=()=>dial(true);$("voiceCall").onclick=()=>dial(false);
