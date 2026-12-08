/** How sharing the image ended: shared through the share sheet, saved as a download, cancelled by the user, refused because the tap that asked for it expired while drawing (blocked, the next tap shares the drawn image at once) or failed. */
export type WrappedImageResult = 'shared' | 'downloaded' | 'cancelled' | 'blocked' | 'failed';
