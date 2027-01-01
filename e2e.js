// 1:1 text messages ki end-to-end encryption (ECDH P-256 + AES-GCM)
(()=>{
const S=crypto.subtle,ALG={name:"ECDH",namedCurve:"P-256"},TAG="e2e1:",ready={},cache={},peers={};
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))),bin=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const fail=message=>new Response(JSON.stringify({message}),{status:400,headers:{"Content-Type":"application/json"}});
// Private key sirf is phone/browser mein rehti hai
async function mine(uid,base,headers){
  return ready[uid]||=(async()=>{
    let k=JSON.parse(localStorage.getItem("e2e:"+uid)||"null");
    if(!k){const p=await S.generateKey(ALG,true,["deriveKey"]);
      k={pub:b64(await S.exportKey("raw",p.publicKey)),priv:await S.exportKey("jwk",p.privateKey)};
      localStorage.setItem("e2e:"+uid,JSON.stringify(k))}
    const h=new Headers(headers);h.set("Content-Type","application/json");h.set("Prefer","resolution=merge-duplicates");
    h.delete("Content-Profile");h.delete("Accept");
    const r=await fetch(base+"keys",{method:"POST",headers:h,body:JSON.stringify({user_id:uid,pub:k.pub})});
    if(!r.ok)throw Error("Encryption key save nahi hui (e2e.sql Run karein)");
    return {pub:k.pub,priv:await S.importKey("jwk",k.priv,ALG,false,["deriveKey"])};
  })().catch(e=>{delete ready[uid];throw e});
}
async function shared(me,pub){
  return cache[me.pub+pub]||=S.deriveKey({name:"ECDH",public:await S.importKey("raw",bin(pub),ALG,false,[])},me.priv,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function pubOf(id,base,headers){
  const h=new Headers(headers);h.delete("Accept");h.delete("Accept-Profile");h.delete("Content-Profile");h.delete("Prefer");
  const r=await fetch(base+"keys?select=pub&user_id=eq."+encodeURIComponent(id),{headers:h});
  return r.ok?(await r.json())[0]?.pub:null;
}
async function seal(me,to,text,base,headers){
  const r=await pubOf(to,base,headers);
  if(!r)throw Error("Dost ki encryption key nahi mili: woh ek dafa app khole");
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const c=await S.encrypt({name:"AES-GCM",iv},await shared(me,r),new TextEncoder().encode(text));
  const out=TAG+btoa(JSON.stringify({s:me.pub,r,iv:b64(iv),c:b64(c)}));
  if(out.length>4000)throw Error("Message bohat lamba hai");
  return out;
}
async function open(me,body){
  try{const d=JSON.parse(atob(body.slice(TAG.length)));
    const other=d.s===me.pub?d.r:d.r===me.pub?d.s:null;if(!other)throw 0;
    return new TextDecoder().decode(await S.decrypt({name:"AES-GCM",iv:bin(d.iv)},await shared(me,other),bin(d.c)));
  }catch{return "🔒 Yeh message is phone par nahi parh sakte"}
}
window.e2eFetch=async(input,init={})=>{
  const url=String(input.url||input),m=url.match(/^(.*\/rest\/v1\/)(messages|rpc\/edit_msg)(\?|$)/);
  if(!m)return fetch(input,init);
  try{
    const [,base,what]=m,h=new Headers(init.headers),method=(init.method||"GET").toUpperCase();
    const uid=JSON.parse(atob(h.get("authorization").split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).sub;
    const me=await mine(uid,base,h);
    if(method==="POST"){
      const d=JSON.parse(init.body),edit=what!=="messages",key=edit?"t":"body";
      const to=edit?peers[d.i]:d.receiver;
      if(d[key]){if(!to)throw Error("Chat dobara kholein");d[key]=await seal(me,to,d[key],base,h);init={...init,body:JSON.stringify(d)}}
      return fetch(input,init);
    }
    const res=await fetch(input,init);if(method!=="GET"||!res.ok)return res;
    const rows=await res.json();
    for(const x of rows){peers[x.id]=x.sender===uid?x.receiver:x.sender;if(x.body?.startsWith(TAG))x.body=await open(me,x.body)}
    return new Response(JSON.stringify(rows),{status:res.status,headers:{"Content-Type":"application/json"}});
  }catch(e){return fail(e.message)}
};
// Security code: dono phones par ek jaisa hona chahiye
addEventListener("load",()=>{
  const n=el("button","","🔒 Text messages end-to-end encrypted. Code dekhein");
  n.type="button";n.style.cssText="background:#182229;color:#ffd279;border:0;padding:6px;font-size:12px";
  n.onclick=async()=>{
    const a=JSON.parse(localStorage.getItem("e2e:"+me.id)||"null")?.pub;
    const b=(await db.from("keys").select("pub").eq("user_id",current)).data?.[0]?.pub;
    if(!a||!b)return alert("Dost ki key abhi nahi bani");
    const d=new Uint8Array(await S.digest("SHA-256",new TextEncoder().encode([a,b].sort().join())));
    alert("Security code (dost ke code se milayein):\n"+[...d.slice(0,12)].map(x=>String(x).padStart(3,"0")).join(" "));
  };
  document.querySelector("#chatPanel .chathead").after(n);
});
})();
