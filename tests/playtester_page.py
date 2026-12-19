"""Construct a temporary QA page with a synchronous pre-animation probe."""

# Match the final startup schedule, not the requestAnimationFrame call inside
# tick(). A separate external script permits a rendering opportunity between
# runtime initialization and the probe, invalidating a fresh-spawn attempt.
STARTUP = 'requestAnimationFrame(tick);\n\n</script></html>'


def inject_before_animation(source, policy, probe):
    if source.count(STARTUP) != 1:
        raise ValueError('Missing or ambiguous initial animation schedule')
    if any('</script' in script.lower() for script in (policy, probe)):
        raise ValueError('Unexpected script terminator in QA source')
    return source.replace(STARTUP, '\n' + policy + '\n' + probe + '\n' + STARTUP, 1)
