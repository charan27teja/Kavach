"""Kavach's open models on Kaggle's two T4 GPUs. Uses the server part of Borrow (borrow_serv.py) unchanged.

compare()        tests the models on the same made-up messages and prints one table
Serving is in serve.py, so that the notebook never holds the key.
"""
import json, os, re, shutil, statistics, time
import requests
import borrow_serv as b

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = {
    "gemma": dict(name="Gemma 4 26B", repo="unsloth/gemma-4-26B-A4B-it-GGUF", quant="gemma-4-26B-A4B-it-UD-Q4_K_M", gb=17),
    # Converted after the November 2026 fix for rare characters. Sarvam's own file is from March.
    "sarvam": dict(name="Sarvam 30B", repo="shreenidhics13/sarvam-30b-GGUF", quant="sarvam-30b-Q4_K_M", gb=20),
}
TESTS = json.load(open(os.path.join(HERE, "messages.json"), encoding="utf8"))
SYSTEM, MESSAGES = TESTS["system"], TESTS["messages"]
SCHEMA = {
    "type": "object", "additionalProperties": False,
    "required": ["about", "people", "place", "priority", "language", "english"],
    "properties": {
        "about": {"type": "string", "enum": ["rescue", "safe", "question", "other"]},
        "people": {"type": ["integer", "null"]}, "place": {"type": ["string", "null"]},
        "priority": {"type": "string", "enum": ["critical", "urgent", "standard"]},
        "language": {"type": "string"}, "english": {"type": "string"},
    },
}


def setup():
    """Checks the machine and gets the engine once per session."""
    if b.WORK and b.SERVER_BIN and os.path.exists(b.SERVER_BIN):
        return
    b.check_internet()
    arch, vram = b.check_gpus()
    if vram < 28:
        raise RuntimeError("Two GPUs are needed. Right sidebar > Session options > Accelerator > GPU T4 x2.")
    b.WORK = b.pick_workdir(40)
    b.KV_CACHE_QUANT = "f16"  # our messages are short, so there is room for full precision
    try:
        b.try_inkling_runtime()  # a pinned llama.cpp build of 22 November 2026. Borrow ran it on these GPUs.
    except Exception as error:
        print(f"Pinned engine not usable ({error}). Trying the conda-forge build.")
        b.setup_llama_cpp(arch)


def start(key):
    """Downloads a model if needed and starts it on both GPUs."""
    model = MODELS[key]
    setup()
    b.stop_server()
    folder = f"{b.WORK}/models"
    if os.path.isdir(folder) and shutil.disk_usage(b.WORK).free / 1e9 < model["gb"] + 3:
        for name in os.listdir(folder):
            if name.endswith(".gguf") and model["quant"] not in name:
                print("Making room: removing", name)
                os.remove(os.path.join(folder, name))
    path = b.download_model(model["repo"], model["quant"])
    print(f"Starting {model['name']}...")
    b.start_server(path, 16384, model["repo"], ("--parallel", "4", "--jinja"))


def ask(message, think=False):
    """One message in, the facts out. Returns (facts or None, seconds)."""
    began = time.time()
    body = {
        "messages": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": "Message:\n" + message}],
        "temperature": 0, "max_tokens": 3000 if think else 400,
        "chat_template_kwargs": {"enable_thinking": think},
        "response_format": {"type": "json_schema", "json_schema": {"name": "facts", "strict": True, "schema": SCHEMA}},
    }
    r = requests.post(f"http://127.0.0.1:{b.PORT}/v1/chat/completions", json=body, timeout=180,
                      headers={"Authorization": f"Bearer {b.API_KEY}"})
    if r.status_code != 200:
        raise RuntimeError(f"The model answered {r.status_code}: {r.text[:300]}")
    text = r.json()["choices"][0]["message"].get("content") or ""
    try:
        facts = json.loads(text[text.index("{"):text.rindex("}") + 1])
        return (facts if isinstance(facts, dict) else None), time.time() - began
    except ValueError:
        return None, time.time() - began


