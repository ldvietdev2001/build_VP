# Bài tập về nhà: MỖI BÀI HỌC MỘT BÀI TẬP CỐ ĐỊNH → model.zero1.id.vn/btvn/<slug>/sa-ban.json (viewer/sa-ban.js nạp khi mở sa bàn).
# Đề bám đặc trưng của bài trong syllabus và đúng các khối lệnh bài đó dạy (mục "Tiến trình lập trình leo thang" của giáo án).
# Mỗi đề có: ghi (đề bài), khoi (khối lệnh cần dùng), cham (tiêu chí, tổng 10 điểm, máy tự chấm khi chương trình dừng), dapan (đáp án —
# thầy cô mở kèm ?gv=1 hoặc trang chấm bài thì có nút 🔑 Nạp đáp án). cong = cổng thiết bị theo cấu hình Devices của giáo án.
# Chạy: python3 mohinh/sa-ban-bai.py            (cú pháp dapan: xem khoiDapAn() trong viewer/sa-ban.js)
import json, os, glob, sys
GOC = os.path.dirname(os.path.abspath(__file__)); BT = os.path.join(GOC, 'model.zero1.id.vn', 'btvn')
BAI = {}

# ---------- viết gọn (đèn tắt ghi là 'none') ----------
def om(c, r, m): return dict(c=c, r=r, m=m)
def vat(loai, c, r, m='red', **k): return dict(loai=loai, c=c, r=r, m=m, **k)      # kien 50 mm · khoi 30 mm · dia (đĩa sắt)
def T(t, d, k=None): return dict(t=t, d=d, k=k)
def O(c, r): return dict(k='o', c=c, r=r)
def QUA(*o): return dict(k='qua', o=[list(x) for x in o])
def MT(m, *ds, sai=8): return dict(k='motor', m=m, ds=list(ds), sai=sai)
def VAT(i, c, r, tha=1): return dict(k='vat', i=i, c=c, r=r, tha=tha)
def DEN(*ds): return dict(k='den', ds=list(ds))
def CO(*t): return dict(k='coKhoi', ds=list(t))
def VA(*k): return dict(k='va', ds=list(k))
def CHO(*s): return dict(k='cho', ds=list(s))      # thời gian chờ: mỗi số giây một khối wait trong chương trình
K_VE = dict(k='ve'); K_SACH = dict(k='khongCham')
D = 'go_drivetrain_'; M = 'go_motion_'; C = 'go_control_'; S = 'go_sensing_'
SPINFOR = CO(M + 'spin_for'); SPINPOS = CO(M + 'spin_to_position'); WAITU = CO(C + 'wait_until'); BUMP = CO(S + 'bumper'); LAP = CO(C + 'repeat', C + 'forever'); FOUND = CO(S + 'eye_found_object', D + 'drive_until')
MAU = CO(S + 'eye_detect'); IFE = CO(C + 'if_then_else', C + 'if_elseif_else'); IF3 = CO(C + 'if_elseif_else'); NCH = CO('go_magnet_energize')

def bai(key, ten, luoi, start, ghi, khoi, cham, dapan, omau=(), vat=(), tuong=(), vach=(), cong=None, **k):
    c, h, o = luoi
    assert sum(x['d'] for x in cham) == 10, (key, sum(x['d'] for x in cham))
    BAI[key] = dict(cong=cong or {}, de=dict(ten='Bài tập · ' + ten, o=o, c=c, h=h, start=dict(c=start[0], r=start[1], huong=start[2]),
        omau=list(omau), tuong=list(tuong), vach=list(vach), vat=list(vat), ghi=ghi, khoi=khoi, cham=cham, dapan=dapan, **k))

# =============================== NĂM 1 · LEVEL 1 ===============================
bai('rob11-bai03', 'Lễ chào cờ', (3, 3, 300), (2, 2, 0),
    'Đặt tốc độ Motor1 là 30%. Cho Motor1 quay tới 360 độ để hạ cờ xuống, đứng yên 3 giây chào cờ, rồi quay ngược 360 độ kéo cờ trở lại chỗ cũ.',
    ['set velocity', 'spin … for', 'wait'],
    [T('Motor1 quay tới 360° rồi quay ngược về 0°', 5, MT('Motor1', 360, 0)), T('Tốc độ Motor1 là 30%', 2, dict(k='toc', m='Motor1', ds=[30])), T('Dùng khối spin … for … degrees', 2, SPINFOR), T('Có khối wait để cờ đứng yên', 1, CO(C + 'wait'))],
    [['tocM', 'Motor1', 30], ['quay', 'Motor1', 360], ['cho', 3], ['quay', 'Motor1', -360]], cong=dict(m0=1))

bai('rob11-bai05', 'Đi – dừng – về bằng thời gian', (6, 1, 300), (1, 1, 90),
    'Tốc độ Motor1 là 60%. Cho xe chạy tới trong 3 giây rồi dừng, đợi 1 giây, chạy lùi 3 giây rồi dừng. Không dùng khối "spin … for": phải tự ra lệnh dừng.',
    ['set velocity', 'spin', 'wait', 'stop'],
    [T('Xe tới ô vàng (3,1)', 3, QUA((3, 1))), T('Xe lùi về đúng ô START', 3, O(1, 1)), T('Tốc độ Motor1 là 60%', 1, dict(k='toc', m='Motor1', ds=[60])), T('Dùng spin, wait và stop', 3, VA(CO(M + 'spin'), CO(C + 'wait'), CO(M + 'stop_motor')))],
    [['tocM', 'Motor1', 60], ['mChay', 'Motor1'], ['cho', 3], ['mDung', 'Motor1'], ['cho', 1], ['mChay', 'Motor1', 'rev'], ['cho', 3], ['mDung', 'Motor1']],
    omau=[om(3, 1, 'yellow')], cong=dict(m0=1))

bai('rob11-bai06', 'Giao hàng theo đường chữ U', (4, 3, 300), (1, 1, 90),
    'Xuất phát ở START, tiến 2 ô với tốc độ 30%, rẽ phải 90°, tiến 1 ô, rẽ phải 90°. Đoạn cuối tăng tốc lên 80%, tiến 2 ô và dừng trong ô XANH LÁ (1,2). Mỗi ô dài 300 mm.',
    ['set drive velocity', 'drive … for', 'turn … for'],
    [T('Đi qua ô vàng (3,1) rồi (3,2)', 3, QUA((3, 1), (3, 2))), T('Dừng trong ô xanh lá (1,2)', 4, O(1, 2)), T('Dùng đủ hai tốc độ 30% và 80%', 2, dict(k='tocXe', ds=[30, 80])), T('Không chạm tường', 1, K_SACH)],
    [['tocXe', 30], ['chay', 600], ['re', 'right', 90], ['chay', 300], ['re', 'right', 90], ['tocXe', 80], ['chay', 600]],
    omau=[om(3, 1, 'yellow'), om(3, 2, 'yellow'), om(1, 2, 'green')])

bai('rob11-bai07', 'Xe chạy theo tín hiệu', (4, 1, 300), (1, 1, 90),
    'Đèn LED Bumper ĐỎ khi xe chờ. Nhấn LED Bumper: đèn XANH LÁ, xe tiến 2 ô tới ô vàng rồi đèn ĐỎ. Nhấn lần nữa: đèn XANH LÁ, xe lùi về START, tắt đèn. (Trên sa bàn: bấm chuột vào nút LED Bumper của robot.)',
    ['set bumper color', 'wait until', 'bumper pressed?', 'not', 'drive … for'],
    [T('Tới ô vàng (3,1) rồi về START', 4, QUA((1, 1), (3, 1), (1, 1))), T('Đèn đỏ → xanh → đỏ → xanh → tắt', 3, DEN('red', 'green', 'red', 'green', 'none')), T('Dùng wait until với bumper pressed?', 3, VA(WAITU, BUMP))],
    [['den', 'red'], ['choBam'], ['choNha'], ['den', 'green'], ['chay', 600], ['den', 'red'], ['choBam'], ['choNha'], ['den', 'green'], ['chay', -600], ['den', 'off']],
    omau=[om(3, 1, 'yellow')])

bai('rob11-bai08', 'Thấy hộp thì quyết định', (5, 3, 300), (1, 2, 90),
    'Xe chạy tới cho đến khi Mắt thấy hộp thì dừng, đợi 1 giây rồi hỏi màu: nếu hộp ĐỎ thì rẽ phải 90°, nếu không thì rẽ trái 90°. Sau đó tiến 300 mm. Không được đâm vào hộp.',
    ['drive', 'wait until', 'eye found an object?', 'stop driving', 'if … then … else', 'eye detects red?'],
    [T('Dừng trong ô xanh lá (3,3)', 4, O(3, 3)), T('Hộp còn nguyên ở ô (3,2) hoặc (4,2)', 2, dict(k='vat', i=0, cs=[[3, 2], [4, 2]])), T('Dùng Mắt để dừng xe', 2, FOUND), T('Dùng if … then … else với eye detects', 2, VA(IFE, MAU))],
    [['tocXe', 40], ['xeChay'], ['choDK', 'thay'], ['xeDung'], ['cho', 1], ['neu', ['mat', 'red'], [['re', 'right', 90]], [['re', 'left', 90]]], ['chay', 300]],
    omau=[om(3, 3, 'green'), om(3, 1, 'yellow')], vat=[vat('kien', 4, 2, 'red', dx=-110)])

