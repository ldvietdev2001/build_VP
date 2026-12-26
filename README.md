# Mô hình 3D — model.zero1.id.vn

Thư viện hướng dẫn 3D dành cho giáo viên đã được duyệt, kèm **lớp học để giao và chấm bài tập về nhà** — **bản bán riêng**: tài khoản và CSDL riêng, không liên quan LMS / CRM của Zero1. Bài tập về nhà (`btvn/`, `bai-co-dinh/`) nằm trong lớp học, không còn mở công khai: phụ huynh đăng nhập để con làm bài của buổi hoặc luyện thêm, bài tự nộp cho thầy cô (xem *Lớp học & bài tập về nhà*).

> Nội dung (mô hình, `viewer/`, `btvn/`, script dựng) được chép giống hệt sang bản tích hợp trong repo Zero1 (`D:\Lms_zero1\mohinh`). **Sửa bài ở đây thì chạy `node dong-bo.mjs D:\Lms_zero1\mohinh` để chép sang** (và ngược lại). Quy tắc nội dung chung: xem mục *Nội dung dùng chung* bên dưới.

## Tài khoản và chạy cục bộ

Với Node 24, từ thư mục gốc repo:

```powershell
npm ci
npm run admin -- admin@example.edu.vn
npm run dev
```

`npm run dev` dùng nodemon để tự khởi động lại khi sửa server, Worker hoặc schema tài khoản. Với HTML, CSS và JavaScript phía trình duyệt, tải lại trang để xem thay đổi.

Lệnh `npm run admin` khởi tạo tài khoản admin trong SQLite và in mật khẩu ngẫu nhiên một lần. Thêm `--dev` để tạo tài khoản **dev**: `npm run admin -- dev@example.edu.vn --dev`. Có thể đặt `MODEL_ADMIN_PASSWORD` trước khi chạy. Tài khoản nằm ngoài thư mục web tại `.local/accounts.sqlite`. Dùng `MODEL_DB_PATH` để đổi vị trí. Lệnh tạo admin từ chối ghi đè email đã có.

- `http://localhost:4454/` mở thư viện. Giáo viên tự đăng ký tại `/dang-ky`, sau đó đợi admin duyệt.
- Năm vai trò: **teacher** xem thư viện và chấm bài lớp mình dạy. **staff** (nhân sự phụ trách) xem thư viện, tạo lớp, nhận học sinh. **parent** (phụ huynh, đăng nhập bằng số điện thoại) chỉ cho con làm bài — không xem được thư viện. **admin** quản lý giáo viên / nhân sự và mọi lớp. **dev** làm được mọi việc của admin, và là vai trò duy nhất được xem nhật ký truy cập, khóa / mở khóa bất kỳ IP hay tài khoản nào (kể cả admin, trừ chính mình).
- `/quan-tri` dành cho admin và dev để thêm, duyệt, sửa (cả vai trò giáo viên ↔ nhân sự), thu hồi quyền hoặc xóa tài khoản (có tìm kiếm và lọc theo trạng thái). Tài khoản phụ huynh không nằm ở đây — nhân sự cấp trong từng lớp. Thay đổi tài khoản có hiệu lực từ yêu cầu tiếp theo của phiên đang mở. Tài khoản bị dev khóa thì admin chỉ xem được, không sửa, duyệt hay xóa.
- `/btvn/` (thư viện bài tập) cần đăng nhập, mọi vai trò. Mỗi bài có đường dẫn `/btvn/<slug>/` và ba hoạt động; bài dùng lại lưới mô hình và dữ liệu bước lắp của chính bài đó qua đường dẫn BTVN. Những trang bài tập cũ tự chuyển đến địa chỉ mới. Danh mục `/btvn/` chuyển về `/luyen-them`. Chỉ ảnh bìa `/btvn/<slug>/anh-bia.webp` (trang đăng nhập dùng) và lưới chi tiết dùng chung còn công khai.
- Học sinh làm bài qua tài khoản phụ huynh: bài trong khung của trang lớp học, làm xong tự nộp (kèm **mã hoàn thành**) cho thầy cô.
- Kiểm tra: `npm test`.

## Triển khai Cloudflare Pages

