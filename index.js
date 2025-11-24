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

  // --- Math derivation rendering ---
  function setMath(teamEl, kind, html) {
    if (!teamEl) return;
    const kinds = ["american", "decimal", "fractional"];
    kinds.forEach((k) => {
      const el = qs(`.math[data-math="${k}"]`, teamEl);
      if (!el) return;
      if (k === kind && html) {
        el.style.display = "block";
        el.innerHTML = html;
      } else {
        el.innerHTML = "";
        el.style.display = "none";
      }
    });
  }

  function pctStr(p) {
    return `${(p * 100).toFixed(1)}%`;
  }

  function buildAmericanMath(raw) {
    const a = parseAmerican(raw);
    if (!Number.isFinite(a)) return "";
    if (a > 0) {
      const d = 1 + a / 100;
      const p = 1 / d;
      return `
        <div><code>p = 1 / (1 + A/100)</code></div>
        <div><code>p = 1 / (1 + ${a}/100) = 1 / ${d.toFixed(2)}</code></div>
        <div><code>p = ${(1 / d).toFixed(4)} = ${pctStr(p)}</code></div>
      `;
    } else {
      const abs = Math.abs(a);
      const p = abs / (abs + 100);
      return `
        <div><code>p = 1 / (1 + 100/|A|) = |A| / (100 + |A|)</code></div>
        <div><code>p = ${abs} / (${100} + ${abs}) = ${abs} / ${abs + 100}</code></div>
        <div><code>p = ${(p).toFixed(4)} = ${pctStr(p)}</code></div>
      `;
    }
  }

  function buildDecimalMath(raw) {
    const d = parseDecimal(raw);
    if (!(d > 1)) return "";
    const p = 1 / d;
    return `
      <div><code>p = 1 / d</code></div>
      <div><code>p = 1 / ${d.toFixed(2)} = ${(1 / d).toFixed(4)}</code></div>
      <div><code>p = ${pctStr(p)}</code></div>
    `;
  }

  function parseFractionParts(str) {
    if (str == null) return null;
    const s = String(str).trim();
    const m = s.match(/^\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/);
    if (!m) return null;
    const num = Number(m[1]);
    const den = Number(m[2]);
    if (!(num > 0 && den > 0)) return null;
    return { num, den };
  }

  function buildFractionalMath(raw) {
    const parts = parseFractionParts(raw);
    if (!parts) return "";
    const { num, den } = parts;
    const p = den / (num + den);
    return `
      <div><code>p = 1 / (1 + n/d) = d / (n + d)</code></div>
      <div><code>p = ${den} / (${num} + ${den}) = ${den} / ${num + den}</code></div>
      <div><code>p = ${(p).toFixed(4)} = ${pctStr(p)}</code></div>
    `;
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
      // render math for source kinds
      if (kind === "american") {
        setMath(team, "american", buildAmericanMath(input.value));
      } else if (kind === "decimal") {
        setMath(team, "decimal", buildDecimalMath(input.value));
      } else if (kind === "fractional") {
        setMath(team, "fractional", buildFractionalMath(input.value));
      } else {
        // probability source; clear math blocks
        setMath(team, null, "");
      }
    } else {
      // invalid input; mark this field, don't change others
      setInvalid(input, true);
      // hide math for this kind (or all if probability)
      if (kind === "probability") {
        setMath(team, null, "");
      } else {
        setMath(team, kind, "");
      }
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
    const houseBox = qs('#houseEdge');
    const sumHouseEl = qs('#sumHouse');

    const pA = readTeamProbability(teamA);
    const pB = readTeamProbability(teamB);

    sumAEl.textContent = Number.isFinite(pA) ? `${(pA * 100).toFixed(2)}%` : '—';
    sumBEl.textContent = Number.isFinite(pB) ? `${(pB * 100).toFixed(2)}%` : '—';

    const total = (Number.isFinite(pA) ? pA : 0) + (Number.isFinite(pB) ? pB : 0);

    // Overround display (sum of implied probabilities)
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

    // House Edge (bookmaker margin) only when both teams are present
    if (Number.isFinite(pA) && Number.isFinite(pB)) {
      const overroundPct = total * 100; // e.g., 104.72
      const edgePct = Math.max(0, overroundPct - 100); // e.g., 4.72
      sumHouseEl.textContent = `${edgePct.toFixed(2)}%`;

      // Visual status thresholds for edge
      houseBox.classList.remove('ok', 'warn', 'bad');
      if (edgePct <= 2) {
        houseBox.classList.add('ok');
      } else if (edgePct <= 10) {
        houseBox.classList.add('warn');
      } else {
        houseBox.classList.add('bad');
      }
    } else {
      if (sumHouseEl) sumHouseEl.textContent = '—';
      if (houseBox) houseBox.classList.remove('ok', 'warn', 'bad');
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