bai('rob11-bai10', 'Xe tự vận hành', (7, 1, 300), (1, 1, 90),
    'Đèn ĐỎ, chờ nhấn LED Bumper. Nhấn và thả: đèn XANH LÁ, xe chạy 50%. Mắt thấy mặt đường XANH LÁ (khu trường học) thì đi chậm 20%. Mắt thấy vạch ĐỎ thì dừng hẳn, đèn ĐỎ. Không đếm quãng đường — phải dùng Mắt.',
    ['set bumper color', 'wait until', 'eye detects green / red?', 'set drive velocity', 'drive', 'stop driving'],
    [T('Dừng ở vạch đỏ, trong ô (5,1) hoặc (6,1)', 3, VA(QUA((5, 1)), dict(k='gan', x=5.3, y=.5, r=.8))), T('Đèn đỏ → xanh → đỏ', 2, DEN('red', 'green', 'red')), T('Chạy 50%, qua khu trường học 20%', 2, dict(k='tocXe', ds=[50, 20])), T('Dùng cả Bumper và Mắt trong điều kiện', 3, VA(BUMP, MAU))],
    [['den', 'red'], ['choBam'], ['choNha'], ['den', 'green'], ['tocXe', 50], ['xeChay'], ['choMat', 'green'], ['tocXe', 20], ['xeChay'], ['choMat', 'red'], ['xeDung'], ['den', 'red']],
    omau=[om(3, 1, 'green'), om(4, 1, 'green'), om(6, 1, 'red')])

# =============================== NĂM 1 · LEVEL 2 ===============================
bai('rob12-bai01', 'Cỗ máy bẫy côn trùng', (3, 3, 300), (2, 2, 0),
    'Lặp 3 lần: đèn XANH LÁ chờ; côn trùng đậu lên LED Bumper (nút bị nhấn) thì đèn ĐỎ, tay kẹp đập vào trong 1 giây với tốc độ 70%, rồi mở ra 1 giây. Côn trùng bay tới ở giây 2, 7 và 12.',
    ['set velocity', 'spin', 'wait', 'set LEDBumper color', 'wait until', 'pressed?', 'repeat'],
    [T('Bắt được ít nhất 2 côn trùng', 4, dict(k='moi', dat=2)), T('Đèn xanh khi chờ, đỏ khi bắt', 2, DEN('green', 'red', 'green', 'red')), T('Tốc độ tay kẹp 70%', 1, dict(k='toc', m='Motor1', ds=[70])), T('Dùng wait until với LEDBumper2 pressed?', 3, VA(WAITU, BUMP))],
    [['tocM', 'Motor1', 70], ['lap', 3, [['den', 'green'], ['choBam'], ['den', 'red'], ['mChay', 'Motor1', 'rev'], ['cho', 1], ['mChay', 'Motor1', 'fwd'], ['cho', .3], ['mDung', 'Motor1'], ['cho', .7]]], ['den', 'off']],
    cong=dict(m0=1), moi=dict(lich=[2, 7, 12], giu=1.5, dat=2))

bai('rob12-bai02', 'Né tảng đá', (6, 3, 300), (1, 2, 90),
    'Xe thám hiểm chạy tới cho đến khi thấy tảng đá, rồi né: rẽ phải 90°, tiến 300 mm, rẽ trái 90°, tiến tiếp 750 mm và dừng trong ô XANH LÁ (5,3). Không chạm vào tảng đá.',
    ['drive until object', 'turn … for', 'drive … for', 'wait'],
    [T('Dừng trong ô xanh lá (5,3)', 5, O(5, 3)), T('Tảng đá còn nguyên trong ô (3,2)', 2, dict(k='vat', i=0, cs=[[3, 2]])), T('Dùng Mắt (drive until object hoặc eye found)', 3, FOUND)],
    [['tocXe', 40], ['xeToi'], ['re', 'right', 90], ['cho', 1], ['chay', 300], ['cho', 1], ['re', 'left', 90], ['cho', 1], ['chay', 750]],
    omau=[om(5, 3, 'green')], vat=[vat('kien', 3, 2, 'red')])

bai('rob12-bai03', 'Trao đổi tín hiệu', (5, 3, 300), (1, 2, 90),
    'Nhấn LED Bumper để xuất phát. Xe chạy tới khi thấy hộp thì dừng, đợi 1 giây. Nếu hộp ĐỎ: đèn ĐỎ, rẽ trái 90°. Nếu không: đèn XANH LÁ, rẽ phải 90°. Rồi tiến 300 mm.',
    ['wait until', 'LEDBumper pressed?', 'eye found an object?', 'if … then … else', 'eye detects red?', 'set LEDBumper color'],
    [T('Dừng trong ô xanh lá (3,3)', 4, O(3, 3)), T('Đèn báo đúng màu xanh lá', 2, DEN('green')), T('Bắt đầu bằng LED Bumper (pressed?)', 2, BUMP), T('Dùng Mắt với if … then … else', 2, VA(IFE, MAU))],
    [['choBam'], ['tocXe', 40], ['xeChay'], ['choDK', 'thay'], ['xeDung'], ['cho', 1], ['neu', ['mat', 'red'], [['den', 'red'], ['re', 'left', 90]], [['den', 'green'], ['re', 'right', 90]]], ['chay', 300]],
    omau=[om(3, 3, 'green'), om(3, 1, 'red')], vat=[vat('kien', 4, 2, 'green', dx=-90)])

bai('rob12-bai05', 'Tìm – hút – chở – thả', (4, 3, 300), (1, 1, 90),
    'Xe chạy tới khi Mắt thấy đĩa ĐỎ thì dừng, bật nam châm (boost), đợi 1 giây. Rẽ phải 90°, tiến 2 ô rồi thả đĩa (drop) trong ô XANH LÁ, lùi 100 mm.',
    ['drive', 'wait until', 'eye detects red?', 'stop driving', 'energize boost / drop', 'turn … for'],
    [T('Đĩa nằm trong ô xanh lá (3,3) và đã thả', 4, VAT(0, 3, 3)), T('Thả xong thì lùi 100 mm', 1, dict(k='gan', x=2.37, y=2.17, r=.25)), T('Dừng xe nhờ Mắt', 2, CO(S + 'eye_detect', S + 'eye_found_object', D + 'drive_until')), T('Dùng nam châm boost rồi drop', 2, NCH), T('Đợi 1 giây sau khi bật nam châm', 1, CHO(1))],
    [['tocXe', 30], ['xeChay'], ['choMat', 'red'], ['xeDung'], ['nc', 'boost'], ['cho', 1], ['re', 'right', 90], ['chay', 600], ['nc', 'drop'], ['chay', -100]],
    omau=[om(3, 3, 'green')], vat=[vat('dia', 3, 1, 'red')])

bai('rob12-bai06', 'Đi lấy vật và mang về', (3, 3, 300), (1, 3, 0),
    'Trước khi chạy, nâng cần lên (Motor3 quay ngược 45°). Tiến 2 ô lên ô vàng (1,1), rẽ phải 90°, tiến 1 ô tới ô ĐỎ (2,1). Hạ cần (Motor3 quay tới 45°), đợi 1 giây cho vật dính vào nam châm, nâng cần 45°. Rồi đi lùi theo đúng đường cũ về START.',
    ['drive … for', 'turn … for', 'spin Motor3 … for', 'wait'],
    [T('Tới ô đỏ (2,1)', 3, QUA((1, 1), (2, 1))), T('Cần Motor3: nâng −45° → hạ 0° → nâng −45°', 3, MT('Motor3', -45, 0, -45)), T('Về đúng ô START', 4, O(1, 3))],
    [['quay', 'Motor3', -45], ['tocXe', 50], ['chay', 600], ['re', 'right', 90], ['chay', 300], ['quay', 'Motor3', 45], ['cho', 1], ['quay', 'Motor3', -45], ['chay', -300], ['re', 'left', 90], ['chay', -600]],
    omau=[om(1, 1, 'yellow'), om(2, 1, 'red')])

bai('rob12-bai07', 'Nhấn để hút, nhấn để thả', (5, 1, 300), (1, 1, 90),
    'Xe tiến 1 ô tới đĩa, đèn ĐỎ, chờ nhấn LED Bumper: đèn XANH LÁ, nam châm hút đĩa. Chở đĩa đi 2 ô, đèn ĐỎ, chờ nhấn lần nữa: nam châm thả đĩa, xe lùi 100 mm. Nhớ chờ THẢ nút để một lần nhấn không bị tính thành hai.',
    ['drive … for', 'set LEDBumper color', 'wait until', 'pressed?', 'not', 'energize boost / drop'],
    [T('Đĩa nằm trong ô xanh lá (4,1) và đã thả', 5, VAT(0, 4, 1)), T('Đèn đỏ → xanh → đỏ', 2, DEN('red', 'green', 'red')), T('Điều khiển nam châm bằng LED Bumper', 3, VA(NCH, BUMP))],
    [['tocXe', 40], ['chay', 300], ['den', 'red'], ['choBam'], ['choNha'], ['den', 'green'], ['nc', 'boost'], ['cho', 1], ['chay', 600], ['den', 'red'], ['choBam'], ['choNha'], ['nc', 'drop'], ['chay', -100]],
    omau=[om(4, 1, 'green')], vat=[vat('dia', 2, 1, 'red', dx=50)])

