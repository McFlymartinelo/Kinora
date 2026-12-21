"""Kinora — géométrie du symbole, logotype vectorisé, tous les SVG du kit."""
import json, math, os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
import uharfbuzz as hb
HERE=os.path.dirname(os.path.abspath(__file__)); KIT=os.path.join(HERE,"..","kinora-brand-kit")
P={k:v["hex"] for k,v in json.load(open(HERE+"/generated/palette.json"))["colors"].items()}
n=lambda v:f"{v:.3f}".rstrip("0").rstrip(".") if abs(v)>5e-4 else "0"

def poly(pts,rs):
    """Polygone à coins arrondis par de vrais arcs de cercle (sens horaire)."""
    d=[]
    for i,p in enumerate(pts):
        r=rs[i] if isinstance(rs,(list,tuple)) else rs
        a,b=pts[i-1],pts[(i+1)%len(pts)]
        u=[a[0]-p[0],a[1]-p[1]];v=[b[0]-p[0],b[1]-p[1]]
        lu,lv=math.hypot(*u),math.hypot(*v);u=[c/lu for c in u];v=[c/lv for c in v]
        t=r/math.tan(math.acos(u[0]*v[0]+u[1]*v[1])/2)
        d.append(f"{'L' if i else 'M'}{n(p[0]+u[0]*t)} {n(p[1]+u[1]*t)}A{n(r)} {n(r)} 0 0 1 {n(p[0]+v[0]*t)} {n(p[1]+v[1]*t)}")
    return "".join(d)+"Z"
def symbol(x=0,y=0,s=1,shape="full"):
    """Trois images d'un même boîtier : tranche, trois-quarts, face. Grille 60 × 52."""
    if shape=="full":
        T=[(0,0),(8,0),(8,52),(0,52)];Q=[(14,8),(26,0),(26,52),(14,44)];F=[(32,0),(60,0),(60,52),(32,52)];r=2.5;q=[2.5,1.25,1.25,2.5]
    else: # favicon, grille 12 × 12 alignée au pixel
        T=[(0,0),(2,0),(2,12),(0,12)];Q=[(3,2),(6,0),(6,12),(3,10)];F=[(7,0),(12,0),(12,12),(7,12)];r=.5;q=[.5,.25,.25,.5]
    return [poly([(x+a*s,y+b*s) for a,b in pts],[v*s for v in rr]) for pts,rr in ((T,[r]*4),(Q,q),(F,[r]*4))]

# Logotype : Bricolage Grotesque 600, corps optique 96, interlettrage -0,005 em
TRACK=.005
SRC=KIT+"/05-fonts/BricolageGrotesque-Variable.ttf"
f=TTFont(SRC);instantiateVariableFont(f,{"wght":600,"wdth":100,"opsz":96},inplace=True)
tmp=HERE+"/generated/_w.ttf";f.save(tmp)
face=hb.Face(hb.Blob.from_file_path(tmp));font=hb.Font(face);buf=hb.Buffer();buf.add_str("Kinora");buf.guess_segment_properties();hb.shape(font,buf);os.remove(tmp)
gs=f.getGlyphSet();order=f.getGlyphOrder();upm=f["head"].unitsPerEm;glyphs=[];x=0
for i,p in zip(buf.glyph_infos,buf.glyph_positions):
    glyphs.append((order[i.codepoint],x+p.x_offset)); x+=p.x_advance-TRACK*upm
bp=BoundsPen(gs);gs["H"].draw(bp);CAP=bp.bounds[3]
bx=BoundsPen(gs)
for g,gx in glyphs: gs[g].draw(TransformPen(bx,(1,0,0,1,gx,0)))
X0,X1=bx.bounds[0],bx.bounds[2]
def word(x,base,cap):
    """Tracé du nom : bord gauche optique à x, ligne de base à base, hauteur de capitale cap."""
    s=cap/CAP;out=[]
    for g,gx in glyphs:
        pen=SVGPathPen(gs,ntos=n);gs[g].draw(TransformPen(pen,(s,0,0,-s,x+(gx-X0)*s,base)));out.append(pen.getCommands())
    return "".join(out),(X1-X0)*s
def svg(w,h,body,label="Kinora"):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n(w)} {n(h)}" width="{n(w)}" height="{n(h)}" role="img" aria-label="{label}"><title>{label}</title>{body}</svg>\n'
def save(p,s):
    p=os.path.join(KIT,p);os.makedirs(os.path.dirname(p),exist_ok=True);open(p,"w").write(s)
def paint(sy,a,b): return f'<path fill="{a}" d="{sy[0]}{sy[1]}"/><path fill="{b}" d="{sy[2]}"/>'
THEMES={"":(P["nuit"],P["faisceau-profond"]),"-dark":(P["ecran"],P["faisceau"]),"-mono-black":("#000000",)*2,"-mono-white":("#FFFFFF",)*2}

wd,ww=word(76,44,36); SW=80; # horizontal : capitale 36 = petit côté de la vue trois-quarts
W2=104; wd0,w0=word(0,0,1); cap2=W2/w0
sd,_=word(0,52*1+16+cap2,cap2)
k=36/CAP;WB=bx.bounds[3]*k;WH=WB-bx.bounds[1]*k # cadre exact : point du i en haut, débord des rondes en bas
geo={"wordmark":[ww,WH],"horizontal":[76+ww,52],"stacked":[W2,68+cap2],"stackedCap":cap2,"wordWidth":ww}
for t,(ink,acc) in THEMES.items():
    # le bas du « o » et du « a » dépasse la ligne de base ; le cadre horizontal le contient déjà
    save(f"01-logos/kinora-logo-horizontal{t}.svg",svg(76+ww,52,paint(symbol(),ink,acc)+f'<path fill="{ink}" d="{wd}"/>'))
    H=68+cap2-bx.bounds[1]*cap2/CAP
    save(f"01-logos/kinora-logo-stacked{t}.svg",svg(W2,H,paint(symbol((W2-60)/2,0),ink,acc)+f'<path fill="{ink}" d="{sd}"/>'))
    save(f"01-logos/kinora-symbol{t}.svg",svg(60,52,paint(symbol(),ink,acc)))
    save(f"01-logos/kinora-wordmark{t}.svg",svg(ww,WH,f'<path fill="{ink}" d="{word(0,WB,36)[0]}"/>'))
def icon(size,scale,bg=None,rx=0,cols=None):
    a,b=cols or (P["ecran"],P["faisceau"]);w,h=60*scale,52*scale
    r=f'<rect width="{size}" height="{size}"{f" rx=\"{n(rx)}\"" if rx else ""} fill="{bg}"/>' if bg else ""
    return svg(size,size,r+paint(symbol((size-w)/2,(size-h)/2,scale),a,b))
N=P["nuit"]
save("02-icons/kinora-app-icon.svg",icon(1024,10,N))                       # 600 × 520, plein cadre
save("02-icons/kinora-app-icon-rounded.svg",icon(1024,10,N,rx=230))        # PWA « any », coins transparents
save("02-icons/kinora-android-foreground.svg",icon(1024,7.5))
save("02-icons/kinora-android-monochrome.svg",icon(1024,7.5,cols=("#FFFFFF",)*2))
save("02-icons/kinora-favicon.svg",svg(16,16,f'<rect width="16" height="16" rx="3" fill="{N}"/>'+paint(symbol(2,2,1,"fav"),P["ecran"],P["faisceau"])))
json.dump(geo,open(HERE+"/generated/geometry.json","w"),indent=1);print(geo,"cap/em",CAP/upm)
