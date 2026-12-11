# 口袋像素盒 · 小白傻瓜使用与安装说明书

这是一个可以放在手机主屏幕上的小游戏合集。你不需要写代码。跟着做就好。

做完以后，用手机打开这个网址：

https://zy21571-max.github.io/MiwAPP/

## 1. 把网页放到 GitHub 上

1. 用电脑浏览器打开 https://github.com ，登录你的账号（就是 zy21571-max 这个账号）。
2. 点右上角的 **+**，再点 **New repository**（新建仓库）。
3. 仓库名字一定要写成 **MiwAPP**。四个字母的大小写也要一样。
4. 选 **Public**（公开）。别勾选添加 README。然后点 **Create repository**。
5. 先把别人给你的 `pocket-pixel-box.zip` 解压。解压后你应该能直接看到 `index.html`。不要多套一层文件夹。如果打开文件夹还要再进一层才看到 `index.html`，请把里面那层的文件拿出来。
6. 在刚建好的仓库页面，点 **Add file**，再点 **Upload files**。
7. 把解压出来的文件全部拖进去（`index.html`、`manifest.json`、文件夹 `css`、`js`、`fonts`、`icons`、`modules` 这些都要）。`index.html` 必须在仓库最上面一层，不能藏在子文件夹里。
8. 往下拉，点绿色的 **Commit changes**。
9. 点仓库上面的 **Settings**。
10. 左边点 **Pages**。
11. 在 **Build and deployment** 里，**Source** 选 **Deploy from a branch**。
12. **Branch** 选 **main**，文件夹选 **/ (root)**，然后点 **Save**。
13. 等一两分钟。刷新一下 Pages 那一页，看到绿色成功提示后，用浏览器打开：

https://zy21571-max.github.io/MiwAPP/

打得开、能看到像素小房间，就成功了。

## 2. 备用办法：用 Cloudflare 拖进去

如果 GitHub Pages 一时打不开，可以用这个办法：

1. 打开 https://dash.cloudflare.com ，登录（没有账号就免费注册一个）。
2. 左边找到 **Workers & Pages**。
3. 点 **Create**。
4. 选 **Pages**，再选 **Upload assets** 或拖放上传（Drag and drop）。
5. 把解压后的那些文件拖进去。还是要让 `index.html` 在最外面。
6. 起个项目名字，点部署。等它给你一个网址，用手机打开那个网址就行。

## 3. 放到 iPhone 主屏幕

1. 用 iPhone 自带的 **Safari** 打开上面的网址。不要用微信里的浏览器。
2. 点底部分享按钮（一个方块加上箭头）。
3. 往下找 **添加到主屏幕**（Add to Home Screen）。
4. 名字可以保持 Pixel Box，点右上角 **添加**。
5. 回到主屏幕，点那个像素图标，它会像一个小 app 一样打开。

## 4. 定位权限（找附近吃的才会用到）

第一个小游戏叫 Bite Gacha，会找你附近的餐厅。

- 第一次它问能不能使用位置时，请点 **允许**。
- 如果点了不允许，也没关系。游戏会先带你去香港中环。你可以在搜索框里自己写地区，比如 `Central, Hong Kong`、`Mong Kok`，再点 **Search**。
- 下面还有四个快捷按钮：Central、Mong Kok、Tsim Sha Tsui、Causeway Bay。点一下就能换地方。
- 以后想重新打开定位，到 iPhone 的 **设置 → Safari → 位置**，或者 **设置 → 隐私与安全性 → 定位服务**，把这个网站改成允许。

## 5. 四个小游戏怎么玩

首页是一间像素小游戏厅。上面会按时间跟你打招呼。右上角 **Mute** 可以关掉声音，再点一次就开回来。点下面四张卡带进入游戏。每个游戏左上角都有 **< Home**，点它回到小房间。

### Bite Gacha 附近吃的扭蛋

选距离：500 m、1 km 或 2 km。再选菜式和价位（$ 实惠、$$ 日常、$$$ 犒劳自己）。点 **Turn the crank**，扭蛋机会摇一摇，掉出一家店。卡片上有店名、走路大概要多久、地址。有电话就可以点 **Call**。点 **Open in Google Maps** 用地图打开。爱心可以打 1 到 5 颗，存进 **My treat list**。拿不定主意就点 **Surprise Me**。

### Pixel Sanctuary 猫房和鱼缸

上面两个大按钮切换 **Cozy Cat Room** 和 **Zen Pixel Aquarium**。

猫房里可以召唤六种猫：Calico、Orange Tabby、Tuxedo、Siamese、White Persian、Black Cat。它们会自己走、睡觉、舔毛、扑一下。点 **Salmon**、**Churu**、**Catnip** 丢零食。选 **Laser** 或 **Feather**，按住画面拖动，猫会来追。选 **Pet** 再点猫，会有小心心和呼噜声。装饰有纸箱、猫树、毛线球，窗户可以换成白天、黄昏或下雨的夜晚。

鱼缸里有小丑鱼、锦鲤、蓝吊、金鱼、六角恐龙、水母、河豚和小虾。点水面会落下鱼食，玻璃上也会荡开一圈。河豚被点到会鼓起来。可以开关气泡、海草和宝箱，灯光有白天、霓虹夜和黄昏。全部玩具一开始就能用，没有广告，也没有等待时间。关掉页面再打开，猫和鱼还在。

### Lucky Pusher 推币

点 **+100 Coins** 或 **+999 Coins** 往口袋里加币。点画面把硬币投进去，也可以开 **Auto-Drop** 让它自己投。推板会来回推。硬币从前沿掉下去就得分，从左右两边的槽掉下去就没了。中间有一个会移动的 **SPIN** 小篮子，硬币掉进去会开一台三格小老虎机，然后落下巨大硬币、宝石，或者毛绒奖：鸭子、草莓蛋糕、招财猫、掌机、皇冠。奖品记在下面的奖杯架上。觉得币堆卡住了，就点 **Nudge Machine** 晃一下。

### Berry Ledger 记账本

默认是港币 HK$。顶上可以换成 US$、JP¥、CN¥、€、£。先选 **Expense**（花钱）或 **Income**（进账），再点一个分类图标：Food、Transport、Shopping、Boba/Coffee、Groceries、Fun/Games、Home/Bills、Health、Pets、Salary/Gift。用大按钮键盘输入金额，**+/-** 可以快速切换花钱或进账，然后点 **Save**。上面的彩条像游戏血条，是这个月还剩多少预算。旁边的小浆果会根据剩多少改变心情。点 **Set Monthly Budget** 可以改每月预算。下面按日期列出记录，点一条可以改，也可以 **Delete line**。左右箭头能翻月份。**Export CSV** 导出表格，**Backup File** 下载备份。换手机时可以用 **Restore Backup** 把备份读回来。

## 6. 小提醒

- 请用 Safari 打开，并添加到主屏幕，样子最像一个小 app。
- 没网时，已经打开过一次的页面通常还能玩。找附近餐厅需要联网。
- 声音太吵就点右上角 **Mute**。
- 进度都存在你自己的手机里，不会上传到别人的服务器。
