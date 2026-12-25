"""Start the WPS prototype and its Feedback API on one local origin."""
import argparse
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE = Path(__file__).resolve().parent

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=17883)
    args = parser.parse_args()
    db = Path(os.environ.get("WPS_FEEDBACK_DB", BASE / "data" / "feedback.sqlite3")).resolve()
    if (BASE / "static").resolve() in db.parents:
        parser.error("Choose a database path outside static/")
    db.parent.mkdir(parents=True, exist_ok=True)
    os.environ["WPS_FEEDBACK_DB"] = str(db)
    from server.feedback import Handler

    class LocalHandler(Handler, SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(BASE / "static"), **kwargs)

        def do_GET(self):
            if self.path.startswith("/api/templates"):
                from server.templates import handle
                return handle(self)
            if self.path.startswith("/api/"):
                return Handler.do_GET(self)
            return SimpleHTTPRequestHandler.do_GET(self)

        def do_POST(self):
            if self.path.startswith("/api/templates"):
                from server.templates import handle
                return handle(self)
            return Handler.do_POST(self)

        def do_PUT(self):
            if self.path.startswith("/api/templates"):
                from server.templates import handle
                return handle(self)
            return Handler.do_PUT(self)

        def list_directory(self, path):
            self.send_error(404)

    class Server(ThreadingHTTPServer):
        request_queue_size = 128

    with Server(("127.0.0.1", args.port), LocalHandler) as httpd:
        print(f"WPS   http://127.0.0.1:{httpd.server_port}/", flush=True)
        print(f"Feedback   {db}", flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__ == "__main__":
    main()
