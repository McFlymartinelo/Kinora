"""Kinora — tokens CSS et JSON tirés de generated/palette.json."""
import json,os
H=os.path.dirname(os.path.abspath(__file__));O=H+"/../kinora-brand-kit/04-tokens/";os.makedirs(O,exist_ok=True)
C={k:v["hex"] for k,v in json.load(open(H+"/generated/palette.json"))["colors"].items()}
dark=dict(bg="nuit",surface="surface",raised="relief",border="trait",text="ecran",muted="brume",accent="faisceau",**{"on-accent":"nuit"},success="succes",danger="alerte")
light=dict(bg="ecran",surface="blanc",raised="blanc",border="contour",text="nuit",muted="ardoise",accent="faisceau-profond",**{"on-accent":"blanc"},success="succes-clair",danger="alerte-clair")
fmt={"bluray":"blanc","4k-uhd":"nuit","steelbook":"nuit","dvd":"blanc"};key={"4k-uhd":"uhd"}
v=lambda d,i:"".join(f"{i}--kinora-{k}: {C[c]};\n" for k,c in d.items())
css=f"""/* Kinora — tokens de marque. Générés par docs/brand/src/build_tokens.py : ne pas modifier à la main.
   Thème sombre par défaut ; thème clair avec data-theme="light" sur <html>. */
@font-face {{
  font-family: "Bricolage Grotesque";
  src: url("../05-fonts/BricolageGrotesque-Variable.ttf") format("truetype");
  font-weight: 200 800; font-stretch: 75% 100%; font-display: swap;
}}
@font-face {{
  font-family: "Inter Tight";
  src: url("../05-fonts/InterTight-Variable.ttf") format("truetype");
  font-weight: 100 900; font-display: swap;
}}

:root {{
  color-scheme: dark;
{v(dark,'  ')}
  /* Formats : fond de tranche + texte posé dessus, identiques dans les deux thèmes */
{"".join(f"  --kinora-format-{k}: {C[key.get(k,k)]};{chr(10)}  --kinora-format-{k}-on: {C[t]};{chr(10)}" for k,t in fmt.items())}
  --kinora-font-display: "Bricolage Grotesque", system-ui, sans-serif;
  --kinora-font-text: "Inter Tight", Inter, system-ui, sans-serif;
}}

[data-theme="light"] {{
  color-scheme: light;
{v(light,'  ')}}}

/* Titre posé sur une tranche de boîtier */
.kinora-spine-title {{
  font-family: var(--kinora-font-display);
  font-weight: 600; font-stretch: 75%;
  writing-mode: vertical-rl; white-space: nowrap;
}}
"""
open(O+"kinora-tokens.css","w").write(css)
json.dump({"dark":{k:C[c] for k,c in dark.items()},"light":{k:C[c] for k,c in light.items()},"format":{k:{"background":C[key.get(k,k)],"on":C[t]} for k,t in fmt.items()}},open(O+"kinora-tokens.json","w"),indent=2)
