# Static site (index.html, m.html, css/, js/, tools/hand/) served by nginx. No build step: the files are baked into the image,
# so a deploy always serves exactly the commit it was built from (no volume on the web root).
FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html m.html /usr/share/nginx/html/
COPY css /usr/share/nginx/html/css
COPY js /usr/share/nginx/html/js
COPY tools/hand /usr/share/nginx/html/tools/hand
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO /dev/null http://127.0.0.1/ || exit 1
