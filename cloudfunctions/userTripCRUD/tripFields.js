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

/* 分享读取：去掉内部金额和员工备注，保留计费日、车辆说明和套票名称。 */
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
  return d;
}

module.exports = { packStoredCarUse, packCarPackages, packCarSnap, publicCarPackages, toPublicTrip, CAR_OFFSET_MAX };
