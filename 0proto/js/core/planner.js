/* Where2Open — lease & break-even planner (class: "calculated" from "user" assumptions).
 *
 * Pure arithmetic over numbers the person types. Where2Open has no verified rent, wage or price data,
 * so nothing here is pre-filled with a market figure. Results are labelled as calculated from the
 * assumptions shown; they are a planning aid, not a forecast.
 *
 * Month-by-month model: customers ramp linearly from `rampStartPct` of the target to 100% over
 * `rampMonths`; each customer brings `avgTicket * marginPct`; fixed costs are paid every month;
 * upfront costs (fit-out, equipment, other, rent deposit) are paid at month 0.
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var VERSION = "planner-v1";
  var HORIZON = 120;     // months searched for payback

  var FIELDS = [
    // key, label, unit, required, default
    ["rent", "Monthly rent", "$", true, null],
    ["depositMonths", "Deposit (months of rent)", "months", false, 2],
    ["leaseMonths", "Lease length", "months", false, 36],
    ["fitOut", "Fit-out / renovation", "$", false, 0],
    ["equipment", "Equipment & furniture", "$", false, 0],
    ["otherUpfront", "Other one-off costs", "$", false, 0],
    ["staffMonthly", "Staff per month", "$", false, 0],
    ["utilitiesMonthly", "Utilities per month", "$", false, 0],
    ["otherMonthly", "Other fixed costs per month", "$", false, 0],
    ["avgTicket", "Average spend per customer", "$", true, null],
    ["marginPct", "Gross margin on that spend", "%", true, null],
    ["customersPerDay", "Customers per day (steady state)", "", true, null],
    ["daysPerMonth", "Days open per month", "days", false, 26],
    ["rampMonths", "Months to reach steady state", "months", false, 3],
    ["rampStartPct", "Start at % of steady state", "%", false, 50]
  ];
  var LABEL = {}; FIELDS.forEach(function (f) { LABEL[f[0]] = f[1]; });

  function num(v) { return US.util.num(v); }
  function defaults() { var o = {}; FIELDS.forEach(function (f) { o[f[0]] = f[4]; }); return o; }

  /** Normalise + validate. Returns { ok, errors:{field:msg}, a } (a = clean numbers, defaults filled). */
  function normalize(input) {
    input = input || {}; var a = {}, errors = {};
    FIELDS.forEach(function (f) {
      var k = f[0], raw = input[k], v = (raw === undefined || raw === null || raw === "") ? null : num(raw);
      if (v === null) {
        if (f[3]) errors[k] = "Enter " + f[1].toLowerCase() + ".";
        a[k] = f[4];
        return;
      }
      if (v < 0) { errors[k] = f[1] + " cannot be negative."; return; }
      a[k] = v;
    });
    if (!errors.marginPct && a.marginPct !== null && (a.marginPct <= 0 || a.marginPct > 100)) errors.marginPct = "Margin must be between 0 and 100%.";
    if (!errors.rampStartPct && a.rampStartPct !== null && a.rampStartPct > 100) errors.rampStartPct = "Cannot be more than 100%.";
    if (!errors.daysPerMonth && (a.daysPerMonth < 1 || a.daysPerMonth > 31)) errors.daysPerMonth = "Days open must be 1–31.";
    if (!errors.avgTicket && a.avgTicket !== null && a.avgTicket <= 0) errors.avgTicket = "Average spend must be above zero.";
    if (!errors.customersPerDay && a.customersPerDay !== null && a.customersPerDay <= 0) errors.customersPerDay = "Customers per day must be above zero.";
    if (!errors.rent && a.rent !== null && a.rent === 0) { /* free rent is allowed (family premises) */ }
    return { ok: Object.keys(errors).length === 0, errors: errors, a: a };
  }

  /** The full calculation. Returns { ok:false, errors } or { ok:true, ...numbers, notes:[] }. */
  function calc(input) {
    var n = normalize(input);
    if (!n.ok) return { ok: false, errors: n.errors };
    var a = n.a, notes = [];
    var fixed = a.rent + a.staffMonthly + a.utilitiesMonthly + a.otherMonthly;
    var contribution = a.avgTicket * a.marginPct / 100;                  // per customer
    var steadyCustomers = a.customersPerDay * a.daysPerMonth;
    var steadyRevenue = steadyCustomers * a.avgTicket;
    var steadyProfit = steadyCustomers * contribution - fixed;
    var breakEvenMonth = contribution > 0 ? fixed / contribution : null;
    var breakEvenDay = breakEvenMonth === null ? null : breakEvenMonth / a.daysPerMonth;
    var upfront = a.fitOut + a.equipment + a.otherUpfront + a.rent * a.depositMonths;

    // month-by-month cash (profit only; the deposit is treated as spent, which is the cautious reading)
    var cum = -upfront, worst = cum, payback = null, rows = [];
    for (var m = 1; m <= HORIZON; m++) {
      var f = a.rampMonths > 0 && m <= a.rampMonths ? (a.rampStartPct + (100 - a.rampStartPct) * (m - 1) / Math.max(1, a.rampMonths - 1)) / 100 : 1;
      var profit = steadyCustomers * f * contribution - fixed;
      cum += profit;
      if (cum < worst) worst = cum;
      if (m <= 24) rows.push({ month: m, profit: profit, cumulative: cum });
      if (payback === null && cum >= 0) payback = m;
    }
    var out = {
      ok: true, version: VERSION, a: a,
      fixedMonthly: fixed, contributionPerCustomer: contribution, upfront: upfront,
      breakEvenCustomersMonth: breakEvenMonth, breakEvenCustomersDay: breakEvenDay,
      steadyCustomersMonth: steadyCustomers, steadyRevenue: steadyRevenue, steadyProfit: steadyProfit,
      marginOfSafety: breakEvenDay === null ? null : (a.customersPerDay - breakEvenDay) / a.customersPerDay,
      paybackMonths: payback, cashNeeded: -worst, leaseTotalRent: a.rent * a.leaseMonths,
      rentShareOfRevenue: steadyRevenue > 0 ? a.rent / steadyRevenue : null, rows: rows
    };
    if (contribution <= 0) notes.push("Each sale earns nothing after costs, so break-even is impossible.");
    if (steadyProfit < 0) notes.push("At your target volume the business loses " + Math.round(-steadyProfit).toLocaleString("en-US") + " a month.");
    if (payback === null && contribution > 0) notes.push("Upfront costs are not recovered within " + HORIZON / 12 + " years at these numbers.");
    if (payback !== null && a.leaseMonths && payback > a.leaseMonths) notes.push("Payback (" + payback + " months) is longer than the " + a.leaseMonths + "-month lease.");
    if (out.rentShareOfRevenue !== null && out.rentShareOfRevenue > 0.2) notes.push("Rent is " + Math.round(out.rentShareOfRevenue * 100) + "% of revenue at steady state. Many operators watch this ratio; check what is normal for your type.");
    out.notes = notes;
    return out;
  }

  /** Re-run with one assumption scaled: deltas are fractions, e.g. [-0.2, 0, 0.2]. */
  function sensitivity(input, key, deltas) {
    var base = normalize(input);
    if (!base.ok || base.a[key] === null || LABEL[key] === undefined) return [];
    return deltas.map(function (d) {
      var a = Object.assign({}, base.a); a[key] = base.a[key] * (1 + d);
      var r = calc(a);
      return { delta: d, value: a[key], breakEvenDay: r.breakEvenCustomersDay, steadyProfit: r.steadyProfit, paybackMonths: r.paybackMonths };
    });
  }

  /** Context from open data: how many of the nearby residents must visit each month to break even. */
  function catchmentShare(result, residents) {
    if (!result || !result.ok || result.breakEvenCustomersMonth === null || !residents) return null;
    return result.breakEvenCustomersMonth / residents;
  }

  US.planner = { VERSION: VERSION, FIELDS: FIELDS, defaults: defaults, normalize: normalize, calc: calc, sensitivity: sensitivity, catchmentShare: catchmentShare };
})(typeof window !== "undefined" ? window : globalThis);
