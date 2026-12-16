// Ground-plane navigation in metres. s increases downhill, as it does in Course.
const AnimalNavigation = (() => {
  const sliceSize = 1, rowStep = 4, rowCount = 10, laneStep = 1.5;
  const sample = {};
  const create = (radius, { throughCaves = false, treeCrowns = false } = {}) =>
    ({ radius, throughCaves, treeCrowns, field: null, turn: 1 });

  function observe(nav, x, s) {
    const previous = nav.field;
    const raceIce = !Course.expedition && typeof Rings !== 'undefined' && Rings.iceCourse();
    if (previous?.course === Course.segs && previous.raceIce === raceIce &&
        Math.abs(s - previous.s) < 12 && Math.abs(x - previous.x) < 9) return previous;
    const field = { course: Course.segs, raceIce, x, s, slices: new Map(), boxes: [], trees: [], features: new Set(), caves: [] };
    const min = s - 27, max = s + 57;
    const box = (left, right, start, end) => {
      if (end >= min && start <= max && left <= x + 47 && right >= x - 47) field.boxes.push({ left, right, start, end });
    };
    if (Course.expedition || raceIce) {
      for (const segment of Expedition.nearby(s, s - min, max - s)) {
        const { cave, ice, blocks } = segment.expedition || { blocks: Rings.iceBlocks(segment) };
        if (cave && cave.start < max && cave.end > min) field.caves.push(cave);
        for (const block of blocks || []) {
          if (Math.abs(block.s - s) > 67) continue;
          const [left, right, far, near] = Expedition.blockSurface(block).bounds;
          box(left, right, -near, -far);
        }
        for (const spike of ice || []) {
          const center = Expedition.center(cave, spike.s) + spike.u;
          // Reserve space for a falling spire and its fragments even if the skier already left this section.
          const radius = Math.max(0.8, 1.25 * spike.radius);
          box(center - radius, center + radius, spike.s - radius, spike.s + radius);
        }
      }
    }
    Course.segAt(max);
    for (let i = Math.floor(min / 32); i <= Math.floor(max / 32); i++) {
      for (const feature of Course.feats.get(i) || []) field.features.add(feature);
    }
    Course.treesInBounds(x - 47, x + 47, -max, -min, tree => {
      if (nav.treeCrowns) {
        // Spruce boughs in a bear's height reach beyond the trunk, especially on young trees.
        field.trees.push({ x: tree.x, s: -tree.z, radius: nav.radius + tree.r });
      } else {
        const radius = 0.20 + tree.h * 0.016;
        box(tree.x - radius, tree.x + radius, -tree.z - radius, -tree.z + radius);
      }
    });
    nav.field = field;
    return field;
  }

  function slice(nav, id) {
    const field = nav.field;
    let row = field.slices.get(id);
    if (row) return row;
    const s = (id + 0.5) * sliceSize, radius = nav.radius;
    const road = Course.at(s, sample);
    row = { left: -Infinity, right: Infinity, blocked: [] };
    const block = (left, right) => row.blocked.push([left - radius, right + radius]);
    const halfSlice = sliceSize * 0.5;
    for (const rock of field.boxes) {
      if (s >= rock.start - radius - halfSlice && s <= rock.end + radius + halfSlice) block(rock.left, rock.right);
    }
    for (const tree of field.trees) {
      const depth = Math.max(0, Math.abs(s - tree.s) - halfSlice);
      if (depth >= tree.radius) continue;
      const width = Math.sqrt(tree.radius * tree.radius - depth * depth);
      row.blocked.push([tree.x - width, tree.x + width]);
    }
    for (const feature of field.features) {
      let start = feature.s, end = feature.s + feature.len, width;
      if (feature.kind === 'rock') {
        start = feature.cs - 2.25 * feature.rad; end = feature.cs + feature.rad;
        width = feature.rad;
      } else if (feature.kind === 'drop') {
        end = Math.max(end, feature.lip + 15); width = 0.5 * feature.wid + 5.5;
      } else {
        end += 19; width = feature.mark ? 0.5 * feature.wid + 3.3 : feature.wid;
      }
      if (s + radius + halfSlice >= start && s - radius - halfSlice <= end) {
        block(road.cx + feature.u - width - 0.35, road.cx + feature.u + width + 0.35);
      }
    }
    for (const cave of field.caves) {
      if (s < cave.start - radius - halfSlice || s > cave.end + radius + halfSlice) continue;
      const frame = Expedition.frame(cave, clamp(s, cave.start, cave.end));
      if (nav.throughCaves) {
        // The arch, its hanging ice and the narrowing at a bend all need clearance above the feet.
        row.left = frame.x - 0.83 * frame.left + radius;
        row.right = frame.x + 0.83 * frame.right - radius;
      } else {
        block(frame.x - frame.left - frame.shell - 0.4, frame.x + frame.right + frame.shell + 0.4);
      }
    }
    field.slices.set(id, row);
    return row;
  }

  function clear(nav, x, s) {
    const { left, right, blocked } = slice(nav, Math.floor(s / sliceSize));
    return x >= left && x <= right && !blocked.some(([a, b]) => x >= a && x <= b);
  }

  function sweep(nav, x, s, toX, toS) {
    if (toS < s) return sweep(nav, toX, toS, x, s);
    const span = toS - s, first = Math.floor(s / sliceSize), last = Math.floor(toS / sliceSize);
    // Test the full lateral interval crossed inside each strip, including its boundaries.
    for (let id = first; id <= last; id++) {
      const from = id === first ? x : lerp(x, toX, (id * sliceSize - s) / span);
      const to = id === last ? toX : lerp(x, toX, ((id + 1) * sliceSize - s) / span);
      const low = Math.min(from, to), high = Math.max(from, to);
      const row = slice(nav, id);
      if (low < row.left || high > row.right || row.blocked.some(([a, b]) => high >= a && low <= b)) return false;
    }
    return true;
  }

  function spawn(nav, x, s, side = 1) {
    observe(nav, x, s);
    if (clear(nav, x, s)) return { x, s };
    // Only used before an animal first appears. Favour the side of its encounter.
    for (let d = 0.75; d <= 34; d += 0.75) {
      if (clear(nav, x + d * side, s)) return { x: x + d * side, s };
      if (clear(nav, x - d * side, s)) return { x: x - d * side, s };
    }
    return null;
  }

  function lanes(nav, s, center, width) {
    const row = slice(nav, Math.floor(s / sliceSize));
    if (row.lanes) return row.lanes;
    const left = Math.max(row.left, center - width), right = Math.min(row.right, center + width);
    const blocked = row.blocked.filter(([a, b]) => b >= left && a <= right).sort((a, b) => a[0] - b[0]);
    const result = [];
    function addGap(a, b) {
      const span = b - a;
      if (span <= 0.02) return;
      const padding = Math.min(0.14, span * 0.25);
      const first = Math.ceil((a + padding - center) / laneStep);
      const last = Math.floor((b - padding - center) / laneStep);
      // Use the actual opening if it is too narrow to contain a regular lane.
      if (first > last) result.push((a + b) * 0.5);
      else {
        for (let i = first; i <= last; i++) result.push(center + i * laneStep);
        if (result[result.length - 1] < b - padding - laneStep * 0.6) result.push(b - padding);
      }
    }
    let next = left;
    for (const [a, b] of blocked) {
      addGap(next, a);
      next = Math.max(next, b);
    }
    addGap(next, right);
    row.lanes = result;
    return result;
  }

  function route(nav, x, s, offset, previous = [], sidestep = false) {
    observe(nav, x, s);
    const start = { x, s, cost: 0, parent: null };
    let row = [start], best = start;
    if (sidestep) {
      for (let d = -15; d <= 15; d += laneStep) {
        if (d !== 0 && sweep(nav, x, s, x + d, s)) row.push({ x: x + d, s, cost: Math.abs(d) * 0.95 + 1, parent: start });
      }
    }
    // Search consecutive cross-sections of the snow. A lane is useful only if the
    // whole segment to it is clear and its sidestep is achievable at a run.
    const firstDepth = Math.floor(s / rowStep) * rowStep + rowStep;
    for (let j = 0; j < rowCount; j++) {
      const depth = firstDepth + j * rowStep, road = Course.at(depth, sample);
      const center = road.cx, width = Math.min(18, road.hw - nav.radius);
      const preferred = clamp(offset, -width, width);
      const lastPlan = previous.find(point => point.s >= depth);
      const next = [];
      let lowest = Infinity;
      for (const lane of lanes(nav, depth, center, width)) {
        let score = Infinity, parent;
        for (const from of row) {
          const dx = Math.abs(lane - from.x);
          const cost = from.cost + dx * 0.32;
          if (dx > 4.65 || cost >= score || !sweep(nav, from.x, from.s, lane, depth)) continue;
          score = cost; parent = from;
        }
        if (!parent) continue;
        score += Math.abs(lane - center - preferred) * 0.13 + (lastPlan ? Math.abs(lane - lastPlan.x) * 0.065 : 0);
        const node = { x: lane, s: depth, cost: score, parent };
        next.push(node);
        if (score < lowest) { best = node; lowest = score; }
      }
      if (!next.length) break;
      row = next;
    }
    if (best === start && !sidestep) return route(nav, x, s, offset, previous, true);
    const path = [];
    for (let node = best; node; node = node.parent) path.push({ x: node.x, s: node.s });
    return path.reverse();
  }

  function guide(path, x, s) {
    return path.find((point, index) => index > 0 &&
      (point.s > s + 1e-5 || (Math.abs(point.s - s) < 1e-5 && Math.abs(point.x - x) > 1e-5))) ||
      path[path.length - 1];
  }

  const forestStep = 1.6, forestReach = 30;
  const neighbours = [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [0, -1]];
  function forestRoute(nav, x, s, toX, toS) {
    observe(nav, x, s);
    const goalX = clamp(toX, x - forestReach, x + forestReach);
    const goalS = clamp(toS, s, s + forestReach);
    const target = { x: goalX, s: goalS };
    const start = { x, s, gx: 0, gs: 0, travel: 0, left: Math.hypot(goalX - x, goalS - s), parent: null };
    if (sweep(nav, x, s, goalX, goalS)) return [start, target];

    // Look for a gap in the trees, including sideways steps and short uphill detours.
    // If the goal is blocked, keep the closest reachable spot so the bear waits at the edge.
    const open = [start], costs = new Map([[0, 0]]);
    let best = start;
    for (let budget = 260; open.length && budget > 0; budget--) {
      let index = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].travel + open[i].left < open[index].travel + open[index].left) index = i;
      }
      const node = open[index];
      open[index] = open[open.length - 1];
      open.pop();
      if (node.travel > costs.get(node.gs * 64 + node.gx)) continue;
      if (node.left < best.left - 0.12) best = node;
      if (node.left < 2.5 * forestStep && sweep(nav, node.x, node.s, goalX, goalS)) {
        best = { ...target, parent: node };
        break;
      }
      for (const [dx, ds] of neighbours) {
        const gx = node.gx + dx, gs = node.gs + ds, nx = x + gx * forestStep, ns = s + gs * forestStep;
        if (Math.abs(nx - x) > forestReach || ns > goalS || ns < s - 8) continue;
        const key = gs * 64 + gx, travel = node.travel + forestStep * Math.hypot(dx, ds) + (ds < 0 ? 0.34 : 0);
        if (travel >= (costs.get(key) ?? Infinity) || !sweep(nav, node.x, node.s, nx, ns)) continue;
        costs.set(key, travel);
        open.push({ x: nx, s: ns, gx, gs, travel, left: Math.hypot(goalX - nx, goalS - ns), parent: node });
      }
    }
    const path = [];
    for (let node = best; node; node = node.parent) path.push({ x: node.x, s: node.s });
    path.reverse();
    const waypoints = [path[0]];
    for (let i = 0; i < path.length - 1;) {
      const from = path[i];
      let next = i + 1;
      for (let j = next + 1; j < path.length && j <= i + 6; j++) {
        if (sweep(nav, from.x, from.s, path[j].x, path[j].s)) next = j;
      }
      waypoints.push(path[next]);
      i = next;
    }
    return waypoints;
  }

  function roam(nav, x, s, toX, toS, dt) {
    observe(nav, x, s);
    const dx = toX - x, ds = toS - s;
    const distance = Math.hypot(dx, ds);
    if (distance < 1e-5 || dt <= 0) return { x, s };
    const heading = Math.atan2(dx, ds), horizon = clamp(distance / dt * 0.68, 2.1, 11);
    const directions = [0, nav.turn, -nav.turn, 2 * nav.turn, -2 * nav.turn, 3 * nav.turn, -3 * nav.turn];
    for (const look of [horizon, Math.max(distance, horizon * 0.35)]) {
      for (const turn of directions) {
        const angle = heading + turn * 0.53, ux = Math.sin(angle), us = Math.cos(angle);
        if (!sweep(nav, x, s, x + ux * look, s + us * look)) continue;
        if (turn) nav.turn = Math.sign(turn);
        const step = Math.min(distance, look);
        return { x: x + ux * step, s: s + us * step };
      }
    }
    return { x, s };
  }

  return { create, spawn, sweep, route, guide, forestRoute, roam };
})();
