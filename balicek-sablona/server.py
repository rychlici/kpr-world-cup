# Místní server KPR World Cup. Běží jen na tomto počítači (127.0.0.1), nic neposílá ven.
import http.server
import os
import sys

PORT = 8765
SLOZKA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "aplikace")


class Obsluha(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".html": "text/html; charset=utf-8",
        ".json": "application/json",
        ".webmanifest": "application/manifest+json",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".woff": "font/woff",
        ".woff2": "font/woff2",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=SLOZKA, **kwargs)

    def end_headers(self):
        cesta = self.path.split("?")[0]
        if cesta.endswith((".html", "/", "sw.js", ".webmanifest")) or "registerSW" in cesta:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    try:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Obsluha)
    except OSError:
        print("Port %d je obsazený. Aplikace už nejspíš běží." % PORT)
        sys.exit(2)
    print("KPR World Cup běží na http://127.0.0.1:%d" % PORT)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
