import "server-only";
import { getPrisma } from "@/lib/prisma";
export class DeletedPhotoError extends Error {
  constructor() {
    super("삭제를 요청한 사진은 다시 열 수 없어요.");
  }
}
export async function isPhotoBlocked(key: string) {
  return Boolean(
    await getPrisma().photoDeletion.findUnique({ where: { s3Key: key }, select: { id: true } }),
  );
}
export async function assertPhotoAvailable(key: string) {
  if (await isPhotoBlocked(key)) throw new DeletedPhotoError();
}
// Browser photos always pass through live session/ownership and deletion checks.
// Never send object keys or reusable storage URLs to the browser.
export async function snapshotImageUrl(id: string, key: string) {
  return (await isPhotoBlocked(key))
    ? null
    : `/api/v1/privacy/photos/${encodeURIComponent(id)}/image`;
}
