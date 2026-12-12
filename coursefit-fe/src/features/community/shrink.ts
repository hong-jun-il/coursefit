const MAX_SIDE = 1600;

/**
 * 사진을 서버로 보내기 전에 줄인다. 브라우저에 들어 있는 그림판(Canvas)에 작게 다시 그린다.
 * 브라우저가 열지 못하는 사진(크롬의 HEIC 등)은 그대로 돌려주고 서버가 줄인다.
 */
export async function shrink(file: File): Promise<Blob> {
  try {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const pen = canvas.getContext("2d");
    if (!pen) return file;
    // JPG에는 투명한 곳이 없어서, 칠해 두지 않으면 검게 나온다
    pen.fillStyle = "white";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
    return small ?? file;
  } catch {
    return file;
  }
}
