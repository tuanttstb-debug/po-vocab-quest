# LUẬT CHƠI — PO Banking Vocab Quest (Mùa 1)

> Nguồn chuẩn luật. Đổi luật → sửa bảng này TRƯỚC, rồi sửa `CFG` trong `docs/engine.js`, chạy `node test/core.mjs` (web + CLI dùng chung lõi này).
> Chốt 2026-12-02 (anh duyệt triển khai). Mượn cơ chế từ: Habitica (HP/XP/khiên), Leitner/FSRS (lịch ôn), qwerty-learner (gõ lại từ), earthworm (dùng từ trong câu).

## 1. Nhiệm vụ ngày (5–7 phút)
| Luật | Giá trị |
|---|---|
| Thẻ ôn tới hạn | tối đa 10/ngày (hồi sinh: 20) — ra TRƯỚC |
| Thẻ mới | tối đa 5/ngày của chặng (hồi sinh: 3) + 2/ngày chuyên đề — ra SAU, dạng **nhìn rồi gõ lại**; chỉ ra ở lượt đầu trong ngày |
| Hết thẻ tới hạn + hết thẻ mới | luyện thêm 5 thẻ hộp thấp nhất (vẫn tính giữ chuỗi) |
| **Tồn thẻ** (từ v2.2) | thẻ tới hạn > 20 → nhiệm vụ ngày chỉ 2 thẻ mới của chặng + 1 thẻ chuyên đề (gỡ tồn trước, học mới sau) |
| **Ôn thêm** (từ v2.2) | đã xong nhiệm vụ hôm nay → nút "Ôn thêm": tối đa 10 thẻ **tới hạn** (quá hạn lâu + hộp thấp trước), **không thêm thẻ mới**, bấm lại bao nhiêu lượt cũng được. XP từng thẻ tính bình thường; không cộng thưởng ngày/chuỗi lần nữa. Hết thẻ tới hạn → luyện 5 thẻ hộp thấp nhất |
| **Chuyên đề** (từ v2.2) | kho riêng `stage = 0` "Mô hình rủi ro & Cảnh báo sớm" (khái niệm + thuật ngữ EN cho phỏng vấn; từ 19/12 có 29 thẻ **nhập môn** N-xx ra trước 50 thẻ T-xx) — luôn mở, **2 thẻ mới/ngày** theo thứ tự kho (khớp lịch học M2→M6), ôn theo Leitner như thẻ thường, dùng được trong câu thật. Boss riêng "Model Defense" (§5b), không tính điều kiện mở boss chặng |
| **Học theo chủ đề** (từ v2.4) | khối Chuyên đề chia **10 chủ đề** (§1b), bấm 1 chủ đề → lượt riêng tối đa **10 thẻ** của chủ đề đó: thẻ tới hạn trước → thẻ mới theo thứ tự kho (tối đa **5**) → hết cả hai thì luyện 5 thẻ hộp thấp nhất. XP từng thẻ + lịch Leitner tính bình thường; **không** thay nhiệm vụ ngày (không chuỗi/HP/thưởng ngày, không câu thật). Nhiệm vụ ngày vẫn rải 2 thẻ chuyên đề theo thứ tự kho, bỏ qua thẻ đã học qua chủ đề |
| Dạng bài | 🆕 gõ lại (thẻ mới) · 🔁 nghĩa Việt → gõ cụm Anh (hộp 1–2 gợi ý đủ ký tự, hộp 3+ chỉ chữ đầu) · ✍ điền vào câu ví dụ (hộp 3+) |
| Chấm | bỏ qua hoa/thường, mạo từ a/an/the, gạch nối · sai ≤1 ký tự (≤2 với cụm ≥10 ký tự) = **gần đúng** |
| Câu thật | 1–2 câu về việc hôm nay dùng ≥ 2 từ của kho · 1 lần/ngày |