bai('rob12-bai08', 'Khoá mục tiêu màu đỏ', (6, 3, 300), (1, 1, 90),
    'Mặt đường có ô XANH DƯƠNG và ô XANH LÁ để đánh lừa Mắt. Mục tiêu là đĩa ĐỎ: chạy tới khi Mắt thấy ĐỎ thì dừng, hút đĩa, đèn XANH LÁ. Lùi 300 mm, rẽ phải 90°, tiến 2 ô, thả đĩa trong ô vàng, đèn ĐỎ. (Nếu chỉ hỏi "thấy vật chưa?" xe sẽ dừng nhầm chỗ.)',
    ['set drive velocity', 'wait until', 'eye detects red?', 'energize boost / drop', 'drive … for', 'turn … for'],
    [T('Đĩa đỏ nằm trong ô vàng (4,3) và đã thả', 5, VAT(0, 4, 3)), T('Khoá mục tiêu bằng eye detects red?', 3, MAU), T('Đèn xanh khi chở, đỏ khi thả', 2, DEN('green', 'red'))],
    [['tocXe', 30], ['xeChay'], ['choMat', 'red'], ['xeDung'], ['nc', 'boost'], ['cho', 1], ['den', 'green'], ['chay', -300], ['re', 'right', 90], ['chay', 600], ['nc', 'drop'], ['den', 'red']],
    omau=[om(2, 1, 'blue'), om(3, 1, 'green'), om(4, 3, 'yellow')], vat=[vat('dia', 5, 1, 'red')])

bai('rob12-bai10', 'Cỗ máy phân loại có trí nhớ', (7, 3, 300), (1, 2, 90),
    'Lặp 2 lần: chạy tới khi Mắt thấy đĩa ĐỎ hoặc XANH LÁ thì dừng. Đặt biến laDo = "Mắt thấy đỏ?" TRƯỚC khi hút (hút lên rồi thì Mắt không còn thấy đĩa), sau đó hút và đặt biến dangCam = true (đúng). Nếu laDo đúng thì quay về hướng 180°, không thì hướng 0°. Tiến 300 mm, thả nếu dangCam đúng, đặt dangCam = false (sai), lùi 300 mm, quay về hướng 90°.',
    ['repeat', 'eye detects … ?', 'or', 'energize boost / drop', 'set biến Boolean', 'if … then … else', 'turn to heading'],
    [T('Đĩa đỏ nằm ở hàng 3', 3, dict(k='vat', i=0, cs=[[3, 3], [4, 3]], tha=1)), T('Đĩa xanh lá nằm ở hàng 1', 3, dict(k='vat', i=1, cs=[[5, 1], [6, 1]], tha=1)), T('Dùng biến Boolean để nhớ trạng thái', 2, VA(CO('go_variables_set_boolean'), CO('go_variables_boolean'))), T('Dùng if với eye detects và khối lặp', 2, VA(MAU, LAP))],
    [['datHuong', 90], ['tocXe', 30], ['lap', 2, [['xeChay'], ['choDK', ['hoac', ['mat', 'red'], ['mat', 'green']]], ['xeDung'], ['datDung', 'laDo', ['mat', 'red']], ['nc', 'boost'], ['cho', .5], ['datDung', 'dangCam', 'true'],
        ['neu', ['dung', 'laDo'], [['huong', 180]], [['huong', 0]]], ['chay', 300], ['neu', ['dung', 'dangCam'], [['nc', 'drop'], ['datDung', 'dangCam', 'false']]], ['chay', -300], ['huong', 90]]]],
    omau=[om(4, 3, 'red'), om(3, 3, 'red'), om(5, 1, 'green'), om(6, 1, 'green')], vat=[vat('dia', 3, 2, 'red', dx=60), vat('dia', 5, 2, 'green', dx=60)])

# =============================== NĂM 1 · LEVEL 3 ===============================
bai('rob13-bai01', 'Ủi hàng về đúng kho', (6, 3, 300), (1, 2, 90),
    'Bật đèn mắt. Chạy tới khi thấy hàng thì dừng. Hàng ĐỎ thì rẽ phải 90°, không thì rẽ trái 90°. Tiến 300 mm đưa hàng về kho rồi lùi 100 mm.',
    ['set eye light', 'drive until object', 'if … then … else', 'eye detects red?', 'turn … for', 'drive … for'],
    [T('Xe tới kho đỏ (3,3)', 5, QUA((3, 2), (3, 3))), T('Dùng Mắt để tìm hàng', 2, FOUND), T('Dùng if … then … else để chọn kho', 3, VA(IFE, MAU))],
    [['denMat', 'on'], ['tocXe', 40], ['xeToi'], ['neu', ['mat', 'red'], [['re', 'right', 90]], [['re', 'left', 90]]], ['chay', 300], ['chay', -100]],
    omau=[om(3, 3, 'red'), om(3, 1, 'green')], vat=[vat('kien', 4, 2, 'red', dx=-130)])

bai('rob13-bai02', 'Ba motor phối hợp', (6, 1, 300), (1, 1, 90),
    'Không dùng Drivetrain. Motor1 và Motor4 (hai bánh) 50%, Motor3 (càng) 30% và giữ chặt (hold). Hai bánh cùng quay 1 vòng, càng nâng tới 90°, hai bánh quay 2 vòng chở hàng, càng hạ về 0°, hai bánh lùi 1 vòng.',
    ['spin … for … turns', 'and don’t wait', 'spin to position', 'set velocity', 'set stopping hold'],
    [T('Càng Motor3 lên 90° rồi về 0°', 3, MT('Motor3', 90, 0)), T('Motor1 quay 3 vòng rồi lùi 1 vòng', 2, MT('Motor1', 1080, 720, sai=15)), T('Motor4 quay cùng Motor1', 2, MT('Motor4', 1080, 720, sai=15)), T('Xe đi thẳng, tới ô vàng (3,1)', 3, QUA((3, 1)))],
    [['tocM', 'Motor1', 50], ['tocM', 'Motor4', 50], ['tocM', 'Motor3', 30], ['kieuDung', 'Motor3', 'hold'], ['kc', ['quayV', 'Motor1', 1]], ['quayV', 'Motor4', 1], ['vitri', 'Motor3', 90],
     ['kc', ['quayV', 'Motor1', 2]], ['quayV', 'Motor4', 2], ['vitri', 'Motor3', 0], ['kc', ['quayV', 'Motor1', -1]], ['quayV', 'Motor4', -1]],
    omau=[om(3, 1, 'yellow')], cong=dict(rieng=1))

bai('rob13-bai03', 'Chuyển kiện hàng', (4, 3, 300), (1, 1, 90),
    'Tốc độ xe 30%, Motor3 giữ chặt (hold). Tiến 300 mm, nâng càng Motor3 180°, rẽ phải 90°, tiến 2 ô, hạ càng 180° rồi mới lùi 150 mm ra khỏi hàng.',
    ['set drive velocity', 'set stopping hold', 'drive … for', 'spin Motor3 … for', 'turn … for'],
    [T('Xe tới ô xanh lá (2,3)', 4, QUA((2, 1), (2, 2), (2, 3))), T('Càng nâng 180° rồi hạ về 0°', 4, MT('Motor3', 180, 0)), T('Xe chạy chậm 30% khi chở hàng', 2, dict(k='tocXe', ds=[30]))],
    [['tocXe', 30], ['kieuDung', 'Motor3', 'hold'], ['chay', 300], ['quay', 'Motor3', 180], ['re', 'right', 90], ['chay', 600], ['quay', 'Motor3', -180], ['chay', -150]],
    omau=[om(2, 3, 'green')])

bai('rob13-bai05', 'Phân loại 3 màu', (3, 3, 300), (2, 2, 0),
    'Hàng tới lần lượt trên Mắt: đỏ, xanh lá, xanh dương (mỗi món 6 giây). Lặp 3 lần: chờ thấy hàng, đợi 0,5 giây rồi hỏi màu — đỏ mở nắp Motor1, xanh lá mở nắp Motor2, còn lại mở nắp Motor3. Mở = quay tới −60°, chờ 1 giây, về 0°. Chờ hàng được lấy ra rồi mới lặp.',
    ['repeat', 'wait until', 'eye found an object?', 'if … else if … else', 'eye detects …?', 'spin to position', 'not'],
    [T('Hàng đỏ: Motor1 mở −60° rồi đóng', 2, MT('Motor1', -60, 0)), T('Hàng xanh lá: Motor2 mở −60° rồi đóng', 2, MT('Motor2', -60, 0)), T('Hàng xanh dương: Motor3 mở −60° rồi đóng', 2, MT('Motor3', -60, 0)), T('Dùng if … else if … else với eye detects', 2, VA(IF3, MAU)), T('Chờ hàng đi khỏi (not … found)', 2, CO('go_operator_not'))],
    [['denMat', 'on'], ['lap', 3, [['choDK', 'thay'], ['cho', .5], ['neu3', ['mat', 'red'], [['vitri', 'Motor1', -60], ['cho', 1], ['vitri', 'Motor1', 0]], ['mat', 'green'], [['vitri', 'Motor2', -60], ['cho', 1], ['vitri', 'Motor2', 0]], [['vitri', 'Motor3', -60], ['cho', 1], ['vitri', 'Motor3', 0]]], ['choDK', ['khong', 'thay']]]]],
    vat=[vat('khoi', 2, 2, 'red', eye=1, mau=['red', 'green', 'blue'], nhip=6)], cong=dict(m0=1, m1=2, m2=3))

