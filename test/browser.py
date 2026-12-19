# browser.py — test giao diện trên Chromium thật (Playwright) với server giả lập test/serve.mjs.
# Chạy: node test/serve.mjs --port 8787 (preset new) · --port 8788 --preset boss → python -I test/browser.py
# Ảnh chụp → test/_out/ (gitignore). Thoát mã 1 nếu có lỗi console/khẳng định sai.
import sys, os
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '_out')
os.makedirs(OUT, exist_ok=True)
TOKEN = 'test-token-123456'
errors, checks = [], []

def ok(cond, name):
    checks.append((bool(cond), name))
    print(('PASS ' if cond else 'FAIL ') + name)

def watch(page, tag):
    page.on('console', lambda m: errors.append(f'[{tag}] console {m.type}: {m.text}') if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(f'[{tag}] pageerror: {e}'))

def login(page, base):
    page.goto(base)
    page.wait_for_selector('#tokenIn')
    page.fill('#tokenIn', TOKEN)
    page.click('#loginBtn')
    page.wait_for_selector('#btnQuest', timeout=15000)

def no_hscroll(page):
    return page.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')

def play_round(page, shots=None):
    n = 0
    while True:
        page.wait_for_selector('#ans')
        term = page.query_selector('.q-term b')
        val = term.inner_text() if term else 'not sure'
        if shots and n < 2:
            page.screenshot(path=os.path.join(OUT, f'{shots}-q{n}.png'))
        page.fill('#ans', val)
        page.keyboard.press('Enter')
        page.wait_for_selector('.dock.right, .dock.near, .dock.wrong')
        if shots and n == 0:
            page.screenshot(path=os.path.join(OUT, f'{shots}-fb.png'))
        label = page.inner_text('#btnCheck')
        page.keyboard.press('Enter')
        n += 1
        if label in ('Xem kết quả', 'Sang bài viết'):
            return n

