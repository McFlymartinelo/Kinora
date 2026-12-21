"""Kinora — palette de référence : HEX -> RGB, CMJN (profil ICC FOGRA39), contrastes WCAG,
distance entre formats (vision normale et daltonismes). Écrit generated/palette.json."""
import json, math, os, sys
from PIL import Image, ImageCms
HERE = os.path.dirname(os.path.abspath(__file__))
ICC = os.environ.get("KINORA_CMYK_ICC", "/usr/share/color/icc/colord/FOGRA39L_coated.icc")

COLORS = {  # nom: (HEX, libellé, rôle)
 "nuit":        ("#0F1217", "Nuit", "Fond principal, thème sombre"),
 "surface":     ("#181D25", "Surface", "Cartes, barres, thème sombre"),
 "relief":      ("#232A35", "Relief", "Champs, éléments au survol"),
 "trait":       ("#333C4A", "Trait", "Séparateurs décoratifs, thème sombre"),
 "brume":       ("#9DA8B8", "Brume", "Texte secondaire, thème sombre"),
 "ecran":       ("#F3F6FA", "Écran", "Texte sur Nuit, fond du thème clair"),
 "blanc":       ("#FFFFFF", "Blanc", "Cartes, thème clair"),
 "contour":     ("#D3DAE4", "Contour", "Séparateurs décoratifs, thème clair"),
 "ardoise":     ("#566173", "Ardoise", "Texte secondaire, thème clair"),
 "faisceau":    ("#4DA3FF", "Faisceau", "Accent sur fond sombre"),
 "faisceau-profond": ("#0869BF", "Faisceau profond", "Accent sur fond clair"),
 "bluray":      ("#4450E0", "Blu-ray", "Tranche Blu-ray"),
 "uhd":         ("#E5B23C", "4K UHD", "Tranche 4K UHD"),
 "steelbook":   ("#AEB9C6", "Steelbook", "Tranche Steelbook"),
 "dvd":         ("#A8412F", "DVD", "Tranche DVD"),
 "succes":      ("#4CC38A", "Succès", "Confirmation, thème sombre"),
 "alerte":      ("#FF7A6B", "Alerte", "Erreur, suppression, thème sombre"),
 "succes-clair":("#1B7A4E", "Succès clair", "Confirmation, thème clair"),
 "alerte-clair":("#C0311F", "Alerte clair", "Erreur, suppression, thème clair"),
}
def rgb(h): return tuple(int(h[i:i+2],16) for i in (1,3,5))
def lin(c): c/=255; return c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
def lum(h): r,g,b=map(lin,rgb(h)); return .2126*r+.7152*g+.0722*b
def contrast(a,b): x,y=sorted((lum(a),lum(b)),reverse=True); return (x+.05)/(y+.05)

def lab_lin(v):
    r,g,b=v
    X=(.4124564*r+.3575761*g+.1804375*b)/.95047; Y=.2126729*r+.7151522*g+.0721750*b; Z=(.0193339*r+.1191920*g+.9503041*b)/1.08883
    f=lambda t: t**(1/3) if t>216/24389 else (24389/27*t+16)/116
    return 116*f(Y)-16, 500*(f(X)-f(Y)), 200*(f(Y)-f(Z))
def de2000(l1,l2):
    L1,a1,b1=l1;L2,a2,b2=l2
    C=(math.hypot(a1,b1)+math.hypot(a2,b2))/2; G=.5*(1-math.sqrt(C**7/(C**7+25**7)))
    a1*=1+G;a2*=1+G;C1=math.hypot(a1,b1);C2=math.hypot(a2,b2)
    h=lambda a,b:math.degrees(math.atan2(b,a))%360 if (a or b) else 0
    h1,h2=h(a1,b1),h(a2,b2);dL=L2-L1;dC=C2-C1;dh=h2-h1
    if C1*C2==0: dh=0
    elif dh>180: dh-=360
    elif dh<-180: dh+=360
    dH=2*math.sqrt(C1*C2)*math.sin(math.radians(dh/2));Lm=(L1+L2)/2;Cm=(C1+C2)/2
    hm=h1+h2 if C1*C2==0 else ((h1+h2)/2 if abs(h1-h2)<=180 else ((h1+h2+360)/2 if h1+h2<360 else (h1+h2-360)/2))
    r=math.radians;T=1-.17*math.cos(r(hm-30))+.24*math.cos(r(2*hm))+.32*math.cos(r(3*hm+6))-.2*math.cos(r(4*hm-63))
    SL=1+.015*(Lm-50)**2/math.sqrt(20+(Lm-50)**2);SC=1+.045*Cm;SH=1+.015*Cm*T
    RT=-math.sin(r(60*math.exp(-((hm-275)/25)**2)))*2*math.sqrt(Cm**7/(Cm**7+25**7))
    return math.sqrt((dL/SL)**2+(dC/SC)**2+(dH/SH)**2+RT*dC/SC*dH/SH)
