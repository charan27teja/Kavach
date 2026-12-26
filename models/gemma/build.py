"""Puts the notebook together: python build.py <path to Borrow>"""
import json, pathlib, sys
here, borrow = pathlib.Path(__file__).parent, pathlib.Path(sys.argv[1])
read = lambda p: p.read_text(encoding="utf8")
notice = "".join("# " + l + "\n" if l else "#\n" for l in ["This is borrow_serv.py from the Borrow project, unchanged. Its licence:", ""] + read(borrow / "LICENSE").strip().splitlines()) + "\n"
server = read(borrow / "borrow_serv.py").split("\n", 1)[1]  # without the shebang line
code = lambda s: {"cell_type": "code", "metadata": {"trusted": True}, "execution_count": None, "outputs": [], "source": s.splitlines(True)}
text = lambda s: {"cell_type": "markdown", "metadata": {}, "source": s.splitlines(True)}
cells = [
    text("""# Pehara: open models on Kaggle

**Before you start**, in the right sidebar under *Session options*:
- **Accelerator:** GPU T4 x2
- **Internet:** On (needs a verified phone number)
- Keep this notebook **private**.

**Then run the cells from top to bottom.**
1. The three setup cells only write files.
2. **Test** downloads Gemma 4 26B and Sarvam 30B (about 37 GB together), sends both the same 60 made-up messages, and prints one table.
3. **More tests** sends the same 15 emergencies in five ways of writing, and 16 pairs of reports.
4. **Serve** keeps Gemma online for Pehara."""),
    text("## Setup\nThe server part comes from the Borrow project (MIT licence, included in the file)."),
    code("%%writefile borrow_serv.py\n" + notice + server),
    code("%%writefile messages.json\n" + read(here / "messages.json")),
    code("%%writefile kavach_models.py\n" + read(here / "kavach_models.py")),
    text("## Test both models\nIf one model fails, the other still gets its result. The scores are also saved as `kavach-scores.json`."),
    code("import kavach_models as k\n\nresults = k.compare()"),
    text("## More tests\nTelugu, Telugu in English letters, Hindi, Hindi in English letters and English, side by side."),
    code("%%writefile more.json\n" + read(here / "more.json")),
    code("%%writefile kavach_more.py\n" + read(here / "kavach_more.py")),
    code("import kavach_more\n\nkavach_more.run()"),
    text("## Serve Gemma for Pehara\nOn the laptop run `node models/gemma/connect.mjs cell` and paste `var/gemma-cell.txt` into the cell below. It switches itself off after 3 hours, to save your weekly GPU time. The address is new at every start: `node models/gemma/connect.mjs <address> yes`."),
    code("# Paste var/gemma-cell.txt here"),
]
book = {"cells": cells, "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"}, "language_info": {"name": "python"},
        "kaggle": {"accelerator": "nvidiaTeslaT4", "isGpuEnabled": True, "isInternetEnabled": True, "language": "python", "sourceType": "notebook"}}, "nbformat": 4, "nbformat_minor": 4}
(here / "kavach-models.ipynb").write_text(json.dumps(book, ensure_ascii=False, indent=1), encoding="utf8")
print("kavach-models.ipynb,", len(cells), "cells")
