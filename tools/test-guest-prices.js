/**
 * 对客三价回归：缺单价不能当成每人价，显式 0 不能当成缺字段，坏本地缓存不能盖过云端三价。
 * 运行：node tools/test-guest-prices.js
 * 不连接云开发，不改数据库。
 */
const fs = require('fs');
const path = require('path');
const quote = require('../utils/quote.js');
const api = require('../utils/api.js');
const fields = require('../cloudfunctions/userTripCRUD/tripFields.js');

let pass = 0, fail = 0;
function eq(actual, expected, label) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { pass++; console.log('  ok  ' + label); }
  else { fail++; console.log('  FAIL ' + label + '\n       expected ' + JSON.stringify(expected) + '\n       actual   ' + JSON.stringify(actual)); }
}
function ok(cond, label) {
  if (cond) { pass++; console.log('  ok  ' + label); }
  else { fail++; console.log('  FAIL ' + label); }
}

const echoCloud = {
  id: 'trip1796264453827',
  guestAdultPrice: 5280,
  guestChildPrice: 0,
  guestQuote: 10560,
  plans: [{ dayTitle: '云端日标题', note: '云端备注' }],
  carSnap: { id: 'cloud-car', name: '云端车' }
};

function pricesOf(src) { return quote.readGuestPrices(src); }

console.log('== 显式 0 和缺字段不是一回事 ==');
eq(pricesOf({ guestChildPrice: 0 }).child, 0, '儿童价 0 仍是 0');
eq(pricesOf({ guestChildPrice: '0' }).child, 0, '字符串 0 仍是 0');
eq(pricesOf({}).child, null, '没有儿童价字段是缺字段');
eq(pricesOf({ guestChildPrice: '' }).child, null, '空字符串不是 0');
eq(pricesOf({ guestChildPrice: null }).child, null, 'null 不是 0');
eq(quote.packGuestPrices({ guestChildPrice: 0 }), { guestChildPrice: 0 }, '保存显式 0');
eq(quote.packGuestPrices({ guestChildPrice: '' }), {}, '空字符串不写回');
eq(quote.sameGuestPrices({ guestChildPrice: 0 }, {}), false, '0 和缺字段不相等');
eq(quote.packGuestPrices({ guestAdultPrice: 0, guestChildPrice: 0, guestQuote: 0 }), {
  guestAdultPrice: 0, guestChildPrice: 0, guestQuote: 0
}, '三条显式 0 都留下');

console.log('== Echo：5280 / 0 / 10560，2 成人 0 儿童，不能变成 10560/10560/21120 ==');
const echo = { guestAdultPrice: 5280, guestChildPrice: 0, guestQuote: 10560 };
const echoView = quote.guestPriceView(echo, 2, 0);
eq(pricesOf(echo), { adult: 5280, child: 0, total: 10560 }, '三价原样读出');
eq(echoView.guestAdultPrice, '5280', '成人单价仍是 5280');
eq(echoView.guestChildPrice, '0', '儿童单价仍是 0');
eq(echoView.guestQuote, '10560', '总价仍是 10560');
eq(echoView.guestTotalText, '¥10560', '总价文案是 10560');
eq(echoView.guestQuoteText, '成人¥5280 · 儿童¥0', '单价文案带上显式 0');
eq(echoView.listText, '成人¥5280 · 儿童¥0 · 总¥10560', '列表同时看到三价');
ok(echoView.guestTotalNote.indexOf('10560') < 0, '人数明细不把总价当成单价');
ok(echoView.listText.indexOf('21120') < 0, '不按 2 个成人乘出 21120');
eq(quote.packGuestPrices(echo), echo, '保存仍是 5280/0/10560');

console.log('== 0/0/8200 不能变成 8200/8200/24600 ==');
const zeros = { guestAdultPrice: 0, guestChildPrice: 0, guestQuote: 8200 };
const zeroView = quote.guestPriceView(zeros, 2, 1);
eq(pricesOf(zeros), { adult: 0, child: 0, total: 8200 }, '0/0/8200 原样');
eq(zeroView.guestTotalText, '¥8200', '总价保持 8200');
ok(zeroView.listText.indexOf('24600') < 0, '不按人数乘出 24600');
ok(zeroView.guestQuoteText.indexOf('8200') < 0, '8200 不写进单价');
eq(quote.packGuestPrices(zeros), zeros, '保存仍是 0/0/8200');

