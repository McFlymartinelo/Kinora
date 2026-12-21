"""Kinora — contrôles réels du kit puis archive ZIP."""
import json,os,re,sys,zipfile,math,xml.dom.minidom as X
from PIL import Image; from pypdf import PdfReader
H=os.path.dirname(os.path.abspath(__file__));K=os.path.normpath(H+"/../kinora-brand-kit");Z=K+".zip"
files=sorted(os.path.relpath(os.path.join(d,f),K) for d,_,fs in os.walk(K) for f in fs)
pal={v["hex"] for v in json.load(open(H+"/generated/palette.json"))["colors"].values()}|{"#000000","#FFFFFF"}
for f in files:
    p=os.path.join(K,f)
    if f.endswith(".svg"):
        s=open(p).read();X.parseString(s);assert "viewBox" in s and not re.search(r"<(text|image|filter|style|linearGradient)|href",s),f
        assert set(re.findall(r'fill="(#\w+)"',s))<=pal,f
    if f.endswith(".png"): Image.open(p).verify()
def size(f,mode,wh): 
    im=Image.open(f"{K}/02-icons/{f}");assert im.size==wh and im.mode==mode,(f,im.size,im.mode);return im
app=size("kinora-app-icon.png","RGB",(1024,1024));size("kinora-apple-touch-icon-180.png","RGB",(180,180))
for s in (192,512): size(f"kinora-pwa-{s}.png","RGBA",(s,s));size(f"kinora-pwa-maskable-{s}.png","RGB",(s,s))
size("kinora-android-foreground.png","RGBA",(1024,1024))
def reach(im,bg): # distance maximale d'un pixel du symbole au centre
    px=im.convert("RGB").load();n=im.size[0];c=(n-1)/2
    return max(math.hypot(x-c,y-c) for x in range(n) for y in range(n) if px[x,y]!=bg)/n
r=reach(app,(15,18,23));assert r<=.4,r
a=Image.open(K+"/02-icons/kinora-android-foreground.png").getchannel("A").getbbox();ra=math.hypot(a[2]-a[0],a[3]-a[1])/2/1024;assert ra<=33/108
assert Image.open(K+"/02-icons/kinora-favicon.ico").info["sizes"]=={(16,16),(32,32),(48,48)}
for f in files:
    if f.startswith("01-logos/png"): assert Image.open(f"{K}/{f}").mode=="RGBA" and Image.open(f"{K}/{f}").getextrema()[3][0]==0,f
pdf=PdfReader(K+"/03-guide/kinora-guide-de-marque.pdf");assert len(pdf.pages)==14;txt="".join(p.extract_text() for p in pdf.pages);flat=re.sub(r"\s","",txt)
missing=[f for f in files if os.path.basename(f)!="README.md" and os.path.basename(f) not in flat];assert not missing,missing
listed=set(re.findall(r"kinora-[a-z0-9-]+?\.(?:svg|png|ico|pdf|css|json)",flat));names={os.path.basename(f) for f in files};assert listed<=names,listed-names
lost=[h for h in pal if h not in flat];assert not lost,lost
assert len(PdfReader(K+"/03-guide/kinora-planche-apercu.pdf").pages)==1
if os.path.exists(Z): os.remove(Z)
with zipfile.ZipFile(Z,"w",zipfile.ZIP_DEFLATED) as z:
    for f in files: z.write(f"{K}/{f}","kinora-brand-kit/"+f)
with zipfile.ZipFile(Z) as z: assert z.testzip() is None and len(z.namelist())==len(files)
print(f"OK : {len(files)} fichiers, zone sûre {r:.4f} <= 0.4, Android {ra:.4f} <= {33/108:.4f}, ZIP {os.path.getsize(Z)} octets")
