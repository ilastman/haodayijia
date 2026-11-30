# 旅行攻略 hosting overlay

Env: qq511601433-d9g83bbc542c7988a only. Do not upload to cloudbase-d3gptvn88e6a4d78a.
Do not merge PR #22. Do not publish the mini-program. This folder is not a replacement of the live admin tree.

Live index.html base SHA-256:
51b155c72b7ac0ae6f8f96027d182f9ac50b839b0cf8f495d554f07837f05d51

## Upload to hosting (site root = hosting/)

Upload these four new files. Do not overwrite any existing hashed file.

- hosting/js/app.20261130-travel-guides-7c9878db.js
- hosting/js/cloud.20261130-travel-guides-c42f33b1.js
- hosting/js/store.20261130-travel-guides-98bf8577.js
- hosting/js/views/strategy.20261130-travel-guides-ce51cbcf.js
- hosting/index.html   (replaces the live entry only)

## index.html script-tag diff (only these lines change)

```
--- live index.html
+++ overlay index.html
@@ -21,8 +21,8 @@
 <script src="js/data.js?v=20261101u"></script>
 <script src="js/seed-workbench.js?v=20261101u"></script>
 <script src="js/config.js?v=20261101u"></script>
-<script src="js/cloud.20261124-order-priority-193552dd.js"></script>
-<script src="js/store.20261128-quote-snap-5cf043c2.js"></script>
+<script src="js/cloud.20261130-travel-guides-c42f33b1.js"></script>
+<script src="js/store.20261130-travel-guides-98bf8577.js"></script>
 <script src="js/excel.js?v=20261101u"></script>
 <script src="js/hotel-import.js?v=20261101u"></script>
 <script src="js/ui.20261107a.js"></script>
@@ -32,6 +32,7 @@
 <script src="js/views/banner.20261119-jumpfix.js"></script>
 <script src="js/views/recommend-topic.20261119b.js"></script>
 <script src="js/views/scenic.20261126-ticket-packages-7bd7eb38.js"></script>
+<script src="js/views/strategy.20261130-travel-guides-ce51cbcf.js"></script>
 <script src="js/views/hotel.js?v=20261107a"></script>
 <script src="js/views/vehicle.js?v=20261105d"></script>
 <script src="js/views/category.js?v=20261116b"></script>
@@ -50,6 +51,6 @@
 <script src="js/views/ledger.20261128-quote-snap-c20fffff.js"></script>
 <script src="js/views/oplog.js?v=20261101u"></script>
 <script src="js/views/alerts.js?v=20261101u"></script>
-<script src="js/app.js?v=20261117a"></script>
+<script src="js/app.20261130-travel-guides-7c9878db.js"></script>
 </body>
 </html>
```

## What each patched JS file changes

app: one menu row, immediately after 景区管理 and before 分类管理. 车型管理, 专属行程话术配置, 行程条款模板 and every other row stay.

```
--- live app.js
+++ overlay app.js
@@ -13,6 +13,7 @@
           ['hotel', '酒店管理', '🏨'],
           ['vehicle', '车型管理', '🚐'],
           ['scenic', '景区管理', '⛰'],
+          ['strategy', '旅行攻略', '📖'],
           ['category', '分类管理', '🏷'],
           ['user-trip', '定制行程管理', '📋'],
           ['trip-copy', '专属行程话术配置', '🖋'],
```

cloud: one map entry.

```
--- live cloud.js
+++ overlay cloud.js
@@ -15,6 +15,7 @@
     homeModule: 'homeModuleCRUD',
     banner: 'bannerCRUD',
     scenic: 'scenicCRUD',
+    strategy: 'strategyCRUD',
     hotel: 'hotelCRUD',
     vehicle: 'vehicleCRUD',
     privateGroup: 'privateGroupCRUD',
```

store: array init in normalize, array init on the live db object, and `strategy` appended to the existing syncFromCloud list. No other store lines.

