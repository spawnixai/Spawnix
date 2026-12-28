"""Spawnix client for Python 3.9 or newer, in one file without dependencies.

    from spawnix import Spawnix
    client = Spawnix()  # reads SPAWNIX_API_KEY
    run = client.start("Write a script that prints the first ten primes and run it")
    print(client.wait(run["id"])["state"])
"""
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

__version__ = "1.0.0"


class SpawnixError(Exception):
    """An answer that is not a success. status is 0 when Spawnix could not be reached."""

    def __init__(self, message, status=0):
        super().__init__(message)
        self.status = status


def is_over(run):
    return run["state"] not in ("starting", "running")


class Spawnix:
    def __init__(self, api_key=None, url=None):
        self._key = api_key or os.environ.get("SPAWNIX_API_KEY")
        if not self._key:
            raise SpawnixError("No API key. Make one at https://spawnix.io/console and set SPAWNIX_API_KEY.", 401)
        self._url = (url or os.environ.get("SPAWNIX_URL") or "https://spawnix.io").rstrip("/")

    def _call(self, path="", method="GET", body=None):
        headers = {"Authorization": "Bearer " + self._key, "User-Agent": "spawnix-python/" + __version__}
        data = None
        if body is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(body).encode()
        request = urllib.request.Request(self._url + "/api/runs" + path, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=60) as answer:
                return json.load(answer)
        except urllib.error.HTTPError as error:
            try:
                message = json.load(error)["message"]
            except (ValueError, KeyError, TypeError):
                message = f"Spawnix answered with status {error.code}."
            raise SpawnixError(message, error.code) from None
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            raise SpawnixError("Spawnix could not be reached.") from None

    def list(self):
        """Limits of the account and its last 30 runs."""
        return self._call()

    def start(self, task, repo=None):
        """Starts a run. repo is the address of a public GitHub repository."""
        return self._call(method="POST", body={"task": task, **({"repo": repo} if repo else {})})

    def get(self, run_id):
        """One run, with its steps."""
        return self._call("/" + urllib.parse.quote(run_id, safe=""))

    def stop(self, run_id):
        return self._call("/" + urllib.parse.quote(run_id, safe="") + "/stop", "POST")

    def delete(self, run_id):
        return self._call("/" + urllib.parse.quote(run_id, safe=""), "DELETE")

    def wait(self, run_id, on_step=None, every=3.0):
        """Waits until the run is over. on_step is called once for each new step."""
        seen = lost = 0
        while True:
            try:
                run = self.get(run_id)
                lost = 0
            except SpawnixError as error:
                lost += 1
                if 0 < error.status < 500 or lost > 10:
                    raise
                time.sleep(every * 2)
                continue
            for step in run["steps"][seen:]:
                if on_step:
                    on_step(step)
            seen = max(seen, len(run["steps"]))
            if is_over(run):
                return run
            time.sleep(every)