Tạo D1 cho tài khoản mô hình, áp dụng `accounts.sql` và gắn database với Pages dưới binding **MODEL_DB**. Tạo admin (và dev, thêm `--dev`) riêng trên D1 bằng SQL do CLI xuất ra.

Lớp học lưu file bài nộp (ảnh robot, file dự án Xưởng) trên R2: tạo bucket (vd. `wrangler r2 bucket create zero1-model-bai-nop`) và gắn với Pages dưới binding **MODEL_FILES**. Nên dùng gói **Workers Paid**: đăng nhập (PBKDF2) và nhập Excel tốn CPU hơn giới hạn 10 ms của gói miễn phí.

**D1 đã có từ trước** phải nâng cấp, mỗi file đúng một lần và theo thứ tự, *trước* khi triển khai Worker mới, rồi áp dụng lại `accounts.sql`. SQLite cục bộ tự nâng cấp khi khởi động.

- `wrangler d1 execute zero1-model --remote --file=migrations/0001-vai-tro-dev.sql`: dựng lại bảng `accounts` (cho phép role `dev`, thêm cột khóa tài khoản), giữ nguyên phiên đăng nhập.
- `wrangler d1 execute zero1-model --remote --file=migrations/0002-nha-mang-ban-do.sql`: thêm nhà mạng và tọa độ vào nhật ký.
- `wrangler d1 execute zero1-model --remote --file=migrations/0003-lop-hoc.sql`: dựng lại bảng `accounts` cho phép role `staff`, `parent`, giữ nguyên phiên đăng nhập. **Chạy trước** khi áp dụng lại `accounts.sql` (file này tạo các bảng lớp học trỏ tới `accounts`).
- `wrangler d1 execute zero1-model --remote --file=migrations/0004-roi-lop-xoa-han.sql`: thêm cột `enrollments.left_at` (em đã chuyển / rời lớp). Bảng nhật ký `data_deletions` do `accounts.sql` tạo.

 Ví dụ sau chạy từ thư mục gốc trong PowerShell, thay tên database và email bằng giá trị của đơn vị:

```powershell
wrangler d1 execute zero1-model --remote --file=accounts.sql
$adminSql = node create-admin.mjs admin@example.edu.vn --sql
wrangler d1 execute zero1-model --remote --command="$adminSql"
npm run build
wrangler pages deploy model.zero1.id.vn --project-name zero1-model
```

Đặt Pages Functions ở chế độ **fail closed**, áp dụng binding cho từng môi trường cần dùng và triển khai thư mục đầu ra cùng `_worker.js/`, `_routes.json` và `404.html`. Worker xác thực cả yêu cầu mở trực tiếp tài nguyên trước khi chuyển sang `ASSETS`.

## Lớp học & bài tập về nhà

Lớp ở đây chỉ để giao và chấm BTVN (code: `model.zero1.id.vn/_worker.js/lms/`, giao diện `model.zero1.id.vn/lms/`, bảng ở cuối `accounts.sql`).

