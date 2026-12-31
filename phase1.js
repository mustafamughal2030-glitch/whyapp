// Phase 1: typing, files, reply, forward, edit, delete, reactions
document.head.append(Object.assign(document.createElement("style"),{textContent:`
.bubble{cursor:pointer;position:relative}.bubble img,.bubble video{display:block;max-width:100%;max-height:320px;border-radius:7px}.bubble audio{display:block;width:240px;max-width:100%}
.bubble a{color:#9fd8ff}.quote{border-left:3px solid #00c875;background:#0004;border-radius:5px;padding:4px 8px;margin-bottom:4px;font-size:13px;color:#c5d0d5}
.tag{font-size:11px;font-style:italic;color:#a9b8b2}.react{clear:both;font-size:14px}.body{white-space:pre-wrap}
#bar{display:flex;justify-content:space-between;gap:8px;margin:0 14px;padding:8px 12px;background:#1d2021;border-left:3px solid #00c875;border-radius:8px}
#sheet{position:fixed;inset:0;background:#0009;display:flex;align-items:flex-end;justify-content:center;z-index:6}
#sheet div{width:min(420px,100%);background:#18242b;border-radius:16px 16px 0 0;padding:12px;display:flex;flex-wrap:wrap;gap:8px}
#sheet button{flex:1 0 40px;background:#26343b;border-radius:9px;padding:11px}#sheet button.wide{flex-basis:100%}`}));
const picker=Object.assign(document.createElement("input"),{type:"file",hidden:true});
const clip=el("button","iconbtn","📎");clip.type="button";clip.title="File bhejein";clip.onclick=()=>picker.click();
$("messageInput").before(clip,picker);
const bar=el("div","hidden");bar.id="bar";const barText=el("span",""),barX=el("button","iconbtn","✕");barX.type="button";bar.append(barText,barX);$("composer").before(bar);
const sheet=el("div","hidden");sheet.id="sheet";const box2=el("div","");sheet.append(box2);document.body.append(sheet);
sheet.onclick=e=>{if(e.target===sheet)sheet.classList.add("hidden")};

let replying=null,editing=null,lastChat=null;
const label=m=>!m?"Message":m.deleted?"Message delete ho gaya":m.body||"📎 "+(m.file?.name||"File");
function setBar(r,e){replying=r;editing=e;const m=r||e;bar.classList.toggle("hidden",!m);
  if(m){barText.textContent=(e?"Edit: ":"Reply: ")+label(m).slice(0,60);$("messageInput").focus()}}
barX.onclick=()=>{if(editing)$("messageInput").value="";setBar()};

// Typing indicator
const typing={},outs={};let sent=0;
$("messageInput").addEventListener("input",()=>{if(!current||Date.now()-sent<2000)return;sent=Date.now();
  (outs[current]||=db.channel("typing:"+current)).send({type:"broadcast",event:"typing",payload:{from:me.id}})});
const oldStatus=status;
status=()=>{if(typing[current])$("headStatus").textContent="typing…";else oldStatus()};

// Files
const urls={};
async function link(f){const key=f.path;if(urls[key])return;urls[key]="…";
  const media=/^(image|video|audio)\//.test(f.type);
  const r=await db.storage.from("media").createSignedUrl(f.path,86400,media?{}:{download:f.name});
  if(r.data){urls[key]=r.data.signedUrl;render()}else delete urls[key]}
function fileNode(f){const u=urls[f.path];if(!u||u==="…"){link(f);return el("div","tag","Loading "+f.name)}
  const kind=f.type.split("/")[0],tag={image:"img",video:"video",audio:"audio"}[kind];
  if(!tag){const a=el("a","","📄 "+f.name);a.href=u;a.target="_blank";a.rel="noopener";return a}
  const n=el(tag,"");n.src=u;if(tag!=="img")n.controls=true;
  n.onload=n.onloadedmetadata=()=>$("messages").scrollTop=$("messages").scrollHeight;return n}
const newPath=(to,name)=>me.id+"/"+to+"/"+crypto.randomUUID()+"."+(name.split(".").pop().replace(/\W/g,"")||"bin");
picker.onchange=async()=>{const f=picker.files[0],to=current,r=replying;picker.value="";if(!f||!to)return;
  if(f.size>20*1024*1024)return toast("File 20 MB se choti honi chahiye");
  toast("Upload ho rahi hai…");const path=newPath(to,f.name);
  ok(await db.storage.from("media").upload(path,f,{contentType:f.type||"application/octet-stream"}));
  ok(await db.from("messages").insert({receiver:to,body:"",reply_to:r?.id,file:{path,name:f.name,type:f.type||""}}));
  if(current===to)setBar();push(to,"message");load()};

$("composer").onsubmit=async e=>{e.preventDefault();const body=$("messageInput").value.trim(),to=current;if(!body||!to)return;
  if(editing)ok(await db.rpc("edit_msg",{i:editing.id,t:body}));
  else{ok(await db.from("messages").insert({receiver:to,body,reply_to:replying?.id}));push(to,"message")}
  if(current===to){$("messageInput").value="";setBar()}load()};

// Message menu
function menu(items){box2.replaceChildren(...items.map(([text,fn,wide])=>{const b=el("button",wide?"wide":"",text);
  b.onclick=()=>{sheet.classList.add("hidden");fn()};return b}));sheet.classList.remove("hidden")}
