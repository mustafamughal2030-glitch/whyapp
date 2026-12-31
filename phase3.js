// Phase 3: groups, admins, group photo, status, profiles
document.head.append(Object.assign(document.createElement("style"),{textContent:`
#panel{position:fixed;inset:0;z-index:5;background:#0b0f10;display:flex;flex-direction:column}
#panel header{display:flex;align-items:center;gap:10px;padding:10px;background:#151819}#panel header strong{flex:1;cursor:pointer}
#pbody{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:8px}#pbody>*{flex:none}
#panel footer{display:flex;gap:8px;padding:10px}#panel footer input{flex:1;min-width:0;background:#232627;border:0;border-radius:22px;color:#fff;padding:12px}
.item{display:flex;align-items:center;gap:12px;padding:10px;border-radius:10px;background:#151819;cursor:pointer;text-align:left}
.big-av{width:120px;height:120px;align-self:center;font-size:42px;flex:none}.avatar{flex:none;background-size:cover;background-position:center}.avatar.pic{color:transparent}`}));
const panel=el("div","hidden"),head=el("header",""),body=el("div",""),foot=el("footer","");panel.id="panel";body.id="pbody";panel.append(head,body,foot);document.body.append(panel);
let gid=null,names={};
function page(title,back,extra=[]){gid=null;panel.classList.remove("hidden");const t=el("strong","",title);
  head.replaceChildren(btn("iconbtn","‹",back||(()=>{gid=null;panel.classList.add("hidden")})),t,...extra);body.replaceChildren();foot.replaceChildren();return t}
function avatar(name,url,cls=""){const a=el("div","avatar "+cls,(name||"?")[0].toUpperCase());if(url){a.style.backgroundImage=`url("${encodeURI(url)}")`;a.classList.add("pic")}return a}
function item(pic,title,sub,fn){const r=btn("item","",fn),t=el("div","");t.append(el("div","",title),el("div","preview",sub||""));r.append(pic,t);return r}
const pick=accept=>new Promise(r=>{const i=Object.assign(document.createElement("input"),{type:"file",accept});i.onchange=()=>r(i.files[0]);i.click()});
const ext=f=>crypto.randomUUID()+"."+(f.name.split(".").pop().replace(/\W/g,"")||"bin");
async function photo(){const f=await pick("image/*");if(!f)return;if(f.size>5*1024*1024){toast("Photo 5 MB se choti ho");return}
  const path=me.id+"/"+ext(f);ok(await db.storage.from("avatars").upload(path,f));return db.storage.from("avatars").getPublicUrl(path).data.publicUrl}
async function put(folder,f){const path=folder+"/"+ext(f);toast("Upload ho rahi hai…");ok(await db.storage.from("social").upload(path,f));return{path,name:f.name,type:f.type}}
const signed={};
function media(f){const kind=f.type.split("/")[0],tag={image:"img",video:"video",audio:"audio"}[kind]||"a",n=el(tag,"",tag==="a"?"📄 "+f.name:"");
  if(tag==="video"||tag==="audio")n.controls=true;if(tag==="img"){n.style.maxWidth="100%";n.style.maxHeight="55vh"}if(tag==="video")n.style.maxWidth="100%";
  (signed[f.path]||=db.storage.from("social").createSignedUrl(f.path,86400).then(r=>r.data?.signedUrl)).then(u=>{if(!u)return;if(tag==="a"){n.href=u;n.target="_blank"}else n.src=u});return n}

// Profiles
async function profile(id){const p=ok(await db.from("profiles").select().eq("id",id))[0];if(!p)return;const mine=id===me.id;
  page(mine?"Meri profile":"Contact profile");body.append(avatar(p.name,p.avatar,"big-av"),el("h2","","@"+p.name),el("div","preview",p.about||"Hey there! Main Whyapp par hoon."));
  if(!mine)return;
  const save=async(about,pic)=>{ok(await db.rpc("set_profile",{a:about,pic}));profile(id)};
  body.append(btn("greenbtn","Photo badlein",async()=>{const u=await photo();if(u)save(p.about,u)}),
    btn("secondary","About likhein",()=>{const a=prompt("About",p.about||"");if(a!==null)save(a,p.avatar)}))}

