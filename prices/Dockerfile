FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl jq && rm -rf /var/lib/apt/lists/*
COPY fetch-prices.sh /usr/local/bin/fetch-prices
RUN chmod 755 /usr/local/bin/fetch-prices
USER 1000
CMD ["fetch-prices"]