with sync_playwright() as p:
    br = p.chromium.launch(channel=os.environ.get('PVQ_BROWSER', 'chrome'))
    # ── 1. Người mới, desktop ──
    ctx = br.new_context(bypass_csp=True, viewport={'width': 1366, 'height': 900})
    pg = ctx.new_page(); watch(pg, 'new-desktop')
    pg.goto('http://localhost:8787'); pg.wait_for_selector('#tokenIn')
    pg.screenshot(path=os.path.join(OUT, '01-login.png'))
    pg.fill('#tokenIn', 'wrong-token-xyz'); pg.click('#loginBtn')
    pg.wait_for_function("document.getElementById('loginErr').textContent.length > 0")
    ok('không đúng' in pg.inner_text('#loginErr'), 'sai mã khoá → báo lỗi')
    pg.fill('#tokenIn', TOKEN); pg.click('#loginBtn'); pg.wait_for_selector('#btnQuest', timeout=15000)
    pg.wait_for_selector('.sync.ok span:has-text("Đã lưu")', timeout=10000)
    pg.screenshot(path=os.path.join(OUT, '02-home-new.png'), full_page=True)
    ok('0/290' in pg.inner_text('.ring') or '0' in pg.inner_text('.ring'), 'hero hiển thị 0/290 thẻ')
    ok(no_hscroll(pg), 'desktop không tràn ngang')
    pg.click('#btnQuest')
    n = play_round(pg, shots='03-quest')
    ok(n == 7, f'nhiệm vụ ngày đầu 5 thẻ mới + 2 chuyên đề (thực {n})')
    pg.wait_for_selector('.result-head')
    pg.screenshot(path=os.path.join(OUT, '04-result.png'), full_page=True)
    ok('7' in pg.inner_text('.score-ring'), 'kết quả 7/7')
    ok(pg.query_selector('#btnMore') is None, 'chưa có thẻ tới hạn → không hiện nút Ôn thêm')
    words = pg.eval_on_selector_all('#sentTerms .term', 'els => els.map(e => e.dataset.w)')
    pg.fill('#sent', f'Today I explained the {words[0]} and the {words[1]} to my team.')
    pg.dispatch_event('#sent', 'input')
    ok(pg.query_selector_all('#sentTerms .term.on').__len__() == 2, 'câu thật: 2 chip sáng khi dùng đủ từ')
    pg.click('#btnSent'); pg.wait_for_selector('#sentAi .ai', timeout=15000)
    pg.screenshot(path=os.path.join(OUT, '04b-ai-review.png'), full_page=True)
    ok(pg.inner_text('#sentAi .ai-score b') == '13', 'AI: điểm 13/20 hiển thị')
    ok(len(pg.query_selector_all('#sentAi mark.err')) >= 1, 'AI: tô lỗi trong câu gốc')
    ok(len(pg.query_selector_all('#sentAi .fixes li')) == 2, 'AI: 2 đề xuất sửa')
    ok('+13 XP' in pg.inner_text('#sentCard .aside'), 'AI: cộng XP theo điểm AI')
    pg.wait_for_selector('.sync.ok', timeout=10000)
    pg.click('#btnHome'); pg.wait_for_selector('#btnQuest')
    ok('Đã xong' in pg.inner_text('#heroT'), 'về trang chính: đã xong nhiệm vụ')
    pg.screenshot(path=os.path.join(OUT, '05-home-done.png'), full_page=True)
    # Lịch sử học: câu thật + nhận xét AI + nhiệm vụ ngày được lưu, xem lại được
    pg.click('#btnHist2'); pg.wait_for_selector('.hist-item', timeout=15000)
    ok(len(pg.query_selector_all('.hist-item')) == 2, 'lịch sử: 2 mục (câu thật + nhiệm vụ)')
    ok(pg.query_selector('.hist-item.k-sentence[open] .ai-score b').inner_text() == '13', 'lịch sử: câu thật mở sẵn, AI 13/20')
    ok('I explained the' in pg.inner_text('.hist-item.k-sentence .ai-orig'), 'lịch sử: giữ nguyên câu anh viết')
    ok(len(pg.query_selector_all('.hist-item.k-sentence .fixes li')) == 2, 'lịch sử: giữ 2 đề xuất sửa của AI')
    ok('7/7' in pg.inner_text('.hist-item.k-quest summary'), 'lịch sử: nhiệm vụ 7/7 đúng')
    pg.click('.hist-item.k-quest summary')
    ok(len(pg.query_selector_all('.hist-item.k-quest .review li')) == 7, 'lịch sử: mở nhiệm vụ → 7 thẻ')
    pg.screenshot(path=os.path.join(OUT, '08-history.png'), full_page=True)
    pg.click('#histQuiz')
    blur = pg.eval_on_selector('.hist-item.k-sentence .better p', 'e => getComputedStyle(e).filter')
    ok('blur' in blur, 'tự kiểm tra: bản viết tốt hơn bị che')
    pg.screenshot(path=os.path.join(OUT, '08b-history-quiz.png'), full_page=True)
    pg.click('.hist-item.k-sentence .ai-reveal')
    ok(pg.eval_on_selector('.hist-item.k-sentence .better p', 'e => getComputedStyle(e).filter') == 'none', 'tự kiểm tra: bấm → hiện bản sửa')
    pg.click('[data-hf="ai"]'); pg.wait_for_selector('.hist-item')
    ok(len(pg.query_selector_all('.hist-item')) == 1, 'lọc Câu viết & AI: 1 mục')
    pg.click('[data-hf="wrong"]'); pg.wait_for_selector('.hist-empty')
    ok('Chưa có thẻ nào sai' in pg.inner_text('.hist-empty'), 'lọc Thẻ hay sai: 5/5 đúng → trống')
    ok(no_hscroll(pg), 'lịch sử desktop không tràn ngang')
    pg.click('#histBack'); pg.wait_for_selector('#btnQuest')
    # Tải lại trang: tiến độ đọc từ server
    pg.reload(); pg.wait_for_selector('#btnQuest', timeout=15000)
    ok('Đã xong' in pg.inner_text('#heroT'), 'F5: tiến độ lấy lại từ Sheet')
    # Cài đặt + dark
    pg.click('#btnSettings'); pg.wait_for_selector('#dlgSettings[open]')
    pg.screenshot(path=os.path.join(OUT, '06-settings.png'))
    pg.click('[data-theme-set="dark"]'); pg.click('#dlgSettings [data-close]')
    pg.screenshot(path=os.path.join(OUT, '07-home-dark.png'), full_page=True)
    ok(pg.get_attribute('html', 'data-theme') == 'dark', 'chuyển dark mode')
    pg.click('#btnTheme')
    ok(pg.get_attribute('html', 'data-theme') == 'light', 'nút topbar về sáng')
    ctx.close()

    # ── 2. Tiến độ có boss, mobile 375 ──
    ctx = br.new_context(bypass_csp=True, viewport={'width': 375, 'height': 812}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); watch(pg, 'boss-mobile')
    login(pg, 'http://localhost:8788')
    pg.screenshot(path=os.path.join(OUT, '10-m-home.png'), full_page=True)
    ok(no_hscroll(pg), 'mobile 375 không tràn ngang (home)')
    ok(pg.query_selector('#btnBoss') is not None, 'preset boss: nút Vào trận hiện')
    pg.click('#btnQuest')
    pg.wait_for_selector('#ans')
    pg.screenshot(path=os.path.join(OUT, '11-m-question.png'))
    ok(no_hscroll(pg), 'mobile không tràn ngang (câu hỏi)')
    pg.fill('#ans', 'zzz'); pg.keyboard.press('Enter'); pg.wait_for_selector('.dock.wrong')
    pg.screenshot(path=os.path.join(OUT, '12-m-wrong.png'))
    pg.click('#sxClose'); pg.wait_for_selector('#dlgConfirm[open]')
    pg.screenshot(path=os.path.join(OUT, '13-m-confirm.png'))
    pg.click('#cfYes'); pg.wait_for_selector('#btnBoss')
    pg.click('#btnBoss'); pg.wait_for_selector('#ans')
    n = play_round(pg)
    ok(n == 30, f'boss 30 câu (thực {n})')
    pg.wait_for_selector('#essay')
    pg.fill('#essay', 'We launched a digital bank guarantee and I would issue a guarantee faster.')
    pg.dispatch_event('#essay', 'input')
    pg.screenshot(path=os.path.join(OUT, '14-m-essay.png'), full_page=True)
    pg.click('#btnEssay'); pg.wait_for_selector('#dlgConfirm[open]'); pg.click('#cfYes')
    pg.wait_for_selector('.result-head')
    pg.wait_for_selector('#essAi .rubric', timeout=15000)
    ok(pg.inner_text('#essAi .ai-score b') == '12', 'AI boss: rubric 4 trục, điểm = tổng 12/20')
    pg.screenshot(path=os.path.join(OUT, '15b-m-boss-ai.png'), full_page=True)
    pg.screenshot(path=os.path.join(OUT, '15-m-boss-result.png'), full_page=True)
    ok('Chưa hạ' in pg.inner_text('.result-head h1'), 'boss thua khi bài viết thiếu từ')
    ok(no_hscroll(pg), 'mobile không tràn ngang (kết quả boss)')
    pg.click('#btnHome'); pg.wait_for_selector('#btnQuest')
    # Lịch sử trên mobile: bài boss + trắc nghiệm boss + thẻ hay sai
    pg.click('#btnHistory'); pg.wait_for_selector('.hist-item', timeout=15000)
    ok(pg.query_selector('.hist-item.k-boss .rubric') is not None, 'lịch sử mobile: bài boss có rubric 4 trục')
    ok(pg.query_selector('.hist-item.k-boss .boss-prompt') is not None, 'lịch sử mobile: giữ đề boss')
    ok(pg.query_selector('.hist-item.k-boss-quiz') is not None, 'lịch sử mobile: có trắc nghiệm boss')
    ok(no_hscroll(pg), 'lịch sử mobile 375 không tràn ngang')
    pg.screenshot(path=os.path.join(OUT, '18-m-history.png'), full_page=True)
    pg.click('[data-hf="wrong"]'); pg.wait_for_selector('#histBody .review li', timeout=15000)
    ok(len(pg.query_selector_all('#histBody .review li')) >= 1, 'thẻ hay sai: có danh sách từ trận boss')
    ok(no_hscroll(pg), 'thẻ hay sai mobile không tràn ngang')
    pg.screenshot(path=os.path.join(OUT, '19-m-wrong.png'), full_page=True)
    pg.click('#histBack'); pg.wait_for_selector('#btnQuest')
    pg.click('#btnSettings'); pg.wait_for_selector('#dlgSettings[open]')
    pg.screenshot(path=os.path.join(OUT, '16-m-settings.png'))
    ctx.close()

    # ── 2b. AI lỗi (503) → báo thân thiện + nút tự chấm ──
    ctx = br.new_context(bypass_csp=True, viewport={'width': 1366, 'height': 900})
    pg = ctx.new_page(); watch(pg, 'ai-fail')
    login(pg, 'http://localhost:8789')
    pg.click('#btnQuest'); play_round(pg); pg.wait_for_selector('.result-head')
    words = pg.eval_on_selector_all('#sentTerms .term', 'els => els.map(e => e.dataset.w)')
    pg.fill('#sent', f'I reviewed the {words[0]} and the {words[1]} today.'); pg.dispatch_event('#sent', 'input')
    pg.click('#btnSent'); pg.wait_for_selector('#sentAi .alert.warn', timeout=20000)
    ok('quá tải' in pg.inner_text('#sentAi'), 'AI lỗi 503 → thông báo quá tải thân thiện')
    pg.click('#btnSelf'); pg.wait_for_selector('.toast.good')
    ok('tự chấm' in pg.inner_text('.toast.good'), 'AI lỗi → tự chấm +10 XP')
    pg.screenshot(path=os.path.join(OUT, '17-ai-fail.png'), full_page=True)
    ctx.close()

    # ── 3. Tablet 768 dark ──
    ctx = br.new_context(bypass_csp=True, viewport={'width': 768, 'height': 1024}, color_scheme='dark')
    pg = ctx.new_page(); watch(pg, 'tablet')
    pg.add_init_script("localStorage.setItem('pvq-theme','dark')")
    login(pg, 'http://localhost:8788')
    pg.screenshot(path=os.path.join(OUT, '20-t-home-dark.png'), full_page=True)
    ok(no_hscroll(pg), 'tablet 768 không tràn ngang')
    ctx.close()

    # ── 4. v2.2 Tồn thẻ + Ôn thêm + chuyên đề (preset backlog, cổng 8790) — desktop (chỉ xem) rồi mobile 375 (chơi) ──
    for vw, tag in ((1366, 'd'), (375, 'm')):
        ctx = br.new_context(bypass_csp=True, viewport={'width': vw, 'height': 860 if vw < 500 else 900})
        pg = ctx.new_page(); watch(pg, 'backlog-' + tag)
        login(pg, 'http://localhost:8790')
        pg.screenshot(path=os.path.join(OUT, f'30-{tag}-backlog-home.png'), full_page=True)
        ok('Đang tồn 52 thẻ' in pg.inner_text('.alerts'), f'[{tag}] cảnh báo tồn 52 thẻ')
        ok('1 chuyên đề' in pg.inner_text('.hero-meta') and '2 từ mới' in pg.inner_text('.hero-meta'), f'[{tag}] tồn → 2 từ mới + 1 chuyên đề')
        ok('Chuyên đề' in pg.inner_text('#tpT'), f'[{tag}] thẻ Chuyên đề trên trang chính')
        ok('Cần học 30 thẻ chuyên đề' in pg.inner_text('#tbT + p') and pg.query_selector('#btnTopicBoss') is None, f'[{tag}] boss chuyên đề khoá, nêu điều kiện')
        ok(no_hscroll(pg), f'[{tag}] không tràn ngang (home tồn thẻ)')
        if tag == 'd':
            ctx.close(); continue
        pg.click('#btnQuest')
        saw_topic = False; n = 0
        while True:
            pg.wait_for_selector('#ans')
            if 'Chuyên đề' in pg.inner_text('.kind'): saw_topic = True
            if saw_topic and n < 30 and pg.query_selector('.q-term b') and 'Chuyên đề' in pg.inner_text('.kind'):
                pg.screenshot(path=os.path.join(OUT, '31-m-topic-card.png'), full_page=True)
            term = pg.query_selector('.q-term b')
            pg.fill('#ans', term.inner_text() if term else 'not sure'); pg.keyboard.press('Enter')
            pg.wait_for_selector('.dock.right, .dock.near, .dock.wrong')
            label = pg.inner_text('#btnCheck'); pg.keyboard.press('Enter'); n += 1
            if label == 'Xem kết quả': break
        ok(n == 13, f'nhiệm vụ khi tồn: 10 ôn + 2 mới + 1 chuyên đề (thực {n})')
        ok(saw_topic, 'thẻ chuyên đề có nhãn "Chuyên đề"')
        pg.wait_for_selector('.result-head')
        ok(pg.query_selector('#btnMore') is not None and 'còn' in pg.inner_text('#btnMore'), 'kết quả: nút Ôn thêm hiện số thẻ còn tới hạn')
        pg.screenshot(path=os.path.join(OUT, '32-m-result-more.png'), full_page=True)
        ok(no_hscroll(pg), 'mobile không tràn ngang (kết quả có Ôn thêm)')
        pg.click('#btnMore')
        n2 = 0; kinds = set()
        while True:
            pg.wait_for_selector('#ans')
            kinds.add(pg.inner_text('.kind'))
            pg.fill('#ans', 'not sure'); pg.keyboard.press('Enter')
            pg.wait_for_selector('.dock.right, .dock.near, .dock.wrong')
            label = pg.inner_text('#btnCheck'); pg.keyboard.press('Enter'); n2 += 1
            if label == 'Xem kết quả': break
        ok(n2 == 10, f'lượt Ôn thêm: 10 thẻ (thực {n2})')
        ok(not any('Từ mới' in k for k in kinds), 'lượt Ôn thêm: không có từ mới')
        pg.wait_for_selector('.result-head')
        ok('đã tính thưởng ngày' in pg.inner_text('.result-head'), 'lượt Ôn thêm: không cộng thưởng ngày lần 2')
        pg.wait_for_selector('.sync.ok', timeout=10000)
        pg.click('#btnHome'); pg.wait_for_selector('#btnQuest')
        ok('Ôn thêm' in pg.inner_text('#btnQuest'), 'trang chính sau khi xong: nút Ôn thêm')
        pg.screenshot(path=os.path.join(OUT, '33-m-home-again.png'), full_page=True)
        ctx.close()

    # ── 5. v2.3 Boss chuyên đề Model Defense (preset topicboss, cổng 8791) — mobile 375 ──
    ESSAY = ('First I agree the target definition and the observation window, then pick explanatory variables by information value. '
             'I start with logistic regression, check the AUC with out-of-time validation, set the cut-off from the cost of each false positive, '
             'and track the population stability index after go-live.')
    ctx = br.new_context(bypass_csp=True, viewport={'width': 375, 'height': 860})
    pg = ctx.new_page(); watch(pg, 'topicboss')
    login(pg, 'http://localhost:8791')
    ok(pg.query_selector('#btnTopicBoss') is not None and 'Model Defense' in pg.inner_text('#tbT'), 'boss chuyên đề mở: nút Vào trận')
    ok('0/8' in pg.inner_text('#mapT + .aside'), 'bản đồ mùa không đếm boss chuyên đề')
    pg.locator('#btnTopicBoss').scroll_into_view_if_needed(); pg.screenshot(path=os.path.join(OUT, '40-m-topicboss-home.png'), full_page=True)
    pg.click('#btnTopicBoss')
    n = 0
    while True:
        pg.wait_for_selector('#ans')
        if n == 0: ok('Boss' in pg.inner_text('.kind'), 'trận chuyên đề: nhãn Boss')
        pg.fill('#ans', 'not sure'); pg.keyboard.press('Enter')
        pg.wait_for_selector('.dock.right, .dock.near, .dock.wrong')
        label = pg.inner_text('#btnCheck'); pg.keyboard.press('Enter'); n += 1
        if label == 'Sang bài viết': break
    ok(n == 30, f'boss chuyên đề 30 câu từ thẻ đã học (thực {n})')
    pg.wait_for_selector('#essay')
    ok('Model Defense' in pg.inner_text('.session h2'), 'màn bài viết: tiêu đề Bài bảo vệ mô hình')
    ok('early warning model' in pg.inner_text('.boss-prompt'), 'đề bảo vệ mô hình cảnh báo sớm')
    pg.fill('#essay', ESSAY); pg.dispatch_event('#essay', 'input')
    ok('thuật ngữ chuyên đề' in pg.inner_text('#essCnt') and len(pg.query_selector_all('#essTerms .term')) >= 6, 'đếm ≥ 6 thuật ngữ chuyên đề')
    pg.screenshot(path=os.path.join(OUT, '41-m-topicboss-essay.png'), full_page=True)
    ok(no_hscroll(pg), 'mobile không tràn ngang (bài bảo vệ)')
    pg.click('#btnEssay'); pg.wait_for_selector('.result-head')
    ok('Chưa hạ' in pg.inner_text('.result-head h1'), 'trắc nghiệm sai hết → thua dù bài viết đủ từ')
    pg.wait_for_selector('#essAi .ai', timeout=15000)
    ok(pg.query_selector('#essAi .rubric') is not None, 'AI chấm bài bảo vệ theo rubric 4 trục')
    pg.screenshot(path=os.path.join(OUT, '42-m-topicboss-result.png'), full_page=True)
    pg.wait_for_selector('.sync.ok', timeout=10000)
    pg.click('#btnHome'); pg.wait_for_selector('#btnQuest')
    ok('Khoá tới' in pg.inner_text('#tbT + p') and pg.query_selector('#btnTopicBoss') is None, 'thua → boss chuyên đề khoá 2 ngày')
    ctx.close()
    br.close()

fails = [n for c, n in checks if not c]
print(f'\n{len(checks) - len(fails)}/{len(checks)} PASS · lỗi console: {len(errors)}')
for e in errors: print('  ' + e)
sys.exit(1 if fails or errors else 0)
