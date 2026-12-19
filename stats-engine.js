/**
 * Saigon Dating Statistics Engine
 * -------------------------------------------------------------------------
 * Mô hình xác suất thống kê khoa học ước lượng số lượng người đáp ứng
 * tiêu chuẩn chọn người yêu tại TP.HCM (Sài Gòn cũ 9,54M & TP.HCM mới 14,05M).
 *
 * Nguồn dữ liệu chính thống:
 * 1. Tổng cục Thống kê (GSO) - Điều tra dân số giữa kỳ 2024 & VHLSS 2024-2025
 * 2. Đề án sáp nhập ĐVHC cấp tỉnh 2025 (TP.HCM + Bình Dương + BR-VT ≈ 14,05 triệu)
 * 3. UBND TP.HCM (Báo cáo Xã hội học tập 5/2025: 27% dân số có trình độ ĐH+)
 * 4. Viện Dinh dưỡng Quốc gia & NCD-RisC (Nhân trắc học chiều cao VN)
 * 5. Trung tâm Kiểm soát Bệnh tật TP.HCM (HCDC) & WHO STEPS 2021 / GATS
 * 6. Nghiên cứu tâm lý hẹn hò song phương (Fisman et al., Columbia Speed Dating)
 */

(function (global) {
  'use strict';

  // =========================================================================
  // 1. HÀM TOÁN HỌC & PHÂN PHỐI XÁC SUẤT
  // =========================================================================

  /** Hàm sai số Gauss erf(x) - xấp xỉ Abramowitz & Stegun 7.1.26 (sai số < 1.5e-7) */
  function erf(x) {
    const sign = x >= 0 ? 1 : -1;
    const ax = Math.abs(x);
    const t = 1.0 / (1.0 + 0.3275911 * ax);
    const y =
      1.0 -
      (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
        0.254829592) *
        t) *
        Math.exp(-ax * ax);
    return sign * y;
  }

  /** Hàm phân phối tích lũy chuẩn tắc Phi(z) */
  function normalCDF(z) {
    return 0.5 * (1.0 + erf(z / Math.SQRT2));
  }

  /** Hàm mật độ chuẩn tắc phi(z) */
  function normalPDF(z) {
    return Math.exp(-0.5 * z * z) / Math.sqrt(2.0 * Math.PI);
  }

  /** Hàm sinh tồn phân phối chuẩn P(X >= x) với X ~ N(mean, sd^2) */
  function normalSurvival(x, mean, sd) {
    if (sd <= 0) return x <= mean ? 1 : 0;
    return clamp01(1.0 - normalCDF((x - mean) / sd));
  }

  /**
   * Hàm sinh tồn phân phối hỗn hợp Log-Normal – Pareto (Composite Income Distribution)
   * Khớp GSO VHLSS TP.HCM (Gini ~ 0.41 -> sigma ~ 0.75) ở phần thân
   * và chuyển trơn sang đuôi Pareto (alpha = 2.35) ở phân vị top ~3.6%
   * để phản ánh chính xác nhóm thu nhập siêu cao / chủ doanh nghiệp.
   */
  function logNormalParetoSurvival(y, median, sigma, paretoAlpha) {
    if (y <= 0) return 1.0;
    const alpha = paretoAlpha || 2.35;
    const mu = Math.log(Math.max(median, 0.5));
    const spliceZ = 1.8; // Điểm nối tại ~phân vị 96.4%
    const ySplice = Math.exp(mu + spliceZ * sigma);

    if (y <= ySplice) {
      const z = (Math.log(y) - mu) / sigma;
      return clamp01(1.0 - normalCDF(z));
    }
    const sAtSplice = 1.0 - normalCDF(spliceZ);
    return clamp01(sAtSplice * Math.pow(ySplice / y, alpha));
  }

  /** Mật độ xác suất của Log-Normal – Pareto để vẽ đồ thị phân phối thu nhập */
  function logNormalParetoPDF(y, median, sigma, paretoAlpha) {
    if (y <= 0.05) return 0;
    const alpha = paretoAlpha || 2.35;
    const mu = Math.log(Math.max(median, 0.5));
    const spliceZ = 1.8;
    const ySplice = Math.exp(mu + spliceZ * sigma);

    if (y <= ySplice) {
      const z = (Math.log(y) - mu) / sigma;
      return normalPDF(z) / (y * sigma);
    }
    const sAtSplice = 1.0 - normalCDF(spliceZ);
    return sAtSplice * alpha * Math.pow(ySplice, alpha) / Math.pow(y, alpha + 1);
  }

  /**
   * Ước lượng kỳ vọng thu nhập có điều kiện E[Y | Y >= yMin]
   * bằng tích phân hình thang số học dùng để tính xác suất tài sản có điều kiện.
   */
  function conditionalExpectedIncome(yMin, median, sigma) {
    const baseMean = median * Math.exp(0.5 * sigma * sigma) * 1.06;
    if (yMin <= 0) return baseMean;
    const sMin = Math.max(logNormalParetoSurvival(yMin, median, sigma), 1e-6);
    // Dùng tỷ lệ đuôi chuẩn xấp xỉ tích phân sinh tồn
    const steps = 24;
    const upper = Math.max(yMin * 4.5, 250);
    const dy = (upper - yMin) / steps;
    let integral = 0;
    for (let i = 0; i < steps; i++) {
      const a = yMin + i * dy;
      const b = a + dy;
      integral += 0.5 * (logNormalParetoSurvival(a, median, sigma) + logNormalParetoSurvival(b, median, sigma)) * dy;
    }
    return yMin + integral / sMin;
  }

  /** Hàm logistic chuẩn */
  function sigmoid(x) {
    return 1.0 / (1.0 + Math.exp(-x));
  }

  function clamp01(v) {
    if (Number.isNaN(v)) return 0;
    return Math.max(0, Math.min(1, v));
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  // =========================================================================
  // 2. DỮ LIỆU THỐNG KÊ CHÍNH THỐNG TP.HCM
  // =========================================================================

  const POPULATIONS = {
    new_hcmc: {
      id: 'new_hcmc',
      name: 'TP.HCM mới (sau sáp nhập 2025)',
      shortName: 'TP.HCM mới',
      subtitle: 'TP.HCM + Bình Dương + Bà Rịa - Vũng Tàu (~6.772 km²)',
      total: 14050000,
      sexRatio: { male: 0.493, female: 0.507 },
      marriageMedianAge: { male: 30.7, female: 27.9 },
      incomeFactor: 0.95,
      eduFactor: 0.89,
      regions: [
        { id: 'core', name: 'Lõi Trung tâm', desc: 'Q1, Q3, Q5, Q10, Phú Nhuận', share: 0.084, incomeMult: 1.24, eduMult: 1.28 },
        { id: 'inner_active', name: 'Nội thành sôi động', desc: 'Bình Thạnh, Tân Bình, Gò Vấp, Q4, Q7', share: 0.194, incomeMult: 1.12, eduMult: 1.16 },
        { id: 'thuduc', name: 'TP. Thủ Đức', desc: 'Q2, Q9, Thủ Đức cũ', share: 0.095, incomeMult: 1.15, eduMult: 1.20 },
        { id: 'inner_outer', name: 'Nội thành mở rộng', desc: 'Q6, Q8, Q11, Q12, Tân Phú, Bình Tân', share: 0.189, incomeMult: 0.94, eduMult: 0.90 },
        { id: 'suburb', name: 'Ngoại thành SG cũ', desc: 'Bình Chánh, Hóc Môn, Củ Chi, Nhà Bè, Cần Giờ', share: 0.117, incomeMult: 0.86, eduMult: 0.78 },
        { id: 'binhduong', name: 'Khu vực Bình Dương cũ', desc: 'Thủ Dầu Một, Dĩ An, Thuận An, Bến Cát...', share: 0.231, incomeMult: 0.92, eduMult: 0.80 },
        { id: 'brvt', name: 'Khu vực BR - Vũng Tàu cũ', desc: 'TP. Vũng Tàu, Bà Rịa, Phú Mỹ...', share: 0.090, incomeMult: 0.95, eduMult: 0.86 }
      ]
    },
    old_saigon: {
      id: 'old_saigon',
      name: 'Sài Gòn cũ (TP.HCM trước sáp nhập)',
      shortName: 'Sài Gòn cũ',
      subtitle: '22 quận, huyện & TP. Thủ Đức (GSO 2024–2025)',
      total: 9540000,
      sexRatio: { male: 0.487, female: 0.513 },
      marriageMedianAge: { male: 31.5, female: 28.8 },
      incomeFactor: 1.0,
      eduFactor: 1.0,
      regions: [
        { id: 'core', name: 'Lõi Trung tâm', desc: 'Q1, Q3, Q5, Q10, Phú Nhuận', share: 0.124, incomeMult: 1.24, eduMult: 1.25 },
        { id: 'inner_active', name: 'Nội thành sôi động', desc: 'Bình Thạnh, Tân Bình, Gò Vấp, Q4, Q7', share: 0.286, incomeMult: 1.12, eduMult: 1.13 },
        { id: 'thuduc', name: 'TP. Thủ Đức', desc: 'Q2, Q9, Thủ Đức cũ', share: 0.139, incomeMult: 1.15, eduMult: 1.17 },
        { id: 'inner_outer', name: 'Nội thành mở rộng', desc: 'Q6, Q8, Q11, Q12, Tân Phú, Bình Tân', share: 0.278, incomeMult: 0.94, eduMult: 0.88 },
        { id: 'suburb', name: 'Ngoại thành', desc: 'Bình Chánh, Hóc Môn, Củ Chi, Nhà Bè, Cần Giờ', share: 0.173, incomeMult: 0.86, eduMult: 0.76 }
      ]
    }
  };

  /**
   * Tháp tuổi thực nghiệm dân số TP.HCM (GSO 2024: <15 = 18.2%, 15-64 = 74.2%, 65+ = 7.6%)
   * Phân bố mật độ từng nhóm 5 tuổi, sau đó nội suy trơn từng năm tuổi 18..60.
   * Phản ánh phần phình lao động trẻ & sinh viên nhập cư 20-34 tuổi đặc trưng của TP.HCM.
   */
  const AGE_FIVE_YEAR_BANDS = {
    // [minAge, maxAge, shareOfTotalPop] (tổng 15-64 = 0.742)
    old_saigon: [
      [15, 19, 0.068],
      [20, 24, 0.094],
      [25, 29, 0.102],
      [30, 34, 0.096],
      [35, 39, 0.086],
      [40, 44, 0.076],
      [45, 49, 0.068],
      [50, 54, 0.060],
      [55, 59, 0.050],
      [60, 64, 0.042]
    ],
    // TP.HCM mới có Bình Dương (tỷ trọng lao động trẻ 20-34 cực cao)
    new_hcmc: [
      [15, 19, 0.070],
      [20, 24, 0.098],
      [25, 29, 0.106],
      [30, 34, 0.098],
      [35, 39, 0.086],
      [40, 44, 0.075],
      [45, 49, 0.066],
      [50, 54, 0.057],
      [55, 59, 0.047],
      [60, 64, 0.039]
    ]
  };

  /** Xây bảng xác suất từng năm tuổi P(Age = a) mượt mà và chuẩn hóa đúng tổng nhóm 15-64 */
  function buildSingleYearAgeDist(scopeId) {
    const bands = AGE_FIVE_YEAR_BANDS[scopeId] || AGE_FIVE_YEAR_BANDS.new_hcmc;
    const raw = {};
    // Tính trọng số mượt bằng hàm nội suy tâm các nhóm 5 tuổi
    const centers = bands.map((b) => ({ c: (b[0] + b[1]) / 2, perYear: b[2] / 5 }));
    for (let a = 15; a <= 64; a++) {
      let val = centers[0].perYear;
      if (a <= centers[0].c) {
        val = centers[0].perYear;
      } else if (a >= centers[centers.length - 1].c) {
        val = centers[centers.length - 1].perYear;
      } else {
        for (let i = 0; i < centers.length - 1; i++) {
          if (a >= centers[i].c && a <= centers[i + 1].c) {
            const t = (a - centers[i].c) / (centers[i + 1].c - centers[i].c);
            val = centers[i].perYear * (1 - t) + centers[i + 1].perYear * t;
            break;
          }
        }
      }
      raw[a] = val;
    }
    const targetSum = bands.reduce((acc, b) => acc + b[2], 0);
    const currentSum = Object.values(raw).reduce((acc, v) => acc + v, 0);
    const scale = targetSum / currentSum;
    for (let a = 15; a <= 64; a++) {
      raw[a] *= scale;
    }
    return raw;
  }

  const SINGLE_YEAR_AGE_DIST = {
    old_saigon: buildSingleYearAgeDist('old_saigon'),
    new_hcmc: buildSingleYearAgeDist('new_hcmc')
  };

  /** Tình trạng độc thân */
  const SINGLE_MODES = [
    {
      id: 'truly_single',
      label: 'Độc thân hoàn toàn',
      shortLabel: 'Độc thân 100%',
      desc: 'Chưa kết hôn & hiện không đang yêu (GSO 2024 + tỷ lệ chưa có người yêu đô thị)'
    },
    {
      id: 'never_married',
      label: 'Chưa từng kết hôn',
      shortLabel: 'Chưa kết hôn',
      desc: 'Tính theo tình trạng hôn nhân pháp lý GSO 2024 (bao gồm cả người đang hẹn hò)'
    },
    {
      id: 'legally_single',
      label: 'Độc thân pháp lý (gồm ly hôn)',
      shortLabel: 'Chưa cưới / Ly hôn',
      desc: 'Chưa kết hôn hoặc đã ly hôn / ly thân theo thống kê GSO'
    },
    {
      id: 'any',
      label: 'Bất kỳ (không lọc)',
      shortLabel: 'Bất kỳ',
      desc: 'Không áp dụng bộ lọc tình trạng hôn nhân'
    }
  ];

  /** 6 mốc Học vấn tích lũy (UBND TP.HCM 5/2025: 27% toàn dân số có ĐH+) */
  const EDUCATION_LEVELS = [
    { id: 0, label: 'Bất kỳ', short: 'Bất kỳ', baseProb: 1.0, incomeBoost: 1.0, desc: 'Mọi trình độ học vấn' },
    { id: 1, label: 'Tốt nghiệp THPT', short: 'THPT+', baseProb: 0.76, incomeBoost: 1.07, desc: 'Tốt nghiệp cấp 3 trở lên' },
    { id: 2, label: 'Cao đẳng / Trung cấp', short: 'CĐ/TC+', baseProb: 0.50, incomeBoost: 1.16, desc: 'Qua đào tạo chuyên môn có bằng cấp' },
    { id: 3, label: 'Đại học', short: 'Đại học+', baseProb: 0.31, incomeBoost: 1.38, desc: 'Cử nhân/Kỹ sư (TP.HCM 2025: ~27% toàn dân, ~31-35% tuổi trẻ)' },
    { id: 4, label: 'ĐH Top / Du học', short: 'ĐH Top/Du học', baseProb: 0.088, incomeBoost: 1.76, desc: 'ĐHQG, UEH, FTU, Y Dược, RMIT hoặc du học quốc tế' },
    { id: 5, label: 'Thạc sĩ / Tiến sĩ', short: 'ThS / TS', baseProb: 0.029, incomeBoost: 1.98, desc: 'Trình độ sau đại học chính quy' }
  ];

  /** Tham số chiều cao Gaussian (Viện Dinh dưỡng Quốc gia 2020 & NCD-RisC) */
  const HEIGHT_PARAMS = {
    male: {
      meanYoung: 169.0, // Thanh niên đô thị TP.HCM 18-24t (toàn quốc 18t: 168.1 cm)
      sd: 6.0,
      ageSlope: 0.22, // Secular trend: giảm dần với thế hệ lớn tuổi hơn
      maxAgeDrop: 4.5,
      minSlider: 155,
      maxSlider: 190,
      defaultMin: 170
    },
    female: {
      meanYoung: 156.8, // Thanh niên đô thị TP.HCM 18-24t (toàn quốc 18t: 156.2 cm)
      sd: 5.4,
      ageSlope: 0.14,
      maxAgeDrop: 3.0,
      minSlider: 145,
      maxSlider: 178,
      defaultMin: 158
    }
  };

  /** 6 bậc Nhan sắc - Latent Attractiveness Normal z-score model */
  const BEAUTY_LEVELS = {
    male: [
      { id: 0, label: 'Bất kỳ', short: 'Bất kỳ', prob: 1.0, z: -Infinity, desc: 'Không đặt nặng ngoại hình khuôn mặt' },
      { id: 1, label: 'Dễ nhìn / Sáng sủa', short: 'Dễ nhìn', prob: 0.65, z: -0.385, desc: 'Gương mặt thiện cảm, ngũ quan hài hòa (Top 65%)' },
      { id: 2, label: 'Khá ưa nhìn / Có duyên', short: 'Khá ưa nhìn', prob: 0.35, z: 0.385, desc: 'Điểm 6.5–7/10, thu hút ánh nhìn (Top 35%)' },
      { id: 3, label: 'Đẹp trai nổi bật', short: 'Đẹp trai', prob: 0.15, z: 1.036, desc: 'Điểm 7.5–8/10, nổi bật trong đám đông (Top 15%)' },
      { id: 4, label: 'Rất đẹp trai (Visual 8.5+)', short: 'Visual 8.5+', prob: 0.05, z: 1.645, desc: 'Đường nét sắc sảo, chuẩn nam thần (Top 5%)' },
      { id: 5, label: 'Cực phẩm / Hot face', short: 'Cực phẩm', prob: 0.012, z: 2.257, desc: 'Visual chuẩn diễn viên / người mẫu ảnh (Top 1,2%)' }
    ],
    female: [
      { id: 0, label: 'Bất kỳ', short: 'Bất kỳ', prob: 1.0, z: -Infinity, desc: 'Không đặt nặng ngoại hình khuôn mặt' },
      { id: 1, label: 'Dễ nhìn / Duyên dáng', short: 'Dễ nhìn', prob: 0.65, z: -0.385, desc: 'Gương mặt thiện cảm, dễ mến (Top 65%)' },
      { id: 2, label: 'Khá xinh / Ưa nhìn', short: 'Khá xinh', prob: 0.35, z: 0.385, desc: 'Điểm 6.5–7/10, gương mặt sáng (Top 35%)' },
      { id: 3, label: 'Xinh đẹp nổi bật', short: 'Xinh nổi bật', prob: 0.15, z: 1.036, desc: 'Điểm 7.5–8/10, quay đầu nhìn lại (Top 15%)' },
      { id: 4, label: 'Rất xinh (Visual 8.5+)', short: 'Visual 8.5+', prob: 0.05, z: 1.645, desc: 'Gương mặt sắc nét, chuẩn hot girl (Top 5%)' },
      { id: 5, label: 'Cực phẩm / Hot face', short: 'Cực phẩm', prob: 0.012, z: 2.257, desc: 'Nhan sắc top hiếm chuẩn hoa khôi / celeb (Top 1,2%)' }
    ]
  };

  /** 6 mốc Vóc dáng (HCDC TP.HCM: 37.1% thừa cân béo phì, 38.4% béo bụng, 42.4% ít vận động) */
  const BODY_LEVELS = {
    male: [
      { id: 0, label: 'Bất kỳ', short: 'Bất kỳ', prob: 1.0, pctText: '100%', icon: '✨', desc: 'Không quan trọng cân nặng hay hình thể' },
      { id: 1, label: 'Gọn gàng, không quá béo', short: 'Gọn gàng', prob: 0.62, pctText: '62%', icon: '🙂', desc: 'Không béo phì độ I–II hay bụng bia quá cỡ (HCDC)' },
      { id: 2, label: 'Cân đối (BMI chuẩn)', short: 'Cân đối', prob: 0.38, pctText: '38%', icon: '⚖️', desc: 'BMI châu Á 18,5–22,9, thân hình hài hòa' },
      { id: 3, label: 'Săn chắc / Hay thể thao', short: 'Săn chắc', prob: 0.16, pctText: '16%', icon: '🏃', desc: 'Tập gym/chạy bộ/bơi đều ≥3 buổi/tuần' },
      { id: 4, label: 'Body đẹp / Cơ bắp rõ', short: 'Cơ bắp rõ', prob: 0.055, pctText: '5,5%', icon: '💪', desc: 'Mỡ cơ thể <15%, vai rộng lưng chữ V' },
      { id: 5, label: '6 múi / Chuẩn người mẫu', short: '6 múi / Model', prob: 0.015, pctText: '1,5%', icon: '🔥', desc: 'Mỡ cơ thể 10–12%, 6 múi nét, kỷ luật cực cao' }
    ],
    female: [
      { id: 0, label: 'Bất kỳ', short: 'Bất kỳ', prob: 1.0, pctText: '100%', icon: '✨', desc: 'Không đặt nặng số đo hay cân nặng' },
      { id: 1, label: 'Gọn gàng, hài hòa', short: 'Gọn gàng', prob: 0.66, pctText: '66%', icon: '🙂', desc: 'Dáng khỏe khoắn, không thừa cân nặng (HCDC)' },
      { id: 2, label: 'Cân đối (BMI chuẩn)', short: 'Cân đối', prob: 0.42, pctText: '42%', icon: '⚖️', desc: 'BMI châu Á 18,5–22,5, thanh thoát tự nhiên' },
      { id: 3, label: 'Thon gọn / Tập Pilates, Gym', short: 'Thon gọn', prob: 0.18, pctText: '18%', icon: '🧘‍♀️', desc: 'Eo thon gọn, tập vận động giữ dáng đều đặn' },
      { id: 4, label: 'Săn chắc / Đường cong rõ', short: 'Đường cong rõ', prob: 0.06, pctText: '6,0%', icon: '💃', desc: 'Tỷ lệ eo-hông WHR ~0,70, dáng 3 vòng nổi bật' },
      { id: 5, label: 'Chuẩn người mẫu / Fitness', short: 'Chuẩn Model', prob: 0.015, pctText: '1,5%', icon: '🔥', desc: 'Eo con kiến, cơ săn nét chuẩn tạp chí' }
    ]
  };

  /** 6 mốc Ăn mặc & Grooming (Log-Normal expenditure quantiles) */
  const GROOMING_LEVELS = {
    male: [
      { id: 0, label: 'Bất kỳ', short: 'Bất kỳ', prob: 1.0, pctText: '100%', icon: '👕', desc: 'Mặc gì cũng được, thoải mái là chính' },
      { id: 1, label: 'Sạch sẽ, tươm tất', short: 'Sạch sẽ', prob: 0.70, pctText: '70%', icon: '🧼', desc: 'Quần áo phẳng phiu, tóc tai gọn, thơm tho' },
      { id: 2, label: 'Chỉn chu, biết phối đồ', short: 'Biết phối đồ', prob: 0.38, pctText: '38%', icon: '👔', desc: 'Có gu cơ bản, chăm tóc/skincare nhẹ' },
      { id: 3, label: 'Có gu / Smart-casual', short: 'Có gu thẩm mỹ', prob: 0.16, pctText: '16%', icon: '🕶️', desc: 'Đầu tư outfit, nước hoa, grooming bài bản' },
      { id: 4, label: 'Rất phong cách / Aesthetic', short: 'Aesthetic cao', prob: 0.05, pctText: '5,0%', icon: '✨', desc: 'Gu thời trang nổi bật, chỉn chu từng phụ kiện' },
      { id: 5, label: 'Fashionista / Đồ hiệu cao cấp', short: 'Fashionista', prob: 0.015, pctText: '1,5%', icon: '💎', desc: 'Tủ đồ designer/luxury, phong thái KOL' }
    ],
    female: [
      { id: 0, label: 'Bất kỳ', short: 'Bất kỳ', prob: 1.0, pctText: '100%', icon: '👗', desc: 'Tự nhiên mộc mạc, không đặt nặng ăn diện' },
      { id: 1, label: 'Sạch sẽ, gọn gàng', short: 'Sạch sẽ', prob: 0.78, pctText: '78%', icon: '🌸', desc: 'Tươm tất, chỉn chu vệ sinh & trang phục' },
      { id: 2, label: 'Chỉn chu, biết phối đồ', short: 'Biết phối đồ', prob: 0.46, pctText: '46%', icon: '💄', desc: 'Biết skincare/makeup nhẹ, phối đồ hợp dịp' },
      { id: 3, label: 'Có gu / Thanh lịch', short: 'Có gu thẩm mỹ', prob: 0.22, pctText: '22%', icon: '👜', desc: 'Đầu tư quần áo, nước hoa, tóc & da mịn màng' },
      { id: 4, label: 'Rất phong cách / Aesthetic', short: 'Aesthetic cao', prob: 0.07, pctText: '7,0%', icon: '✨', desc: 'Chuẩn gu Pinterest/IG, outfit & phụ kiện tinh tế' },
      { id: 5, label: 'Fashionista / Đồ hiệu cao cấp', short: 'Fashionista', prob: 0.015, pctText: '1,5%', icon: '💎', desc: 'Tủ đồ designer/luxury, thần thái biên tập viên' }
    ]
  };

  /** Tham số phân phối thu nhập Log-Normal – Pareto (GSO VHLSS TP.HCM 2024–2025) */
  const INCOME_PARAMS = {
    male: {
      baseMedianOldSG: 10.6, // triệu VND/tháng ở tuổi chuẩn 27 (Mean ~14.2tr)
      sigma: 0.75, // Gini tương đương ~0.405-0.42
      paretoAlpha: 2.35
    },
    female: {
      baseMedianOldSG: 9.4, // ~89% nam theo gender wage gap GSO 2024 (Mean ~12.6tr)
      sigma: 0.73,
      paretoAlpha: 2.40
    }
  };

  /** Danh sách tiêu chí Tài sản (xác suất có điều kiện theo thu nhập & tuổi) */
  const ASSETS_CONFIG = [
    {
      id: 'motorbike',
      label: 'Có xe máy riêng ổn định',
      short: 'Có xe máy riêng',
      source: 'GSO TP.HCM (~86% người trưởng thành)',
      probFn: (sex, age, expIncome) => clamp(0.76 + 0.14 * sigmoid((expIncome - 7) / 4) + (age >= 22 ? 0.06 : -0.05), 0.65, 0.96)
    },
    {
      id: 'car',
      label: 'Có ô tô cá nhân',
      short: 'Có ô tô riêng',
      source: 'GSO TP.HCM: 6,7% hộ gia đình có ô tô (cá nhân ~3–6% toàn dân, tăng mạnh theo thu nhập)',
      probFn: (sex, age, expIncome) => {
        const sexMult = sex === 'male' ? 1.0 : 0.62;
        const ageBonus = clamp((age - 22) * 0.012, -0.04, 0.14);
        // Logistics tăng mạnh khi thu nhập kỳ vọng vượt 35-80tr
        const raw = (0.015 + 0.72 * sigmoid((expIncome - 58) / 18) + ageBonus) * sexMult;
        return clamp(raw, 0.008, 0.85);
      }
    },
    {
      id: 'house',
      label: 'Có nhà riêng / chung cư đứng tên',
      short: 'Có nhà / chung cư',
      source: 'GSO Nhà ở TP.HCM (tỷ lệ sở hữu độc lập tăng mạnh theo tuổi & thu nhập)',
      probFn: (sex, age, expIncome) => {
        const ageTerm = (age - 33) / 6.5;
        const incTerm = (Math.log(Math.max(expIncome, 4)) - Math.log(28)) * 1.45;
        return clamp(0.03 + 0.78 * sigmoid(ageTerm + incTerm - 0.65), 0.025, 0.86);
      }
    },
    {
      id: 'savings',
      label: 'Có quỹ tiết kiệm / đầu tư (≥100tr)',
      short: 'Tiết kiệm / Đầu tư',
      source: 'Khảo sát tài chính cá nhân đô thị VN (~26% toàn dân trưởng thành)',
      probFn: (sex, age, expIncome) => {
        const ageTerm = (age - 26) / 7.5;
        const incTerm = (Math.log(Math.max(expIncome, 4)) - Math.log(16)) * 1.7;
        return clamp(0.05 + 0.85 * sigmoid(ageTerm + incTerm - 0.35), 0.05, 0.92);
      }
    },
    {
      id: 'no_bad_debt',
      label: 'Không nợ xấu / Tài chính minh bạch',
      short: 'Không nợ xấu',
      source: 'Thống kê tín dụng tiêu dùng đô thị (~74–78%)',
      probFn: (sex, age, expIncome) => clamp(0.68 + 0.16 * sigmoid((expIncome - 12) / 10), 0.65, 0.88)
    },
    {
      id: 'family_wealth',
      label: 'Gia đình khá giả (không gánh nặng tài chính)',
      short: 'Gia đình khá giả',
      source: 'Phân vị tài sản hộ gia đình TP.HCM (Nhóm 4–5 GSO)',
      probFn: (sex, age, expIncome, eduLevel) => {
        const eduBonus = eduLevel >= 4 ? 0.16 : eduLevel === 3 ? 0.05 : 0;
        const incBonus = 0.18 * sigmoid((expIncome - 25) / 16);
        return clamp(0.22 + eduBonus + incBonus, 0.18, 0.72);
      }
    }
  ];

  /** Danh sách tiêu chí Lối sống & Tính cách (WHO STEPS 2021, HCDC TP.HCM, Big Five) */
  const LIFESTYLE_CONFIG = [
    {
      id: 'no_smoke',
      label: 'Không hút thuốc lá / vape',
      short: 'Không hút thuốc',
      source: 'HCDC TP.HCM & GATS: Nam hút 36,1% (+vape), Nữ ~2–3,5%',
      baseProb: { male: 0.60, female: 0.965 }
    },
    {
      id: 'low_alcohol',
      label: 'Không nhậu nhẹt / Hạn chế rượu bia',
      short: 'Hạn chế rượu bia',
      source: 'WHO STEPS 2021: 64% nam & 10% nữ có uống rượu bia trong 30 ngày',
      baseProb: { male: 0.42, female: 0.88 }
    },
    {
      id: 'cooking',
      label: 'Biết nấu ăn / Chăm lo nhà cửa',
      short: 'Biết nấu ăn',
      source: 'Khảo sát lối sống thanh niên đô thị Việt Nam',
      baseProb: { male: 0.38, female: 0.68 }
    },
    {
      id: 'high_eq',
      label: 'EQ cao, tinh tế & tâm lý',
      short: 'EQ cao / Tâm lý',
      source: 'Phân vị Top ~30–36% thang đo trí tuệ cảm xúc (MSCEIT)',
      baseProb: { male: 0.30, female: 0.36 }
    },
    {
      id: 'humorous',
      label: 'Hài hước, nói chuyện có duyên',
      short: 'Hài hước / Có duyên',
      source: 'Phân vị trên trung vị tính hài hước giao tiếp (~32%)',
      baseProb: { male: 0.33, female: 0.30 }
    },
    {
      id: 'loyal',
      label: 'Chung thủy, nghiêm túc lâu dài',
      short: 'Chung thủy',
      source: 'Khảo sát thái độ hẹn hò nghiêm túc đô thị (~68–76%)',
      baseProb: { male: 0.68, female: 0.76 }
    },
    {
      id: 'ambitious',
      label: 'Có chí tiến thủ, cầu tiến sự nghiệp',
      short: 'Có chí tiến thủ',
      source: 'Big Five Conscientiousness trên trung bình (~48%, tương quan học vấn)',
      baseProb: { male: 0.50, female: 0.46 }
    },
    {
      id: 'healthy_active',
      label: 'Lối sống lành mạnh (tập thể dục đều)',
      short: 'Tập thể dục đều',
      source: 'HCDC TP.HCM: 42,4% thiếu vận động thể lực',
      baseProb: { male: 0.36, female: 0.32 }
    },
    {
      id: 'lifestyle_vibe',
      label: 'Yêu động vật / Thích du lịch, cafe chill',
      short: 'Thích chill / Du lịch',
      source: 'Hành vi tiêu dùng giải trí đô thị Sài Gòn (~55%)',
      baseProb: { male: 0.52, female: 0.60 }
    }
  ];

  // =========================================================================
  // 3. 4 BỘ PRESET CHỌN NHANH (TỰ ĐỘNG TỐI ƯU THEO NAM / NỮ)
  // =========================================================================

  function getPresets(targetSex) {
    if (targetSex === 'male') {
      return [
        {
          id: 'realistic',
          name: 'Dễ tính thực tế',
          badge: 'Thực tế',
          icon: '☕',
          desc: 'Vừa vặn, dễ gặp ngoài đời, ưu tiên tử tế & sống lành mạnh',
          state: {
            ageMin: 23,
            ageMax: 33,
            singleMode: 'truly_single',
            regions: ['all'],
            education: 1,
            minHeight: 165,
            beauty: 1,
            body: 1,
            grooming: 1,
            minIncome: 10,
            assets: ['motorbike'],
            lifestyle: ['loyal', 'no_smoke'],
            chemistry: 25
          }
        },
        {
          id: 'genz',
          name: 'Gu Gen Z Sài Gòn',
          badge: 'Trending',
          icon: '🎧',
          desc: 'Cao ráo, có gu thẩm mỹ, biết chăm bản thân, hài hước & EQ tốt',
          state: {
            ageMin: 21,
            ageMax: 29,
            singleMode: 'truly_single',
            regions: ['core', 'inner_active', 'thuduc'],
            education: 3,
            minHeight: 173,
            beauty: 2,
            body: 2,
            grooming: 3,
            minIncome: 15,
            assets: ['motorbike', 'no_bad_debt'],
            lifestyle: ['no_smoke', 'high_eq', 'humorous', 'lifestyle_vibe'],
            chemistry: 15
          }
        },
        {
          id: 'marriage',
          name: 'Ổn định cưới liền',
          badge: 'Nghiêm túc',
          icon: '💍',
          desc: 'Sự nghiệp vững, tích lũy tài chính, không nhậu nhẹt, chung thủy',
          state: {
            ageMin: 27,
            ageMax: 36,
            singleMode: 'truly_single',
            regions: ['all'],
            education: 3,
            minHeight: 168,
            beauty: 1,
            body: 2,
            grooming: 2,
            minIncome: 25,
            assets: ['savings', 'no_bad_debt', 'house'],
            lifestyle: ['no_smoke', 'low_alcohol', 'loyal', 'ambitious', 'high_eq'],
            chemistry: 18
          }
        },
        {
          id: 'fantasy',
          name: 'Tổng tài ngôn tình',
          badge: 'Hardcore',
          icon: '👑',
          desc: '1m80+, visual nam thần, 6 múi, thu nhập trăm triệu, nhà xe đầy đủ',
          state: {
            ageMin: 26,
            ageMax: 35,
            singleMode: 'truly_single',
            regions: ['core', 'thuduc'],
            education: 4,
            minHeight: 180,
            beauty: 4,
            body: 5,
            grooming: 4,
            minIncome: 80,
            assets: ['car', 'house', 'savings', 'family_wealth'],
            lifestyle: ['no_smoke', 'low_alcohol', 'high_eq', 'loyal', 'ambitious', 'cooking'],
            chemistry: 10
          }
        }
      ];
    }

    // Chế độ Tìm Bạn Gái (Nữ)
    return [
      {
        id: 'realistic',
        name: 'Dễ tính thực tế',
        badge: 'Thực tế',
        icon: '🌸',
        desc: 'Dễ thương, sống tình cảm, hòa đồng, hợp nói chuyện',
        state: {
          ageMin: 20,
          ageMax: 30,
          singleMode: 'truly_single',
          regions: ['all'],
          education: 1,
          minHeight: 153,
          beauty: 1,
          body: 1,
          grooming: 1,
          minIncome: 8,
          assets: ['motorbike'],
          lifestyle: ['loyal', 'no_smoke'],
          chemistry: 25
        }
      },
      {
        id: 'genz',
        name: 'Gu Gen Z Sài Gòn',
        badge: 'Trending',
        icon: '🧋',
        desc: 'Xinh xắn có gu, dáng cân đối, độc lập tài chính, thích cafe chill',
        state: {
          ageMin: 20,
          ageMax: 27,
          singleMode: 'truly_single',
          regions: ['core', 'inner_active', 'thuduc'],
          education: 3,
          minHeight: 158,
          beauty: 2,
          body: 3,
          grooming: 3,
          minIncome: 12,
          assets: ['no_bad_debt'],
          lifestyle: ['no_smoke', 'high_eq', 'humorous', 'lifestyle_vibe'],
          chemistry: 15
        }
      },
      {
        id: 'marriage',
        name: 'Ổn định cưới liền',
        badge: 'Nghiêm túc',
        icon: '💍',
        desc: 'Học thức tốt, tinh tế, biết chăm lo gia đình & quản lý tài chính',
        state: {
          ageMin: 23,
          ageMax: 31,
          singleMode: 'truly_single',
          regions: ['all'],
          education: 3,
          minHeight: 155,
          beauty: 2,
          body: 2,
          grooming: 2,
          minIncome: 15,
          assets: ['savings', 'no_bad_debt'],
          lifestyle: ['no_smoke', 'low_alcohol', 'cooking', 'high_eq', 'loyal'],
          chemistry: 20
        }
      },
      {
        id: 'fantasy',
        name: 'Bạch phú mỹ ngôn tình',
        badge: 'Hardcore',
        icon: '💎',
        desc: '1m66+, visual cực phẩm, dáng chuẩn model, học vấn top, gia thế khủng',
        state: {
          ageMin: 21,
          ageMax: 28,
          singleMode: 'truly_single',
          regions: ['core', 'thuduc'],
          education: 4,
          minHeight: 166,
          beauty: 5,
          body: 5,
          grooming: 5,
          minIncome: 45,
          assets: ['car', 'house', 'savings', 'family_wealth'],
          lifestyle: ['no_smoke', 'low_alcohol', 'cooking', 'high_eq', 'loyal', 'healthy_active'],
          chemistry: 10
        }
      }
    ];
  }

  // =========================================================================
  // 4. HÀM TÍNH XÁC SUẤT CÓ ĐIỀU KIỆN THEO TỪNG NĂM TUỔI
  // =========================================================================

  /** Xác suất độc thân theo tuổi a (Logistic Survival khớp GSO 2024 TP.HCM) */
  function probSingleAtAge(age, sex, scopeId, singleMode) {
    if (singleMode === 'any') return 1.0;

    const pop = POPULATIONS[scopeId] || POPULATIONS.new_hcmc;
    const medianMarriage = pop.marriageMedianAge[sex]; // Nam 31.5 / 30.7; Nữ 28.8 / 27.9
    // Điểm uốn a50 thấp hơn tuổi kết hôn TB lần đầu ~0.6 năm do phân phối lệch phải
    const a50 = medianMarriage - 0.65;
    const k = sex === 'male' ? 3.15 : 2.95;
    const pNeverAsymptote = sex === 'male' ? 0.085 : 0.105;

    const pNeverMarried = pNeverAsymptote + (1.0 - pNeverAsymptote) / (1.0 + Math.exp((age - a50) / k));

    if (singleMode === 'never_married') {
      return clamp01(pNeverMarried);
    }

    // Tỷ lệ ly hôn / ly thân tăng dần theo tuổi (GSO 2024)
    const pDivorced = age < 23 ? 0.004 : clamp(0.006 + 0.068 * sigmoid((age - 35) / 5.5), 0.004, 0.08);

    if (singleMode === 'legally_single') {
      return clamp01(pNeverMarried + pDivorced * (1.0 - pNeverMarried));
    }

    // truly_single: Chưa kết hôn VÀ hiện không đang trong mối quan hệ yêu đương
    // Khảo sát thanh niên đô thị: khoảng 36-42% người chưa cưới ở tuổi 20-32 đang có người yêu
    const datingPeak = 0.40 * Math.exp(-Math.pow((age - 25.5) / 9.5, 2));
    const pNotCurrentlyDating = clamp(1.0 - Math.max(0.16, datingPeak), 0.56, 0.84);
    const basePool = pNeverMarried + 0.65 * pDivorced * (1.0 - pNeverMarried);
    return clamp01(basePool * pNotCurrentlyDating);
  }

  /** Xác suất học vấn >= level tại tuổi a (có cohort effect & độ trễ tuổi tốt nghiệp) */
  function probEducationAtAge(age, sex, scopeId, eduLevel, regionEduMult) {
    if (eduLevel <= 0) return 1.0;
    const base = EDUCATION_LEVELS[eduLevel].baseProb;
    const pop = POPULATIONS[scopeId] || POPULATIONS.new_hcmc;

    // Nữ có tỷ lệ tốt nghiệp ĐH tại VN nhỉnh hơn nam nhẹ (~1.04x theo GSO)
    const sexAdj = eduLevel >= 3 ? (sex === 'female' ? 1.04 : 0.96) : 1.0;

    // Hiệu ứng thế hệ (người sinh trước 1985 ít học ĐH hơn thế hệ 9x/Gen Z)
    let cohortFactor = 1.0;
    if (age >= 36) {
      cohortFactor = Math.max(0.58, 1.0 - (age - 35) * 0.016);
    } else if (age <= 24) {
      // Độ trễ tuổi tốt nghiệp: tuổi 18-21 chưa kịp tốt nghiệp ĐH/ThS
      if (eduLevel === 3 || eduLevel === 4) {
        cohortFactor = age < 22 ? clamp(0.12 + (age - 18) * 0.22, 0.1, 0.85) : 1.06;
      } else if (eduLevel === 5) {
        // Thạc sĩ/Tiến sĩ gần như hiếm dưới 24 tuổi
        cohortFactor = age < 23 ? 0.05 : age < 25 ? 0.35 : 0.95;
      } else {
        cohortFactor = 1.08;
      }
    } else {
      // Nhóm 25-35 là đỉnh học vấn cao của TP.HCM
      cohortFactor = eduLevel === 5 ? 1.15 : 1.08;
    }

    const p = base * pop.eduFactor * regionEduMult * sexAdj * cohortFactor;
    return clamp(p, 0.001, 0.96);
  }

  /** Chiều cao trung bình theo tuổi a (có secular trend thế hệ) */
  function meanHeightAtAge(age, sex) {
    const hp = HEIGHT_PARAMS[sex];
    const drop = Math.min(hp.maxAgeDrop, Math.max(0, age - 24) * hp.ageSlope);
    return hp.meanYoung - drop;
  }

  /** Trung vị thu nhập hàng tháng (triệu VND) có điều kiện theo tuổi (Mincer), học vấn & khu vực */
  function conditionalIncomeMedian(age, sex, scopeId, eduLevel, regionIncomeMult) {
    const pop = POPULATIONS[scopeId] || POPULATIONS.new_hcmc;
    const ip = INCOME_PARAMS[sex];

    // Đường cong Mincer (Mincer earnings profile): tăng theo kinh nghiệm, đạt đỉnh 39-45 tuổi
    let mincer;
    if (age < 22) {
      // Sinh viên / mới đi làm
      mincer = 0.45 + (age - 18) * 0.075;
    } else {
      const dx = Math.min(age, 55) - 27;
      mincer = Math.exp(0.052 * dx - 0.00145 * dx * dx);
    }

    const eduBoost = EDUCATION_LEVELS[eduLevel] ? EDUCATION_LEVELS[eduLevel].incomeBoost : 1.0;
    return ip.baseMedianOldSG * pop.incomeFactor * regionIncomeMult * mincer * eduBoost;
  }

  /** Tính thông số khu vực gộp khi người dùng chọn 1 hoặc nhiều cụm khu vực */
  function computeRegionAggregate(scopeId, selectedRegions) {
    const pop = POPULATIONS[scopeId] || POPULATIONS.new_hcmc;
    if (!selectedRegions || selectedRegions.length === 0 || selectedRegions.includes('all')) {
      return { share: 1.0, incomeMult: 1.0, eduMult: 1.0, isAll: true };
    }
    const valid = pop.regions.filter((r) => selectedRegions.includes(r.id));
    if (valid.length === 0 || valid.length === pop.regions.length) {
      return { share: 1.0, incomeMult: 1.0, eduMult: 1.0, isAll: true };
    }
    const share = valid.reduce((acc, r) => acc + r.share, 0);
    const incomeMult = valid.reduce((acc, r) => acc + r.share * r.incomeMult, 0) / share;
    const eduMult = valid.reduce((acc, r) => acc + r.share * r.eduMult, 0) / share;
    return { share: clamp01(share), incomeMult, eduMult, isAll: false };
  }

  /**
   * Tính xác suất Ngoại hình có điều chỉnh tương quan (Gaussian Copula / Halo Factor)
   * và điều chỉnh theo độ tuổi + tầng lớp đô thị/học vấn (Age-BMI & Urban Grooming Gradient):
   * - HCDC TP.HCM: tỷ lệ thừa cân béo phì 37,1% tính chung 18–69t, trong đó nhóm trẻ 18–32t
   *   có tỷ lệ BMI chuẩn cao hơn đáng kể so với nhóm trung niên 45–69t.
   * - Người học ĐH+ ở khu vực nội thành có xác suất grooming/smart-casual cao hơn bình quân toàn dân.
   * - Giữa Nhan sắc, Vóc dáng và Grooming có tương quan dương (rho_eff ≈ 0.34).
   */
  function computeAppearanceProb(pHeight, sex, beautyIdx, bodyIdx, groomingIdx, age, eduLevel, regionIncomeMult) {
    const pBeauty = BEAUTY_LEVELS[sex][beautyIdx].prob;
    let pBody = BODY_LEVELS[sex][bodyIdx].prob;
    let pGroom = GROOMING_LEVELS[sex][groomingIdx].prob;

    // Điều chỉnh vóc dáng theo độ tuổi (Age-BMI gradient)
    if (bodyIdx >= 1 && bodyIdx <= 4) {
      const ageBodyMult = age <= 28 ? 1.28 : age <= 34 ? 1.12 : age <= 42 ? 0.92 : 0.74;
      pBody = clamp(pBody * ageBodyMult, 0.015, 0.90);
    } else if (bodyIdx === 5) {
      const ageEliteMult = age <= 32 ? 1.20 : age <= 40 ? 0.95 : 0.60;
      pBody = clamp(pBody * ageEliteMult, 0.005, 0.04);
    }

    // Điều chỉnh grooming theo học vấn & mức sống đô thị (Urban Socioeconomic Gradient)
    if (groomingIdx >= 1 && groomingIdx <= 4) {
      const eduGroomMult = eduLevel >= 4 ? 1.52 : eduLevel === 3 ? 1.35 : eduLevel === 2 ? 1.16 : 1.0;
      const urbanMult = clamp(regionIncomeMult || 1.0, 0.85, 1.24);
      const youthMult = age <= 32 ? 1.15 : 0.94;
      pGroom = clamp(pGroom * eduGroomMult * urbanMult * youthMult, 0.015, 0.94);
    } else if (groomingIdx === 5) {
      const eliteUrban = (eduLevel >= 3 ? 1.35 : 1.0) * clamp(regionIncomeMult || 1.0, 0.85, 1.28);
      pGroom = clamp(pGroom * eliteUrban, 0.008, 0.06);
    }

    // Tương quan dương giữa (Vóc dáng, Ăn mặc, Nhan sắc): tránh phạt kép vô lý
    // P(A ∩ B ∩ C) bảo toàn biên qua hệ số Copula
    const traits = [pBeauty, pBody, pGroom].sort((a, b) => a - b);
    const pJointStyle =
      traits[0] *
      Math.pow(traits[1], 1 - 0.34) *
      Math.pow(traits[2], 1 - 0.30);

    // Chiều cao hầu như độc lập với grooming/body, chỉ có halo cực nhẹ với nhan sắc nam (~0.07)
    const heightCorr = sex === 'male' && beautyIdx >= 2 ? 0.07 : 0.03;
    const pTotal =
      pHeight <= pJointStyle
        ? pHeight * Math.pow(pJointStyle, 1 - heightCorr)
        : pJointStyle * Math.pow(pHeight, 1 - heightCorr);

    return {
      pTotal: clamp01(pTotal),
      pHeight,
      pBeauty,
      pBody,
      pGroom,
      pJointStyle: clamp01(pJointStyle)
    };
  }

  /**
   * Tính xác suất Lối sống & Tính cách (có hiệu chỉnh Socioeconomic Health Gradient
   * và General Factor of Personality Copula rho ≈ 0.36 — Musek 2007 / Van der Linden 2010):
   * Các phẩm chất tâm lý tích cực (EQ, hài hước, chung thủy, chí tiến thủ, sống lành mạnh)
   * có tương quan dương đáng kể thay vì độc lập tuyệt đối.
   */
  function computeLifestyleProb(selectedLifestyle, sex, bodyIdx, eduLevel, minIncome) {
    if (!selectedLifestyle || selectedLifestyle.length === 0) {
      return { pTotal: 1.0, perItem: {} };
    }
    const perItem = {};
    const set = new Set(selectedLifestyle);
    const probs = [];

    for (const item of LIFESTYLE_CONFIG) {
      if (!set.has(item.id)) continue;
      let p = item.baseProb[sex];

      // Hiệu chỉnh tương quan hành vi sức khỏe & trình độ học vấn (GATS / WHO STEPS)
      if (item.id === 'no_smoke' && sex === 'male') {
        const eduSmokeMult = eduLevel >= 4 ? 1.28 : eduLevel === 3 ? 1.20 : eduLevel === 2 ? 1.08 : 1.0;
        p = Math.min(0.86, p * eduSmokeMult);
      }
      if (item.id === 'healthy_active') {
        if (bodyIdx >= 5) p = 0.96;
        else if (bodyIdx === 4) p = 0.90;
        else if (bodyIdx === 3) p = 0.84;
        else if (bodyIdx === 2) p = Math.min(0.66, p * 1.50);
      }
      if (item.id === 'low_alcohol' && set.has('no_smoke') && sex === 'male') {
        p = Math.min(0.84, p * 1.32);
      }
      if (item.id === 'ambitious') {
        if (minIncome >= 30 || eduLevel >= 4) p = Math.min(0.88, p * 1.48);
        else if (minIncome >= 15 || eduLevel >= 3) p = Math.min(0.78, p * 1.28);
      }
      if (item.id === 'high_eq' && eduLevel >= 3) {
        p = Math.min(0.55, p * 1.18);
      }

      const cp = clamp01(p);
      perItem[item.id] = cp;
      probs.push(cp);
    }

    // Copula General Factor of Personality (rho_eff = 0.36) tránh phạt kép khi tick nhiều ô
    probs.sort((a, b) => a - b);
    let joint = 1.0;
    for (let i = 0; i < probs.length; i++) {
      if (i === 0) joint *= probs[i];
      else joint *= Math.pow(probs[i], 1 - 0.36);
    }

    return { pTotal: clamp01(joint), perItem };
  }

  /**
   * Tính xác suất Tài sản có điều kiện dựa trên tuổi & thu nhập kỳ vọng sau khi lọc thu nhập
   */
  function computeAssetsProb(selectedAssets, sex, age, expIncome, eduLevel) {
    if (!selectedAssets || selectedAssets.length === 0) {
      return { pTotal: 1.0, perItem: {} };
    }
    const set = new Set(selectedAssets);
    const probs = [];
    const perItem = {};

    for (const asset of ASSETS_CONFIG) {
      if (!set.has(asset.id)) continue;
      const p = asset.probFn(sex, age, expIncome, eduLevel);
      perItem[asset.id] = p;
      probs.push(p);
    }

    // Các tài sản lớn (ô tô, nhà, tiết kiệm, gia đình khá giả) tương quan dương mạnh với nhau!
    probs.sort((a, b) => a - b);
    let joint = 1.0;
    for (let i = 0; i < probs.length; i++) {
      if (i === 0) joint *= probs[i];
      else joint *= Math.pow(probs[i], 1 - 0.30); // Copula tài sản rho_eff = 0.30
    }
    return { pTotal: clamp01(joint), perItem };
  }

  // =========================================================================
  // 5. ĐỘNG CƠ ĐÁNH GIÁ CHÍNH (EVALUATE MODEL - PHỄU 7 BƯỚC)
  // =========================================================================

  function evaluateModel(state) {
    const scopeId = state.populationScope || 'new_hcmc';
    const sex = state.targetSex || 'male';
    const pop = POPULATIONS[scopeId] || POPULATIONS.new_hcmc;
    const ageDist = SINGLE_YEAR_AGE_DIST[scopeId] || SINGLE_YEAR_AGE_DIST.new_hcmc;

    const totalPop = pop.total;
    const targetSexPop = totalPop * pop.sexRatio[sex];

    const ageMin = clamp(Math.round(state.ageMin), 18, 60);
    const ageMax = clamp(Math.round(Math.max(ageMin, state.ageMax)), 18, 60);

    const reg = computeRegionAggregate(scopeId, state.regions);
    const eduLevel = clamp(state.education || 0, 0, 5);
    const minHeight = state.minHeight;
    const beautyIdx = clamp(state.beauty || 0, 0, 5);
    const bodyIdx = clamp(state.body || 0, 0, 5);
    const groomingIdx = clamp(state.grooming || 0, 0, 5);
    const minIncome = Math.max(0, state.minIncome || 0);
    const selectedAssets = state.assets || [];
    const selectedLifestyle = state.lifestyle || [];
    const chemistryPct = clamp(state.chemistry !== undefined ? state.chemistry : 15, 1, 100);

    const ip = INCOME_PARAMS[sex];
    const hp = HEIGHT_PARAMS[sex];

    // Tích phân số học chính xác theo từng năm tuổi a ∈ [ageMin, ageMax]
    let sumStep2 = 0; // Tuổi + Độc thân + Khu vực
    let sumStep3 = 0; // + Học vấn
    let sumStep4 = 0; // + Ngoại hình
    let sumStep5 = 0; // + Tài chính & Tài sản
    let sumStep6 = 0; // + Lối sống & Tính cách

    // Các chỉ số trung bình có trọng số để hiển thị trực quan trên biểu đồ mini
    let ageWeightSum = 0;
    let weightedMeanHeight = 0;
    let weightedHeightProb = 0;
    let weightedSingleProb = 0;
    let weightedEduProb = 0;
    let weightedIncomeMedian = 0;
    let weightedIncomeProb = 0;
    let weightedAssetProb = 0;

    const lifestyleEval = computeLifestyleProb(selectedLifestyle, sex, bodyIdx, eduLevel, minIncome);

    for (let a = ageMin; a <= ageMax; a++) {
      const wAge = ageDist[a] || 0;
      if (wAge <= 0) continue;

      const pSingle = probSingleAtAge(a, sex, scopeId, state.singleMode || 'truly_single');
      const w2 = wAge * pSingle * reg.share;

      const pEdu = probEducationAtAge(a, sex, scopeId, eduLevel, reg.eduMult);
      const w3 = w2 * pEdu;

      const muH = meanHeightAtAge(a, sex);
      const pHeight = minHeight <= hp.minSlider ? 1.0 : normalSurvival(minHeight, muH, hp.sd);
      const appEval = computeAppearanceProb(pHeight, sex, beautyIdx, bodyIdx, groomingIdx, a, eduLevel, reg.incomeMult);
      const w4 = w3 * appEval.pTotal;

      // Hiệu chỉnh tương quan nhẹ giữa Fashionista/Grooming cao & thu nhập
      const groomIncomeMult = groomingIdx >= 5 ? 1.35 : groomingIdx === 4 ? 1.15 : 1.0;
      const condMedian = conditionalIncomeMedian(a, sex, scopeId, eduLevel, reg.incomeMult) * groomIncomeMult;
      const pIncome = minIncome <= 0 ? 1.0 : logNormalParetoSurvival(minIncome, condMedian, ip.sigma, ip.paretoAlpha);

      const expInc = conditionalExpectedIncome(minIncome, condMedian, ip.sigma);
      const assetEval = computeAssetsProb(selectedAssets, sex, a, expInc, eduLevel);
      const w5 = w4 * pIncome * assetEval.pTotal;

      const w6 = w5 * lifestyleEval.pTotal;

      sumStep2 += w2;
      sumStep3 += w3;
      sumStep4 += w4;
      sumStep5 += w5;
      sumStep6 += w6;

      ageWeightSum += wAge;
      weightedSingleProb += wAge * pSingle;
      weightedMeanHeight += wAge * muH;
      weightedHeightProb += wAge * pHeight;
      weightedEduProb += w2 * pEdu;
      weightedIncomeMedian += w3 * condMedian;
      weightedIncomeProb += w3 * pIncome;
      weightedAssetProb += w3 * assetEval.pTotal;
    }

    const avgSingleProb = ageWeightSum > 0 ? weightedSingleProb / ageWeightSum : 0;
    const avgMeanHeight = ageWeightSum > 0 ? weightedMeanHeight / ageWeightSum : hp.meanYoung;
    const avgHeightProb = ageWeightSum > 0 ? weightedHeightProb / ageWeightSum : 1;
    const avgEduProb = sumStep2 > 0 ? weightedEduProb / sumStep2 : 0;
    const avgCondIncomeMedian = sumStep3 > 0 ? weightedIncomeMedian / sumStep3 : ip.baseMedianOldSG;
    const avgIncomeProb = sumStep3 > 0 ? weightedIncomeProb / sumStep3 : 1;
    const avgAssetProb = sumStep3 > 0 ? weightedAssetProb / sumStep3 : 1;

    // Quy đổi sang số lượng người thực tế cho Phễu 7 bước
    const n1 = targetSexPop;
    const n2 = targetSexPop * sumStep2;
    const n3 = targetSexPop * sumStep3;
    const n4 = targetSexPop * sumStep4;
    const n5 = targetSexPop * sumStep5;
    const n6 = targetSexPop * sumStep6;
    const n7 = n6 * (chemistryPct / 100);

    const safeRate = (curr, prev) => (prev > 0 ? clamp01(curr / prev) : 0);

    const funnel = [
      {
        step: 1,
        id: 'gender',
        label: sex === 'male' ? 'Nam giới tại khu vực' : 'Nữ giới tại khu vực',
        shortLabel: sex === 'male' ? 'Nam giới' : 'Nữ giới',
        detail: `${(pop.sexRatio[sex] * 100).toFixed(1)}% trong ${(totalPop / 1e6).toFixed(2)} triệu dân`,
        count: n1,
        pctOfTarget: 100,
        stepRetention: pop.sexRatio[sex] * 100
      },
      {
        step: 2,
        id: 'demographics',
        label: 'Độ tuổi, Độc thân & Khu vực',
        shortLabel: 'Tuổi & Độc thân',
        detail: `${ageMin}–${ageMax} tuổi · Độc thân ~${(avgSingleProb * 100).toFixed(1)}% · Khu vực ${(reg.share * 100).toFixed(0)}%`,
        count: n2,
        pctOfTarget: (n2 / n1) * 100,
        stepRetention: safeRate(n2, n1) * 100
      },
      {
        step: 3,
        id: 'education',
        label: 'Trình độ Học vấn',
        shortLabel: 'Học vấn',
        detail: `${EDUCATION_LEVELS[eduLevel].label} (đạt ~${(avgEduProb * 100).toFixed(1)}% nhóm tuổi này)`,
        count: n3,
        pctOfTarget: (n3 / n1) * 100,
        stepRetention: safeRate(n3, n2) * 100
      },
      {
        step: 4,
        id: 'appearance',
        label: 'Ngoại hình & Phong cách',
        shortLabel: 'Ngoại hình',
        detail: `Cao ≥${minHeight}cm (${(avgHeightProb * 100).toFixed(1)}%) · Visual · Vóc dáng · Grooming`,
        count: n4,
        pctOfTarget: (n4 / n1) * 100,
        stepRetention: safeRate(n4, n3) * 100
      },
      {
        step: 5,
        id: 'finance',
        label: 'Tài chính & Tài sản',
        shortLabel: 'Tài chính',
        detail:
          minIncome > 0
            ? `≥${minIncome}tr/tháng (${(avgIncomeProb * 100).toFixed(1)}% có ĐK)${selectedAssets.length ? ` + ${selectedAssets.length} tài sản` : ''}`
            : selectedAssets.length
            ? `${selectedAssets.length} tiêu chí tài sản`
            : 'Không giới hạn tài chính',
        count: n5,
        pctOfTarget: (n5 / n1) * 100,
        stepRetention: safeRate(n5, n4) * 100
      },
      {
        step: 6,
        id: 'lifestyle',
        label: 'Lối sống & Tính cách',
        shortLabel: 'Lối sống',
        detail:
          selectedLifestyle.length > 0
            ? `${selectedLifestyle.length} tiêu chí lối sống & tính cách`
            : 'Không lọc thêm lối sống',
        count: n6,
        pctOfTarget: (n6 / n1) * 100,
        stepRetention: safeRate(n6, n5) * 100
      },
      {
        step: 7,
        id: 'chemistry',
        label: 'Hợp tần số hai chiều',
        shortLabel: 'Hợp tần số',
        detail: `Ước lượng ${chemistryPct}% rung động & hợp tính cả 2 phía`,
        count: n7,
        pctOfTarget: (n7 / n1) * 100,
        stepRetention: chemistryPct
      }
    ];

    const finalPctOfTarget = (n7 / n1) * 100;
    const finalPctOfSingleAge = n2 > 0 ? (n7 / n2) * 100 : 0;
    const oneInX = n7 > 0 ? Math.round(n1 / n7) : Infinity;
    const delulu = evaluateDeluluMeter(finalPctOfTarget, n7, sex, pop.shortName);

    return {
      totalPop,
      targetSexPop: n1,
      finalCount: n7,
      preChemistryCount: n6,
      finalPctOfTarget,
      finalPctOfSingleAge,
      oneInX,
      funnel,
      delulu,
      diagnostics: {
        ageShare: ageWeightSum,
        avgSingleProb,
        regionShare: reg.share,
        avgEduProb,
        avgMeanHeight,
        heightSD: hp.sd,
        heightZ: (minHeight - avgMeanHeight) / hp.sd,
        avgHeightProb,
        avgCondIncomeMedian,
        incomeSigma: ip.sigma,
        paretoAlpha: ip.paretoAlpha,
        avgIncomeProb,
        avgAssetProb,
        lifestyleProb: lifestyleEval.pTotal,
        lifestylePerItem: lifestyleEval.perItem
      }
    };
  }

  // =========================================================================
  // 6. DELULU METER (THANG ĐO ĐỘ ẢO TƯỞNG THEO THANG LOGARIT)
  // =========================================================================

  function evaluateDeluluMeter(pctOfTarget, count, sex, cityShortName) {
    // Thang điểm logarit hiệu chuẩn theo độ hiếm ứng viên thực tế tại TP.HCM:
    // ~30.000 người -> ~15 (Chân chạm đất)
    // ~3.000 người  -> ~34 (Gu chuẩn & thực tế)
    // ~400 người    -> ~51 (Kỹ tính Sài Thành)
    // ~80 người     -> ~64 (Delulu nhẹ nhàng)
    // ~15 người     -> ~78 (Delulu cấp độ cao)
    // <= 3 người    -> ~92-100 (Chúa tể Delulu)
    const logCount = Math.log10(Math.max(count, 0.05));
    const score = clamp(Math.round(101 - logCount * 19.2), 4, 100);
    const partnerWord = sex === 'male' ? 'bạn trai' : 'bạn gái';
    const rounded = formatPeopleCount(count);

    if (score <= 22) {
      return {
        score,
        tier: 1,
        label: 'Chân Chạm Đất',
        emoji: '🌿',
        color: '#22c55e',
        comment: `Quá thực tế! Ở ${cityShortName} có tới khoảng ${rounded} ${partnerWord} hợp gu — ra quán cà phê cuối tuần cũng dễ đụng mặt!`
      };
    }
    if (score <= 40) {
      return {
        score,
        tier: 2,
        label: 'Gu Chuẩn & Thực Tế',
        emoji: '✨',
        color: '#38bdf8',
        comment: `Tiêu chuẩn rõ ràng và hoàn toàn khả thi (${rounded} người). Chịu khó mở rộng vòng tròn bạn bè là sớm chốt đơn!`
      };
    }
    if (score <= 58) {
      return {
        score,
        tier: 3,
        label: 'Kỹ Tính Sài Thành',
        emoji: '🧐',
        color: '#a78bfa',
        comment: `Khá kén chọn nha — chỉ còn khoảng ${rounded} ứng viên giữa biển người ${cityShortName}. Gặp được là hơi bị "trúng số nhỏ" đấy!`
      };
    }
    if (score <= 74) {
      return {
        score,
        tier: 4,
        label: 'Delulu Nhẹ Nhàng',
        emoji: '☁️',
        color: '#f59e0b',
        comment: `Hơi mơ mộng rồi nha! Cả ${cityShortName} chỉ lọt tầm ${rounded} người — khó hơn tìm chỗ đậu xe Q1 tối thứ 7!`
      };
    }
    if (score <= 89) {
      return {
        score,
        tier: 5,
        label: 'Delulu Cấp Độ Cao',
        emoji: '🦄',
        color: '#fb7185',
        comment: `Báo động đỏ! Chỉ còn khoảng ${rounded} người trên toàn ${cityShortName}. Bạn đang săn "kỳ lân" thật sự — thử nới 1 bậc bên dưới nhé!`
      };
    }
    return {
      score,
      tier: 6,
      label: 'Chúa Tể Delulu',
      emoji: '🛸',
      color: '#ef4444',
      comment:
        count < 1
          ? `Xác suất < 1 người ở ${cityShortName}! Người này hiện đang sống trong tiểu thuyết ngôn tình hoặc phải order từ Sao Hỏa!`
          : `Cả siêu đô thị ${cityShortName} chỉ đếm trên đầu ngón tay (~${rounded} người). Gặp ngoài đời nhớ giữ thật chặt nha!`
    };
  }

  // =========================================================================
  // 7. GỢI Ý "NỚI TIÊU CHUẨN" THÔNG MINH (COUNTERFACTUAL SENSITIVITY TOP 3)
  // =========================================================================

  function computeSmartRelaxations(state, baseResult) {
    const sex = state.targetSex || 'male';
    const hp = HEIGHT_PARAMS[sex];
    const currentCount = baseResult.finalCount;
    const candidates = [];

    function testCandidate(id, title, actionDesc, patch) {
      const nextState = Object.assign({}, state, patch);
      const nextRes = evaluateModel(nextState);
      const gain = nextRes.finalCount - currentCount;
      const ratio = currentCount > 1e-6 ? nextRes.finalCount / currentCount : nextRes.finalCount > 0 ? 999 : 1;
      if (gain > 0.05 && ratio > 1.06) {
        candidates.push({
          id,
          title,
          actionDesc,
          patch,
          gain,
          newCount: nextRes.finalCount,
          ratio
        });
      }
    }

    // 1. Nới chiều cao 1 bậc (-3 hoặc -4 cm)
    if (state.minHeight > hp.minSlider) {
      const step = state.minHeight >= hp.meanYoung + 5 ? 4 : 3;
      const nextH = Math.max(hp.minSlider, state.minHeight - step);
      testCandidate(
        'height',
        'Chiều cao',
        `Hạ từ ≥${state.minHeight}cm → ≥${nextH}cm`,
        { minHeight: nextH }
      );
    }

    // 2. Nới thu nhập 1 bậc
    if (state.minIncome > 0) {
      let nextInc;
      if (state.minIncome >= 80) nextInc = state.minIncome - 25;
      else if (state.minIncome >= 40) nextInc = state.minIncome - 15;
      else if (state.minIncome >= 20) nextInc = state.minIncome - 6;
      else if (state.minIncome >= 10) nextInc = state.minIncome - 4;
      else nextInc = 0;
      nextInc = Math.max(0, nextInc);
      testCandidate(
        'income',
        'Thu nhập tháng',
        nextInc === 0 ? `Bỏ giới hạn ≥${state.minIncome}tr` : `Hạ từ ≥${state.minIncome}tr → ≥${nextInc}tr`,
        { minIncome: nextInc }
      );
    }

    // 3. Nới nhan sắc 1 bậc
    if (state.beauty > 0) {
      const nextB = state.beauty - 1;
      testCandidate(
        'beauty',
        'Nhan sắc',
        `Từ "${BEAUTY_LEVELS[sex][state.beauty].short}" → "${BEAUTY_LEVELS[sex][nextB].short}"`,
        { beauty: nextB }
      );
    }

    // 4. Nới vóc dáng 1 bậc
    if (state.body > 0) {
      const nextBody = state.body - 1;
      testCandidate(
        'body',
        'Vóc dáng',
        `Từ "${BODY_LEVELS[sex][state.body].short}" → "${BODY_LEVELS[sex][nextBody].short}"`,
        { body: nextBody }
      );
    }

    // 5. Nới Ăn mặc & Grooming 1 bậc
    if (state.grooming > 0) {
      const nextG = state.grooming - 1;
      testCandidate(
        'grooming',
        'Ăn mặc & Grooming',
        `Từ "${GROOMING_LEVELS[sex][state.grooming].short}" → "${GROOMING_LEVELS[sex][nextG].short}"`,
        { grooming: nextG }
      );
    }

    // 6. Nới học vấn 1 bậc
    if (state.education > 0) {
      const nextE = state.education - 1;
      testCandidate(
        'education',
        'Học vấn',
        `Từ "${EDUCATION_LEVELS[state.education].short}" → "${EDUCATION_LEVELS[nextE].short}"`,
        { education: nextE }
      );
    }

    // 7. Mở rộng độ tuổi ±2 tuổi
    if (state.ageMax - state.ageMin < 16) {
      const nextMin = Math.max(18, state.ageMin - 2);
      const nextMax = Math.min(60, state.ageMax + 2);
      if (nextMin !== state.ageMin || nextMax !== state.ageMax) {
        testCandidate(
          'age',
          'Khung độ tuổi',
          `Mở rộng từ ${state.ageMin}–${state.ageMax}t → ${nextMin}–${nextMax}t`,
          { ageMin: nextMin, ageMax: nextMax }
        );
      }
    }

    // 8. Mở rộng khu vực nếu đang giới hạn
    if (state.regions && !state.regions.includes('all') && state.regions.length > 0) {
      testCandidate(
        'regions',
        'Khu vực sinh sống',
        'Mở rộng ra toàn thành phố (không giới hạn quận)',
        { regions: ['all'] }
      );
    }

    // 9. Thử bỏ từng tiêu chí tài sản đang bật
    for (const assetId of state.assets || []) {
      const cfg = ASSETS_CONFIG.find((a) => a.id === assetId);
      if (!cfg) continue;
      testCandidate(
        `asset_${assetId}`,
        `Tài sản: ${cfg.short}`,
        `Bỏ yêu cầu bắt buộc "${cfg.short}"`,
        { assets: state.assets.filter((x) => x !== assetId) }
      );
    }

    // 10. Thử bỏ từng tiêu chí lối sống đang bật
    for (const lsId of state.lifestyle || []) {
      const cfg = LIFESTYLE_CONFIG.find((l) => l.id === lsId);
      if (!cfg) continue;
      testCandidate(
        `lifestyle_${lsId}`,
        `Lối sống: ${cfg.short}`,
        `Bỏ yêu cầu bắt buộc "${cfg.short}"`,
        { lifestyle: state.lifestyle.filter((x) => x !== lsId) }
      );
    }

    // 11. Nới tình trạng độc thân (chỉ gợi ý nếu đang quá khắt khe)
    if (state.singleMode === 'truly_single') {
      testCandidate(
        'single_mode',
        'Tình trạng độc thân',
        'Mở sang "Độc thân pháp lý (gồm cả người đã ly hôn)"',
        { singleMode: 'legally_single' }
      );
    }

    // Sắp xếp theo tỷ lệ tăng trưởng mạnh nhất (ratio) -> Top 3 tiêu chí cắt nhiều nhất
    candidates.sort((a, b) => b.ratio - a.ratio);
    return candidates.slice(0, 3);
  }

  // =========================================================================
  // 8. ĐỊNH DẠNG SỐ LIỆU THÂN THIỆN TIẾNG VIỆT
  // =========================================================================

  function formatPeopleCount(n) {
    if (!Number.isFinite(n) || n <= 0) return '0';
    if (n < 1) return '< 1';
    if (n < 10) return n.toFixed(1).replace('.', ',');
    if (n >= 1000000) return (n / 1000000).toFixed(2).replace('.', ',') + ' triệu';
    return Math.round(n).toLocaleString('vi-VN');
  }

  function formatPeopleExact(n) {
    if (!Number.isFinite(n) || n <= 0) return '0';
    if (n < 1) return n < 0.01 ? '< 0,01' : n.toFixed(2).replace('.', ',');
    if (n < 10) return n.toFixed(1).replace('.', ',');
    return Math.round(n).toLocaleString('vi-VN');
  }

  function formatPercent(pct) {
    if (!Number.isFinite(pct) || pct <= 0) return '0%';
    if (pct >= 10) return pct.toFixed(1).replace('.', ',') + '%';
    if (pct >= 1) return pct.toFixed(2).replace('.', ',') + '%';
    if (pct >= 0.01) return pct.toFixed(3).replace('.', ',') + '%';
    if (pct >= 0.0001) return pct.toFixed(4).replace('.', ',') + '%';
    return '< 0,0001%';
  }

  function formatOneInX(x) {
    if (!Number.isFinite(x) || x > 50000000) return '1 trong > 50 triệu';
    if (x <= 1) return '1 trong 1';
    return '1 trong ' + Math.round(x).toLocaleString('vi-VN');
  }

  // Export public API
  global.SaigonStatsEngine = {
    POPULATIONS,
    SINGLE_MODES,
    EDUCATION_LEVELS,
    HEIGHT_PARAMS,
    BEAUTY_LEVELS,
    BODY_LEVELS,
    GROOMING_LEVELS,
    INCOME_PARAMS,
    ASSETS_CONFIG,
    LIFESTYLE_CONFIG,
    getPresets,
    evaluateModel,
    computeSmartRelaxations,
    normalPDF,
    normalCDF,
    normalSurvival,
    logNormalParetoSurvival,
    logNormalParetoPDF,
    formatPeopleCount,
    formatPeopleExact,
    formatPercent,
    formatOneInX
  };
})(typeof window !== 'undefined' ? window : globalThis);