- **Lớp** (`/lop`): nhân sự / admin tạo lớp, chọn khoá (ROB 1.1 … ROB 2.3), giáo viên, ngày học trong tuần, giờ → tự sinh 14 buổi. Giáo viên chỉ thấy lớp mình dạy; dời được buổi, bấm "Mở bài ngay" để mở sớm.
- **Bài của buổi** mở cho phụ huynh ngay khi buổi học kết thúc. Bài lấy theo syllabus: 48 bài BTVN 3D (`btvn/`) + 2 bài cố định cho buổi Checkpoint ROB 1.1 (`bai-co-dinh/`): buổi 4 "Kỹ sư cột cờ", buổi 9 "Robot đưa thư".
- **Học sinh**: thêm từng em hoặc nhập Excel theo file mẫu `/mau-nhap-hoc-sinh.xlsx` (STT · Họ và tên học sinh · Ngày sinh dd/mm/yyyy · Họ và tên phụ huynh · Số điện thoại phụ huynh · Ghi chú). Số điện thoại phụ huynh là tên đăng nhập; anh chị em ghi cùng số thì dùng chung tài khoản; số đã có tài khoản thì dùng lại. Hệ thống đọc thử, báo dòng lỗi rồi mới nhập; nhập xong tải được Excel danh sách tài khoản + mật khẩu mới để gửi phụ huynh. Nhân sự cấp lại mật khẩu phụ huynh ở tab Học sinh (tải lại trang không sinh thêm mật khẩu). Nút **Sửa** (`/lop/<lớp>/hoc-sinh/<em>/sua`) sửa tên, ngày sinh, ghi chú, tên và số điện thoại phụ huynh: hồ sơ em giữ nguyên nên bài đã nộp, điểm còn đủ; số cũ không còn xem được em; số mới chưa có tài khoản thì cấp mật khẩu mới. Tên chỉ khác dấu với một em đã có của cùng phụ huynh ("Lê Ân" / "Lê An") thì hỏi lại là cùng một em hay em khác, không tự gộp. **Xoá khỏi lớp** (chuyển lớp giữa khoá): em đã nộp bài ở lớp thì chỉ đánh dấu rời lớp (`enrollments.left_at`), không mất bài — tab Học sinh có mục "Đã rời lớp", giáo viên lớp cũ vẫn thấy em (nhãn "đã chuyển lớp") ở các buổi em có bài, chấm / xem được; em chưa nộp bài nào thì xoá hẳn ghi danh. Thêm lại em vào lớp là học tiếp, bài cũ còn nguyên. **Xoá hẳn dữ liệu** (chỉ admin / dev, cuối trang Sửa, phải gõ lại họ tên em): khi phụ huynh yêu cầu — xoá hồ sơ em ở mọi lớp, bài nộp, điểm, nhận xét, luyện thêm, ảnh / file dự án trên R2, và tài khoản phụ huynh nếu không còn con nào khác. Nhật ký ở bảng `data_deletions` chỉ ghi mã hồ sơ, người xoá, số lượng đã xoá — không giữ tên em.
- **Phụ huynh** đăng nhập ở `/dang-nhap` bằng số điện thoại (viết `+84…`, có dấu cách cũng được) → `/con` → chọn con → làm bài. Bài chạy trong khung và tự nộp khi làm xong (kết quả Thử thách / Tự lắp, ảnh + file robot ở Xưởng). Điện thoại (cạnh ngắn màn hình < 520px) chỉ thấy trang báo dùng máy tính bảng / máy tính. Lớp đã kết thúc hoặc con đã chuyển đi: trang con có mục **Lớp đã học** — xem lại bài đã nộp, điểm, nhận xét (không làm tiếp).
- **Luyện thêm** (`/luyen-them`, gộp từ danh mục `/btvn/` công khai trước đây): phụ huynh chọn con → cả thư viện bài tập (48 bài 3D, 2 bài cố định, Xưởng tự do; khoá con đang học xếp trước) → làm bất kỳ bài nào, kết quả tự nộp vào bảng `practice` (không chấm điểm). Giáo viên lớp em học xem ở tab Học sinh → "Luyện thêm N bài" (kết quả, ảnh, robot 3D). Giáo viên / nhân sự mở `/luyen-them` thấy **Kho bài tập** để xem trước.
- **Làm lần lượt, không chọn hoạt động**: mỗi bài 3D đi theo 3 bước **Thử thách → Tự lắp robot → Lập trình** (3 bài không có thiết bị điện tử: bước 3 là Lắp sáng tạo). Mở bài (`/btvn/<bài>/`) là vào thẳng bước đang làm; màn kết quả đếm ngược 6 giây rồi tự sang bước sau (bấm "Làm lại" thì dừng); mở trang của bước chưa tới thì tự quay về bước trước. Tự lắp robot chỉ tính khi lắp xong *cả* robot (luyện một chặng không nộp, không mở bước 3). Lập trình mở ra là robot của bài đặt sẵn trên Xưởng và sa bàn khối lệnh bật luôn. Tiến độ trong LMS theo bài đã nộp (`data-xong` của trang làm bài; máy chủ không nhận bài nộp sai thứ tự — `previousStep` trong `lms/courses.js`), ngoài LMS theo máy (`localStorage` `z1-xong-<bài>-<hoạt động>`). Xưởng tự do và bài cố định không theo thứ tự. **Bài làm dở** (robot, chương trình, tên dự án, sa bàn tự vẽ) lưu trên máy (`localStorage`) theo từng bài và từng em (`data-em` của trang làm bài), nên các em dùng chung máy không thấy bài của nhau. Bài Lập trình đã nộp mà máy chưa có (máy khác, hoặc đã nộp bản mới hơn từ máy khác) thì Xưởng tải về làm tiếp (`data-du-an`, `layBaiDaNop` trong `viewer/xuong.js`). Em đã sửa robot thì mở lại vẫn là robot đó; nút 🤖 Robot mẫu đặt lại robot hoàn chỉnh của bài. **Đáp án sa bàn** (`de[].dapan` trong `btvn/<bài>/sa-ban.json`) máy chủ chỉ gửi cho giáo viên / nhân sự / admin / dev, phụ huynh nhận đề và tiêu chí chấm. Thầy cô mở `/btvn/<bài>/?gv=1` (hoặc thêm `?gv=1` vào trang Lập trình) là vào thẳng Lập trình, không phải làm 2 bước đầu: robot mẫu đặt sẵn, sa bàn mở, có nút 🔑 Nạp đáp án. Phụ huynh tự thêm `?gv=1` thì vẫn đi lần lượt như học sinh.
- **Chấm bài**: giáo viên mở buổi → từng học sinh: kết quả, mã hoàn thành, ảnh robot, "Mở robot 3D" xem robot em lắp; điểm 0–10 (bước 0,5, có gợi ý theo số sao) + nhận xét; phụ huynh thấy ngay ở trang con.

