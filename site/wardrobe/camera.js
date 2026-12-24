// Gets pictures ready before they leave this device: turns them upright, makes two sizes, reads the camera settings, and drops hidden data such as where the photo was taken.
import { slug } from '../lib/html.js';

const LARGE = 2000, SMALL = 1000;

/** Reads camera settings out of a JPEG. Never throws: a photo without them is fine. */
export function readSettings(buf) {
  const out = {};
  try {
    const v = new DataView(buf); if (v.getUint16(0) !== 0xffd8) return out;
    let p = 2;
    while (p + 4 < v.byteLength) {
      const mark = v.getUint16(p), len = v.getUint16(p + 2);
      if (mark === 0xffe1 && v.getUint32(p + 4) === 0x45786966) {
        const t = p + 10, le = v.getUint16(t) === 0x4949, u16 = o => v.getUint16(t + o, le), u32 = o => v.getUint32(t + o, le), size = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
        const read = o => { const type = u16(o + 2), n = u32(o + 4), at = (size[type] || 1) * n > 4 ? u32(o + 8) : o + 8; if (type === 2) { let s = ''; for (let i = 0; i < n - 1 && i < 120; i++) s += String.fromCharCode(v.getUint8(t + at + i)); return s.replace(/\0.*$/, '').trim(); } if (type === 3) return u16(at); if (type === 4) return u32(at); if (type === 5) return u32(at) / u32(at + 4); return null; };
        const ifd = o => { const r = {}; for (let i = 0, n = u16(o); i < n; i++) { const e = o + 2 + i * 12; r[u16(e)] = read(e); } return r; };
        const a = ifd(u32(4)), b = a[0x8769] ? ifd(a[0x8769]) : {}, tidy = n => Number(n.toFixed(1)).toString();
        const make = a[0x010f] || '', model = a[0x0110] || ''; out.camera = model.toLowerCase().startsWith(make.toLowerCase().split(' ')[0]) ? model : `${make} ${model}`.trim();
        if (b[0xa434]) out.lens = b[0xa434];
        if (b[0x829a] > 0) out.shutter = b[0x829a] >= .35 ? `${tidy(b[0x829a])} s` : `1/${Math.round(1 / b[0x829a])} s`;
        if (b[0x829d] > 0) out.aperture = `f/${tidy(b[0x829d])}`;
        if (b[0x8827]) out.iso = String(b[0x8827]);
        const mm = b[0xa405] || b[0x920a]; if (mm > 0) out.focal = `${tidy(mm)} mm`;
        const d = /^(\d{4}):(\d\d):(\d\d)/.exec(b[0x9003] || a[0x0132] || ''); if (d && d[1] > '1990') out.date = `${d[1]}-${d[2]}-${d[3]}`;
        break;
      }
      if ((mark & 0xff00) !== 0xff00 || mark === 0xffda) break; p += 2 + len;
    }
  } catch { /* odd or damaged data: skip it */ }
  return out;
}

const draw = (bmp, max) => { const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height); return c; };
const pack = (c, q, limit) => new Promise((ok, no) => { const go = quality => c.toBlob(b => { if (!b) return no(new Error('This picture could not be prepared.')); if (b.type !== 'image/webp') return c.toBlob(j => ok({ blob: j, ext: 'jpg' }), 'image/jpeg', quality); if (b.size > limit && quality > .5) return go(quality - .1); ok({ blob: b, ext: 'webp' }); }, 'image/webp', quality); go(q); });
const stamp = name => { const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'), base = slug(name.replace(/\.\w+$/, '')).normalize('NFKD').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'photo'; return `${day}-${base}-${Math.random().toString(36).slice(2, 6)}`; };

/** File from the computer or phone -> { name, ext, large, small, w, h, color, settings } */
export async function prepare(file, limit = 6e7) {
  const buf = await file.arrayBuffer(), base = stamp(file.name || 'photo');
  if (file.type === 'image/gif') { const b = await createImageBitmap(file); return { name: base, ext: 'gif', large: file, small: file, w: b.width, h: b.height, color: '#33415f', settings: {} }; }
  let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {
    try { const i = new Image(); i.src = URL.createObjectURL(file); await i.decode(); bmp = i; bmp.width = i.naturalWidth; bmp.height = i.naturalHeight; } catch { throw new Error(/hei[cf]/i.test(file.type + file.name) ? `${file.name} is a HEIC photo. Export it as JPEG first, or set your phone camera to "Most compatible".` : `${file.name} is not a picture this browser can open.`); }
  }
  const big = draw(bmp, LARGE), l = await pack(big, .86, limit), s = await pack(draw(big, SMALL), .82, limit), dot = draw(big, 6).getContext('2d'), px = dot.getImageData(0, 0, dot.canvas.width, dot.canvas.height).data, sum = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += px[i + c];
  return { name: base, ext: l.ext, large: l.blob, small: s.ext === l.ext ? s.blob : l.blob, w: big.width, h: big.height, color: '#' + sum.map(v => Math.round(v / (px.length / 4)).toString(16).padStart(2, '0')).join(''), settings: readSettings(buf) };
}
export const fileName = stamp;
