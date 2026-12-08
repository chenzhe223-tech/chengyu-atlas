# 武康大楼空间校验原型 · By DAVYLAB

在仓库根目录运行 python geometry/render.py 和 python -m unittest discover -s geometry。
plan 为正北朝上的平面，near 和 district 为同一轮廓的 35°、40° 正交投影。橙色为主楼，灰色仅示周边建筑占地，线条是道路中心线。未绘制真实路宽、立面与邻楼高度。主楼按约 30 米示意拉伸，局部经纬度线性近似，不能作为测绘成果或正式插画。

数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，scene.json 遵循 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。[原始范围](https://api.openstreetmap.org/api/0.6/map?bbox=121.431,31.205,121.435,31.208)，仅提取 way，不含关系面。楼体 [293434151](https://www.openstreetmap.org/way/293434151)。sh5 为轮廓内选点，非测量中心。道路存在测试不能证明拓扑正确。独立控制点、建筑图纸与实景校验未完成，禁止标记地理通过。

重提取需 Pillow、numpy。python geometry/build.py area.osm master.png V01.png … V08.png 。style.json 按母版及八镜头顺序记录原图 SHA256、540×720 灰度百分位、水平相邻亮度差超过24的比例、12色占比。仅用作诊断，不同景别须分组校准。原图不入库。更新数据后先审查差异再更新投影基准。
