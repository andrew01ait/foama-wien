import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import build


class WearBuildConfigTest(unittest.TestCase):
    def test_play_follows_a_new_shared_version(self):
        baseline = build.build_config()
        baseline.update(versionName='0.20.1', versionCode=70)
        with patch.object(build, 'DEFAULT_CONFIG') as config:
            config.read_text.return_value = json.dumps(baseline)
            direct = build.build_config()
            play = build.build_config(play=True)

        self.assertEqual(play['versionName'], direct['versionName'] + '-play.1')
        self.assertEqual(play['versionCode'], direct['versionCode'] + 1)
        for field in ('applicationId', 'minSdk', 'releaseNotes'):
            self.assertEqual(play[field], direct[field])
        self.assertGreaterEqual(play['targetSdk'], 35)
