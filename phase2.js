// Phase 2: voice messages, send preview, image viewer, download
document.head.append(Object.assign(document.createElement("style"),{textContent:`
.over{position:fixed;inset:0;z-index:6;background:#000e;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:18px}
.over img,.over video{max-width:100%;max-height:70vh}.over input{width:min(420px,100%);padding:13px;border:0;border-radius:22px;background:#2a3942;color:#fff}
.row{display:flex;gap:10px;align-items:center}.row a{color:#fff;text-decoration:none}.dl{display:block;font-size:12px;margin-top:3px}
#rec{display:flex;justify-content:space-between;align-items:center;margin:0 14px;padding:8px 12px;background:#1d2021;border-radius:8px}`}));
const btn=(cls,text,fn)=>{const b=el("button",cls,text);b.type="button";b.onclick=fn;return b};

async function sendFile(f,to,reply,caption=""){
  if(f.size>20*1024*1024)return toast("File 20 MB se choti honi chahiye");
  toast("Upload ho rahi hai…");const path=newPath(to,f.name);
  ok(await db.storage.from("media").upload(path,f,{contentType:f.type||"application/octet-stream"}));
  ok(await db.from("messages").insert({receiver:to,body:caption,reply_to:reply?.id,file:{path,name:f.name,type:f.type||""}}));
  if(current===to)setBar();push(to,"message");load()}

// Bhejne se pehle preview
picker.onchange=()=>{const f=picker.files[0],to=current,reply=replying;picker.value="";if(!f||!to)return;
  const u=URL.createObjectURL(f),kind=f.type.split("/")[0],tag={image:"img",video:"video",audio:"audio"}[kind];
  const o=el("div","over"),view=el(tag||"div","",tag?"":"📄 "+f.name),cap=el("input",""),row=el("div","row");
  if(tag){view.src=u;view.controls=true}cap.placeholder="Caption (ikhtiyari)";cap.maxLength=4000;
  const close=()=>{URL.revokeObjectURL(u);o.remove()};
  row.append(btn("secondary","Cancel",close),btn("greenbtn","Send",()=>{close();sendFile(f,to,reply,cap.value.trim())}));
  o.append(view,cap,row);document.body.append(o)};

// Image viewer aur download
const dl=(u,f)=>{const a=el("a","dl","⬇ Download");a.href=u+"&download="+encodeURIComponent(f.name);return a};
const oldFileNode=fileNode;
fileNode=f=>{const n=oldFileNode(f),u=urls[f.path];if(!["IMG","VIDEO","AUDIO"].includes(n.tagName))return n;
  if(n.tagName==="IMG")n.onclick=e=>{e.stopPropagation();const o=el("div","over"),img=el("img",""),row=el("div","row");
    img.src=u;row.append(btn("secondary","Band karein",()=>o.remove()),dl(u,f));o.append(img,row);document.body.append(o)};
  const w=el("div","");w.append(n,dl(u,f));return w};

// Voice message
const mic=btn("iconbtn","🎤",record);mic.title="Voice message";$("composer").querySelector(".send").before(mic);
let rec=null;
async function record(){const to=current,reply=replying;if(rec||!to)return;
  if(!window.MediaRecorder)return toast("Is browser mein recording nahi ho sakti");
  rec=true;let stream;
  try{stream=await navigator.mediaDevices.getUserMedia({audio:true})}catch{rec=null;return toast("Mic ki permission chahiye")}
  const type=MediaRecorder.isTypeSupported("audio/mp4")?"audio/mp4":"audio/webm",parts=[];
  rec=new MediaRecorder(stream,{mimeType:type});let keep=false,sec=0;
  const bar=el("div",""),label=el("span","","● Recording 0:00"),row=el("div","row");bar.id="rec";
  const timer=setInterval(()=>{label.textContent="● Recording "+Math.floor(++sec/60)+":"+String(sec%60).padStart(2,"0");if(sec>=300)stop(true)},1000);
  const stop=send=>{keep=send;clearInterval(timer);if(rec?.state==="recording")rec.stop()};
  rec.ondataavailable=e=>parts.push(e.data);
  rec.onstop=()=>{stream.getTracks().forEach(t=>t.stop());bar.remove();rec=null;
    if(keep)sendFile(new File(parts,"voice."+(type==="audio/mp4"?"m4a":"webm"),{type}),to,reply)};
  row.append(btn("secondary","Cancel",()=>stop(false)),btn("greenbtn","Send",()=>stop(true)));
  bar.append(label,row);$("composer").before(bar);rec.start()}