bai('rob13-bai06', 'Phản đòn từ tính', (6, 3, 300), (1, 2, 90),
    'Đèn XANH LÁ, xe chạy 50% tới khi LED Bumper chạm vào hộp nhỏ nằm giữa hai hàm. Dừng xe, đèn ĐỎ. Hạ cần Motor3 tới 70°, chờ 1 giây, nâng về 0°. Lùi 300 mm, rẽ phải 90°, đèn XANH LÁ, tiến 300 mm.',
    ['set LEDBumper color', 'drive', 'wait until', 'pressed?', 'stop driving', 'spin Motor3 to position', 'set stopping hold'],
    [T('Chạm hộp rồi lùi, rẽ sang hàng 3', 3, dict(k='va', ds=[dict(k='huongXe', g=180), QUA((4, 2), (3, 2), (3, 3))])), T('Đèn xanh → đỏ → xanh', 2, DEN('green', 'red', 'green')), T('Cần Motor3 xuống 70° rồi về 0°', 3, MT('Motor3', 70, 0)), T('Dùng wait until với pressed?', 2, VA(WAITU, BUMP))],
    [['tocXe', 50], ['kieuDung', 'Motor3', 'hold'], ['den', 'green'], ['xeChay'], ['choBam'], ['xeDung'], ['den', 'red'], ['vitri', 'Motor3', 70], ['cho', 1], ['vitri', 'Motor3', 0], ['chay', -300], ['re', 'right', 90], ['den', 'green'], ['chay', 300]],
    vat=[vat('khoi', 4, 2, 'red')], cong=dict(daoDau=1))

bai('rob13-bai07', 'Chuyến bay tiếp tế', (5, 1, 300), (1, 1, 90),
    'Cánh quạt Motor2 quay suốt chuyến bay. Hạ nam châm Motor3 360°, hút hàng (boost), chờ 1 giây, nâng 360°. Motor1 tốc độ 30% bay 3 vòng tới điểm B. Hạ 360°, thả hàng (drop), nâng 360°, tắt cánh quạt.',
    ['spin / stop', 'spin … for', 'energize boost / drop', 'set velocity', 'wait'],
    [T('Hàng nằm ở vùng tiếp tế (3,1) hoặc (4,1), đã thả', 4, dict(k='vat', i=0, cs=[[3, 1], [4, 1]], tha=1)), T('Nam châm hạ – nâng đủ hai lần', 3, MT('Motor3', 360, 0, 360, 0, sai=60)), T('Motor1 bay 30%', 1, dict(k='toc', m='Motor1', ds=[30])), T('Dùng nam châm boost và drop', 2, NCH)],
    [['kieuDung', 'Motor3', 'hold'], ['tocM', 'Motor1', 30], ['mChay', 'Motor2'], ['quay', 'Motor3', 360], ['nc', 'boost'], ['cho', 1], ['quay', 'Motor3', -360], ['quayV', 'Motor1', 3], ['quay', 'Motor3', 360], ['nc', 'drop'], ['cho', .5], ['quay', 'Motor3', -360], ['mDung', 'Motor2']],
    omau=[om(3, 1, 'green'), om(4, 1, 'green')], vat=[vat('dia', 1, 1, 'red', dx=82, dy=-56)], cong=dict(m0=1, m1=2, m2=3, nc0=4))

bai('rob13-bai08', 'Xe buýt đón khách', (6, 1, 300), (1, 1, 90),
    'Đèn XANH LÁ, xe chạy 40% tới khi Mắt thấy biển trạm thì dừng, đèn ĐỎ. Nếu biển XANH LÁ: mở cửa Motor3 tới −90°, chờ 3 giây, chờ tới khi LED Bumper KHÔNG bị chạm (không kẹt khách) rồi đóng cửa về 0°.',
    ['set drive velocity', 'wait until', 'eye found an object?', 'if … then', 'eye detects green?', 'spin to position', 'not', 'pressed?'],
    [T('Dừng ở trạm, không đâm biển', 3, dict(k='vat', i=0, cs=[[5, 1]])), T('Đèn xanh khi chạy, đỏ khi dừng', 2, DEN('green', 'red')), T('Cửa mở −90° rồi đóng', 3, MT('Motor3', -90, 0)), T('Đóng cửa có kiểm tra Bumper (not pressed)', 2, VA(BUMP, CO('go_operator_not')))],
    [['denMat', 'on'], ['tocXe', 40], ['den', 'green'], ['xeChay'], ['choDK', 'thay'], ['xeDung'], ['den', 'red'], ['neu', ['mat', 'green'], [['vitri', 'Motor3', -90], ['cho', 3], ['choNha'], ['vitri', 'Motor3', 0]]]],
    vat=[vat('kien', 5, 1, 'green')])

bai('rob13-bai10', 'Dọn dẹp và đổ rác', (6, 3, 300), (1, 2, 90),
    'Chổi Motor3 quay, nam châm hút (boost), xe chạy 40% gom rác tới khi Mắt thấy thùng rác thì dừng, tắt chổi. Nếu thùng XANH LÁ: thả rác (drop), lùi 150 mm rồi quay phải 180°.',
    ['spin / stop', 'energize boost / drop', 'drive', 'wait until', 'eye found an object?', 'if … then', 'eye detects green?'],
    [T('Rác được chở tới gần thùng (3,2)–(4,2) và đã thả', 4, dict(k='vat', i=0, cs=[[3, 2], [4, 2]], tha=1)), T('Xe đã quay đầu lại', 2, dict(k='huongXe', g=270, sai=15)), T('Chổi Motor3 có quay rồi dừng', 1, VA(CO(M + 'spin'), CO(M + 'stop_motor'))), T('Dùng Mắt và if để quyết định đổ rác', 3, VA(MAU, CO(C + 'if_then', C + 'if_then_else')))],
    [['denMat', 'on'], ['tocXe', 40], ['mChay', 'Motor3'], ['nc', 'boost'], ['xeChay'], ['choDK', 'thay'], ['xeDung'], ['mDung', 'Motor3'], ['neu', ['mat', 'green'], [['nc', 'drop'], ['chay', -150], ['re', 'right', 180]]]],
    vat=[vat('dia', 1, 2, 'red', dx=-88), vat('kien', 5, 2, 'green', cao=100)], cong=dict(m0=3, nc0=2))

# =============================== NĂM 2 · LEVEL 1 ===============================
bai('rob21-bai02', 'Tính tỉ số truyền', (3, 3, 300), (2, 2, 0),
    'Bánh A (24 răng) gắn trên Motor1 kéo bánh B (8 răng). Muốn B quay đúng 6 vòng thì Motor1 quay mấy vòng? Đặt tốc độ 20%, cho Motor1 quay đúng số vòng đó, rồi in ra Console số vòng của Motor1.',
    ['set velocity', 'spin … for … turns', 'print'],
    [T('Motor1 quay đúng 2 vòng (24 : 8 = 3, 6 : 3 = 2)', 6, dict(k='motorCuoi', m='Motor1', g=720)), T('Tốc độ 20%', 1, dict(k='toc', m='Motor1', ds=[20])), T('In ra Console số 2', 2, dict(k='in', s='2')), T('Dùng khối spin … for', 1, SPINFOR)],
    [['tocM', 'Motor1', 20], ['quayV', 'Motor1', 2], ['in', 2]], cong=dict(m0=1))

bai('rob21-bai03', 'Về đích 1,2 mét', (7, 1, 300), (1, 1, 90),
    'Motor1 quay 1 vòng thì xe đi khoảng 475 mm. Tính số độ Motor1 cần quay để xe đi 1200 mm, tới ô XANH LÁ (5,1). Đặt lại đồng hồ, chạy 100%, tới nơi thì in số giây ra Console.',
    ['set velocity', 'reset timer', 'spin … for', 'print', 'timer in seconds'],
    [T('Dừng trong ô xanh lá (5,1)', 5, O(5, 1)), T('Tốc độ 100%', 1, dict(k='toc', m='Motor1', ds=[100])), T('Dùng khối spin … for', 1, SPINFOR), T('Bấm giờ và in thời gian', 3, VA(CO(S + 'reset_timer'), CO(S + 'timer_value'), CO('go_looks_print')))],
    [['tocM', 'Motor1', 100], ['datGio'], ['quay', 'Motor1', 909], ['in', ['gio']]],
    omau=[om(5, 1, 'green')], cong=dict(m0=1))

