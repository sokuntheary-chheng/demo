import rasterio
from rasterio.windows import from_bounds
import numpy as np

SRC = "khm_ppp_2020.tif"
BBOX = dict(west=104.80, south=11.48, east=105.00, north=11.65)  # same study area as Overpass query

with rasterio.open(SRC) as ds:
    print("driver      :", ds.driver)
    print("crs         :", ds.crs)
    print("size        :", ds.width, "x", ds.height)
    print("bands       :", ds.count, "| dtype:", ds.dtypes[0])
    print("nodata      :", ds.nodata)
    print("res         :", ds.res)
    print("bounds      :", ds.bounds)
    print("units       :", ds.crs.linear_units if ds.crs and ds.crs.is_projected else "degrees (geographic)")

    w = from_bounds(BBOX["west"], BBOX["south"], BBOX["east"], BBOX["north"], ds.transform)
    print("\nstudy-area window:", w)

    arr = ds.read(1, window=w, boundless=True, fill_value=0)
    print("window shape:", arr.shape)
    a = arr.astype("float64")
    print("sum         :", round(a.sum(), 2))
    print("min/max     :", round(a.min(), 6), "/", round(a.max(), 4))
    print("nonzero cells:", int((a > 0).sum()), "of", a.size)

    # metres per pixel at this latitude (geographic CRS, 3 arc-sec)
    mpp_lon = ds.res[0] * 111320.0 * np.cos(np.radians(11.56))
    mpp_lat = ds.res[1] * 110540.0
    print(f"pixel size  : {mpp_lon:.2f} m x {mpp_lat:.2f} m")
