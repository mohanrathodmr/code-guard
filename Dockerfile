# CodeGuard — two uses in one small image:
#   1. Serve the static web scanner:  docker run -p 8080:8080 codeguard
#   2. Scan code in CI:               docker run --rm -v "$PWD:/scan" codeguard \
#                                        python3 cli/codeguard.py /scan --fail-on high
FROM python:3.12-alpine

WORKDIR /app
COPY index.html manifest.json icon.svg robots.txt sitemap.xml ./
COPY assets ./assets
COPY cli ./cli

# Non-root, read-only app files.
RUN adduser -D codeguard && chown -R codeguard /app
USER codeguard

EXPOSE 8080
CMD ["python3", "-m", "http.server", "8080"]
