/**
 * Share Card Generator (HTML5 Canvas 2D API)
 * Xuất ảnh độ phân giải cao (Story 1080x1920 hoặc Threads/Feed 1080x1350)
 * hoạt động 100% offline cho PWA.
 */

(function (global) {
  'use strict';

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth, maxLines) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const test = current ? current + ' ' + w : w;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = w;
        if (maxLines && lines.length >= maxLines - 1) {
          // Ghép phần còn lại vào dòng cuối và cắt gọn bằng dấu … nếu vượt maxWidth
          let tail = words.slice(i).join(' ');
          while (tail.length > 4 && ctx.measureText(tail + '…').width > maxWidth) {
            tail = tail.slice(0, -1).trimEnd();
          }
          if (ctx.measureText(tail).width > maxWidth) tail += '…';
          lines.push(tail);
          return lines;
        }
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function buildCriteriaChips(state, engine) {
    const sex = state.targetSex;
    const chips = [];
    chips.push(`${state.ageMin}–${state.ageMax} tuổi`);

    const singleCfg = engine.SINGLE_MODES.find((m) => m.id === state.singleMode);
    if (singleCfg && state.singleMode !== 'any') chips.push(singleCfg.shortLabel);

    if (state.education > 0) {
      chips.push(`Học vấn: ${engine.EDUCATION_LEVELS[state.education].short}`);
    }

    const hp = engine.HEIGHT_PARAMS[sex];
    if (state.minHeight > hp.minSlider) {
      chips.push(`Cao ≥ ${state.minHeight} cm`);
    }

    if (state.beauty > 0) {
      chips.push(`Visual: ${engine.BEAUTY_LEVELS[sex][state.beauty].short}`);
    }
    if (state.body > 0) {
      chips.push(`Dáng: ${engine.BODY_LEVELS[sex][state.body].short}`);
    }
    if (state.grooming > 0) {
      chips.push(`Gu: ${engine.GROOMING_LEVELS[sex][state.grooming].short}`);
    }
    if (state.minIncome > 0) {
      chips.push(`Thu nhập ≥ ${state.minIncome}tr/tháng`);
    }

    for (const aId of state.assets || []) {
      const a = engine.ASSETS_CONFIG.find((x) => x.id === aId);
      if (a) chips.push(a.short);
    }
    for (const lId of state.lifestyle || []) {
      const l = engine.LIFESTYLE_CONFIG.find((x) => x.id === lId);
      if (l) chips.push(l.short);
    }

    chips.push(`Hợp tần số ${state.chemistry}%`);
    return chips;
  }

  function renderShareCardCanvas(state, result, format) {
    const engine = global.SaigonStatsEngine;
    const isStory = format !== 'feed';
    const W = 1080;
    const H = isStory ? 1920 : 1350;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const isMale = state.targetSex === 'male';
    const pop = engine.POPULATIONS[state.populationScope];

    // Theme palette
    const theme = isMale
      ? {
          bg1: '#060917',
          bg2: '#111636',
          bg3: '#1d123b',
          glow1: 'rgba(56, 189, 248, 0.24)',
          glow2: 'rgba(139, 92, 246, 0.26)',
          accent1: '#38bdf8',
          accent2: '#818cf8',
          accent3: '#a855f7',
          cardBg: 'rgba(255, 255, 255, 0.055)',
          cardBorder: 'rgba(148, 163, 255, 0.20)',
          chipBg: 'rgba(99, 102, 241, 0.18)',
          chipBorder: 'rgba(129, 140, 248, 0.42)',
          chipText: '#dbeafe'
        }
      : {
          bg1: '#140612',
          bg2: '#270d25',
          bg3: '#1d0d34',
          glow1: 'rgba(244, 63, 94, 0.24)',
          glow2: 'rgba(192, 132, 252, 0.24)',
          accent1: '#fb7185',
          accent2: '#f472b6',
          accent3: '#c084fc',
          cardBg: 'rgba(255, 255, 255, 0.055)',
          cardBorder: 'rgba(244, 114, 182, 0.24)',
          chipBg: 'rgba(244, 63, 94, 0.18)',
          chipBorder: 'rgba(251, 113, 133, 0.42)',
          chipText: '#ffe4e6'
        };

    // 1. Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, theme.bg1);
    bgGrad.addColorStop(0.52, theme.bg2);
    bgGrad.addColorStop(1, theme.bg3);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Ambient radial glows
    const g1 = ctx.createRadialGradient(180, 220, 20, 180, 220, 540);
    g1.addColorStop(0, theme.glow1);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(900, H - 300, 20, 900, H - 300, 620);
    g2.addColorStop(0, theme.glow2);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // Subtle dot grid
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    for (let gx = 40; gx < W; gx += 48) {
      for (let gy = 40; gy < H; gy += 48) {
        ctx.fillRect(gx, gy, 2, 2);
      }
    }

    const PAD = 64;
    const INNER_W = W - PAD * 2;
    let y = isStory ? 84 : 56;
    const fontFamily = '"Be Vietnam Pro", "Segoe UI", system-ui, -apple-system, sans-serif';

    // 2. Top Header Badge
    ctx.font = `700 24px ${fontFamily}`;
    const modeLabel = isMale ? 'TÌM BẠN TRAI (NAM)' : 'TÌM BẠN GÁI (NỮ)';
    const badgeText = `${modeLabel}  •  ${pop.shortName.toUpperCase()} (${(pop.total / 1e6).toFixed(2).replace('.', ',')}M)`;
    const badgeW = Math.min(INNER_W, ctx.measureText(badgeText).width + 56);
    roundRect(ctx, PAD, y, badgeW, 52, 26);
    ctx.fillStyle = theme.chipBg;
    ctx.fill();
    ctx.strokeStyle = theme.chipBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = theme.chipText;
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, PAD + 28, y + 27);

    y += 74;

    // Title
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${isStory ? 50 : 42}px ${fontFamily}`;
    ctx.textBaseline = 'top';
    ctx.fillText('TIÊU CHUẨN CHỌN NGƯỜI YÊU', PAD, y);
    y += isStory ? 62 : 50;

    ctx.fillStyle = 'rgba(226, 232, 240, 0.76)';
    ctx.font = `500 25px ${fontFamily}`;
    ctx.fillText('Sài Gòn Edition · Mô hình xác suất thống kê khoa học', PAD, y);
    y += isStory ? 56 : 44;

    // 3. Hero Result Card
    const heroH = isStory ? 310 : 250;
    roundRect(ctx, PAD, y, INNER_W, heroH, 32);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
    ctx.font = `600 25px ${fontFamily}`;
    ctx.fillText(
      `SỐ ${isMale ? 'BẠN TRAI' : 'BẠN GÁI'} ĐẠT CHUẨN & HỢP TẦN SỐ TẠI ${pop.shortName.toUpperCase()}`,
      PAD + 38,
      y + 34
    );

    // Big Hero Number
    const heroNumStr = engine.formatPeopleExact(result.finalCount);
    const numGrad = ctx.createLinearGradient(PAD + 38, y + 70, PAD + 680, y + 180);
    numGrad.addColorStop(0, '#ffffff');
    numGrad.addColorStop(0.55, theme.accent1);
    numGrad.addColorStop(1, theme.accent3);
    ctx.fillStyle = numGrad;
    ctx.font = `900 ${isStory ? 116 : 92}px ${fontFamily}`;
    ctx.fillText(heroNumStr, PAD + 36, y + (isStory ? 74 : 68));

    const numWidth = ctx.measureText(heroNumStr).width;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
    ctx.font = `700 ${isStory ? 40 : 34}px ${fontFamily}`;
    ctx.fillText('người', PAD + 36 + Math.min(numWidth + 20, INNER_W - 220), y + (isStory ? 136 : 114));

    // Sub-stats strip inside Hero Card
    const stripY = y + heroH - (isStory ? 84 : 70);
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD + 38, stripY - 16);
    ctx.lineTo(PAD + INNER_W - 38, stripY - 16);
    ctx.stroke();

    const pctText = engine.formatPercent(result.finalPctOfTarget);
    const oneInText = engine.formatOneInX(result.oneInX);

    ctx.font = `700 26px ${fontFamily}`;
    ctx.fillStyle = theme.accent1;
    ctx.fillText(`Tỷ lệ: ${pctText} tổng ${isMale ? 'nam giới' : 'nữ giới'}`, PAD + 38, stripY + 4);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
    const rightMeta = `Xác suất: ${oneInText}`;
    const rmW = ctx.measureText(rightMeta).width;
    ctx.fillText(rightMeta, PAD + INNER_W - 38 - rmW, stripY + 4);

    y += heroH + (isStory ? 34 : 24);

    // 4. Delulu Meter Card
    const delulu = result.delulu;
    const deluluH = isStory ? 276 : 228;
    roundRect(ctx, PAD, y, INNER_W, deluluH, 28);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = 'rgba(203, 213, 225, 0.8)';
    ctx.font = `700 22px ${fontFamily}`;
    ctx.fillText('DELULU METER · CHỈ SỐ ẢO TƯỞNG', PAD + 36, y + 28);

    // Delulu Label & Score
    ctx.fillStyle = delulu.color;
    ctx.font = `800 ${isStory ? 38 : 31}px ${fontFamily}`;
    ctx.fillText(`${delulu.emoji} ${delulu.label}`, PAD + 36, y + 62);

    const scoreTxt = `${delulu.score}/100`;
    ctx.font = `800 ${isStory ? 40 : 33}px ${fontFamily}`;
    const scW = ctx.measureText(scoreTxt).width;
    ctx.fillText(scoreTxt, PAD + INNER_W - 36 - scW, y + 62);

    // Progress bar
    const barX = PAD + 36;
    const barY = y + (isStory ? 120 : 106);
    const barW = INNER_W - 72;
    const barH = 20;
    roundRect(ctx, barX, barY, barW, barH, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fill();

    const meterGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    meterGrad.addColorStop(0, '#22c55e');
    meterGrad.addColorStop(0.35, '#38bdf8');
    meterGrad.addColorStop(0.65, '#f59e0b');
    meterGrad.addColorStop(1, '#ef4444');
    roundRect(ctx, barX, barY, Math.max(24, (barW * delulu.score) / 100), barH, 10);
    ctx.fillStyle = meterGrad;
    ctx.fill();

    // Pointer dot
    const dotX = barX + (barW * delulu.score) / 100;
    ctx.beginPath();
    ctx.arc(dotX, barY + barH / 2, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = delulu.color;
    ctx.lineWidth = 5;
    ctx.stroke();

    // Delulu Comment
    ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
    ctx.font = `500 ${isStory ? 23 : 19}px ${fontFamily}`;
    const commentLines = wrapLines(ctx, delulu.comment, barW, 3);
    commentLines.forEach((line, idx) => {
      ctx.fillText(line, barX, barY + 36 + idx * (isStory ? 31 : 25));
    });

    y += deluluH + (isStory ? 32 : 20);

    // 5. Mini 7-Step Funnel Card
    const funnelH = isStory ? 446 : 302;
    roundRect(ctx, PAD, y, INNER_W, funnelH, 28);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = 'rgba(203, 213, 225, 0.8)';
    ctx.font = `700 22px ${fontFamily}`;
    ctx.fillText('PHỄU LỌC DÂN SỐ 7 BƯỚC', PAD + 36, y + 28);

    const fStartY = y + (isStory ? 74 : 58);
    const fRowH = isStory ? 51 : 33;
    const labelW = 248;
    const countW = 190;
    const trackX = PAD + 36 + labelW;
    const trackW = INNER_W - 72 - labelW - countW;

    result.funnel.forEach((step, idx) => {
      const ry = fStartY + idx * fRowH;
      const isLast = idx === result.funnel.length - 1;

      ctx.fillStyle = isLast ? '#ffffff' : 'rgba(226, 232, 240, 0.88)';
      ctx.font = `${isLast ? 700 : 600} ${isStory ? 23 : 19}px ${fontFamily}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(`${step.step}. ${step.shortLabel}`, PAD + 36, ry + fRowH * 0.42);

      // Bar track
      const bh = isStory ? 22 : 16;
      const by = ry + fRowH * 0.42 - bh / 2;
      roundRect(ctx, trackX, by, trackW, bh, bh / 2);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();

      // Visual width using blended linear + log scale so tiny final steps remain visible
      const pct = Math.max(0, Math.min(100, step.pctOfTarget));
      const visualPct =
        pct <= 0
          ? 0
          : Math.max(4, Math.min(100, Math.pow(pct / 100, 0.34) * 100));
      const fillW = Math.max(12, (trackW * visualPct) / 100);

      const fGrad = ctx.createLinearGradient(trackX, by, trackX + trackW, by);
      fGrad.addColorStop(0, theme.accent1);
      fGrad.addColorStop(1, isLast ? delulu.color : theme.accent3);
      roundRect(ctx, trackX, by, fillW, bh, bh / 2);
      ctx.fillStyle = fGrad;
      ctx.fill();

      // Count right-aligned
      const cntTxt = engine.formatPeopleCount(step.count);
      ctx.fillStyle = isLast ? theme.accent1 : '#f8fafc';
      ctx.font = `700 ${isStory ? 23 : 19}px ${fontFamily}`;
      const cw = ctx.measureText(cntTxt).width;
      ctx.fillText(cntTxt, PAD + INNER_W - 36 - cw, ry + fRowH * 0.42);
    });

    y += funnelH + (isStory ? 34 : 24);

    // 6. Bộ Tiêu Chuẩn Đã Chọn (Tags)
    ctx.textBaseline = 'top';
    const remainingH = H - y - (isStory ? 116 : 84);
    roundRect(ctx, PAD, y, INNER_W, remainingH, 28);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = 'rgba(203, 213, 225, 0.8)';
    ctx.font = `700 22px ${fontFamily}`;
    ctx.fillText('BỘ TIÊU CHUẨN ĐÃ CHỌN', PAD + 36, y + 26);

    const chips = buildCriteriaChips(state, engine);
    let cx = PAD + 36;
    let cy = y + 66;
    const chipH = isStory ? 44 : 36;
    const chipGapX = 12;
    const chipGapY = 12;
    const maxChipY = y + remainingH - chipH - 18;

    ctx.font = `600 ${isStory ? 22 : 19}px ${fontFamily}`;
    for (let i = 0; i < chips.length; i++) {
      let label = chips[i];
      let tw = ctx.measureText(label).width + 32;
      if (cx + tw > PAD + INNER_W - 36) {
        cx = PAD + 36;
        cy += chipH + chipGapY;
      }
      if (cy > maxChipY) {
        // Hiển thị số tiêu chí còn lại
        const more = `+${chips.length - i} tiêu chí khác`;
        const mw = ctx.measureText(more).width + 28;
        if (cx + mw <= PAD + INNER_W - 36) {
          roundRect(ctx, cx, cy - chipH - chipGapY, mw, chipH, chipH / 2);
        }
        break;
      }

      roundRect(ctx, cx, cy, tw, chipH, chipH / 2);
      ctx.fillStyle = theme.chipBg;
      ctx.fill();
      ctx.strokeStyle = theme.chipBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = theme.chipText;
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx + 16, cy + chipH / 2 + 1);
      ctx.textBaseline = 'top';

      cx += tw + chipGapX;
    }

    // 7. Footer (đảm bảo không chồng chữ giữa nguồn bên trái & brand bên phải)
    const footerY = H - (isStory ? 68 : 48);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.88)';
    ctx.font = `600 18px ${fontFamily}`;
    ctx.fillText('Nguồn: GSO 2024–2025 · Viện Dinh dưỡng · HCDC · WHO STEPS', PAD, footerY);

    ctx.fillStyle = theme.accent1;
    ctx.font = `800 20px ${fontFamily}`;
    const brand = 'SÀI GÒN GU · PWA';
    const bw = ctx.measureText(brand).width;
    ctx.fillText(brand, PAD + INNER_W - bw, footerY);

    return canvas;
  }

  global.SaigonShareCard = {
    renderShareCardCanvas
  };
})(typeof window !== 'undefined' ? window : globalThis);
