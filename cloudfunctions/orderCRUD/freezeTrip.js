/**
 * 把「我的行程」冻成订单上的一份副本。纯函数，供 orderCRUD 与单测使用。
 * 之后源行程被删，订单仍留着行程正文和内部报价快照。
 * 财务读取走 financeOfOrder：有冻结快照就读快照，不再读被清零的 pricing / costs。
 */

function num(v) { const n = Number(v); return isNaN(n) ? 0 : n; }

function isRealSnapshot(q) {
  if (!q || typeof q !== 'object' || Array.isArray(q)) return false;
  return Array.isArray(q.breakdown) && q.breakdown.length > 0;
}

function clone(v) {
  if (v == null) return v;
  return JSON.parse(JSON.stringify(v));
}

function first() {
  for (let i = 0; i < arguments.length; i++) {
    const v = arguments[i];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return arguments.length ? arguments[arguments.length - 1] : '';
}

/* dbTrip 优先（云端已存的快照），没有再用客户端随导入带上的 trip。 */
function buildImportedTrip(dbTrip, client, meta) {
  const db = (dbTrip && typeof dbTrip === 'object') ? dbTrip : {};
  const c = (client && typeof client === 'object') ? client : {};
  const m = meta || {};
  const quote = (isRealSnapshot(db.quote) && clone(db.quote)) || (isRealSnapshot(c.quote) && clone(c.quote)) || null;
  const dbPlans = Array.isArray(db.plans) ? db.plans : [];
  const clientPlans = Array.isArray(c.plans) ? c.plans : [];
  const plans = dbPlans.length ? clone(dbPlans) : clone(clientPlans);
  const daySummaries = Array.isArray(m.days) ? m.days : [];
  const frozen = {
    tripId: String(m.tripId || db.id || c.id || ''),
    title: String(m.title || db.title || c.title || ''),
    date: first(db.date, c.date, ''),
    days: first(db.days, c.days, daySummaries.length || 0),
    adults: db.adults != null ? db.adults : (c.adults != null ? c.adults : ''),
    children: db.children != null ? db.children : (c.children != null ? c.children : ''),
    guestName: first(db.guestName, c.guestName, ''),
    guestAdultPrice: num(db.guestAdultPrice != null ? db.guestAdultPrice : c.guestAdultPrice),
    guestChildPrice: num(db.guestChildPrice != null ? db.guestChildPrice : c.guestChildPrice),
    guestQuote: num(db.guestQuote != null ? db.guestQuote : c.guestQuote),
    cover: first(db.cover, c.cover, ''),
    audience: first(db.audience, c.audience, ''),
    pace: first(db.pace, c.pace, ''),
    clauses: db.clauses || c.clauses || null,
    carId: first(db.carId, c.carId, ''),
    carPackageSelections: Array.isArray(db.carPackageSelections) ? clone(db.carPackageSelections) : (Array.isArray(c.carPackageSelections) ? clone(c.carPackageSelections) : []),
    carCostOverride: db.carCostOverride != null ? db.carCostOverride : (c.carCostOverride || ''),
    plans: plans || [],
    daySummaries,
    frozenAt: m.now || Date.now()
  };
  if (db.carUseCustom !== undefined || Array.isArray(db.carUseOffsets)) {
    frozen.carUseCustom = db.carUseCustom;
    frozen.carUseOffsets = db.carUseOffsets;
  } else if (c.carUseCustom !== undefined || Array.isArray(c.carUseOffsets)) {
    frozen.carUseCustom = c.carUseCustom;
    frozen.carUseOffsets = c.carUseOffsets;
  }
  if (quote) frozen.quote = quote;
  return frozen;
}

function lineAmount(it) {
  if (!it || typeof it !== 'object') return 0;
  const raw = it.price != null ? it.price : it.unit;
  const unit = num(String(raw == null ? '' : raw).replace(/[^\d.]/g, ''));
  if (!(unit > 0)) return 0;
  const qty = (it.qty == null || it.qty === '') ? 1 : Math.max(1, parseInt(it.qty, 10) || 1);
  return Math.round(unit * qty * 100) / 100;
}

/* 没有完整 breakdown 时，只加总冻结里已经写明的金额。不把酒店标价、门票文本或人数换算成成本。 */
function scanMapped(snap) {
  let packageSum = 0;
  let carPackage = 0;
  let hotel = 0;
  const plans = Array.isArray(snap && snap.plans) ? snap.plans : [];
  plans.forEach(p => {
    const selected = [];
    (Array.isArray(p && p.packageSelections) ? p.packageSelections : []).forEach(g => {
      (g && g.items || []).forEach(it => selected.push(it));
    });
    const rows = selected.length ? selected : [];
    if (!rows.length) {
      (p && p.scenicSnaps || []).forEach(s => {
        (s && s.packages || []).forEach(it => rows.push(it));
      });
    }
    rows.forEach(it => { packageSum += lineAmount(it); });
    (p && p.hotelSnaps || []).forEach(h => {
      if (!h || h.nightPrice == null || h.nightPrice === '') return;
      hotel += lineAmount({ price: h.nightPrice, qty: h.qty || h.roomQty || 1 });
    });
  });
  (Array.isArray(snap && snap.carPackageSelections) ? snap.carPackageSelections : []).forEach(g => {
    (g && g.items || []).forEach(it => { carPackage += lineAmount(it); });
  });
  return {
    package: Math.round(packageSum * 100) / 100,
    carPackage: Math.round(carPackage * 100) / 100,
    hotel: Math.round(hotel * 100) / 100
  };
}

function round2(n) { return Math.round(num(n) * 100) / 100; }

function fromParts(guest, hotel, ticket, pkg, car, carPackage, status) {
  const cost = round2(hotel + ticket + pkg + car);
  return {
    frozen: true,
    quote: guest,
    cost,
    profit: round2(guest - cost),
    est: round2(guest - cost),
    hotel, ticket, package: pkg, car, carPackage,
    guestQuote: guest,
    total: cost,
    status: status || '',
    guide: 0,
    meal: 0,
    misc: 0
  };
}

/* 财务区要显示的金额。
 * 有逐项 breakdown 时沿用快照合计。
 * 只有冻结行程、没有完整核算时，成交价用对客总价，成本只填冻结里已经写明的套餐价、接送机和房费。
 * 没有冻结副本时仍读原来的 pricing / costs。 */
function financeOfOrder(order) {
  const snap = order && order.itinerary && order.itinerary.importedTrip;
  const q = snap && snap.quote;
  if (snap && isRealSnapshot(q)) {
    const guest = num(snap.guestQuote);
    return fromParts(guest, num(q.hotel), num(q.ticket), num(q.package), num(q.car), num(q.carPackage), q.status);
  }
  if (snap) {
    const scanned = scanMapped(snap);
    const guest = num(snap.guestQuote);
    const hotel = (q && num(q.hotel) > 0) ? num(q.hotel) : scanned.hotel;
    const ticket = (q && num(q.ticket) > 0) ? num(q.ticket) : 0;
    const pkg = (q && num(q.package) > 0) ? num(q.package) : scanned.package;
    const carPackage = (q && num(q.carPackage) > 0) ? num(q.carPackage) : scanned.carPackage;
    let car = (q && num(q.car) > 0) ? num(q.car) : 0;
    if (!(car > 0)) car = (num(snap.carCostOverride) > 0 ? num(snap.carCostOverride) : 0) + carPackage;
    return fromParts(guest, hotel, ticket, pkg, car, carPackage, q && q.status);
  }
  const pricing = (order && order.pricing) || {};
  const costs = (order && order.costs) || {};
  const actual = num(pricing.actualProfit);
  const estRaw = pricing.estProfit;
  return {
    frozen: false,
    quote: num(pricing.quote),
    cost: num(order && order.totalCost),
    profit: actual,
    est: (estRaw === null || estRaw === undefined || estRaw === '') ? actual : num(estRaw),
    hotel: num(costs.hotel),
    ticket: num(costs.ticket),
    package: 0,
    car: num(costs.car),
    carPackage: 0,
    guestQuote: num(pricing.quote),
    total: num(order && order.totalCost),
    status: '',
    guide: num(costs.guide),
    meal: num(costs.meal),
    misc: num(costs.misc)
  };
}

module.exports = { isRealSnapshot, buildImportedTrip, financeOfOrder, scanMapped };
