// Khoá học theo syllabus Robotics VEX GO (Bàn giao đối tác): 6 khoá × 14 buổi, buổi nào có bài về nhà.
// Bài 3D là các bài công khai trong btvn/ (danh sách ở ../lessons.js) theo mã "robNN-baiMM-…"; hai buổi Checkpoint của ROB 1.1 có bài cố định trong bai-co-dinh/.
import { homeworkLessons } from '../lessons.js';

const TT1 = 'Thử thách Kỹ sư Robot (P1)', TT2 = 'Thử thách Kỹ sư Robot (P2)', TD = 'Tổng duyệt Robot tự động', NH = 'Ngày hội Robot thông minh';

export const COURSES = {
  rob11: { code: 'ROB 1.1', name: 'Năm 1 · Level 1 – Robotics Foundation', sessions: [
    'Khám phá VEX GO', 'Cấu trúc Robot', 'Ngọn cờ thiêng liêng', TT1, 'Trái tim Robot – Động cơ', 'Làm chủ tốc độ', 'Tín hiệu chuyển động (LED Bumper)',
    'Tầm nhìn Robot (Eye Sensor)', TT2, 'Kỷ nguyên robot tự vận hành', 'Xưởng chế tạo nguyên sơ: Thiết kế', 'Xưởng chế tạo nguyên sơ: Lập trình', TD, NH] },
  rob12: { code: 'ROB 1.2', name: 'Năm 1 · Level 2 – Cảm biến & Tương tác', sessions: [
    'Ôn tập – Thợ săn côn trùng', 'Khám phá thế giới (Eye Sensor)', 'Trao đổi tín hiệu', TT1, 'Sức mạnh vô hình (Nam châm điện)', 'Cỗ máy thu gom',
    'Cú va chạm từ tính', 'Khoá mục tiêu', TT2, 'Cỗ máy toàn năng', 'Xưởng chế tạo bí mật: Thiết kế', 'Xưởng chế tạo bí mật: Lập trình', TD, NH] },
  rob13: { code: 'ROB 1.3', name: 'Năm 1 · Level 3 – Sáng tạo không giới hạn', sessions: [
    'Ôn tập – Khám phá cơ cấu', 'Sức mạnh chuyển động (3 động cơ)', 'Robot đa năng (cơ cấu nâng hàng)', TT1, 'Hệ thống phân loại', 'Chiến binh từ tính',
    'Sứ mệnh không trung', 'Xe buýt tự động', TT2, 'Robot dọn dẹp', 'Xưởng sáng tạo: Thiết kế', 'Xưởng sáng tạo: Lập trình', TD, NH] },
  rob21: { code: 'ROB 2.1', name: 'Năm 2 · Level 1 – Bánh răng & truyền động', sessions: [
    'Khám phá hệ thống bánh răng', 'Tỷ lệ truyền động', 'Robot tăng tốc', TT1, 'Hệ thống đồng hồ khổng lồ', 'Robot tốc độ', 'Xe thu gom nguyên liệu',
    'Phân phối hàng hoá tối ưu', TT2, 'Sứ mệnh khẩn cấp', 'Khởi động xưởng chế tạo: Thiết kế', 'Khởi động xưởng chế tạo: Lập trình', TD, NH] },
  rob22: { code: 'ROB 2.2', name: 'Năm 2 · Level 2 – Cánh tay & phân loại', sessions: [
    'Cánh tay robot (P1) – 1 động cơ', 'Cánh tay robot (P2) – 2 động cơ', 'Cánh tay robot (P3) – 3 động cơ', TT1, 'Xe nam châm', 'Robot phân loại (P1)',
    'Robot phân loại (P2)', 'Xe vận chuyển hàng hoá', TT2, 'Phi vụ hạng nặng', 'Xưởng chế tạo nâng cao: Thiết kế', 'Xưởng chế tạo nâng cao: Lập trình', TD, NH] },
  rob23: { code: 'ROB 2.3', name: 'Năm 2 · Level 3 – Cơ cấu nâng cao', sessions: [
    'Ôn tập – Vòng quay mặt trời', 'Pháo đài bất khả xâm phạm', 'Cơ cấu Grab', TT1, 'Cánh tay trợ lực tự động', 'Búa phá đá thuỷ lực', 'Chinh phục biển sâu',
    'Chinh phục núi cao', TT2, 'Thang máy di động', 'Xưởng chế tạo tối tân: Thiết kế', 'Xưởng chế tạo tối tân: Lập trình', TD, NH] },
};

