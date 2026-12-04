import "server-only";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getStorageHealthcheckToken, getVaultConfiguration } from "@/lib/server-env";
import { AuthError } from "@/lib/auth/response";
import { isPhotoTestMode } from "@/lib/photo-test-mode";
import { deleteImageObjects, readImageMetadata, signImageUpload } from "@/lib/storage/s3-vault";

export function authorizeStorageCheck(request: Request) {
  const expected = getStorageHealthcheckToken();
  if (!expected) throw new AuthError(404, "STORAGE_CHECK_DISABLED", "점검 기능이 꺼져 있습니다.");
  const supplied = request.headers
    .get("authorization")
    ?.match(/^Bearer ([A-Za-z0-9_-]{32,256})$/)?.[1];
  if (
    !supplied ||
    supplied.length > 256 ||
    !timingSafeEqual(
      createHash("sha256").update(expected).digest(),
      createHash("sha256").update(supplied).digest(),
    )
  )
    throw new AuthError(401, "STORAGE_CHECK_UNAUTHORIZED", "점검 인증이 필요합니다.");
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    (request.headers.has("origin") && request.headers.get("origin") !== new URL(request.url).origin)
  )
    throw new AuthError(403, "FORBIDDEN_REQUEST", "요청 출처를 확인해 주세요.");
  if (!isPhotoTestMode())
    throw new AuthError(
      409,
      "PHOTO_TEST_MODE_REQUIRED",
      "사진 테스트 모드에서만 점검할 수 있습니다.",
    );
}

// Instance-local guard only; authorization is always required, even when idle.
let nextCheckAt = 0;
export function consumeStorageCheckLimit() {
  const now = Date.now();
  if (now < nextCheckAt)
    throw new AuthError(429, "STORAGE_CHECK_BUSY", "1분 후 다시 점검해 주세요.");
  nextCheckAt = now + 60_000;
}

const fixture = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lZ8AAAAASUVORK5CYII=",
  "base64",
);

// Only fixed diagnostic codes may leave the server. AWS messages, request IDs,
// signed URLs and credential IDs are deliberately excluded.
const awsCodes = new Set([
  "AccessDenied",
  "AllAccessDisabled",
  "InvalidAccessKeyId",
  "InvalidSecurity",
  "SignatureDoesNotMatch",
  "IncompleteSignature",
  "AuthorizationHeaderMalformed",
  "AuthorizationQueryParametersError",
  "ExpiredToken",
  "InvalidToken",
  "TokenRefreshRequired",
  "RequestExpired",
  "RequestTimeTooSkewed",
  "NoSuchBucket",
  "NoSuchKey",
  "PermanentRedirect",
  "TemporaryRedirect",
  "IllegalLocationConstraintException",
  "InvalidRequest",
  "InvalidArgument",
  "BadDigest",
  "InvalidDigest",
  "MalformedXML",
  "SlowDown",
  "ServiceUnavailable",
]);
type Failure = { code: string; httpStatus: number | null };
class StorageProbeError extends Error {
  constructor(readonly failure: Failure) {
    super("Storage check failed");
  }
}
function safeFailure(error: unknown): Failure {
  if (error instanceof StorageProbeError) return error.failure;
  let code = "UNCLASSIFIED_FAILURE";
  let status: unknown;
  if (error && typeof error === "object") {
    if ("name" in error && typeof error.name === "string") {
      if (awsCodes.has(error.name)) code = error.name;
      else if (["AbortError", "TimeoutError", "RequestTimeout"].includes(error.name))
        code = "REQUEST_TIMEOUT";
      else if (error.name === "TypeError") code = "NETWORK_FAILURE";
      else if (error.name === "CredentialsProviderError") code = "CREDENTIAL_CONFIGURATION_FAILURE";
    }
    if (
      "$metadata" in error &&
      error.$metadata &&
      typeof error.$metadata === "object" &&
      "httpStatusCode" in error.$metadata
    )
      status = error.$metadata.httpStatusCode;
  }
  return {
    code,
    httpStatus:
      typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599
        ? status
        : null,
  };
}
async function uploadFailure(response: Response): Promise<Failure> {
  // Bound the error body and extract only a known Code; never return the XML.
  const reader = response.body?.getReader();
  let text = "";
  let remaining = 8192;
  if (reader) {
    const decoder = new TextDecoder();
    try {
      while (remaining > 0) {
        const { value, done } = await reader.read();
        if (done) break;
        text += decoder.decode(value.subarray(0, remaining), { stream: true });
        remaining -= value.length;
      }
    } finally {
      await reader.cancel();
      reader.releaseLock();
    }
  }
  const code = text.match(/<Code>([A-Za-z0-9]+)<\/Code>/)?.[1];
  return {
    code: code && awsCodes.has(code) ? code : "UPLOAD_HTTP_FAILURE",
    httpStatus: response.status,
  };
}