bai('rob21-bai05', 'Đo chu kỳ quả lắc', (3, 3, 300), (2, 2, 0),
    'Motor4 lắc quả lắc, tốc độ 50%. Đưa quả lắc lệch 30°, đặt lại đồng hồ, lặp 5 chu kỳ (mỗi chu kỳ: về 60° rồi đi 60°), in số giây ra Console, đưa quả lắc về giữa.',
    ['set velocity', 'spin … for', 'reset timer', 'repeat', 'print', 'timer in seconds'],
    [T('Quả lắc đi 30° → −30° đủ 5 lần', 4, MT('Motor4', *([30, -30] * 5))), T('Cuối cùng quả lắc về giữa (0°)', 2, dict(k='motorCuoi', m='Motor4', g=0)), T('Dùng khối repeat', 2, CO(C + 'repeat')), T('Bấm giờ và in thời gian', 2, VA(CO(S + 'reset_timer'), CO(S + 'timer_value'), CO('go_looks_print')))],
    [['tocM', 'Motor4', 50], ['quay', 'Motor4', 30], ['datGio'], ['lap', 5, [['quay', 'Motor4', -60], ['quay', 'Motor4', 60]]], ['in', ['gio']], ['quay', 'Motor4', -30]], cong=dict(m0=1, m1=4))

bai('rob21-bai06', 'Tăng tốc – giảm tốc – dừng đúng đích', (6, 1, 300), (1, 1, 90),
    'Đường đua 1200 mm. Chia thành 5 đoạn với tốc độ 30% → 60% → 100% → 60% → 30%, dừng đúng ô XANH LÁ (5,1). Bấm giờ từ lúc xuất phát và in thời gian khi về đích.',
    ['set drive velocity', 'drive … for', 'reset timer', 'print', 'timer in seconds'],
    [T('Dừng trong ô xanh lá (5,1)', 4, O(5, 1)), T('Có đủ tốc độ 30%, 60%, 100%', 3, dict(k='tocXe', ds=[30, 60, 100])), T('Không chạm tường cuối đường', 1, K_SACH), T('Bấm giờ và in thời gian', 2, VA(CO(S + 'reset_timer'), CO(S + 'timer_value'), CO('go_looks_print')))],
    [['datGio'], ['tocXe', 30], ['chay', 200], ['tocXe', 60], ['chay', 200], ['tocXe', 100], ['chay', 400], ['tocXe', 60], ['chay', 200], ['tocXe', 30], ['chay', 200], ['in', ['gio']]],
    omau=[om(5, 1, 'green')])

bai('rob21-bai07', 'Chở nguyên liệu về kho', (5, 1, 300), (1, 1, 90),
    'Đèn ĐỎ, chờ nhấn LED Bumper thì đèn XANH LÁ. Xe chạy 50% tới mỏ — ô vàng (3,1). Motor3 tốc độ 30% quay 180° để đổ nguyên liệu, chờ 2 giây, quay ngược 180°. Lùi về START, đèn ĐỎ.',
    ['set drive velocity', 'drive … for', 'set velocity', 'spin Motor3 … for', 'wait until', 'pressed?'],
    [T('Tới mỏ (3,1) rồi về START', 4, QUA((1, 1), (3, 1), (1, 1))), T('Motor3 quay 180° rồi về 0°', 3, MT('Motor3', 180, 0)), T('Tốc độ Motor3 là 30%', 1, dict(k='toc', m='Motor3', ds=[30])), T('Xuất phát bằng LED Bumper, đèn đỏ → xanh → đỏ', 2, VA(BUMP, DEN('red', 'green', 'red')))],
    [['den', 'red'], ['choBam'], ['den', 'green'], ['tocXe', 50], ['chay', 600], ['tocM', 'Motor3', 30], ['quay', 'Motor3', 180], ['cho', 2], ['quay', 'Motor3', -180], ['chay', -600], ['den', 'red']],
    omau=[om(3, 1, 'yellow')])

bai('rob21-bai08', 'Giao hàng lên kệ', (6, 1, 300), (1, 1, 90),
    'Đặt mốc 0 cho Motor3, giữ chặt (hold). Tiến 150 mm luồn càng, nâng tới 30°, chở đi 600 mm, nâng tới 150° ngang kệ, tiến 50 mm, hạ tới 30° đặt hàng, lùi 200 mm, hạ càng về 0°.',
    ['set position', 'set stopping hold', 'spin to position', 'drive … for'],
    [T('Motor3 đi 30° → 150° → 30° → 0°', 5, MT('Motor3', 30, 150, 30, 0)), T('Dừng trong ô xanh lá (3,1)', 3, VA(O(3, 1), QUA((3, 1)))), T('Dùng spin to position và hold', 2, VA(SPINPOS, CO(M + 'set_motor_stopping')))],
    [['datVT', 'Motor3', 0], ['kieuDung', 'Motor3', 'hold'], ['tocXe', 40], ['chay', 150], ['vitri', 'Motor3', 30], ['chay', 600], ['vitri', 'Motor3', 150], ['chay', 50], ['vitri', 'Motor3', 30], ['chay', -200], ['vitri', 'Motor3', 0]],
    omau=[om(3, 1, 'green')])

bai('rob21-bai10', 'Sứ mệnh cứu trợ', (5, 1, 300), (1, 1, 90),
    'Motor3 nâng cần (30%, hold), Motor1 chạy xe. Đèn XANH LÁ, chờ nhấn LED Bumper (đã móc hàng): đèn ĐỎ, nâng cần tới 120°, Motor1 chạy 2 vòng tới trạm, hạ cần về 0°, đèn XANH LÁ. Chờ nhấn lần nữa (đã tháo hàng): nâng cần 120°, Motor1 lùi 2 vòng về START.',
    ['spin to position', 'set stopping hold', 'spin Motor1 … for … turns', 'wait until', 'pressed?', 'set LEDBumper color'],
    [T('Tới trạm (3,1) rồi về START', 4, QUA((1, 1), (3, 1), (1, 1))), T('Cần Motor3: 120° → 0° → 120°', 3, MT('Motor3', 120, 0, 120)), T('Đèn xanh → đỏ → xanh', 1, DEN('green', 'red', 'green')), T('Chờ thợ móc hàng bằng LED Bumper', 2, VA(WAITU, BUMP))],
    [['kieuDung', 'Motor3', 'hold'], ['tocM', 'Motor3', 30], ['den', 'green'], ['choBam'], ['choNha'], ['den', 'red'], ['vitri', 'Motor3', 120], ['quayV', 'Motor1', 2], ['vitri', 'Motor3', 0], ['den', 'green'], ['choBam'], ['choNha'], ['vitri', 'Motor3', 120], ['quayV', 'Motor1', -2]],
    omau=[om(3, 1, 'green')], cong=dict(m0=4, m1=1, m2=3))

# =============================== NĂM 2 · LEVEL 2 ===============================
bai('rob22-bai01', 'Tìm ô xanh rồi thả vật', (2, 2, 400), (1, 1, 0),
    'Đĩa sắt nằm sẵn dưới nam châm. Đặt mốc 0 cho Motor1, tốc độ 30%. Hút đĩa, quay cánh tay tới khi Mắt thấy vùng XANH LÁ thì dừng, thả đĩa, chờ 1 giây rồi đưa tay về vị trí 0°.',
    ['set position', 'set velocity', 'spin', 'wait until', 'stop', 'energize boost / drop', 'spin to position'],
    [T('Đĩa rời khỏi chỗ cũ và đã thả', 4, dict(k='vat', i=0, cs=[[1, 1], [1, 2], [2, 2]], tha=1)), T('Cánh tay về 0°', 2, dict(k='motorCuoi', m='Motor1', g=0)), T('Tốc độ 30%', 1, dict(k='toc', m='Motor1', ds=[30])), T('Dừng tay nhờ Mắt, có hút và thả', 3, VA(MAU, NCH))],
    [['datVT', 'Motor1', 0], ['tocM', 'Motor1', 30], ['nc', 'boost'], ['cho', 1], ['mChay', 'Motor1'], ['choMat', 'green'], ['mDung', 'Motor1'], ['nc', 'drop'], ['cho', 1], ['vitri', 'Motor1', 0]],
    omau=[om(2, 2, 'green'), om(1, 2, 'blue')], vat=[vat('dia', 2, 1, 'red', nc=1)], cong=dict(ghep='^Mảnh đỏ vuông', cat=[['Chốt xanh lá', 'Mảnh trắng 4x6'], ['Mảnh nối cam', 'Mảnh trắng 4x6']]))

bai('rob22-bai02', 'Hai motor: xoay và nâng', (2, 2, 400), (1, 1, 0),
    'Motor1 xoay đế (40%), Motor4 nâng tay (30%, hold). Hút đĩa dưới nam châm, nâng tay (Motor4 quay ngược 40°), xoay đế 90°, hạ tay về 0°, thả đĩa, nâng tay 40° rồi xoay đế về 0°.',
    ['set velocity', 'spin to position', 'set stopping hold', 'energize boost / drop', 'wait'],
    [T('Tay Motor4: −40° → 0° → −40°', 3, MT('Motor4', -40, 0, -40)), T('Đế Motor1: 90° rồi về 0°', 3, MT('Motor1', 90, 0)), T('Đĩa đã được chuyển chỗ và thả', 2, dict(k='vat', i=0, cs=[[1, 1], [1, 2], [2, 2]], tha=1)), T('Tốc độ đế 40%, tay 30%', 2, VA(dict(k='toc', m='Motor1', ds=[40]), dict(k='toc', m='Motor4', ds=[30])))],
    [['tocM', 'Motor1', 40], ['tocM', 'Motor4', 30], ['kieuDung', 'Motor4', 'hold'], ['nc', 'boost'], ['cho', 1], ['vitri', 'Motor4', -40], ['vitri', 'Motor1', 90], ['vitri', 'Motor4', 0], ['nc', 'drop'], ['cho', 1], ['vitri', 'Motor4', -40], ['vitri', 'Motor1', 0]],
    vat=[vat('dia', 2, 1, 'red', nc=1)], cong=dict(ghep='^Mảnh đỏ vuông', cat=[['Chốt xanh lá', 'Mảnh trắng 4x6'], ['Mảnh nối cam', 'Mảnh trắng 4x6']]))

