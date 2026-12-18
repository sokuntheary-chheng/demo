import json, urllib.parse, urllib.request, extract_pop
s = extract_pop.load_sites()[0]
lat, lng = s["lat"], s["lng"]
ql = ("[out:json][timeout:40];\n(\n"
      f'  nwr(around:500,{lat},{lng})["shop"];\n'
      f'  nwr(around:500,{lat},{lng})["office"];\n'
      ");\nout count;")
body = urllib.parse.urlencode({"data": ql}).encode()
for ep in ["https://overpass.osm.ch/api/interpreter",
           "https://overpass-api.de/api/interpreter"]:
    req = urllib.request.Request(ep, data=body, headers={
        "Content-Type":"application/x-www-form-urlencoded",
        "User-Agent":"Where2Open-prototype-dataprep/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=70) as r:
            raw = r.read().decode()
        print("=== ", ep)
        print(raw[:900])
    except Exception as e:
        print("ERR", ep, e)
    print()
