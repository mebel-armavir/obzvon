"""SVG-иллюстрации под каждую нишу: осмысленная графика вместо абстрактных пятен.

Цвета берутся из CSS-переменных страницы: --a (акцент), --a2 (светлый акцент), --ink (тёмный), --paper (фон).
Анимируемые части помечены классами spin, sway, blink, drive, drop.
"""

A, A2, INK, PAPER = "var(--a)", "var(--a2)", "var(--ink)", "var(--paper)"


def _svg(body, vb="0 0 240 200"):
    return f'<svg viewBox="{vb}" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">{body}</svg>'


def wheel():
    spokes = "".join(f'<rect x="117" y="52" width="6" height="40" rx="3" fill="{PAPER}" transform="rotate({a} 120 100)"/>' for a in range(0, 360, 72))
    return _svg(f'''<ellipse cx="120" cy="188" rx="80" ry="7" fill="{INK}" opacity=".12"/>
<g class="spin" style="transform-origin:120px 100px"><circle cx="120" cy="100" r="82" fill="{INK}"/>
{''.join(f'<rect x="116" y="16" width="8" height="14" rx="2" fill="#555" transform="rotate({a} 120 100)"/>' for a in range(0, 360, 20))}
<circle cx="120" cy="100" r="52" fill="{A2}"/><circle cx="120" cy="100" r="46" fill="{A}"/>{spokes}
<circle cx="120" cy="100" r="12" fill="{PAPER}"/><circle cx="120" cy="100" r="5" fill="{INK}"/></g>''')


def kitchen():
    return _svg(f'''<rect x="18" y="24" width="204" height="44" rx="4" fill="{A2}"/>
{''.join(f'<rect x="{22 + i * 50}" y="28" width="46" height="36" rx="3" fill="{A}"/><rect x="{40 + i * 50}" y="56" width="10" height="3" rx="1.5" fill="{PAPER}"/>' for i in range(4))}
<rect x="18" y="96" width="204" height="8" rx="2" fill="{INK}"/>
<rect x="18" y="104" width="204" height="76" rx="4" fill="{A2}"/>
{''.join(f'<rect x="{22 + i * 50}" y="108" width="46" height="68" rx="3" fill="{A}"/><rect x="{38 + i * 50}" y="116" width="14" height="3" rx="1.5" fill="{PAPER}"/>' for i in range(4))}
<rect x="76" y="112" width="38" height="30" rx="3" fill="{INK}" opacity=".85"/><circle cx="95" cy="127" r="9" fill="none" stroke="{A2}" stroke-width="2"/>
<path class="blink" d="M150 96 v-24 h22" fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round"/>
<ellipse cx="120" cy="190" rx="100" ry="5" fill="{INK}" opacity=".12"/>''')


def wrench():
    return _svg(f'''<ellipse cx="120" cy="188" rx="90" ry="7" fill="{INK}" opacity=".12"/>
<path d="M30 140 q6 -30 40 -34 l30 -26 q40 -12 80 0 l20 26 q24 4 24 34 v14 h-194z" fill="{A}"/>
<path d="M104 84 q36 -10 70 0 l14 20 h-98z" fill="{A2}"/>
<g class="spin" style="transform-origin:72px 156px"><circle cx="72" cy="156" r="20" fill="{INK}"/><circle cx="72" cy="156" r="8" fill="{A2}"/></g>
<g class="spin" style="transform-origin:180px 156px"><circle cx="180" cy="156" r="20" fill="{INK}"/><circle cx="180" cy="156" r="8" fill="{A2}"/></g>
<g class="sway" style="transform-origin:196px 40px"><path d="M196 18 a20 20 0 1 0 14 34 l-30 30 a8 8 0 0 0 11 11 l30 -30 a20 20 0 0 0 -2 -32 l-12 12 -10 -2 -2 -10z" fill="{INK}"/></g>''')


