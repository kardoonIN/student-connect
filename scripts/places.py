"""Makes src/lib/places.json, the list of Indian towns, from GeoNames (CC BY 4.0, https://www.geonames.org).
Download IN.zip, alternatenames/IN.zip and admin2Codes.txt from https://download.geonames.org/export/dump/ into one folder, then:
python -I scripts/places.py <folder> src/lib/places.json <date of the download>"""
import collections, json, re, sys, unicodedata, zipfile

folder, out, day = sys.argv[1:4]
read = lambda f, name: [l.split("\t") for l in zipfile.ZipFile(f"{folder}/{f}").read(name).decode("utf8").splitlines() if l]
STATES = {"01": "Andaman and Nicobar Islands", "02": "Andhra Pradesh", "03": "Assam", "05": "Chandigarh", "07": "Delhi", "09": "Gujarat", "10": "Haryana", "11": "Himachal Pradesh",
  "12": "Jammu and Kashmir", "13": "Kerala", "14": "Lakshadweep", "16": "Maharashtra", "17": "Manipur", "18": "Meghalaya", "19": "Karnataka", "20": "Nagaland", "21": "Odisha", "22": "Puducherry",
  "23": "Punjab", "24": "Rajasthan", "25": "Tamil Nadu", "26": "Tripura", "28": "West Bengal", "29": "Sikkim", "30": "Arunachal Pradesh", "31": "Mizoram", "33": "Goa", "34": "Bihar", "35": "Madhya Pradesh",
  "36": "Uttar Pradesh", "37": "Chhattisgarh", "38": "Jharkhand", "39": "Uttarakhand", "40": "Telangana", "41": "Ladakh", "52": "Dadra and Nagar Haveli and Daman and Diu"}
plain = lambda s: "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)).replace("’", "'").strip()
key = lambda s: re.sub(r"[^a-z0-9]", "", plain(s).lower())

districts = {}
for l in open(f"{folder}/admin2Codes.txt", encoding="utf8"):
    code, name, ascii_, _ = l.rstrip("\n").split("\t")
    if code.startswith("IN."): districts[code[3:]] = re.sub(r"^District | District$", "", plain(ascii_))
seats = lambda r: r[7].startswith("PPLA") or r[7] == "PPLC"
rows = [r for r in read("dump_IN.zip", "IN.txt") if r[6] == "P" and r[7] not in ("PPLX", "PPLH", "PPLQ", "PPLW", "PPLL") and r[10] in STATES and (int(r[14]) >= 5000 or seats(r))]
other = collections.defaultdict(list)  # Names people still use, such as Allahabad and Banaras, and names in Hindi.
want = {r[0] for r in rows if int(r[14]) >= 50000 or seats(r)}
for a in read("alt_IN.zip", "IN.txt"):
    if a[1] in want and a[2] in ("en", "hi") and len(a[3]) > 2: other[a[1]].append(plain(a[3]) if a[2] == "en" else a[3])

same = collections.defaultdict(list)
for r in rows: same[key(r[2])].append(r)
places, labels = [], set()
for r in sorted(rows, key=lambda r: -int(r[14])):
    name, pop, twins = plain(r[2]), int(r[14]), same[key(r[2])]
    if not re.fullmatch(r"[A-Za-z .'()-]+", name): continue
    # The plain name belongs to a town that has no twin, or is ten times larger than all of them.
    alone = all(t is r or int(t[14]) * 10 <= pop for t in twins)
    district, near = districts.get(f"{r[10]}.{r[11]}", ""), any(t is not r and t[10] == r[10] for t in twins)
    label = name if alone else f"{name}, {district}, {STATES[r[10]]}" if near and district else f"{name}, {STATES[r[10]]}"
    if label.lower() in labels: continue
    labels.add(label.lower())
    seen, also = {key(name)}, []
    for a in other[r[0]]:
        k = key(a) or a
        if k not in seen: seen.add(k); also.append(a)
    places.append([label, r[10], district, also[:6]] if also else [label, r[10], district])
json.dump({"source": "GeoNames, CC BY 4.0", "day": day, "states": STATES, "places": places}, open(out, "w", encoding="utf8", newline="\n"), ensure_ascii=False, separators=(",", ":"))
per = collections.Counter(p[1] for p in places)
sys.stdout.reconfigure(encoding="utf8")
print(len(places), "places,", len(per), "of", len(STATES), "states,", len({(p[1], p[2]) for p in places if p[2]}), "of", len(districts), "districts,", sum(not p[2] for p in places), "without a district")
print("fewest:", sorted(((STATES[k], n) for k, n in per.items()), key=lambda x: x[1])[:6], "districts without a place:", len(districts) - len({(p[1], p[2]) for p in places if p[2]}))
for q in ("lucknow", "kanpur", "prayagraj", "varanasi", "hamirpur", "aurangabad", "bengaluru", "gorakhpur", "ayodhya", "noida", "bilaspur", "udaipur"):
    print(q, [p for p in places if key(p[0].split(",")[0]) == q or any(key(a) == q for a in (p[3] if len(p) > 3 else []))][:4])
