// Dữ liệu xem thử, chỉ dùng khi config.js chưa có đường link. Tải lại trang là mất.
window.taoDemo = function () {
  var ngay = function (n) { return new Date(Date.now() + 7 * 36e5 + n * 864e5).toISOString().slice(0, 10); };
  var nv = {
    'Cẩm Sơn': ['Bùi Thị Linh Thùy', 'Lê Thị Hiền', 'Phạm Thị Quỳnh', 'Nguyễn Văn Tuấn', 'Phạm Anh Quang', 'Nguyễn Văn Nam'],
    'Cẩm Thạch': ['Cao Thị Duyên', 'Bùi Ngọc Thanh', 'Đỗ Xuân Sơn'],
    'Thạch Quảng': ['Bùi Thị Ngà', 'Nguyễn Thị Thu Hà', 'Cao Đình Nam']
  };
  var yc = [
    { ma: 'NP-DEMO01', guiLuc: ngay(-1) + ' 08:12', sieuThi: 'Cẩm Sơn', nhanVien: 'Lê Thị Hiền', loai: 'Nghỉ phép', ngay: [ngay(3), ngay(4)], ca: [], lyDo: 'Về quê ăn cưới em họ', trangThai: 'Đã duyệt', phanHoi: 'Nhớ bàn giao quầy gia dụng', xuLyLuc: ngay(-1) + ' 10:30' },
    { ma: 'DC-DEMO02', guiLuc: ngay(0) + ' 07:40', sieuThi: 'Cẩm Thạch', nhanVien: 'Đỗ Xuân Sơn', loai: 'Đổi ca làm việc', ngay: [ngay(2)], ca: ['Ca 1', 'Ca 2'], doiVoi: 'Cao Thị Duyên', ngayDoi: ngay(2), caDoi: 'Ca 5, Ca 6', lyDo: 'Đưa con đi khám buổi sáng', trangThai: 'Chờ xử lý' },
    { ma: 'XC-DEMO03', guiLuc: ngay(0) + ' 08:05', sieuThi: 'Cẩm Sơn', nhanVien: 'Phạm Anh Quang', loai: 'Xác nhận công', ngay: [ngay(-1)], ca: ['Ca 3', 'Ca 4'], lyDo: 'Máy chấm công không nhận vân tay', trangThai: 'Chờ xử lý' }
  ];
  var TT = 'Từ chối';
  var goi = function () { return JSON.parse(JSON.stringify({ ok: true, phienBan: 3, now: Date.now(), sieuThi: Object.keys(nv), ca: ['Ca 1', 'Ca 2', 'Ca 3', 'Ca 4', 'Ca 5', 'Ca 6'], nhanVien: nv, yeuCau: yc.slice().reverse() })); };
  var hong = function (m) { return { ok: false, error: m }; };
  return function (p) {
    var r, i;
    if (p.action === 'taiDuLieu') { r = goi(); r.yeuCau.forEach(function (x) { x.coLyDo = !!x.lyDo; delete x.lyDo; }); return r; }
    if (p.action === 'quanLyTai') return goi();
    if (p.action === 'dangNhap') return p.pin === '123456' ? { ok: true, token: 'demo' } : hong('Mã PIN không đúng.');
    if (p.action === 'guiYeuCau') {
      var cb = [];
      if (p.ma.slice(0, 2) === 'NP') yc.forEach(function (x) {
        if (x.loai === 'Nghỉ phép' && x.sieuThi === p.sieuThi && x.trangThai !== TT) x.ngay.forEach(function (d) {
          if (p.ngay.indexOf(d) >= 0) cb.push('Trùng ngày nghỉ ' + d.split('-').reverse().join('/') + ' với ' + x.nhanVien + ' (' + x.trangThai.toLowerCase() + ')');
        });
      });
      yc.push({ ma: p.ma, guiLuc: new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 16).replace('T', ' '), sieuThi: p.sieuThi, nhanVien: p.nhanVien, loai: { NP: 'Nghỉ phép', XC: 'Xác nhận công', DC: 'Đổi ca làm việc', CM: 'Ca làm việc mong muốn' }[p.ma.slice(0, 2)], ngay: p.ngay, ca: p.ca || [], doiVoi: p.doiVoi, ngayDoi: p.ngayDoi, caDoi: [].concat(p.caDoi || []).join(', '), lyDo: p.lyDo, canhBao: cb.join('; '), trangThai: 'Chờ xử lý' });
      return { ok: true, ma: p.ma, canhBao: cb.join('; ') };
    }
    if (p.action === 'xuLy') { r = yc.filter(function (x) { return x.ma === p.ma; })[0]; r.trangThai = p.trangThai; r.phanHoi = p.phanHoi; return { ok: true }; }
    if (p.action === 'themNhanVien') { if (nv[p.sieuThi].indexOf(p.ten) >= 0) return hong(p.ten + ' đã có trong danh sách.'); nv[p.sieuThi].push(p.ten); return { ok: true }; }
    if (p.action === 'xoaNhanVien') { i = nv[p.sieuThi].indexOf(p.ten); if (i >= 0) nv[p.sieuThi].splice(i, 1); return { ok: true }; }
    return hong('Bản xem thử không đổi được mã PIN.');
  };
};
