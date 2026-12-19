/**
 * Saigon Dating Stats — Application Controller & UI Renderer
 */

(function () {
  'use strict';

  const E = window.SaigonStatsEngine;
  const ShareCard = window.SaigonShareCard;
  const STORAGE_KEY = 'saigon_dating_stats_v1';

  // =========================================================================
  // 1. STATE MANAGEMENT (LƯU RIÊNG BỘ TIÊU CHUẨN CHO NAM & NỮ)
  // =========================================================================

  function createDefaultModeState(sex) {
    const presets = E.getPresets(sex);
    // Mặc định bắt đầu ở preset "Gu Gen Z Sài Gòn" để trải nghiệm ngay thú vị & thực tế
    const genz = presets.find((p) => p.id === 'genz') || presets[0];
    return deepClone(genz.state);
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  let appData = {
    targetSex: 'male',
    populationScope: 'new_hcmc',
    activePreset: { male: 'genz', female: 'genz' },
    modes: {
      male: createDefaultModeState('male'),
      female: createDefaultModeState('female')
    }
  };

  let undoStack = [];
  let lastResult = null;
  let currentShareFormat = 'story';
  let lastRenderedCanvas = null;
  let deferredInstallPrompt = null;
  let toastTimer = null;

  function loadSavedState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.modes && parsed.modes.male && parsed.modes.female) {
        appData = Object.assign(appData, parsed);
      }
    } catch (_) {
      // Ignore storage error in restricted mode
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
    } catch (_) {
      // Ignore
    }
  }

  function getActiveState() {
    const m = appData.modes[appData.targetSex];
    return Object.assign({}, m, {
      targetSex: appData.targetSex,
      populationScope: appData.populationScope
    });
  }

  function patchActiveMode(patch, clearPreset) {
    const sex = appData.targetSex;
    appData.modes[sex] = Object.assign({}, appData.modes[sex], patch);
    if (clearPreset !== false) {
      appData.activePreset[sex] = null;
    }
    saveState();
    renderAll();
  }

  // =========================================================================
  // 2. DOM REFERENCES
  // =========================================================================

  const $ = (id) => document.getElementById(id);

  const els = {
    metaThemeColor: $('metaThemeColor'),
    dualModeSwitch: $('dualModeSwitch'),
    btnModeMale: $('btnModeMale'),
    btnModeFemale: $('btnModeFemale'),
    btnPopNew: $('btnPopNew'),
    btnPopOld: $('btnPopOld'),
    btnResetFilters: $('btnResetFilters'),
    btnOpenMethod: $('btnOpenMethod'),
    btnInstallPwa: $('btnInstallPwa'),
    presetsGrid: $('presetsGrid'),

    // Section 1
    pillStep12: $('pillStep12'),
    valAgeRange: $('valAgeRange'),
    ageRangeFill: $('ageRangeFill'),
    inputAgeMin: $('inputAgeMin'),
    inputAgeMax: $('inputAgeMax'),
    helperAge: $('helperAge'),
    valSingleProb: $('valSingleProb'),
    singleModeGroup: $('singleModeGroup'),
    helperSingle: $('helperSingle'),
    valRegionShare: $('valRegionShare'),
    regionsGroup: $('regionsGroup'),
    valEduProb: $('valEduProb'),
    educationGrid: $('educationGrid'),

    // Section 2
    pillAppearance: $('pillAppearance'),
    valHeight: $('valHeight'),
    inputHeight: $('inputHeight'),
    heightScaleLabels: $('heightScaleLabels'),
    svgHeightChart: $('svgHeightChart'),
    heightChartMeta: $('heightChartMeta'),
    valBeauty: $('valBeauty'),
    beautyGrid: $('beautyGrid'),
    valBody: $('valBody'),
    bodyGrid: $('bodyGrid'),
    valGrooming: $('valGrooming'),
    groomingGrid: $('groomingGrid'),

    // Section 3
    pillFinance: $('pillFinance'),
    valIncome: $('valIncome'),
    inputIncome: $('inputIncome'),
    incomeQuickTicks: $('incomeQuickTicks'),
    svgIncomeChart: $('svgIncomeChart'),
    incomeChartMeta: $('incomeChartMeta'),
    valAssetsProb: $('valAssetsProb'),
    assetsGrid: $('assetsGrid'),

    // Section 4 & 5
    pillLifestyle: $('pillLifestyle'),
    lifestyleGrid: $('lifestyleGrid'),
    pillChemistry: $('pillChemistry'),
    valChemistry: $('valChemistry'),
    inputChemistry: $('inputChemistry'),
    chemQuickTicks: $('chemQuickTicks'),

    // Results
    resultsDashboard: $('resultsDashboard'),
    heroKicker: $('heroKicker'),
    heroCount: $('heroCount'),
    kpiTargetLabel: $('kpiTargetLabel'),
    kpiPctTarget: $('kpiPctTarget'),
    kpiOneInX: $('kpiOneInX'),
    kpiPreChem: $('kpiPreChem'),
    btnOpenShare: $('btnOpenShare'),
    btnCopySummary: $('btnCopySummary'),

    // Delulu
    deluluArcPath: $('deluluArcPath'),
    deluluNeedle: $('deluluNeedle'),
    deluluScore: $('deluluScore'),
    deluluTierBadge: $('deluluTierBadge'),
    deluluComment: $('deluluComment'),

    // Funnel & Relax
    funnelList: $('funnelList'),
    relaxList: $('relaxList'),
    btnUndoRelax: $('btnUndoRelax'),

    // Mobile sticky bar
    stickyCount: $('stickyCount'),
    stickyDelulu: $('stickyDelulu'),
    btnJumpResults: $('btnJumpResults'),

    // Modals & Toast
    shareModal: $('shareModal'),
    btnFmtStory: $('btnFmtStory'),
    btnFmtFeed: $('btnFmtFeed'),
    sharePreviewImg: $('sharePreviewImg'),
    btnDownloadCard: $('btnDownloadCard'),
    btnNativeShare: $('btnNativeShare'),
    methodModal: $('methodModal'),
    toast: $('toast')
  };

  // =========================================================================
  // 3. TOAST & MODAL HELPERS
  // =========================================================================

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2600);
  }

  function openModal(modalEl) {
    modalEl.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(modalEl) {
    modalEl.classList.add('hidden');
    document.body.style.overflow = '';
  }

  // =========================================================================
  // 4. MINI SCIENTIFIC DISTRIBUTION CHARTS (SVG)
  // =========================================================================

  function renderHeightGaussianSVG(state, diag) {
    const sex = state.targetSex;
    const hp = E.HEIGHT_PARAMS[sex];
    const mu = diag.avgMeanHeight;
    const sd = diag.heightSD;
    const hMin = state.minHeight;

    const minX = hp.minSlider - 4;
    const maxX = hp.maxSlider + 4;
    const W = 360;
    const H = 80;
    const baseY = 68;
    const peakH = 54;
    const maxPdf = E.normalPDF(0) / sd;

    const toSvgX = (cm) => ((cm - minX) / (maxX - minX)) * W;
    const toSvgY = (cm) => {
      const pdf = E.normalPDF((cm - mu) / sd) / sd;
      return baseY - (pdf / maxPdf) * peakH;
    };

    const samples = 72;
    let fullPath = '';
    let shadePath = '';
    const cutX = toSvgX(hMin);
    const effCut = hMin <= hp.minSlider ? minX : hMin;

    for (let i = 0; i <= samples; i++) {
      const cm = minX + ((maxX - minX) * i) / samples;
      const x = toSvgX(cm);
      const y = toSvgY(cm);
      fullPath += (i === 0 ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`);
    }

    // Vùng thỏa mãn [effCut, maxX]
    const shadeSteps = 44;
    shadePath = `M ${toSvgX(effCut).toFixed(1)} ${baseY}`;
    for (let i = 0; i <= shadeSteps; i++) {
      const cm = effCut + ((maxX - effCut) * i) / shadeSteps;
      shadePath += ` L ${toSvgX(cm).toFixed(1)} ${toSvgY(cm).toFixed(1)}`;
    }
    shadePath += ` L ${W} ${baseY} Z`;

    const muX = toSvgX(mu);
    const cutY = toSvgY(hMin);
    const accent1 = sex === 'male' ? '#38bdf8' : '#fb7185';
    const accent2 = sex === 'male' ? '#8b5cf6' : '#c084fc';

    els.svgHeightChart.innerHTML = `
      <defs>
        <linearGradient id="hShadeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${accent1}" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="${accent2}" stop-opacity="0.22"/>
        </linearGradient>
      </defs>
      <line x1="0" y1="${baseY}" x2="${W}" y2="${baseY}" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
      <path d="${shadePath}" fill="url(#hShadeGrad)"/>
      <path d="${fullPath}" fill="none" stroke="${accent1}" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="${muX.toFixed(1)}" y1="12" x2="${muX.toFixed(1)}" y2="${baseY}" stroke="rgba(255,255,255,0.34)" stroke-width="1.2" stroke-dasharray="3 3"/>
      <text x="${muX.toFixed(1)}" y="10" text-anchor="middle" fill="rgba(203,213,225,0.8)" font-size="9.5" font-weight="600">μ=${mu.toFixed(1)}cm</text>
      ${
        hMin > hp.minSlider
          ? `<line x1="${cutX.toFixed(1)}" y1="${cutY.toFixed(1)}" x2="${cutX.toFixed(1)}" y2="${baseY}" stroke="#ffffff" stroke-width="1.8"/>
             <circle cx="${cutX.toFixed(1)}" cy="${cutY.toFixed(1)}" r="3.6" fill="#ffffff" stroke="${accent1}" stroke-width="2"/>`
          : ''
      }
    `;

    const zStr = diag.heightZ >= 0 ? `+${diag.heightZ.toFixed(2)}σ` : `${diag.heightZ.toFixed(2)}σ`;
    els.heightChartMeta.innerHTML = `
      <span>TB nhóm tuổi này: <strong>${mu.toFixed(1)} cm</strong> (σ = ${sd} cm)</span>
      <span>${
        hMin <= hp.minSlider
          ? '<strong>100%</strong> (Bất kỳ)'
          : `Đạt chuẩn: <strong>${E.formatPercent(diag.avgHeightProb * 100)}</strong> (z = ${zStr})`
      }</span>
    `;
  }

  function renderIncomeLogNormalSVG(state, diag) {
    const sex = state.targetSex;
    const median = diag.avgCondIncomeMedian;
    const sigma = diag.incomeSigma;
    const alpha = diag.paretoAlpha;
    const yMin = state.minIncome;

    const maxPlot = Math.max(85, Math.min(165, yMin + 35));
    const W = 360;
    const H = 80;
    const baseY = 68;
    const peakH = 54;

    const samples = 80;
    const pts = [];
    let maxPdf = 1e-6;
    for (let i = 0; i <= samples; i++) {
      const yVal = 0.5 + ((maxPlot - 0.5) * i) / samples;
      const pdf = E.logNormalParetoPDF(yVal, median, sigma, alpha);
      if (pdf > maxPdf) maxPdf = pdf;
      pts.push({ yVal, pdf });
    }

    const toSvgX = (val) => (Math.min(val, maxPlot) / maxPlot) * W;
    const toSvgY = (pdf) => baseY - (pdf / maxPdf) * peakH;

    let fullPath = `M 0 ${baseY}`;
    pts.forEach((p) => {
      fullPath += ` L ${toSvgX(p.yVal).toFixed(1)} ${toSvgY(p.pdf).toFixed(1)}`;
    });

    const effCut = Math.min(yMin, maxPlot);
    let shadePath = `M ${toSvgX(effCut).toFixed(1)} ${baseY}`;
    const cutPdf = E.logNormalParetoPDF(Math.max(0.5, effCut), median, sigma, alpha);
    shadePath += ` L ${toSvgX(effCut).toFixed(1)} ${toSvgY(cutPdf).toFixed(1)}`;
    pts.forEach((p) => {
      if (p.yVal >= effCut) {
        shadePath += ` L ${toSvgX(p.yVal).toFixed(1)} ${toSvgY(p.pdf).toFixed(1)}`;
      }
    });
    shadePath += ` L ${W} ${baseY} Z`;

    const medX = toSvgX(median);
    const cutX = toSvgX(effCut);
    const cutY = toSvgY(cutPdf);
    const accent1 = sex === 'male' ? '#38bdf8' : '#fb7185';
    const accent2 = sex === 'male' ? '#8b5cf6' : '#c084fc';

    els.svgIncomeChart.innerHTML = `
      <defs>
        <linearGradient id="incShadeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${accent1}" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="${accent2}" stop-opacity="0.22"/>
        </linearGradient>
      </defs>
      <line x1="0" y1="${baseY}" x2="${W}" y2="${baseY}" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
      <path d="${shadePath}" fill="url(#incShadeGrad)"/>
      <path d="${fullPath}" fill="none" stroke="${accent1}" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="${medX.toFixed(1)}" y1="12" x2="${medX.toFixed(1)}" y2="${baseY}" stroke="rgba(255,255,255,0.34)" stroke-width="1.2" stroke-dasharray="3 3"/>
      <text x="${Math.max(46, Math.min(W - 46, medX)).toFixed(1)}" y="10" text-anchor="middle" fill="rgba(203,213,225,0.8)" font-size="9.5" font-weight="600">Trung vị có ĐK: ${median.toFixed(1)}tr</text>
      ${
        yMin > 0
          ? `<line x1="${cutX.toFixed(1)}" y1="${cutY.toFixed(1)}" x2="${cutX.toFixed(1)}" y2="${baseY}" stroke="#ffffff" stroke-width="1.8"/>
             <circle cx="${cutX.toFixed(1)}" cy="${cutY.toFixed(1)}" r="3.6" fill="#ffffff" stroke="${accent1}" stroke-width="2"/>`
          : ''
      }
    `;

    els.incomeChartMeta.innerHTML = `
      <span>Trung vị (theo tuổi &amp; học vấn): <strong>${median.toFixed(1)} tr/tháng</strong></span>
      <span>${
        yMin <= 0
          ? '<strong>100%</strong> (Không giới hạn)'
          : `Đạt mức ≥${yMin}tr: <strong>${E.formatPercent(diag.avgIncomeProb * 100)}</strong>`
      }</span>
    `;
  }

  // =========================================================================
  // 5. FULL UI RENDERING
  // =========================================================================

  function renderThemeAndHeader(state) {
    const isMale = state.targetSex === 'male';
    document.documentElement.setAttribute('data-theme', state.targetSex);
    els.metaThemeColor.setAttribute('content', isMale ? '#0b1024' : '#1b081a');

    els.dualModeSwitch.setAttribute('data-mode', state.targetSex);
    els.btnModeMale.classList.toggle('active', isMale);
    els.btnModeFemale.classList.toggle('active', !isMale);
    els.btnModeMale.setAttribute('aria-selected', String(isMale));
    els.btnModeFemale.setAttribute('aria-selected', String(!isMale));

    els.btnPopNew.classList.toggle('active', state.populationScope === 'new_hcmc');
    els.btnPopOld.classList.toggle('active', state.populationScope === 'old_saigon');
  }

  function renderPresets(state) {
    const presets = E.getPresets(state.targetSex);
    const activeId = appData.activePreset[state.targetSex];
    els.presetsGrid.innerHTML = presets
      .map(
        (p) => `
      <button type="button" class="preset-card ${activeId === p.id ? 'active' : ''}" data-preset="${p.id}">
        <div class="preset-head">
          <span class="preset-name"><span>${p.icon}</span> ${p.name}</span>
          <span class="preset-badge">${p.badge}</span>
        </div>
        <span class="preset-desc">${p.desc}</span>
      </button>
    `
      )
      .join('');
  }

  function renderDemographicsAndEdu(state, result) {
    const pop = E.POPULATIONS[state.populationScope];
    const diag = result.diagnostics;

    // Age slider
    els.inputAgeMin.value = state.ageMin;
    els.inputAgeMax.value = state.ageMax;
    const minP = ((state.ageMin - 18) / (60 - 18)) * 100;
    const maxP = ((state.ageMax - 18) / (60 - 18)) * 100;
    els.ageRangeFill.style.left = `${minP}%`;
    els.ageRangeFill.style.width = `${Math.max(2, maxP - minP)}%`;
    els.valAgeRange.textContent = `${state.ageMin} – ${state.ageMax} tuổi`;
    els.helperAge.textContent = `Chiếm ~${E.formatPercent(diag.ageShare * 100)} tổng ${state.targetSex === 'male' ? 'nam giới' : 'nữ giới'} tại ${pop.shortName} (nhóm 15–64t chiếm 74,2% dân số TP.HCM).`;

    // Single modes
    els.valSingleProb.textContent = `~${E.formatPercent(diag.avgSingleProb * 100)} còn độc thân`;
    els.singleModeGroup.innerHTML = E.SINGLE_MODES.map(
      (m) => `
      <button type="button" class="chip-btn ${state.singleMode === m.id ? 'active' : ''}" data-single="${m.id}">
        ${m.label}
      </button>
    `
    ).join('');
    const currentSingle = E.SINGLE_MODES.find((m) => m.id === state.singleMode);
    const medAge = pop.marriageMedianAge[state.targetSex];
    els.helperSingle.textContent = `${currentSingle ? currentSingle.desc : ''} · Tuổi kết hôn TB lần đầu tại ${pop.shortName}: ${medAge.toFixed(1).replace('.', ',')} tuổi.`;

    // Regions
    els.valRegionShare.textContent = `${Math.round(diag.regionShare * 100)}% dân số`;
    const isAllRegions = !state.regions || state.regions.includes('all') || state.regions.length === 0;
    let regionHtml = `<button type="button" class="chip-btn ${isAllRegions ? 'active' : ''}" data-region="all">Tất cả ${pop.shortName} <span class="chip-sub mono-num">100%</span></button>`;
    regionHtml += pop.regions
      .map((r) => {
        const active = !isAllRegions && state.regions.includes(r.id);
        return `
        <button type="button" class="chip-btn ${active ? 'active' : ''}" data-region="${r.id}" title="${r.desc}">
          ${r.name} <span class="chip-sub mono-num">${Math.round(r.share * 100)}%</span>
        </button>`;
      })
      .join('');
    els.regionsGroup.innerHTML = regionHtml;

    // Education 6 tiers
    els.valEduProb.textContent =
      state.education === 0 ? '100% (Bất kỳ)' : `~${E.formatPercent(diag.avgEduProb * 100)} đạt mốc`;
    els.educationGrid.innerHTML = E.EDUCATION_LEVELS.map((ed) => {
      const approxPct = Math.min(100, ed.baseProb * pop.eduFactor * 100);
      return `
      <button type="button" class="tier-btn ${state.education === ed.id ? 'active' : ''}" data-edu="${ed.id}">
        <div class="tier-top">
          <span class="tier-name">${ed.label}</span>
          <span class="tier-pct mono-num">${ed.id === 0 ? '100%' : '~' + E.formatPercent(approxPct)}</span>
        </div>
        <span class="tier-desc">${ed.desc}</span>
      </button>`;
    }).join('');

    // Step 1-3 summary pill
    const step3 = result.funnel[2];
    els.pillStep12.textContent = `Còn ${E.formatPeopleCount(step3.count)}`;
  }

  function renderAppearance(state, result) {
    const sex = state.targetSex;
    const hp = E.HEIGHT_PARAMS[sex];
    const diag = result.diagnostics;

    // Height slider bounds per sex
    els.inputHeight.min = hp.minSlider;
    els.inputHeight.max = hp.maxSlider;
    els.inputHeight.value = state.minHeight;
    els.valHeight.textContent =
      state.minHeight <= hp.minSlider ? 'Bất kỳ chiều cao' : `≥ ${state.minHeight} cm`;

    const span = hp.maxSlider - hp.minSlider;
    const marks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(hp.minSlider + span * t));
    els.heightScaleLabels.innerHTML = marks.map((m) => `<span>${m}cm</span>`).join('');
    renderHeightGaussianSVG(state, diag);

    // Beauty 6 levels
    const beauties = E.BEAUTY_LEVELS[sex];
    const curBeauty = beauties[state.beauty];
    els.valBeauty.textContent = `${curBeauty.short} (${E.formatPercent(curBeauty.prob * 100)})`;
    els.beautyGrid.innerHTML = beauties
      .map(
        (b) => `
      <button type="button" class="tier-btn ${state.beauty === b.id ? 'active' : ''}" data-beauty="${b.id}">
        <div class="tier-top">
          <span class="tier-name">${b.label}</span>
          <span class="tier-pct mono-num">${E.formatPercent(b.prob * 100)}</span>
        </div>
        <span class="tier-desc">${b.desc}</span>
      </button>
    `
      )
      .join('');

    // Body 6 visual cards
    const bodies = E.BODY_LEVELS[sex];
    const curBody = bodies[state.body];
    els.valBody.textContent = `${curBody.short} (${curBody.pctText})`;
    els.bodyGrid.innerHTML = bodies
      .map(
        (b) => `
      <button type="button" class="visual-card ${state.body === b.id ? 'active' : ''}" data-body="${b.id}">
        <div class="visual-card-top">
          <span class="visual-icon">${b.icon}</span>
          <span class="visual-pct-badge mono-num">${b.pctText}</span>
        </div>
        <span class="visual-title">${b.label}</span>
        <span class="visual-desc">${b.desc}</span>
      </button>
    `
      )
      .join('');

    // Grooming 6 visual cards
    const groomings = E.GROOMING_LEVELS[sex];
    const curGroom = groomings[state.grooming];
    els.valGrooming.textContent = `${curGroom.short} (${curGroom.pctText})`;
    els.groomingGrid.innerHTML = groomings
      .map(
        (g) => `
      <button type="button" class="visual-card ${state.grooming === g.id ? 'active' : ''}" data-groom="${g.id}">
        <div class="visual-card-top">
          <span class="visual-icon">${g.icon}</span>
          <span class="visual-pct-badge mono-num">${g.pctText}</span>
        </div>
        <span class="visual-title">${g.label}</span>
        <span class="visual-desc">${g.desc}</span>
      </button>
    `
      )
      .join('');

    const step4 = result.funnel[3];
    els.pillAppearance.textContent = `Giữ ${E.formatPercent(step4.stepRetention)}`;
  }

  function renderFinance(state, result) {
    const diag = result.diagnostics;
    els.inputIncome.value = state.minIncome;
    els.valIncome.textContent =
      state.minIncome <= 0 ? 'Bất kỳ thu nhập' : `≥ ${state.minIncome} triệu/tháng`;

    els.incomeQuickTicks.querySelectorAll('.tick-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.inc) === state.minIncome);
    });

    renderIncomeLogNormalSVG(state, diag);

    // Assets checkboxes with conditional probability readout
    const avgAge = (state.ageMin + state.ageMax) / 2;
    const expInc = Math.max(diag.avgCondIncomeMedian * 1.25, state.minIncome * 1.32);
    const activeSet = new Set(state.assets || []);
    els.valAssetsProb.textContent =
      activeSet.size === 0 ? 'Không lọc' : `~${E.formatPercent(diag.avgAssetProb * 100)} thỏa mãn`;

    els.assetsGrid.innerHTML = E.ASSETS_CONFIG.map((a) => {
      const checked = activeSet.has(a.id);
      const condP = a.probFn(state.targetSex, avgAge, expInc, state.education);
      return `
      <div class="check-card ${checked ? 'checked' : ''}" data-asset="${a.id}" role="checkbox" aria-checked="${checked}" tabindex="0">
        <div class="check-left">
          <div class="check-box">${checked ? '✓' : ''}</div>
          <div class="check-text-wrap">
            <span class="check-label">${a.label}</span>
            <span class="check-source">${a.source}</span>
          </div>
        </div>
        <span class="check-prob mono-num">~${Math.round(condP * 100)}%</span>
      </div>`;
    }).join('');

    const step5 = result.funnel[4];
    els.pillFinance.textContent = `Giữ ${E.formatPercent(step5.stepRetention)}`;
  }

  function renderLifestyleAndChemistry(state, result) {
    const activeSet = new Set(state.lifestyle || []);
    const perItem = result.diagnostics.lifestylePerItem;

    els.lifestyleGrid.innerHTML = E.LIFESTYLE_CONFIG.map((l) => {
      const checked = activeSet.has(l.id);
      const effProb = checked && perItem[l.id] !== undefined ? perItem[l.id] : l.baseProb[state.targetSex];
      return `
      <div class="check-card ${checked ? 'checked' : ''}" data-lifestyle="${l.id}" role="checkbox" aria-checked="${checked}" tabindex="0">
        <div class="check-left">
          <div class="check-box">${checked ? '✓' : ''}</div>
          <div class="check-text-wrap">
            <span class="check-label">${l.label}</span>
            <span class="check-source">${l.source}</span>
          </div>
        </div>
        <span class="check-prob mono-num">~${Math.round(effProb * 100)}%</span>
      </div>`;
    }).join('');

    const step6 = result.funnel[5];
    els.pillLifestyle.textContent =
      activeSet.size === 0 ? '100%' : `Giữ ${E.formatPercent(step6.stepRetention)}`;

    // Chemistry
    els.inputChemistry.value = state.chemistry;
    els.valChemistry.textContent = `${state.chemistry}%`;
    els.pillChemistry.textContent = `${state.chemistry}%`;
    els.chemQuickTicks.querySelectorAll('.tick-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.chem) === state.chemistry);
    });
  }

  function renderResultsDashboard(state, result) {
    const isMale = state.targetSex === 'male';
    const pop = E.POPULATIONS[state.populationScope];

    // Hero KPI
    els.heroKicker.textContent = `SỐ ${isMale ? 'BẠN TRAI' : 'BẠN GÁI'} ĐẠT CHUẨN & HỢP TẦN SỐ TẠI ${pop.shortName.toUpperCase()}`;
    els.heroCount.textContent = E.formatPeopleExact(result.finalCount);
    els.kpiTargetLabel.textContent = `% Tổng ${isMale ? 'nam giới' : 'nữ giới'}`;
    els.kpiPctTarget.textContent = E.formatPercent(result.finalPctOfTarget);
    els.kpiOneInX.textContent = E.formatOneInX(result.oneInX);
    els.kpiPreChem.textContent = `${E.formatPeopleCount(result.preChemistryCount)} người`;

    // Mobile Sticky Summary
    els.stickyCount.textContent = `${E.formatPeopleExact(result.finalCount)} người`;
    els.stickyDelulu.textContent = `${result.delulu.emoji} ${result.delulu.label} (${result.delulu.score}/100)`;

    // Delulu Gauge SVG
    const d = result.delulu;
    const totalArc = 276.46;
    const offset = totalArc * (1 - d.score / 100);
    els.deluluArcPath.style.strokeDashoffset = offset.toFixed(1);
    const angle = -90 + (d.score / 100) * 180;
    els.deluluNeedle.setAttribute('transform', `rotate(${angle.toFixed(1)} 110 108)`);
    els.deluluScore.textContent = `${d.score}/100`;
    els.deluluScore.style.color = d.color;
    els.deluluTierBadge.innerHTML = `<span>${d.emoji}</span> <span>${d.label}</span>`;
    els.deluluTierBadge.style.borderColor = d.color;
    els.deluluTierBadge.style.color = d.color;
    els.deluluComment.textContent = d.comment;

    // 7-Step Funnel
    els.funnelList.innerHTML = result.funnel
      .map((step, idx) => {
        const isFinal = idx === result.funnel.length - 1;
        const pct = Math.max(0, Math.min(100, step.pctOfTarget));
        // Thanh hiển thị dùng scale lũy thừa nhẹ 0.36 để các bước cuối nhỏ (<0.5%) vẫn trực quan đẹp mắt
        const visualW = pct <= 0 ? 0 : Math.max(3, Math.min(100, Math.pow(pct / 100, 0.36) * 100));
        return `
        <div class="funnel-row ${isFinal ? 'is-final' : ''}">
          <div class="funnel-row-head">
            <span class="funnel-step-name">
              <span class="funnel-num-pill mono-num">${step.step}</span>
              ${step.label}
            </span>
            <span class="funnel-metrics mono-num">
              <span class="funnel-count">${E.formatPeopleCount(step.count)}</span>
              <span class="funnel-pct">(${E.formatPercent(step.pctOfTarget)})</span>
            </span>
          </div>
          <div class="funnel-track">
            <div class="funnel-bar" style="width: ${visualW.toFixed(1)}%"></div>
          </div>
          <div class="funnel-detail">
            <span>${step.detail}</span>
            <span class="mono-num">Qua bước này: ${E.formatPercent(step.stepRetention)}</span>
          </div>
        </div>`;
      })
      .join('');

    // Smart Relax Top 3
    const suggestions = E.computeSmartRelaxations(state, result);
    els.btnUndoRelax.classList.toggle('hidden', undoStack.length === 0);

    if (suggestions.length === 0) {
      els.relaxList.innerHTML = `
        <div class="relax-empty">
          🎉 Bộ tiêu chuẩn của bạn đã rất thoáng và thực tế rồi! Không có tiêu chí nào đang cắt giảm quá gắt.
        </div>`;
    } else {
      els.relaxList.innerHTML = suggestions
        .map((s, i) => {
          const multStr = s.ratio >= 10 ? `×${s.ratio.toFixed(0)}` : `×${s.ratio.toFixed(1).replace('.', ',')}`;
          return `
          <div class="relax-item">
            <div class="relax-info">
              <span class="relax-rank">Top ${i + 1} tiêu chí cắt gắt nhất · ${s.title}</span>
              <div class="relax-title">${s.actionDesc}</div>
              <div class="relax-impact mono-num">
                +${E.formatPeopleCount(s.gain)} người (${multStr} lần → ${E.formatPeopleExact(s.newCount)} người)
              </div>
            </div>
            <button type="button" class="relax-apply-btn" data-relax-idx="${i}">
              Áp dụng thử
            </button>
          </div>`;
        })
        .join('');

      // Store suggestions for 1-tap apply
      els.relaxList._suggestions = suggestions;
    }
  }

  function renderAll() {
    const state = getActiveState();
    const result = E.evaluateModel(state);
    lastResult = result;

    renderThemeAndHeader(state);
    renderPresets(state);
    renderDemographicsAndEdu(state, result);
    renderAppearance(state, result);
    renderFinance(state, result);
    renderLifestyleAndChemistry(state, result);
    renderResultsDashboard(state, result);
  }

  // =========================================================================
  // 6. SHARE CARD MODAL & COPY SUMMARY
  // =========================================================================

  function updateSharePreview() {
    const state = getActiveState();
    const canvas = ShareCard.renderShareCardCanvas(state, lastResult, currentShareFormat);
    lastRenderedCanvas = canvas;
    els.sharePreviewImg.src = canvas.toDataURL('image/png');
    els.btnFmtStory.classList.toggle('active', currentShareFormat === 'story');
    els.btnFmtFeed.classList.toggle('active', currentShareFormat === 'feed');
  }

  function downloadShareCard() {
    if (!lastRenderedCanvas) updateSharePreview();
    const link = document.createElement('a');
    const modeTag = appData.targetSex === 'male' ? 'ban-trai' : 'ban-gai';
    link.download = `saigon-gu-${modeTag}-${currentShareFormat}.png`;
    link.href = lastRenderedCanvas.toDataURL('image/png');
    link.click();
    showToast('Đã tải ảnh Share Card PNG thành công!');
  }

  async function nativeShareCard() {
    if (!lastRenderedCanvas) updateSharePreview();
    try {
      const blob = await new Promise((resolve) => lastRenderedCanvas.toBlob(resolve, 'image/png'));
      const file = new File([blob], 'saigon-dating-stats.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Tiêu Chuẩn Chọn Người Yêu — Sài Gòn Edition',
          text: `Cả ${E.POPULATIONS[appData.populationScope].shortName} có khoảng ${E.formatPeopleExact(lastResult.finalCount)} người đạt chuẩn của mình (${lastResult.delulu.label} ${lastResult.delulu.score}/100)!`,
          files: [file]
        });
        return;
      }
      // Fallback: tải ảnh xuống
      downloadShareCard();
    } catch (err) {
      if (err && err.name !== 'AbortError') {
        downloadShareCard();
      }
    }
  }

  async function copyTextSummary() {
    const state = getActiveState();
    const pop = E.POPULATIONS[state.populationScope];
    const isMale = state.targetSex === 'male';
    const text = [
      `📊 TIÊU CHUẨN CHỌN ${isMale ? 'BẠN TRAI' : 'BẠN GÁI'} — SÀI GÒN EDITION`,
      `📍 Quy mô: ${pop.name} (${(pop.total / 1e6).toFixed(2).replace('.', ',')} triệu dân)`,
      `💘 Kết quả: Khoảng ${E.formatPeopleExact(lastResult.finalCount)} người (${E.formatPercent(lastResult.finalPctOfTarget)} · ${E.formatOneInX(lastResult.oneInX)})`,
      `🦄 Delulu Meter: ${lastResult.delulu.score}/100 — ${lastResult.delulu.emoji} ${lastResult.delulu.label}`,
      `✨ Tiêu chí chính: ${state.ageMin}–${state.ageMax}t | Cao ≥${state.minHeight}cm | ${E.EDUCATION_LEVELS[state.education].short} | Thu nhập ≥${state.minIncome}tr | Hợp tần số ${state.chemistry}%`
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast('Đã chép kết quả vào clipboard!');
    } catch (_) {
      showToast('Không thể truy cập clipboard — hãy dùng nút Lưu ảnh nhé!');
    }
  }

  // =========================================================================
  // 7. EVENT LISTENERS
  // =========================================================================

  function bindEvents() {
    // Dual Mode toggle
    [els.btnModeMale, els.btnModeFemale].forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.mode;
        if (appData.targetSex === nextMode) return;
        appData.targetSex = nextMode;
        undoStack = [];
        saveState();
        renderAll();
        showToast(nextMode === 'male' ? 'Đã chuyển sang chế độ Tìm Bạn Trai (Nam)' : 'Đã chuyển sang chế độ Tìm Bạn Gái (Nữ)');
      });
    });

    // Population scope toggle
    [els.btnPopNew, els.btnPopOld].forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPop = btn.dataset.pop;
        if (appData.populationScope === nextPop) return;
        appData.populationScope = nextPop;
        // Làm sạch các vùng không tồn tại ở Sài Gòn cũ (Bình Dương, BR-VT)
        const validIds = new Set(E.POPULATIONS[nextPop].regions.map((r) => r.id));
        ['male', 'female'].forEach((sx) => {
          const curRegs = appData.modes[sx].regions || ['all'];
          if (!curRegs.includes('all')) {
            const filtered = curRegs.filter((id) => validIds.has(id));
            appData.modes[sx].regions = filtered.length > 0 ? filtered : ['all'];
          }
        });
        saveState();
        renderAll();
      });
    });

    // Presets
    els.presetsGrid.addEventListener('click', (e) => {
      const card = e.target.closest('.preset-card');
      if (!card) return;
      const presetId = card.dataset.preset;
      const preset = E.getPresets(appData.targetSex).find((p) => p.id === presetId);
      if (!preset) return;
      undoStack = [];
      appData.modes[appData.targetSex] = deepClone(preset.state);
      appData.activePreset[appData.targetSex] = presetId;
      saveState();
      renderAll();
      showToast(`Đã áp dụng hồ sơ mẫu: ${preset.name}`);
    });

    // Reset default
    els.btnResetFilters.addEventListener('click', () => {
      undoStack = [];
      appData.modes[appData.targetSex] = createDefaultModeState(appData.targetSex);
      appData.activePreset[appData.targetSex] = 'genz';
      saveState();
      renderAll();
      showToast('Đã đặt lại bộ lọc mặc định');
    });

    // Dual Age Sliders
    els.inputAgeMin.addEventListener('input', () => {
      let minV = Number(els.inputAgeMin.value);
      let maxV = appData.modes[appData.targetSex].ageMax;
      if (minV > maxV) {
        minV = maxV;
        els.inputAgeMin.value = minV;
      }
      els.inputAgeMin.style.zIndex = 5;
      els.inputAgeMax.style.zIndex = 4;
      patchActiveMode({ ageMin: minV });
    });

    els.inputAgeMax.addEventListener('input', () => {
      let maxV = Number(els.inputAgeMax.value);
      let minV = appData.modes[appData.targetSex].ageMin;
      if (maxV < minV) {
        maxV = minV;
        els.inputAgeMax.value = maxV;
      }
      els.inputAgeMax.style.zIndex = 5;
      els.inputAgeMin.style.zIndex = 4;
      patchActiveMode({ ageMax: maxV });
    });

    // Single mode
    els.singleModeGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-single]');
      if (!btn) return;
      patchActiveMode({ singleMode: btn.dataset.single });
    });

    // Multi-select Regions
    els.regionsGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-region]');
      if (!btn) return;
      const rid = btn.dataset.region;
      if (rid === 'all') {
        patchActiveMode({ regions: ['all'] });
        return;
      }
      const cur = appData.modes[appData.targetSex].regions || ['all'];
      let next;
      if (cur.includes('all')) {
        next = [rid];
      } else if (cur.includes(rid)) {
        next = cur.filter((x) => x !== rid);
        if (next.length === 0) next = ['all'];
      } else {
        next = cur.concat([rid]);
      }
      const allRegionCount = E.POPULATIONS[appData.populationScope].regions.length;
      if (next.length >= allRegionCount) next = ['all'];
      patchActiveMode({ regions: next });
    });

    // Education
    els.educationGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-edu]');
      if (!btn) return;
      patchActiveMode({ education: Number(btn.dataset.edu) });
    });

    // Height
    els.inputHeight.addEventListener('input', () => {
      patchActiveMode({ minHeight: Number(els.inputHeight.value) });
    });

    // Beauty
    els.beautyGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-beauty]');
      if (!btn) return;
      patchActiveMode({ beauty: Number(btn.dataset.beauty) });
    });

    // Body
    els.bodyGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-body]');
      if (!btn) return;
      patchActiveMode({ body: Number(btn.dataset.body) });
    });

    // Grooming
    els.groomingGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-groom]');
      if (!btn) return;
      patchActiveMode({ grooming: Number(btn.dataset.groom) });
    });

    // Income slider + quick ticks
    els.inputIncome.addEventListener('input', () => {
      patchActiveMode({ minIncome: Number(els.inputIncome.value) });
    });
    els.incomeQuickTicks.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-inc]');
      if (!btn) return;
      patchActiveMode({ minIncome: Number(btn.dataset.inc) });
    });

    // Assets checkbox toggle (click & keyboard)
    function toggleArrayItem(key, val) {
      const cur = appData.modes[appData.targetSex][key] || [];
      const next = cur.includes(val) ? cur.filter((x) => x !== val) : cur.concat([val]);
      patchActiveMode({ [key]: next });
    }

    els.assetsGrid.addEventListener('click', (e) => {
      const card = e.target.closest('[data-asset]');
      if (!card) return;
      toggleArrayItem('assets', card.dataset.asset);
    });
    els.assetsGrid.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('[data-asset]');
      if (!card) return;
      e.preventDefault();
      toggleArrayItem('assets', card.dataset.asset);
    });

    // Lifestyle checkbox toggle
    els.lifestyleGrid.addEventListener('click', (e) => {
      const card = e.target.closest('[data-lifestyle]');
      if (!card) return;
      toggleArrayItem('lifestyle', card.dataset.lifestyle);
    });
    els.lifestyleGrid.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('[data-lifestyle]');
      if (!card) return;
      e.preventDefault();
      toggleArrayItem('lifestyle', card.dataset.lifestyle);
    });

    // Chemistry slider + quick ticks
    els.inputChemistry.addEventListener('input', () => {
      patchActiveMode({ chemistry: Number(els.inputChemistry.value) });
    });
    els.chemQuickTicks.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-chem]');
      if (!btn) return;
      patchActiveMode({ chemistry: Number(btn.dataset.chem) });
    });

    // Smart Relax 1-tap apply + Undo
    els.relaxList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-relax-idx]');
      if (!btn) return;
      const suggestions = els.relaxList._suggestions || [];
      const chosen = suggestions[Number(btn.dataset.relaxIdx)];
      if (!chosen) return;
      undoStack.push(deepClone(appData.modes[appData.targetSex]));
      patchActiveMode(chosen.patch);
      showToast(`Đã nới: ${chosen.actionDesc}`);
    });

    els.btnUndoRelax.addEventListener('click', () => {
      if (undoStack.length === 0) return;
      appData.modes[appData.targetSex] = undoStack.pop();
      appData.activePreset[appData.targetSex] = null;
      saveState();
      renderAll();
      showToast('Đã hoàn tác bước nới tiêu chuẩn!');
    });

    // Mobile Sticky Jump
    els.btnJumpResults.addEventListener('click', () => {
      els.resultsDashboard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // Share Card Modal
    els.btnOpenShare.addEventListener('click', () => {
      updateSharePreview();
      openModal(els.shareModal);
    });
    [els.btnFmtStory, els.btnFmtFeed].forEach((btn) => {
      btn.addEventListener('click', () => {
        currentShareFormat = btn.dataset.format;
        updateSharePreview();
      });
    });
    els.btnDownloadCard.addEventListener('click', downloadShareCard);
    els.btnNativeShare.addEventListener('click', nativeShareCard);
    els.btnCopySummary.addEventListener('click', copyTextSummary);

    // Methodology Modal
    els.btnOpenMethod.addEventListener('click', () => openModal(els.methodModal));

    // Close Modals
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = $(btn.dataset.closeModal);
        if (target) closeModal(target);
      });
    });
    [els.shareModal, els.methodModal].forEach((modal) => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal(modal);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal(els.shareModal);
        closeModal(els.methodModal);
      }
    });
  }

  // =========================================================================
  // 8. PWA SERVICE WORKER & INSTALL PROMPT
  // =========================================================================

  function initPwa() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./service-worker.js').catch(() => {
          // Bỏ qua nếu đang mở trực tiếp file:// thay vì http(s)://
        });
      });
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      els.btnInstallPwa.classList.remove('hidden');
    });

    els.btnInstallPwa.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === 'accepted') {
        els.btnInstallPwa.classList.add('hidden');
        showToast('Đang cài đặt Sài Gòn Gu vào màn hình chính!');
      }
      deferredInstallPrompt = null;
    });

    window.addEventListener('appinstalled', () => {
      els.btnInstallPwa.classList.add('hidden');
      showToast('Đã cài đặt App PWA thành công!');
    });
  }

  // =========================================================================
  // 9. BOOTSTRAP
  // =========================================================================

  loadSavedState();
  bindEvents();
  renderAll();
  initPwa();
})();
