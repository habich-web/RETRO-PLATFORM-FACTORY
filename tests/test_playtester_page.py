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
        self.assertLess(runtime.index(probe), runtime.rindex('requestAnimationFrame(tick);'))
        self.assertNotIn('src="platform_playtester.js"', page)
        self.assertEqual(page.replace('\n'+policy+'\n'+probe+'\n', '', 1),source,
                         'QA insertion must not modify the ordinary game source')

    def test_touch_controls_release_held_input_on_pointer_cancellation(self):
        source = (ROOT/'index.html').read_text(encoding='utf-8')
        cancel_events = "['pointerup','pointercancel','lostpointercapture']"
        # Stick, action/swipe, and classic buttons must all release their own
        # pointer on cancellation as well as on a normal pointer-up.
        self.assertEqual(source.count(cancel_events), 3)
        self.assertIn('modernHold(e.pointerId,null);stickPointer=null;', source)
        self.assertIn("type!=='pointerup'", source)
        self.assertIn('pointerCodes.delete(e.pointerId);releaseCode(key);', source)
        self.assertIn('function cancelTouchInput()', source)
        self.assertIn('resetModern();pendingSwipe=0;pendingTap=false;', source)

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