### 1b. Chủ đề trong kho chuyên đề (từ v2.4, 19/12/2026)
Chia theo **dải id** (không thêm cột Deck) — sửa ở `TOPIC_GROUPS` trong `docs/engine.js`. Thẻ stage 0 nằm ngoài mọi dải → nhóm "Thẻ khác" (chỉ hiện khi có).
| Phần | Chủ đề | Dải id | Lịch `/hoc` |
|---|---|---|---|
| Nhập môn | Tín dụng & nợ xấu | N-01…N-08 | Tuần 0 · 21–22/12 |
| Nhập môn | Thống kê nền | N-09…N-20 | Tuần 0 · 23–24/12 |
| Nhập môn | Học máy nền | N-21…N-25 | Tuần 0 · 25/12 |
| Nhập môn | Vận hành cảnh báo | N-26…N-29 | Tuần 0 · 25–26/12 |
| Chuyên sâu | Dấu hiệu cảnh báo sớm | T-01…T-06 | GĐ1 · ôn lại |
| Chuyên sâu | M2 · Hồi quy | T-07…T-12 | Tuần 1 · 28/12 |
| Chuyên sâu | M3 · Logistic, WoE/IV & nhãn | T-13…T-24 | Tuần 2 · 04/01 |
| Chuyên sâu | M4 · Đánh giá & ngưỡng | T-25…T-36 | Tuần 3 · 11/01 |
| Chuyên sâu | M5 · Cây, boosting & giải thích | T-37…T-42 | Tuần 4 · 18/01 |
| Chuyên sâu | M6 · Theo dõi & quản trị | T-43…T-50 | Tuần 5 · 25/01 |
- Mọi chủ đề **luôn mở** (nhảy thẳng vào M4 cũng được). Chủ đề đầu tiên còn thẻ chưa học được đánh dấu **"Theo lịch"** (đúng chỗ nhiệm vụ ngày đang rải).
- Mỗi dòng hiện: đã học / tổng · thanh 2 lớp (đã học · thuộc hộp 3+) · số thẻ tới hạn của chủ đề.
- Lịch sử: lượt chủ đề ghi tab History loại `quest`, cột stage = "Chủ đề · <tên>". CLI: `node cli.mjs chude` (danh sách) · `chude <id>` (mở lượt) · `chude-answer …`.

## 2. Lịch ôn (Leitner 5 hộp)
| Kết quả | Hộp | Ôn lại sau |
|---|---|---|
| ✅ Đúng | +1 (tối đa 5) | hộp 1: 1 ngày · 2: 2 · 3: 4 · 4: 8 · 5: 16 |
| 🟡 Gần đúng | giữ nguyên (tối thiểu 1) | 1 ngày |
| ❌ Sai | về hộp 1 | 1 ngày |
"Thuộc chắc" = hộp 5.

## 3. Thưởng
| Việc | Thưởng |
|---|---|
| Thẻ đúng / gần đúng | +10 / +5 XP |
| Hoàn thành nhiệm vụ ngày (lần đầu trong ngày) | +20 XP · +5 HP · chuỗi +1 |
| Câu thật (1 lần/ngày) | Web: **XP = điểm AI 0–20** (Gemini chấm: lỗi · đề xuất sửa · bản viết tốt hơn) · AI lỗi → tự chấm +10 · `/eng`: tới +20 theo điểm Claude chấm |
| Bài nói (dán bản chép Win+H vào `/eng`) | tới +30 XP, 1 lần/ngày |
| Chuỗi mỗi 7 ngày | +1 🛡 khiên (giữ tối đa 2) |
| Thắng boss | +100 XP · HP đầy · +1 khiên · mở chặng sau · **phần thưởng thật anh tự đặt** (Google Sheet, tab Stages → cột `reward`) |
Cấp: Intern 0 · Analyst 150 · Associate PO 400 · Product Owner 800 · Senior PO 1.300 · Lead PO 2.000 · Head of Product 3.000 · CPO 4.500 XP.

## 4. Phạt
| Việc | Phạt |
|---|---|
| Thẻ sai | −2 XP (XP không âm) · thẻ về hộp 1 |
| Bỏ 1 ngày (trừ Chủ nhật, ngày nghỉ phép) | có khiên → mất 1 khiên, giữ chuỗi · không khiên → **−10 HP, chuỗi về 0** |
| HP về 0 | **Hồi sinh**: 2 nhiệm vụ tiếp theo gấp đôi thẻ ôn, khóa boss; xong → HP 50. KHÔNG reset cấp/XP/thẻ |
| Thua boss | khóa boss 2 ngày |
| Nghỉ phép | `nghi` / nút Nghỉ phép: 1–14 ngày/lần, chỉ từ hôm nay trở đi (không hồi tố) |

