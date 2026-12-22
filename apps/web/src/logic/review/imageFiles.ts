/** The image files among dropped, pasted or chosen files. */
export function imageFiles(files: FileList | readonly File[] | null | undefined): File[] {
  return files ? Array.from(files).filter((file) => file.type.startsWith('image/')) : [];
}
