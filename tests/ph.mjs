import fs from "node:fs"; import { photos } from "../maker.js";
fs.mkdirSync("out/p",{recursive:true}); const UA={"user-agent":"huanyitiao-bot/1.0 (https://github.com/haoray301-del/huanyitiao)"}; const L=[]; let i=0;
for (const q of ["Castel Sismondo Rimini","Tempio Malatestiano elefanti","Tempio Malatestiano facciata Rimini","Montescudo mura","Piero della Francesca Sigismondo Malatesta Rimini","medaglia Sigismondo Malatesta Castel Sismondo"]) { try { for (const p of (await photos([q],{headers:UA})).slice(0,6)) { const r=await fetch(p.src,{headers:UA}); if(!r.ok) {console.log(r.status);continue} fs.writeFileSync(`out/p/${i}.jpg`,Buffer.from(await r.arrayBuffer())); L.push({i,q,...p}); i++; await new Promise(r=>setTimeout(r,700)); } } catch(e){console.log(q,e.message)} }
const c=await (await fetch("https://openaccess-api.clevelandart.org/api/artworks/1965.77",{headers:UA})).json(); fs.writeFileSync("out/p/cma.json",JSON.stringify(c.data,null,1));
const c2=await fetch("https://openaccess-api.clevelandart.org/api/artworks/1965.77.b",{headers:UA}); if(c2.ok) fs.writeFileSync("out/p/cmab.json",await c2.text());
fs.writeFileSync("out/p/list.json",JSON.stringify(L,null,1));