Chạy thử trên máy: `npm run admin -- admin@example.edu.vn` (nếu chưa có), `npm run demo` (thêm nhân sự `thao@demo.zero1`, giáo viên `lan@demo.zero1` / `minh@demo.zero1`, phụ huynh `0912000001` … `0912000007`, 2 lớp — mật khẩu chung `Zero1@2026`; `npm run demo -- --xoa` để làm lại), rồi `npm run dev`. File bài nộp lưu ở `.local/tep` (đổi bằng `MODEL_FILES_DIR`).

## Liên kết thư viện

- `https://model.zero1.id.vn/` — danh sách mô hình dạng thẻ, chia Năm → Level (ROB 1.2 = Năm 1 · Level 2; ngoại khoá đọc "N1-L3" ở dòng phụ). Lọc theo năm, tìm theo tên (gõ không dấu cũng được); `#nam-2` mở sẵn lọc Năm 2
- `https://model.zero1.id.vn/rob11-bai10-xe-tu-van-hanh/` — mở từ tổng quan
- `…/#buoc-20` — mở thẳng bước 20
- `…/?an-huong-dan` — mở sẵn chế độ ẩn bảng hướng dẫn (mô hình rộng hết màn)

```
model.zero1.id.vn/
├─ index.html                 danh sách mô hình (tach-mo-hinh.mjs tự sinh — đừng sửa tay)
├─ viewer/                    dùng chung — sửa ở đây là áp cho tất cả
│  ├─ danh-sach.css / .js     giao diện + lọc / tìm của trang danh sách
│  ├─ ban-ve.css / .js        trình xem hướng dẫn bản vẽ lật từng bước (bài chưa có CAD)
│  ├─ three.min.js            three.js r160
│  ├─ orbit-controls.js       xoay / phóng to / dời bằng chuột, cảm ứng
│  ├─ viewer.css              giao diện (máy tính, máy tính bảng ngang ~960×430 / dọc ~600×800, điện thoại)
│  ├─ khung.js                tải model.json + model.bin, nút toàn màn hình (phím F), ẩn hướng dẫn, báo lỗi
│  ├─ lap-rap.js              bộ dựng bước lắp cho mô hình từ skill mo-hinh-3d-vex-go (các bài ROB)
│  └─ lap-rap-cau.js          bộ dựng riêng cho Cầu thông minh (khớp nâng cầu, dây kéo, dây cáp)
├─ cau-thong-minh/            một mô hình
│  ├─ index.html              tiêu đề trang + khung, nạp ../viewer/*
│  ├─ model.json              bước, chặng, tên chi tiết, vị trí, màu…
│  ├─ model.bin               lưới 3D nén gzip
│  └─ anh-bia.webp            ảnh trên thẻ ở trang danh sách (tự chụp)
├─ rob11-bai05-xe-motor/ …    (tương tự)
├─ _worker.js/                xác thực, duyệt quyền và phân phối tài nguyên
├─ btvn/                      danh mục học sinh, thư mục từng bài, viewer bài tập và xuong-tu-do/
└─ rob13-bai02-robot-nang-hang/   bài bản vẽ: ban-ve.json + trang.bin + anh-bia.webp (+ index.html tự sinh)
```

