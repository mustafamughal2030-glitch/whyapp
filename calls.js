// Calls: incoming screen, missed calls, history, mute, speaker
document.head.append(Object.assign(document.createElement("style"),{textContent:`
#call{background:#0b141a;padding:0}#call .modalbox{width:100%;height:100%;border:0;border-radius:0;background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center}
#call .big-av{width:110px;height:110px}#call.voice video{height:1px!important;width:1px!important;opacity:0}#call video{max-height:50vh}
#call .modal-actions{justify-content:center;flex-wrap:wrap}#call .modal-actions button{padding:14px 20px;border-radius:30px}
#missed{font-size:11px;background:#d33;color:#fff;border-radius:9px;padding:0 5px;margin-left:-8px;vertical-align:top}`}));
const cbox=$("call").firstElementChild,cpic=el("div",""),cwho=el("h2",""),ctime=el("div","preview");
cbox.prepend(cpic,cwho);$("callName").after(ctime);
let ring=null,clock=null;
function stopRing(){clearInterval(ring);ring=null;navigator.vibrate?.(0)}
function startRing(){stopRing();let ac;try{ac=new AudioContext()}catch{}
  const beep=()=>{navigator.vibrate?.([400,200,400]);if(!ac)return;const o=ac.createOscillator(),g=ac.createGain();g.gain.value=.15;o.frequency.value=480;o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+.8)};
  beep();ring=setInterval(beep,2000)}
const muteBtn=btn("secondary hidden","🎤 Mute",()=>{const t=stream?.getAudioTracks()[0];if(!t)return;t.enabled=!t.enabled;muteBtn.textContent=t.enabled?"🎤 Mute":"🔇 Unmute"});
const spkBtn=btn("secondary hidden","🔊 Speaker",async()=>{const v=$("remote");
  const outs=v.setSinkId?(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="audiooutput"):[];
  if(outs.length>1){const d=outs[(outs.findIndex(x=>x.deviceId===v.sinkId)+1||1)%outs.length];await v.setSinkId(d.deviceId);toast("Awaz: "+(d.label||"doosra speaker"))}
  else{v.muted=!v.muted;spkBtn.textContent=v.muted?"🔈 Speaker off":"🔊 Speaker"}});
$("hang").before(muteBtn,spkBtn);
function screen(c,text,incoming,video){const p=people[c.id];
  cpic.replaceChildren(avatar(p?.name,p?.avatar,"big-av"));cwho.textContent=p?"@"+p.name:"Call";ctime.textContent="";
  $("call").classList.toggle("voice",!video);ui(text,incoming);
  $("accept").textContent="✔ Accept";$("hang").textContent=incoming?"✖ Reject":"End";
  muteBtn.classList.toggle("hidden",incoming);spkBtn.classList.toggle("hidden",incoming);
  muteBtn.textContent="🎤 Mute";spkBtn.textContent="🔊 Speaker";$("remote").muted=false}
const mmss=s=>Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
function startClock(){clearInterval(clock);let s=0;ctime.textContent="0:00";clock=setInterval(()=>ctime.textContent=mmss(++s),1000)}
const mark=async(id,row)=>{if(id)ok(await db.from("calls").update(row).eq("id",id))};

dial=async function(video){
  if(call||gCall||!current)return;const c=call={id:current,out:true};screen(c,"Calling…",false,video);
  try{await peer(video);await pc.setLocalDescription(await pc.createOffer());await gathered();
    if(call!==c){if(!call){pc?.close();stream?.getTracks().forEach(t=>t.stop())}return}
    c.log=ok(await db.from("calls").insert({callee:c.id,video}).select("id").single()).id;
    await send(c.id,{type:"offer",video,sdp:pc.localDescription.sdp,cid:c.log});push(c.id,"call");
    setTimeout(()=>{if(call===c&&!pc?.remoteDescription){toast("Koi jawab nahi");end(true)}},45000);
  }catch{end()}
};
signal=async function(s){const d=s.data;
  if(d.type==="offer"){
    if(call||gCall){if(call?.id!==s.sender)send(s.sender,{type:"end"});return}
    const c=call={id:s.sender,offer:d,log:d.cid};
    if(!people[c.id]){const p=ok(await db.from("profiles").select().eq("id",c.id))[0];if(p)people[p.id]=p}
    if(d.cid){const r=(await db.from("calls").select("ended_at").eq("id",d.cid)).data?.[0];if(r?.ended_at){if(call===c)call=null;return}}
    if(call!==c)return;screen(c,d.video?"Incoming video call":"Incoming voice call",true,d.video);startRing();
    setTimeout(()=>{if(call===c&&!c.answered)end()},45000);
  }else if(call?.id===s.sender){
    if(d.type==="answer"){await pc.setRemoteDescription({type:"answer",sdp:d.sdp});startClock()}else end();
  }
};
$("accept").onclick=async()=>{const c=call;if(!c)return;c.answered=true;stopRing();
  screen(c,"Connecting…",false,c.offer.video);
  try{await peer(c.offer.video);await pc.setRemoteDescription({type:"offer",sdp:c.offer.sdp});
    await pc.setLocalDescription(await pc.createAnswer());await gathered();await send(c.id,{type:"answer",sdp:pc.localDescription.sdp});
    await mark(c.log,{status:"answered",answered_at:new Date().toISOString()});startClock();
  }catch{end(true)}};
