FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl restic sqlite3 tzdata && rm -rf /var/lib/apt/lists/*
COPY backup.sh /usr/local/bin/backup
RUN chmod 755 /usr/local/bin/backup && mkdir /status && chown 1000:1000 /status
USER 1000
ENTRYPOINT ["backup"]
CMD ["schedule"]
