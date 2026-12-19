export function downloadChartContainerAsPng(
  container: HTMLElement | null,
  filename: string,
  isDark: boolean
): Promise<boolean> {
  return new Promise((resolve) => {
    if (!container) {
      resolve(false);
      return;
    }
    const svgEl = container.querySelector('svg.recharts-surface') || container.querySelector('svg');
    if (!svgEl) {
      resolve(false);
      return;
    }

    const rect = svgEl.getBoundingClientRect();
    const width = Math.max(Math.round(rect.width), 600);
    const height = Math.max(Math.round(rect.height), 320);

    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    clone.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(clone);
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        resolve(false);
        return;
      }
      ctx.scale(scale, scale);
      ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);

      const safeName = filename.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase().slice(0, 60) || 'chart';
      const link = document.createElement('a');
      link.download = `${safeName}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      resolve(true);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(false);
    };
    img.src = url;
  });
}