def scissors():
    return _svg(f'''<ellipse cx="120" cy="188" rx="80" ry="7" fill="{INK}" opacity=".12"/>
<path d="M70 30 c40 0 70 30 70 70 v60 h-140 v-60 c0 -40 30 -70 70 -70z" fill="{A2}"/>
<path d="M70 44 c30 0 52 24 52 56 v60 h-104 v-60 c0 -32 22 -56 52 -56z" fill="{A}"/>
<g class="sway" style="transform-origin:176px 96px">
<path d="M176 96 L226 40" stroke="{INK}" stroke-width="7" stroke-linecap="round"/><path d="M176 96 L230 70" stroke="{INK}" stroke-width="7" stroke-linecap="round"/>
<circle cx="160" cy="124" r="14" fill="none" stroke="{INK}" stroke-width="7"/><circle cx="186" cy="132" r="14" fill="none" stroke="{INK}" stroke-width="7"/></g>
<rect x="150" y="150" width="70" height="10" rx="5" fill="{INK}"/>{''.join(f'<rect x="{154 + i * 8}" y="160" width="3" height="16" rx="1.5" fill="{INK}"/>' for i in range(8))}''')


def barber():
    return _svg(f'''<ellipse cx="120" cy="190" rx="70" ry="6" fill="{INK}" opacity=".12"/>
<rect x="96" y="14" width="48" height="14" rx="7" fill="{INK}"/><rect x="96" y="172" width="48" height="14" rx="7" fill="{INK}"/>
<clipPath id="pole"><rect x="102" y="28" width="36" height="144" rx="6"/></clipPath>
<rect x="102" y="28" width="36" height="144" rx="6" fill="{PAPER}" stroke="{INK}" stroke-width="3"/>
<g clip-path="url(#pole)"><g class="drop">{''.join(f'<path d="M90 {y} l60 -30 v14 l-60 30z" fill="{A if i % 2 else INK}"/>' for i, y in enumerate(range(10, 260, 22)))}</g></g>
<path d="M40 120 h40 l-4 40 h-32z" fill="{A2}"/><path d="M44 120 q16 -40 32 0" fill="{A}"/>
<path d="M170 140 h40 v8 h-40z" fill="{INK}"/><path d="M174 140 v-40 l12 -10 12 10 v40" fill="{A}"/>''')


def roller():
    return _svg(f'''<ellipse cx="120" cy="190" rx="90" ry="6" fill="{INK}" opacity=".12"/>
<rect x="20" y="20" width="200" height="140" rx="6" fill="{A2}"/>
<path class="paint" d="M20 20 h120 v140 h-120z" fill="{A}"/>
<g class="sway" style="transform-origin:150px 150px"><rect x="120" y="40" width="70" height="28" rx="12" fill="{INK}"/>
<path d="M190 54 h12 v40 h-52 v40" fill="none" stroke="{INK}" stroke-width="6" stroke-linejoin="round"/><rect x="144" y="130" width="12" height="48" rx="5" fill="{INK}"/></g>''')


def ceiling():
    return _svg(f'''<path d="M10 30 h220 l-20 24 h-180z" fill="{A}"/>
<path d="M30 54 h180" stroke="{A2}" stroke-width="3"/>
{''.join(f'<circle class="blink" style="animation-delay:{i * .3}s" cx="{50 + i * 35}" cy="44" r="5" fill="#ffe9a8"/>' for i in range(5))}
<g class="sway" style="transform-origin:120px 54px"><path d="M120 54 v40" stroke="{INK}" stroke-width="3"/>
<path d="M90 120 q30 -40 60 0z" fill="{INK}"/><circle cx="120" cy="124" r="10" fill="#ffe9a8"/></g>
<path d="M60 180 l60 -50 l60 50" fill="{A2}" opacity=".35"/>
<rect x="20" y="180" width="200" height="8" rx="2" fill="{INK}" opacity=".2"/>''')


def window():
    return _svg(f'''<ellipse cx="120" cy="192" rx="90" ry="6" fill="{INK}" opacity=".12"/>
<rect x="34" y="16" width="172" height="164" rx="6" fill="{INK}"/>
<rect x="44" y="26" width="72" height="144" fill="#bfe3f2"/><rect x="124" y="26" width="72" height="144" fill="#bfe3f2"/>
<circle class="blink" cx="170" cy="60" r="16" fill="#ffd66b"/>
<path d="M44 140 q30 -30 72 -10 v40 h-72z M124 150 q36 -40 72 -10 v30 h-72z" fill="{A}" opacity=".55"/>
<g class="sway" style="transform-origin:124px 98px"><rect x="124" y="26" width="72" height="144" fill="{A2}" opacity=".25"/></g>
<rect x="116" y="26" width="8" height="144" fill="{INK}"/><rect x="104" y="90" width="6" height="22" rx="3" fill="{A}"/>
<rect x="26" y="176" width="188" height="10" rx="3" fill="{A}"/>''')


