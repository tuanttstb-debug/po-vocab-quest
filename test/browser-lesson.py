# browser-lesson.py — buổi học trên Chrome thật. Chạy: node test/serve.mjs --port 8792 → python -I -X utf8 test/browser-lesson.py (khởi động lại server trước mỗi lần chạy)
import os, sys
from playwright.sync_api import sync_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '_out'); os.makedirs(OUT, exist_ok=True)
B, errs, fails = 'http://localhost:8792', [], []
def ok(c, n):
    print(('PASS ' if c else 'FAIL ') + n)
    if not c: fails.append(n)
def fits(p): return p.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
def shot(p, n): p.wait_for_timeout(300); p.screenshot(path=os.path.join(OUT, n + '.png'), full_page=True)
def slide(p, sel, v): p.eval_on_selector(sel, '(e,v)=>{e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}))}', v)
with sync_playwright() as pw:
    br = pw.chromium.launch(channel=os.environ.get('PVQ_BROWSER', 'chrome'))
    c = br.new_context(viewport={'width': 1366, 'height': 900}); p = c.new_page()
    p.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); p.on('pageerror', lambda e: errs.append(str(e)))
    p.goto(B); p.fill('#tokenIn', 'test-token-123456'); p.click('#loginBtn'); p.wait_for_selector('#btnLesson')
    shot(p, 'ls-0-home'); ok('Tín dụng' in p.inner_text('.ls-card'), 'trang chính có thẻ buổi học')
    p.click('#btnLesson'); p.wait_for_selector('[data-dpd]')
    for n, g, bad in [(9, 'Nhóm 1', 0), (10, 'Nhóm 2', 0), (90, 'Nhóm 2', 0), (91, 'Nhóm 3', 1), (180, 'Nhóm 3', 1), (181, 'Nhóm 4', 1), (360, 'Nhóm 4', 1), (361, 'Nhóm 5', 1)]:
        slide(p, '[data-dpd] input', n)
        ok(p.inner_text('.dg') == g and (p.inner_text('.db') == 'Nợ xấu') == bool(bad), f'DPD {n} → {g}')
    slide(p, '[data-lines] input', 11); r = p.inner_text('.ls-read'); ok('02/2026' in r and '8.814' in r and '95.091' in r, 'kéo tháng → đọc đúng số')
    shot(p, 'ls-1-khainiem')
    for w in (375, 768):
        p.set_viewport_size({'width': w, 'height': 812}); ok(fits(p), f'khái niệm {w}px không tràn ngang'); shot(p, f'ls-1-{w}')
    p.click('#lsNext'); p.check('input[name=q1][value="0"]'); p.fill('textarea[data-la=q2]', 'DPD chỉ tăng sau khi đã trễ <b>x</b>')
    ok('Đáp án mẫu' not in p.inner_text('#app'), 'chưa nộp → không lộ đáp án'); ok(fits(p), 'câu hỏi 768px'); shot(p, 'ls-2-cauhoi')
    p.wait_for_selector('.sync.ok'); p.reload(); p.wait_for_selector('#btnLesson'); ok('Học tiếp' in p.inner_text('#btnLesson'), 'tải lại trang → Học tiếp')
    p.click('#btnLesson'); ok('trễ' in p.input_value('textarea[data-la=q2]') and p.is_checked('input[name=q1][value="0"]'), 'nháp còn nguyên')
    p.click('#lsNext'); p.fill('input[data-la=b1]', '24'); p.fill('input[data-la=b2]', '7'); p.set_viewport_size({'width': 375, 'height': 812}); ok(fits(p), 'bài nhỏ 375px'); shot(p, 'ls-3-bainho')
    p.click('#lsNext'); p.wait_for_selector('#dlgConfirm[open]'); ok('2 câu' in p.inner_text('#cfTitle'), 'nhắc câu bỏ trống'); p.click('#cfYes')
    p.wait_for_selector('.ls-res'); ok(p.locator('.ls-a.model').count() == 6 and '2/3' in p.inner_text('#app'), 'nộp → 6 đáp án mẫu, 2/3'); ok(p.locator('.ls-res b').count() == 0, 'câu trả lời được escape'); shot(p, 'ls-4-ketqua')
    p.wait_for_selector('.sync.ok')
    c2 = br.new_context(viewport={'width': 1366, 'height': 900}); q = c2.new_page(); q.goto(B + '/#hoc/m0-1'); q.fill('#tokenIn', 'test-token-123456'); q.click('#loginBtn'); q.wait_for_selector('#lsAgain')
    ok('thiết bị khác' in q.inner_text('#app'), 'link #hoc/… trên máy khác nhận ra đã nộp'); q.click('#lsHist'); q.wait_for_selector('.k-lesson'); q.click('.k-lesson summary')
    ok('DPD chỉ tăng' in q.inner_text('.k-lesson') and 'Đáp án mẫu' in q.inner_text('.k-lesson'), 'lịch sử đọc từ Sheet có câu trả lời')
    q.evaluate("document.documentElement.setAttribute('data-theme','dark')"); q.click('#histBack'); q.click('#btnLesson'); q.click('#lsAgain'); q.wait_for_selector('[data-dpd]'); shot(q, 'ls-5-dark')
    br.close()
ok(not errs, 'không lỗi console ' + str(errs)); print(len(fails), 'FAIL'); sys.exit(1 if fails else 0)
