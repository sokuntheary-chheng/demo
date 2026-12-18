"""Copy taxonomy.json to open/taxonomy.* so the browser and the pipeline share one definition."""
import common


def main():
    tax = common.load_taxonomy()
    tax["manifest"] = {"class": "open", "mode": "bundled", "retrieved": common.TODAY,
                       "licence": "Project-defined mapping of OSM tags (ODbL data)", "version": tax["version"]}
    common.write_json("taxonomy.json", tax)
    common.write_js("taxonomy.js", "taxonomy", tax)
    print("taxonomy", len(tax["subs"]), "subtypes")


if __name__ == "__main__":
    main()
