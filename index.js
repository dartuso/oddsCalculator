// Odds Converter & Implied Probability
// Auto-updates between American, Decimal, Fractional odds and Implied Probability for two teams.

(function () {
  const qs = (sel, root = document) => root.querySelector(sel);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // Parsing helpers
  function parseNumber(str) {
    if (str == null) return NaN;
    const s = String(str).trim().replace(/%\s*$/, "");
    if (!s) return NaN;
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  function parseAmerican(str) {
    if (str == null) return NaN;
    const s = String(str).trim();
    if (!s) return NaN;
    // Allow optional +/-, commas, spaces
    const clean = s.replace(/,/g, "");
    if (!/^[-+]?\d+$/.test(clean)) return NaN;
    const n = Number(clean);
    if (!Number.isFinite(n)) return NaN;
    if (Math.abs(n) < 100) return NaN; // by convention, abs >= 100
    return n;
  }

  function americanToDecimal(american) {
    if (!Number.isFinite(american)) return NaN;
    if (american >= 100) return 1 + american / 100;
    if (american <= -100) return 1 + 100 / Math.abs(american);
    return NaN;
  }

  function decimalToAmerican(decimal) {
    if (!(decimal > 1)) return NaN;
    const payout = decimal - 1;
    if (decimal >= 2) {
      return Math.round(payout * 100);
    } else {
      return -Math.round(100 / payout);
    }
  }

  function parseDecimal(str) {
    const n = parseNumber(str);
    return n > 1 ? n : NaN;
  }

  function parseFractional(str) {
    if (str == null) return NaN;
    const s = String(str).trim();
    if (!s) return NaN;
    const m = s.match(/^\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/);
    if (!m) return NaN;
    const num = Number(m[1]);
    const den = Number(m[2]);
    if (!(num > 0 && den > 0)) return NaN;
    return 1 + num / den;
  }

  function fractionFromDecimal(decimal) {
    if (!(decimal > 1)) return "";
    const x = decimal - 1;
    // Convert to a fraction with a limited denominator
    const maxDen = 1000;
    let bestNum = 0, bestDen = 1, bestErr = Infinity;
    for (let den = 1; den <= maxDen; den++) {
      const num = Math.round(x * den);
      const val = num / den;
      const err = Math.abs(val - x);
      if (err < bestErr) { bestErr = err; bestNum = num; bestDen = den; }
      if (bestErr < 1e-6) break;
    }
    // Reduce a fraction
    const g = gcd(Math.abs(bestNum), Math.abs(bestDen)) || 1;
    return `${Math.trunc(bestNum / g)}/${Math.trunc(bestDen / g)}`;
  }

  function gcd(a, b) { return b ? gcd(b, a % b) : a; }

  function probabilityFromDecimal(decimal) {
    if (!(decimal > 1)) return NaN;
    return 1 / decimal; // as 0..1
  }

  function decimalFromProbability(prob) {
    // prob can be 0..1 or 0..100 (percent)
    if (!Number.isFinite(prob)) return NaN;
    const p = prob > 1 ? prob / 100 : prob;
    if (!(p > 0 && p < 1)) return NaN;
    return 1 / p;
  }

  // Formatting helpers
  const fmt = {
    decimal: (d) => (Number.isFinite(d) ? (d >= 10 ? d.toFixed(2) : d.toFixed(2)) : ""),
    american: (a) => (Number.isFinite(a) ? (a > 0 ? `+${a}` : `${a}`) : ""),
    probPct: (p) => (Number.isFinite(p) ? (p * 100).toFixed(1) : ""),
  };

  function setInvalid(input, invalid) {
    if (!input) return;
    input.classList.toggle("invalid", !!invalid);
  }

  function getTeam(el) {
    return el.closest(".team");
  }

  function computeFromSource(kind, raw) {
    // Returns { decimal, american, probability (0..1), fractionalStr }
    let dec = NaN;
    if (kind === "american") {
      const a = parseAmerican(raw);
      dec = americanToDecimal(a);
    } else if (kind === "decimal") {
      dec = parseDecimal(raw);
    } else if (kind === "fractional") {
      dec = parseFractional(raw);
    } else if (kind === "probability") {
      const n = parseNumber(raw);
      dec = decimalFromProbability(n);
    }
    if (!(dec > 1)) return null;
    const prob = probabilityFromDecimal(dec);
    const am = decimalToAmerican(dec);
    const frac = fractionFromDecimal(dec);
    return { decimal: dec, american: am, probability: prob, fractionalStr: frac };
  }

  function updateTeamOutputs(teamEl, data, exceptInput) {
    if (!teamEl || !data) return;
    teamEl.dataset.updating = "1";
    try {
      const americanEl = qs(".american", teamEl);
      const decimalEl = qs(".decimal", teamEl);
      const fractionalEl = qs(".fractional", teamEl);
      const probEl = qs(".probability", teamEl);

      if (americanEl !== exceptInput) americanEl.value = fmt.american(data.american);
      if (decimalEl !== exceptInput) decimalEl.value = fmt.decimal(data.decimal);
      if (fractionalEl !== exceptInput) fractionalEl.value = data.fractionalStr;
      if (probEl !== exceptInput) probEl.value = fmt.probPct(data.probability);

      // clear invalid flags when we successfully computed
      [americanEl, decimalEl, fractionalEl, probEl].forEach((el) => setInvalid(el, false));
    } finally {
      delete teamEl.dataset.updating;
    }
    updateSummary();
  }

  function handleInput(e) {
    const input = e.target;
    const team = getTeam(input);
    if (!team || team.dataset.updating) return;

    const kind = input.classList.contains("american")
      ? "american"
      : input.classList.contains("decimal")
      ? "decimal"
      : input.classList.contains("fractional")
      ? "fractional"
      : input.classList.contains("probability")
      ? "probability"
      : null;

    if (!kind) return;

    const data = computeFromSource(kind, input.value);
    if (data) {
      updateTeamOutputs(team, data, input);
      setInvalid(input, false);
    } else {
      // invalid input; mark this field, don't change others
      setInvalid(input, true);
      updateSummary();
    }
  }

  function readTeamProbability(teamEl) {
    const probEl = qs(".probability", teamEl);
    if (!probEl) return NaN;
    const val = parseNumber(probEl.value);
    if (!Number.isFinite(val)) return NaN;
      return val > 1 ? val / 100 : val; // 0..1 expected
  }

  function updateSummary() {
    const teamA = qs('.team[data-team="A"]');
    const teamB = qs('.team[data-team="B"]');
    const sumAEl = qs('#sumA');
    const sumBEl = qs('#sumB');
    const sumTotalEl = qs('#sumTotal');
    const overroundBox = qs('#overround');

    const pA = readTeamProbability(teamA);
    const pB = readTeamProbability(teamB);

    sumAEl.textContent = Number.isFinite(pA) ? `${(pA * 100).toFixed(2)}%` : '—';
    sumBEl.textContent = Number.isFinite(pB) ? `${(pB * 100).toFixed(2)}%` : '—';

    const total = (Number.isFinite(pA) ? pA : 0) + (Number.isFinite(pB) ? pB : 0);
    if (Number.isFinite(total) && (Number.isFinite(pA) || Number.isFinite(pB))) {
      const pct = total * 100;
      sumTotalEl.textContent = `${pct.toFixed(2)}%`;
      overroundBox.classList.remove('ok', 'warn', 'bad');
      if (pct >= 98 && pct <= 102) {
        overroundBox.classList.add('ok');
      } else if (pct >= 90 && pct <= 110) {
        overroundBox.classList.add('warn');
      } else {
        overroundBox.classList.add('bad');
      }
    } else {
      sumTotalEl.textContent = '—';
      overroundBox.classList.remove('ok', 'warn', 'bad');
    }
  }

  function attach() {
    qsa('.team input.american, .team input.decimal, .team input.fractional, .team input.probability')
      .forEach((el) => {
        el.addEventListener('input', handleInput);
        el.addEventListener('blur', handleInput);
      });
  }

  // Initialize
  attach();
  updateSummary();
})();
