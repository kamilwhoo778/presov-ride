// Path tracer for the light that has bounced at least once, plus the sky. Sunlight that falls on a surface directly is
// left out: the game draws that itself, with moving shadows.
#include <embree4/rtcore.h>
#include <atomic>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <string>
#include <thread>
#include <vector>
using std::vector;
struct V { float x, y, z; };
static V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static V operator*(V a, float k) { return {a.x * k, a.y * k, a.z * k}; }
static V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static V unit(V a) { return a * (1 / std::sqrt(dot(a, a))); }
template <class T> static vector<T> load(const std::string& f) {
  std::ifstream s(f, std::ios::binary | std::ios::ate); vector<T> d(size_t(s.tellg()) / sizeof(T)); s.seekg(0); s.read((char*)d.data(), d.size() * sizeof(T)); return d;
}
struct Rng { uint32_t s; float operator()() { s = s * 747796405u + 2891336453u; uint32_t w = ((s >> ((s >> 28) + 4)) ^ s) * 277803737u; return float(((w >> 22) ^ w) >> 8) * 5.9604645e-8f; } };

static RTCScene scene;
static vector<float> town, sky;
static const V SUN = unit({SUNX, SUNY, SUNZ}), SUNLIGHT = {2.8f, 2.8f * 0.93f, 2.8f * 0.81f}, LEAF = {0.055f, 0.085f, 0.03f};
static const float SKY = 0.72f; // light of the open sky on level ground, the sun at right angles being 2.8