```
--- live store.js
+++ overlay store.js
@@ -96,6 +96,7 @@
     if (!Array.isArray(d.opLog)) d.opLog = [];
     if (!Array.isArray(d.user)) d.user = [];
     if (!Array.isArray(d.category)) d.category = [];
+    if (!Array.isArray(d.strategy)) d.strategy = [];
     return d;
   }
 
@@ -112,6 +113,7 @@
 
   const db = Vue.reactive(load() || clone(window.SEED));
   if (!Array.isArray(db.category)) db.category = [];
+  if (!Array.isArray(db.strategy)) db.strategy = [];
 
   /* 本地数据桥：与 tools/preview-server.js 的 /api/db 双向同步 */
   const API_DB = '/api/db';
@@ -661,7 +663,7 @@
     orderSync.staffPhase = 'loading';
     const task = (async function () {
       try {
-        const colls = ['homeModule', 'banner', 'scenic', 'hotel', 'privateGroup', 'inspirationPost', 'userTrip', 'assets', 'staff', 'opLog', 'user', 'category'];
+        const colls = ['homeModule', 'banner', 'scenic', 'hotel', 'privateGroup', 'inspirationPost', 'userTrip', 'assets', 'staff', 'opLog', 'user', 'category', 'strategy'];
         for (const c of colls) {
           const list = await Cloud.list(c);
           if (identity !== orderIdentity()) return;
```

The new view is the PR strategy page. Saves await the live store, which rolls back when the cloud write fails.

## Cloud functions (do not deploy from this agent)

New function, safe to create. Source and zip:

- cloudfunctions/strategyCRUD/index.js
- cloudfunctions/strategyCRUD/auth.js
- cloudfunctions/strategyCRUD/package.json
- cloudfunctions/strategyCRUD.zip

auth.js is the repo copy (token lookup on adminUser.extend.token, password salt songtsam-cms-2026). Token checks do not use the salt. If a live function stores the admin token somewhere else, copy that function's auth.js over this one before you deploy. Do not deploy this zip onto the old d3 env.

### httpGateway

The live httpGateway source is not in git and was not downloaded. This folder does **not** contain a replacement httpGateway/index.js. Do not upload master's or PR #22's httpGateway; that would drop live entries such as vehicleCRUD.

On the function already deployed in qq511601433-d9g83bbc542c7988a, add one string to the ALLOWED array and redeploy that same file:

    'strategyCRUD',

Leave every other allowed name as it is.

## Database (apply in the formal env console; not applied here)

Collection: strategy
Permission: 仅管理员可读写 (client read and write false), same as the other collections.

Fields written by the admin and strategyCRUD:
id, title, category, summary, body, date, cover, images, content, online.

category is one of 穿搭指南, 季节出行, 避坑攻略, 目的地介绍.
online true is published. content is [{t:'p', text} | {t:'img', src, text}].

Schema notes copied for the console, not executed: see PR db/schema/strategy.json and the strategy line in db/rules.json.

Until strategyCRUD is deployed and the gateway allow list includes it, the menu will show, but saving a guide will fail and the live store will roll the row back.

## File SHA-256

```
87da0ee64d152c64c0da72c5f250153d213b13ebf896211b5ece669686f7599f  cloudfunctions/strategyCRUD/auth.js
2e146508d0c1e267b59fff1154addebb1f11ccde53e62b098f44ddb6bfdc0008  cloudfunctions/strategyCRUD/index.js
8f21e694a1ba2bdaced7a19093e960ecc2600f1924c4d654cf0a8b2fd93e7b91  cloudfunctions/strategyCRUD/package.json
32a8f8457e5b548413769a918c18b92e7bfa27539b1ee4ca3addafd213c8f7e1  cloudfunctions/strategyCRUD.zip
d8d370d0a115a5b295d4e97b56fa1759d8deb0424f7b2367ed552703ebb38c6b  hosting/index.html
7c9878dbddfaa823068668ba4c1ae762067fb6908a216ef53bec8aa3a12e5cca  hosting/js/app.20261130-travel-guides-7c9878db.js
c42f33b1ee8842aafe91865e16d74874ec5508e3de91fcdf2f06d844602a2bb8  hosting/js/cloud.20261130-travel-guides-c42f33b1.js
98bf85770ef898071e0f898255ad2000371f8455e47433fe0bdf4a2e6ae9862f  hosting/js/store.20261130-travel-guides-98bf8577.js
ce51cbcf3050327a3e3376accbd00fee3a063eef09a1caf986fd8e1da11b2e96  hosting/js/views/strategy.20261130-travel-guides-ce51cbcf.js
```