console.log('== 只有总价：只显示总价，不编单价，不写回 ==');
const totalOnly = { guestQuote: 10560, plans: [{ dayTitle: '中央大街' }] };
const totalView = quote.guestPriceView(totalOnly, 2, 0);
eq(pricesOf(totalOnly), { adult: null, child: null, total: 10560 }, '缺的单价保持缺失');
eq(totalView.guestAdultPrice, '', '成人输入留空');
eq(totalView.guestChildPrice, '', '儿童输入留空');
eq(totalView.guestQuoteText, '', '不编成人/儿童文案');
eq(totalView.guestTotalNote, '', '不按人数写明细');
eq(totalView.listText, '总¥10560', '列表只显示总价');
ok(totalView.listText.indexOf('/人') < 0, '不把总价说成每人价');
ok(JSON.stringify(totalView).indexOf('21120') < 0, '只有总价时不乘出 21120');
const writeBack = quote.packGuestPrices({
  guestAdultPrice: totalView.guestAdultPrice,
  guestChildPrice: totalView.guestChildPrice,
  guestQuote: totalView.guestQuote
});
eq(writeBack, { guestQuote: 10560 }, '写回只有总价');
const oldCombo = quote.guestPriceView({ guestQuote: 5580 }, 2, 0);
eq(oldCombo.total, 5580, '旧的只有总价 5580 仍是总价');
eq(oldCombo.adult, null, '5580 不拆成成人单价');
ok(JSON.stringify(oldCombo).indexOf('11160') < 0, '5580 不乘成 11160');
const legacy = quote.guestTotalView(10560, 2, 0);
eq(legacy.total, 10560, '单个数字是总价');
eq(legacy.adultPrice, null, '单个数字不填进成人价');
ok(JSON.stringify(legacy).indexOf('21120') < 0 && legacy.text.indexOf('/人') < 0, '不再按每人价乘人数');

console.log('== 坏本地缓存遇到云端完整三价要改过来，别的字段不动 ==');
const wrongLocal = {
  id: 'trip1796264453827',
  title: 'Echo的哈尔滨行程',
  guestAdultPrice: 10560,
  guestChildPrice: 10560,
  guestQuote: 21120,
  plans: [{ dayTitle: '中央大街', note: '本地备注' }],
  carSnap: { id: 'vmw45pwm7v0ez', name: '哈尔滨·城市SUV·长线' }
};
const fixed = quote.mergeGuestPrices(wrongLocal, echoCloud);
ok(fixed.changed, '错误单价会被云端三价替换');
eq(pricesOf(fixed.trip), { adult: 5280, child: 0, total: 10560 }, '校正后是 5280/0/10560');
eq(fixed.trip.plans[0].dayTitle, '中央大街', '不改本地 dayTitle');
eq(fixed.trip.plans[0].note, '本地备注', '不改本地备注');
eq(fixed.trip.carSnap.name, '哈尔滨·城市SUV·长线', '不改本地车辆');
eq(fixed.trip.plans[0].dayTitle === echoCloud.plans[0].dayTitle, false, '不用云端行程正文覆盖本地');
const thinLocal = {
  id: 'trip1796264453827',
  guestQuote: 10560,
  plans: [{ dayTitle: '中央大街' }],
  carSnap: { name: '哈尔滨·城市SUV·长线' }
};
const filled = quote.mergeGuestPrices(thinLocal, echoCloud);
eq(pricesOf(filled.trip), { adult: 5280, child: 0, total: 10560 }, '本地缺单价时用云端三价');
eq(filled.trip.plans[0].dayTitle, '中央大街', '补单价时留下 dayTitle');
const goodLocal = {
  guestAdultPrice: 5280,
  guestChildPrice: 0,
  guestQuote: 10560,
  plans: [{ dayTitle: '中央大街' }]
};
const kept = quote.mergeGuestPrices(goodLocal, { guestQuote: 10560 });
ok(!kept.changed, '云端只有总价时不覆盖已有三价');
eq(pricesOf(kept.trip), { adult: 5280, child: 0, total: 10560 }, '不完整云端不能把单价清掉');
const onlyTotal = quote.mergeGuestPrices({ title: '只有标题' }, { guestQuote: 10560 });
eq(pricesOf(onlyTotal.trip), { adult: null, child: null, total: 10560 }, '云端没给单价就不编');
eq(onlyTotal.trip.title, '只有标题', '补总价时不丢标题');

