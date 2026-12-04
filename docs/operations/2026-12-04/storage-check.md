# Vercel storage connection check

The operator confirmed a Sydney S3 bucket and successful CloudShell synthetic
checks on 2026-12-04. That verifies the credentials entered in CloudShell, not
the values saved to Vercel. The deployed runtime check below is still pending.
No database migration is needed for this check.

## Enable temporarily

Keep `PHOTO_TEST_MODE=1` in Vercel Production. Set a separate, randomly generated
`STORAGE_HEALTHCHECK_TOKEN` (32–256 base64url or hexadecimal characters) as a
Production Secret and deploy the checked commit. Never use an AWS credential as
the operator token. Never put any of these values in chat, screenshots, logs or
the repository. The route is disabled when this token is unset or invalid.

Run the following in a private terminal after deployment. The operator token is
read without echo and sent in a header, never a URL or a shell command argument:

```python
import getpass, json, urllib.request, urllib.error
token = getpass.getpass("Storage check token: ").strip()
request = urllib.request.Request(
    "https://miruvia.vercel.app/api/v1/storage/healthcheck",
    data=b"{}", method="POST",
    headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"},
)
try:
    with urllib.request.urlopen(request, timeout=65) as response:
        print(json.dumps(json.load(response), ensure_ascii=False, indent=2))
except urllib.error.HTTPError as error:
    print("HTTP", error.code)
    print(error.read(16384).decode("utf-8", errors="replace"))
```

## What it checks

The server uses its own environment and the existing signing, metadata and
permanent-deletion helpers. It generates only a one-pixel fixture under
`raw-faces/storage-check-<random UUID>.png` and
`daily-snapshots/storage-check-<random UUID>.png`. It verifies signed PUT,
AES256/type/size/ETag metadata, signed SDK read and exact byte equality, and
acknowledged permanent deletion plus absence. It accepts only an empty JSON
object, never an operator-selected bucket, key or image. No user database rows,
photo availability/tombstones or AI services are accessed.

Only an authenticated request can run the check. Cross-site requests are denied,
responses are private/no-store, and an instance-local one-minute guard limits
repeats (not a distributed quota). A 25-second work budget leaves 20 seconds for
cleanup before the 60-second function duration. Do not repeatedly trigger a
timeout; inspect the synthetic fixtures in the bucket before retrying.

`success=true`, `status=PASS`, both checked prefixes, and
`cleanupComplete=true` are required. Failure remains FAIL even if cleanup later
succeeds. `cleanupPendingKeys` names only this run's synthetic files for operator
cleanup; never delete any other objects. SDK errors, credentials and signed URLs
are not returned or logged. `failure` and `cleanupFailures` contain only fixed,
allowlisted AWS codes (or generic categories) and HTTP status numbers, not AWS
messages or request IDs. Upload XML is read with an 8 KiB limit. Diagnose those
codes before asking the operator to change credentials or permissions.
A platform hard kill can interrupt cleanup: inspect
the `storage-check-` fixtures if there is no final response.

## Limits and shutdown

This verifies deployed server storage, not browser CORS or authenticated user
flows, DB deletion/tombstone retries, AI integration, privacy consent or overseas
transfer readiness. Results explicitly report `browserUploadChecked=false` and
`userFlowsChecked=false`. Do not turn off photo test mode based only on PASS.
The earlier CloudShell anonymous-access denial is separate evidence.

After recording a successful result, remove `STORAGE_HEALTHCHECK_TOKEN` from
Production and redeploy; check that an unauthenticated POST returns 404. Keep
`PHOTO_TEST_MODE=1` until the remaining activation requirements are met.
