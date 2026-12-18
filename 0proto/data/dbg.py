import math, numpy as np, rasterio
from rasterio.windows import from_bounds

SRC="khm_ppp_2020.tif"; RADIUS_M=500.0; M_PER_DEG_LAT=110540.0
lat,lng = 11.5553, 104.9285          # bkk1-st282
pad = (RADIUS_M/M_PER_DEG_LAT)*1.05
print("pad deg:", pad)

with rasterio.open(SRC) as ds:
    w = from_bounds(lng-pad, lat-pad, lng+pad, lat+pad, ds.transform)
    print("window:", w, "-> ints:", w.col_off, w.row_off, w.width, w.height)
    w2 = w.round_offsets().round_lengths()
    print("rounded:", w2)
    fill = ds.nodata
    arr = ds.read(1, window=w2, boundless=True, fill_value=fill)
    print("arr shape:", arr.shape, "dtype", arr.dtype)
    mask = np.isfinite(arr) & (arr != fill) & (arr >= 0)
    print("valid cells:", int(mask.sum()), "of", arr.size)
    print("value range (valid):", float(arr[mask].min()) if mask.any() else None,
          float(arr[mask].max()) if mask.any() else None)

    rows, cols = arr.shape
    xs=[]; ys=[]
    for c in range(cols):
        x,y = ds.transform * (w2.col_off + c + 0.5, w2.row_off + 0.5)
        xs.append(x)
    for r in range(rows):
        x,y = ds.transform * (w2.col_off + 0.5, w2.row_off + r + 0.5)
        ys.append(y)
    xs=np.array(xs); ys=np.array(ys)
    print("xs:", xs.min(), xs.max(), " site lng:", lng)
    print("ys:", ys.min(), ys.max(), " site lat:", lat)
    mpp_lng = 111320.0*math.cos(math.radians(lat))
    dlng=(xs-lng)*mpp_lng; dlat=(ys-lat)*M_PER_DEG_LAT
    dist=np.sqrt(dlng[None,:]**2 + dlat[:,None]**2)
    print("dist min/max (m):", round(float(dist.min()),1), round(float(dist.max()),1))
    print("cells <=500m:", int((dist<=RADIUS_M).sum()))
