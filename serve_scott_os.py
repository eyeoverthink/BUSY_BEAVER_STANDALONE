#!/usr/bin/env python3
"""
SCOTT OS — LOCAL UI SERVER
==========================
Serves the Scott OS screens (workspace, cast, pocket) from ./scott_os using
only the Python standard library. No install step.

Usage:
    python serve_scott_os.py            # http://127.0.0.1:8000
    python serve_scott_os.py --port 9000
"""

import argparse
import functools
import http.server
import os

UI_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "scott_os")


def main():
    parser = argparse.ArgumentParser(description="Serve the Scott OS UI locally.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()

    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=UI_DIR)
    with http.server.ThreadingHTTPServer((args.host, args.port), handler) as server:
        print(f"Scott OS UI at http://{args.host}:{args.port}/")
        print("  Workspace: index.html | Cast: cast.html | Pocket: pocket.html")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")


if __name__ == "__main__":
    main()