static V skyAt(V d) {
  float e = std::asin(std::min(1.f, std::max(0.f, d.y))) / 1.5707963f, u = std::atan2(-d.x, d.z) / 6.2831853f + 0.5f;
  int i = std::min(127, std::max(0, int(u * 128))), j = std::min(35, int((1 - e) * 36)); const float* p = &sky[(j * 128 + i) * 3];
  return V{p[0], p[1], p[2]} * SKY;
}
struct Hit { float t; int id; V n; bool back; };
static bool trace(V o, V d, float far, Hit& h, Rng& r) {
  float from = 1e-3f;
  for (int k = 0; k < 24; k++) {
    RTCRayHit q{}; q.ray = {o.x, o.y, o.z, from, d.x, d.y, d.z, 0, far, 0xffffffffu, 0, 0}; q.hit.geomID = RTC_INVALID_GEOMETRY_ID; q.hit.instID[0] = RTC_INVALID_GEOMETRY_ID;
    rtcIntersect1(scene, &q);
    if (q.hit.geomID == RTC_INVALID_GEOMETRY_ID) return false;
    if (q.hit.geomID == 1 && r() < 0.5f) { from = q.ray.tfar + 1e-3f; continue; } // a gap between the leaves
    V n = unit({q.hit.Ng_x, q.hit.Ng_y, q.hit.Ng_z}); h.back = dot(n, d) > 0; h.n = h.back ? n * -1 : n; h.t = q.ray.tfar; h.id = q.hit.geomID == 1 ? -1 : int(q.hit.primID); return true;
  }
  return false;
}
static float sunny(V p, Rng& r) {
  V a = unit(cross(SUN, {0, 1, 0})), b = cross(a, SUN), d = unit(SUN + a * ((r() - 0.5f) * 0.02f) + b * ((r() - 0.5f) * 0.02f)); Hit h; return trace(p, d, 400, h, r) ? 0.f : 1.f;
}
static V around(V n, float u, float v) {
  V a = unit(std::fabs(n.y) > 0.9f ? cross(n, {1, 0, 0}) : cross(n, {0, 1, 0})), b = cross(n, a); float k = std::sqrt(u), t = 6.2831853f * v;
  return unit(a * (k * std::cos(t)) + b * (k * std::sin(t)) + n * std::sqrt(std::max(0.f, 1 - u)));
}
// Light arriving from direction d.
static V arriving(V o, V d, Rng& r, bool& lost) {
  V sum{0, 0, 0}, w{1, 1, 1};
  for (int k = 0; k < 4; k++) {
    Hit h; if (!trace(o, d, 600, h, r)) return sum + w * skyAt(d);
    if (!k && h.back && h.id >= 0) lost = true;
    V c = h.id < 0 ? LEAF : V{town[h.id * 12 + 9], town[h.id * 12 + 10], town[h.id * 12 + 11]}; V p = o + d * h.t + h.n * 0.004f; float f = dot(h.n, SUN);
    w = w * c; if (f > 0) sum = sum + w * SUNLIGHT * (f * sunny(p, r));
    o = p; d = around(h.n, r(), r());
  }
  return sum + w * 0.15f;
}
int main(int, char** v) {
  std::string W = v[1]; int paths = atoi(v[2]);
  town = load<float>(W + "/town.bin"); sky = load<float>(W + "/sky.bin"); auto leaves = load<float>(W + "/leaves.bin");
  RTCDevice dev = rtcNewDevice(nullptr); scene = rtcNewScene(dev);
  auto add = [&](size_t n, auto at) {
    RTCGeometry g = rtcNewGeometry(dev, RTC_GEOMETRY_TYPE_TRIANGLE); float* p = (float*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_VERTEX, 0, RTC_FORMAT_FLOAT3, 12, n * 3); unsigned* q = (unsigned*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_INDEX, 0, RTC_FORMAT_UINT3, 12, n);
    for (size_t i = 0; i < n; i++) for (int j = 0; j < 9; j++) p[i * 9 + j] = at(i, j);
    for (size_t i = 0; i < n * 3; i++) q[i] = unsigned(i);
    rtcCommitGeometry(g); rtcAttachGeometry(scene, g); rtcReleaseGeometry(g);
  };
  add(town.size() / 12, [&](size_t i, int j) { return town[i * 12 + j]; }); add(leaves.size() / 9, [&](size_t i, int j) { return leaves[i * 9 + j]; });
  rtcSetSceneFlags(scene, RTC_SCENE_FLAG_ROBUST); rtcCommitScene(scene);

  int wide, tall, pad, n; float gx, gz, gw, gh, gk; std::ifstream f(W + "/jobs.txt"); f >> wide >> tall >> gx >> gz >> gw >> gh >> gk >> pad >> n;
  struct Point { int at; V p, n; }; vector<Point> list; vector<int> owner(size_t(wide) * tall, -1);
  for (int k = 0; k < n; k++) {
    float ax, az, ux, uz, u0, v0, q; int x, y, w, h; f >> ax >> az >> ux >> uz >> u0 >> v0 >> x >> y >> q >> w >> h;
    for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) { float u = u0 + i / q; int at = (y + j) * wide + x + i; owner[at] = k + 1; list.push_back({at, {ax + ux * u, v0 + j / q, az + uz * u}, {-uz, 0, ux}}); }
  }
  for (int j = 0; j < int(gw * gk); j++) for (int i = 0; i < int(gh * gk); i++) { int at = (pad + j) * wide + pad + i; owner[at] = 0; list.push_back({at, {gx + (j + 0.5f) / gk, 0, gz + (i + 0.5f) / gk}, {0, 1, 0}}); }
  vector<float> out(size_t(wide) * tall * 4, 0.f); std::atomic<size_t> next{0}; printf("%zu points\n", list.size()); fflush(stdout);
  auto work = [&]() {
    for (size_t a; (a = next.fetch_add(4096)) < list.size();) for (size_t i = a; i < std::min(list.size(), a + 4096); i++) {
      Point& q = list[i]; Rng r{uint32_t(i * 2654435761u + 77)}; bool ground = q.n.y > 0.5f; V n = q.n, p = q.p; Hit h;
      // The surface that is really seen here: mouldings and frames stand out from the plane, panes lie behind it.
      // Looked for from outside; where that starting point lies inside a neighbour, from closer by.
      bool seen = false;
      for (float far : {ground ? 2.2f : 1.72f, 1.0f, 0.45f, 0.15f}) {
        V o = p + n * far; if (!trace(o, n * -1, far + (ground ? 0.6f : 0.5f), h, r) || h.id < 0 || h.back || dot(h.n, n) < 0.3f) continue;
        // Panes and gates lie deep in their openings. Their dark points would smear over the wall beside them, so the
        // light of the wall is spread over them instead (see pack.py).
        if (!ground && far - h.t < -0.05f) break;
        p = o + n * -h.t; seen = true; break;
      }
      if (!seen) continue;
      p = p + n * 0.012f; V sum{0, 0, 0}; int lost = 0; float s0 = r(), s1 = r();
      for (int k = 0; k < paths; k++) { bool l = false; float u = s0 + k * 0.7548777f, w = s1 + k * 0.5698403f; V c = arriving(p, around(n, u - std::floor(u), w - std::floor(w)), r, l); if (l) lost++; else sum = sum + c; }
      if (lost > paths * 0.45f) continue;
      float* t = &out[size_t(q.at) * 4]; V e = sum * (1.f / (paths - lost)); t[0] = e.x; t[1] = e.y; t[2] = e.z; t[3] = 1;
    }
  };
  vector<std::thread> crew; for (unsigned i = 0; i < std::thread::hardware_concurrency(); i++) crew.emplace_back(work); for (auto& t : crew) t.join();
  std::ofstream(W + "/light.bin", std::ios::binary).write((char*)out.data(), out.size() * 4); std::ofstream(W + "/owner.bin", std::ios::binary).write((char*)owner.data(), owner.size() * 4);
}
