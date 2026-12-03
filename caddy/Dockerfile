FROM caddy:2-alpine

COPY Caddyfile /etc/caddy/Caddyfile.template
COPY caddy/entrypoint.sh /usr/local/bin/render-caddyfile.sh

RUN chmod +x /usr/local/bin/render-caddyfile.sh

ENTRYPOINT ["/usr/local/bin/render-caddyfile.sh"]
