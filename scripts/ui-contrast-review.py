"""Review text against pixels captured with glyphs hidden, preserving the real glass compositing."""
import json
import sys
from pathlib import Path
from PIL import Image

directory=Path(sys.argv[1])/'contrast'
def luminance(rgb):
    c=[v/255 for v in rgb]
    c=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in c]
    return .2126*c[0]+.7152*c[1]+.0722*c[2]
reports=[]
for source in sorted(directory.glob('*.json')):
    items=json.loads(source.read_text(encoding='utf8'))
    picture=Image.open(source.with_suffix('.png')).convert('RGB')
    issues=[]
    for item in items:
        box=item['rect'];rgba=item['color'];alpha=rgba[3]/255;ratios=[]
        for across in (.25,.5,.75):
            point=(min(picture.width-1,max(0,int(box['x']+box['width']*across))),min(picture.height-1,max(0,int(box['y']+box['height']*.5))))
            background=picture.getpixel(point)
            foreground=[rgba[i]*alpha+background[i]*(1-alpha) for i in range(3)]
            fg,bg=luminance(foreground),luminance(background)
            ratios.append((max(fg,bg)+.05)/(min(fg,bg)+.05))
        ratio=min(ratios)
        if ratio+.02<item['threshold']:
            issues.append({**item,'ratio':round(ratio,2)})
    reports.append({'view':source.stem,'checked':len(items),'issues':issues})
destination=directory.parent/'contrast-review.json'
destination.write_text(json.dumps(reports,ensure_ascii=False,indent=2),encoding='utf8')
for report in reports:
    print(report['view'],':',report['checked'],'text regions,',len(report['issues']),'candidates')
print('Total:',sum(r['checked'] for r in reports),'regions;',sum(len(r['issues']) for r in reports),'candidates')
