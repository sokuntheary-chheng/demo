/* Where2Open foundation — business-type registry.
 *
 * A business type is data, not a hard-coded option: a parent category plus
 *   competitorSubs  place kinds that compete with this business
 *   driverSubs      place kinds that bring its customers nearby
 * Sub ids come from data/pipeline/taxonomy.json (loaded as US_OPEN.taxonomy or via US.types.setTaxonomy).
 *
 * Custom types are created by the user from a parent + tick-boxes. Anything not
 * hand-tuned is labelled "custom — generic model" so the system never pretends
 * to know a niche it does not.
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};

  function T(id, label, cat, comp, drivers, customers) {
    return { id: id, label: label, parentCat: cat, competitorSubs: comp, driverSubs: drivers,
      customers: customers || [], builtin: true, tuned: true };
  }
  var BUILTIN = [
    T("specialty_cafe", "Specialty Café", "food", ["cafe"], ["university", "school", "office", "coworking", "bank"], ["students", "office_workers"]),
    T("bakery", "Bakery", "food", ["bakery", "cafe"], ["office", "school", "supermarket", "marketplace"], ["residents", "office_workers"]),
    T("restaurant", "Restaurant", "food", ["restaurant"], ["office", "hotel", "university", "mall", "attraction"], ["families", "tourists"]),
    T("fast_casual", "Fast-Casual Dining", "food", ["fast_food", "restaurant"], ["school", "university", "office", "mall"], ["students", "office_workers"]),
    T("fast_food", "Fast Food", "food", ["fast_food"], ["school", "university", "mall", "bus_stop"], ["students", "general_public"]),
    T("bubble_tea", "Bubble Tea", "food", ["tea_shop", "cafe", "ice_cream"], ["school", "university", "mall"], ["students"]),
    T("boutique", "Boutique Retail", "retail", ["clothing"], ["mall", "hotel", "cafe", "attraction"], ["tourists", "general_public"]),
    T("grocery", "Grocery", "retail", ["supermarket", "convenience", "marketplace"], ["apartment", "school", "bus_stop"], ["residents", "families"]),
    T("convenience", "Convenience Store", "retail", ["convenience", "supermarket"], ["apartment", "office", "school", "bus_stop"], ["residents", "students"]),
    T("beauty_retail", "Beauty Retail", "retail", ["beauty_retail", "beauty_salon"], ["mall", "office", "university"], ["general_public"]),
    T("electronics", "Electronics", "retail", ["electronics"], ["mall", "university", "marketplace"], ["students", "general_public"]),
    T("salon", "Salon", "personal_care", ["hair_salon", "beauty_salon"], ["office", "mall", "university"], ["general_public"]),
    T("barbershop", "Barbershop", "personal_care", ["hair_salon"], ["office", "university", "bus_stop"], ["general_public"]),
    T("spa", "Spa", "personal_care", ["spa"], ["hotel", "attraction", "office"], ["tourists", "office_workers"]),
    T("nail_salon", "Nail Salon", "personal_care", ["beauty_salon"], ["mall", "office", "university"], ["general_public"]),
    T("coworking", "Co-working & Studio", "professional", ["coworking"], ["university", "office", "cafe", "bank"], ["office_workers", "students"]),
    T("training_center", "Training Center", "professional", ["training_center"], ["school", "university", "bus_stop"], ["students"]),
    T("clinic", "Clinic", "health", ["clinic", "hospital"], ["pharmacy", "school", "marketplace"], ["residents", "families"]),
    T("dental_clinic", "Dental Clinic", "health", ["dentist"], ["office", "school", "mall"], ["residents", "office_workers"]),
    T("pharmacy", "Pharmacy", "health", ["pharmacy"], ["clinic", "hospital", "school"], ["residents"]),
    T("hotel", "Hotel", "hospitality", ["hotel", "guesthouse"], ["attraction", "mall", "entertainment", "bus_stop"], ["tourists"]),
    T("guesthouse", "Guesthouse", "hospitality", ["guesthouse", "hotel"], ["attraction", "bus_stop", "cafe"], ["tourists"]),
    T("serviced_apartment", "Serviced Apartment", "hospitality", ["apartment"], ["office", "bank", "university"], ["office_workers"])
  ];

  // The four concepts the earlier prototype used, so saved businesses migrate cleanly.
  var LEGACY = {
    "Specialty Café": "specialty_cafe", "Fast-Casual Dining": "fast_casual",
    "Boutique Retail": "boutique", "Co-working & Studio": "coworking"
  };

  var taxonomy = null;
  function setTaxonomy(t) { taxonomy = t; }
  function subIds() { return taxonomy ? taxonomy.subs.map(function (s) { return s.id; }) : null; }

  function customStore() { return US.storage.repo("businessType"); }

  function all() {
    var custom = customStore().list().map(function (c) { return Object.assign({ builtin: false, tuned: false }, c); });
    return BUILTIN.concat(custom);
  }
  function get(id) {
    for (var i = 0; i < BUILTIN.length; i++) if (BUILTIN[i].id === id) return BUILTIN[i];
    return customStore().get(id);
  }
  function fromLegacy(label) { return LEGACY[label] || null; }

  /** Create a custom type. Throws nothing; returns {ok, type|errors}. */
  function createCustom(input) {
    input = input || {};
    var errors = [];
    var label = String(input.label || "").trim();
    if (label.length < 2) errors.push("Give the business type a name.");
    if (label.length > 60) errors.push("Name is too long (60 max).");
    var comp = (input.competitorSubs || []).slice(), drv = (input.driverSubs || []).slice();
    var known = subIds();
    if (known) {
      comp = comp.filter(function (s) { return known.indexOf(s) >= 0; });
      drv = drv.filter(function (s) { return known.indexOf(s) >= 0; });
    }
    if (!input.parentCat) errors.push("Pick a parent category.");
    if (comp.length === 0) errors.push("Pick at least one kind of place that competes with you.");
    if (all().some(function (t) { return t.label.toLowerCase() === label.toLowerCase(); })) errors.push("A type with this name already exists.");
    if (errors.length) return { ok: false, errors: errors };
    var type = US.schema.make("businessType", {
      label: label, parentCat: input.parentCat, competitorSubs: comp, driverSubs: drv,
      customers: input.customers || [], note: String(input.note || "").slice(0, 200)
    });
    customStore().put(type);
    return { ok: true, type: type };
  }

  /** Honest description of how well the system knows this type. */
  function modelNote(type) {
    if (!type) return "Unknown business type.";
    return type.tuned ? "Built-in model for " + type.label + "."
      : "Custom — generic model. Competitors and customer-magnets are the ones you chose, not tuned research.";
  }

  US.types = {
    BUILTIN: BUILTIN, LEGACY: LEGACY, all: all, get: get, fromLegacy: fromLegacy,
    createCustom: createCustom, modelNote: modelNote, setTaxonomy: setTaxonomy
  };
})(typeof window !== "undefined" ? window : globalThis);
