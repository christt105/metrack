/** An image being added to a review: uploading, or failed and waiting for a retry. */
export interface ReviewUpload {
  id: string;
  file: File;
  preview: string;
  status: 'uploading' | 'failed';
  error: unknown;
}
