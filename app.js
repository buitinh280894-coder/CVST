(function () {
'use strict';

var NP = 'Nghỉ phép', XC = 'Xác nhận công', DC = 'Đổi ca làm việc';
var CHO = 'Chờ xử lý', DUYET = 'Đã duyệt', TUCHOI = 'Từ chối';
var MA_LOAI = {}; MA_LOAI[NP] = 'NP'; MA_LOAI[XC] = 'XC'; MA_LOAI[DC] = 'DC';
var SO_NGAY_NGHI_TOI_DA = 15;
var THU = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

var $ = function (s, g) { return (g || document).querySelector(s); };
var $$ = function (s, g) { return Array.prototype.slice.call((g || document).querySelectorAll(s)); };
var h = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };

/* ---------- Bộ nhớ trên máy (có thể bị trình duyệt chặn) ---------- */
function nho(k, v) {
  try {
    if (v === undefined) return JSON.parse(localStorage.getItem('vh_' + k));
    if (v === null) localStorage.removeItem('vh_' + k); else localStorage.setItem('vh_' + k, JSON.stringify(v));
  } catch (e) { return null; }
}

/* ---------- Ngày ---------- */
var lechGio = 0; // chênh giữa giờ máy chủ và giờ điện thoại
function homNay() { return new Date(Date.now() + lechGio + 7 * 36e5).toISOString().slice(0, 10); }
function utc(d) { var p = d.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); }
function cong(d, n) { var x = utc(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function dm(d) { return d.slice(8, 10) + '/' + d.slice(5, 7); }
function thu(d) { return THU[utc(d).getUTCDay()]; }
function ngayDu(d) { return thu(d) + ', ' + dm(d) + '/' + d.slice(0, 4); }
function ngayNgan(d) { return thu(d) + ' ' + dm(d); }
function tenGoi(t) { return t.split(' ').pop(); }

/* ---------- Trạng thái ---------- */
var demo = !window.API_URL;
var goiDemo = demo ? window.taoDemo() : null;
var D = demo ? null : nho('dulieu');
var the = 'gui';
var token = null;
try { token = sessionStorage.getItem('vh_token'); } catch (e) {}
var QL = null; // danh sách đầy đủ dành cho quản lý
var F = formMoi();
var bienNhan = null;
var locTD = { sieuThi: F.sieuThi, loai: '', trangThai: '', tim: '' };
var locQL = { sieuThi: '', trangThai: CHO };
var nhapPhanHoi = {};
var dangGui = false;

function formMoi() {
  var n = nho('nguoi') || {};
  return { sieuThi: n.sieuThi || '', nhanVien: n.nhanVien || '', loai: '', thang: '', ngayNghi: [], lyDo: '',
    ngayCong: '', caCong: [], doiVoi: '', ngayDoi: '', caToi: '', caBan: '', khacNgay: false, ngayBan: '', ma: '', loi: {} };
}

/* ---------- Gọi máy chủ ---------- */
function api(action, p) {
  p = Object.assign({ action: action }, p);
  if (demo) return new Promise(function (ok, no) {
    setTimeout(function () { var r = goiDemo(p); r.ok ? ok(r) : no(loiHienThi(r.error, r.code)); }, 250);
  });
  var ctl = new AbortController();
  var hen = setTimeout(function () { ctl.abort(); }, 45000);
  // text/plain để trình duyệt gửi thẳng tới Apps Script mà không cần bước kiểm tra CORS
  return fetch(window.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(p), signal: ctl.signal })
    .then(function (r) { return r.json(); })
    .catch(function () { throw loiHienThi('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.', 'MANG'); })
    .then(function (r) { if (!r.ok) throw loiHienThi(r.error, r.code); return r; })
    .finally(function () { clearTimeout(hen); });
}
function loiHienThi(m, c) { var e = new Error(m); e.code = c; return e; }

function nhanDuLieu(r) {
  lechGio = r.now - Date.now();
  D = r;
  if (!demo) nho('dulieu', r);
}
function tai() {
  return api('taiDuLieu').then(function (r) {
    nhanDuLieu(r);
    $('#loi-mang').hidden = true;
    var ds = D.nhanVien[F.sieuThi];
    if (!ds) { F.sieuThi = ''; F.nhanVien = ''; }
    else if (F.nhanVien && ds.indexOf(F.nhanVien) < 0) F.nhanVien = '';
    if (F.doiVoi && (!ds || ds.indexOf(F.doiVoi) < 0)) F.doiVoi = '';
  }).catch(function (e) {
    $('#loi-mang').innerHTML = '<div class="khung">' + h(e.message) + ' <button type="button" class="nut-chu" data-viec="tai-lai">Tải lại</button></div>';
    $('#loi-mang').hidden = false;
  });
}
function taiQL() {
  return api('quanLyTai', { token: token }).then(function (r) { QL = r; lechGio = r.now - Date.now(); }).catch(function (e) {
    if (e.code === 'AUTH') dangXuat(); else bao(e.message, true);
  });
}
function dangXuat() {
  token = null; QL = null;
  try { sessionStorage.removeItem('vh_token'); } catch (e) {}
}

/* ---------- Đối chiếu lịch nghỉ ---------- */
function nghiNgay(d) {
  return D.yeuCau.filter(function (r) {
    return r.loai === NP && r.sieuThi === F.sieuThi && r.trangThai !== TUCHOI && r.ngay.indexOf(d) >= 0;
  });
}

/* ---------- Thành phần dùng chung ---------- */
function nhom(ten, ds, chon, kieu) { // nhóm nút chọn một
  return '<div class="nhom ' + (kieu || '') + '" role="radiogroup" aria-label="' + h(ten) + '">' + ds.map(function (x) {
    var v = x.v || x, on = Array.isArray(chon) ? chon.indexOf(v) >= 0 : chon === v;
    return '<button type="button" role="' + (Array.isArray(chon) ? 'checkbox' : 'radio') + '" aria-checked="' + on + '" data-chon="' + h(ten) + '" data-v="' + h(v) + '"' + (x.tat ? ' disabled' : '') + '>' + h(x.t || v) + '</button>';
  }).join('') + '</div>';
}
function loiO(k) { return F.loi[k] ? '<p class="loi" id="loi-' + k + '">' + h(F.loi[k]) + '</p>' : ''; }
function nhanTT(t) { return '<span class="tt tt-' + (t === CHO ? 'cho' : t === DUYET ? 'duyet' : 'tuchoi') + '">' + h(t) + '</span>'; }

/* ---------- Mục 1: Gửi yêu cầu ---------- */
function veGui() {
  var v = $('#v-gui');
  if (!D) { v.innerHTML = '<p class="dang-tai">Đang tải danh sách nhân viên…</p>'; return; }
  if (bienNhan) { v.innerHTML = veBienNhan(); return; }
  var ds = D.nhanVien[F.sieuThi] || [];
  v.innerHTML =
    '<form class="don" novalidate><div class="cot-trai">' +
      '<div class="o"><h2>Siêu thị</h2>' + nhom('sieuThi', D.sieuThi, F.sieuThi, 'lien') + loiO('sieuThi') + '</div>' +
      '<div class="o"><h2>Nhân viên</h2>' + (F.sieuThi
        ? (ds.length ? nhom('nhanVien', ds, F.nhanVien, 'ten') : '<p class="phu">Chưa có nhân viên nào ở ' + h(F.sieuThi) + '. Quản lý thêm tên ở mục Quản lý.</p>')
        : '<p class="phu">Chọn siêu thị để hiện danh sách tên.</p>') + loiO('nhanVien') + '</div>' +
      '<div class="o"><h2>Yêu cầu công việc</h2>' + nhom('loai', [NP, XC, DC], F.loai, 'lien') + loiO('loai') + '</div>' +
    '</div><div class="cot-phai">' + (F.sieuThi && F.nhanVien && F.loai
        ? (F.loai === NP ? veNghi() : F.loai === XC ? veCong() : veDoi()) +
          '<div class="cuoi">' + loiO('chung') + '<button class="nut chinh" type="submit"' + (dangGui ? ' disabled' : '') + '>' + (dangGui ? 'Đang gửi…' : h(nhanNut())) + '</button></div>'
        : '<p class="cho-chon">' + (!F.sieuThi ? 'Bắt đầu bằng cách chọn siêu thị của bạn.' : !F.nhanVien ? 'Chọn tên của bạn trong danh sách.' : 'Chọn loại yêu cầu cần gửi quản lý.') + '</p>') +
    '</div></form>';
}
function nhanNut() {
  if (F.loai === NP) return F.ngayNghi.length ? 'Gửi yêu cầu nghỉ ' + F.ngayNghi.length + ' ngày' : 'Gửi yêu cầu nghỉ phép';
  return F.loai === XC ? 'Gửi yêu cầu xác nhận công' : 'Gửi yêu cầu đổi ca';
}
function oLyDo(nhan, goiY) {
  return '<div class="o"><label for="lydo"><h2>' + nhan + '</h2></label><textarea id="lydo" data-o="lyDo" rows="3" maxlength="500" placeholder="' + h(goiY) + '">' + h(F.lyDo) + '</textarea><p class="phu">Chỉ quản lý đọc được nội dung này trên web.</p>' + loiO('lyDo') + '</div>';
}

function veNghi() {
  var nay = homNay();
  if (!F.thang) F.thang = cong(nay, 1).slice(0, 7);
  var dau = F.thang + '-01', lech = (utc(dau).getUTCDay() + 6) % 7, o = '';
  for (var i = 0; i < lech; i++) o += '<span class="trong"></span>';
  for (var d = dau; d.slice(0, 7) === F.thang; d = cong(d, 1)) {
    var ng = nghiNgay(d), toi = ng.filter(function (r) { return r.nhanVien === F.nhanVien; })[0];
    var khac = ng.filter(function (r) { return r !== toi; }), on = F.ngayNghi.indexOf(d) >= 0, tat = d <= nay || !!toi;
    var doc = ngayDu(d) + (toi ? ', bạn đã xin nghỉ' : '') + (khac.length ? ', đang có ' + khac.map(function (r) { return r.nhanVien; }).join(', ') + ' nghỉ' : '');
    o += '<button type="button" class="ngay' + (on ? ' on' : '') + (on && khac.length ? ' trung' : '') + (d === nay ? ' nay' : '') + (toi ? ' cua-toi' : '') + '" data-ngay="' + d + '" aria-pressed="' + on + '" aria-label="' + h(doc) + '" title="' + h(doc) + '"' + (tat ? ' disabled' : '') + '><b>' + Number(d.slice(8)) + '</b>' +
      (toi ? '<i class="toi">Bạn</i>' : '') +
      khac.slice(0, khac.length > 2 ? 1 : 2).map(function (r) { return '<i class="' + (r.trangThai === DUYET ? 'da' : '') + '">' + h(tenGoi(r.nhanVien)) + '</i>'; }).join('') +
      (khac.length > 2 ? '<i>+' + (khac.length - 1) + '</i>' : '') + '</button>';
  }
  var t = F.thang.split('-');
  return '<div class="o"><h2>Ngày nghỉ</h2><p class="phu">Chạm để chọn một hoặc nhiều ngày, tính từ ' + ngayNgan(cong(nay, 1)) + '. Tên trong ô là người ở ' + h(F.sieuThi) + ' đã xin nghỉ hôm đó.</p>' +
    '<div class="lich"><div class="lich-dau"><button type="button" class="mui" data-thang="-1" aria-label="Tháng trước"' + (F.thang <= nay.slice(0, 7) ? ' disabled' : '') + '>‹</button><strong>Tháng ' + Number(t[1]) + '/' + t[0] + '</strong><button type="button" class="mui" data-thang="1" aria-label="Tháng sau"' + (F.thang >= cong(nay, 365).slice(0, 7) ? ' disabled' : '') + '>›</button></div>' +
    '<div class="luoi">' + ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(function (x) { return '<span class="thu">' + x + '</span>'; }).join('') + o + '</div>' +
    '<p class="chu-thich"><i class="da">Tên</i> đã duyệt <i>Tên</i> chờ xử lý</p></div>' + doiChieu() + loiO('ngayNghi') + '</div>' +
    oLyDo('Lý do nghỉ phép', 'Ví dụ: đưa con đi khám, về quê có việc gia đình');
}
function doiChieu() {
  if (!F.ngayNghi.length) return '';
  var co = false;
  var dong = F.ngayNghi.slice().sort().map(function (d) {
    var k = nghiNgay(d).filter(function (r) { return r.nhanVien !== F.nhanVien; });
    if (k.length) co = true;
    return '<li class="' + (k.length ? 'trung' : '') + '"><strong>' + ngayDu(d) + '</strong><span>' + (k.length
      ? 'Trùng lịch nghỉ với ' + k.map(function (r) { return h(r.nhanVien) + ' (' + r.trangThai.toLowerCase() + ')'; }).join(', ')
      : 'Chưa ai ở ' + h(F.sieuThi) + ' xin nghỉ') + '</span></li>';
  }).join('');
  return '<div class="doi-chieu" aria-live="polite"><ul>' + dong + '</ul>' + (co ? '<p>Bạn vẫn gửi được. Quản lý sẽ thấy phần trùng lịch khi xem yêu cầu này.</p>' : '') + '</div>';
}

function oNgay(k, nhan, min, max) {
  return '<label class="nho" for="' + k + '">' + nhan + '</label><input type="date" id="' + k + '" data-o="' + k + '" value="' + h(F[k]) + '" min="' + min + '"' + (max ? ' max="' + max + '"' : '') + '>' + '<span class="phu ten-thu" data-thu="' + k + '">' + (F[k] ? thu(F[k]) : '') + '</span>' + loiO(k);
}
function veCong() {
  var nay = homNay();
  return '<div class="o"><h2>Ngày cần xác nhận</h2><div class="hang-ngay">' + oNgay('ngayCong', 'Ngày đã làm', cong(nay, -60), nay) + '</div></div>' +
    '<div class="o"><h2>Ca cần xác nhận</h2><p class="phu">Chọn được nhiều ca.</p>' + nhom('caCong', D.ca, F.caCong, 'ca') + loiO('caCong') + '</div>' +
    oLyDo('Ghi chú (không bắt buộc)', 'Ví dụ: quên chấm công ra, máy không nhận vân tay');
}
function veDoi() {
  var nay = homNay(), ban = (D.nhanVien[F.sieuThi] || []).filter(function (x) { return x !== F.nhanVien; });
  return '<div class="o"><h2>Đổi ca với</h2>' + (ban.length ? nhom('doiVoi', ban, F.doiVoi, 'ten') : '<p class="phu">Không còn nhân viên nào khác ở ' + h(F.sieuThi) + '.</p>') + loiO('doiVoi') + '</div>' +
    '<div class="o"><h2>Đổi như thế nào</h2><div class="doi"><div class="ben"><h3>Ca của bạn</h3>' + oNgay('ngayDoi', 'Ngày', nay) + nhom('caToi', D.ca, F.caToi, 'ca') + loiO('caToi') + '</div>' +
    '<svg class="mui-doi" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h14l-4-4M20 16H6l4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg>' +
    '<div class="ben"><h3>Ca của ' + (F.doiVoi ? h(tenGoi(F.doiVoi)) : 'người đổi') + '</h3>' +
      (F.khacNgay ? oNgay('ngayBan', 'Ngày', nay) : '<p class="cung-ngay">Cùng ngày với ca của bạn</p>') + nhom('caBan', D.ca, F.caBan, 'ca') + loiO('caBan') + '</div></div>' +
    '<label class="tick"><input type="checkbox" data-o="khacNgay"' + (F.khacNgay ? ' checked' : '') + '> Hai ca ở hai ngày khác nhau</label><div id="tom-doi">' + tomDoi() + '</div></div>' +
    oLyDo('Lý do đổi ca (không bắt buộc)', 'Ví dụ: buổi sáng có việc gia đình');
}
function tomDoi() {
  var nb = F.khacNgay ? F.ngayBan : F.ngayDoi;
  if (!(F.doiVoi && F.ngayDoi && nb && F.caToi && F.caBan)) return '';
  var a = tenGoi(F.nhanVien), b = tenGoi(F.doiVoi);
  var nghi = [F.ngayDoi, nb].filter(function (d, i, x) { return x.indexOf(d) === i; }).map(function (d) {
    return nghiNgay(d).filter(function (r) { return r.nhanVien === F.nhanVien || r.nhanVien === F.doiVoi; }).map(function (r) { return h(r.nhanVien) + ' có lịch nghỉ ' + ngayNgan(d) + ' (' + r.trangThai.toLowerCase() + ').'; }).join(' ');
  }).join(' ').trim();
  return '<div class="doi-chieu"><ul><li><strong>Sau khi đổi</strong><span>' + h(a) + ' làm ' + F.caBan + ' ' + ngayNgan(nb) + '. ' + h(b) + ' làm ' + F.caToi + ' ' + ngayNgan(F.ngayDoi) + '.</span></li>' + (nghi ? '<li class="trung"><strong>Lưu ý</strong><span>' + nghi + '</span></li>' : '') + '</ul></div>';
}

function kiemTra() {
  var l = {}, nay = homNay();
  if (F.loai === NP) {
    F.ngayNghi = F.ngayNghi.filter(function (d) { return d > nay; });
    if (!F.ngayNghi.length) l.ngayNghi = 'Chọn ít nhất một ngày nghỉ trên lịch.';
    if (!F.lyDo.trim()) l.lyDo = 'Điền lý do nghỉ phép.';
  } else if (F.loai === XC) {
    if (!F.ngayCong) l.ngayCong = 'Chọn ngày đã làm.';
    else if (F.ngayCong > nay) l.ngayCong = 'Chỉ xác nhận công cho ngày đã làm, không chọn ngày sắp tới.';
    else if (F.ngayCong < cong(nay, -60)) l.ngayCong = 'Chỉ xác nhận công trong 60 ngày gần đây.';
    if (!F.caCong.length) l.caCong = 'Chọn ca cần xác nhận.';
  } else {
    if (!F.doiVoi) l.doiVoi = 'Chọn người đổi ca với bạn.';
    if (!F.ngayDoi) l.ngayDoi = 'Chọn ngày của ca bạn muốn đổi.';
    else if (F.ngayDoi < nay) l.ngayDoi = 'Chọn từ hôm nay trở đi.';
    if (!F.caToi) l.caToi = 'Chọn ca bạn đang có.';
    if (F.khacNgay && !F.ngayBan) l.ngayBan = 'Chọn ngày của ca bên kia.';
    else if (F.khacNgay && F.ngayBan < nay) l.ngayBan = 'Chọn từ hôm nay trở đi.';
    if (!F.caBan) l.caBan = 'Chọn ca của người đổi.';
    else if (F.caBan === F.caToi && (!F.khacNgay || F.ngayBan === F.ngayDoi)) l.caBan = 'Hai bên đang cùng ngày, cùng ca. Chọn ca khác.';
  }
  F.loi = l;
  return !Object.keys(l).length;
}
function gui() {
  if (dangGui) return;
  if (!kiemTra()) {
    veGui();
    var e = $('#v-gui .loi');
    if (e) e.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return;
  }
  // Giữ nguyên mã khi gửi lại sau lỗi mạng, để máy chủ không ghi trùng.
  if (!F.ma) {
    var chu = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
    crypto.getRandomValues(new Uint8Array(6)).forEach(function (n) { s += chu[n % 32]; });
    F.ma = MA_LOAI[F.loai] + '-' + s;
  }
  var p = { ma: F.ma, sieuThi: F.sieuThi, nhanVien: F.nhanVien, lyDo: F.lyDo.trim() };
  if (F.loai === NP) p.ngay = F.ngayNghi.slice().sort();
  else if (F.loai === XC) { p.ngay = [F.ngayCong]; p.ca = F.caCong; }
  else { p.ngay = [F.ngayDoi]; p.ca = [F.caToi]; p.doiVoi = F.doiVoi; p.ngayDoi = F.khacNgay ? F.ngayBan : F.ngayDoi; p.caDoi = F.caBan; }
  dangGui = true; veGui();
  $('#v-gui').inert = true;
  api('guiYeuCau', p).then(function (r) {
    bienNhan = { ma: r.ma, canhBao: r.canhBao, loai: F.loai, sieuThi: F.sieuThi, nhanVien: F.nhanVien, ngay: p.ngay, ca: p.ca || [], doiVoi: p.doiVoi, ngayDoi: p.ngayDoi, caDoi: p.caDoi };
    F = formMoi();
    return tai();
  }).catch(function (e) {
    if (e.code !== 'MANG') F.ma = '';
    F.loi = { chung: e.message };
    if (e.code !== 'MANG') return tai();
  }).then(function () {
    dangGui = false; $('#v-gui').inert = false; veGui();
    if (bienNhan) { window.scrollTo(0, 0); var t = $('#v-gui h2'); if (t) t.focus(); }
  });
}
function noiDung(r) { // mô tả ngắn một yêu cầu, đã thoát ký tự
  if (r.loai === NP) return r.ngay.map(ngayNgan).join(', ');
  if (r.loai === XC) return h(r.ca.join(', ')) + ', ' + r.ngay.map(ngayNgan).join('');
  return h(r.ca[0]) + ' ' + r.ngay.map(ngayNgan).join('') + ' đổi lấy ' + h(r.caDoi) + (r.ngayDoi && r.ngayDoi !== r.ngay[0] ? ' ' + ngayNgan(r.ngayDoi) : '') + ' của ' + h(r.doiVoi);
}
function veBienNhan() {
  var b = bienNhan;
  return '<div class="bien-nhan"><h2 tabindex="-1">Đã gửi yêu cầu ' + h(b.loai.toLowerCase()) + '</h2><dl><dt>Mã</dt><dd>' + h(b.ma) + '</dd><dt>Nhân viên</dt><dd>' + h(b.nhanVien) + ', ' + h(b.sieuThi) + '</dd><dt>Nội dung</dt><dd>' + noiDung(b) + '</dd><dt>Trạng thái</dt><dd>' + nhanTT(CHO) + '</dd></dl>' +
    (b.canhBao ? '<p class="canh-bao">' + h(b.canhBao) + '</p>' : '') +
    '<div class="hang-nut"><button type="button" class="nut chinh" data-viec="xem-tt">Xem trạng thái</button><button type="button" class="nut" data-viec="gui-tiep">Gửi yêu cầu khác</button></div></div>';
}

/* ---------- Mục 2: Theo dõi ---------- */
function chonLoc(nhan, k, ds, gt, bo) {
  return '<label><span>' + nhan + '</span><select data-loc="' + bo + '.' + k + '"><option value="">Tất cả</option>' + ds.map(function (x) { return '<option' + (x === gt ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select></label>';
}
function veTheoDoi() {
  var v = $('#v-theodoi');
  if (!D) { v.innerHTML = '<p class="dang-tai">Đang tải yêu cầu…</p>'; return; }
  v.innerHTML = '<div class="loc">' + chonLoc('Siêu thị', 'sieuThi', D.sieuThi, locTD.sieuThi, 'TD') + chonLoc('Loại yêu cầu', 'loai', [NP, XC, DC], locTD.loai, 'TD') + chonLoc('Trạng thái', 'trangThai', [CHO, DUYET, TUCHOI], locTD.trangThai, 'TD') +
    '<label class="tim"><span>Tên hoặc mã</span><input type="search" data-loc="TD.tim" value="' + h(locTD.tim) + '"></label><button type="button" class="nut" data-viec="lam-moi">Làm mới</button></div><div id="ds-td"></div>';
  veDSTheoDoi();
}
function boDau(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase(); }
function veDSTheoDoi() {
  var tim = boDau(locTD.tim.trim());
  var ds = D.yeuCau.filter(function (r) {
    return (!locTD.sieuThi || r.sieuThi === locTD.sieuThi) && (!locTD.loai || r.loai === locTD.loai) && (!locTD.trangThai || r.trangThai === locTD.trangThai) &&
      (!tim || boDau(r.nhanVien + ' ' + r.ma + ' ' + (r.doiVoi || '')).indexOf(tim) >= 0);
  });
  $('#ds-td').innerHTML = ds.length ? '<ul class="ds">' + ds.map(function (r) {
    return '<li><div class="ai"><strong>' + h(r.nhanVien) + '</strong><span class="phu">' + h(r.sieuThi) + '</span></div><div class="gi"><strong>' + h(r.loai) + '</strong><span>' + noiDung(r) + '</span>' +
      (r.canhBao ? '<span class="chu-do">' + h(r.canhBao) + '</span>' : '') + (r.phanHoi ? '<span class="phan-hoi">Quản lý: ' + h(r.phanHoi) + '</span>' : '') + '</div><div class="ra">' + nhanTT(r.trangThai) + '<span class="phu">' + h(r.ma) + '<br>Gửi ' + gioGui(r) + '</span></div></li>';
  }).join('') + '</ul>' : '<p class="rong">' + (D.yeuCau.length ? 'Không có yêu cầu nào khớp bộ lọc. Chọn “Tất cả” để xem rộng hơn.' : 'Chưa có yêu cầu nào. Gửi yêu cầu đầu tiên ở mục Gửi yêu cầu.') + '</p>';
}
function gioGui(r) { return r.guiLuc ? r.guiLuc.slice(11) + ' ngày ' + dm(r.guiLuc) : ''; }

/* ---------- Mục 3: Quản lý ---------- */
function veQuanLy() {
  var v = $('#v-quanly');
  if (!token) {
    v.innerHTML = '<form class="dang-nhap" id="f-pin"><h2>Dành cho quản lý</h2><p class="phu">Nhập mã PIN để duyệt yêu cầu và sửa danh sách nhân viên.</p><label class="nho" for="pin">Mã PIN 6 số</label><input id="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6"><p class="loi" id="loi-pin" hidden></p><button class="nut chinh">Mở mục quản lý</button></form>';
    return;
  }
  if (!QL) { v.innerHTML = '<p class="dang-tai">Đang tải yêu cầu…</p>'; return; }
  var dem = {}; QL.sieuThi.forEach(function (s) { dem[s] = 0; });
  var tong = 0;
  QL.yeuCau.forEach(function (r) { if (r.trangThai === CHO) { tong++; dem[r.sieuThi]++; } });
  var ds = QL.yeuCau.filter(function (r) { return (!locQL.sieuThi || r.sieuThi === locQL.sieuThi) && (!locQL.trangThai || r.trangThai === locQL.trangThai); });
  if (locQL.trangThai === CHO) ds.reverse(); // chờ lâu nhất lên đầu
  v.innerHTML = '<div class="ql-dau"><h2>' + (tong ? tong + ' yêu cầu đang chờ xử lý' : 'Không còn yêu cầu nào chờ xử lý') + '</h2><button type="button" class="nut-chu" data-viec="thoat">Thoát quản lý</button></div>' +
    '<div class="loc-ql">' + nhom('qlSieuThi', [{ v: '*', t: 'Cả cụm' }].concat(QL.sieuThi.map(function (s) { return { v: s, t: s + (dem[s] ? ' (' + dem[s] + ')' : '') }; })), locQL.sieuThi || '*', 'lien') +
    nhom('qlTrangThai', [CHO, DUYET, TUCHOI, { v: '*', t: 'Tất cả' }], locQL.trangThai || '*', 'lien') + '</div>' +
    (ds.length ? '<ul class="ds ds-ql">' + ds.map(function (r) {
      var ph = nhapPhanHoi[r.ma] !== undefined ? nhapPhanHoi[r.ma] : r.phanHoi || '';
      return '<li data-ma="' + h(r.ma) + '"><div class="ai"><strong>' + h(r.nhanVien) + '</strong><span class="phu">' + h(r.sieuThi) + '</span><span class="phu">' + h(r.ma) + '<br>Gửi ' + gioGui(r) + '</span></div><div class="gi"><strong>' + h(r.loai) + '</strong><span>' + noiDung(r) + '</span>' +
        (r.lyDo ? '<span class="ly-do">' + h(r.lyDo) + '</span>' : '') + (r.canhBao ? '<span class="chu-do">' + h(r.canhBao) + '</span>' : '') + '</div>' +
        '<div class="xu-ly">' + (r.trangThai === CHO
          ? '<input type="text" data-ph="' + h(r.ma) + '" maxlength="500" placeholder="Phản hồi cho nhân viên (nếu cần)" aria-label="Phản hồi cho ' + h(r.nhanVien) + '" value="' + h(ph) + '"><div class="hang-nut"><button type="button" class="nut duyet" data-xl="' + DUYET + '">Duyệt</button><button type="button" class="nut tuchoi" data-xl="' + TUCHOI + '">Từ chối</button></div>'
          : nhanTT(r.trangThai) + (r.phanHoi ? '<span class="phan-hoi">' + h(r.phanHoi) + '</span>' : '') + '<button type="button" class="nut-chu" data-xl="' + CHO + '">Xử lý lại</button>') + '</div></li>';
    }).join('') + '</ul>' : '<p class="rong">Không có yêu cầu nào ở mục này.</p>') +
    '<h2 class="tieu-nv">Danh sách nhân viên</h2><div class="nv">' + QL.sieuThi.map(function (s) {
      return '<section><h3>' + h(s) + ' <span>' + QL.nhanVien[s].length + ' người</span></h3><ul>' + QL.nhanVien[s].map(function (t) {
        return '<li>' + h(t) + '<button type="button" class="nut-chu" data-xoa="' + h(t) + '" data-st="' + h(s) + '" aria-label="Xóa ' + h(t) + '">Xóa</button></li>';
      }).join('') + '</ul><form data-them="' + h(s) + '"><input type="text" maxlength="60" placeholder="Họ và tên" aria-label="Họ tên nhân viên mới ở ' + h(s) + '"><button class="nut">Thêm</button></form></section>';
    }).join('') + '</div><form class="doi-pin" id="f-doipin"><h3>Đổi mã PIN quản lý</h3><label class="nho" for="pin2">Mã PIN mới, 6 chữ số</label><div><input id="pin2" type="text" inputmode="numeric" autocomplete="off" maxlength="6"><button class="nut">Đổi mã PIN</button></div></form>';
}
function viecQL(nut, action, p, xong) {
  if (nut) nut.disabled = true;
  $('#v-quanly').inert = true;
  return api(action, Object.assign({ token: token }, p)).then(function () {
    if (action === 'xuLy') delete nhapPhanHoi[p.ma];
    return Promise.all([taiQL(), tai()]).then(function () { bao(xong); });
  }).catch(function (e) {
    if (e.code === 'AUTH') dangXuat();
    bao(e.message, true);
  }).then(function () { $('#v-quanly').inert = false; veQuanLy(); });
}

/* ---------- Khung chung ---------- */
var henBao;
function bao(m, xau) {
  var t = $('#thong-bao');
  t.textContent = m; t.className = 'thong-bao hien' + (xau ? ' xau' : '');
  clearTimeout(henBao); henBao = setTimeout(function () { t.className = 'thong-bao'; }, xau ? 6000 : 3000);
}
function ve() { the === 'gui' ? veGui() : the === 'theodoi' ? veTheoDoi() : veQuanLy(); }
function moThe(t) {
  the = t;
  $$('.the button').forEach(function (b) { b.getAttribute('data-the') === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  ['gui', 'theodoi', 'quanly'].forEach(function (x) { $('#v-' + x).hidden = x !== t; });
  if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t);
  ve();
  if (t === 'quanly' && token) taiQL().then(function () { if (the === 'quanly') veQuanLy(); });
}
function dongHo() {
  var n = homNay(), g = new Date(Date.now() + lechGio + 7 * 36e5).toISOString().slice(11, 16);
  $('#dong-ho').textContent = ngayDu(n) + ', ' + g;
}
function dangGo() { // đang gõ dở thì không vẽ lại màn hình
  var a = document.activeElement;
  return dangGui || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}
function lamMoiNgam() {
  if (document.hidden || dangGo()) return;
  tai().then(function () { return the === 'quanly' && token ? taiQL() : null; }).then(function () { dongHo(); if (!dangGo()) ve(); });
}

/* ---------- Sự kiện ---------- */
function veGiuCho(chon) { // vẽ lại form rồi trả con trỏ về nút vừa bấm
  veGui();
  var e = $(chon); if (e) e.focus({ preventScroll: true });
}
document.addEventListener('click', function (ev) {
  var b = ev.target.closest('button'); if (!b) return;
  var a = function (k) { return b.getAttribute(k); };
  if (a('data-the')) return moThe(a('data-the'));
  if (a('data-chon')) {
    var k = a('data-chon'), v = a('data-v');
    if (k === 'qlSieuThi' || k === 'qlTrangThai') { locQL[k === 'qlSieuThi' ? 'sieuThi' : 'trangThai'] = v === '*' ? '' : v; return veQuanLy(); }
    if (k === 'caCong') { var i = F.caCong.indexOf(v); i < 0 ? F.caCong.push(v) : F.caCong.splice(i, 1); F.caCong.sort(); }
    else F[k] = v;
    if (k === 'sieuThi') { F.nhanVien = ''; F.doiVoi = ''; F.ngayNghi = []; }
    if (k === 'nhanVien') {
      nho('nguoi', { sieuThi: F.sieuThi, nhanVien: v }); locTD.sieuThi = F.sieuThi;
      if (F.doiVoi === v) F.doiVoi = '';
      F.ngayNghi = F.ngayNghi.filter(function (d) { return !nghiNgay(d).some(function (r) { return r.nhanVien === v; }); });
    }
    F.ma = ''; delete F.loi[k]; delete F.loi.chung;
    if (k === 'loai') F.loi = {};
    veGiuCho('[data-chon="' + k + '"][data-v="' + CSS.escape(v) + '"]');
    // Trên điện thoại, chọn xong loại yêu cầu thì cuộn tới phần cần điền.
    if (k === 'loai' && F.nhanVien && matchMedia('(max-width: 859px)').matches) $('.cot-phai').scrollIntoView({ block: 'start' });
    return;
  }
  if (a('data-ngay')) {
    var d = a('data-ngay'), j = F.ngayNghi.indexOf(d);
    if (j < 0 && F.ngayNghi.length >= SO_NGAY_NGHI_TOI_DA) return bao('Mỗi yêu cầu nghỉ tối đa ' + SO_NGAY_NGHI_TOI_DA + ' ngày.', true);
    j < 0 ? F.ngayNghi.push(d) : F.ngayNghi.splice(j, 1);
    F.ma = ''; delete F.loi.ngayNghi; delete F.loi.chung;
    return veGiuCho('[data-ngay="' + d + '"]');
  }
  if (a('data-thang')) {
    var m = utc(F.thang + '-01'); m.setUTCMonth(m.getUTCMonth() + Number(a('data-thang'))); F.thang = m.toISOString().slice(0, 7);
    return veGiuCho('[data-thang="' + a('data-thang') + '"]');
  }
  if (a('data-xl')) {
    var li = b.closest('li'), ma = li.getAttribute('data-ma'), o = $('[data-ph]', li), tt = a('data-xl');
    var cu = QL.yeuCau.filter(function (r) { return r.ma === ma; })[0];
    return viecQL(b, 'xuLy', { ma: ma, trangThai: tt, phanHoi: o ? o.value : cu.phanHoi }, tt === CHO ? 'Đã chuyển ' + ma + ' về chờ xử lý' : (tt === DUYET ? 'Đã duyệt yêu cầu của ' : 'Đã từ chối yêu cầu của ') + cu.nhanVien);
  }
  if (a('data-xoa')) {
    if (!confirm('Xóa ' + a('data-xoa') + ' khỏi danh sách ' + a('data-st') + '?\nCác yêu cầu đã gửi vẫn được giữ lại.')) return;
    return viecQL(b, 'xoaNhanVien', { sieuThi: a('data-st'), ten: a('data-xoa') }, 'Đã xóa ' + a('data-xoa'));
  }
  switch (a('data-viec')) {
    case 'xem-tt': locTD = { sieuThi: bienNhan.sieuThi, loai: '', trangThai: '', tim: '' }; bienNhan = null; return moThe('theodoi');
    case 'gui-tiep': bienNhan = null; return veGui();
    case 'thoat': dangXuat(); return veQuanLy();
    case 'tai-lai': case 'lam-moi':
      b.disabled = true; return tai().then(function () { dongHo(); ve(); });
  }
});
document.addEventListener('input', function (ev) {
  var t = ev.target, k = t.getAttribute('data-o');
  if (k === 'khacNgay') { F.khacNgay = t.checked; F.ma = ''; return veGiuCho('[data-o="khacNgay"]'); }
  if (k) {
    F[k] = t.value; F.ma = '';
    var s = $('[data-thu="' + k + '"]'); if (s) s.textContent = t.value ? thu(t.value) : '';
    if (F.loi[k]) { delete F.loi[k]; var e = $('#loi-' + k); if (e) e.remove(); }
    if ($('#tom-doi')) $('#tom-doi').innerHTML = tomDoi();
  }
  if (t.getAttribute('data-ph')) nhapPhanHoi[t.getAttribute('data-ph')] = t.value;
  var l = t.getAttribute('data-loc');
  if (l) { locTD[l.slice(3)] = t.value; veDSTheoDoi(); }
});
document.addEventListener('submit', function (ev) {
  ev.preventDefault();
  var f = ev.target;
  if (f.classList.contains('don')) return gui();
  if (f.id === 'f-pin') {
    var n = $('button', f), l = $('#loi-pin'); n.disabled = true; n.textContent = 'Đang kiểm tra…'; l.hidden = true;
    return api('dangNhap', { pin: $('#pin').value.trim() }).then(function (r) {
      token = r.token; try { sessionStorage.setItem('vh_token', token); } catch (e) {}
      veQuanLy(); return taiQL().then(veQuanLy);
    }).catch(function (e) { n.disabled = false; n.textContent = 'Mở mục quản lý'; l.textContent = e.message; l.hidden = false; $('#pin').select(); });
  }
  if (f.id === 'f-doipin') {
    var p = $('#pin2').value.trim();
    if (!/^\d{6}$/.test(p)) return bao('Mã PIN mới phải gồm đúng 6 chữ số.', true);
    return viecQL($('button', f), 'doiPin', { pinMoi: p }, 'Đã đổi mã PIN');
  }
  if (f.getAttribute('data-them')) {
    var ten = $('input', f).value.normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!ten) return $('input', f).focus();
    return viecQL($('button', f), 'themNhanVien', { sieuThi: f.getAttribute('data-them'), ten: ten }, 'Đã thêm ' + ten);
  }
});
window.addEventListener('hashchange', function () { var t = location.hash.slice(1); if (/^(gui|theodoi|quanly)$/.test(t) && t !== the) moThe(t); });
document.addEventListener('visibilitychange', lamMoiNgam);

$('#xem-thu').hidden = !demo;
moThe((location.hash.match(/^#(gui|theodoi|quanly)$/) || [])[1] || 'gui');
dongHo();
setInterval(dongHo, 20000);
setInterval(lamMoiNgam, 90000);
tai().then(function () { dongHo(); if (!dangGo()) ve(); });
})();
