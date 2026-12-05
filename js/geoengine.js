// DAVYLAB GeoEngine P0 — no paid API or inferred building heights.
window.ChengyuGeoEngine = (function createGeoEngine(){
  const endpoint="https://overpass-api.de/api/interpreter", cache=new Map();
  const valid=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x)<=180&&Math.abs(y)<=90;
  function bounds(lat,lng,r=500){
    if(!valid(lng,lat)||Math.abs(lat)>80||!Number.isFinite(r)||r<100||r>800)throw Error("Invalid WGS84 AOI");
    const dy=r/111320,dx=dy/Math.cos(lat*Math.PI/180);
    if(Math.abs(lng)+dx>180)throw Error("AOI crosses antimeridian");
    return [lng-dx,lat-dy,lng+dx,lat+dy].map(n=>Number(n.toFixed(6)));
  }
  function query(b){
    const [w,s,e,n]=b,box=[s,w,n,e].join(",");
    return `[out:json][timeout:25];(way["building"](${box});relation["building"](${box});way["highway"](${box});way["waterway"](${box});way["natural"="water"](${box});relation["natural"="water"](${box});way["bridge"](${box}););out geom;`;
  }
  const isClosed=c=>c.length>=4&&c[0][0]===c.at(-1)[0]&&c[0][1]===c.at(-1)[1];
  function normalizeOSM(raw,b){
    if(!Array.isArray(raw?.elements)||raw.remark)throw Error("OSM response incomplete or invalid");
    const features=[],seen=new Set();let unresolved=0;
    for(const x of raw.elements){
      const id=`${x.type}/${x.id}`,t=x.tags||{};
      if(seen.has(id))continue;seen.add(id);
      if(x.type!=="way"||!Array.isArray(x.geometry)||!x.geometry.every(p=>valid(p.lon,p.lat))){unresolved++;continue;}
      const c=x.geometry.map(p=>[p.lon,p.lat]);
      if(c.length<2){unresolved++;continue;}
      const kind=t.building&&t.building!=="no"?"building":t.bridge&&t.bridge!=="no"?"bridge":t.highway?"road":t.waterway||t.natural==="water"?"water":"other";
      const area=kind==="building"||t.natural==="water";
      if(area&&!isClosed(c)){unresolved++;continue;}
      const h=typeof t.height==="string"&&/^\d+(\.\d+)?(?:\s*m)?$/.test(t.height.trim())?parseFloat(t.height):null;
      features.push({type:"Feature",id,geometry:{type:area?"Polygon":"LineString",coordinates:area?[c]:c},properties:{kind,source:"OpenStreetMap",source_id:id,name:t.name||null,height_m:h>0?h:null,levels:/^[1-9]\d*$/.test(t["building:levels"]||"")?Number(t["building:levels"]):null,tags:t}});
    }
    return {type:"FeatureCollection",features,metadata:{source:"OpenStreetMap",license:"ODbL 1.0",attribution:"© OpenStreetMap contributors",bbox:b,crs:"WGS84 / GeoJSON longitude,latitude",source_timestamp:raw.osm3s?.timestamp_osm_base||null,fetched_at:new Date().toISOString(),unresolved,raw_count:raw.elements.length,geography_verified:false}};
  }
  function normalizeOverture(raw,b){
    if(raw?.type!=="FeatureCollection"||!Array.isArray(raw.features)||raw.features.length>20000)throw Error("Invalid or oversized GeoJSON");
    if(raw.crs&&!/CRS84|4326/i.test(JSON.stringify(raw.crs)))throw Error("WGS84 GeoJSON required");
    let unresolved=0;const features=[],seen=new Set();
    const ringOK=r=>Array.isArray(r)&&r.every(p=>Array.isArray(p)&&valid(p[0],p[1]))&&isClosed(r);
    for(const f of raw.features){
      const g=f.geometry,p=f.properties||{},id=f.id??p.id;
      if(id==null||seen.has(String(id))||!g||!["Polygon","MultiPolygon"].includes(g.type)){unresolved++;continue;}
      const polys=g.type==="Polygon"?[g.coordinates]:g.coordinates;
      if(!Array.isArray(polys)||!polys.length||!polys.every(poly=>Array.isArray(poly)&&poly.length&&poly.every(ringOK))){unresolved++;continue;}
      const pts=polys.flat(2),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
      if(xs.every(x=>x<b[0])||xs.every(x=>x>b[2])||ys.every(y=>y<b[1])||ys.every(y=>y>b[3]))continue;
      seen.add(String(id));
      features.push({type:"Feature",id:String(id),geometry:g,properties:{kind:"building",source:"Overture Maps (user import, provenance unverified)",source_id:String(id),height_m:Number.isFinite(p.height)&&p.height>0?p.height:null,levels:Number.isFinite(p.num_floors)&&p.num_floors>0?p.num_floors:null,sources:p.sources||null,version:p.version??null}});
    }
    return {type:"FeatureCollection",features,metadata:{source:"Overture Maps (user import)",license:"Verify original release and source licenses before redistribution",bbox:b,crs:"WGS84 / GeoJSON longitude,latitude",unresolved,geography_verified:false,provenance_verified:false}};
  }
  function stats(fc){const buildings=fc.features.filter(f=>f.properties.kind==="building");return {buildings:buildings.length,knownHeight:buildings.filter(f=>f.properties.height_m!=null).length,roads:fc.features.filter(f=>f.properties.kind==="road").length,water:fc.features.filter(f=>f.properties.kind==="water").length,bridges:fc.features.filter(f=>f.properties.kind==="bridge").length,unresolved:fc.metadata.unresolved};}
  async function loadOSM(b,fetcher=fetch){
    const key=b.join(",");const hit=cache.get(key);if(hit&&Date.now()-hit.at<600000)return hit.data;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),35000);
    try{const res=await fetcher(endpoint,{method:"POST",body:new URLSearchParams({data:query(b)}),signal:controller.signal});if(!res.ok)throw Error(`Overpass HTTP ${res.status}`);const raw=await res.json(),data=normalizeOSM(raw,b);cache.set(key,{at:Date.now(),data});if(cache.size>12)cache.delete(cache.keys().next().value);return data;}finally{clearTimeout(timer);}
  }
  return {bounds,query,normalizeOSM,normalizeOverture,stats,loadOSM};
})();