bai('rob22-bai03', 'Cẩu hàng từ A sang B', (3, 3, 300), (2, 2, 0),
    'Motor1 xoay đế, Motor4 nâng hạ cần, Motor3 đóng mở tay gắp. Trình tự: mở tay gắp (Motor3 tới 60°), hạ cần (Motor4 tới 150°), kẹp (Motor3 về 0°), nâng cần (Motor4 về 0°), xoay đế sang B (Motor1 tới 90°), hạ cần, mở tay gắp thả hàng.',
    ['spin to position', 'set velocity', 'wait'],
    [T('Tay gắp Motor3: 60° → 0° → 60°', 3, MT('Motor3', 60, 0, 60)), T('Cần Motor4: 150° → 0° → 150°', 3, MT('Motor4', 150, 0, 150)), T('Đế Motor1 xoay tới 90°', 3, MT('Motor1', 90)), T('Dùng spin to position', 1, SPINPOS)],
    [['tocM', 'Motor1', 30], ['tocM', 'Motor3', 30], ['tocM', 'Motor4', 30], ['vitri', 'Motor3', 60], ['vitri', 'Motor4', 150], ['vitri', 'Motor3', 0], ['cho', 1], ['vitri', 'Motor4', 0], ['vitri', 'Motor1', 90], ['vitri', 'Motor4', 150], ['vitri', 'Motor3', 60]],
    cong=dict(m0=4, m1=3, m2=1))

bai('rob22-bai05', 'Thu gom – vận chuyển – thả', (5, 1, 300), (1, 1, 90),
    'Xe chạy 40%, tiến 150 mm để nam châm ở ngay trên đĩa. Hạ nam châm (Motor2 quay 160°), hút, chờ 1 giây, nâng (quay ngược 160°). Tiến 600 mm sang ô XANH LÁ, hạ, thả, nâng rồi lùi 100 mm. Hạ trước khi hút, nâng trước khi đi.',
    ['set drive velocity', 'drive … for', 'spin Motor2 … for', 'energize boost / drop', 'wait'],
    [T('Đĩa nằm trong ô xanh lá (4,1) và đã thả', 5, VAT(0, 4, 1)), T('Motor2 hạ – nâng đủ hai lần', 3, MT('Motor2', 160, 0, 160, 0)), T('Dùng nam châm boost và drop', 2, NCH)],
    [['tocXe', 40], ['chay', 150], ['quay', 'Motor2', 160], ['nc', 'boost'], ['cho', 1], ['quay', 'Motor2', -160], ['chay', 600], ['quay', 'Motor2', 160], ['nc', 'drop'], ['cho', .5], ['quay', 'Motor2', -160], ['chay', -100]],
    omau=[om(4, 1, 'green')], vat=[vat('dia', 2, 1, 'red')])

bai('rob22-bai06', 'Phân loại liên tục 2 màu', (3, 3, 300), (2, 2, 0),
    'Hàng tới lần lượt dưới Mắt: đỏ, xanh lá, đỏ (mỗi món 6 giây). Lặp 3 lần: chờ thấy hàng, đợi 0,5 giây; nếu ĐỎ thì mâm Motor1 quay tới 90° rồi về 0°, không thì quay tới −90° rồi về 0°. Chờ hàng đi khỏi rồi mới lặp.',
    ['repeat / forever', 'wait until', 'if … then … else', 'eye detects red?', 'spin to position'],
    [T('Mâm đi 90° → 0° → −90° → 0° → 90° → 0°', 5, MT('Motor1', 90, 0, -90, 0, 90, 0)), T('Dùng if … then … else với eye detects', 3, VA(IFE, MAU)), T('Dùng khối lặp', 2, LAP)],
    [['tocM', 'Motor1', 50], ['lap', 3, [['choDK', ['hoac', ['mat', 'red'], ['mat', 'green']]], ['cho', .5], ['neu', ['mat', 'red'], [['vitri', 'Motor1', 90], ['vitri', 'Motor1', 0]], [['vitri', 'Motor1', -90], ['vitri', 'Motor1', 0]]], ['choDK', ['khong', ['hoac', ['mat', 'red'], ['mat', 'green']]]]]]],
    vat=[vat('khoi', 2, 2, 'red', eye=1, roi=1, mau=['red', 'green', 'red'], nhip=6)], cong=dict(m0=1))

bai('rob22-bai07', 'Phân loại vào bốn ô A – B – C – D', (3, 3, 300), (2, 2, 0),
    'Hàng tới lần lượt: đỏ, xanh lá, xanh dương, vàng (mỗi món 7 giây). Motor4 xoay đế, Motor1 đẩy hàng, mỗi động tác xong thì về 0°. ĐỎ → ô A: đế 90°, đẩy 90°. XANH LÁ → ô B: đế 90°, đẩy −90°. XANH DƯƠNG → ô C: đế −90°, đẩy 90°. Màu khác → ô D: đế −90°, đẩy −90°.',
    ['repeat', 'if … else if … else', 'eye detects …?', 'spin to position', 'set velocity'],
    [T('Đế Motor4 quay đúng bốn lượt', 3, MT('Motor4', 90, 0, 90, 0, -90, 0, -90, 0)), T('Cần đẩy Motor1 đúng bốn lượt', 3, MT('Motor1', 90, 0, -90, 0, 90, 0, -90, 0)), T('Dùng if … else if … else', 2, IF3), T('Hỏi màu bằng eye detects', 2, MAU)],
    [['tocM', 'Motor4', 60], ['tocM', 'Motor1', 60], ['lap', 4, [['choDK', 'thay'], ['cho', .5],
        ['neu3', ['mat', 'red'], [['vitri', 'Motor4', 90], ['vitri', 'Motor1', 90], ['vitri', 'Motor1', 0], ['vitri', 'Motor4', 0]], ['mat', 'green'], [['vitri', 'Motor4', 90], ['vitri', 'Motor1', -90], ['vitri', 'Motor1', 0], ['vitri', 'Motor4', 0]],
            [['neu', ['mat', 'blue'], [['vitri', 'Motor4', -90], ['vitri', 'Motor1', 90], ['vitri', 'Motor1', 0], ['vitri', 'Motor4', 0]], [['vitri', 'Motor4', -90], ['vitri', 'Motor1', -90], ['vitri', 'Motor1', 0], ['vitri', 'Motor4', 0]]]]], ['choDK', ['khong', 'thay']]]]],
    vat=[vat('khoi', 2, 2, 'red', eye=1, mau=['red', 'green', 'blue', 'yellow'], nhip=7)], cong=dict(m0=4, m1=1))

bai('rob22-bai08', 'Giao hàng theo la bàn', (4, 3, 400), (1, 1, 90),
    'Xe chạy 50%, rẽ 50%. Hướng lúc xuất phát là 0°. Mỗi ô 400 mm. Tiến 2 ô, quay về hướng 90°, tiến 2 ô tới kho XANH LÁ (3,3), chờ 1 giây giao hàng. Quay về hướng 180°, tiến 2 ô, quay về hướng 270°, tiến 2 ô về START, quay về hướng 0°. Chỉ dùng "turn to heading" để rẽ.',
    ['set drive / turn velocity', 'drive … for', 'turn to heading', 'wait'],
    [T('Đi đúng đường: (3,1) → (3,3) → (1,3)', 3, QUA((3, 1), (3, 3), (1, 3))), T('Về START, đầu xe đúng hướng cũ', 4, K_VE), T('Dùng turn to heading', 3, CO(D + 'turn_to_heading'))],
    [['tocXe', 50], ['tocRe', 50], ['chay', 800], ['huong', 90], ['chay', 800], ['cho', 1], ['huong', 180], ['chay', 800], ['huong', 270], ['chay', 800], ['huong', 0]],
    omau=[om(3, 1, 'yellow'), om(3, 3, 'green'), om(1, 3, 'yellow')])