## Thêm mô hình mới

Skill `mo-hinh-3d-vex-go` xuất ra một file `<tên>-3d.html`. Đặt vào `` rồi tách:

```bash
node tach-mo-hinh.mjs rob22-bai03-abc-3d.html   # → model.zero1.id.vn/rob22-bai03-abc/
node tach-mo-hinh.mjs                                  # chụp ảnh bìa còn thiếu + dựng lại trang danh sách
node tach-mo-hinh.mjs --chup-lai                       # chụp lại ảnh bìa cho mọi mô hình
```

Script lấy `MODEL` → `model.json`, `BIN_B64` → `model.bin`, tiêu đề → `index.html`. Sau đó chụp ảnh bìa cho mô hình chưa có, rồi dựng lại trang danh sách. Tách lại file cũ thì ghi đè thư mục tương ứng.

Ảnh bìa được chụp bằng Edge / Chrome chạy ngầm, mở trang mô hình với `?anh-bia` để chỉ còn mô hình, ra ảnh 640×480 webp khoảng 20KB. Lúc chụp, script tự bật server tạm ở cổng 5197 rồi tắt khi xong. Không tìm thấy trình duyệt thì đặt `EDGE_PATH`; khi đó thẻ hiện chữ "3D" thay ảnh.

Nếu skill đổi code trang, script cảnh báo "code app khác khuôn đã biết". Khi đó so phần `<script>` cuối của file mới với `viewer/lap-rap.js`, chép thay đổi sang, rồi thêm mã băm mới vào `KHUON_DA_BIET` trong script.

## Bài chưa có file CAD — hướng dẫn bản vẽ từng bước

Mô hình trung tâm thiết kế trên Canva mà chưa có `.FCStd` thì chưa dựng 3D được. Khi đó lấy chính PDF hướng dẫn (mỗi trang 1 bước) làm trang lật từng bước: nút TRƯỚC / TIẾP, thanh kéo chọn bước, phóng to (cuộn chuột / chụm 2 ngón / chạm đúp), vuốt ngang để chuyển bước, `#buoc-12` mở thẳng bước 12. Bài bản vẽ vẫn mở được bằng link riêng sau khi đăng nhập.

```bash
# cần pdftoppm (poppler) + Python Pillow, numpy
python3 ban-ve.py "[Mô Hình - ROB 1.3] Bài 2.pdf" model.zero1.id.vn/rob13-bai02-robot-nang-hang "ROB 1.3" 2 "Robot nâng hàng"
node tach-mo-hinh.mjs      # sinh trang xem cho bài
```

Script bỏ trang "Thank you" cuối, cắt dải xanh chân trang, nén mỗi trang thành webp rộng 1600px và nối lại thành `trang.bin` (trình xem tải dần, trang nào về là xem ngay). Ảnh bìa lấy từ trang cuối (mô hình hoàn chỉnh). Sau này có `.FCStd` thì dựng 3D bằng skill rồi tách vào cùng thư mục: thư mục có `model.json` thì bản 3D được ưu tiên — xoá `ban-ve.json`, `trang.bin` đi cho gọn.

## Xưởng tự do — lắp tự do với mọi chi tiết

`model.zero1.id.vn/btvn/xuong-tu-do/` là sa bàn lắp tự do, không gắn với bài nào: khay có **mọi loại chi tiết** xuất hiện trong các mô hình 3D tự dựng (mỗi loại một bản, có ô tìm + lọc theo nhóm Tấm / Thanh · trục / Chốt / Bánh răng · bánh xe / Điện tử). Luật lắp giống Xưởng sáng tạo của từng bài (`btvn/viewer/xuong.js`): chốt phải cắm vào lỗ, không chồng lấn, không gác hờ. Thiết bị điện tử (Motor, Pin, Mắt, Nam châm điện, LED Bumper) được bỏ dây cáp duỗi thẳng trong CAD để không vướng.

