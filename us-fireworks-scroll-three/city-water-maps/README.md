# 八城烟花水域

用 HTTP 服务打开 [预览页](index.html)，可在照片色圆、填充范围和纯底图之间切换。

两幕画框比例均为 1486 × 858。色圆沿用波士顿的岸线避让和大小排序，局部和全景遇到人工截线时，色圆沿截线逐渐疏开。全景保留该城市全部照片对应的色圆。每个色圆对应一张照片，颜色取自原有照片数据。图中标注的是用于色圆排布的区域，逐年精确发射位置以能核实的活动资料为准。

两幕的 SVG 取景框与水域路径见 `regions.js`。路径使用各幕底图的 SVG 坐标。`circle-tapers.cjs` 记录人工截线及其向水面内部的密度过渡宽度。更新水域路径或截线后，在本目录运行 `node build-circles.cjs` 重新生成 `circles.js`。底图使用 EPSG:3857 和 2026 年 11 月 22 日的地图瓦片快照。[OpenFreeMap](https://openfreemap.org/) · [© OpenMapTiles](https://openmaptiles.org/) · [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

## 选址与资料

### 西雅图 · Lake Union

参考图中八个线下活动年份均归于联合湖，Seafair 也确认烟花由湖上驳船施放。近景选主湖中央的一段，全景沿同一主体湖面延伸到北部分岔和南侧湖头，并在分岔处收住。地图展示设计用水域，主锚用于构图。

地图横向范围约为局部 3.2 km、全景 9 km。 [Seafair 7 月 4 日活动问答](https://www.seafair.org/faqs/) · [Washington Department of Fish & Wildlife 联合湖](https://wdfw.wa.gov/fishing/locations/lowland-lakes/lake-union) · [OpenStreetMap 联合湖岸线](https://www.openstreetmap.org/#map=15/47.6393/-122.3355)

### 圣迭戈 · Shelter Island · San Diego Bay

局部保留 Shelter Island 外侧水面。全景由港口入口沿圣迭戈湾主通道延伸至 South Bay，覆盖图内连通的湾内水面。填色用于色圆构图。

地图横向范围约为局部 3.3 km、全景 28 km。 [Big Bay Boom 官方观演与湾区地图](https://bigbayboom.com/locations/) · [City of San Diego 会议材料中的四个水域示意图](https://www.sandiego.gov/sites/default/files/2024-09/9_27_24-commission-for-arts-and-culture-packet.pdf#page=8) · [Port of San Diego 的 Shelter Island 港区页面](https://www.portofsandiego.org/experiences/where-go/shelter-island) · [OpenStreetMap Shelter Island 岸线](https://www.openstreetmap.org/#map=15/32.7127/-117.2220) · [Port of San Diego 湾区主航道说明](https://www.portofsandiego.org/maritime/mariner-resources/general-bay-information)

### 华盛顿特区 · Lincoln Memorial Reflecting Pool

美国国家公园管理局的 2024 年公告将烟花地点描述为倒影池一带，2021 年官方照片说明记录了倒影池两侧。选中央长方形池面承载两幕填色，近景取中段，全景延至两个池端。填色表示水面，历史发射位置由公告说明。

地图横向范围约为局部 1 km、全景 3.23 km。 [NPS 2024 年独立日活动公告](https://www.nps.gov/nama/learn/news/foju24.htm) · [NPS 2021 年官方照片与说明](https://www.nps.gov/media/photo/view.htm?id=5BB4171E-9923-4AFE-81F4-5702B8F57D3E) · [NPS 国家广场规划中的倒影池尺寸](https://planning.nps.gov/showFile.cfm?projectID=26512&sfid=73190)

### 纽约 · Hudson River

局部取曼哈顿西岸中城对出的哈德逊河，以 2024 年烟花活动所在河段为构图参考。全景从同一河段拉远，展示曼哈顿南端至上西区一带的哈德逊河主河道。

地图横向范围约为局部 2.9 km、全景 20 km。 [纽约市政府 2024 年哈德逊河烟花公告](https://www.nyc.gov/mayors-office/news/2024/06/mayor-adams-10-000-free-tickets-general-public-macy-s-4th-july-fireworks) · [纽约州环境保护局哈德逊河里程图](https://extapps.dec.ny.gov/docs/remediation_hudson_pdf/hrmilesmap.pdf)

### 圣路易斯 · Mississippi River at Gateway Arch

选取 Gateway Arch 正东、Eads Bridge 与 Poplar Street Bridge 之间的密西西比河主河道。美国国家公园管理局记录活动于 2018 年回归拱门，市政府与主办方确定 2025 年的烟花仍在拱门所在河滨。色圆范围用于图面表达，历史资料未提供逐年的发射坐标。

地图横向范围约为局部 2.3 km、全景 5.2 km。 [National Park Service — Fair Saint Louis returns to the Gateway Arch grounds in 2018](https://www.nps.gov/jeff/learn/news/fair-saint-louis-to-return-to-gateway-arch-grounds.htm) · [City of St. Louis — Celebrate Saint Louis 2025](https://www.stlouis-mo.gov/events/eventdetails.cfm?Event_ID=50944) · [Celebrate Saint Louis — 2025 announcement](https://static1.squarespace.com/static/63fe4eb4a61aa8139922b041/t/6886dcbb73e5cb7974f25d56/1753668796156/Celebrate%2BSt.%2BLouis%2BAnnouncement%2B2025.docx.pdf) · [USGS National Hydrography Dataset — Large Scale Area layer](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/9)

### 旧金山 · Pier 39 offshore

参考图所列两处水域出现频次相同，BART 的 2025 年说明与联邦资料均确认 Pier 39 和 Aquatic Park 邻近水域。选择码头轮廓清楚的 Pier 39，近景围绕码头外侧，全景顺北侧 Embarcadero 海岸向东南展开，西端收在 Aquatic Park 以东。图面锚点与边界用于构图。

地图横向范围约为局部 3.1 km、全景 7.0 km。 [BART 2025 年渔人码头活动说明](https://bartable.bart.gov/featured/where-see-fireworks-bay-area-july-4th) · [2025 年版 33 CFR § 165.1191（旧金山条目）](https://www.govinfo.gov/content/pkg/CFR-2025-title33-vol2/pdf/CFR-2025-title33-vol2-sec165-1191.pdf) · [OpenStreetMap Pier 39 岸线](https://www.openstreetmap.org/#map=15/37.8107/-122.4090)

### 纳什维尔 · Downtown Cumberland River

选取 Riverfront Park 与 Nissan Stadium 之间的坎伯兰河，以体育场一侧活动位置和弯曲河道作为共同参照。主办方 2024、2025 年事实表确认烟花设备设在 Nissan Stadium 外的平板拖车，色圆表示相邻的河面。早年逐次发射坐标仍未核实。

地图横向范围约为局部 2.4 km、全景 6.2 km。 [Visit Music City — Let Freedom Sing! 2024 fact sheet](https://www.visitmusiccity.com/media/press-release/2024/fact-sheet-let-freedom-sing-music-city-july-4th-2024) · [Visit Music City — Let Freedom Sing! 2025 fact sheet](https://www.visitmusiccity.com/media/press-release/2025/fact-sheet-let-freedom-sing-music-city-july-4th-2025) · [Visit Music City — 2025 event map](https://www.visitmusiccity.com/sites/default/files/2025-06/2025-July4_Map_General-FA.pdf) · [USGS National Hydrography Dataset — Large Scale Area layer](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/9)

### 费城 · Schuylkill River at Fairmount Dam

费城市历年公告稳定使用 Philadelphia Museum of Art 与 Benjamin Franklin Parkway 作为活动地标。选美术馆西北、Fairmount Dam 上游的 Schuylkill River 作为设计水面，现有活动公告只支持地标与烟花展示区域。

地图横向范围约为局部 2.4 km、全景 6.1 km。 [费城市 2019 年美术馆烟花公告](https://www.phila.gov/2019-06-03-more-than-50-free-family-friendly-events-for-4th-of-july/) · [费城市 2025 年 Parkway 烟花公告](https://www.phila.gov/2025-07-02-city-announces-road-closures-for-the-2025-wawa-welcome-america-festival/) · [Philadelphia Water Department 的 Schuylkill 流域资料](https://water.phila.gov/watersheds/schuylkill/) · [Philadelphia Water Department 的 Fairmount Dam 上游图](https://www.phillyrivercast.org//DownloadMap)