bai('rob22-bai10', 'Nhận hàng – vận chuyển – giao', (4, 3, 400), (1, 1, 90),
    'Mỗi ô 400 mm. Motor3 là cần ôm: −50° = ôm, 0° = mở. Đặt mốc 0, giữ chặt (hold), hết giờ (timeout) 2 giây. Tiến 2 ô tới điểm nhận hàng (ô vàng), ôm kiện. Quay về hướng 90°, chở 2 ô tới công trường XANH LÁ (3,3), mở cần, lùi 400 mm, quay về hướng 270°.',
    ['set position', 'set stopping hold', 'set timeout', 'spin to position', 'drive … for', 'turn to heading'],
    [T('Đi qua (3,1) rồi tới công trường (3,3)', 4, QUA((3, 1), (3, 3))), T('Cần Motor3 ôm −50° rồi mở 0°', 3, MT('Motor3', -50, 0)), T('Dùng hold và timeout cho cần ôm', 2, VA(CO(M + 'set_motor_stopping'), CO(M + 'set_motor_timeout'))), T('Rẽ bằng turn to heading', 1, CO(D + 'turn_to_heading'))],
    [['datVT', 'Motor3', 0], ['kieuDung', 'Motor3', 'hold'], ['hetGio', 'Motor3', 2], ['tocXe', 40], ['chay', 800], ['vitri', 'Motor3', -50], ['huong', 90], ['chay', 800], ['vitri', 'Motor3', 0], ['chay', -400], ['huong', 270]],
    omau=[om(3, 1, 'yellow'), om(3, 3, 'green')])

# =============================== NĂM 2 · LEVEL 3 ===============================
bai('rob23-bai01', 'Đón khách từng cabin', (3, 3, 300), (2, 2, 0),
    'Motor1 tốc độ 30%, giữ chặt (hold). Motor1 quay 270° thì vòng quay đi được 1/4 vòng. Lặp 4 lần: đèn XANH LÁ, chờ nhấn rồi thả LED Bumper, đèn ĐỎ, quay 270° đưa cabin kế tiếp xuống. Xong thì tắt đèn.',
    ['repeat', 'wait until', 'pressed?', 'not', 'set LEDBumper color', 'spin … for', 'set stopping hold'],
    [T('Motor1 dừng ở 270° → 540° → 810° → 1080°', 5, MT('Motor1', 270, 540, 810, 1080)), T('Đèn xanh khi đón, đỏ khi quay, xong thì tắt', 2, DEN('green', 'red', 'green', 'red', 'green', 'red', 'green', 'red', 'none')), T('Dùng khối repeat', 2, CO(C + 'repeat')), T('Chờ LED Bumper', 1, BUMP)],
    [['tocM', 'Motor1', 30], ['kieuDung', 'Motor1', 'hold'], ['lap', 4, [['den', 'green'], ['choBam'], ['choNha'], ['den', 'red'], ['quay', 'Motor1', 270]]], ['den', 'off']], cong=dict(m0=1))

bai('rob23-bai02', 'Gác cổng bằng biến Boolean', (3, 3, 300), (2, 2, 0),
    'Hai người đưa thẻ trước Mắt: thẻ xanh lá rồi thẻ đỏ (mỗi thẻ 9 giây). Lặp 2 lần: chờ thấy thẻ, đợi 0,5 giây, đặt biến choPhepVao = "Mắt thấy xanh lá?". Nếu choPhepVao: đèn XANH LÁ, cổng Motor1 mở 45°, chờ 2 giây, đóng 0°. Nếu không: đèn ĐỎ, chốt Motor3 khoá 180°, chờ 1 giây, mở khoá 0°. Tắt đèn, chờ rút thẻ.',
    ['set biến Boolean', 'if … then … else', 'eye detects green?', 'spin to position', 'repeat', 'not'],
    [T('Thẻ xanh: cổng Motor1 mở 45° rồi đóng', 2, MT('Motor1', 45, 0)), T('Thẻ đỏ: chốt Motor3 khoá 180° rồi mở', 2, MT('Motor3', 180, 0)), T('Đèn xanh → tắt → đỏ → tắt', 1, DEN('green', 'none', 'red', 'none')), T('Có đặt và dùng biến Boolean', 2, VA(CO('go_variables_set_boolean'), CO('go_variables_boolean'))), T('Dùng if … then … else', 2, IFE), T('Chờ đúng 0,5 giây, 2 giây và 1 giây', 1, CHO(.5, 2, 1))],
    [['tocM', 'Motor1', 30], ['tocM', 'Motor3', 50], ['lap', 2, [['choDK', 'thay'], ['cho', .5], ['datDung', 'choPhepVao', ['mat', 'green']], ['neu', ['dung', 'choPhepVao'], [['den', 'green'], ['vitri', 'Motor1', 45], ['cho', 2], ['vitri', 'Motor1', 0]], [['den', 'red'], ['vitri', 'Motor3', 180], ['cho', 1], ['vitri', 'Motor3', 0]]], ['den', 'off'], ['choDK', ['khong', 'thay']]]]],
    vat=[vat('khoi', 2, 2, 'green', eye=1, mau=['green', 'red'], nhip=9)], cong=dict(m0=1, m1=3))

bai('rob23-bai03', 'Robot nhớ đường', (5, 4, 300), (1, 1, 90),
    'Lưu lộ trình vào danh sách duongDi = 300, 90, 600. Nhấn LED Bumper để bắt đầu: mở càng (Motor3 tới −25°), chạy tới khi thấy hàng, khép càng (Motor3 về 0°). Rồi đi theo danh sách: lùi mục 1 mm, rẽ phải mục 2 độ, tiến mục 3 mm, mở càng thả hàng.',
    ['set list', 'item … of', 'wait until', 'pressed?', 'spin to position', 'drive until object', 'drive … for', 'turn … for'],
    [T('Tới ô xanh lá (2,3)', 4, O(2, 3)), T('Càng mở – khép – mở (−25° → 0° → −25°)', 2, MT('Motor3', -25, 0, -25, sai=7)), T('Có tạo danh sách và lấy mục theo số thứ tự', 3, VA(CO('go_list_set'), dict(k='soKhoi', ds=['go_list_item'], min=3))), T('Tìm hàng bằng Mắt', 1, FOUND)],
    [['ds', 'duongDi', [300, 90, 600]], ['choBam'], ['choNha'], ['tocXe', 30], ['vitri', 'Motor3', -25], ['xeToi'], ['vitri', 'Motor3', 0], ['chay', ['muc', 1, 'duongDi'], 'rev'], ['re', 'right', ['muc', 2, 'duongDi']], ['chay', ['muc', 3, 'duongDi']], ['vitri', 'Motor3', -25]],
    omau=[om(2, 3, 'green')], vat=[vat('khoi', 4, 1, 'red', dx=-60)])

bai('rob23-bai05', 'Hàm nắm tay – mở tay', (3, 3, 300), (2, 2, 0),
    'Tạo hai khối của em (My Block): napTay = đèn ĐỎ, Motor1 tới 90°; moTay = đèn XANH LÁ, Motor1 về 0°. Chương trình chính: Motor1 50%, đặt mốc 0, lặp 3 lần: napTay, chờ 1 giây, moTay, chờ 1 giây.',
    ['define My Block', 'gọi My Block', 'spin to position', 'set position', 'repeat', 'set LEDBumper color'],
    [T('Tay nắm – mở đủ 3 lần (90° → 0°)', 4, MT('Motor1', 90, 0, 90, 0, 90, 0)), T('Có định nghĩa và gọi 2 khối của em', 4, VA(dict(k='soKhoi', ds=['go_myblock_define', 'go_myblock_define_n'], min=2), dict(k='soKhoi', ds=['go_myblock_call', 'go_myblock_call_n'], min=2))), T('Đèn đỏ khi nắm, xanh khi mở', 1, DEN('red', 'green', 'red', 'green')), T('Dùng repeat', 1, CO(C + 'repeat'))],
    dict(chinh=[['tocM', 'Motor1', 50], ['datVT', 'Motor1', 0], ['lap', 3, [['goi', 'napTay'], ['cho', 1], ['goi', 'moTay'], ['cho', 1]]]],
         khoi=dict(napTay=dict(lam=[['den', 'red'], ['vitri', 'Motor1', 90]]), moTay=dict(lam=[['den', 'green'], ['vitri', 'Motor1', 0]]))), cong=dict(m0=1))

bai('rob23-bai06', 'Máy phá đá tự động', (3, 3, 300), (2, 2, 0),
    'Tạo khối của em có 1 số: dapBua (goc) = Motor1 tới vị trí goc rồi về 0°. Chương trình chính: Motor1 80%, đặt mốc 0, đèn XANH LÁ; chờ nhấn LED Bumper, đèn ĐỎ, băng chuyền Motor3 quay; lặp 3 lần: dapBua 90, dapBua 30; dừng Motor3, đèn XANH LÁ.',
    ['define My Block có tham số', 'gọi My Block', 'repeat', 'spin / stop', 'wait until', 'pressed?'],
    [T('Búa đập 90° rồi 30°, đủ 3 lượt', 4, MT('Motor1', 90, 0, 30, 0, 90, 0, 30, 0, 90, 0, 30, 0)), T('Khối của em có tham số, gọi ít nhất 2 lần', 4, VA(CO('go_myblock_define_n'), CO('go_myblock_param'), dict(k='soKhoi', ds=['go_myblock_call_n'], min=2))), T('Đèn xanh → đỏ → xanh', 1, DEN('green', 'red', 'green')), T('Băng chuyền Motor3 có quay rồi dừng', 1, VA(CO(M + 'spin'), CO(M + 'stop_motor')))],
    dict(chinh=[['tocM', 'Motor1', 80], ['datVT', 'Motor1', 0], ['den', 'green'], ['choBam'], ['choNha'], ['den', 'red'], ['mChay', 'Motor3'], ['lap', 3, [['goi', 'dapBua', 90], ['goi', 'dapBua', 30]]], ['mDung', 'Motor3'], ['den', 'green']],
         khoi=dict(dapBua=dict(ts='goc', lam=[['vitri', 'Motor1', ['ts', 'goc']], ['vitri', 'Motor1', 0]]))))