## 5. Boss cuối chặng
- **Mở khi:** đã học đủ 30 thẻ của chặng + ≥ 70% (21 thẻ) đạt hộp 3+ + không đang hồi sinh. Chơi đều thì mở sau ~8–9 ngày.
- **Trận:** 30 câu trộn (nhớ lại / điền câu, chỉ gợi ý chữ đầu) — cần ≥ 80% (24/30) **và** bài viết tiếng Anh theo đề chặng (câu hỏi phỏng vấn/đối thoại của lộ trình) dùng ≥ 6 từ/cụm của chặng.
- Nộp bài boss trên web → AI tự chấm rubric 4 trục (Nội dung · Cấu trúc · Ngôn ngữ · Sức thuyết phục, mỗi trục 1–5) + bản viết tốt hơn + bản để nói. Điểm AI chỉ để học, không đổi luật thắng/thua.
- Trong `/eng`, em chấm thêm bài viết theo rubric 4 trục của `KHUNG_TUAN.md` và đưa bản nói sang hơn → anh đọc to 60–90s (bài nói +30 XP).

### 5b. Boss chuyên đề (từ v2.3) — "Model Defense"
- **Mở khi:** đã học ≥ 30 thẻ chuyên đề + ≥ 70% số thẻ đã học đạt hộp 3+ + không đang hồi sinh. Độc lập với boss chặng (không cần, không chặn).
- **Trận:** tối đa 30 câu lấy từ thẻ chuyên đề **đã học** (trộn, chỉ gợi ý chữ đầu) — cần ≥ 80% **và** bài viết tiếng Anh theo đề bảo vệ mô hình (bên dưới) dùng ≥ 6 thuật ngữ chuyên đề.
- **Đề:** *Walk me through how you would build, validate and monitor an early warning model for corporate credit. Cover the target definition, data and features, model choice, how you set the alert threshold, and how you keep the model honest after go-live. (200–250 words)*
- **Thắng:** +100 XP · +1 khiên · huy hiệu "Model Defense" (không đổi chặng, không hồi máu). **Thua:** khóa boss chuyên đề 2 ngày. Thắng rồi vẫn đánh lại được để luyện (không cộng thưởng lần 2).
- AI chấm bài viết theo rubric 4 trục như boss chặng. Dùng làm bài tập trước buổi bảo vệ `/hoc` 30/01.

## 6. Chặng ↔ lộ trình
Bảng 8 chặng + đề boss ở tab Stages (hạt giống `seed/stages.json`). Ngày đích chặng là nhịp gợi ý; qua chặng bằng thắng boss.

## 7. Lịch sử học (từ v2.1, 04/12/2026)
| Ghi gì | Khi nào | Ở đâu |
|---|---|---|
| Nhiệm vụ ngày / trắc nghiệm boss: từng thẻ (đúng · gần đúng · sai + chữ anh gõ) | lúc chấm xong, gửi kèm lệnh lưu tiến độ (mất mạng → giữ trên máy, gửi lần lưu sau) | tab `History` |
| Câu thật / bài viết boss + toàn bộ nhận xét AI (lỗi · sửa · bản tốt hơn · bản nói · mẹo từ) | ngay khi AI chấm xong (mỗi lần "Phân tích lại" là 1 mục mới) | tab `History` |
- Web: nút 🕘 trên thanh trên hoặc thẻ "Ôn lại phiên trước" → lọc **Tất cả · Câu viết & AI · Thẻ hay sai**. **Tự kiểm tra**: che bản sửa + bản viết tốt hơn — đọc lại câu cũ, tự sửa trong đầu, rồi bấm "Đã nhớ lại — hiện bản sửa".
- CLI / `/eng`: `node cli.mjs history [--ai | --sai] [--n 10]`. Lệnh `review` (kiểm AI) không ghi lịch sử. Chỉ để xem lại — không đổi XP/HP/luật.
- Phiên trước 04/12/2026 không có dữ liệu (bản cũ chưa lưu câu + nhận xét).

## 8. Buổi học (từ v2.5, 26/12/2026)
- Thẻ đầu trang chính → 3 bước: **Khái niệm** (hình kéo thả) → **Tự giải thích** (3 câu) → **Bài nhỏ** → Nộp. Link thẳng: `#hoc/<id>`.
- Đáp án mẫu chỉ hiện sau khi nộp. Bài làm dở giữ trên máy đang dùng; bài đã nộp ghi tab `History` (kind = `lesson`), xem lại ở Lịch sử học.
- Không cộng/trừ XP, HP, chuỗi. "Làm lại từ đầu" rồi nộp = thêm 1 mục mới, không ghi đè mục cũ.
- Nội dung ở `docs/lessons.js` (repo công khai → chỉ kiến thức chung + dữ liệu giả lập). Đọc bài nộp: `node cli.mjs buoi [<id>] [--n 1]` (chỉ đọc).
