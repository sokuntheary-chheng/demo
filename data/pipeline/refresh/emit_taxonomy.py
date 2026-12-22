"""Copy taxonomy.json to bundles/taxonomy.json, the file load_bundles.py reads."""
import common


def main():
    tax = common.load_taxonomy()
    tax["manifest"] = {"class": "open", "mode": "bundled", "retrieved": common.TODAY,
                       "licence": "Project-defined mapping of OSM tags (ODbL data)", "version": tax["version"]}
    common.write_json("taxonomy.json", tax)
    print("taxonomy", len(tax["subs"]), "subtypes")


if __name__ == "__main__":
    main()