bai('rob23-bai07', 'Dọn biển và phân loại', (6, 3, 300), (1, 2, 90),
    'Tạo khối giaoHang (huong): kéo buồm Motor3 tới 180°, quay về hướng huong, tiến 300 mm, lùi 300 mm, quay về hướng 0°, hạ buồm Motor3 về 0°. Chương trình chính: chạy tới khi thấy vật thì dừng; nếu ĐỎ: đèn ĐỎ, giaoHang 270; không thì đèn XANH LÁ, giaoHang 90. Cuối cùng nếu Mắt KHÔNG thấy vật cản nữa thì tắt đèn.',
    ['define My Block có tham số', 'gọi My Block', 'turn to heading', 'wait until', 'eye found an object?', 'if … then … else', 'not'],
    [T('Đưa hàng tới khu xanh lá (3,3) rồi quay lại', 3, QUA((3, 2), (3, 3), (3, 2))), T('Buồm Motor3 kéo 180° rồi hạ về 0°', 2, MT('Motor3', 180, 0)), T('Khối giaoHang có tham số hướng', 3, VA(CO('go_myblock_define_n'), CO('go_myblock_param'), CO('go_myblock_call_n'))), T('Có dùng khối not', 1, CO('go_operator_not')), T('Hàng xanh lá thì đèn xanh lá', 1, DEN('green'))],
    dict(chinh=[['denMat', 'on'], ['tocXe', 40], ['xeChay'], ['choDK', 'thay'], ['xeDung'], ['neu', ['mat', 'red'], [['den', 'red'], ['goi', 'giaoHang', 270]], [['den', 'green'], ['goi', 'giaoHang', 90]]], ['neu', ['khong', 'thay'], [['den', 'off']]]],
         khoi=dict(giaoHang=dict(ts='huong', lam=[['vitri', 'Motor3', 180], ['huong', ['ts', 'huong']], ['chay', 300], ['chay', -300], ['huong', 0], ['vitri', 'Motor3', 0]]))),
    omau=[om(3, 3, 'green'), om(3, 1, 'red')], vat=[vat('kien', 4, 2, 'green', dx=-60)])

bai('rob23-bai08', 'Trạm giao hàng hai làng', (5, 5, 300), (3, 3, 0),
    'Tạo khối diGiao (huong): tắt đèn, quay về hướng huong, tiến 300 mm, chờ 1 giây, lùi 300 mm, quay về hướng 0°. Phiếu giao hàng đặt trước Mắt. Chương trình chính: đèn XANH LÁ, chờ nhấn rồi thả LED Bumper; nếu Mắt thấy phiếu thì hỏi tiếp: ĐỎ → diGiao 270, XANH LÁ → diGiao 90, khác → đèn ĐỎ; nếu không có phiếu → đèn ĐỎ.',
    ['if lồng nhau', 'eye found an object?', 'eye detects …?', 'define My Block có tham số', 'turn to heading', 'pressed?'],
    [T('Tới làng xanh lá (4,3) rồi quay về trạm', 3, QUA((3, 3), (4, 3), (3, 3))), T('Hỏi có phiếu chưa rồi mới hỏi màu (if lồng nhau)', 2, VA(CO(S + 'eye_found_object'), MAU, dict(k='soKhoi', ds=[C + 'if_then', C + 'if_then_else', C + 'if_elseif_else'], min=2))), T('Khối diGiao có tham số hướng', 3, VA(CO('go_myblock_define_n'), CO('go_myblock_param'), CO('go_myblock_call_n'))), T('Xuất phát bằng LED Bumper', 1, BUMP), T('Đèn xanh lá khi chờ, tắt khi đi giao', 1, DEN('green', 'none'))],
    dict(chinh=[['tocXe', 50], ['den', 'green'], ['choBam'], ['choNha'], ['neu', 'thay', [['neu3', ['mat', 'red'], [['goi', 'diGiao', 270]], ['mat', 'green'], [['goi', 'diGiao', 90]], [['den', 'red']]]], [['den', 'red']]]],
         khoi=dict(diGiao=dict(ts='huong', lam=[['den', 'off'], ['huong', ['ts', 'huong']], ['chay', 300], ['cho', 1], ['chay', -300], ['huong', 0]]))),
    omau=[om(4, 3, 'green'), om(2, 3, 'red')], vat=[vat('kien', 3, 3, 'green', eye=1)], cong=dict(banhRang=1, daoDau=1))

bai('rob23-bai10', 'Thang máy chọn tầng', (6, 1, 300), (1, 1, 90),
    'Tạo khối nangHa (do) = Motor3 tới vị trí do. Nhấn LED Bumper để bắt đầu: nangHa 900, chạy 40% tới khi thấy thẻ ở kệ thì dừng, chờ 0,5 giây. Thẻ ĐỎ: phát tin tang1 và chờ; thẻ XANH LÁ: phát tin tang2 và chờ; khác: đèn ĐỎ. Rồi lùi 300 mm. Nhận tang1: nangHa 360, chờ 2 giây, nangHa 900. Nhận tang2: nangHa 720, chờ 2 giây, nangHa 900.',
    ['define My Block có tham số', 'broadcast … and wait', 'when I receive', 'if … else if … else', 'eye detects …?', 'wait until'],
    [T('Hàng xuống đúng tầng 2: 900° → 720° → 900°', 3, MT('Motor3', 900, 720, 900, sai=10)), T('Dùng broadcast và when I receive', 2, VA(CO('go_events_broadcast_and_wait', 'go_events_broadcast'), CO('go_events_when_broadcasted'))), T('Khối nangHa có tham số độ', 2, VA(CO('go_myblock_define_n'), CO('go_myblock_param'), CO('go_myblock_call_n'))), T('Không đâm kệ, lùi về sau khi giao', 2, dict(k='va', ds=[dict(k='vat', i=0, cs=[[5, 1]]), O(4, 1)])), T('Chờ 0,5 giây trước kệ, 2 giây ở mỗi tầng', 1, CHO(.5, 2, 2))],
    dict(chinh=[['tocM', 'Motor3', 80], ['kieuDung', 'Motor3', 'hold'], ['datVT', 'Motor3', 0], ['choBam'], ['choNha'], ['goi', 'nangHa', 900], ['tocXe', 40], ['xeChay'], ['choDK', 'thay'], ['xeDung'], ['cho', .5],
                ['neu3', ['mat', 'red'], [['phat', 'tang1', 1]], ['mat', 'green'], [['phat', 'tang2', 1]], [['den', 'red']]], ['chay', -300]],
         khoi=dict(nangHa=dict(ts='do', lam=[['vitri', 'Motor3', ['ts', 'do']]])),
         nhan=dict(tang1=[['goi', 'nangHa', 360], ['cho', 2], ['goi', 'nangHa', 900]], tang2=[['goi', 'nangHa', 720], ['cho', 2], ['goi', 'nangHa', 900]])),
    vat=[vat('khoi', 5, 1, 'green', cao=78, dx=60)])

# cơ cấu chuyển động của các bài có cần nâng / tay quay / thanh răng: khoa = chi tiết khoá cứng trên trục, truot = thân chỉ trượt thẳng đứng,
# rang = thanh răng (r mm mỗi rad, chiều, hành trình lên / xuống mm), cat = cặp chi tiết chạm nhau trong CAD nhưng không giữ nhau
CO_CAU = {
    'rob12-bai06': dict(khoa='^Mảnh đỏ 2x2', cat=[['Chốt đỏ', 'Mảnh xanh dương vuông']], gh=dict(m0=[-70, 90])),
    'rob13-bai03': dict(khop=dict(khoa='^Thanh mảnh xanh dương'), dao=['m0'], gh=dict(m0=[-100, 250])),
    'rob13-bai06': dict(khop=dict(khoa='^Thanh mảnh xanh dương'), dao=['m0']),
    'rob21-bai08': dict(khop=dict(truot='^Thanh trượt', rang=dict(r=12.6, chieu=1, len=36, xuong=12))),
    'rob22-bai03': dict(khop=dict(truot='^Mảnh xanh vuông'), dao=['m0']),
    'rob22-bai05': dict(khop=dict(truot='^Thanh trượt'), dao=['m0']),
    'rob22-bai06': dict(cat=[['Mắt (Eye)', 'Mảnh vàng vuông']]),
}
for _k, _v in CO_CAU.items(): BAI[_k]['cong'].update(_v)

if __name__ == '__main__':
    n = 0
    for k, b in BAI.items():
        if len(sys.argv) > 1 and k not in sys.argv[1:]: continue
        ds = [d for d in glob.glob(os.path.join(BT, k + '*')) if os.path.isdir(d)]
        assert len(ds) == 1, (k, ds); slug = os.path.basename(ds[0])
        json.dump(dict(v=3, bai=slug, cong=b['cong'], de=[b['de']]), open(os.path.join(ds[0], 'sa-ban.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); n += 1
    print(n, 'bài')
