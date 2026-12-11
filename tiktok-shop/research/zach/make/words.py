# Word timings from an ElevenLabs character-timestamp JSON: python3 words.py in.json out.json
import json,sys
d=json.load(open(sys.argv[1]))
chars=[];st=[];en=[]
for c in d['timestamps']:
    chars+=c['characters'];st+=c['character_start_times_seconds'];en+=c['character_end_times_seconds']
words=[];cur=None
for ch,s,e in zip(chars,st,en):
    if ch.isspace():
        if cur: words.append(cur);cur=None
        continue
    if cur is None: cur={'w':ch,'s':s,'e':e}
    else: cur['w']+=ch;cur['e']=e
if cur: words.append(cur)
json.dump(words,open(sys.argv[2],'w'),indent=0)
for w in words: print(f"{w['s']:6.2f} {w['w']}")
