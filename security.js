// Phase 5: block, report, disappearing messages, privacy, sessions
const rpc=async(n,a)=>ok(await db.rpc(n,a));

async function chatMenu(){const id=current;if(!id)return;
  const blocked=ok(await db.from("blocks").select().eq("blocker",me.id).eq("blocked",id)).length;
  const timer=(label,s)=>[label,async()=>{await rpc("set_timer",{f:id,s});toast("Naye messages: "+label)},1];
  menu([
    ["⏱ Disappearing messages",()=>menu([timer("Off",0),timer("24 ghante",86400),timer("7 din",604800),timer("90 din",7776000)]),1],
    [blocked?"Unblock karein":"🚫 Block karein",async()=>{
      ok(blocked?await db.from("blocks").delete().eq("blocker",me.id).eq("blocked",id):await db.from("blocks").insert({blocked:id}));
      toast(blocked?"Unblock ho gaya":"Block ho gaya")},1],
    ["⚠ Report karein",async()=>{const reason=prompt("Report ki wajah likhein")?.trim();if(!reason)return;
      ok(await db.from("reports").insert({reported:id,reason}));toast("Report bhej di")},1]]);
}

async function settings(){
  const p=ok(await db.from("profiles").select().eq("id",me.id))[0];
  const flip=async(seen,read)=>{await rpc("set_privacy",{s:seen,r:read});toast("Save ho gaya")};
  menu([
    ["Last seen: "+(p.hide_seen?"chhupa hua":"sab ko"),()=>flip(!p.hide_seen,p.hide_read),1],
    ["Blue ticks: "+(p.hide_read?"band":"on"),()=>flip(p.hide_seen,!p.hide_read),1],
    ["Doosre tamam devices se logout",async()=>{const r=await db.auth.signOut({scope:"others"});toast(r.error?r.error.message:"Doosre devices logout ho jayenge")},1]]);
}

const more=btn("iconbtn","⋮",chatMenu);more.title="Chat options";$("voiceCall").after(more);
const gear=btn("iconbtn","⚙",settings);gear.title="Privacy aur security";$("logout").before(gear);

// Muddat poori hone wale messages hatao
setInterval(()=>{if(me&&!document.hidden)db.rpc("purge").then(()=>load())},30000);
