export interface CompressedImage {
  base64: string;
  mimeType: string;
  previewUrl: string;
}

export async function compressReceiptImage(
  file: File,
  maxDimension = 1280,
  quality = 0.82
): Promise<CompressedImage> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Failed to decode image."));
    image.src = dataUrl;
  });

  let { width, height } = img;
  if (width > maxDimension || height > maxDimension) {
    if (width > height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable.");
  }
  ctx.drawImage(img, 0, 0, width, height);

  const mimeType = "image/jpeg";
  const previewUrl = canvas.toDataURL(mimeType, quality);
  const base64 = previewUrl.split(",")[1] || "";

  return { base64, mimeType, previewUrl };
}
