/* lessons.js — nội dung các BUỔI HỌC "Mô hình rủi ro & Cảnh báo sớm" (v2.5). Chỉ nội dung; giao diện ở app.js, kết quả ghi tab History (kind = lesson).
 * REPO CÔNG KHAI: chỉ kiến thức chung + dữ liệu GIẢ LẬP. Không tên/số liệu thật của ngân hàng hay khách hàng, không câu trả lời của người học.
 * Thêm buổi: nối 1 phần tử vào cuối mảng (id không trùng, không đổi id cũ) → node test/lessons.mjs.
 * Khối (blocks): {t:'p',html} · {t:'terms',items:[[thuật ngữ, nghĩa]]} · {t:'like',html} (so sánh đời thường) · {t:'dpd'} (thanh kéo ngày quá hạn)
 *   · {t:'lines',title,note,months,series:[{name,color,values}],row:{name,values},end} (nhiều đường quy về 100 + thanh kéo tháng) · {t:'bars',title,note,labels,values,unit}
 * Câu hỏi: {id,tag,q,kind:'choice',options,answer(chỉ số)} · {kind:'number',answer,tol,unit} · {kind:'text'}; mọi câu có model = đáp án mẫu, chỉ hiện SAU khi nộp. */
(function (root) {
  var LESSONS = [
    {
      id: 'm0-1', module: 'M0 Nhập môn · Buổi 1', title: 'Tín dụng & nợ xấu', minutes: 20,
      core: '"Khách hàng xấu" được định nghĩa thế nào, và vì sao mọi mô hình phụ thuộc vào định nghĩa đó?',
      concept: [
        { t: 'terms', items: [
          ['Rủi ro tín dụng', 'Khả năng khách hàng không trả đủ, đúng hạn.'],
          ['Vỡ nợ', 'Khi điều đó xảy ra, theo một định nghĩa chốt trước.'],
          ['Khả năng trả nợ', 'Tiền bán hàng về có đủ trả gốc và lãi không.'],
          ['DPD', 'Days past due, số ngày quá hạn.']] },
        { t: 'dpd' },
        { t: 'lines', title: 'KH0014: 12 tháng trước khi thành nợ xấu', note: 'Dữ liệu giả lập. Tháng 03/2025 = 100. Kéo thanh để xem từng tháng.',
          months: ['03/2025', '04/2025', '05/2025', '06/2025', '07/2025', '08/2025', '09/2025', '10/2025', '11/2025', '12/2025', '01/2026', '02/2026'],
          series: [
            { name: 'Tiền bán hàng về', color: 'a', values: [16966, 19481, 18077, 19471, 22314, 14157, 14889, 14899, 14313, 12623, 10135, 8814] },
            { name: 'Dư nợ', color: 'b', values: [77025, 74881, 83375, 84585, 84936, 83250, 87241, 88496, 89862, 88683, 86801, 95091] }],
          row: { name: 'Nhóm nợ cao nhất trên CIC', values: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
          end: 'Tháng 03/2026: KH0014 thành nợ xấu.' },
        { t: 'like', html: 'DPD giống <b>nhiệt kế</b>. Tiền về giảm và dư nợ tăng giống <b>ăn kém, sụt cân</b>.' }
      ],
      questions: [
        { id: 'q1', tag: 'Nhớ lại', kind: 'choice', q: 'Khách hàng quá hạn 45 ngày thuộc nhóm nào, đã là nợ xấu chưa?',
          options: ['Nhóm 2, chưa phải nợ xấu', 'Nhóm 2, đã là nợ xấu', 'Nhóm 3, đã là nợ xấu', 'Nhóm 1, chưa phải nợ xấu'], answer: 0,
          model: 'Nhóm 2 (10–90 ngày). Nợ xấu chỉ tính từ nhóm 3 trở lên, tức từ 91 ngày.' },
        { id: 'q2', tag: 'Vì sao', kind: 'text', q: 'Vì sao DPD là chỉ báo TRỄ? Dùng KH0014 để giải thích.',
          model: 'DPD chỉ tăng khi khách đã không trả được, tức là sau khi khả năng trả nợ hỏng. Ở KH0014, từ 08/2025 tiền về đã xuống thấp hơn đầu kỳ và dư nợ tăng dần, nhưng tới 02/2026 nhóm nợ vẫn là 1. Chỉ nhìn nhóm nợ thì mất khoảng nửa năm có thể hành động.' },
        { id: 'q3', tag: 'Áp dụng', kind: 'text', q: 'Đổi định nghĩa "khách hàng xấu" từ nhóm 3+ sang nhóm 2+ thì danh sách khách hàng xấu và mô hình cảnh báo sớm thay đổi thế nào?',
          model: 'Danh sách dài hơn và tỷ lệ xấu cao hơn, vì gồm cả khách chậm trả tạm thời rồi tự hồi. Mô hình học một mục tiêu khác: bắt sớm hơn nhưng dễ báo nhầm hơn. Phải huấn luyện và đặt ngưỡng lại, không so thẳng kết quả với bản cũ. Vì vậy cần chốt định nghĩa trước khi làm mô hình.' }
      ],
      exercise: [
        { t: 'p', html: 'Danh mục giả lập có <b>300 khách hàng</b>. Biểu đồ là số khách hàng <b>mới thành nợ xấu</b> trong từng tháng.' },
        { t: 'bars', title: 'Khách hàng mới thành nợ xấu theo tháng', note: 'Dữ liệu giả lập, 08/2025 → 12/2026.', unit: 'KH',
          labels: ['08/25', '09/25', '10/25', '11/25', '12/25', '01/26', '02/26', '03/26', '04/26', '05/26', '06/26', '07/26', '08/26', '09/26', '10/26', '11/26', '12/26'],
          values: [1, 4, 2, 1, 2, 3, 1, 2, 1, 3, 0, 0, 1, 1, 0, 1, 1] }
      ],
      exerciseQuestions: [
        { id: 'b1', tag: 'Đọc số', kind: 'number', q: 'Tổng cộng bao nhiêu khách hàng thành nợ xấu?', unit: 'KH', answer: 24, tol: 0, model: '24 khách hàng (cộng 17 tháng).' },
        { id: 'b2', tag: 'Đọc số', kind: 'number', q: 'Tỷ lệ xấu nền là bao nhiêu phần trăm?', unit: '%', answer: 8, tol: 0.1, model: '24 / 300 = 8%.' },
        { id: 'b3', tag: 'Diễn giải', kind: 'text', q: 'Một mô hình luôn trả lời "khách hàng này tốt" sẽ đúng bao nhiêu phần trăm? Có dùng được không, vì sao?',
          model: 'Đúng 92%, nhưng vô dụng vì bỏ sót cả 24 khách hàng xấu. Khi tỷ lệ xấu thấp, tỷ lệ đoán đúng chung đánh lừa người đọc. Phải hỏi: bắt được bao nhiêu khách xấu, và báo nhầm bao nhiêu khách tốt?' }
      ]
    }
  ];
  function all(l) { return l.questions.concat(l.exerciseQuestions || []); }
  /** Chấm câu có đáp án máy: true/false; câu tự viết → null. */
  function check(q, a) {
    if (q.kind === 'text') return null;
    if (a == null || String(a).trim() === '') return false;
    if (q.kind === 'choice') return Number(a) === q.answer;
    var n = parseFloat(String(a).replace(',', '.').replace(/[^0-9.\-]/g, ''));
    return !isNaN(n) && Math.abs(n - q.answer) <= (q.tol || 0);
  }
  /** Câu trả lời { id: giá trị } → mục lịch sử gửi lên Sheet. */
  function entry(l, ans, day) {
    var right = 0, auto = 0;
    var answers = all(l).map(function (q) {
      var a = ans[q.id], ok = check(q, a);
      if (ok !== null) { auto++; if (ok) right++; }
      var shown = a == null || a === '' ? '' : q.kind === 'choice' ? q.options[Number(a)] || '' : String(a).trim();
      return { id: q.id, q: q.q, a: shown, ok: ok };
    });
    return { kind: 'lesson', day: day, stage: l.module + ' · ' + l.title, score: right + '/' + auto, lesson: l.id, answers: answers };
  }
  var api = { list: LESSONS, byId: function (id) { return LESSONS.filter(function (l) { return l.id === id; })[0] || null; }, all: all, check: check, entry: entry };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.PVQ_LESSONS = api;
})(typeof window === 'object' ? window : this);
