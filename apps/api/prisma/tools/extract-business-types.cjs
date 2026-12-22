"use strict";
// Regenerates seed-data/business-types.json from the built-in types in 0proto.
// The 0proto folder was removed from the repo (D-69). To run this, first extract it from git history:
//   git archive 85654a7 0proto | tar -x
// Then run from apps/api: node prisma/tools/extract-business-types.cjs
// The seed file it wrote is committed, so seeding does not need it.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const PROTO = path.resolve(__dirname, "..", "..", "..", "..", "0proto");
const context = { console };
context.window = context;
vm.createContext(context);
for (const file of ["js/core/ns.js", "js/core/types.js"]) {
  vm.runInContext(fs.readFileSync(path.join(PROTO, file), "utf8"), context, { filename: file });
}

context.US.storage = { repo: () => ({ list: () => [], get: () => null }) };

const slug = (id) => id.replace(/_/g, "-");
const types = context.US.types.all().filter((t) => t.builtin).map((t) => ({
  id: t.id,
  slug: slug(t.id),
  name: t.label,
  parentCategory: t.parentCat,
  competitorCategories: t.competitorSubs,
  driverCategories: t.driverSubs,
  customerSegments: t.customers,
  isTuned: Boolean(t.tuned),
}));

const out = path.join(__dirname, "..", "seed-data", "business-types.json");
fs.writeFileSync(out, JSON.stringify({ source: "0proto js/core/types.js", types }, null, 2) + "\n");
console.log(`wrote ${types.length} business types to ${path.relative(process.cwd(), out)}`);