console.log('== 我的行程映射和分享读取 ==');
const mapped = api.mapMyTrip({
  id: 'trip1796264453827',
  title: 'Echo的哈尔滨行程',
  days: 6,
  adults: 2,
  children: 0,
  guestAdultPrice: 5280,
  guestChildPrice: 0,
  guestQuote: 10560,
  carSnap: { id: 'vmw45pwm7v0ez', name: '哈尔滨·城市SUV·长线' },
  plans: [{ dayTitle: '中央大街', note: '看江', scenicIds: ['s1'] }]
});
eq(mapped.guestAdultPrice, 5280, 'myTrips 保留成人价');
eq(mapped.guestChildPrice, 0, 'myTrips 保留儿童价 0');
eq(mapped.guestQuote, 10560, 'myTrips 保留总价');
eq(mapped.plans[0].dayTitle, '中央大街', 'myTrips 保留 dayTitle');
eq(mapped.carSnap.name, '哈尔滨·城市SUV·长线', 'myTrips 保留车辆');
const mappedTotal = api.mapMyTrip({ id: 't2', guestQuote: 8200, days: 3 });
eq(mappedTotal.guestAdultPrice, undefined, 'myTrips 不为只有总价的行程编成人价');
eq(mappedTotal.guestChildPrice, undefined, 'myTrips 不为只有总价的行程编儿童价');
eq(mappedTotal.guestQuote, 8200, 'myTrips 留下总价');
const mappedZero = api.mapMyTrip({ id: 't3', guestAdultPrice: 0, guestChildPrice: 0, guestQuote: 8200 });
eq(pricesOf(mappedZero), { adult: 0, child: 0, total: 8200 }, 'myTrips 不把 0/0/8200 收成只有总价');
const pub = api.normalizePublicTrip({
  id: 'trip1796264453827',
  guestAdultPrice: 5280,
  guestChildPrice: 0,
  guestQuote: 10560,
  quote: { hotel: 1, total: 9 },
  carCostOverride: '888',
  plans: [{ dayTitle: '中央大街' }],
  carSnap: { id: 'vmw45pwm7v0ez', name: '哈尔滨·城市SUV·长线' },
  mine: true
});
eq(pricesOf(pub), { adult: 5280, child: 0, total: 10560 }, 'getPublic 保留三价');
eq(pub.quote, undefined, 'getPublic 仍去掉内部报价');
eq(pub.carCostOverride, undefined, 'getPublic 仍去掉手填车费');
eq(pub.plans[0].dayTitle, '中央大街', 'getPublic 保留 dayTitle');
eq(pub.carSnap.name, '哈尔滨·城市SUV·长线', 'getPublic 保留车辆');
eq(pub.mine, true, 'getPublic 仍标记主人');
const pubTotal = api.normalizePublicTrip({ id: 't4', guestQuote: 10560 });
eq(pricesOf(pubTotal), { adult: null, child: null, total: 10560 }, 'getPublic 只有总价时不编单价');

console.log('== 云函数保存协议和复制 ==');
const samples = [
  {},
  { guestQuote: 10560 },
  { guestAdultPrice: 5280, guestChildPrice: 0, guestQuote: 10560 },
  { guestAdultPrice: 0, guestChildPrice: 0, guestQuote: 8200 },
  { guestAdultPrice: '', guestChildPrice: null, guestQuote: '10560' },
  { guestChildPrice: '0', guestAdultPrice: '5280', guestQuote: '10560' },
  { guestAdultPrice: '10560', guestChildPrice: '10560', guestQuote: '21120' },
  { title: 'x', plans: [{ dayTitle: '中央大街' }] },
  { guestAdultPrice: -1, guestQuote: 1 },
  { guestAdultPrice: 'abc', guestQuote: '' }
];
samples.forEach((sample, i) => {
  eq(fields.packGuestPrices(sample), quote.packGuestPrices(sample), '云函数和前端第 ' + (i + 1) + ' 条样例一致');
});
const echoDoc = {
  _id: 'db-echo',
  id: 'trip1796264453827',
  openid: 'owner',
  title: 'Echo的哈尔滨行程',
  createTime: 10,
  guestAdultPrice: 5280,
  guestChildPrice: 0,
  guestQuote: 10560,
  quote: { total: 9 },
  staffRemark: '内部',
  plans: [{ dayTitle: '中央大街', note: '看江' }],
  carSnap: { id: 'vmw45pwm7v0ez', name: '哈尔滨·城市SUV·长线', intro: '说明' }
};
const guestCopy = fields.buildCopy(echoDoc, { openid: 'guest', newId: 'trip-copy', now: 20, asOwner: false });
eq(pricesOf(guestCopy), { adult: 5280, child: 0, total: 10560 }, '客人副本保留三价');
eq(guestCopy.quote, undefined, '客人副本仍不带内部报价');
eq(guestCopy.plans[0].dayTitle, '中央大街', '客人副本保留 dayTitle');
eq(guestCopy.carSnap.name, '哈尔滨·城市SUV·长线', '客人副本保留车辆');
eq(pricesOf(echoDoc), { adult: 5280, child: 0, total: 10560 }, '复制不改原件价格');
const ownCopy = fields.buildCopy(echoDoc, { openid: 'owner', newId: 'trip-own', now: 30, asOwner: true });
eq(pricesOf(ownCopy), { adult: 5280, child: 0, total: 10560 }, '主人副本保留三价');
eq(ownCopy.quote.total, 9, '主人副本仍保留内部报价');
const totalDoc = { id: 't', openid: 'owner', title: '只有总价', createTime: 1, guestQuote: 8200, plans: [{ dayTitle: '日' }] };
const totalCopy = fields.buildCopy(totalDoc, { openid: 'guest', newId: 'c', now: 2, asOwner: false });
eq(pricesOf(totalCopy), { adult: null, child: null, total: 8200 }, '只有总价的副本不编单价');