`tach-mo-hinh.mjs` tự gọi `tao-xuong-tu-do.mjs` mỗi lần chạy, nên thêm mô hình mới là thư viện tự có thêm chi tiết mới. Script sinh `model.json` + `model.bin` (thư viện), `index.html`, và `chi-tiet.json` (dò sẵn lỗ / thể tích từng chi tiết bằng Edge / Chrome không giao diện, khoảng 1 phút — chỉ dò lại khi thư viện đổi). Chạy riêng: `node tao-xuong-tu-do.mjs` (in thêm mỗi chi tiết lấy từ mô hình nào). Học sinh mở **Xưởng tự do** từ danh mục BTVN. Robot học sinh đã lưu ghi theo mã chi tiết (pn), nên mã đã có trong thư viện không bao giờ bị bỏ: hai mã trùng tên (vd. sau khi sửa chính tả "Thanh chứ L" → "Thanh chữ L") thì mã đến sau vẫn giữ nhưng ẩn khỏi khay (`an` trong `model.json`), chỉ để nạp lại robot cũ. Bước dò chạy `serve.mjs --render-assets` (chỉ nghe 127.0.0.1, không cần đăng nhập vào `/btvn/`).

## Tên chi tiết, tên bài, favicon

- Tên chi tiết lấy nguyên từ file CAD có chỗ sai chính tả / viết hoa lộn xộn ("Thanh chứ L", "BRAIN", "Led BUmper"…): `tach-mo-hinh.mjs` (`SUA_TEN_CHI_TIET`) sửa thẳng trên chữ của từng `model.json` mỗi lần build (không ghi lại cả JSON), nên mô hình chép đè từ bản khác cũng được sửa lại. Tên bài sai (`SUA_TEN_BAI`: "Cơ cấu Grap" → "Cơ cấu Grab") sửa ở trang hướng dẫn, `model.json`, các trang btvn; thư mục / đường dẫn giữ nguyên.
- Thẻ thư viện giữ tên robot; tên buổi trong syllabus (`_worker.js/lms/courses.js`) khác tên robot thì thêm dòng "Buổi N · <tên buổi>" (bản Zero1 không có `courses.js` thì không hiện).
- `favicon.ico` (logo Z) công khai, không cần đăng nhập; trang lớp học dùng bản SVG nhúng (`lms/layout.js`).

## Dữ liệu từ file bài nộp, bấm gửi hai lần

- File dự án (`.zero1.json`) do phụ huynh nộp sửa tay được, nên coi như dữ liệu lạ: sa bàn **không** đưa ghi chú khối vào mã chạy (`J.scrub_` trong `sa-ban.js`; trước đây ghi chú có `\r` / U+2028 thoát khỏi `//` và chạy trong trang giáo viên), lúc nạp còn đổi mọi kiểu xuống dòng trong ghi chú về `\n` (`lamSach`). Robot: phần tử hỏng (không phải object, mã chi tiết lạ, `p` / `q` không đủ số hữu hạn) bị bỏ riêng, báo "Bỏ qua n chi tiết hỏng" (`napTrangThai` trong `xuong.js`).
- Tiêu chí chờ (`k:'cho'`): các khối wait liền nhau cộng thành một lần chờ ("chờ 0,5 + chờ 0,5" = "chờ 1").
- Bấm gửi hai lần (mạng chậm, chạm đúp): `lms/chung.js` bỏ qua lần gửi thứ hai của cùng form (mở lại sau 15 giây hoặc khi quay lại trang). Máy chủ: form Tạo lớp mang sẵn id lớp (`once`) nên gửi lại chỉ mở lớp đã tạo; Thêm học sinh gửi lại trong 30 giây báo `vua-them`; Sửa học sinh mang số gốc (`ph`, `goc-<phụ huynh>`) nên gửi lại / F5 sau khi đã đổi số báo `doi-so-truoc` thay vì lỗi — mật khẩu mới chỉ hiện ở trang của lần gửi đầu, cần thì bấm Cấp lại mật khẩu.

## Phiên bản file dùng chung (?v=)

