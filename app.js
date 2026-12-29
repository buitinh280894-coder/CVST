(function () {
'use strict';

var NP = 'Nghỉ phép', XC = 'Xác nhận công', DC = 'Đổi ca làm việc', CM = 'Ca làm việc mong muốn';
var CHO = 'Chờ xử lý', DUYET = 'Đã duyệt', TUCHOI = 'Từ chối';
var MA_LOAI = {}; MA_LOAI[NP] = 'NP'; MA_LOAI[XC] = 'XC'; MA_LOAI[DC] = 'DC'; MA_LOAI[CM] = 'CM';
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
var LINK = String(window.API_URL || '').trim();
var demo = !LINK;
var linkSai = LINK && !/^https:\/\/script\.google\.com\/.+\/exec$/.test(LINK) && LINK.charAt(0) !== '/';
var goiDemo = demo ? window.taoDemo() : null;
var D = demo ? null : nho('dulieu');
var the = 'gui';
var token = null;
try { token = sessionStorage.getItem('vh_token'); } catch (e) {}
var QL = null; // danh sách đầy đủ dành cho quản lý
var F = formMoi();
var bienNhan = null;
var locTD = { sieuThi: F.sieuThi, loai: '', trangThai: '', tim: '' };
var mucQL = 'yeucau';
var lichST = '';
var locQL = { sieuThi: '', trangThai: CHO };
var nhapPhanHoi = {};
var dangGui = false;

function formMoi() {
  var n = nho('nguoi') || {};
  return { sieuThi: n.sieuThi || '', nhanVien: n.nhanVien || '', loai: '', thang: '', ngayNghi: [], lyDo: '',
    ngayCong: '', caCong: [], ngayMuon: '', caMuon: [], doiVoi: '', ngayDoi: '', caToi: [], caBan: [], khacNgay: false, ngayBan: '', ma: '', loi: {} };
}

/* ---------- Gọi máy chủ ---------- */
function api(action, p) {
  p = Object.assign({ action: action }, p);
  if (demo) return new Promise(function (ok, no) {
    setTimeout(function () { var r = goiDemo(p); r.ok ? ok(r) : no(loiHienThi(r.error, r.code)); }, 250);
  });
  if (linkSai) return Promise.reject(loiHienThi(/\/dev$/.test(LINK)
    ? 'Chưa kết nối trang tính: link trong config.js kết thúc bằng /dev, chỉ dùng để thử. Cần thay bằng link Ứng dụng web kết thúc bằng /exec.'
    : 'Chưa kết nối trang tính: link trong config.js không đúng. Cần link Ứng dụng web kết thúc bằng /exec.', 'LINK'));
  var ctl = new AbortController();
  var hen = setTimeout(function () { ctl.abort(); }, 45000);
  // text/plain để trình duyệt gửi thẳng tới Apps Script mà không cần bước kiểm tra CORS
  return fetch(LINK, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(p), signal: ctl.signal })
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
var HINH = {
  nghi: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15h6"/>',
  cong: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  doi: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>',
  muon: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2.200 2.200L15.500 13"/>',
  tick: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  canh: '<path d="M12 4l9 16H3zM12 10v4.5M12 17v.5"/>'
};
function ic(n) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + HINH[n] + '</svg>'; }
var IC_LOAI = {}; IC_LOAI[NP] = 'nghi'; IC_LOAI[XC] = 'cong'; IC_LOAI[DC] = 'doi'; IC_LOAI[CM] = 'muon';
var MO_TA = {}; MO_TA[NP] = 'Chọn ngày, đối chiếu lịch nghỉ cả siêu thị'; MO_TA[XC] = 'Chọn ngày và ca cần quản lý xác nhận'; MO_TA[DC] = 'Hai người cùng siêu thị đổi ca cho nhau'; MO_TA[CM] = 'Chọn ngày và ca muốn được xếp làm';

function hinhTen(t) { // ô tròn chữ cái đầu, màu cố định theo tên
  var p = t.split(' '), n = 0;
  for (var i = 0; i < t.length; i++) n = (n * 37 + t.charCodeAt(i) * 7) % 10007;
  return '<span class="av av' + n % 6 + '" aria-hidden="true">' + h((p.length > 1 ? p[p.length - 2][0] : '') + p[p.length - 1][0]) + '</span>';
}
function nhom(ten, ds, chon, kieu) { // nhóm nút chọn một, hoặc chọn nhiều khi "chon" là mảng
  var nhieu = Array.isArray(chon);
  return '<div class="nhom ' + (kieu || '') + '" role="' + (nhieu ? 'group' : 'radiogroup') + '" aria-label="' + h(NHAN_NHOM[ten] || ten) + '">' + ds.map(function (x) {
    var v = x.v || x, on = nhieu ? chon.indexOf(v) >= 0 : chon === v;
    return '<button type="button" role="' + (nhieu ? 'checkbox' : 'radio') + '" aria-checked="' + on + '" data-chon="' + h(ten) + '" data-v="' + h(v) + '">' + (x.html || h(x.t || v)) + '</button>';
  }).join('') + '</div>';
}
var NHAN_NHOM = { sieuThi: 'Siêu thị', nhanVien: 'Nhân viên', loai: 'Loại yêu cầu', caCong: 'Ca cần xác nhận', caMuon: 'Ca làm việc mong muốn', caToi: 'Ca của bạn', caBan: 'Ca của người đổi', doiVoi: 'Đổi ca với', lichST: 'Siêu thị', qlSieuThi: 'Siêu thị', qlTrangThai: 'Trạng thái', mucQL: 'Mục quản lý' };
function nhomTen(k, ds, chon) { return nhom(k, ds.map(function (t) { return { v: t, html: hinhTen(t) + '<span>' + h(t) + '</span>' }; }), chon, 'ten'); }
function nhomCa(k) {
  var full = F[k].length === D.ca.length;
  return '<div class="o-ca">' + nhom(k, D.ca, F[k], 'ca') + '<button type="button" class="full" data-full="' + k + '" aria-pressed="' + full + '">' + (full ? ic('tick') + 'Đã chọn full ca' : 'Chọn full ca') + '</button></div>' + loiO(k);
}
function caChu(x) { // ["Ca 1","Ca 2"] hoặc "Ca 1, Ca 2" -> "Ca 1, 2"; đủ 6 ca -> "Full ca"
  var a = (Array.isArray(x) ? x : String(x || '').split(',')).map(function (c) { return c.trim(); }).filter(Boolean);
  if (!a.length) return '';
  if (D && a.length === D.ca.length) return 'Full ca';
  return a.map(function (c, i) { return i ? c.replace(/^Ca /, '') : c; }).join(', ');
}
function loiO(k) { return F.loi[k] ? '<p class="loi" id="loi-' + k + '">' + h(F.loi[k]) + '</p>' : ''; }
function nhanTT(t) { return '<span class="tt tt-' + (t === CHO ? 'cho' : t === DUYET ? 'duyet' : 'tuchoi') + '">' + h(t) + '</span>'; }
function nhanLoai(l) { return '<span class="loai">' + ic(IC_LOAI[l] || 'nghi') + h(l) + '</span>'; }
function khongDuLieu() { return '<p class="dang-tai">' + ($('#loi-mang').hidden ? 'Đang tải dữ liệu từ trang tính…' : 'Chưa tải được dữ liệu.') + '</p>'; }

/* ---------- Mục 1: Gửi yêu cầu ---------- */
function veGui() {
  var v = $('#v-gui');
  if (!D) { v.innerHTML = khongDuLieu(); return; }
  if (bienNhan) { v.innerHTML = veBienNhan(); return; }
  var ds = D.nhanVien[F.sieuThi] || [];
  v.innerHTML = '<form class="don" novalidate><div class="to">' +
    '<section class="buoc"><h2><span class="so">1</span>Người gửi</h2>' +
      nhom('sieuThi', D.sieuThi.map(function (s) { return { v: s, html: '<strong>' + h(s) + '</strong><small>' + D.nhanVien[s].length + ' nhân viên</small>' }; }), F.sieuThi, 'st') + loiO('sieuThi') +
      (F.sieuThi ? (ds.length ? nhomTen('nhanVien', ds, F.nhanVien) : '<p class="phu">Chưa có nhân viên nào ở ' + h(F.sieuThi) + '. Quản lý thêm tên ở mục Quản lý.</p>') : '<p class="phu cach">Chọn siêu thị để hiện danh sách tên.</p>') + '</section>' +
    '<section class="buoc' + (F.nhanVien ? '' : ' mo') + '"><h2><span class="so">2</span>Yêu cầu công việc</h2>' +
      nhom('loai', [NP, XC, DC, CM].map(function (l) { return { v: l, html: ic(IC_LOAI[l]) + '<span><strong>' + (l === CM ? 'Chọn ca làm việc mong muốn' : l) + '</strong><small>' + MO_TA[l] + '</small></span>' }; }), F.loai, 'the-loai') + '</section>' +
    '<section class="buoc" id="chi-tiet"><h2><span class="so">3</span>' + (F.loai ? { NP: 'Ngày nghỉ và lý do', XC: 'Ngày và ca cần xác nhận', DC: 'Đổi ca', CM: 'Ngày và ca mong muốn' }[MA_LOAI[F.loai]] : 'Chi tiết') + '</h2>' +
      (F.sieuThi && F.nhanVien && F.loai ? (F.loai === NP ? veNghi() : F.loai === XC ? veCong() : F.loai === CM ? veMuon() : veDoi())
        : '<p class="phu">' + (!F.nhanVien ? 'Chọn siêu thị và tên của bạn trước.' : 'Chọn loại yêu cầu để điền tiếp.') + '</p>') + '</section>' +
    '</div><aside class="phieu" id="phieu" aria-label="Phiếu yêu cầu">' + vePhieu() + '</aside></form>';
}
function nhanNut() {
  if (F.loai === NP) return F.ngayNghi.length ? 'Gửi yêu cầu nghỉ ' + F.ngayNghi.length + ' ngày' : 'Gửi yêu cầu nghỉ phép';
  return F.loai === XC ? 'Gửi yêu cầu xác nhận công' : F.loai === DC ? 'Gửi yêu cầu đổi ca' : F.loai === CM ? 'Gửi ca làm việc mong muốn' : 'Gửi yêu cầu';
}
function vePhieu() { // phiếu bên phải, tự điền theo những gì nhân viên đã chọn
  var d = function (n, g) { return '<div class="dong"><dt>' + n + '</dt><dd' + (g ? '' : ' class="chua"') + '>' + (g || 'Chưa điền') + '</dd></div>'; };
  var o = d('Siêu thị', h(F.sieuThi)) + d('Nhân viên', h(F.nhanVien)), trung = 0;
  if (F.loai === NP) {
    trung = F.ngayNghi.filter(function (x) { return nghiNgay(x).some(function (r) { return r.nhanVien !== F.nhanVien; }); }).length;
    o += d('Ngày nghỉ', F.ngayNghi.slice().sort().map(ngayNgan).join('<br>'));
  } else if (F.loai === XC) o += d('Ngày làm', F.ngayCong && ngayNgan(F.ngayCong)) + d('Ca', caChu(F.caCong));
  else if (F.loai === CM) o += d('Ngày làm', F.ngayMuon && ngayNgan(F.ngayMuon)) + d('Ca muốn làm', caChu(F.caMuon));
  else if (F.loai === DC) {
    var nb = F.khacNgay ? F.ngayBan : F.ngayDoi;
    var b = F.doiVoi ? h(tenGoi(F.doiVoi)) : 'Người đổi';
    o += d('Đổi với', h(F.doiVoi)) + (F.khacNgay ? '' : d('Ngày đổi', F.ngayDoi && ngayNgan(F.ngayDoi))) +
      d(h(tenGoi(F.nhanVien || 'Bạn')) + ' làm', F.caToi.length && caChu(F.caToi) + (F.khacNgay && F.ngayDoi ? '<br>' + ngayNgan(F.ngayDoi) : '')) +
      d(b + ' làm', F.caBan.length && caChu(F.caBan) + (F.khacNgay && nb ? '<br>' + ngayNgan(nb) : ''));
  }
  if (F.loai) o += d(F.loai === NP ? 'Lý do' : 'Ghi chú', F.lyDo.trim() ? h(F.lyDo.trim()) : F.loai === NP ? '' : 'Không có');
  return '<div class="phieu-dau"><span>Phiếu yêu cầu</span><strong>' + (F.loai || 'Chưa chọn loại') + '</strong></div><dl>' + o + '</dl>' +
    (trung ? '<p class="canh-bao">' + ic('canh') + '<span>' + trung + ' ngày trùng lịch nghỉ với người cùng siêu thị. Vẫn gửi được, quản lý sẽ quyết định.</span></p>' : '') +
    '<div class="cuoi">' + loiO('chung') + '<button class="nut chinh" type="submit"' + (dangGui || !(F.nhanVien && F.loai) ? ' disabled' : '') + '>' + (dangGui ? 'Đang gửi…' : h(nhanNut())) + '</button></div>';
}
function oLyDo(nhan) {
  return '<div class="o"><label class="nho" for="lydo">' + nhan + '</label><textarea id="lydo" data-o="lyDo" rows="3" maxlength="500">' + h(F.lyDo) + '</textarea><p class="phu">Chỉ quản lý đọc được nội dung này trên web.</p>' + loiO('lyDo') + '</div>';
}
function veNghi() {
  var nay = homNay();
  if (!F.thang) F.thang = cong(nay, 1).slice(0, 7);
  var dau = F.thang + '-01', lech = (utc(dau).getUTCDay() + 6) % 7, o = '', so = lech;
  for (var i = 0; i < lech; i++) o += '<span class="trong"></span>';
  for (var d = dau; d.slice(0, 7) === F.thang; d = cong(d, 1)) {
    so++;
    var ng = nghiNgay(d), toi = ng.filter(function (r) { return r.nhanVien === F.nhanVien; })[0];
    var khac = ng.filter(function (r) { return r !== toi; }), on = F.ngayNghi.indexOf(d) >= 0, tat = d <= nay || !!toi;
    var doc = ngayDu(d) + (toi ? ', bạn đã xin nghỉ' : '') + (khac.length ? ', đang có ' + khac.map(function (r) { return r.nhanVien; }).join(', ') + ' nghỉ' : '');
    o += '<button type="button" class="ngay' + (on ? ' on' : '') + (on && khac.length ? ' trung' : '') + (d === nay ? ' nay' : '') + '" data-ngay="' + d + '" aria-pressed="' + on + '" aria-label="' + h(doc) + '" title="' + h(doc) + '"' + (tat ? ' disabled' : '') + '><b>' + Number(d.slice(8)) + '</b>' +
      (toi ? '<i class="toi">Bạn</i>' : '') +
      khac.slice(0, khac.length > 2 ? 1 : 2).map(function (r) { return '<i class="' + (r.trangThai === DUYET ? 'da' : '') + '">' + h(tenGoi(r.nhanVien)) + '</i>'; }).join('') +
      (khac.length > 2 ? '<i>+' + (khac.length - 1) + '</i>' : '') + '</button>';
  }
  for (; so % 7; so++) o += '<span class="trong"></span>';
  var t = F.thang.split('-');
  return '<div class="o"><p class="phu">Chạm để chọn một hoặc nhiều ngày, tính từ ' + ngayNgan(cong(nay, 1)) + '. Tên trong ô là người ở ' + h(F.sieuThi) + ' đã xin nghỉ hôm đó.</p>' +
    '<div class="lich"><div class="lich-dau"><button type="button" class="mui" data-thang="-1" aria-label="Tháng trước"' + (F.thang <= nay.slice(0, 7) ? ' disabled' : '') + '>‹</button><strong>Tháng ' + Number(t[1]) + '/' + t[0] + '</strong><button type="button" class="mui" data-thang="1" aria-label="Tháng sau"' + (F.thang >= cong(nay, 365).slice(0, 7) ? ' disabled' : '') + '>›</button></div>' +
    '<div class="luoi">' + ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(function (x) { return '<span class="thu">' + x + '</span>'; }).join('') + o + '</div></div>' +
    '<p class="chu-thich"><i class="da">Tên</i> đã duyệt <i>Tên</i> chờ xử lý</p>' + doiChieu() + loiO('ngayNghi') + '</div>' +
    oLyDo('Lý do nghỉ phép');
}
function doiChieu() {
  if (!F.ngayNghi.length) return '';
  return '<ul class="doi-chieu" aria-live="polite">' + F.ngayNghi.slice().sort().map(function (d) {
    var k = nghiNgay(d).filter(function (r) { return r.nhanVien !== F.nhanVien; });
    return '<li class="' + (k.length ? 'trung' : '') + '">' + ic(k.length ? 'canh' : 'tick') + '<div><strong>' + ngayDu(d) + '</strong><span>' + (k.length
      ? 'Trùng lịch nghỉ với ' + k.map(function (r) { return h(r.nhanVien) + ' (' + r.trangThai.toLowerCase() + ')'; }).join(', ')
      : 'Chưa ai ở ' + h(F.sieuThi) + ' xin nghỉ') + '</span></div></li>';
  }).join('') + '</ul>';
}
function oNgay(k, nhan, min, max) {
  return '<div class="o-ngay"><label class="nho" for="' + k + '">' + nhan + '</label><input type="date" id="' + k + '" data-o="' + k + '" value="' + h(F[k]) + '" min="' + min + '"' + (max ? ' max="' + max + '"' : '') + '><span class="phu" data-thu="' + k + '">' + (F[k] ? thu(F[k]) : '') + '</span></div>' + loiO(k);
}
function veCong() {
  var nay = homNay();
  return '<div class="o">' + oNgay('ngayCong', 'Ngày đã làm', cong(nay, -60), nay) + '</div>' +
    '<div class="o"><p class="nho">Ca cần xác nhận</p>' + nhomCa('caCong') + '</div>' +
    oLyDo('Ghi chú (không bắt buộc)');
}
function veMuon() {
  return '<div class="o">' + oNgay('ngayMuon', 'Ngày làm việc', homNay()) + '</div>' +
    '<div class="o"><p class="nho">Ca làm việc (chọn được nhiều)</p>' + nhomCa('caMuon') + '</div>' +
    oLyDo('Ghi chú (không bắt buộc)');
}
function veDoi() {
  var nay = homNay(), ban = (D.nhanVien[F.sieuThi] || []).filter(function (x) { return x !== F.nhanVien; });
  return '<div class="o"><p class="nho">Đổi ca với</p>' + (ban.length ? nhomTen('doiVoi', ban, F.doiVoi) : '<p class="phu">Không còn nhân viên nào khác ở ' + h(F.sieuThi) + '.</p>') + loiO('doiVoi') + '</div>' +
    '<div class="o">' + oNgay('ngayDoi', F.khacNgay ? 'Ngày của ' + h(tenGoi(F.nhanVien)) : 'Ngày đổi ca', nay) +
      '<label class="tick"><input type="checkbox" data-o="khacNgay"' + (F.khacNgay ? ' checked' : '') + '> Hai người đổi ca ở hai ngày khác nhau</label>' +
      (F.khacNgay ? oNgay('ngayBan', 'Ngày của ' + (F.doiVoi ? h(tenGoi(F.doiVoi)) : 'người đổi'), nay) : '') + '</div>' +
    '<div class="o"><p class="nho">Ca của hai người</p><div class="doi"><div class="ben"><div class="ben-ten">' + hinhTen(F.nhanVien) + '<strong>' + h(tenGoi(F.nhanVien)) + ' làm ca</strong></div>' + nhomCa('caToi') + '</div>' +
    '<span class="mui-doi">' + ic('doi') + '</span>' +
    '<div class="ben"><div class="ben-ten">' + (F.doiVoi ? hinhTen(F.doiVoi) : '<span class="av av-trong">?</span>') + '<strong>' + (F.doiVoi ? h(tenGoi(F.doiVoi)) : 'Người đổi') + ' làm ca</strong></div>' + nhomCa('caBan') + '</div></div>' +
    '<div id="tom-doi">' + tomDoi() + '</div></div>' +
    oLyDo('Lý do đổi ca (không bắt buộc)');
}
function tomDoi() {
  var nb = F.khacNgay ? F.ngayBan : F.ngayDoi;
  if (!(F.doiVoi && F.ngayDoi && nb && F.caToi.length && F.caBan.length)) return '';
  if (nb === F.ngayDoi && F.caToi.join() === F.caBan.join()) return '';
  var nghi = [F.ngayDoi, nb].filter(function (d, i, x) { return x.indexOf(d) === i; }).map(function (d) {
    return nghiNgay(d).filter(function (r) { return r.nhanVien === F.nhanVien || r.nhanVien === F.doiVoi; }).map(function (r) { return h(r.nhanVien) + ' có lịch nghỉ ' + ngayNgan(d) + ' (' + r.trangThai.toLowerCase() + ').'; }).join(' ');
  }).join(' ').trim();
  var c = function (x) { return caChu(x).replace('Full', 'full'); };
  var cung = nb === F.ngayDoi, a = h(tenGoi(F.nhanVien)), b = h(tenGoi(F.doiVoi));
  return '<ul class="doi-chieu"><li>' + ic('tick') + '<div><strong>Sau khi đổi' + (cung ? ', ' + ngayNgan(nb) : '') + '</strong><span class="den">' + a + ' làm ' + c(F.caBan) + (cung ? '' : ' ' + ngayNgan(nb)) + '<br>' + b + ' làm ' + c(F.caToi) + (cung ? '' : ' ' + ngayNgan(F.ngayDoi)) + '</span></div></li>' + (nghi ? '<li class="trung">' + ic('canh') + '<div><strong>Lưu ý</strong><span>' + nghi + '</span></div></li>' : '') + '</ul>';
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
  } else if (F.loai === CM) {
    if (!F.ngayMuon) l.ngayMuon = 'Chọn ngày làm việc.';
    else if (F.ngayMuon < nay) l.ngayMuon = 'Chọn từ hôm nay trở đi.';
    if (!F.caMuon.length) l.caMuon = 'Chọn ca bạn muốn làm.';
    if ((D.phienBan || 0) < 3) l.chung = 'Mục này chưa dùng được: Apps Script chưa triển khai bản Code.gs mới. Báo quản lý cập nhật.';
  } else {
    if (!F.doiVoi) l.doiVoi = 'Chọn người đổi ca với bạn.';
    if (!F.ngayDoi) l.ngayDoi = 'Chọn ngày đổi ca.';
    else if (F.ngayDoi < nay) l.ngayDoi = 'Chọn từ hôm nay trở đi.';
    if (!F.caToi.length) l.caToi = 'Chọn ca của bạn.';
    if (F.khacNgay && !F.ngayBan) l.ngayBan = 'Chọn ngày của người đổi.';
    else if (F.khacNgay && F.ngayBan < nay) l.ngayBan = 'Chọn từ hôm nay trở đi.';
    if (!F.caBan.length) l.caBan = 'Chọn ca của người đổi.';
    else if (F.caBan.join() === F.caToi.join() && (!F.khacNgay || F.ngayBan === F.ngayDoi)) l.caBan = 'Hai bên đang cùng ngày, cùng ca nên không có gì để đổi. Chọn ca khác, hoặc chọn hai ngày khác nhau.';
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
  else if (F.loai === CM) { p.ngay = [F.ngayMuon]; p.ca = F.caMuon; }
  else { p.ngay = [F.ngayDoi]; p.ca = F.caToi; p.doiVoi = F.doiVoi; p.ngayDoi = F.khacNgay ? F.ngayBan : F.ngayDoi; p.caDoi = F.caBan; }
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
  if (r.loai === XC || r.loai === CM) return h(caChu(r.ca)) + ' ngày ' + r.ngay.map(function (d) { return dm(d) + ' (' + thu(d) + ')'; }).join('');
  var cung = !r.ngayDoi || r.ngayDoi === r.ngay[0], n = ngayNgan(r.ngay[0]);
  return (cung ? n + ': ' : '') + h(tenGoi(r.nhanVien)) + ' ' + h(caChu(r.ca).replace('Full', 'full')) + (cung ? '' : ' ' + n) +
    ' đổi với ' + h(r.doiVoi) + ' ' + h(caChu(r.caDoi).replace('Full', 'full')) + (cung ? '' : ' ' + ngayNgan(r.ngayDoi));
}
function veBienNhan() {
  var b = bienNhan, d = function (n, g) { return '<div class="dong"><dt>' + n + '</dt><dd>' + g + '</dd></div>'; };
  return '<div class="phieu bien-nhan"><div class="phieu-dau"><span>Đã gửi quản lý</span><h2 tabindex="-1">' + h(b.loai) + '</h2></div><dl>' + d('Mã yêu cầu', h(b.ma)) + d('Nhân viên', h(b.nhanVien)) + d('Siêu thị', h(b.sieuThi)) + d('Nội dung', noiDung(b)) + d('Trạng thái', nhanTT(CHO)) + '</dl>' +
    (b.canhBao ? '<p class="canh-bao">' + ic('canh') + '<span>' + h(b.canhBao) + '</span></p>' : '') +
    '<div class="cuoi hang-nut"><button type="button" class="nut chinh" data-viec="xem-tt">Xem trạng thái</button><button type="button" class="nut" data-viec="gui-tiep">Gửi yêu cầu khác</button></div></div>';
}

/* ---------- Mục 2: Lịch cụm, 14 ngày tới ---------- */
function veLich() {
  var v = $('#v-lich');
  if (!D) { v.innerHTML = khongDuLieu(); return; }
  if (D.sieuThi.indexOf(lichST) < 0) lichST = F.sieuThi || D.sieuThi[0];
  var nay = homNay(), ngay = [], nv = D.nhanVien[lichST];
  for (var i = 0; i < 14; i++) ngay.push(cong(nay, i));
  var yc = D.yeuCau.filter(function (r) { return r.sieuThi === lichST && r.trangThai !== TUCHOI; });
  var nghi = function (t, d) { return yc.filter(function (r) { return r.loai === NP && r.nhanVien === t && r.ngay.indexOf(d) >= 0; })[0]; };
  var doi = function (t, d) { return yc.filter(function (r) { return r.loai === DC && (r.nhanVien === t || r.doiVoi === t) && (r.ngay[0] === d || r.ngayDoi === d); })[0]; };
  var muon = function (t, d) { return yc.filter(function (r) { return r.loai === CM && r.nhanVien === t && r.ngay[0] === d; })[0]; };
  var cls = function (d) { return (d === nay ? ' nay' : '') + (utc(d).getUTCDay() === 0 ? ' cn' : ''); };
  v.innerHTML = '<div class="muc-dau"><h2>Lịch nghỉ, đổi ca và ca mong muốn 14 ngày tới</h2>' + nhom('lichST', D.sieuThi, lichST, 'lien') + '</div>' +
    '<div class="cuon" tabindex="0" role="region" aria-label="Lịch 14 ngày tới của ' + h(lichST) + '"><table class="bang-lich"><thead><tr><th scope="col">Nhân viên</th>' + ngay.map(function (d) {
      var n = utc(d).getUTCDay(); return '<th scope="col" class="' + cls(d) + '"><small>' + (n ? 'T' + (n + 1) : 'CN') + '</small>' + dm(d) + '</th>';
    }).join('') + '</tr></thead><tbody>' + nv.map(function (t) {
      return '<tr><th scope="row"><div>' + hinhTen(t) + '<span>' + h(t) + '</span></div></th>' + ngay.map(function (d) {
        var a = nghi(t, d), b = doi(t, d), m = muon(t, d);
        return '<td class="' + cls(d) + '">' + (a ? '<i class="' + (a.trangThai === DUYET ? 'da' : '') + '" title="' + h(NP + ', ' + a.trangThai.toLowerCase()) + '">Nghỉ</i>' : '') + (b ? '<i class="ca-doi' + (b.trangThai === DUYET ? ' da' : '') + '" title="' + h(b.nhanVien + ' đổi ca với ' + b.doiVoi + ', ' + b.trangThai.toLowerCase()) + '">Đổi ca</i>' : '') + (m ? '<i class="ca-muon' + (m.trangThai === DUYET ? ' da' : '') + '" title="' + h('Muốn làm ' + m.ca.join(', ') + ', ' + m.trangThai.toLowerCase()) + '">' + h(caChu(m.ca)) + '</i>' : '') + '</td>';
      }).join('') + '</tr>';
    }).join('') + '</tbody><tfoot><tr><th scope="row">Số người nghỉ</th>' + ngay.map(function (d) {
      var n = nv.filter(function (t) { return nghi(t, d); }).length;
      return '<td class="' + cls(d) + (n > 1 ? ' nhieu' : '') + '">' + (n || '') + '</td>';
    }).join('') + '</tr></tfoot></table></div><p class="chu-thich">Ô tô đậm là đã duyệt, ô nền nhạt là chờ xử lý. Ô xanh lá là ca nhân viên muốn làm.</p>';
}

/* ---------- Mục 3: Theo dõi ---------- */
function chonLoc(nhan, k, ds, gt) {
  return '<label><span class="nho">' + nhan + '</span><select data-loc="TD.' + k + '"><option value="">Tất cả</option>' + ds.map(function (x) { return '<option' + (x === gt ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select></label>';
}
function locChung(boTT) {
  var tim = boDau(locTD.tim.trim());
  return D.yeuCau.filter(function (r) {
    return (!locTD.sieuThi || r.sieuThi === locTD.sieuThi) && (!locTD.loai || r.loai === locTD.loai) && (boTT || !locTD.trangThai || r.trangThai === locTD.trangThai) &&
      (!tim || boDau(r.nhanVien + ' ' + r.ma + ' ' + (r.doiVoi || '')).indexOf(tim) >= 0);
  });
}
function veTheoDoi() {
  var v = $('#v-theodoi');
  if (!D) { v.innerHTML = khongDuLieu(); return; }
  v.innerHTML = '<div class="muc-dau"><h2>Yêu cầu đã gửi</h2><button type="button" class="nut nho-gon" data-viec="lam-moi">Làm mới</button></div><div class="dem" id="dem-tt"></div>' +
    '<div class="loc">' + chonLoc('Siêu thị', 'sieuThi', D.sieuThi, locTD.sieuThi) + chonLoc('Loại yêu cầu', 'loai', [NP, XC, DC, CM], locTD.loai) +
    '<label class="tim"><span class="nho">Tên hoặc mã yêu cầu</span><input type="search" data-loc="TD.tim" value="' + h(locTD.tim) + '"></label></div><div id="ds-td"></div>';
  veDSTheoDoi();
}
function boDau(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase(); }
function nguoi(r) { return '<div class="ai">' + hinhTen(r.nhanVien) + '<div><strong>' + h(r.nhanVien) + '</strong><span class="phu">' + h(r.sieuThi) + '</span></div></div>'; }
function veDSTheoDoi() {
  var tat = locChung(true), ds = locChung();
  $('#dem-tt').innerHTML = [CHO, DUYET, TUCHOI].map(function (t) {
    return '<button type="button" data-tt="' + t + '" aria-pressed="' + (locTD.trangThai === t) + '"><b>' + tat.filter(function (r) { return r.trangThai === t; }).length + '</b><span>' + t + '</span></button>';
  }).join('');
  $('#ds-td').innerHTML = ds.length ? '<ul class="ds">' + ds.map(function (r) {
    return '<li>' + nguoi(r) + '<div class="gi">' + nhanLoai(r.loai) + '<span>' + noiDung(r) + '</span>' +
      (r.canhBao ? '<span class="chu-do">' + h(r.canhBao) + '</span>' : '') + (r.phanHoi ? '<span class="phan-hoi">Quản lý: ' + h(r.phanHoi) + '</span>' : '') + '</div><div class="ra">' + nhanTT(r.trangThai) + '<span class="phu">' + h(r.ma) + '<br>Gửi ' + gioGui(r) + '</span></div></li>';
  }).join('') + '</ul>' : '<p class="rong">' + (D.yeuCau.length ? 'Không có yêu cầu nào khớp bộ lọc. Chọn “Tất cả” để xem rộng hơn.' : 'Chưa có yêu cầu nào. Gửi yêu cầu đầu tiên ở mục Gửi yêu cầu.') + '</p>';
}
function gioGui(r) { return r.guiLuc ? r.guiLuc.slice(11) + ' ngày ' + dm(r.guiLuc) : ''; }

/* ---------- Mục 4: Quản lý ---------- */
function veQuanLy() {
  var v = $('#v-quanly');
  if (!token) {
    v.innerHTML = '<form class="dang-nhap" id="f-pin"><h2>Dành cho quản lý</h2><p class="phu">Nhập mã PIN để duyệt yêu cầu và sửa danh sách nhân viên.</p><label class="nho" for="pin">Mã PIN 6 số</label><input id="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6"><p class="loi" id="loi-pin" hidden></p><button class="nut chinh">Mở mục quản lý</button></form>';
    return;
  }
  if (!QL) { v.innerHTML = khongDuLieu(); return; }
  var dem = {}, tong = 0; QL.sieuThi.forEach(function (s) { dem[s] = 0; });
  QL.yeuCau.forEach(function (r) { if (r.trangThai === CHO) { tong++; dem[r.sieuThi]++; } });
  v.innerHTML = '<div class="muc-dau"><h2>' + (tong ? tong + ' yêu cầu đang chờ xử lý' : 'Không còn yêu cầu nào chờ xử lý') + '</h2><button type="button" class="nut nho-gon" data-viec="thoat">Thoát quản lý</button></div>' +
    nhom('mucQL', [{ v: 'yeucau', t: 'Duyệt yêu cầu' }, { v: 'nhanvien', t: 'Nhân viên và mã PIN' }], mucQL, 'gach-chan') + (mucQL === 'nhanvien' ? veNhanVien() : veDuyet(dem));
}
function veDuyet(dem) {
  var ds = QL.yeuCau.filter(function (r) { return (!locQL.sieuThi || r.sieuThi === locQL.sieuThi) && (!locQL.trangThai || r.trangThai === locQL.trangThai); });
  if (locQL.trangThai === CHO) ds.reverse(); // chờ lâu nhất lên đầu
  return '<div class="loc-ql">' + nhom('qlSieuThi', [{ v: '*', t: 'Cả cụm' }].concat(QL.sieuThi.map(function (s) { return { v: s, t: s + (dem[s] ? ' (' + dem[s] + ')' : '') }; })), locQL.sieuThi || '*', 'lien') +
    nhom('qlTrangThai', [CHO, DUYET, TUCHOI, { v: '*', t: 'Tất cả' }], locQL.trangThai || '*', 'lien') + '</div>' +
    (ds.length ? '<ul class="ds ds-ql">' + ds.map(function (r) {
      var ph = nhapPhanHoi[r.ma] !== undefined ? nhapPhanHoi[r.ma] : r.phanHoi || '';
      return '<li data-ma="' + h(r.ma) + '">' + nguoi(r) + '<div class="gi">' + nhanLoai(r.loai) + '<span>' + noiDung(r) + '</span>' +
        (r.lyDo ? '<span class="ly-do">' + h(r.lyDo) + '</span>' : '') + (r.canhBao ? '<span class="chu-do">' + h(r.canhBao) + '</span>' : '') + '<span class="phu">' + h(r.ma) + ', gửi ' + gioGui(r) + '</span></div>' +
        '<div class="xu-ly">' + (r.trangThai === CHO
          ? '<input type="text" data-ph="' + h(r.ma) + '" maxlength="500" placeholder="Phản hồi (nếu cần)" aria-label="Phản hồi cho ' + h(r.nhanVien) + '" value="' + h(ph) + '"><div class="hang-nut"><button type="button" class="nut duyet" data-xl="' + DUYET + '">Duyệt</button><button type="button" class="nut tuchoi" data-xl="' + TUCHOI + '">Từ chối</button></div>'
          : nhanTT(r.trangThai) + (r.phanHoi ? '<span class="phan-hoi">' + h(r.phanHoi) + '</span>' : '') + '<button type="button" class="nut-chu" data-xl="' + CHO + '">Xử lý lại</button>') + '</div></li>';
    }).join('') + '</ul>' : '<p class="rong">Không có yêu cầu nào ở mục này.</p>');
}
function veNhanVien() {
  return '<div class="nv">' + QL.sieuThi.map(function (s) {
    return '<section><h3>' + h(s) + ' <span>' + QL.nhanVien[s].length + ' người</span></h3><ul>' + QL.nhanVien[s].map(function (t) {
      return '<li>' + hinhTen(t) + '<span>' + h(t) + '</span><button type="button" class="nut-chu" data-xoa="' + h(t) + '" data-st="' + h(s) + '" aria-label="Xóa ' + h(t) + '">Xóa</button></li>';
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
  }).then(function () { $('#v-quanly').inert = false; ve(); });
}

/* ---------- Khung chung ---------- */
var henBao;
function bao(m, xau) {
  var t = $('#thong-bao');
  t.textContent = m; t.className = 'thong-bao hien' + (xau ? ' xau' : '');
  clearTimeout(henBao); henBao = setTimeout(function () { t.className = 'thong-bao'; }, xau ? 6000 : 3000);
}
function ve() {
  var n = D ? D.yeuCau.filter(function (r) { return r.trangThai === CHO; }).length : 0;
  $('#dem-cho').textContent = n || ''; $('#dem-cho').hidden = !n;
  ({ gui: veGui, lich: veLich, theodoi: veTheoDoi, quanly: veQuanLy })[the]();
}
function moThe(t) {
  the = t;
  $$('.the button').forEach(function (b) { b.getAttribute('data-the') === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  ['gui', 'lich', 'theodoi', 'quanly'].forEach(function (x) { $('#v-' + x).hidden = x !== t; });
  if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t);
  ve();
  if (t === 'quanly' && token) taiQL().then(function () { if (the === 'quanly') veQuanLy(); });
}
function dongHo() {
  var n = homNay(), g = new Date(Date.now() + lechGio + 7 * 36e5).toISOString().slice(11, 16);
  $('#dong-ho').innerHTML = '<b>' + g + '</b><span>' + ngayDu(n) + '</span>';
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
    if (k === 'lichST') { lichST = v; return veLich(); }
    if (k === 'mucQL') { mucQL = v; return veQuanLy(); }
    if (Array.isArray(F[k])) { var i = F[k].indexOf(v); i < 0 ? F[k].push(v) : F[k].splice(i, 1); F[k].sort(); }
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
    if (k === 'loai' && F.nhanVien && matchMedia('(max-width: 999px)').matches) $('#chi-tiet').scrollIntoView({ block: 'start' });
    return;
  }
  if (a('data-full')) {
    var fk = a('data-full');
    F[fk] = F[fk].length === D.ca.length ? [] : D.ca.slice();
    F.ma = ''; delete F.loi[fk]; delete F.loi.chung;
    return veGiuCho('[data-full="' + fk + '"]');
  }
  if (a('data-tt')) { locTD.trangThai = locTD.trangThai === a('data-tt') ? '' : a('data-tt'); return veTheoDoi(); }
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
    if ($('#phieu')) $('#phieu').innerHTML = vePhieu();
  }
  if (t.getAttribute('data-ph')) nhapPhanHoi[t.getAttribute('data-ph')] = t.value;
  var l = t.getAttribute('data-loc');
  if (l) { locTD[l.slice(3)] = t.value; if (t.tagName === 'SELECT') veTheoDoi(); else veDSTheoDoi(); }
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
window.addEventListener('hashchange', function () { var t = location.hash.slice(1); if (/^(gui|lich|theodoi|quanly)$/.test(t) && t !== the) moThe(t); });
document.addEventListener('visibilitychange', lamMoiNgam);

$('#xem-thu').hidden = !demo;
moThe((location.hash.match(/^#(gui|lich|theodoi|quanly)$/) || [])[1] || 'gui');
dongHo();
setInterval(dongHo, 20000);
setInterval(lamMoiNgam, 90000);
tai().then(function () { dongHo(); if (!dangGo()) ve(); });
})();
