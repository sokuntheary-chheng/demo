import json, time, urllib.parse, urllib.request, urllib.error, extract_pop
s = extract_pop.load_sites()[0]
lat, lng = s["lat"], s["lng"]
ql = ("[out:json][timeout:40];\n(\n"
      f'  nwr(around:500,{lat},{lng})["shop"];\n'
      f'  nwr(around:500,{lat},{lng})["office"];\n'
      f'  nwr(around:500,{lat},{lng})["craft"];\n'
      f'  nwr(around:500,{lat},{lng})["amenity"="marketplace"];\n'
      ");\nout count;")
body = urllib.parse.urlencode({"data": ql}).encode()

ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.osm.ch/api/interpreter",
]
for ep in ENDPOINTS:
    req = urllib.request.Request(ep, data=body, headers={
        "Content-Type":"application/x-www-form-urlencoded",
        "User-Agent":"Where2Open-prototype-dataprep/1.0"})
    t=time.time()
    try:
        with urllib.request.urlopen(req, timeout=70) as r:
            raw = r.read().decode()
        try:
            d = json.loads(raw)
            cnt = None
            for e in d.get("elements", []):
                if "count" in e: cnt = e["count"]
            print(f"OK   {ep}  count={cnt}  ({time.time()-t:.1f}s)")
            if cnt is not None:
                print("     ^ usable")
                break
        except json.JSONDecodeError:
            print(f"BAD  {ep}  non-JSON response ({time.time()-t:.1f}s)")
    except urllib.error.HTTPError as e:
        msg = e.read().decode()[:120].replace("\n"," ")
        print(f"HTTP {e.code} {ep}  {msg}")
    except Exception as e:
        print(f"ERR  {ep}  {type(e).__name__}: {e}")
    time.sleep(2)