def ac():
    return _svg(f'''<rect x="24" y="30" width="192" height="64" rx="14" fill="{PAPER}" stroke="{INK}" stroke-width="4"/>
<rect x="40" y="74" width="160" height="8" rx="4" fill="{INK}" opacity=".2"/><circle cx="190" cy="48" r="5" fill="{A}"/>
<text x="44" y="56" font-family="monospace" font-size="16" fill="{A}">22°</text>
{''.join(f'<path class="drop" style="animation-delay:{i * .25}s" d="M{60 + i * 30} 104 q8 14 0 28 q-8 14 0 28" fill="none" stroke="{A}" stroke-width="4" stroke-linecap="round"/>' for i in range(5))}
<g class="spin" style="transform-origin:120px 176px">{''.join(f'<path d="M120 176 l0 -18 l6 2 z" fill="{A2}" transform="rotate({a} 120 176)"/>' for a in range(0, 360, 60))}</g>''')


def truck():
    return _svg(f'''<ellipse cx="120" cy="186" rx="100" ry="6" fill="{INK}" opacity=".12"/>
<g class="drive"><rect x="16" y="56" width="140" height="100" rx="6" fill="{A}"/>
<rect x="30" y="70" width="40" height="30" rx="3" fill="{A2}"/><rect x="80" y="70" width="40" height="30" rx="3" fill="{A2}"/>
<path d="M156 86 h42 l26 34 v36 h-68z" fill="{INK}"/><path d="M166 94 h28 l18 24 h-46z" fill="#bfe3f2"/>
<circle cx="60" cy="162" r="18" fill="{INK}"/><circle cx="60" cy="162" r="7" fill="{A2}"/>
<circle cx="190" cy="162" r="18" fill="{INK}"/><circle cx="190" cy="162" r="7" fill="{A2}"/></g>''')


def broom():
    sparkles = "".join(f'<path class="blink" style="animation-delay:{i * .4}s" d="M{x} {y} l4 -10 l4 10 l10 4 l-10 4 l-4 10 l-4 -10 l-10 -4z" fill="{A}"/>' for i, (x, y) in enumerate([(40, 40), (190, 50), (60, 120), (200, 130)]))
    return _svg(f'''<ellipse cx="120" cy="190" rx="80" ry="6" fill="{INK}" opacity=".12"/>{sparkles}
<g class="sway" style="transform-origin:150px 20px"><rect x="144" y="14" width="10" height="110" rx="5" fill="{INK}"/>
<path d="M120 120 h58 l14 60 h-86z" fill="{A}"/>{''.join(f'<path d="M{116 + i * 10} 180 l2 -50" stroke="{A2}" stroke-width="2"/>' for i in range(8))}</g>
<path d="M30 150 h50 l-8 36 h-34z" fill="{A2}"/><rect x="38" y="138" width="34" height="14" rx="3" fill="{INK}"/>''')


def toolbox():
    return _svg(f'''<ellipse cx="120" cy="190" rx="90" ry="6" fill="{INK}" opacity=".12"/>
<path d="M90 60 v-20 h60 v20" fill="none" stroke="{INK}" stroke-width="8"/>
<rect x="24" y="60" width="192" height="120" rx="10" fill="{A}"/><rect x="24" y="100" width="192" height="10" fill="{INK}" opacity=".3"/>
<rect x="104" y="92" width="32" height="26" rx="4" fill="{A2}"/>
<g class="sway" style="transform-origin:200px 40px"><rect x="196" y="10" width="8" height="60" rx="4" fill="{INK}"/><rect x="186" y="10" width="28" height="14" rx="3" fill="{INK}"/></g>''')


ICONS = {
    "shinomontazh": wheel, "mebel": kitchen, "avtoservis": wrench, "krasota": scissors, "barber": barber,
    "remont": roller, "potolki": ceiling, "okna": window, "kondicionery": ac, "gruzoperevozki": truck,
    "klining": broom, "default": toolbox,
}


def icon(niche):
    return ICONS.get(niche, toolbox)()