(function mountGeoEngine(){
  document.addEventListener("DOMContentLoaded",()=>{
    const $=id=>document.getElementById(id);
    const panel=$("geoEnginePanel");if(!panel)return;
    const api=window.ChengyuGeoEngine, layers={}, datasets={};
    let active=null, generation=0,busy=false;
    function selection(){
      if(!CITIES.length||!map)return null;
      const c=getCity(),l=getLandmark();
      return {key:c.id+"/"+l.id+"/"+l.lat+"/"+l.lng,name:l.name,bbox:api.bounds(l.lat,l.lng)};
    }
    function sync(){
      let next;try{next=selection();}catch(e){$("geoEngineStatus").textContent=e.message;return null;}
      if(!next)return null;
      if(active?.key!==next.key){
        generation++;active=next;for(const k of Object.keys(layers)){layers[k].remove();delete layers[k];delete datasets[k];}
        $("geoEngineStatus").textContent="待查询 · "+next.name+" · 地标坐标来自现有目录，尚未独立核验";
        $("geoEngineStats").textContent="";$("geoEngineExport").disabled=true;
      }
      return next;
    }
    function show(k,data){
      const replacement=L.geoJSON(data,{style:f=>({color:k==="overture"?"#9333ea":({building:"#b45309",road:"#64748b",water:"#2563eb",bridge:"#dc2626"}[f.properties.kind]||"#64748b"),weight:f.properties.kind==="road"?2:1,fillOpacity:.18})});
      if(layers[k])layers[k].remove();
      layers[k]=replacement.addTo(map);datasets[k]=data;
      $("geoEngineStats").textContent=Object.entries(datasets).map(([key,d])=>{const s=api.stats(d);return key.toUpperCase()+"：建筑 "+s.buildings+"，实测/记录高度字段 "+s.knownHeight+"，道路 "+s.roads+"，水系 "+s.water+"，桥梁 "+s.bridges+"，未解析 "+s.unresolved;}).join(" | ");
      $("geoEngineExport").disabled=false;
      $("geoEngineStatus").textContent="数据已载入（非地理验收通过）；缺失高度保留为空，关系几何及覆盖率待核验。";
    }
    $("geoEngineFetch").addEventListener("click",async()=>{
      const s=sync();if(!s||busy)return;
      const token=generation;busy=true;$("geoEngineFetch").disabled=true;$("geoEngineStatus").textContent="正在查询 OSM…";
      try{const data=await api.loadOSM(s.bbox);sync();if(token===generation)show("osm",data);}
      catch(e){sync();if(token===generation)$("geoEngineStatus").textContent="OSM 获取失败："+e.message+"；未生成替代建筑，请稍后手动重试。";}
      finally{busy=false;$("geoEngineFetch").disabled=false;}
    });
    $("geoEngineCommand").addEventListener("click",()=>{
      const s=sync();if(!s)return;
      const cmd="uvx overturemaps download --bbox="+s.bbox.join(",")+" -f geojson --type=building -o buildings.geojson";
      $("geoEngineCli").textContent=cmd;$("geoEngineCli").hidden=false;
      if(navigator.clipboard)navigator.clipboard.writeText(cmd).catch(()=>{});
    });
    $("geoEngineImport").addEventListener("change",async e=>{
      const f=e.target.files?.[0];e.target.value="";const s=sync();if(!f||!s)return;const token=generation;
      try{if(f.size>10000000)throw Error("文件超过 10 MB，请缩小 AOI");const data=api.normalizeOverture(JSON.parse(await f.text()),s.bbox);sync();if(token===generation)show("overture",data);}
      catch(err){if(token===generation)$("geoEngineStatus").textContent="Overture 导入失败："+err.message;}
    });
    $("geoEngineExport").addEventListener("click",()=>{
      const s=sync();if(!s||!Object.keys(datasets).length)return;
      const blob=new Blob([JSON.stringify({schema:"chengyu.geo-evidence.v1",landmark:s.name,bbox:s.bbox,geography_verified:false,datasets},null,2)],{type:"application/json"});
      const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download="chengyu-geo-evidence.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
    });
    const hud=$("hudLandmarkName");if(hud)new MutationObserver(sync).observe(hud,{childList:true,characterData:true,subtree:true});
    sync();
  });
})();
