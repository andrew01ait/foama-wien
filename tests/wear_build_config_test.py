import json
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import build
from firebase_sdk import a


class WearBuildConfigTest(unittest.TestCase):
    def test_play_follows_a_new_shared_version(self):
        baseline = build.build_config()
        baseline.update(versionName='0.20.1', versionCode=70)
        with patch.object(build, 'DEFAULT_CONFIG') as config:
            config.read_text.return_value = json.dumps(baseline)
            direct = build.build_config()
            play = build.build_config(play=True)

        settings = json.loads((build.ROOT / 'wear/play-build-config.json').read_text())
        self.assertEqual(play['versionName'], direct['versionName'] + f'-play.{settings["revision"]}')
        self.assertEqual(play['versionCode'], direct['versionCode'] + settings['revision'])
        self.assertEqual(direct['applicationId'], 'at.andrew.foamawien')
        self.assertEqual(play['applicationId'], 'at.andrew.foamawien.play')
        for field in ('minSdk', 'releaseNotes'):
            self.assertEqual(play[field], direct[field])
        self.assertGreaterEqual(play['targetSdk'], 35)

    def test_play_manifest_has_a_separate_identity_and_shared_components(self):
        source = build.ROOT / 'wear/app/src/main/AndroidManifest.xml'
        direct = ET.parse(source).getroot()
        config = build.build_config(play=True)
        with tempfile.TemporaryDirectory() as temp:
            manifest = build.play_manifest(source, Path(temp) / 'manifest.xml', config)
            play = ET.parse(manifest).getroot()

        self.assertNotEqual(play.get('package'), direct.get('package'))
        self.assertEqual(play.get('package'), config['applicationId'])
        self.assertEqual(play.find('application').get(a('label')), 'Foama Wien Play')
        self.assertEqual([node.get(a('name')) for node in play.findall('application/activity')],
                         [node.get(a('name')) for node in direct.findall('application/activity')])
        self.assertNotIn('android.permission.REQUEST_INSTALL_PACKAGES',
                         [node.get(a('name')) for node in play.findall('uses-permission')])
        self.assertNotIn('at.foama.wien.UpdateReceiver',
                         [node.get(a('name')) for node in play.findall('application/receiver')])
