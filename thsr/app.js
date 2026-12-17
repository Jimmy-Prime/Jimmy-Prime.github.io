(function () {
  "use strict";

  var STATIONS = THSR_DATA.stations;
  var ALL_TRAINS = THSR_DATA.trains;
  var START_MIN = 350;
  var END_MIN = 1439;
  var DEFAULT_START_MIN = 480;
  var BASE_MIN_PER_SEC = 18;
  var prefersReducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var CAT_LABEL = { express: "直達", semi: "跳停", local: "站站停", regional: "區間" };
  var CORRIDOR_COUNTIES = {
    "台北市": 1, "新北市": 1, "桃園市": 1, "新竹縣": 1, "新竹市": 1,
    "苗栗縣": 1, "台中市": 1, "彰化縣": 1, "雲林縣": 1, "嘉義縣": 1,
    "嘉義市": 1, "台南市": 1, "高雄市": 1
  };
  var EXCLUDED_OFFSHORE = { "金門縣": 1, "連江縣": 1 };
  var STATION_LABEL_LAYOUT = [
    { dx: 16, dy: -18, anchor: "start", leader: true },
    { dx: -4, dy: -22, anchor: "end", leader: true },
    { dx: 18, dy: 24, anchor: "start", leader: true },
    { dx: -18, dy: -8, anchor: "end", leader: true }
  ];
  var STANDARD_LABEL = { dx: 29, dy: 6, anchor: "start", leader: false };

  var state = {
    dayKey: todayKey(),
    currentMin: DEFAULT_START_MIN,
    playing: !prefersReducedMotion,
    loop: true,
    speed: 1,
    dirFilter: "ALL",
    catFilter: "ALL",
    showLabels: true,
    selectedTrainNo: null,
    selectedStationIdx: null,
    loopPauseTimer: 0
  };

  var dayTrains = [];
  var trackPathEl = null;
  var stationLengths = [];
  var stationPoints = [];
  var PILL_W = 50;
  var PILL_H = 20;
  var labelTop, labelBottom, southX, northX;
  var rafId = null;
  var lastFrameTs = null;
  var lastListRenderMin = -1;
  var lastListRenderTs = 0;
  var activePointers = new Set();

  function todayKey() {
    var js = new Date().getDay();
    return js === 0 ? "7" : String(js);
  }

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function formatMin(m) {
    var total = Math.floor(m + 0.0001);
    var h = Math.floor(total / 60) % 24;
    var mm = total % 60;
    return String(h).padStart(2, "0") + ":" + String(mm).padStart(2, "0");
  }

  function pressOnly(selector, attr, value) {
    document.querySelectorAll(selector).forEach(function (node) {
      node.setAttribute("aria-pressed", node.getAttribute(attr) === value ? "true" : "false");
    });
  }

  function getDayTrains(dayKey) {
    return ALL_TRAINS.filter(function (train) { return train.days.indexOf(dayKey) !== -1; });
  }

  function syncDayBounds() {
    START_MIN = dayTrains.reduce(function (min, train) { return Math.min(min, train.stops[0][1]); }, Infinity);
    END_MIN = dayTrains.reduce(function (max, train) {
      return Math.max(max, train.stops[train.stops.length - 1][1]);
    }, -Infinity);
    var slider = document.getElementById("timeSlider");
    slider.min = START_MIN;
    slider.max = END_MIN;
    if (state.currentMin < START_MIN) state.currentMin = START_MIN;
    if (state.currentMin > END_MIN) state.currentMin = END_MIN;
    renderTicks();
  }

  function renderTicks() {
    var ticks = document.getElementById("timeTicks");
    var slots = Math.max(2, Math.min(8, Math.floor(ticks.clientWidth / 64)));
    var html = "";
    for (var i = 0; i < slots; i++) {
      var minute = START_MIN + (END_MIN - START_MIN) * (i / (slots - 1));
      html += "<span>" + formatMin(minute) + "</span>";
    }
    ticks.innerHTML = html;
  }

  function computeDensitySeries(trains) {
    var bins = [];
    var peak = 0;
    for (var m = START_MIN; m <= END_MIN; m += 5) {
      var count = 0;
      for (var i = 0; i < trains.length; i++) {
        var stops = trains[i].stops;
        if (stops[0][1] <= m && m <= stops[stops.length - 1][1]) count++;
      }
      bins.push({ m: m, c: count });
      if (count > peak) peak = count;
    }
    return { bins: bins, peak: peak };
  }

  function evaluateTrain(train, t) {
    var stops = train.stops;
    var firstT = stops[0][1];
    var lastT = stops[stops.length - 1][1];
    if (t < firstT || t > lastT) return null;
    var segIdx = 0;
    for (var i = 0; i < stops.length - 1; i++) {
      if (t >= stops[i][1] && t <= stops[i + 1][1]) {
        segIdx = i;
        break;
      }
    }
    var sA = stops[segIdx][0];
    var tA = stops[segIdx][1];
    var sB = stops[segIdx + 1][0];
    var tB = stops[segIdx + 1][1];
    var segDur = Math.max(0.01, tB - tA);
    var rawU = Math.max(0, Math.min(1, (t - tA) / segDur));
    var easeU = 0.5 - 0.5 * Math.cos(Math.PI * rawU);
    var smoothU = 0.72 * rawU + 0.28 * easeU;
    var currentLen = stationLengths[sA] + (stationLengths[sB] - stationLengths[sA]) * smoothU;
    return {
      train: train,
      currentLen: currentLen,
      fromIdx: sA,
      toIdx: sB,
      nextArrMin: tB,
      overallProgress: (t - firstT) / Math.max(1, lastT - firstT)
    };
  }

  function getFilteredActiveTrains(t) {
    var active = [];
    var countS = 0;
    var countN = 0;
    for (var i = 0; i < dayTrains.length; i++) {
      var train = dayTrains[i];
      var ev = evaluateTrain(train, t);
      if (!ev) continue;
      if (train.dir === "S") countS++;
      else countN++;
      if (state.dirFilter !== "ALL" && train.dir !== state.dirFilter) continue;
      if (state.catFilter !== "ALL" && train.cat !== state.catFilter) continue;
      active.push(ev);
    }
    return { active: active, countS: countS, countN: countN, totalAll: countS + countN };
  }

  function buildMap() {
    var container = document.getElementById("mapStage");
    var svgWidth = container.clientWidth || 760;
    var svgHeight = container.clientHeight || 640;
    var tools = container.querySelector(".map-tools");
    labelTop = tools.offsetTop + tools.offsetHeight + 8;
    labelBottom = container.querySelector(".map-legend").offsetTop - 8;
    var svg = d3.select("#mapSvg").attr("viewBox", "0 0 " + svgWidth + " " + svgHeight);
    svg.selectAll("*").remove();

    // Keep Taiwan's north/south extent, reserving a column on each side
    // of the track. The station names extend farther to the right.
    var lon = d3.extent(STATIONS, function (station) { return station.lng; });
    var bounds = { type: "MultiPoint", coordinates: [[lon[0], 25.38], [lon[1], 21.85]] };
    var projection = d3.geoMercator().fitExtent([
      [PILL_W + 26, labelTop + 6], [svgWidth - PILL_W - 54, labelBottom - 4]
    ], bounds);
    var pathGen = d3.geoPath().projection(projection);

    var features = (TAIWAN_TOPO.features || []).filter(function (feature) {
      return !EXCLUDED_OFFSHORE[feature.properties.n];
    });
    svg.append("g").attr("id", "layerMap").selectAll("path")
      .data(features)
      .join("path")
      .attr("class", function (feature) {
        return CORRIDOR_COUNTIES[feature.properties.n] ? "county-path corridor" : "county-path";
      })
      .attr("d", pathGen);

    stationPoints = STATIONS.map(function (station) {
      var xy = projection([station.lng, station.lat]);
      return { id: station.id, name: station.name, x: xy[0], y: xy[1] };
    });
    var extent = d3.extent(stationPoints, function (point) { return point.x; });
    southX = Math.max(6, extent[0] - PILL_W - 48);
    northX = Math.min(svgWidth - PILL_W - 6, extent[1] + 72);

    var lineGen = d3.line().x(function (d) { return d.x; }).y(function (d) { return d.y; }).curve(d3.curveCatmullRom.alpha(0.5));
    var trackD = lineGen(stationPoints);
    var trackLayer = svg.append("g").attr("id", "layerTrack");
    trackLayer.append("path").attr("class", "track-casing").attr("d", trackD);
    trackPathEl = trackLayer.append("path").attr("id", "thsrTrackPath").attr("class", "track-core").attr("d", trackD).node();
    computeStationArcLengths();

    // Station names stay legible above the train leader lines.
    svg.append("g").attr("id", "layerTrainLabels");
    var stationLayer = svg.append("g").attr("id", "layerStations");
    var lastLabelY = 0;
    stationLayer.selectAll("g")
      .data(stationPoints)
      .join("g")
      .attr("class", "station-group")
      .attr("tabindex", "0")
      .attr("role", "button")
      .attr("aria-label", function (d) { return "高鐵" + d.name + "站，點選檢視前後 30 分鐘班次"; })
      .on("click", function (event, d) {
        event.stopPropagation();
        selectStation(d.id);
      })
      .on("keydown", function (event, d) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          selectStation(d.id);
        }
      })
      .each(function (d, i) {
        var g = d3.select(this);
        var lay = STATION_LABEL_LAYOUT[i] || STANDARD_LABEL;
        var labelY = d.y + lay.dy;
        if (!lay.leader) labelY = Math.max(labelY, lastLabelY + 17);
        if (lay.anchor === "start") lastLabelY = labelY;
        var terminal = i === 0 || i === 1 || i === 6 || i === 11;
        if (lay.leader) {
          g.append("line").attr("class", "station-leader")
            .attr("x1", d.x).attr("y1", d.y)
            .attr("x2", d.x + lay.dx + (lay.anchor === "end" ? 3 : -3)).attr("y2", labelY - 3);
        }
        g.append("circle").attr("class", "station-hit")
          .attr("cx", d.x).attr("cy", d.y).attr("r", 14);
        g.append("circle").attr("class", "station-dot")
          .attr("cx", d.x).attr("cy", d.y).attr("r", terminal ? 4.5 : 3.6);
        g.append("text")
          .attr("class", terminal ? "station-label is-terminal" : "station-label")
          .attr("x", d.x + lay.dx).attr("y", labelY)
          .attr("text-anchor", lay.anchor)
          .text(d.name);
      });

    svg.append("g").attr("id", "layerTrains");
    svg.on("click", function () {
      if (state.selectedTrainNo || state.selectedStationIdx !== null) {
        state.selectedTrainNo = null;
        state.selectedStationIdx = null;
        lastListRenderMin = -1;
        renderInspector();
        renderFrame();
      }
    });
  }

  function computeStationArcLengths() {
    if (!trackPathEl) return;
    var totalLen = trackPathEl.getTotalLength();
    var samples = 1200;
    var pts = [];
    for (var k = 0; k <= samples; k++) {
      var len = (k / samples) * totalLen;
      var p = trackPathEl.getPointAtLength(len);
      pts.push({ l: len, x: p.x, y: p.y });
    }
    stationLengths = stationPoints.map(function (sp, idx) {
      if (idx === 0) return 0;
      if (idx === stationPoints.length - 1) return totalLen;
      var bestL = 0;
      var bestD = Infinity;
      for (var n = 0; n < pts.length; n++) {
        var dx = pts[n].x - sp.x;
        var dy = pts[n].y - sp.y;
        var d2 = dx * dx + dy * dy;
        if (d2 < bestD) { bestD = d2; bestL = pts[n].l; }
      }
      return bestL;
    });
  }

  function getPointAndNormal(len) {
    var total = trackPathEl.getTotalLength();
    var clamped = Math.max(0, Math.min(total, len));
    var p = trackPathEl.getPointAtLength(clamped);
    var p1 = trackPathEl.getPointAtLength(Math.max(0, clamped - 1.5));
    var p2 = trackPathEl.getPointAtLength(Math.min(total, clamped + 1.5));
    var tx = p2.x - p1.x;
    var ty = p2.y - p1.y;
    var mag = Math.hypot(tx, ty) || 1;
    var wx = -ty / mag;
    var wy = tx / mag;
    if (wx > 0) { wx = -wx; wy = -wy; }
    return { x: p.x, y: p.y, wx: wx, wy: wy };
  }

  function resolveLabelCollisions(items) {
    // Stack in track order within [labelTop, labelBottom], adapting gap if crowded.
    var avail = Math.max(60, labelBottom - labelTop - PILL_H);
    var minGap = items.length > 1 ? Math.min(PILL_H + 3, avail / (items.length - 1)) : PILL_H + 3;
    items.sort(function (a, b) { return a.ly - b.ly; });
    var nextY = labelTop + PILL_H / 2;
    for (var i = 0; i < items.length; i++) {
      items[i].ly = Math.max(nextY, items[i].ly);
      nextY = items[i].ly + minGap;
    }
    nextY = labelBottom - PILL_H / 2;
    for (var j = items.length - 1; j >= 0; j--) {
      items[j].ly = Math.min(nextY, items[j].ly);
      nextY = items[j].ly - minGap;
    }
    for (var k = 0; k < items.length; k++) {
      items[k].ly = Math.max(labelTop + PILL_H / 2, items[k].ly);
    }
  }

  function selectStation(stationId) {
    var idx = STATIONS.findIndex(function (station) { return station.id === stationId; });
    state.selectedTrainNo = null;
    state.selectedStationIdx = state.selectedStationIdx === idx ? null : idx;
    lastListRenderMin = -1;
    renderInspector();
    renderFrame();
  }

  function hasActiveFilter() {
    return state.dirFilter !== "ALL" || state.catFilter !== "ALL";
  }

  function resetFilters() {
    state.dirFilter = "ALL";
    state.catFilter = "ALL";
    pressOnly(".map-tools [data-dir]", "data-dir", "ALL");
    pressOnly(".cats [data-cat]", "data-cat", "ALL");
    lastListRenderMin = -1;
    renderFrame();
  }

  function jumpToNextMatchingTrain() {
    var t = state.currentMin;
    var best = Infinity;
    var earliest = Infinity;
    for (var i = 0; i < dayTrains.length; i++) {
      var train = dayTrains[i];
      if (state.dirFilter !== "ALL" && train.dir !== state.dirFilter) continue;
      if (state.catFilter !== "ALL" && train.cat !== state.catFilter) continue;
      var firstT = train.stops[0][1];
      if (firstT < earliest) earliest = firstT;
      if (firstT > t && firstT < best) best = firstT;
    }
    var target = best < Infinity ? best : (earliest < Infinity ? earliest : START_MIN);
    state.currentMin = target;
    state.loopPauseTimer = 0;
    lastListRenderMin = -1;
    renderFrame();
  }

  function renderFrame() {
    if (!trackPathEl) return;
    var t = state.currentMin;
    var pack = getFilteredActiveTrains(t);
    var timeStr = formatMin(t);
    var filtered = hasActiveFilter();
    document.getElementById("clockDisplay").textContent = timeStr;
    document.getElementById("statActiveTotal").textContent = filtered ? pack.active.length : pack.totalAll;
    var activeSub = document.getElementById("statActiveSub");
    if (activeSub) activeSub.textContent = filtered ? ("已篩選／共 " + pack.totalAll) : "目前行駛";
    var resetBtn = document.getElementById("resetFilterBtn");
    if (resetBtn) resetBtn.hidden = !filtered;
    document.getElementById("statActiveS").textContent = pack.countS;
    document.getElementById("statActiveN").textContent = pack.countN;
    var slider = document.getElementById("timeSlider");
    slider.value = t;
    slider.setAttribute("aria-valuetext", timeStr);
    var span = Math.max(1, END_MIN - START_MIN);
    document.getElementById("sparkCursor").style.left = (((t - START_MIN) / span) * 100).toFixed(2) + "%";

    var selected = state.selectedTrainNo
      ? dayTrains.find(function (train) { return train.no === state.selectedTrainNo; })
      : null;
    var stopSet = selected ? new Set(selected.stops.map(function (stop) { return stop[0]; })) : null;
    d3.selectAll("#layerStations .station-dot").attr("class", function (_d, i) {
      var cls = "station-dot";
      if (state.selectedStationIdx === i) cls += " is-selected";
      else if (stopSet && stopSet.has(i)) cls += selected.dir === "S" ? " is-stop-s" : " is-stop-n";
      return cls;
    });

    var plotted = pack.active.map(function (ev) {
      var pn = getPointAndNormal(ev.currentLen);
      var side = ev.train.dir === "S" ? 1 : -1;
      return {
        train: ev.train,
        fromIdx: ev.fromIdx,
        toIdx: ev.toIdx,
        nextArrMin: ev.nextArrMin,
        overallProgress: ev.overallProgress,
        x: pn.x + pn.wx * 6.5 * side,
        y: pn.y + pn.wy * 6.5 * side,
        ly: pn.y + pn.wy * 6.5 * side,
        isSelected: ev.train.no === state.selectedTrainNo
      };
    });

    var groups = d3.select("#layerTrains").selectAll("g.train-marker")
      .data(plotted, function (d) { return d.train.no; })
      .join(function (enter) {
        var g = enter.append("g");
        g.append("circle").attr("class", "train-hit").attr("r", 12);
        g.append("circle").attr("class", "train-pulse");
        g.append("circle").attr("class", "train-dot");
        return g;
      })
      .attr("class", function (d) {
        return "train-marker " + (d.train.dir === "S" ? "dir-s" : "dir-n") + (d.isSelected ? " is-selected" : "");
      })
      .attr("transform", function (d) { return "translate(" + d.x.toFixed(1) + "," + d.y.toFixed(1) + ")"; })
      .on("click", function (event, d) { event.stopPropagation(); selectTrain(d.train.no); })
      .on("mouseenter", function (event, d) { showTooltip(event, d); })
      .on("mousemove", moveTooltip)
      .on("mouseleave", hideTooltip);

    groups.select(".train-pulse").attr("r", function (d) { return d.isSelected ? 8 : 0; });
    groups.select(".train-dot").attr("r", function (d) {
      if (d.isSelected) return 6.2;
      return d.train.cat === "express" ? 5 : 4.2;
    });

    var labelsLayer = d3.select("#layerTrainLabels");
    if (state.showLabels) {
      var south = plotted.filter(function (d) { return d.train.dir === "S"; });
      var north = plotted.filter(function (d) { return d.train.dir === "N"; });
      resolveLabelCollisions(south);
      resolveLabelCollisions(north);
      labelsLayer.selectAll("g.train-pill")
        .data(south.concat(north), function (d) { return d.train.no; })
        .join(function (enter) {
          var g = enter.append("g");
          g.append("line").attr("class", "pill-leader");
          g.append("rect").attr("class", "pill-hit");
          g.append("rect").attr("class", "pill-bg");
          g.append("text").attr("class", "pill-text");
          return g;
        })
        .attr("class", function (d) {
          return "train-pill " + (d.train.dir === "S" ? "dir-s" : "dir-n") + (d.isSelected ? " is-selected" : "");
        })
        .on("click", function (event, d) { event.stopPropagation(); selectTrain(d.train.no); })
        .on("mouseenter", function (event, d) { showTooltip(event, d); })
        .on("mousemove", moveTooltip)
        .on("mouseleave", hideTooltip)
        .each(function (d) {
          var g = d3.select(this);
          var isS = d.train.dir === "S";
          var pillX = isS ? southX : northX;
          var pillY = d.ly - PILL_H / 2;
          g.select(".pill-leader")
            .attr("x1", d.x).attr("y1", d.y)
            .attr("x2", isS ? pillX + PILL_W : pillX).attr("y2", d.ly);
          g.select(".pill-hit")
            .attr("x", pillX - 2).attr("y", pillY - 3)
            .attr("width", PILL_W + 4).attr("height", PILL_H + 6);
          g.select(".pill-bg")
            .attr("x", pillX).attr("y", pillY)
            .attr("width", PILL_W).attr("height", PILL_H).attr("rx", 2);
          g.select(".pill-text")
            .attr("x", pillX + PILL_W / 2).attr("y", d.ly + 4)
            .attr("text-anchor", "middle")
            .text((isS ? "▼" : "▲") + d.train.no);
        });
    } else {
      labelsLayer.selectAll("*").remove();
    }

    var now = performance.now();
    if (lastListRenderMin < 0 || now - lastListRenderTs >= 200) {
      lastListRenderMin = t;
      lastListRenderTs = now;
      renderActiveList(pack.active);
      if (state.selectedTrainNo || state.selectedStationIdx !== null) renderInspector();
    }
  }

  function createTrainRow(ev) {
    var train = ev.train;
    var origin = STATIONS[train.stops[0][0]].name;
    var dest = STATIONS[train.stops[train.stops.length - 1][0]].name;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "train-row";
    btn.dataset.trainNo = train.no;
    btn.dataset.dir = train.dir;
    btn.innerHTML =
      '<span class="train-no">' + (train.dir === "S" ? "▼ " : "▲ ") + esc(train.no) + "</span>" +
      '<span class="cat-badge cat-' + esc(train.cat) + '">' + esc(CAT_LABEL[train.cat] || "班次") + "</span>" +
      '<span class="train-route">' + esc(origin) + " → " + esc(dest) + "</span>" +
      '<span class="train-next"></span>' +
      '<span class="meter" aria-hidden="true"><span></span></span>';
    return btn;
  }

  function updateTrainRow(btn, ev) {
    var train = ev.train;
    var nextName = STATIONS[ev.toIdx].name;
    var pct = Math.round(ev.overallProgress * 100);
    var pressed = train.no === state.selectedTrainNo ? "true" : "false";
    if (btn.getAttribute("aria-pressed") !== pressed) btn.setAttribute("aria-pressed", pressed);
    var nextEl = btn.querySelector(".train-next");
    var nextText = "下站 " + nextName + " " + formatMin(ev.nextArrMin);
    if (nextEl && nextEl.textContent !== nextText) nextEl.textContent = nextText;
    var barEl = btn.querySelector(".meter > span");
    var widthStr = pct + "%";
    if (barEl && barEl.style.width !== widthStr) barEl.style.width = widthStr;
  }

  function renderActiveList(active) {
    var container = document.getElementById("activeTrainList");
    document.getElementById("listCountBadge").textContent = active.length + " 班";
    if (!active.length) {
      if (!container.querySelector(".list-empty")) {
        var actions = '<div class="list-empty-actions">';
        if (hasActiveFilter()) actions += '<button type="button" class="swiss-btn" data-empty-action="reset">重設篩選</button>';
        actions += '<button type="button" class="swiss-btn" data-empty-action="next">跳至下一班</button></div>';
        container.innerHTML = '<div class="list-empty"><p>這個時刻、這個篩選下沒有行駛中的列車。</p>' + actions + "</div>";
      }
      return;
    }
    var emptyEl = container.querySelector(".list-empty");
    if (emptyEl) emptyEl.remove();

    var sorted = active.slice().sort(function (a, b) {
      if (a.train.dir !== b.train.dir) return a.train.dir === "S" ? -1 : 1;
      return a.train.stops[0][1] - b.train.stops[0][1];
    });

    var existing = new Map();
    var nodes = container.querySelectorAll(":scope > .train-row[data-train-no]");
    for (var i = 0; i < nodes.length; i++) {
      existing.set(nodes[i].dataset.trainNo, nodes[i]);
    }
    var keep = new Set();
    var cursor = container.firstElementChild;
    for (var j = 0; j < sorted.length; j++) {
      var ev = sorted[j];
      var no = ev.train.no;
      keep.add(no);
      var row = existing.get(no) || createTrainRow(ev);
      updateTrainRow(row, ev);
      if (row !== cursor) {
        container.insertBefore(row, cursor);
      } else {
        cursor = cursor.nextElementSibling;
      }
    }
    existing.forEach(function (node, key) {
      if (!keep.has(key)) node.remove();
    });
  }

  function selectTrain(trainNo) {
    state.selectedStationIdx = null;
    state.selectedTrainNo = state.selectedTrainNo === trainNo ? null : trainNo;
    lastListRenderMin = -1;
    renderInspector();
    renderFrame();
  }

  var lastInspectorKey = "";

  function renderInspector() {
    var card = document.getElementById("inspectorCard");
    var header = document.getElementById("inspectorHeader");
    var body = document.getElementById("inspectorBody");
    if (state.selectedTrainNo) {
      var train = dayTrains.find(function (item) { return item.no === state.selectedTrainNo; });
      if (!train) { card.hidden = true; lastInspectorKey = ""; return; }
      var firstT = train.stops[0][1];
      var lastT = train.stops[train.stops.length - 1][1];
      var t = state.currentMin;
      var statusText = t < firstT ? "尚未發車" : (t > lastT ? "已抵達終點" : "行駛中");
      var key = "train:" + state.dayKey + ":" + train.no;
      card.hidden = false;
      card.dataset.kind = train.dir === "S" ? "s" : "n";
      if (lastInspectorKey !== key) {
        lastInspectorKey = key;
        header.innerHTML =
          '<div class="inspector-title"><span class="train-no">' + (train.dir === "S" ? "南下 ▼ " : "北上 ▲ ") + esc(train.no) + "</span>" +
          '<span class="cat-badge cat-' + esc(train.cat) + '">' + esc(CAT_LABEL[train.cat] || "班次") + "</span>" +
          '<span class="num" id="inspectorStatus">' + statusText + "</span></div>" +
          '<p class="inspector-route">' + esc(STATIONS[train.stops[0][0]].name) + " " + formatMin(firstT) +
          " → " + esc(STATIONS[train.stops[train.stops.length - 1][0]].name) + " " + formatMin(lastT) +
          " · 停靠 " + train.stops.length + " 站</p>";
        body.innerHTML = '<div class="stops">' + train.stops.map(function (stop, idx) {
          var passed = t >= stop[1];
          return '<div class="stop-row' + (passed ? " is-passed" : "") + '" data-stop-idx="' + idx + '"><span class="stop-name"><i class="dot" aria-hidden="true"></i>' +
            esc(STATIONS[stop[0]].name) + '</span><span class="num">' + formatMin(stop[1]) + "</span></div>";
        }).join("") + "</div>";
      } else {
        var stEl = document.getElementById("inspectorStatus");
        if (stEl && stEl.textContent !== statusText) stEl.textContent = statusText;
        var stopRows = body.querySelectorAll(".stop-row[data-stop-idx]");
        for (var sIdx = 0; sIdx < stopRows.length && sIdx < train.stops.length; sIdx++) {
          stopRows[sIdx].classList.toggle("is-passed", t >= train.stops[sIdx][1]);
        }
      }
      return;
    }
    if (state.selectedStationIdx !== null) {
      var station = STATIONS[state.selectedStationIdx];
      var now = state.currentMin;
      var stKey = "station:" + state.dayKey + ":" + state.selectedStationIdx;
      card.hidden = false;
      card.dataset.kind = "station";
      if (lastInspectorKey !== stKey) {
        lastInspectorKey = stKey;
        header.innerHTML =
          '<div class="inspector-title"><span class="train-route">高鐵' + esc(station.name) + '站</span>' +
          '<span class="num">' + esc(station.en) + " · " + station.km + " km</span></div>" +
          '<p class="inspector-route">前後 30 分鐘內停靠的班次</p>';
        body.innerHTML = '<div class="near-list"></div>';
      }
      var nearby = [];
      dayTrains.forEach(function (train) {
        var found = train.stops.find(function (stop) { return stop[0] === state.selectedStationIdx; });
        if (found && Math.abs(found[1] - now) <= 30) nearby.push({ train: train, stopMin: found[1] });
      });
      nearby.sort(function (a, b) { return a.stopMin - b.stopMin; });
      if (!nearby.length) {
        if (!body.querySelector(".empty-note")) {
          body.innerHTML = '<p class="empty-note">這 30 分鐘內沒有停靠班次。</p>';
        }
        return;
      }
      var listEl = body.querySelector(".near-list");
      if (!listEl) {
        body.innerHTML = '<div class="near-list"></div>';
        listEl = body.querySelector(".near-list");
      }
      var prevNodes = new Map();
      listEl.querySelectorAll(":scope > .near-row[data-train-no]").forEach(function (n) {
        prevNodes.set(n.dataset.trainNo, n);
      });
      var keepNear = new Set();
      var nearCursor = listEl.firstElementChild;
      nearby.forEach(function (item) {
        var no = item.train.no;
        keepNear.add(no);
        var btn = prevNodes.get(no);
        if (!btn) {
          var dest = STATIONS[item.train.stops[item.train.stops.length - 1][0]].name;
          btn = document.createElement("button");
          btn.type = "button";
          btn.className = "near-row";
          btn.dataset.dir = item.train.dir;
          btn.dataset.trainNo = no;
          btn.innerHTML =
            '<span class="stop-name"><span class="train-no">' + (item.train.dir === "S" ? "▼ " : "▲ ") + esc(no) + "</span>" +
            (item.train.dir === "S" ? "南下" : "北上") + "往" + esc(dest) + "</span>" +
            '<span class="num">' + formatMin(item.stopMin) + "</span>";
        }
        var timeSpan = btn.querySelector(".num");
        if (timeSpan) timeSpan.classList.toggle("is-past", item.stopMin < now);
        if (btn !== nearCursor) listEl.insertBefore(btn, nearCursor);
        else nearCursor = nearCursor.nextElementSibling;
      });
      prevNodes.forEach(function (node, key) {
        if (!keepNear.has(key)) node.remove();
      });
      return;
    }
    card.hidden = true;
    lastInspectorKey = "";
  }

  function showTooltip(event, ev) {
    var tip = document.getElementById("trainTooltip");
    var train = ev.train;
    var isS = train.dir === "S";
    var origin = STATIONS[train.stops[0][0]].name;
    var dest = STATIONS[train.stops[train.stops.length - 1][0]].name;
    tip.innerHTML =
      '<b class="' + (isS ? "dir-s" : "dir-n") + '">' + (isS ? "南下 ▼ " : "北上 ▲ ") + esc(train.no) + " · " + esc(CAT_LABEL[train.cat] || "") + "</b>" +
      "<p>" + esc(origin) + " → " + esc(dest) + "</p>" +
      "<p>目前 " + esc(STATIONS[ev.fromIdx].name) + " → " + esc(STATIONS[ev.toIdx].name) + "</p>" +
      "<p>下站 " + esc(STATIONS[ev.toIdx].name) + " " + formatMin(ev.nextArrMin) + "</p>";
    tip.hidden = false;
    moveTooltip(event);
  }

  function moveTooltip(event) {
    var tip = document.getElementById("trainTooltip");
    var tipH = tip.offsetHeight || 96;
    var tipW = tip.offsetWidth || 240;
    var x = Math.max(12, Math.min(window.innerWidth - tipW - 12, event.clientX + 14));
    var y = Math.max(12, Math.min(window.innerHeight - tipH - 12, event.clientY - 14));
    tip.style.left = x + "px";
    tip.style.top = y + "px";
  }

  function hideTooltip() {
    document.getElementById("trainTooltip").hidden = true;
  }

  function renderSparkline() {
    var series = computeDensitySeries(dayTrains);
    var south = dayTrains.filter(function (train) { return train.dir === "S"; }).length;
    document.getElementById("dayCount").textContent = String(dayTrains.length);
    document.getElementById("daySummaryText").textContent =
      "南 " + south + " · 北 " + (dayTrains.length - south) + " · 尖峰 " + series.peak;
    var svg = d3.select("#densitySparkline");
    svg.selectAll("*").remove();
    var w = 1000;
    var h = 36;
    svg.attr("viewBox", "0 0 " + w + " " + h).attr("preserveAspectRatio", "none");
    var xScale = d3.scaleLinear().domain([START_MIN, END_MIN]).range([0, w]);
    var yScale = d3.scaleLinear().domain([0, Math.max(1, series.peak * 1.1)]).range([h - 2, 3]);
    var area = d3.area().x(function (d) { return xScale(d.m); }).y0(h).y1(function (d) { return yScale(d.c); }).curve(d3.curveMonotoneX);
    var line = d3.line().x(function (d) { return xScale(d.m); }).y(function (d) { return yScale(d.c); }).curve(d3.curveMonotoneX);
    svg.append("path").attr("class", "spark-area").datum(series.bins).attr("d", area);
    svg.append("path").attr("class", "spark-line").datum(series.bins).attr("d", line);
  }

  function updatePlayButton() {
    var button = document.getElementById("playPauseBtn");
    button.setAttribute("aria-pressed", state.playing ? "true" : "false");
    document.getElementById("playPauseText").textContent = state.playing ? "暫停" : "播放";
  }

  function tick(ts) {
    if (document.hidden) {
      lastFrameTs = null;
      rafId = requestAnimationFrame(tick);
      return;
    }
    if (lastFrameTs === null) lastFrameTs = ts;
    var dtSec = Math.min(0.1, (ts - lastFrameTs) / 1000);
    lastFrameTs = ts;
    if (state.playing) {
      if (state.loopPauseTimer > 0) {
        state.loopPauseTimer -= dtSec;
        if (state.loopPauseTimer <= 0) {
          state.currentMin = START_MIN;
          lastListRenderMin = -1;
        }
      } else {
        state.currentMin += dtSec * BASE_MIN_PER_SEC * state.speed;
        if (state.currentMin >= END_MIN) {
          state.currentMin = END_MIN;
          if (state.loop) state.loopPauseTimer = 1.2;
          else {
            state.playing = false;
            updatePlayButton();
          }
        }
      }
      if (activePointers.size === 0) renderFrame();
    }
    rafId = requestAnimationFrame(tick);
  }

  function notePointerDown(event) {
    activePointers.add(event.pointerId);
  }

  function notePointerEnd(event) {
    if (!activePointers.has(event.pointerId)) return;
    activePointers.delete(event.pointerId);
    if (activePointers.size === 0) {
      requestAnimationFrame(function () {
        if (activePointers.size === 0 && state.playing) renderFrame();
      });
    }
  }

  function onTap(el, handler) {
    var suppressClick = false;
    var timer = 0;
    var tracking = false;
    var startX = 0;
    var startY = 0;
    el.addEventListener("pointerdown", function (event) {
      if (event.pointerType === "mouse" || event.button !== 0) return;
      tracking = true;
      startX = event.clientX;
      startY = event.clientY;
    });
    el.addEventListener("pointerup", function (event) {
      if (!tracking || event.pointerType === "mouse" || event.button !== 0) return;
      tracking = false;
      if (Math.hypot(event.clientX - startX, event.clientY - startY) > 12) return;
      suppressClick = true;
      clearTimeout(timer);
      timer = setTimeout(function () { suppressClick = false; }, 450);
      handler(event);
    });
    el.addEventListener("pointercancel", function () { tracking = false; });
    el.addEventListener("click", function (event) {
      if (suppressClick && event.detail !== 0) {
        suppressClick = false;
        clearTimeout(timer);
        return;
      }
      suppressClick = false;
      handler(event);
    });
  }

  function onTapDelegate(root, selector, handler) {
    var suppressClick = false;
    var timer = 0;
    var tracking = false;
    var startX = 0;
    var startY = 0;
    root.addEventListener("pointerdown", function (event) {
      if (event.pointerType === "mouse" || event.button !== 0) return;
      if (!event.target.closest || !event.target.closest(selector)) return;
      tracking = true;
      startX = event.clientX;
      startY = event.clientY;
    });
    root.addEventListener("pointerup", function (event) {
      if (!tracking || event.pointerType === "mouse" || event.button !== 0) return;
      tracking = false;
      var button = event.target.closest && event.target.closest(selector);
      if (!button || !root.contains(button)) return;
      if (Math.hypot(event.clientX - startX, event.clientY - startY) > 12) return;
      suppressClick = true;
      clearTimeout(timer);
      timer = setTimeout(function () { suppressClick = false; }, 450);
      handler(button, event);
    });
    root.addEventListener("pointercancel", function () { tracking = false; });
    root.addEventListener("click", function (event) {
      var button = event.target.closest && event.target.closest(selector);
      if (!button || !root.contains(button)) return;
      if (suppressClick && event.detail !== 0) {
        suppressClick = false;
        clearTimeout(timer);
        return;
      }
      suppressClick = false;
      handler(button, event);
    });
  }

  function bindEvents() {
    document.addEventListener("pointerdown", notePointerDown, true);
    document.addEventListener("pointerup", notePointerEnd);
    document.addEventListener("pointercancel", notePointerEnd);
    window.addEventListener("blur", function () { activePointers.clear(); });
    onTap(document.getElementById("playPauseBtn"), function () {
      if (!state.playing && state.currentMin >= END_MIN) state.currentMin = START_MIN;
      state.playing = !state.playing;
      state.loopPauseTimer = 0;
      updatePlayButton();
    });
    onTap(document.getElementById("restartBtn"), function () {
      state.currentMin = START_MIN;
      state.loopPauseTimer = 0;
      state.playing = true;
      lastListRenderMin = -1;
      updatePlayButton();
      renderFrame();
    });
    onTap(document.getElementById("loopToggleBtn"), function () {
      state.loop = !state.loop;
      var button = document.getElementById("loopToggleBtn");
      button.setAttribute("aria-pressed", state.loop ? "true" : "false");
      button.textContent = state.loop ? "循環：開" : "循環：關";
    });
    document.getElementById("timeSlider").addEventListener("input", function (event) {
      state.currentMin = parseFloat(event.target.value);
      state.loopPauseTimer = 0;
      lastListRenderMin = -1;
      renderFrame();
    });
    document.querySelectorAll("[data-speed]").forEach(function (button) {
      onTap(button, function () {
        state.speed = parseFloat(button.dataset.speed);
        pressOnly("#timeline [data-speed]", "data-speed", button.dataset.speed);
      });
    });
    document.querySelectorAll("[data-day]").forEach(function (button) {
      onTap(button, function () {
        state.dayKey = button.dataset.day;
        dayTrains = getDayTrains(state.dayKey);
        syncDayBounds();
        if (state.selectedTrainNo && !dayTrains.some(function (train) { return train.no === state.selectedTrainNo; })) {
          state.selectedTrainNo = null;
        }
        pressOnly(".days [data-day]", "data-day", state.dayKey);
        lastListRenderMin = -1;
        renderSparkline();
        renderInspector();
        renderFrame();
      });
    });
    document.querySelectorAll(".map-tools [data-dir]").forEach(function (button) {
      onTap(button, function () {
        state.dirFilter = button.dataset.dir;
        pressOnly(".map-tools [data-dir]", "data-dir", state.dirFilter);
        lastListRenderMin = -1;
        renderFrame();
      });
    });
    document.querySelectorAll(".cats [data-cat]").forEach(function (button) {
      onTap(button, function () {
        state.catFilter = button.dataset.cat;
        pressOnly(".cats [data-cat]", "data-cat", state.catFilter);
        lastListRenderMin = -1;
        renderFrame();
      });
    });
    onTap(document.getElementById("toggleLabelsBtn"), function () {
      state.showLabels = !state.showLabels;
      var btn = document.getElementById("toggleLabelsBtn");
      btn.setAttribute("aria-pressed", state.showLabels ? "true" : "false");
      btn.textContent = state.showLabels ? "車次：開" : "車次：關";
      renderFrame();
    });
    var resetFilterBtn = document.getElementById("resetFilterBtn");
    if (resetFilterBtn) onTap(resetFilterBtn, resetFilters);
    document.querySelectorAll("[data-jump]").forEach(function (button) {
      onTap(button, function () {
        var targetMin = parseFloat(button.dataset.jump);
        state.currentMin = Math.max(START_MIN, Math.min(END_MIN, targetMin));
        state.loopPauseTimer = 0;
        lastListRenderMin = -1;
        renderFrame();
      });
    });
    var sparkEl = document.getElementById("sparkScrub");
    if (sparkEl) {
      var scrubbing = false;
      function scrubAt(clientX) {
        var rect = sparkEl.getBoundingClientRect();
        if (rect.width <= 0) return;
        var ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        state.currentMin = START_MIN + ratio * (END_MIN - START_MIN);
        state.loopPauseTimer = 0;
        lastListRenderMin = -1;
        renderFrame();
      }
      sparkEl.addEventListener("pointerdown", function (event) {
        scrubbing = true;
        if (sparkEl.setPointerCapture) sparkEl.setPointerCapture(event.pointerId);
        scrubAt(event.clientX);
      });
      sparkEl.addEventListener("pointermove", function (event) {
        if (!scrubbing) return;
        scrubAt(event.clientX);
      });
      sparkEl.addEventListener("pointerup", function () { scrubbing = false; });
      sparkEl.addEventListener("pointercancel", function () { scrubbing = false; });
    }
    onTap(document.getElementById("closeInspectorBtn"), function () {
      state.selectedTrainNo = null;
      state.selectedStationIdx = null;
      lastListRenderMin = -1;
      renderInspector();
      renderFrame();
    });
    onTapDelegate(document.getElementById("activeTrainList"), ".train-row", function (button) {
      selectTrain(button.dataset.trainNo);
    });
    onTapDelegate(document.getElementById("activeTrainList"), "[data-empty-action]", function (button) {
      if (button.dataset.emptyAction === "reset") resetFilters();
      else if (button.dataset.emptyAction === "next") jumpToNextMatchingTrain();
    });
    onTapDelegate(document.getElementById("inspectorBody"), "[data-train-no]", function (button) {
      selectTrain(button.dataset.trainNo);
    });
    window.addEventListener("keydown", function (event) {
      if (event.code === "Space" && event.target.tagName !== "INPUT" && event.target.tagName !== "BUTTON" && event.target.tagName !== "A") {
        event.preventDefault();
        document.getElementById("playPauseBtn").click();
      }
      if (event.code === "Escape") {
        state.selectedTrainNo = null;
        state.selectedStationIdx = null;
        hideTooltip();
        lastListRenderMin = -1;
        renderInspector();
        renderFrame();
      }
    });
    window.addEventListener("resize", renderTicks);
    var mapObserver = new ResizeObserver(function () {
      buildMap();
      renderFrame();
    });
    mapObserver.observe(document.getElementById("mapStage"));
  }

  function init() {
    pressOnly(".days [data-day]", "data-day", state.dayKey);
    dayTrains = getDayTrains(state.dayKey);
    syncDayBounds();
    state.currentMin = Math.max(START_MIN, Math.min(END_MIN, DEFAULT_START_MIN));
    bindEvents();
    renderSparkline();
    updatePlayButton();
    renderFrame();
    rafId = requestAnimationFrame(tick);
  }

  window.addEventListener("DOMContentLoaded", init);
})();
