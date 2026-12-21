// Kinora — SVG -> PNG (Chromium). Les tailles opaques sont aplaties ensuite par finish_icons.py.
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const K=path.join(__dirname,'../kinora-brand-kit');
const J=[['02-icons/kinora-app-icon.svg','02-icons/kinora-app-icon.png',1024],['02-icons/kinora-app-icon.svg','02-icons/kinora-pwa-maskable-512.png',512],['02-icons/kinora-app-icon.svg','02-icons/kinora-pwa-maskable-192.png',192],
['02-icons/kinora-app-icon.svg','02-icons/kinora-apple-touch-icon-180.png',180],['02-icons/kinora-app-icon-rounded.svg','02-icons/kinora-pwa-512.png',512],['02-icons/kinora-app-icon-rounded.svg','02-icons/kinora-pwa-192.png',192],
['02-icons/kinora-android-foreground.svg','02-icons/kinora-android-foreground.png',1024],['02-icons/kinora-android-monochrome.svg','02-icons/kinora-android-monochrome.png',1024],
...[16,32,48].map(s=>['02-icons/kinora-favicon.svg',`02-icons/kinora-favicon-${s}.png`,s]),
...['','-dark','-mono-black','-mono-white'].flatMap(t=>[[`01-logos/kinora-symbol${t}.svg`,`01-logos/png/kinora-symbol${t}.png`,1200],[`01-logos/kinora-logo-horizontal${t}.svg`,`01-logos/png/kinora-logo-horizontal${t}.png`,2400],[`01-logos/kinora-logo-stacked${t}.svg`,`01-logos/png/kinora-logo-stacked${t}.png`,1200]])];
(async()=>{const b=await chromium.launch();const p=await b.newPage();fs.mkdirSync(K+'/01-logos/png',{recursive:true});
for(const [i,o,w] of J){const s=fs.readFileSync(path.join(K,i),'utf8');const [,,vw,vh]=s.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);const h=Math.round(w*vh/vw);
await p.setViewportSize({width:w,height:h});await p.setContent(`<style>*{margin:0}svg{display:block;width:${w}px;height:${h}px}</style>${s}`);await p.screenshot({path:path.join(K,o),omitBackground:true})}
await b.close()})()