const oldEnd=end;
end=function(tell){const c=call;stopRing();clearInterval(clock);
  if(c){if(tell)send(c.id,{type:"end"});
    const row={ended_at:new Date().toISOString()};if(tell&&!c.out&&!c.answered)row.status="rejected";
    mark(c.log,row).then(missed)}
  oldEnd(false)};

// History aur missed calls
const seenKey=()=>"seenCall:"+me.id;
const calls=async()=>(await db.from("calls").select().order("id",{ascending:false}).limit(100)).data||[];
const isMissed=c=>c.callee===me.id&&c.status==="missed"&&(c.ended_at||Date.now()-new Date(c.created_at)>60000);
const badge=el("span","hidden");badge.id="missed";
async function missed(){if(!me)return;const seen=+localStorage.getItem(seenKey())||0,n=(await calls()).filter(c=>c.id>seen&&isMissed(c)).length;
  badge.textContent=n;badge.classList.toggle("hidden",!n)}
async function history(){page("Call history");const list=await calls();
  const ids=[...new Set(list.map(c=>c.caller===me.id?c.callee:c.caller))];
  const ps=ids.length?ok(await db.from("profiles").select().in("id",ids)):[];
  if(list[0])localStorage.setItem(seenKey(),list[0].id);badge.classList.add("hidden");
  if(!list.length)body.append(el("div","preview","Abhi koi call nahi"));
  body.append(...list.map(c=>{const out=c.caller===me.id,p=ps.find(x=>x.id===(out?c.callee:c.caller));if(!p)return"";
    const state=c.status==="answered"?(c.ended_at?mmss(Math.max(0,Math.round((new Date(c.ended_at)-new Date(c.answered_at))/1000))):"Answered"):c.status==="rejected"?"Rejected":out?"Jawab nahi mila":"Missed call";
    const row=item(avatar(p.name,p.avatar),p.name,(out?"↗ ":"↙ ")+(c.video?"📹 ":"📞 ")+state+" · "+time(c.created_at),()=>{
      people[p.id]=p;panel.classList.add("hidden");open_(p.id);dial(c.video)});
    if(isMissed(c))row.querySelector(".preview").style.color="#ff6b6b";return row}))}
const histBtn=btn("iconbtn","🕘",history);histBtn.title="Call history";$("newChat").before(histBtn,badge);
setInterval(()=>missed(),15000);setTimeout(()=>missed(),3000);

// Chat ke andar call card
document.head.append(Object.assign(document.createElement("style"),{textContent:`
.callcard{display:flex;flex-wrap:wrap;align-items:center;column-gap:12px;min-width:240px}.callcard .ico{width:40px;height:40px;border-radius:50%;background:#0004;display:grid;place-items:center;font-size:20px;color:#00c875}
.callcard .ico.red{color:#ff5c6c}.callcard .stamp{width:100%;text-align:right;float:none!important}`}));
let callLog=[];
function card(c){const out=c.caller===me.id,kind=c.video?"video":"voice",got=c.status==="answered";
  const title=got?(c.video?"Video call":"Voice call"):out?(c.video?"Video call":"Voice call")+" — jawab nahi":c.status==="rejected"?"Rejected "+kind+" call":"Missed "+kind+" call";
  const b=el("div","bubble callcard"+(out?" mine":"")),t=el("div","");
  t.append(el("div","",title),el("div","preview",got&&c.ended_at?mmss(Math.max(0,Math.round((new Date(c.ended_at)-new Date(c.answered_at))/1000))):"Click to call back"));
  b.append(el("div","ico"+(got?"":" red"),out?"↗":"↙"),t,el("span","stamp",time(c.created_at)));
  b.onclick=()=>dial(c.video);return b}
const chatRender=render;
render=()=>{const box=$("messages"),stick=box.dataset.id!==current||box.scrollHeight-box.scrollTop-box.clientHeight<80,top=box.scrollTop;
  box.querySelectorAll(".callcard").forEach(n=>n.remove());chatRender();if(!current)return;
  const list=thread(current);
  callLog.filter(c=>(c.caller===current||c.callee===current)&&(c.ended_at||Date.now()-new Date(c.created_at)>60000)).reverse().forEach(c=>{
    const at=new Date(c.created_at),next=list.find(m=>new Date(m.created_at)>at);let ref=next&&nodes.get(next.id)?.node;
    if(ref&&ref.previousElementSibling?.classList.contains("day")&&new Date(next.created_at).toDateString()!==at.toDateString())ref=ref.previousElementSibling;
    box.insertBefore(card(c),ref||null)});
  box.scrollTop=stick?box.scrollHeight:top};
// Call list taaza rakho
const oldMissed=missed;
missed=async function(){if(!me)return;callLog=await calls();
  const ids=[...new Set(callLog.map(c=>c.caller===me.id?c.callee:c.caller))].filter(i=>!people[i]);
  if(ids.length)(await db.from("profiles").select().in("id",ids)).data?.forEach(p=>people[p.id]=p);
  render();await oldMissed()};