function actions(m){const mine=m.sender===me.id,items=[];
  if(!m.deleted){["👍","❤️","😂","😮","😢","🙏"].forEach(r=>items.push([r,async()=>{ok(await db.rpc("react",{i:m.id,r}));load()}]));
    items.push(["Reply",()=>setBar(m),1],["Forward",()=>forwardList(m),1]);
    if(mine&&!m.file)items.push(["Edit",()=>{$("messageInput").value=m.body;setBar(null,m)},1]);
    if(mine)items.push(["Sab ke liye delete",()=>menu([["Pakka delete karein",()=>remove(m),1],["Cancel",()=>{},1]]),1])}
  if(items.length)menu(items)}
async function remove(m){if(m.file)ok(await db.storage.from("media").remove([m.file.path]));ok(await db.rpc("delete_msg",{i:m.id}));load()}
function forwardList(m){menu(Object.values(people).map(p=>[p.name,async()=>{let file=null;
  if(m.file){file={...m.file,path:newPath(p.id,m.file.name)};ok(await db.storage.from("media").copy(m.file.path,file.path))}
  ok(await db.from("messages").insert({receiver:p.id,body:m.body,file,fwd:true}));push(p.id,"message");toast("Forward ho gaya");load()},1]))}

// Screen: sirf badle hue bubbles dobara bante hain, taake chalti audio/video na ruke
const nodes=new Map();
function bubble(m){const mine=m.sender===me.id,b=el("div","bubble"+(mine?" mine":""));
  if(m.fwd&&!m.deleted)b.append(el("div","tag","Forwarded"));
  if(m.reply_to&&!m.deleted)b.append(el("div","quote",label(msgs.find(x=>x.id===m.reply_to)).slice(0,80)));
  if(m.deleted)b.append(el("span","tag","Message delete ho gaya"));
  else{if(m.file)b.append(fileNode(m.file));if(m.body)b.append(el("span","body",m.body))}
  const st=el("span","stamp",(m.edited&&!m.deleted?"edited ":"")+new Date(m.created_at).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}));
  if(mine)st.append(tick(m));b.append(st);
  const re=Object.values(m.reactions||{});if(re.length)b.append(el("div","react",re.join(" ")));
  b.onclick=e=>{if(!e.target.closest("a,audio,video"))actions(m)};return b}
const oldRender=render;
render=()=>{
  if(lastChat!==current){lastChat=current;setBar();$("messageInput").value=""}
  const open=current,q=query();current=null;$("search").value="";oldRender();$("search").value=q.raw;current=open; // sirf chat list
  [...$("chatlist").children].forEach(row=>{const name=row.querySelector(".chatname").textContent,
    p=Object.values(people).find(x=>x.name===name),m=thread(p.id).at(-1);
    row.classList.toggle("selected",p.id===current);
    const hit=q.text&&match(p.id,q.text);row.classList.toggle("hidden",!!q.text&&!hit&&!name.toLowerCase().includes(q.text));
    row.querySelector(".preview").textContent=hit?label(hit):typing[p.id]?"typing…":m?label(m):"Start a conversation"});
  if(!current)return;
  const box=$("messages"),stick=box.dataset.id!==current||box.scrollHeight-box.scrollTop-box.clientHeight<80;let day="";
  const list=thread(current).flatMap(m=>{const d=new Date(m.created_at),k=d.toDateString(),out=[];
    const get=(key,sig,make)=>{let c=nodes.get(key);if(!c||c.sig!==sig)nodes.set(key,c={sig,node:make()});return c.node};
    if(k!==day){day=k;const t=k===new Date().toDateString()?"Today":d.toLocaleDateString([], {day:"numeric",month:"long",year:"numeric"});out.push(get(current+k,t,()=>el("div","day",t)))}
    const q=m.reply_to&&msgs.find(x=>x.id===m.reply_to);
    out.push(get(m.id,JSON.stringify([m,q&&label(q),m.file&&urls[m.file.path]]),()=>bubble(m)));return out});
  list.forEach((n,i)=>{if(box.children[i]!==n)box.insertBefore(n,box.children[i]||null)});
  while(box.children.length>list.length)box.lastChild.remove();
  if(stick)box.scrollTop=box.scrollHeight;box.dataset.id=current;
};

// Live updates
let live=false;
db.auth.onAuthStateChange((ev,s)=>setTimeout(()=>{if(!s||live)return;live=true;
  db.channel("typing:"+s.user.id).on("broadcast",{event:"typing"},({payload})=>{const id=payload.from;
    clearTimeout(typing[id]);typing[id]=setTimeout(()=>{delete typing[id];status();render()},3500);status();render()}).subscribe();
  db.channel("edits").on("postgres_changes",{event:"UPDATE",schema:"public",table:"messages",filter:"receiver=eq."+s.user.id},()=>load()).subscribe();
}));
$("search").oninput=()=>render();

// Search: naam, message ke alfaaz aur file ka naam
function query(){const raw=$("search").value;return{raw,text:raw.trim().toLowerCase()}}
function match(id,q){return thread(id).findLast(m=>!m.deleted&&(m.body+" "+(m.file?.name||"")).toLowerCase().includes(q))}
$("chatlist").addEventListener("click",()=>{const q=query().text,m=q&&current&&match(current,q),n=m&&nodes.get(m.id)?.node;
  if(n){n.scrollIntoView({block:"center"});n.style.outline="2px solid #00c875";setTimeout(()=>n.style.outline="",2500)}});
