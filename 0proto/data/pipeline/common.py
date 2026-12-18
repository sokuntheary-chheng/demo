"""Shared helpers for the Where2Open open-data pipeline (data-prep, never runtime).

Polite Overpass use: generic User-Agent, one query at a time, delay + backoff.
"""
import json
import os
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.normpath(os.path.join(HERE, "..", "open"))
ENDPOINT = "https://overpass-api.de/api/interpreter"
UA = "Where2Open-prototype-dataprep/1.0"
DELAY_S = 6.0
RETRIES = 4
PP_AREA = 'area["boundary"="administrative"]["name:en"="Phnom Penh"]->.pp;'
TODAY = time.strftime("%Y-%m-%d")


def overpass(query, timeout=300):
    body = urllib.parse.urlencode({"data": query}).encode()
    req = urllib.request.Request(ENDPOINT, data=body, headers={"User-Agent": UA})
    last = None
    for attempt in range(1, RETRIES + 1):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as e:  # noqa: BLE001
            last = e
            print(f"  overpass attempt {attempt} failed: {e}", flush=True)
            time.sleep(DELAY_S * attempt * 2)
    raise RuntimeError(f"Overpass failed: {last}")


def load_taxonomy():
    with open(os.path.join(HERE, "taxonomy.json"), encoding="utf-8") as fh:
        return json.load(fh)


def write_json(name, obj):
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, name)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, separators=(",", ":"), ensure_ascii=True)
    return path


def write_js(name, global_key, obj):
    """file://-safe wrapper: window.US_OPEN[global_key] = <obj>."""
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, name)
    payload = json.dumps(obj, separators=(",", ":"), ensure_ascii=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("window.US_OPEN=window.US_OPEN||{};window.US_OPEN[%s]=%s;\n"
                 % (json.dumps(global_key), payload))
    return path
