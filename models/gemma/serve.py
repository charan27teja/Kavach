# Gemma 4 26B for Kavach on Kaggle's two GPUs, behind one small door. Made by models/gemma/connect.mjs in the Kavach project.
import hashlib, hmac, http.server, json, threading, time
import requests
import borrow_serv as b
import kavach_models as k

KEY_HASH = "@HASH@"  # only a fingerprint. The key itself stays in Kavach/.env
HOURS, DOOR = 3, 8090


class Door(http.server.BaseHTTPRequestHandler):
    """Lets Kavach ask the model and nothing else. Reports are never written to a log."""
    timeout = 20

    def log_message(self, *_):
        pass

    def say(self, status, data):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def known(self):
        given = self.headers.get("Authorization", "").removeprefix("Bearer ").encode()
        return hmac.compare_digest(hashlib.sha256(given).hexdigest(), KEY_HASH)

    def do_GET(self):
        if self.path != "/v1/models" or not self.known():
            return self.say(404, b'{"error":"Not found"}')
        self.say(200 if b.SERVER_PROC and b.SERVER_PROC.poll() is None else 503, b'{"data":[{"id":"gemma-4-26b"}]}')

    def do_POST(self):
        if self.path != "/v1/chat/completions" or not self.known():
            return self.say(404, b'{"error":"Not found"}')
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 32_000:
                return self.say(413, b'{"error":"Too long"}')
            body = json.loads(self.rfile.read(size))
            body.update(stream=False, max_tokens=min(int(body.get("max_tokens", 400)), 600))
            r = requests.post(f"http://127.0.0.1:{MODEL}/v1/chat/completions", json=body, timeout=60, headers={"Authorization": f"Bearer {b.API_KEY}"})
            self.say(r.status_code, r.content)
        except (ValueError, TypeError, AttributeError):
            self.say(400, b'{"error":"Unreadable request"}')
        except (requests.RequestException, OSError):
            try:
                self.say(502, b'{"error":"The model did not answer"}')
            except OSError:
                pass  # Kavach stopped waiting


k.start("gemma")
MODEL, door = b.PORT, None
try:
    print("First answer:", k.ask(k.MESSAGES[0]["text"]), flush=True)
    door = http.server.ThreadingHTTPServer(("127.0.0.1", DOOR), Door)
    threading.Thread(target=door.serve_forever, daemon=True).start()
    b.PORT = DOOR
    print("\nADDRESS:", b.start_tunnel(), f"\nOnline for {HOURS} hours. Keep this tab open.", flush=True)
    end = time.time() + HOURS * 3600
    while time.time() < end:
        time.sleep(20)
        if b.TUNNEL_PROC.poll() is not None or b.SERVER_PROC.poll() is not None:
            print("Something stopped. Run this cell again for a new address.")
            break
    else:
        print("Time is up. Run this cell again if you still need it.")
except KeyboardInterrupt:
    print("Stopped.")
finally:
    b.stop_tunnel()
    if door:
        door.shutdown()
        door.server_close()
    b.PORT = MODEL
    b.stop_server()
