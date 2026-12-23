"""A nickname lives in data/player-nicknames.json and survives a players.json rewrite (as a database export does)."""
import json, os, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))


class NicknameSurvivesRebuild(unittest.TestCase):
    def test_build_applies_nickname_from_its_own_file(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            (tmp / "data").mkdir()
            shutil.copy(ROOT / "config.js", tmp / "config.js")
            # players.json as an export would write it: no nickname field anywhere
            rows = [p for p in json.load(open(ROOT / "players.json", encoding="utf-8")) if p["slug"] == "cavanaugh-bell"]
            for p in rows:
                p.pop("nickname", None)
            (tmp / "players.json").write_text(json.dumps(rows), encoding="utf-8")
            (tmp / "data" / "player-nicknames.json").write_text('{"cavanaugh-bell": "Cav"}', encoding="utf-8")
            code = ("import os,sys; sys.path.insert(0, %r); os.chdir(%r); import build_stubs as b; b.FROM_JSON=True;"
                    "p=b.load_players()[0]; print(p.get('nickname')); print(b.search_title(p))") % (str(ROOT / "tools"), str(tmp))
            out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True,
                                 env={**os.environ, "PSR_ROOT": str(tmp)}, timeout=60).stdout.splitlines()
            self.assertEqual(out[0], "Cav")
            self.assertEqual(out[1], 'Cavanaugh "Cav" Bell | 2032 C/1B Baseball Highlights | Peach State Recruits')
        finally:
            shutil.rmtree(tmp)

    def test_repo_nickname_file_has_cav(self):
        self.assertEqual(json.load(open(ROOT / "data" / "player-nicknames.json"))["cavanaugh-bell"], "Cav")
        self.assertFalse(any("nickname" in p for p in json.load(open(ROOT / "players.json", encoding="utf-8"))))


if __name__ == "__main__":
    unittest.main()
