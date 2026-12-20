// Reduz a foto no navegador antes de enviar: fotos de celular chegam com
// vários MB e o servidor (Vercel) aceita no máximo ~4,5 MB por requisição.
const MAX_LADO = 1600;
const QUALIDADE = 0.8;

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function compressImage(file: File): Promise<string> {
  const original = await readAsDataURL(file);
  try {
    const img = await loadImage(original);
    const escala = Math.min(1, MAX_LADO / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * escala);
    const h = Math.round(img.naturalHeight * escala);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return original;
    ctx.drawImage(img, 0, 0, w, h);
    const comprimida = canvas.toDataURL("image/jpeg", QUALIDADE);
    return comprimida.length < original.length ? comprimida : original;
  } catch {
    // Formato que o navegador não consegue desenhar (ex.: HEIC no desktop).
    return original;
  }
}