// Groups
async function groups(){page("Groups");const list=ok(await db.from("groups").select().order("id",{ascending:false}));
  body.append(btn("greenbtn","+ Naya group",async()=>{const n=prompt("Group ka naam")?.trim();if(!n)return;const id=ok(await db.rpc("create_group",{n}));info(id)}),
    ...list.map(g=>item(avatar(g.name,g.photo),g.name,"Kholne ke liye tap karein",()=>chat(g))))}
async function members(g){const m=ok(await db.from("group_members").select().eq("group_id",g).order("joined"));
  ok(await db.from("profiles").select().in("id",m.map(x=>x.user_id))).forEach(p=>names[p.id]=p);return m}
async function chat(g){const title=page(g.name,groups,[avatar(g.name,g.photo)]);title.onclick=()=>info(g.id);gid=g.id;await members(g.id);
  const input=el("input","");input.placeholder="Message";
  const send=async(text,file)=>{const to=g.id;ok(await db.from("group_messages").insert({group_id:to,body:text,file}));
    (await members(to)).forEach(m=>m.user_id!==me.id&&push(m.user_id,"message"));messages()};
  const text=()=>{const t=input.value.trim();if(t){input.value="";send(t)}};input.onkeydown=e=>{if(e.key==="Enter")text()};
  foot.append(btn("iconbtn","📎",async()=>{const f=await pick("");if(f)send("",await put("g/"+g.id+"/"+me.id,f))}),input,btn("send","➤",text));messages()}
async function messages(){const g=gid;if(!g)return;
  const list=ok(await db.from("group_messages").select().eq("group_id",g).order("id",{ascending:false}).limit(200)).reverse();if(g!==gid)return;
  if(list.some(m=>!names[m.sender]))ok(await db.from("profiles").select().in("id",list.map(m=>m.sender))).forEach(p=>names[p.id]=p);
  const old=new Map([...body.children].map(n=>[n.dataset.id,n])),stick=!body.children.length||body.scrollHeight-body.scrollTop-body.clientHeight<80;
  const nodes=list.map(m=>{const sig=JSON.stringify(m.reactions),o=old.get(String(m.id));if(o?.dataset.sig===sig)return o;
    const mine=m.sender===me.id,b=el("div","bubble"+(mine?" mine":""));b.dataset.id=m.id;b.dataset.sig=sig;
    if(!mine)b.append(el("div","tag",names[m.sender]?.name||"Member"));if(m.file)b.append(media(m.file));if(m.body)b.append(el("span","body",m.body));
    b.append(el("span","stamp",time(m.created_at)));const re=Object.values(m.reactions);if(re.length)b.append(el("div","react",re.join(" ")));
    b.onclick=e=>{if(e.target.closest("a,audio,video"))return;const items=["👍","❤️","😂","😮","😢","🙏"].map(r=>[r,async()=>{ok(await db.rpc("gm_react",{i:m.id,r}));messages()}]);
      if(mine)items.push(["Delete",async()=>{ok(await db.from("group_messages").delete().eq("id",m.id));messages()},1]);menu(items)};return b});
  body.replaceChildren(...nodes);if(stick)body.scrollTop=body.scrollHeight}
