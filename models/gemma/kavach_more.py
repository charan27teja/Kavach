"""Second test: the same 15 emergencies in five ways of writing, and pairs of reports that may be one rescue."""
import json, os, re, statistics, time
import requests
import borrow_serv as b
import kavach_models as k

HERE = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(os.path.join(HERE, "more.json"), encoding="utf8"))
PAIR = {"type": "object", "additionalProperties": False, "required": ["same", "why"],
        "properties": {"same": {"type": "boolean"}, "why": {"type": "string"}}}


def compare_reports(first, second, think):
    r = requests.post(f"http://127.0.0.1:{b.PORT}/v1/chat/completions", timeout=180, headers={"Authorization": f"Bearer {b.API_KEY}"}, json={
        "messages": [{"role": "system", "content": D["pairSystem"]}, {"role": "user", "content": f"Report 1:\n{first}\n\nReport 2:\n{second}"}],
        "temperature": 0, "max_tokens": 3000 if think else 200, "chat_template_kwargs": {"enable_thinking": think},
        "response_format": {"type": "json_schema", "json_schema": {"name": "pair", "strict": True, "schema": PAIR}}})
    r.raise_for_status()
    text = r.json()["choices"][0]["message"].get("content") or ""
    try:
        return json.loads(text[text.index("{"):text.rindex("}") + 1])
    except ValueError:
        return {}


def one(key, think=False):
    name = k.MODELS[key]["name"] + (", thinking" if think else "")
    k.MESSAGES = D["messages"]
    k.ask(D["messages"][0]["text"], think)
    rows = []
    for i, m in enumerate(D["messages"]):
        got, seconds = k.ask(m["text"], think)
        rows.append({"i": i, "got": got, "seconds": seconds})
    s = k.score(rows)
    pairs = [compare_reports(a, c, think) for a, c, _ in D["pairs"]]
    wrong = [i for i, p in enumerate(pairs) if p.get("same") is not D["pairs"][i][2]]
    part = lambda x: f"{x[0]}/{x[1]}"
    print("\n### " + name)
    print("  ".join(f"{g} {part(v)}" for g, v in s["groups"].items()))
    t = s["totals"]
    print(f"critical {part(t['critical'])}  no false alarm {part(t['calm'])}  people {part(t['people'])}  place {part(t['place'])}  middle {statistics.median(r['seconds'] for r in rows):.1f}s")
    print(f"same rescue? {len(pairs) - len(wrong)}/{len(pairs)}  wrong pairs {wrong}")
    lost = {w["message"]: w["problem"] for w in s["wrong"]}
    for i, m in enumerate(D["messages"]):
        if m["text"] in lost:
            print(f"  {i:>2} {m['group']}: {lost[m['text']]}")
    return {"model": name, **s, "pairs": pairs, "wrong_pairs": wrong, "rows": rows}


def run(jobs=(("gemma", False), ("sarvam", False))):
    keep, out, loaded = k.MESSAGES, [], None
    try:
        for key, think in jobs:
            try:
                if loaded != key:
                    k.start(key)
                    loaded = key
                out.append(one(key, think))
            except Exception as error:
                print(key, "failed:", error)
    finally:
        k.MESSAGES = keep
        b.stop_server()
        folder = "/kaggle/working" if os.path.isdir("/kaggle/working") else HERE
        json.dump(out, open(os.path.join(folder, "kavach-more-scores.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print("\nDONE")