def score(rows):
    """Compares answers with the ones fixed beforehand. A field without a fixed answer is not counted."""
    totals = {k: [0, 0] for k in ("all", "about", "people", "place", "critical", "calm")}
    groups, wrong = {}, []
    for row in rows:
        m, got = MESSAGES[row["i"]], row["got"] or {}
        bad = []

        def check(name, ok, note):
            totals[name][1] += 1
            totals[name][0] += bool(ok)
            if not ok:
                bad.append(note)

        if not row["got"]:
            bad.append("no usable answer")
        people = got.get("people") or None
        place = got.get("place")
        place = None if not place or re.fullmatch(r"(null|none|unknown|n/a)", str(place).strip(), re.I) else str(place)
        if "about" in m:
            check("about", got.get("about") == m["about"], f"about: {got.get('about')}, not {m['about']}")
        if "people" in m:
            check("people", row["got"] and people == m["people"], f"people: {people}, not {m['people']}")
        if "place" in m:
            fits = place is None if m["place"] is None else bool(place and re.search(m["place"], place, re.I))
            check("place", row["got"] and fits, f"place: {place}")
        if m.get("critical") is True:
            check("critical", got.get("priority") == "critical", f"MISSED critical: {got.get('priority')}")
        if m.get("critical") is False:
            check("calm", row["got"] and got.get("priority") != "critical", "false alarm")
        totals["all"][1] += 1
        totals["all"][0] += not bad
        group = groups.setdefault(m["group"], [0, 0])
        group[1] += 1
        group[0] += not bad
        if bad:
            wrong.append({"message": m["text"], "problem": "; ".join(bad)})
    return {"totals": totals, "groups": groups, "wrong": wrong}


def test(key, think=False, only=None):
    """Runs every message through the running model, one after the other, as real reports arrive."""
    label = MODELS[key]["name"] + (", thinking" if think else "")
    picked = range(len(MESSAGES)) if only is None else only
    ask(MESSAGES[0]["text"], think)  # the first answer is always slow, so it does not count
    rows = []
    for n, i in enumerate(picked, 1):
        got, seconds = ask(MESSAGES[i]["text"], think)
        rows.append({"i": i, "got": got, "seconds": round(seconds, 2)})
        if n % 15 == 0:
            print(f"  {label}: {n} of {len(picked)}")
    times = sorted(r["seconds"] for r in rows)
    return {"model": label, "file": MODELS[key]["quant"], **score(rows), "middle_seconds": statistics.median(times),
            "slow_seconds": times[int(len(times) * 0.95) - 1] if len(times) > 1 else times[0], "rows": rows}


def table(results):
    part = lambda pair: f"{pair[0]}/{pair[1]}"
    print("\n" + "=" * 100)
    print(f"{'Model':<26}{'All right':>11}{'Critical':>10}{'No false':>10}{'People':>9}{'Place':>9}{'Hard ones':>11}{'Middle':>9}{'Slow':>8}")
    print(f"{'':<26}{'':>11}{'caught':>10}{'alarm':>10}{'':>9}{'':>9}{'':>11}{'time':>9}{'5%':>8}")
    for r in results:
        if "error" in r:
            print(f"{r['model']:<26} did not run: {r['error'][:70]}")
            continue
        t = r["totals"]
        print(f"{r['model']:<26}{part(t['all']):>11}{part(t['critical']):>10}{part(t['calm']):>10}{part(t['people']):>9}{part(t['place']):>9}"
              f"{part(r['groups'].get('hard', [0, 0])):>11}{r['middle_seconds']:>8.1f}s{r['slow_seconds']:>7.1f}s")
    print("=" * 100)
    for r in results:
        for w in r.get("wrong", []):
            print(f"{r['model']}: {w['message'][:70]} -> {w['problem']}")


def compare(keys=("gemma", "sarvam")):
    """Sarvam is tested twice, because its published scores were made with thinking switched on."""
    results = []
    for key in keys:
        for think in ((False, True) if key == "sarvam" else (False,)):
            label = MODELS[key]["name"] + (", thinking" if think else "")
            try:
                if not think:
                    start(key)
                results.append(test(key, think))
            except Exception as error:  # one model failing must not lose the other's result
                print(f"{label} failed: {error}")
                results.append({"model": label, "error": str(error)})
                if not think:
                    break
    b.stop_server()
    out = "/kaggle/working/kavach-scores.json" if os.path.isdir("/kaggle/working") else os.path.join(HERE, "kavach-scores.json")
    with open(out, "w", encoding="utf8") as f:
        json.dump(results, f, ensure_ascii=False, indent=1)
    table(results)
    print("\nSaved as", out)
    return results
