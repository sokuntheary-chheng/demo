import json, urllib.parse, urllib.request, extract_pop
s = extract_pop.load_sites()[0]
lat, lng = s["lat"], s["lng"]
print("site:", s["id"], lat, lng)

ql = ("[out:json][timeout:30];\n(\n  "
      f'nwr(around:500,{lat},{lng})["shop"];'
      f'nwr(around:500,{lat},{lng})["office"];'
      "\n);\nout count;")
print("--- QL ---"); print(ql)
body = urllib.parse.urlencode({"data": ql}).encode()
req = urllib.request.Request("https://overpass-api.de/api/interpreter", data=body,
    headers={"Content-Type":"application/x-www-form-urlencoded",
             "User-Agent":"Where2Open-prototype-dataprep/1.0"})
try:
    with urllib.request.urlopen(req, timeout=60) as r:
        raw = r.read().decode()
        print("HTTP", r.status)
        print("--- RAW (first 800) ---"); print(raw[:800])
except urllib.error.HTTPError as e:
    print("HTTPError", e.code); print(e.read().decode()[:800])
except Exception as e:
    print("ERR", type(e).__name__, e)