CVD={"normale":((1,0,0),(0,1,0),(0,0,1)),  # Machado et al. 2009, sévérité 1
 "protanopie":((.152286,1.052583,-.204868),(.114503,.786281,.099216),(-.003882,-.048116,1.051998)),
 "deutéranopie":((.367322,.860646,-.227968),(.280085,.672501,.047413),(-.011820,.042940,.968881)),
 "tritanopie":((1.255528,-.076749,-.178779),(-.078411,.930809,.147602),(.004733,.691367,.303900))}
def sim(h,k):
    v=list(map(lin,rgb(h))); return tuple(min(1,max(0,sum(m*x for m,x in zip(row,v)))) for row in CVD[k])

srgb=ImageCms.createProfile("sRGB"); cmyk=ImageCms.getOpenProfile(ICC); lab=ImageCms.createProfile("LAB")
BPC=ImageCms.Flags.BLACKPOINTCOMPENSATION; REL=ImageCms.Intent.RELATIVE_COLORIMETRIC
t_cmyk=ImageCms.buildTransform(srgb,cmyk,"RGB","CMYK",REL,BPC)
t_back=ImageCms.buildTransform(cmyk,srgb,"CMYK","RGB",REL,BPC)
def to_cmyk(h):
    p=ImageCms.applyTransform(Image.new("RGB",(1,1),rgb(h)),t_cmyk).getpixel((0,0))
    return tuple(round(v/255*100) for v in p)
def proof(c):
    return "#%02X%02X%02X"%ImageCms.applyTransform(Image.new("CMYK",(1,1),tuple(round(v*2.55) for v in c)),t_back).getpixel((0,0))
def dE(a,b): return de2000(lab_lin(tuple(map(lin,rgb(a)))),lab_lin(tuple(map(lin,rgb(b)))))

out={"icc":ImageCms.getProfileDescription(cmyk).strip(),"colors":{}}
# Conversion par profil : ramènerait le Blu-ray (84/65/0/0) trop près de Faisceau profond (87/55/0/0).
# Réglage volontaire, plus chargé en magenta, pour que les deux bleus restent distincts imprimés.
MANUAL={"bluray":(88,78,0,0)}
for k,(h,n,role) in COLORS.items():
    c=MANUAL.get(k) or to_cmyk(h); pr=proof(c)
    out["colors"][k]={"hex":h,"rgb":rgb(h),"cmyk":c,"name":n,"role":role,"manual":k in MANUAL,"proof":pr,"dE":round(dE(h,pr),1)}
c={k:v[0] for k,v in COLORS.items()}
pairs=[("ecran","nuit"),("ecran","surface"),("brume","nuit"),("brume","surface"),("faisceau","nuit"),("faisceau","surface"),("nuit","faisceau"),("succes","nuit"),("alerte","nuit"),
 ("nuit","ecran"),("nuit","blanc"),("ardoise","ecran"),("ardoise","blanc"),("faisceau-profond","ecran"),("faisceau-profond","blanc"),("blanc","faisceau-profond"),("succes-clair","ecran"),("alerte-clair","ecran"),
 ("faisceau","ecran"),("faisceau-profond","nuit"),
 ("blanc","bluray"),("nuit","uhd"),("nuit","steelbook"),("blanc","dvd"),
 ("bluray","nuit"),("uhd","nuit"),("steelbook","nuit"),("dvd","nuit"),("bluray","ecran"),("uhd","ecran"),("steelbook","ecran"),("dvd","ecran")]
out["contrast"]={f"{a}/{b}":math.floor(contrast(c[a],c[b])*100)/100 for a,b in pairs}
F=["bluray","uhd","steelbook","dvd","faisceau"]
out["cvd"]={k:{f"{a}/{b}":round(de2000(lab_lin(sim(c[a],k)),lab_lin(sim(c[b],k))),1) for i,a in enumerate(F) for b in F[i+1:]} for k in CVD}
out["printGap"]={"bluray/faisceau-profond":round(dE(out["colors"]["bluray"]["proof"],out["colors"]["faisceau-profond"]["proof"]),1),"parProfil":round(dE(proof(to_cmyk(COLORS["bluray"][0])),out["colors"]["faisceau-profond"]["proof"]),1)}
os.makedirs(HERE+"/generated",exist_ok=True)
json.dump(out,open(HERE+"/generated/palette.json","w"),ensure_ascii=False,indent=1)
if __name__=="__main__":
    print(out["icc"])
    for k,v in out["colors"].items(): print(f"{k:17}{v['hex']} {v['rgb']} CMJN {v['cmyk']} épreuve {v['proof']} ΔE {v['dE']}")
    print(out["printGap"],out["contrast"]); [print(k,v,"min",min(v.values())) for k,v in out["cvd"].items()]
