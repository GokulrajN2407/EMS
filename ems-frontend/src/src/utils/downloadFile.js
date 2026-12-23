/**
 * Forces an immediate browser download using the exact original filename
 * instead of opening PDFs/images in a new tab or saving with the random server filename.
 */
export const downloadFile = async (url, originalName = 'document') => {
  if (!url) return;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = originalName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  } catch {
    const fallback = document.createElement('a');
    fallback.href = url;
    fallback.download = originalName;
    fallback.target = '_blank';
    fallback.rel = 'noreferrer';
    document.body.appendChild(fallback);
    fallback.click();
    fallback.remove();
  }
};
