import { useEffect, useRef, useState } from 'react'
import Modal from './Modal'

const RATIOS = [{ k: 'orig', label: 'Original', r: null }, { k: '1', label: '1:1', r: 1 }, { k: '45', label: '4:5', r: 4 / 5 }, { k: '169', label: '16:9', r: 16 / 9 }]

export default function ImageEditor({ file, url, onApply, onClose }) {
  const [ratio, setRatio] = useState('orig')
  const [adj, setAdj] = useState({ brightness: 0, contrast: 0, saturation: 0 })
  const [dim, setDim] = useState(null)
  const imgRef = useRef(null)
  useEffect(() => { const i = new Image(); i.onload = () => setDim({ w: i.naturalWidth, h: i.naturalHeight }); i.src = url }, [url])
  const r = RATIOS.find((x) => x.k === ratio).r || (dim ? dim.w / dim.h : 1)

  const apply = () => {
    const img = imgRef.current
    const sw = img.naturalWidth, sh = img.naturalHeight
    let cw = sw, ch = sh
    if (sw / sh > r) cw = Math.round(sh * r); else ch = Math.round(sw / r)   // centre crop to the chosen ratio
    const scale = Math.min(1, 1600 / Math.max(cw, ch))
    const canvas = document.createElement('canvas'); canvas.width = Math.round(cw * scale); canvas.height = Math.round(ch * scale)
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, Math.round((sw - cw) / 2), Math.round((sh - ch) / 2), cw, ch, 0, 0, canvas.width, canvas.height)
    const { brightness: b, contrast: c, saturation: s } = adj
    if (b || c || s) {                                  // manual pixel maths so it works in every browser (no ctx.filter)
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height), px = d.data
      const f = (259 * (c * 2.55 + 255)) / (255 * (259 - c * 2.55)), sat = 1 + s / 100, add = b * 2.55
      for (let i = 0; i < px.length; i += 4) {
        let R = px[i], G = px[i + 1], B = px[i + 2]
        const gray = 0.299 * R + 0.587 * G + 0.114 * B
        R = gray + (R - gray) * sat; G = gray + (G - gray) * sat; B = gray + (B - gray) * sat
        px[i] = f * (R + add - 128) + 128; px[i + 1] = f * (G + add - 128) + 128; px[i + 2] = f * (B + add - 128) + 128
      }
      ctx.putImageData(d, 0, 0)
    }
    canvas.toBlob((blob) => onApply(new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.9)
  }
  const filter = `brightness(${1 + adj.brightness / 100}) contrast(${1 + adj.contrast / 100}) saturate(${1 + adj.saturation / 100})`
  return (
    <Modal title="Crop and adjust" onClose={onClose}>
      <div className="overflow-hidden rounded-xl bg-black" style={{ aspectRatio: r, maxHeight: '45vh', margin: '0 auto' }}>
        <img ref={imgRef} src={url} alt="Edit preview" className="h-full w-full object-cover" style={{ filter }} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Aspect ratio">
        {RATIOS.map((x) => <button key={x.k} role="radio" aria-checked={ratio === x.k} onClick={() => setRatio(x.k)} className={`btn !px-3 !py-1.5 ${ratio === x.k ? 'bg-glint text-white' : 'border border-black/10 dark:border-white/15'}`}>{x.label}</button>)}
      </div>
      {['brightness', 'contrast', 'saturation'].map((k) => (
        <label key={k} className="mt-3 flex items-center gap-3 text-sm capitalize"><span className="w-24">{k}</span>
          <input type="range" min={-100} max={100} value={adj[k]} onChange={(e) => setAdj({ ...adj, [k]: +e.target.value })} className="flex-1 accent-glint" /><span className="w-8 text-right text-xs">{adj[k]}</span></label>
      ))}
      <div className="mt-5 flex justify-between"><button onClick={() => setAdj({ brightness: 0, contrast: 0, saturation: 0 })} className="btn border border-black/10 dark:border-white/15">Reset</button><button onClick={apply} className="btn-primary">Apply</button></div>
    </Modal>
  )
}
