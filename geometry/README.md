# 武康大楼空间校验原型 · By DAVYLAB

在仓库根目录运行 python geometry/render.py 和 python -m unittest discover -s geometry。
plan 为正北朝上的平面，near 和 district 为同一轮廓的 35°、40° 正交投影。橙色为主楼，灰色仅示周边建筑占地，线条是道路中心线。未绘制真实路宽、立面与邻楼高度。主楼按约 30 米示意拉伸，局部经纬度线性近似，不能作为测绘成果或正式插画。

数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，scene.json 遵循 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。[原始范围](https://api.openstreetmap.org/api/0.6/map?bbox=121.431,31.205,121.435,31.208)，仅提取 way，不含关系面。楼体 [293434151](https://www.openstreetmap.org/way/293434151)。sh5 为轮廓内选点，非测量中心。道路存在测试不能证明拓扑正确。独立控制点、建筑图纸与实景校验未完成，禁止标记地理通过。

重提取需 Pillow、numpy。python geometry/build.py area.osm master.png V01.png … V08.png 。style.json 按母版及八镜头顺序记录原图 SHA256、540×720 灰度百分位、水平相邻亮度差超过24的比例、12色占比。仅用作诊断，不同景别须分组校准。原图不入库。更新数据后先审查差异再更新投影基准。

## 立面校验
通过静态服务器打开 facade.html，或运行 python offline.py 后打开工程校验页 engineering.html。两版均支持五档构图、俯角调整和 PNG 导出。视线固定朝北，按当前顺时针轮廓剔除背面。约 3.65 米窗距、8 米基座及构件排布是示意，不能用作实测。浏览器测试需要 pip install playwright 和 playwright install chromium，或设置 CHROMIUM 为本机可执行路径。

### 八镜头校验版
新增纵深、骑楼生活和船头方向。所有预设共用同一正交相机模型，可调方位角 −20° 至 60°。街景可关闭。武康路 15.2 米为[报道路幅](https://www.jfdaily.com/wx/detail.do?id=55060)，非局部实测。运行 python clearance.py 查看主楼边界至各中心线的最近距离。淮海中路仅约 2.55 米，不能据此反推道路宽度，暂用 3 米线带。测试只核对主楼与示意车道的平面净距，未验收其他楼体、车道边缘或地理精度。行人为沿街装饰，非实景。V06、07 为外部观察，未建立骑楼内部。旧版固定朝北说明仅适用于初版。

### 高清画廊（默认入口）
Wukang.html 使用 originals/V01.png 至 V08.png，缺图时可一次选入八张原始 PNG，按 style.json 的 SHA-256 排序。原图不公开入库。工程入口独立为 engineering.html，offline.py 只重建工程页。
运行 python package_gallery.py 原图目录 Wukang-HD.zip 后解压打开 index.html。交付包内嵌原始字节，另附 originals 文件夹。python check_gallery.py 解压目录/index.html 校验离线下载。禁止用工程图或重新生成图片补位。
