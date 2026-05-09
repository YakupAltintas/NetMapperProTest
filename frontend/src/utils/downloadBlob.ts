import axios from 'axios';

/**
 * Downloads a blob response as a file via axios (uses auth interceptors).
 * Reusable for Excel/PDF exports.
 */
export async function downloadBlob(url: string, filename: string): Promise<void> {
  const { data } = await axios.get<Blob>(url, { responseType: 'blob' });
  const objectUrl = window.URL.createObjectURL(new Blob([data]));
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(objectUrl);
}