console.log('== 本地缓存校正 ==');
const store = { myTrips: [Object.assign({}, thinLocal)] };
global.wx = {
  getStorageSync(key) { return store[key]; },
  setStorageSync(key, value) { store[key] = value; }
};
const tripCopy = require('../utils/trip-copy.js');
const synced = tripCopy.syncGuestPrices('trip1796264453827', echoCloud);
eq(pricesOf(synced), { adult: 5280, child: 0, total: 10560 }, '缓存被云端三价校正');
eq(store.myTrips[0].plans[0].dayTitle, '中央大街', '校正缓存不改 dayTitle');
eq(store.myTrips[0].carSnap.name, '哈尔滨·城市SUV·长线', '校正缓存不改车辆');
eq(pricesOf(store.myTrips[0]), { adult: 5280, child: 0, total: 10560 }, '写回的缓存就是校正后的三价');
const cloned = tripCopy.cloneLocalTrip(store.myTrips[0]);
eq(pricesOf(cloned), { adult: 5280, child: 0, total: 10560 }, '本地副本不重算三价');
ok(cloned.id !== 'trip1796264453827', '本地副本仍换新 id');

console.log('== 页面和云函数不再走旧的跳价写法 ==');
const root = path.join(__dirname, '..');
function src(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }
const preview = src('pages/custom-preview/custom-preview.js');
const custom = src('pages/custom/custom.js');
const mine = src('pages/my-trips/my-trips.js');
const crud = src('cloudfunctions/userTripCRUD/index.js');
const apiSrc = src('utils/api.js');
ok(preview.indexOf('hasSplitKeys') < 0 && custom.indexOf('hasSplitKeys') < 0, '预览和编辑不再判断缺单价后拆总价');
ok(preview.indexOf('拆成成人') < 0 && custom.indexOf('拆成成人') < 0, '不再把总价拆成成人和儿童同价');
ok(preview.indexOf('syncGuestPrices') > 0, '主人打开预览时校正本地缓存');
ok(preview.indexOf('packGuestPrices') > 0 && custom.indexOf('packGuestPrices') > 0, '保存使用三价协议');
ok(preview.indexOf('if (this.data.readOnly || !this.data.canEdit) return;') > 0, '分享只读仍不能进入修改');
ok(preview.indexOf('if (this.data.readOnly) return;') > 0, '分享只读仍不能写回保存');
ok(custom.indexOf('reconcileGuestPrices') > 0 && custom.indexOf('trip.mine !== true') > 0, '编辑页只在主人的云端三价上校正');
ok(mine.indexOf('mergeGuestPrices') > 0, '我的行程列表用云端三价校正');
ok(mine.indexOf('/人') < 0, '列表不再把总价显示成每人价');
ok(mine.indexOf('carryMissingCarUse') > 0 && mine.indexOf('staffRemark') > 0, '计费日和员工备注回填还在');
ok(apiSrc.indexOf('guestQuote: t.guestQuote || 0') < 0, 'myTrips 不再把总价单独留下并把缺字段收成 0');
ok(apiSrc.indexOf('packGuestPrices') > 0, 'myTrips 映射走三价协议');
ok(crud.indexOf('packGuestPrices') > 0, '云函数保存走三价协议');
ok(crud.indexOf('Number(d.guestAdultPrice) || 0') < 0, '保存不再把缺的成人价压成 0');
ok(crud.indexOf('Number(d.guestChildPrice) || 0') < 0, '保存不再把缺的儿童价压成 0');
ok(crud.indexOf('Number(d.guestQuote) || 0') < 0, '保存不再把缺的总价压成 0');
ok(crud.indexOf('dayTitle:') > 0, '保存白名单仍保留 dayTitle');
ok(crud.indexOf("msg: '不能修改他人的行程'") > 0, '仍拒绝覆盖他人行程');
ok(preview.indexOf('dayTitle: p.dayTitle || \'\'') > 0, '预览保存仍写 dayTitle');

console.log('\n通过 ' + pass + '，失败 ' + fail);
process.exit(fail ? 1 : 0);
