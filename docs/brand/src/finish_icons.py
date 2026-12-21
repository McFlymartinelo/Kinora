"""Aplatit les icônes plein cadre (iOS refuse l'alpha) et assemble le favicon.ico."""
import os;from PIL import Image
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),"../kinora-brand-kit/02-icons/")
for f in ("app-icon","pwa-maskable-512","pwa-maskable-192","apple-touch-icon-180"):
    p=D+f"kinora-{f}.png";im=Image.open(p).convert("RGBA");assert im.getextrema()[3]==(255,255);im.convert("RGB").save(p,optimize=True)
a=[Image.open(D+f"kinora-favicon-{s}.png").convert("RGBA") for s in (16,32,48)]
a[2].save(D+"kinora-favicon.ico",format="ICO",sizes=[(16,16),(32,32),(48,48)],append_images=a[:2])
