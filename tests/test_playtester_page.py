"""Regression for a fresh-spawn QA probe inserted before the first RAF."""
from pathlib import Path
import re
import unittest

from playtester_page import inject_before_animation, STARTUP

ROOT = Path(__file__).resolve().parents[1]


class PlaytesterPageTests(unittest.TestCase):
    def test_inlines_policy_and_probe_into_same_gameplay_script(self):
        source = (ROOT/'index.html').read_text(encoding='utf-8')
        policy = (ROOT/'tools/platform_playtester.js').read_text(encoding='utf-8')
        probe = '/* QA_PROBE_MARKER */'
        page = inject_before_animation(source, policy, probe)
        scripts = re.findall(r'<script>\s*([\s\S]*?)</script>', page)
        runtime = scripts[-1]
        self.assertIn('if(Number.isInteger(qaSeed)', runtime)
        self.assertIn('root.PlatformPlaytester', runtime)
        self.assertIn(probe, runtime)
        self.assertLess(runtime.index('else reset();'), runtime.index('root.PlatformPlaytester'))
        self.assertLess(runtime.index('root.PlatformPlaytester'), runtime.index(probe))
        self.assertLess(runtime.index(probe), runtime.rindex('scheduleTick();'))
        self.assertNotIn('src="platform_playtester.js"', page)
        self.assertEqual(page.replace('\n'+policy+'\n'+probe+'\n', '', 1),source,
                         'QA insertion must not modify the ordinary game source')

    def test_hidden_tab_scheduler_has_single_pending_frame(self):
        source = (ROOT/'index.html').read_text(encoding='utf-8')
        self.assertIn('if(!document.hidden&&animationFrameId===0)', source)
        self.assertIn('animationFrameId=requestAnimationFrame(tick)', source)
        self.assertIn('animationFrameId=0;\n if(document.hidden)', source)
        self.assertIn('cancelAnimationFrame(animationFrameId);animationFrameId=0;', source)
        self.assertIn('}else{clock.reset();scheduleTick();}', source)

    def test_rejects_missing_or_ambiguous_startup_marker(self):
        for source in ('<script></script></html>',STARTUP+STARTUP):
            with self.subTest(source=source):
                with self.assertRaises(ValueError):
                    inject_before_animation(source,'/* policy */','/* probe */')

    def test_rejects_early_script_terminator(self):
        for policy, probe in (('</ScRiPt>',''),('', '</script>')):
            with self.subTest(policy=policy, probe=probe):
                with self.assertRaises(ValueError):
                    inject_before_animation(STARTUP,policy,probe)


if __name__ == '__main__':
    unittest.main()
