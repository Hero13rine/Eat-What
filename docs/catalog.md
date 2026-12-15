# 西电长安校区食库

内置 39 项，其中竹园 12、老综 5、新综 8、海棠 6、丁香 8。收录对象包含菜、窗口和店名。在售情况、营业时间和价格以现场为准，未录入雁塔校区。

## 校方指南 19 项

西安电子科技大学党委宣传部（融媒体中心）于 2026 年 3 月 17 日发布[《来西电吃！饭！啦！》](https://www.thepaper.cn/newsDetail_forward_32783420)。本项目只摘录长安校区的窗口信息，校区对应关系见[西电校园导游](https://www.xidian.edu.cn/xxgk/xydy.htm)。

这是 2025 年度受欢迎窗口的快照。海棠 6 组、丁香 6 组、竹园 5 组，共 17 组。丁香一楼 20 号的三种餐品单独列出，因此有 19 个选项。楼层、窗口按原文，名称做了简化。

## 其他线索 20 项

以下条目均提示「在售待核实」。地点和窗口可能已变更。未知的窗口不补猜，历史记录和商户点位都不作为实时营业证据。

| 来源 | 条目 |
| --- | --- |
| [西电生存手册](https://survivexdu.github.io/SurviveXDU/生活篇/吃喝玩乐/) | 竹园烧鸭饭，老综排骨饭、渔粉、老陕、东北菜，新综多味居江南味道、羊肉面、小码头、小碗菜、韩式炸鸭腿 |
| [校园介绍](https://jishuzhan.net/article/1859786702705397761) | 竹园臊子面 |
| [2022 年学生记录](https://legacy.superbart.top/SpiritFlown.html) | 竹园西北拉面、牛肉饭、火锅粉、炸鸡汉堡、汁音生煎 |
| [虎扑学生点评](https://m.hupu.com/score-list/common_first/19320) | 老综杨铭宇黄焖鸡 |
| OpenStreetMap | 新综附近的[麦当劳](https://www.openstreetmap.org/node/14171066529)、[正新鸡排](https://www.openstreetmap.org/node/14171066533)、[塔斯汀](https://www.openstreetmap.org/node/14171066537)，楼内位置待核实 |

## 位置与价格

[餐厅坐标](../public/places.js)为 WGS84 建筑外接矩形中心，来源为 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 ODbL 提供。对应的 way 为[竹园](https://www.openstreetmap.org/way/159349045)、[老综](https://www.openstreetmap.org/way/159349049)、[新综](https://www.openstreetmap.org/way/159349005)、[海棠](https://www.openstreetmap.org/way/291096994)、[丁香](https://www.openstreetmap.org/way/159348964)。

定位需要用户点按，仅在浏览器内计算到楼中心的近似直线距离。精度差于 150 米、距最近餐厅超过 2 公里或定位失败时提供手选。不在后台持续定位。

39 项均无可核实的现价，初始值为 `null`。预算只纳入已标价的菜。实付默认只记在当次记录里。主动修改参考价后才会影响预算、导出和未来的饭局快照。编辑餐厅、位置或菜名后，条目不再标为原始出处。

## 维护与迁移

- 在 [catalog.js](../public/catalog.js) 维护稳定标识，同窗口的不同餐品用不同后缀。分类由项目整理，仅供筛选。菜品示意图由 AI 生成，没有复制指南中的照片。
- 如需修正，请提供餐厅、楼层、窗口范围、菜名、核验日期和可复核来源。不要添加带个人信息的订单或未授权图片。
- 服务端与浏览器共用 [food.js](../public/food.js) 的校验与匹配规则。修改后运行 `npm test`，更新覆盖数量测试和本页。
- 浏览器优先读 `eat-what:v4`。旧版 `eat-what:v2` 仍有指南项时，仅补新增的 20 项，跳过已存在的同 ID 或同餐厅同名项。移除过所有内置项的用户保持原食库。旧键保留，首次保存时才写新键。
- 回退到 v0.2 或 v0.3 只会读到旧快照。先导出新菜单并保留浏览器数据，新版的记录和偏好仍在新键中，重新运行新版即可恢复访问。菜单导出不含个人历史。