export async function runStorageCheck() {
  const config = getVaultConfiguration();
  // This operational check is for real AWS. Do not fetch an arbitrary configured endpoint.
  if (config.endpoint)
    throw new AuthError(409, "AWS_ENDPOINT_REQUIRED", "AWS 기본 연결 설정을 확인해 주세요.");
  const client = new S3Client({
    region: config.region,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    requestHandler: { connectionTimeout: 2_000, requestTimeout: 5_000 },
    maxAttempts: 1,
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  const signal = AbortSignal.timeout(25_000);
  const pending = new Set<string>();
  const checked: string[] = [];
  let stage = "upload";
  let failed = false;
  let failure: Failure | null = null;
  const cleanupFailures: Array<Failure & { key: string }> = [];
  try {
    for (const prefix of ["raw-faces", "daily-snapshots"]) {
      const key = `${prefix}/storage-check-${randomUUID()}.png`;
      stage = `${prefix}:sign`;
      const url = await signImageUpload(
        key,
        { mimeType: "image/png", fileSizeBytes: fixture.length },
        60,
      );
      stage = `${prefix}:upload`;
      // Track before PUT: a timeout does not prove AWS failed to write the fixture.
      pending.add(key);
      const upload = await fetch(url, {
        method: "PUT",
        body: fixture,
        headers: {
          "Content-Type": "image/png",
          "Content-Length": String(fixture.length),
          "x-amz-server-side-encryption": "AES256",
        },
        signal,
        redirect: "error",
        cache: "no-store",
      });
      if (!upload.ok) throw new StorageProbeError(await uploadFailure(upload));
      await upload.body?.cancel();
      stage = `${prefix}:metadata`;
      const metadata = await readImageMetadata(key, signal);
      if (
        !metadata ||
        metadata.size !== fixture.length ||
        metadata.mimeType !== "image/png" ||
        metadata.encryption !== "AES256" ||
        !metadata.etag
      )
        throw new Error("Synthetic metadata mismatch");
      stage = `${prefix}:read`;
      const object = await client.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }), {
        abortSignal: signal,
      });
      if (!object.Body || object.ContentLength !== fixture.length) {
        client.destroy();
        throw new Error("Synthetic content length mismatch");
      }
      const bytes = await object.Body.transformToByteArray();
      if (!fixture.equals(Buffer.from(bytes))) throw new Error("Synthetic content mismatch");
      stage = `${prefix}:delete`;
      if ((await deleteImageObjects([key], signal)) !== 1)
        throw new Error("Synthetic deletion failed");
      pending.delete(key);
      checked.push(prefix);
    }
  } catch (error) {
    failed = true;
    failure = safeFailure(error);
  } finally {
    const cleanupSignal = AbortSignal.timeout(20_000);
    for (const key of pending) {
      try {
        if ((await deleteImageObjects([key], cleanupSignal)) !== 1)
          throw new Error("Cleanup incomplete");
        pending.delete(key);
      } catch (error) {
        cleanupFailures.push({ key, ...safeFailure(error) });
      }
    }
    client.destroy();
  }
  return {
    status: !failed && pending.size === 0 ? "PASS" : "FAIL",
    runtimeChecked: true,
    photoTestMode: true,
    checkedPrefixes: checked,
    failedStage: failed ? stage : null,
    failure,
    cleanupComplete: pending.size === 0,
    cleanupPendingKeys: [...pending],
    cleanupFailures,
    browserUploadChecked: false,
    userFlowsChecked: false,
    checkedAt: new Date().toISOString(),
  };
}
