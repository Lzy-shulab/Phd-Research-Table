"""Create the offline CET-6 subset from the original ECDICT CSV.
Usage: python scripts/cet6/build.py path/to/ecdict.csv
Source and terms: https://github.com/skywind3000/ECDICT (MIT).
"""
import argparse
import csv
import json
import re
from collections import Counter
from pathlib import Path

HOME = Path(__file__).resolve().parent
OUTPUT = HOME.parents[1] / 'src' / 'english' / 'cet6.json'
TAGS = {'vt': 'v', 'vi': 'v', 'vt.vi': 'v', 'pl': 'n', 'a': 'adj', 'interj':'int'}
RENAMED = {'CORE':'core', 'Conservative':'conservative', 'Pole':'pole', 'Polish':'polish'}
POS = {'n','v','adj','adv','conj','prep','int','pron','num'}
IPA = dict(line.split(maxsplit=1) for line in (HOME / 'phonetics.txt').read_text(encoding='utf8').splitlines() if line)

def phonetics(word, raw):
    if word in IPA:
        return IPA[word]
    s = re.split('[,;/ ]',raw.strip())[0]
    s = s.replace("'", 'ˈ').replace('ә','ə').replace('є','e').replace(':','ː').replace('.','ˌ')
    s = s.replace('g','ɡ').replace('^','ʌ').replace('ou','əʊ')
    s = s.replace('əː','ɜː').replace('ɒː','ɔː').replace('ai','aɪ').replace('ei','eɪ').replace('ɔi','ɔɪ')
    s = re.sub('i(?!ː|$|ə)', 'ɪ', s)
    s = re.sub('u(?!ː)', 'ʊ', s)
    return s

def parse_senses(raw):
    # The source separates ordinary dictionary entries from specialist glossaries.
    # Collapse transitive/intransitive wording of the same verb, and keep close
    # translations together instead of quizzing comma-separated synonyms.
    groups={}
    for line in raw.split('\\n'):
        m=re.match(r'^(vt\.vi|[a-z]+)\.\s*(.*)',line.strip())
        if not m: continue
        tag=TAGS.get(m[1],m[1])
        if tag not in POS: continue
        values=groups.setdefault(tag,[])
        for gloss in re.split(r'[,，；;]',m[2]):
            text = re.sub(r'\[.*?\]|<[^>]*>', '',gloss).replace('...', '…')
            text = text.strip(" .、，;")
            text = text.replace('(','（').replace(')','）')
            text = re.sub('（(英|美|口|俗|古|俚|喻|书|复|主英|澳|法|指人|过去分词)）','',text)
            if not re.search('[一-龥]',text) or text.startswith('=') or text.count('（') != text.count('）'): continue
            if len(text)>17 or any(t in text for t in ('过去式','复数形式','的缩写','过去分词','变体','的复数','或作','的异体','<','（同')): continue
            if any(text==prev or (len(prev)>=2 and text.startswith(prev) and len(text)-len(prev)<=1) for prev in values):continue
            values.append(text)
    result=[]
    for tag, phrases in groups.items():
        if not phrases: continue
        contents=[phrases[0]]
        if len(phrases)>1 and len(phrases[0])+len(phrases[1])<=11: contents.append(phrases[1])
        if len(phrases)>2 and sum(map(len,contents))<=4 and len(phrases[2])<=4:contents.append(phrases[2])
        label='，'.join(contents)
        if not any(label==other[1] for other in result):result.append([tag,label])
    return result

def authored():
    rows={}
    for line in (HOME/'senses.txt').read_text(encoding='utf8').splitlines():
        if not line or line.startswith('#'): continue
        word,ipa,*parts=line.split('|')
        if word in rows: raise ValueError('duplicate '+word)
        senses=[]
        for part in parts:
            pos,text=part.split(' ',1)
            assert pos in POS or pos=='a',line
            senses.append([TAGS.get(pos,pos),*text.split('/')])
        rows[word]=(ipa,senses)
    return rows

def build(path,destination):
    editorial=authored()
    rows=[]
    bad=[]
    with path.open(encoding='utf-8-sig',newline='') as stream:
        for row in csv.DictReader(stream):
            if 'cet6' not in row['tag'].split():continue
            word=RENAMED.get(row['word'],row['word'])
            ipa,senses = editorial.get(word,('',parse_senses(row['translation'])))
            ipa=ipa or phonetics(word,row['phonetic'])
            if not senses or not ipa:bad.append((word, row['translation'][:40],ipa))
            frq=int(row['frq'] or 0) or int(row['bnc'] or 0) or 90000
            rows.append((word,ipa,senses,frq,'cet4' in row['tag'].split()))
    lookup={row[0]:row for row in rows}
    if bad:raise ValueError(bad)
    missing=set(editorial)-lookup.keys()
    if missing:raise ValueError(missing)
    assert len(rows)==len(lookup) and len(rows)>5000
    # Start with high-utility academic vocabulary. Interleave more advanced
    # words with shared core vocabulary in frequency order.
    first=list(editorial)[:55]
    advanced,shared=([row[0] for row in sorted(rows,key=lambda r:(r[3],r[0])) if row[4]==is_core and row[0] not in first] for is_core in (False,True))
    order = first.copy()
    while advanced or shared:
        for pool in [advanced,shared,advanced,shared,shared]:
            if pool:order.append(pool.pop(0))
    # Start with common academic words, then distribute the other context
    # cards through the first study sets. Put proper names after general usage.
    start=set(first)
    featured=[w for w in editorial if w not in start and len(editorial[w][1])>1 and w.islower()]
    curated=set(featured)
    rest=[w for w in order if w not in start and w not in curated]
    rest.sort(key=lambda w: (w[0].isupper(),w in {'attent','cigaret','reflexion','waggon','vitamine'}))
    order=first.copy()
    while featured or rest:
        order.extend(featured[:6])
        order.extend(rest[:4])
        del featured[:6],rest[:4]
    entries=[lookup[word][:3] for word in order]
    for word,ipa,senses in entries:
        assert 1<=len(senses)<=8 and len({x[1] for x in senses})==len(senses),word
        assert all(2<=len(s)<=4 and s[0] in POS and s[1] for s in senses),word
        for sense in senses:
            if sum(other[0]==sense[0] for other in senses)>1:
                assert len(sense)>=3 and sense[2], 'Missing disambiguation for '+word
    destination.parent.mkdir(exist_ok=True,parents=True)
    destination.write_text('[\n'+',\n'.join(json.dumps(row,ensure_ascii=False,separators=(',',':')) for row in entries)+'\n]\n',encoding='utf8')
    print(len(entries),'words,',sum(len(row[2]) for row in entries),'senses,',len(editorial),'edited entries')
    print('Meanings with usage prompts:', sum(len(s)>2 for row in entries for s in row[2]))
    print('By sense count:',dict(Counter(len(row[2]) for row in entries)))

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('csv',type=Path)
    parser.add_argument('--output',type=Path,default=OUTPUT)
    options=parser.parse_args()
    build(options.csv,options.output)
