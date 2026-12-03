/**
 * 分享只读与行程副本。运行：node tools/test-trip-copy.js
 * 不连接云开发。
 */
const fs = require('fs');
const path = require('path');
const fields = require('../cloudfunctions/userTripCRUD/tripFields.js');
const localCopy = require('../utils/trip-copy.js');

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

const original = {
  _id: 'db1',
  id: 'trip-sales',
  openid: 'sales',
  title: '张先生的呼伦贝尔行程',
  createTime: 100,
  updatedAt: 500,
  status: 'published',
  days: 2,
  quote: { hotel: 1, ticket: 2, total: 3 },
  internalQuote: { total: 9 },
  staffRemark: '内部备注',
  carCostOverride: '888',
  carUseCustom: true,
  carUseOffsets: [0, 1],
  carId: 'suv',
  carSnap: { id: 'suv', name: '城市SUV', intro: '说明' },
  carPackageSelections: [{ vehicleId: 'suv', items: [{ id: 'pickup', name: '接机', price: '150' }] }],
  plans: [{
    scenicIds: ['ice'],
    hotelId: 'h1',
    dayTitle: '莫日格勒河',
    note: '看日落',
    hotelBookings: [{ hotelId: 'h1', roomType: '标准间', roomQty: 1 }]
  }]
};
const laterDuplicate = Object.assign({}, original, {
  _id: 'db2',
  openid: 'guest',
  title: '客人改过的',
  createTime: 900,
  plans: [{ scenicIds: ['other'], dayTitle: '不该被分享链接看到', note: '客人的修改' }],
  quote: { total: 1 }
});

console.log('== 分享链接指向最早的原件 ==');
const picked = fields.pickOriginal([laterDuplicate, original]);
eq(picked._id, 'db1', '同一 id 取创建更早的原件');
eq(picked.title, '张先生的呼伦贝尔行程', '不跟随后来的同 id 副本');
eq(fields.pickOriginal([]), null, '没有记录');

console.log('== 保存不能覆盖别人的行程 ==');
eq(fields.saveDecision([original], 'guest').op, 'reject', '客人拿着原件 id 保存被拒绝');
eq(fields.saveDecision([original, laterDuplicate], 'guest').op, 'update', '客人已有同 id 旧记录时只更新自己的');
eq(fields.saveDecision([original, laterDuplicate], 'guest').row.openid, 'guest', '不会选中销售的原件');
eq(fields.saveDecision([original], 'sales').op, 'update', '主人可以更新自己的行程');
eq(fields.saveDecision([original], 'sales').row._id, 'db1', '更新的是原件');
eq(fields.saveDecision([], 'sales').op, 'create', '新 id 可以新建');

console.log('== 客人复制是独立副本 ==');
const guestCopy = fields.buildCopy(original, { openid: 'guest', newId: 'trip-copy', now: 2000, asOwner: false });
eq(guestCopy.id, 'trip-copy', '新 id');
eq(guestCopy.openid, 'guest', '新主人');
eq(guestCopy.title, '张先生的呼伦贝尔行程 副本', '标题加副本');
eq(original.id, 'trip-sales', '原件 id 不变');
eq(original.title, '张先生的呼伦贝尔行程', '原件标题不变');
eq(original.plans[0].dayTitle, '莫日格勒河', '原件 dayTitle 不变');
eq(guestCopy.plans[0].dayTitle, '莫日格勒河', '副本保留 dayTitle');
eq(guestCopy.plans[0].note, '看日落', '副本保留行程备注');
eq(guestCopy.carUseOffsets, [0, 1], '副本保留用车计费日');
eq(guestCopy.carSnap.name, '城市SUV', '副本保留车辆说明');
eq(guestCopy.carPackageSelections[0].items[0].name, '接机', '副本保留套票名称');
eq(guestCopy.carPackageSelections[0].items[0].price, undefined, '客人副本不带套票价格');
eq(guestCopy.quote, undefined, '客人副本不带内部报价');
eq(guestCopy.staffRemark, undefined, '客人副本不带员工备注');
eq(guestCopy.carCostOverride, undefined, '客人副本不带手填车费');
guestCopy.plans[0].note = '客人改副本';
eq(original.plans[0].note, '看日落', '改副本不影响原件');

console.log('== 主人复制保留自己的内容，分享 id 仍是原件 ==');
const ownCopy = fields.buildCopy(original, { openid: 'sales', newId: 'trip-own', now: 3000, asOwner: true });
eq(ownCopy.id, 'trip-own', '自己的副本也是新 id');
eq(ownCopy.quote.total, 3, '自己的副本保留内部报价');
eq(ownCopy.staffRemark, '内部备注', '自己的副本保留员工备注');
eq(ownCopy.carPackageSelections[0].items[0].price, '150', '自己的副本保留套票价格');
eq(ownCopy.plans[0].dayTitle, '莫日格勒河', '自己的副本保留 dayTitle');
eq(original.id, 'trip-sales', '分享链接仍指向原件 id');

console.log('== 标题后缀 ==');
eq(fields.copyTitle(''), '我的专属行程 副本', '空标题有默认名');
eq(fields.copyTitle('草原 副本'), '草原 副本 副本', '再复制再加一次后缀');
eq(localCopy.copyTitle('张先生的呼伦贝尔行程'), fields.copyTitle('张先生的呼伦贝尔行程'), '本地与云端后缀一致');
const local = localCopy.cloneLocalTrip({ id: 'trip-sales', title: '原行程', plans: [{ dayTitle: '莫日格勒河', note: 'a' }] });
ok(local.id !== 'trip-sales', '本地副本换新 id');
eq(local.title, '原行程 副本', '本地副本标题');
eq(local.plans[0].dayTitle, '莫日格勒河', '本地副本保留 dayTitle');

console.log('== 页面不把分享行程当成可编辑 ==');
const root = path.join(__dirname, '..');
const previewJs = fs.readFileSync(path.join(root, 'pages/custom-preview/custom-preview.js'), 'utf8');
const previewWxml = fs.readFileSync(path.join(root, 'pages/custom-preview/custom-preview.wxml'), 'utf8');
const crud = fs.readFileSync(path.join(root, 'cloudfunctions/userTripCRUD/index.js'), 'utf8');
ok(previewJs.indexOf('if (this.data.readOnly || !this.data.canEdit) return;') > 0, '只读时不能进入修改');
ok(previewJs.indexOf('if (this.data.readOnly) return;') > 0, '只读时不能写回保存');
ok(previewWxml.indexOf('wx:if="{{canEdit && !readOnly}}" bindtap="goEdit"') > 0, '客人看不到修改行程');
ok(previewWxml.indexOf('wx:if="{{readOnly && !sharePending}}" bindtap="copyIntoMine"') > 0, '客人可以保存到我的行程');
ok(crud.indexOf("msg: '不能修改他人的行程'") > 0, '云函数拒绝覆盖他人行程');
ok(crud.indexOf("action === 'copy'") > 0, '云函数提供复制');
ok(crud.indexOf('dayTitle:') > 0, '保存白名单仍保留 dayTitle');

console.log('\n通过 ' + pass + '，失败 ' + fail);
if (fail) process.exit(1);