Cloudflare cho trình duyệt giữ `.js` / `.css` tới 4 giờ, nên sau khi sửa `viewer/*.js|css` người dùng có thể vẫn chạy bản cũ. Mỗi lần chạy, `tach-mo-hinh.mjs` gắn `?v=<8 ký tự băm nội dung>` vào mọi đường dẫn `viewer/…` trong các trang (cả trang làm tay như `bai-tap.html`, `xuong-sang-tao.html`), nên file đổi là đường dẫn đổi, trình duyệt tải bản mới ngay. Sửa file trong `viewer/` xong thì chạy lại `node tach-mo-hinh.mjs`. Riêng `btvn/viewer/sa-ban.js` và `blockly.min.js` được `xuong.js` tải động theo hằng `SA_BAN_V` / `BLOCKLY_V` (8 ký tự đầu sha1 của file) — sửa hai file này thì cập nhật hằng đó bằng tay. `model.json`, `model.bin`, `chi-tiet.json` luôn được hỏi lại máy chủ (`cache: 'no-cache'`).

`chi-tiet.json` (dữ liệu dò lỗ / thể tích của Xưởng) có số phiên bản `v`. Đổi cách dò trong `btvn/viewer/xuong.js` thì tăng `v` trong `xuatTT()` và `PHIEN_BAN_CHI_TIET` trong `tao-xuong-tu-do.mjs`; trang gặp file khác phiên bản thì tự dò lại.

## Chạy trên máy

Chạy riêng trên cổng **4454** (`serve.mjs`, Node thuần, không cần cài thêm). Phải chạy qua http, mở thẳng file sẽ không tải được dữ liệu:

```bash
npm run dev                 # http://localhost:4454/
PORT=5198 node serve.mjs   # chạy thử ở cổng khác
```

Server trả `private, no-store` cho thư viện giáo viên và `no-cache` cho tài nguyên BTVN khi chạy cục bộ. Nó tự thêm `/` vào cuối các link như `/cau-thong-minh` và chặn truy cập ra ngoài thư mục `model.zero1.id.vn/`.

Tách xong thì xoá file `*-3d.html` gốc, vì dữ liệu đã nằm đủ trong thư mục mô hình.

## Nội dung dùng chung với bản Zero1

Bản Zero1 phục vụ cùng nội dung qua API, dưới đường dẫn `/api/v1/model-library/<vé>/` và nhúng trong LMS / app Zero1 Homework. Để một bản nội dung chạy được ở cả hai nơi:

- Link / `fetch` trong `index.html`, `viewer/`, `btvn/` dùng **đường dẫn tương đối** (`../viewer/…`, `../btvn.css`, `phien`), không dùng `/…`.
- `index.html` hỏi `phien`: ở đây trả `{role:'dev'|'admin'|'staff'|'teacher'}` (hiện tab Lớp học, Quản trị theo vai trò); bản Zero1 trả `{role:'zero1'}` → ẩn thanh tài khoản.
- `btvn/viewer/bai-tap.js` và `lap-ghep.js` gửi `postMessage({type:'zero1-btvn',…})` lên khung cha khi hiện màn kết quả **chỉ khi** trang nằm trong khung (bản Zero1 dùng để tự nộp bài). Mở trực tiếp thì không gửi gì.
- Phần riêng của bản này (không chép sang): `model.zero1.id.vn/_worker.js/`, `tai-khoan.css`, `_routes.json`, `404.html`, `lms/`, `bai-co-dinh/`, `lop-demo.mjs`, `local-files.mjs`, `accounts.sql`, `migrations/`, `create-admin.mjs`, `local-db.mjs`, `model-server.mjs`, `serve.mjs`, `tests/`, `.local/`.
- Chép: `node dong-bo.mjs <thư mục mohinh của Zero1>` (thêm `--xoa` để xoá file dùng chung đã bỏ ở nguồn).

## Thư viện lưới chi tiết dùng chung (GĐ17)

Các bài **không còn `model.bin` riêng**. Lưới 3D của từng chi tiết nằm chung ở `model.zero1.id.vn/viewer/luoi/<băm>.bin` (gzip, tên = 16 ký tự sha1 của nội dung). `model.json` ghi `h` cho từng lưới; `viewer/khung.js` tải các lưới cần rồi ghép lại, nên mở bài khác không phải tải lại chi tiết đã có. Toàn thư viện ~5,8 MB thay cho 58 MB trước đây.