async function info(id){const g=ok(await db.from("groups").select().eq("id",id))[0],m=await members(id),admin=m.find(x=>x.user_id===me.id)?.admin;
  page("Group info",()=>chat(g));body.append(avatar(g.name,g.photo,"big-av"),el("h2","",g.name));
  if(admin)body.append(btn("greenbtn","Group photo badlein",async()=>{const u=await photo();if(u){ok(await db.from("groups").update({photo:u}).eq("id",id));info(id)}}),
    btn("secondary","Naam badlein",async()=>{const n=prompt("Naya naam",g.name)?.trim();if(n){ok(await db.from("groups").update({name:n}).eq("id",id));info(id)}}),
    btn("greenbtn","+ Member add karein",async()=>{const nick=prompt("Dost ka nickname")?.trim().replace(/^@/,"");if(nick){ok(await db.rpc("add_member",{g:id,nick}));info(id)}}));
  body.append(...m.map(x=>{const p=names[x.user_id];return item(avatar(p.name,p.avatar),p.name+(x.user_id===me.id?" (aap)":""),x.admin?"Admin":"Member",()=>{
    const items=[["Profile dekhein",()=>profile(p.id),1]];
    if(admin&&x.user_id!==me.id){if(!x.admin)items.push(["Admin banayein",async()=>{ok(await db.rpc("make_admin",{g:id,u:p.id}));info(id)},1]);
      items.push(["Group se nikaalein",async()=>{ok(await db.rpc("remove_member",{g:id,u:p.id}));info(id)},1])}menu(items)})}),
    btn("secondary","Group chhorein",async()=>{if(confirm("Group chhorna hai?")){ok(await db.rpc("remove_member",{g:id,u:me.id}));groups()}}))}

// Status (24 ghante)
async function status24(){page("Status");const list=ok(await db.from("statuses").select().order("id"));
  const ids=[...new Set(list.map(s=>s.user_id))],ps=ids.length?ok(await db.from("profiles").select().in("id",ids)):[];
  const add=async(text,file)=>{ok(await db.from("statuses").insert({body:text,file}));status24()};
  body.append(btn("greenbtn","+ Text status",()=>{const t=prompt("Status likhein")?.trim();if(t)add(t)}),
    btn("secondary","+ Photo / video status",async()=>{const f=await pick("image/*,video/*");if(f)add(prompt("Caption")||"",await put("s/"+me.id,f))}),
    ...ps.map(p=>{const mine=list.filter(s=>s.user_id===p.id);return item(avatar(p.name,p.avatar),p.id===me.id?"Mera status":p.name,mine.length+" update, "+time(mine.at(-1).created_at),()=>story(p,mine,0))}))}
function story(p,list,i){const s=list[i];if(!s)return status24();page(p.name+" ("+(i+1)+"/"+list.length+")",status24);
  if(s.file)body.append(media(s.file));body.append(el("h2","",s.body),el("div","preview",time(s.created_at)));
  foot.append(btn("greenbtn",i+1<list.length?"Agla":"Band karein",()=>story(p,list,i+1)));
  if(p.id===me.id)foot.append(btn("secondary","Delete",async()=>{ok(await db.from("statuses").delete().eq("id",s.id));status24()}))}

// Buttons, avatars, live updates
for(const [icon,title,fn] of [["👥","Groups",groups],["◎","Status",status24],["👤","Meri profile",()=>profile(me.id)]]){const b=btn("iconbtn",icon,fn);b.title=title;$("newChat").before(b)}
document.querySelector(".topbar h2").style.fontSize="18px";
$("headName").parentElement.onclick=$("headAvatar").onclick=()=>current&&profile(current);
const prevRender=render;
render=()=>{prevRender();const set=(a,p)=>{const u=p?.avatar;a.classList.toggle("pic",!!u);a.style.backgroundImage=u?`url("${encodeURI(u)}")`:""};
  [...$("chatlist").children].forEach(row=>set(row.querySelector(".avatar"),Object.values(people).find(p=>p.name===row.querySelector(".chatname").textContent)));
  set($("headAvatar"),people[current])};
let joined=false;
db.auth.onAuthStateChange((ev,s)=>setTimeout(()=>{if(!s||joined)return;joined=true;
  db.channel("groups").on("postgres_changes",{event:"*",schema:"public",table:"group_messages"},()=>messages()).subscribe()}));

// Groups main chat list aur search mein
let myGroups=[];
const listRender=render;
render=()=>{listRender();const q=$("search").value.trim().toLowerCase();
  $("chatlist").prepend(...myGroups.filter(g=>g.name.toLowerCase().includes(q)).map(g=>item(avatar(g.name,g.photo),"👥 "+g.name,"Group",()=>{panel.classList.remove("hidden");chat(g)})))};
async function syncGroups(){if(!me)return;const r=await db.from("groups").select().order("id",{ascending:false});if(r.data){myGroups=r.data;render()}}
setInterval(syncGroups,5000);