// Bài cố định (bai-co-dinh/<slug>/): soạn tay theo giáo án Checkpoint, không cần mô hình 3D
const FIXED = {
  'rob11:4': { slug: 'rob11-bai04-ky-su-cot-co', title: 'Kỹ sư cột cờ', blurb: 'Đấu trường linh kiện · Cột nào vững hơn? · Lập trình nâng cờ' },
  'rob11:9': { slug: 'rob11-bai09-robot-dua-thu', title: 'Robot đưa thư', blurb: 'Đấu trường khối lệnh · Lập trình robot đưa thư · Bác sĩ sửa lỗi' },
};

const bySession = new Map();
for (const slug of homeworkLessons) {
  const m = /^(rob\d\d)-bai(\d\d)-/.exec(slug);
  if (m) bySession.set(`${m[1]}:${Number(m[2])}`, slug);
}

export const courseCode = course => COURSES[course]?.code || course;
export const sessionTitle = (course, no) => COURSES[course]?.sessions[no - 1] || `Buổi ${no}`;

/**
 * Bài về nhà của buổi `no` trong khoá `course`, hoặc null nếu buổi đó không có bài.
 * kind 'btvn': trang chọn hoạt động 3D (Thử thách · Tự lắp robot · Lập trình / Lắp sáng tạo); 'co-dinh': bài cố định.
 */
export function homeworkOf(course, no) {
  const fixed = FIXED[`${course}:${no}`];
  if (fixed) return { kind: 'co-dinh', slug: fixed.slug, title: fixed.title, blurb: fixed.blurb, url: `/bai-co-dinh/${fixed.slug}/` };
  const slug = bySession.get(`${course}:${no}`);
  if (!slug) return null;
  return { kind: 'btvn', slug, title: sessionTitle(course, no), blurb: 'Thử thách → Tự lắp robot → Lập trình', url: `/btvn/${slug}/` };
}

// ---------- Luyện thêm: cả thư viện bài tập (gộp từ /btvn/) ----------
/** Bài 3D làm lần lượt Thử thách → Tự lắp robot → Lập trình (học sinh không chọn): bước phải nộp trước khi nộp `activity`, không có → null. */
const STEPS = ['trac-nghiem', 'tu-lap', 'lap-trinh'];
export const previousStep = (item, activity) => (item?.kind === 'btvn' ? STEPS[STEPS.indexOf(activity) - 1] ?? null : null);

export const XUONG_TU_DO = { kind: 'xuong', slug: 'xuong-tu-do', title: 'Xưởng tự do', blurb: 'Lắp tự do với mọi chi tiết VEX GO, chụp ảnh robot nộp thầy cô', url: '/btvn/xuong-tu-do/' };
let catalog = null;
/** Mọi bài theo thứ tự khoá → buổi: { kind, slug, title, blurb, url, course, no }. */
export function practiceCatalog() {
  if (!catalog) {
    catalog = [];
    for (const course of Object.keys(COURSES)) for (let no = 1; no <= 14; no++) {
      const hw = homeworkOf(course, no);
      if (hw) catalog.push({ ...hw, course, no });
    }
  }
  return catalog;
}
/** Bài luyện thêm theo slug (bài 3D, bài cố định hoặc Xưởng tự do); không có → null. */
export const practiceItem = slug => (slug === XUONG_TU_DO.slug ? XUONG_TU_DO : practiceCatalog().find(i => i.slug === slug) || null);
