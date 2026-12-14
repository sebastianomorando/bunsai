# MinIO Community no longer distributes the required release as a public image.
# Build pinned upstream Go modules; no application files or .env enter the build.
FROM golang:1.25-alpine AS builder
# Avoid HTTP/2 stream resets during parallel module downloads in Docker Desktop.
ENV CGO_ENABLED=0 GOBIN=/out GODEBUG=http2client=0
RUN --mount=type=cache,id=bunsai-minio-mod,target=/go/pkg/mod \
    --mount=type=cache,id=bunsai-minio-build,target=/root/.cache/go-build \
    go install -p 4 github.com/minio/minio@RELEASE.2025-10-15T17-29-55Z
RUN --mount=type=cache,id=bunsai-minio-mod,target=/go/pkg/mod \
    --mount=type=cache,id=bunsai-minio-build,target=/root/.cache/go-build \
    go install -p 4 github.com/minio/mc@RELEASE.2025-08-13T08-35-41Z

FROM alpine:3.22
RUN apk add --no-cache ca-certificates curl \
    && addgroup -g 10001 minio \
    && adduser -D -u 10001 -G minio minio \
    && mkdir -p /data \
    && chown minio:minio /data
COPY --from=builder /out/minio /out/mc /usr/local/bin/
USER minio
EXPOSE 9000 9001
ENTRYPOINT ["minio"]
CMD ["server", "/data", "--console-address", ":9001"]
