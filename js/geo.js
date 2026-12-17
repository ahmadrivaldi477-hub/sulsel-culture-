/* =========================================================
   geo.js — Peta Sulawesi Selatan berbasis data GeoJSON.

   Dipakai halaman Peta dan mini-peta di beranda. Batas wilayah
   berasal dari geoBoundaries (OpenStreetMap, lisensi ODbL),
   sudah disederhanakan agar ringan dimuat.

   Semua koordinat memakai [longitude, latitude] seperti GeoJSON.
   ========================================================= */

"use strict";

const Geo = {

  /* Kotak pandang peta: seluruh Sulawesi Selatan, termasuk
     Kepulauan Selayar di bagian selatan. */
  VIEW: { minLng: 118.95, maxLng: 121.95, minLat: -7.62, maxLat: -1.8 },

  WIDTH: 640,
  HEIGHT: 1040,
  PADDING: 22,

  /* Label permanen hanya untuk wilayah yang cukup luas supaya
     peta tidak penuh tulisan bertumpuk. Wilayah kecil tetap bisa
     diklik dan namanya muncul saat kursor diarahkan. */
  LABEL_IDS: new Set([
    "bone", "luwu", "luwutimur", "luwuutara", "tanatoraja",
    "torautara", "wajo", "soppeng", "maros", "pangkep",
    "gowa", "selayar", "bulukumba", "enrekang",
  ]),

  _cache: null,

  async load() {
    if (this._cache) return this._cache;

    const [province, regions] = await Promise.all([
      fetch("data/sulsel-province.geojson").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("data/sulsel-regions.geojson").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);

    this._cache = { province, regions };
    return this._cache;
  },

  /* Skala proyeksi: derajat bujur diperkecil sesuai lintang agar
     bentuk peta tidak melar (proyeksi ekuirectangular terkoreksi). */
  _scale() {
    const midLat = (this.VIEW.minLat + this.VIEW.maxLat) / 2;
    const cos = Math.cos((midLat * Math.PI) / 180);
    const geoWidth = (this.VIEW.maxLng - this.VIEW.minLng) * cos;
    const geoHeight = this.VIEW.maxLat - this.VIEW.minLat;
    const innerW = this.WIDTH - this.PADDING * 2;
    const innerH = this.HEIGHT - this.PADDING * 2;
    const scale = Math.min(innerW / geoWidth, innerH / geoHeight);
    return { cos, scale, offsetX: (innerW - geoWidth * scale) / 2, offsetY: (innerH - geoHeight * scale) / 2 };
  },

  project(lng, lat) {
    const { cos, scale, offsetX, offsetY } = this._scale();
    return {
      x: this.PADDING + offsetX + (lng - this.VIEW.minLng) * cos * scale,
      y: this.PADDING + offsetY + (this.VIEW.maxLat - lat) * scale,
    };
  },

  /* Luas ring sederhana (derajat persegi) untuk menyaring pulau
     kecil yang membuat peta terlihat berantakan. */
  _ringArea(ring) {
    let area = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    }
    return Math.abs(area / 2);
  },

  /* Ubah geometry GeoJSON menjadi satu atribut d SVG. */
  path(geometry, { minArea = 0.0012 } = {}) {
    if (!geometry) return "";
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    const pieces = [];

    for (const polygon of polygons) {
      for (const ring of polygon) {
        if (ring.length < 4) continue;
        if (this._ringArea(ring) < minArea) continue;

        let piece = "";
        ring.forEach(([lng, lat], index) => {
          const { x, y } = this.project(lng, lat);
          piece += `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
        });
        pieces.push(`${piece}Z`);
      }
    }
    return pieces.join(" ");
  },

  tone(count) {
    if (count <= 0) return "geo-tone-0";
    if (count <= 2) return "geo-tone-1";
    if (count <= 5) return "geo-tone-2";
    if (count <= 9) return "geo-tone-3";
    return "geo-tone-4";
  },

  /* Elips kecil untuk label di peta. */
  labelPoint(region) {
    return this.project(region.mapLng ?? region.lng, region.mapLat ?? region.lat);
  },
};
