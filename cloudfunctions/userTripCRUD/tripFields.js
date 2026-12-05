/**
 * 行程计费日的存取。纯函数，供 userTripCRUD 与单测使用。
 * 不存金额。carUseCustom=false 表示跟行程每一天（旧数据）。
 * 空数组表示明确 0 天，不能写成「没这个字段」。
 */
const CAR_OFFSET_MAX = 45;

function packStoredCarUse(d) {
  if (!d || typeof d !== 'object') return null;
  const has = d.carUseCustom !== undefined || Array.isArray(d.carUseOffsets);
  if (!has) return null;
  const custom = d.carUseCustom === true || d.carUseCustom === 'true' || d.carUseCustom === 1
    || (d.carUseCustom === undefined && Array.isArray(d.carUseOffsets));
  if (!custom) return { carUseCustom: false, carUseOffsets: null };
  const seen = {};
  const offsets = [];
  (Array.isArray(d.carUseOffsets) ? d.carUseOffsets : []).forEach(x => {
    const n = parseInt(x, 10);
    if (isNaN(n) || n < 0 || n > CAR_OFFSET_MAX || seen[n]) return;
    seen[n] = 1;
    offsets.push(n);
  });
  offsets.sort((a, b) => a - b);
  return { carUseCustom: true, carUseOffsets: offsets };
}

/* 车套票勾选。保留名称和定制端已写入的价格字符串，供再次编辑核算。不是数组则不写，避免空值覆盖。 */
function packCarPackages(raw) {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter(g => g && g.vehicleId).slice(0, 20).map(g => ({
    vehicleId: String(g.vehicleId).slice(0, 64),
    items: (Array.isArray(g.items) ? g.items : []).filter(it => it && (it.id || it.name)).slice(0, 30).map(it => ({
      id: String(it.id || '').slice(0, 64),
      name: String(it.name || '').slice(0, 40),
      price: it.price == null ? '' : String(it.price).slice(0, 24)
    }))
  }));
}

/* 给已保存行程展示的车辆快照。只有名称和说明，不带套票价格。 */
function packCarSnap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !raw.id) return undefined;
  const packages = (Array.isArray(raw.packages) ? raw.packages : []).filter(p => p && String(p.name || '').trim()).slice(0, 30).map(p => ({
    id: String(p.id || '').slice(0, 64),
    name: String(p.name).trim().slice(0, 40)
  }));
  return {
    id: String(raw.id).slice(0, 64),
    name: String(raw.name || '').trim().slice(0, 40),
    image: String(raw.image || '').trim().slice(0, 2000),
    intro: String(raw.intro || '').trim().slice(0, 2000),
    caption: String(raw.caption || '').trim().slice(0, 2000),
    regionLevel1: String(raw.regionLevel1 || '').trim().slice(0, 24),
    category: String(raw.category || '').trim().slice(0, 24),
    lineType: String(raw.lineType || '').trim().slice(0, 24),
    seats: String(raw.seats == null ? '' : raw.seats).trim().slice(0, 8),
    packageIntro: String(raw.packageIntro || '').trim().slice(0, 2000),
    packages
  };
}

function publicCarPackages(raw) {
  const packed = packCarPackages(raw);
  if (!packed) return undefined;
  return packed.map(g => ({
    vehicleId: g.vehicleId,
    items: g.items.map(it => ({ id: it.id, name: it.name }))
  }));
}

/*
 * 对客三价协议，与 utils/quote.js 的 packGuestPrices 一致。
 * 显式 0 要留下。缺字段、空字符串、null、非数字都不写成 0。
 * 不把总价抄进成人价或儿童价，也不按人数重算。
 * 调用方更新文档时不要补上这三个字段的 0：云数据库 update 会留下没写到的字段。
 */
function guestPriceOrNull(v) {
  if (v == null || typeof v === 'boolean') return null;
  const s = typeof v === 'number' ? String(v) : String(v).trim();
  if (!s || !/^\d+(\.\d*)?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

function packGuestPrices(src) {
  const s = (src && typeof src === 'object' && !Array.isArray(src)) ? src : {};
  const one = (key) => (Object.prototype.hasOwnProperty.call(s, key) ? guestPriceOrNull(s[key]) : null);
  const out = {};
  const adult = one('guestAdultPrice');
  const child = one('guestChildPrice');
  const total = one('guestQuote');
  if (adult != null) out.guestAdultPrice = adult;
  if (child != null) out.guestChildPrice = child;
  if (total != null) out.guestQuote = total;
  return out;
}

function writeGuestPrices(d) {
  const packed = packGuestPrices(d);
  delete d.guestAdultPrice;
  delete d.guestChildPrice;
  delete d.guestQuote;
  Object.assign(d, packed);
  return d;
}

/* 分享读取：去掉内部金额和员工备注，保留计费日、车辆说明、套票名称和对客三价。 */
function toPublicTrip(doc) {
  const d = Object.assign({}, doc || {});
  delete d._id;
  delete d._openid;
  delete d.openid;
  delete d.quote;
  delete d.internalQuote;
  delete d.staffRemark;
  delete d.carCostOverride;
  const snap = packCarSnap(d.carSnap);
  if (snap) d.carSnap = snap;
  else delete d.carSnap;
  const pkgs = publicCarPackages(d.carPackageSelections);
  if (pkgs) d.carPackageSelections = pkgs;
  else delete d.carPackageSelections;
  return writeGuestPrices(d);
}

/* 同一业务 id 有多条时，最早创建的那条才是分享链接指向的原件。 */
function pickOriginal(rows) {
  const list = (rows || []).filter(r => r && typeof r === 'object');
  if (!list.length) return null;
  return list.slice().sort((a, b) => {
    const ta = Number(a.createTime) || Number(a.savedAt) || 0;
    const tb = Number(b.createTime) || Number(b.savedAt) || 0;
    if (ta !== tb) return ta - tb;
    return String(a._id || '').localeCompare(String(b._id || ''));
  })[0];
}

/* 只能更新自己的行程。别人的 id 直接拒绝，不再另存一条同 id 记录。 */
function saveDecision(rows, openid) {
  const list = rows || [];
  const mine = list.filter(r => r && r.openid && r.openid === openid);
  if (mine.length) return { op: 'update', row: pickOriginal(mine) };
  if (list.length) return { op: 'reject' };
  return { op: 'create', row: null };
}

function copyTitle(title) {
  const base = String(title || '').trim() || '我的专属行程';
  return (base + ' 副本').slice(0, 60);
}

/* 独立副本：新 id、新主人。客人复制时去掉内部金额和员工备注，原件字段原样保留（含 dayTitle）。 */
function buildCopy(src, opt) {
  const now = opt.now || Date.now();
  const base = opt.asOwner ? Object.assign({}, src || {}) : toPublicTrip(src || {});
  const d = JSON.parse(JSON.stringify(base));
  delete d._id;
  delete d._openid;
  delete d.mine;
  d.openid = opt.openid;
  d.id = opt.newId;
  d.title = copyTitle(d.title);
  d.createTime = now;
  d.updatedAt = now;
  d.status = '';
  return writeGuestPrices(d);
}

module.exports = {
  packStoredCarUse, packCarPackages, packCarSnap, publicCarPackages, toPublicTrip, CAR_OFFSET_MAX,
  pickOriginal, saveDecision, copyTitle, buildCopy, packGuestPrices, writeGuestPrices
};