- `node mohinh/luoi.mjs` (hoặc `node luoi.mjs` ở bản bán riêng) — tách `model.bin` còn sót thành lưới dùng chung, xoá lưới không còn bài nào dùng. `tach-mo-hinh.mjs` tự gọi ở cuối mỗi lần chạy.
- Lưới **công khai** và cache vĩnh viễn: một chi tiết VEX GO riêng lẻ không phải bí mật, cách lắp (`model.json`) vẫn cần đăng nhập / vé.
- Bản sao lưu `model.bin` trước khi gom (30/11): `D:\Lms_zero1_backups\2026-11-30\model-bin\`.

## Nhật ký & khóa truy cập (chỉ dev)

Dev mở **Nhật ký & khóa** (`/quan-tri/nhat-ky`). Admin và giáo viên nhận 403. Trang có ba tab:

- **Lượt truy cập**: 30 ngày gần nhất, lọc theo IP (`?ip=`) hoặc tài khoản (`?tk=`). Bấm IP hoặc tên trong bảng để lọc. Mỗi dòng có nút khóa IP / khóa tài khoản.
- **Khóa IP** (`/quan-tri/nhat-ky/ip`): nhập bất kỳ IPv4 / IPv6 nào để khóa, kể cả IP chưa có trong nhật ký, trừ IP dev đang dùng. Danh sách IP đang khóa, ai khóa, bao nhiêu lượt đã bị chặn.
- **Khóa tài khoản** (`/quan-tri/nhat-ky/tai-khoan`): mọi tài khoản (dev, admin, giáo viên) kèm lần mở trang gần nhất. Khóa thì đăng xuất ngay mọi phiên và chặn đăng nhập ("Tài khoản đã bị khóa."). Chỉ dev mở khóa được. Dev không tự khóa mình.

Mỗi lượt mở trang HTML thành công tính một lượt. Các yêu cầu mở trang từ IP bị khóa được đếm riêng. Nhật ký lưu giờ, IP, vị trí gần đúng (thành phố, tỉnh, quốc gia), nhà mạng / tổ chức sở hữu IP, tọa độ gần đúng, đường dẫn trang và tài khoản đang đăng nhập (nếu có). Nút **Bản đồ ↗** mở Google Maps tại tọa độ đó. Đây là vị trí ước tính của IP (thường là trung tâm thành phố của nhà mạng), sai số có thể hàng chục km, 4G và VPN còn lệch xa hơn. Khi nhiều người dùng chung IP, lệnh khóa áp dụng cho tất cả.

Trên Pages, vị trí, nhà mạng và tọa độ lấy từ `request.cf` của Cloudflare. Với Cloudflare Tunnel chạy cùng máy Node, mặc định chỉ có quốc gia. Cần bật hai thứ trong Cloudflare (zone `zero1.id.vn`):

1. **Rules → Settings → Managed Transforms → Add visitor location headers**: thêm thành phố, tỉnh và tọa độ.
2. **Rules → Transform Rules → Modify Request Header → Create rule**: áp dụng cho hostname `model.zero1.id.vn`, chọn *Set dynamic*, header `x-ip-asn`, giá trị `to_string(ip.src.asnum)`. Worker đổi ASN thành tên nhà mạng (Viettel, VNPT, FPT, MobiFone, CMC…); ASN lạ hiển thị dạng `AS12345`.

Nếu bước 1 không có tác dụng (gói Cloudflare không hỗ trợ), thêm vào rule ở bước 2 các header *Set dynamic*: `x-ip-city` = `ip.src.city`, `x-ip-region` = `ip.src.region`, `x-ip-lat` = `ip.src.lat`, `x-ip-lon` = `ip.src.lon`.

`model-server.mjs` chỉ nhận các header này khi yêu cầu đi qua tunnel (loopback + HTTPS). Gọi thẳng vào server thì các header bị bỏ, nên không giả được vị trí. Khi thiếu dữ liệu, trang hiển thị “Chưa rõ vị trí”. SQLite cục bộ cập nhật bảng khi khởi động. Với D1 hiện có, áp dụng lại `accounts.sql` trước khi triển khai Worker mới.
